import bcrypt from 'bcryptjs';

// Захист входу й кабінетів: спільне для основного сервера і платіжних функцій.

export const digitsOf = (value: unknown) => String(value ?? '').replace(/\D/g, '');

/** Український номер в одному вигляді: 067…, 67…, 38067… → +38067… */
export const uaPhone = (value: unknown) => {
  const d = digitsOf(value);
  if (/^0\d{9}$/.test(d)) return `+38${d}`;
  if (/^380\d{9}$/.test(d)) return `+${d}`;
  if (/^[3-9]\d{8}$/.test(d)) return `+380${d}`;
  return String(value ?? '').replace(/[^\d+]/g, '');
};

export const checkPassword = async (plain: unknown, stored: unknown) => {
  const hash = String(stored ?? '');
  if (!hash || typeof plain !== 'string' || !plain) return false;
  return /^\$2[aby]\$/.test(hash) ? bcrypt.compare(plain, hash) : plain === hash;
};

export async function ensureSecuritySchema(run: (sql: string) => Promise<any>) {
  await run(`
    ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
    ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS password_weak BOOLEAN DEFAULT FALSE;
    ALTER TABLE participants ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
    ALTER TABLE participant_accesses ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
    CREATE TABLE IF NOT EXISTS login_attempts (
      key TEXT PRIMARY KEY,
      fails INTEGER NOT NULL DEFAULT 0,
      last_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS deleted_records (
      id SERIAL PRIMARY KEY,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      data JSONB NOT NULL,
      deleted_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

const seconds = (value: any) => (value ? Math.floor(new Date(value).getTime() / 1000) : 0);

/** Сесія видана до зміни пароля більше не діє. */
export const issuedBefore = (issuedAt: unknown, changedAt: any) => Boolean(changedAt) && (Number(issuedAt) || 0) < seconds(changedAt);

/** Чи діє ще сесія батьків: доступ не забрали і пароль після входу не міняли. */
export async function parentSessionAlive(pool: any, sub: unknown, accessId: unknown, issuedAt: unknown): Promise<boolean> {
  try {
    const { rows } = await pool.query(
      `SELECT p.password_changed_at AS main, a.id AS access, a.can_login, a.password_changed_at AS own
         FROM participants p LEFT JOIN participant_accesses a ON a.id = $2 WHERE p.id = $1`, [Number(sub), Number(accessId) || null]);
    const row = rows[0];
    if (!row) return false;
    if (Number(accessId)) return Boolean(row.access) && row.can_login !== false && !issuedBefore(issuedAt, row.own);
    return !issuedBefore(issuedAt, row.main);
  } catch (error: any) {
    if (error?.code === '42703') return true; // колонки ще не створені: перший запуск після оновлення
    throw error;
  }
}

// ---------- Підбір пароля ----------
const WINDOW_MIN = 15;
const LIMITS = { pair: 8, login: 40 };
const attemptKeys = (login: string, ip: string) => [`p:${login.toLowerCase()}|${ip}`, `l:${login.toLowerCase()}`].map((k) => k.slice(0, 200));

/** Скільки хвилин ще чекати; 0, якщо пробувати можна. */
export async function loginWait(pool: any, login: string, ip: string): Promise<number> {
  const [pair, all] = attemptKeys(login, ip);
  const { rows } = await pool.query(
    `SELECT CEIL(EXTRACT(EPOCH FROM (last_at + INTERVAL '${WINDOW_MIN} minutes' - NOW())) / 60)::int AS wait FROM login_attempts
      WHERE ((key = $1 AND fails >= ${LIMITS.pair}) OR (key = $2 AND fails >= ${LIMITS.login})) AND last_at > NOW() - INTERVAL '${WINDOW_MIN} minutes'
      ORDER BY 1 DESC LIMIT 1`, [pair, all]);
  return Math.max(0, Number(rows[0]?.wait) || 0);
}

export async function loginFailed(pool: any, login: string, ip: string) {
  for (const key of attemptKeys(login, ip)) {
    await pool.query(
      `INSERT INTO login_attempts (key, fails) VALUES ($1, 1)
       ON CONFLICT (key) DO UPDATE SET fails = CASE WHEN login_attempts.last_at < NOW() - INTERVAL '${WINDOW_MIN} minutes' THEN 1 ELSE login_attempts.fails + 1 END, last_at = NOW()`, [key]);
  }
}

export async function loginPassed(pool: any, login: string, ip: string) {
  await pool.query('DELETE FROM login_attempts WHERE key = ANY($1::text[]) OR last_at < NOW() - INTERVAL \'1 day\'', [attemptKeys(login, ip)]);
}

// ---------- Чий це телефон ----------
/** Учні, до яких привʼязаний цей номер: у картці, у логіні або в сімейному доступі. */
export async function phoneOwners(pool: any, phone: unknown): Promise<Array<{ id: number; name: string; birthday: any; parent_login: string; hash: string }>> {
  const tail = digitsOf(phone).slice(-9);
  if (tail.length < 9) return [];
  const same = (column: string) => `RIGHT(REGEXP_REPLACE(COALESCE(${column}, ''), '[^0-9]', '', 'g'), 9) = $1`;
  const { rows } = await pool.query(
    `SELECT p.id, p.name, p.birthday, p.parent_login, p.parent_password AS hash FROM participants p WHERE ${same('p.parent_phone')} OR ${same('p.phone')} OR ${same('p.parent_login')}
     UNION ALL
     SELECT p.id, p.name, p.birthday, p.parent_login, a.password_hash FROM participant_accesses a JOIN participants p ON p.id = a.participant_id
      WHERE a.can_login = TRUE AND (${same('a.phone')} OR ${same('a.login')})`, [tail]);
  return rows;
}

// ---------- Кошик ----------
const RELATED = `SELECT c.conrelid::regclass::text AS table, a.attname AS column FROM pg_constraint c
  JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
  WHERE c.contype = 'f' AND c.confrelid = 'participants'::regclass AND c.confdeltype = 'c' ORDER BY 1`;

/** Видаляє учня разом з оплатами й відвідуванням, але все складає в кошик на 30 днів. */
export async function trashParticipant(db: any, id: number, by: string): Promise<string | null> {
  const person = (await db.query('SELECT name, to_jsonb(p) AS row FROM participants p WHERE id = $1 FOR UPDATE', [id])).rows[0];
  if (!person) return null;
  const tables: Record<string, any[]> = {};
  for (const { table, column } of (await db.query(RELATED)).rows) {
    const { rows } = await db.query(`SELECT to_jsonb(t) AS row FROM ${table} t WHERE ${column} = $1`, [id]);
    if (rows.length) tables[table] = rows.map((r: any) => r.row);
  }
  await db.query('INSERT INTO deleted_records (kind, title, data, deleted_by) VALUES ($1, $2, $3, $4)', ['participant', person.name, JSON.stringify({ row: person.row, tables }), by]);
  await db.query('DELETE FROM participants WHERE id = $1', [id]);
  return person.name;
}

export async function trashLeads(db: any, id: number | null, by: string): Promise<number> {
  const { rows } = await db.query('SELECT to_jsonb(l) AS row FROM leads l WHERE $1::int IS NULL OR id = $1', [id]);
  if (!rows.length) return 0;
  await db.query('INSERT INTO deleted_records (kind, title, data, deleted_by) VALUES ($1, $2, $3, $4)',
    ['leads', rows.length === 1 ? `Заявка: ${rows[0].row.name || 'без імені'}` : `Заявки: ${rows.length}`, JSON.stringify({ tables: { leads: rows.map((r: any) => r.row) } }), by]);
  await db.query('DELETE FROM leads WHERE $1::int IS NULL OR id = $1', [id]);
  return rows.length;
}

export async function restoreRecord(db: any, id: number): Promise<string | null> {
  const record = (await db.query('SELECT * FROM deleted_records WHERE id = $1 FOR UPDATE', [id])).rows[0];
  if (!record) return null;
  const put = (table: string, rows: any[]) => db.query(`INSERT INTO ${table} SELECT * FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb) ON CONFLICT DO NOTHING`, [JSON.stringify(rows)]);
  if (record.data.row) {
    const row = { ...record.data.row };
    // Групу могли видалити, поки учень був у кошику.
    if (row.group_id && !(await db.query('SELECT 1 FROM groups WHERE id = $1', [row.group_id])).rows.length) row.group_id = null;
    await put('participants', [row]);
  }
  const allowed = new Set([...(await db.query(RELATED)).rows.map((r: any) => r.table), 'leads', 'audit_logs']);
  for (const [table, rows] of Object.entries(record.data.tables || {})) {
    if (!allowed.has(table)) continue;
    // Запис міг посилатися на те, чого вже немає (акаунт, завдання): пропускаємо тільки його.
    for (const row of rows as any[]) {
      await db.query('SAVEPOINT one');
      try { await put(table, [row]); await db.query('RELEASE SAVEPOINT one'); } catch { await db.query('ROLLBACK TO SAVEPOINT one'); }
    }
  }
  await db.query('DELETE FROM deleted_records WHERE id = $1', [id]);
  return record.title;
}
