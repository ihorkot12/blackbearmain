import type express from 'express';
import { BELT_REQUIREMENTS_KEY, normalizeBelt } from '../_admin/participant-tools.js';

// Статистика для власника: рух учнів, витрати й прибуток, успіхи, результати тренерів і груп.

export const STATS_SCHEMA = `
  ALTER TABLE participants ADD COLUMN IF NOT EXISTS belt_since DATE;
  CREATE TABLE IF NOT EXISTS student_moves (
    id SERIAL PRIMARY KEY,
    participant_id INTEGER,
    kind TEXT NOT NULL,
    date DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'Europe/Kyiv')::date,
    group_id INTEGER, group_name TEXT, coach_id INTEGER, coach_name TEXT,
    belt_from TEXT, belt_to TEXT, reason TEXT,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS student_moves_date_idx ON student_moves (date, kind);
  CREATE INDEX IF NOT EXISTS student_moves_person_idx ON student_moves (participant_id);
  CREATE TABLE IF NOT EXISTS kept_payments (
    participant_id INTEGER NOT NULL, group_id INTEGER, amount DECIMAL(10, 2) NOT NULL, month INTEGER, year INTEGER, type TEXT, method TEXT, date DATE
  );
  CREATE INDEX IF NOT EXISTS kept_payments_person_idx ON kept_payments (participant_id);
  CREATE TABLE IF NOT EXISTS club_expenses (
    id SERIAL PRIMARY KEY,
    month DATE NOT NULL, until DATE, monthly BOOLEAN NOT NULL DEFAULT FALSE,
    kind TEXT NOT NULL, title TEXT, amount DECIMAL(10, 2), percent DECIMAL(5, 2),
    coach_id INTEGER REFERENCES coaches(id) ON DELETE SET NULL,
    created_by TEXT, created_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE OR REPLACE FUNCTION bbd_student_moves() RETURNS trigger AS $f$
  DECLARE
    person RECORD; place RECORD; was BOOLEAN := FALSE; now_in BOOLEAN := FALSE;
    today DATE := (NOW() AT TIME ZONE 'Europe/Kyiv')::date;
  BEGIN
    IF COALESCE(current_setting('bbd.quiet', TRUE), '') = '1' THEN RETURN NULL; END IF;
    IF TG_OP = 'DELETE' THEN person := OLD; ELSE person := NEW; END IF;
    IF TG_OP <> 'INSERT' THEN was := COALESCE(OLD.status, 'active') = 'active'; END IF;
    IF TG_OP <> 'DELETE' THEN now_in := COALESCE(NEW.status, 'active') = 'active'; END IF;
    IF TG_OP = 'INSERT' THEN
      DELETE FROM kept_payments WHERE participant_id = NEW.id;
      DELETE FROM student_moves WHERE participant_id = NEW.id AND kind = 'out' AND deleted;
      IF FOUND THEN RETURN NULL; END IF;
    END IF;
    SELECT g.name, g.coach_id, c.name AS coach INTO place FROM (SELECT 1) one LEFT JOIN groups g ON g.id = person.group_id LEFT JOIN coaches c ON c.id = g.coach_id;
    IF now_in AND NOT was THEN
      DELETE FROM student_moves WHERE participant_id = person.id AND kind = 'out' AND date = today;
      IF NOT FOUND THEN
        INSERT INTO student_moves (participant_id, kind, date, group_id, group_name, coach_id, coach_name) VALUES (person.id, 'in', today, person.group_id, place.name, place.coach_id, place.coach);
      END IF;
    ELSIF was AND NOT now_in THEN
      DELETE FROM student_moves WHERE participant_id = person.id AND kind = 'in' AND date = today;
      IF NOT FOUND THEN
        INSERT INTO student_moves (participant_id, kind, date, group_id, group_name, coach_id, coach_name, deleted) VALUES (person.id, 'out', today, person.group_id, place.name, place.coach_id, place.coach, TG_OP = 'DELETE');
      END IF;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.belt IS DISTINCT FROM OLD.belt AND COALESCE(NEW.belt, '') <> '' THEN
      UPDATE student_moves SET belt_to = NEW.belt WHERE participant_id = NEW.id AND kind = 'belt' AND date = today;
      IF NOT FOUND THEN
        INSERT INTO student_moves (participant_id, kind, date, group_id, group_name, coach_id, coach_name, belt_from, belt_to) VALUES (NEW.id, 'belt', today, NEW.group_id, place.name, place.coach_id, place.coach, COALESCE(NULLIF(OLD.belt, ''), 'Білий'), NEW.belt);
      END IF;
      DELETE FROM student_moves WHERE participant_id = NEW.id AND kind = 'belt' AND date = today AND belt_from = belt_to;
    END IF;
    RETURN NULL;
  END;
  $f$ LANGUAGE plpgsql;

  CREATE OR REPLACE FUNCTION bbd_keep_payments() RETURNS trigger AS $f$
  BEGIN
    INSERT INTO kept_payments (participant_id, group_id, amount, month, year, type, method, date)
      SELECT OLD.id, OLD.group_id, amount, month, year, type, method, date FROM payments WHERE participant_id = OLD.id;
    RETURN OLD;
  END;
  $f$ LANGUAGE plpgsql;

  DROP TRIGGER IF EXISTS bbd_participants_moves ON participants;
  CREATE TRIGGER bbd_participants_moves AFTER INSERT OR DELETE OR UPDATE OF status, belt ON participants FOR EACH ROW EXECUTE FUNCTION bbd_student_moves();
  DROP TRIGGER IF EXISTS bbd_participants_keep_payments ON participants;
  CREATE TRIGGER bbd_participants_keep_payments BEFORE DELETE ON participants FOR EACH ROW EXECUTE FUNCTION bbd_keep_payments();
`;
/** Хто вже займається: дата, коли картку додали в систему. Рядок 'start' — від якого дня рахуємо тих, хто пішов. */
export const STATS_BACKFILL = `
  INSERT INTO student_moves (kind) SELECT 'start' WHERE NOT EXISTS (SELECT 1 FROM student_moves WHERE kind = 'start');
  INSERT INTO student_moves (participant_id, kind, date, group_id, group_name, coach_id, coach_name)
    SELECT p.id, 'in', (p.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Kyiv')::date, p.group_id, g.name, g.coach_id, c.name
      FROM participants p LEFT JOIN groups g ON g.id = p.group_id LEFT JOIN coaches c ON c.id = g.coach_id
     WHERE COALESCE(p.status, 'active') <> 'new' AND p.created_at IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM student_moves m WHERE m.participant_id = p.id AND m.kind = 'in');
`;
/** Усі оплати клубу разом з оплатами видалених учнів: інакше видалення зменшувало б дохід минулих місяців. */
export const ALL_PAYMENTS = `(SELECT y.participant_id, p.group_id, y.amount, y.month, y.year, y.type, y.method FROM payments y LEFT JOIN participants p ON p.id = y.participant_id
  UNION ALL SELECT participant_id, group_id, amount, month, year, type, method FROM kept_payments)`;

export const EXPENSE_KINDS = ['rent', 'salary', 'equipment', 'ads', 'taxes', 'other'];
const REASONS = ['moved', 'money', 'time', 'health', 'lost_interest', 'other_club', 'conflict', 'other'];
const keyOf = (year: number, month: number) => { const d = new Date(Date.UTC(year, month - 1, 1)); return d.toISOString().slice(0, 7); };
const n = (v: any) => Number(v) || 0;

export function expensesOf(rows: any[], key: string, byCoach: Map<number, number>) {
  return rows.filter((e) => (e.monthly ? e.month <= key && (!e.until || e.until >= key) : e.month === key)).map((e) => ({
    ...e, sum: e.percent !== null ? Math.round((n(e.percent) / 100) * (byCoach.get(n(e.coach_id)) || 0)) : Math.round(n(e.amount)),
  }));
}

export async function clubStats(pool: any, year: number, month: number, today: string, current: boolean) {
  const key = keyOf(year, month);
  const keys = Array.from({ length: 6 }, (_, i) => keyOf(year, month - 5 + i));
  const first = `${keys[0]}-01`;
  const from = `${key}-01`;
  const next = `${keyOf(year, month + 1)}-01`;
  const hasShop = (await pool.query("SELECT to_regclass('shop_orders') IS NOT NULL AS ok")).rows[0].ok;

  const [groupsQ, moneyQ, shopQ, expensesQ, movesQ, countsQ, marksQ, resultsQ, riskQ, readyQ, workQ, trialsQ, cancelledQ, payersQ, waitingQ, subsQ, tasksQ] = await Promise.all([
    pool.query('SELECT g.id, g.coach_id, c.name AS coach FROM groups g LEFT JOIN coaches c ON c.id = g.coach_id'),
    pool.query(`SELECT year, month, group_id, COALESCE(type, 'subscription') AS type, SUM(amount)::float AS total FROM ${ALL_PAYMENTS} a WHERE (year * 12 + month) BETWEEN $1 AND $2 GROUP BY 1, 2, 3, 4`,
      [year * 12 + month - 5, year * 12 + month]),
    hasShop ? pool.query(
      `SELECT to_char(COALESCE(paid_at, updated_at) AT TIME ZONE 'Europe/Kyiv', 'YYYY-MM') AS key, SUM(total_uah - COALESCE(fee_uah, 0))::float AS total FROM shop_orders
        WHERE status <> 'cancelled' AND (paid_at IS NOT NULL OR status = 'done') AND COALESCE(paid_at, updated_at) >= $1::date - 1 GROUP BY 1`, [first]) : { rows: [] },
    pool.query(`SELECT e.id, to_char(e.month, 'YYYY-MM') AS month, to_char(e.until, 'YYYY-MM') AS until, e.monthly, e.kind, e.title, e.amount::float AS amount, e.percent::float AS percent, e.coach_id, c.name AS coach
                  FROM club_expenses e LEFT JOIN coaches c ON c.id = e.coach_id ORDER BY e.kind = 'other', e.id`),
    pool.query(
      `SELECT m.id, m.kind, m.participant_id, to_char(m.date, 'YYYY-MM-DD') AS date, m.group_id, m.group_name, m.coach_id, m.coach_name, m.belt_from, m.belt_to, m.reason,
              COALESCE(p.name, (SELECT d.title FROM deleted_records d WHERE d.kind = 'participant' AND d.data->'row'->>'id' = m.participant_id::text ORDER BY d.id DESC LIMIT 1), 'Учня видалено') AS name, p.id IS NOT NULL AS exists
         FROM student_moves m LEFT JOIN participants p ON p.id = m.participant_id
        WHERE m.kind <> 'start' AND m.date >= $1::date AND m.date < $2::date ORDER BY m.date DESC, m.id DESC`, [from, next]),
    pool.query(
      `SELECT to_char(date, 'YYYY-MM') AS key, COUNT(*) FILTER (WHERE kind = 'in')::int AS joined, COUNT(*) FILTER (WHERE kind = 'out')::int AS gone,
              (SELECT to_char(MIN(date), 'YYYY-MM-DD') FROM student_moves WHERE kind = 'start') AS since
         FROM student_moves WHERE kind IN ('in', 'out') AND date >= $1::date AND date < $2::date GROUP BY 1
       UNION ALL SELECT NULL, 0, 0, (SELECT to_char(MIN(date), 'YYYY-MM-DD') FROM student_moves WHERE kind = 'start')`, [first, next]),
    pool.query(
      `SELECT to_char(a.date, 'YYYY-MM') AS key, p.group_id, COUNT(*) FILTER (WHERE a.status IN ('present', 'late'))::int AS present, COUNT(*) FILTER (WHERE a.status IN ('present', 'late', 'absent'))::int AS seen, COUNT(DISTINCT a.date)::int AS days
         FROM attendance a JOIN participants p ON p.id = a.participant_id WHERE a.date >= $1::date AND a.date < $2::date GROUP BY 1, 2`, [first, next]),
    pool.query(
      `SELECT r.id, r.name AS event, r.type, r.result, to_char(r.date, 'YYYY-MM-DD') AS date, p.name, p.id AS participant_id, p.group_id, g.name AS group_name, g.coach_id
         FROM competitions r JOIN participants p ON p.id = r.participant_id LEFT JOIN groups g ON g.id = p.group_id
        WHERE r.date >= $1::date AND r.date < $2::date ORDER BY r.date DESC, r.id DESC`, [from, next]),
    current ? pool.query(
      `SELECT p.id, p.name, g.name AS group_name, c.name AS coach, COALESCE(NULLIF(p.parent_phone, ''), p.phone) AS phone, to_char(MAX(a.date), 'YYYY-MM-DD') AS last
         FROM participants p JOIN groups g ON g.id = p.group_id LEFT JOIN coaches c ON c.id = g.coach_id
         LEFT JOIN attendance a ON a.participant_id = p.id AND a.status IN ('present', 'late')
        WHERE COALESCE(p.status, 'active') = 'active' AND p.created_at < $1::date - 14
          AND NOT (COALESCE(p.attendance_frozen, FALSE) AND (p.attendance_frozen_until IS NULL OR p.attendance_frozen_until >= $1::date))
          AND (SELECT COUNT(DISTINCT x.date) FROM attendance x JOIN participants q ON q.id = x.participant_id WHERE q.group_id = g.id AND x.date > $1::date - 14) >= 2
        GROUP BY p.id, g.name, c.name HAVING MAX(a.date) IS NULL OR MAX(a.date) < $1::date - 13 ORDER BY MAX(a.date) NULLS FIRST, p.name`, [today]) : { rows: [] },
    current ? pool.query(
      `SELECT p.id, p.name, p.belt, g.name AS group_name, (SELECT COUNT(*)::int FROM attendance a WHERE a.participant_id = p.id AND a.status = 'present' AND a.date >= COALESCE(p.belt_since, p.created_at::date)) AS trainings,
              (SELECT value FROM settings WHERE key = $1) AS rules
         FROM participants p LEFT JOIN groups g ON g.id = p.group_id WHERE COALESCE(p.status, 'active') = 'active' ORDER BY p.name`, [BELT_REQUIREMENTS_KEY]) : { rows: [] },
    current ? pool.query("SELECT COUNT(*)::int AS n FROM homework_assignment_participants WHERE status = 'submitted'") : { rows: [{ n: 0 }] },
    current ? pool.query("SELECT COUNT(*)::int AS n FROM leads WHERE status = 'trial' AND next_date < $1::date", [today]) : { rows: [{ n: 0 }] },
    pool.query('SELECT group_id, COUNT(*)::int AS n FROM training_cancellations WHERE date >= $1::date AND date < $2::date GROUP BY 1', [from, next]),
    pool.query(`SELECT participant_id AS id, array_agg(DISTINCT year * 12 + month) AS m FROM ${ALL_PAYMENTS} a WHERE COALESCE(type, 'subscription') = 'subscription' AND year IS NOT NULL AND month IS NOT NULL GROUP BY 1`),
    pool.query("SELECT wait_group_id AS group_id, COUNT(*)::int AS n FROM leads WHERE status = 'waiting' AND wait_group_id IS NOT NULL GROUP BY 1"),
    pool.query('SELECT coach_id, COUNT(*)::int AS n FROM training_substitutes WHERE date >= $1::date AND date < $2::date AND date <= $3::date GROUP BY 1', [from, next, today]),
    pool.query("SELECT COUNT(*)::int AS n FROM coach_tasks WHERE done_at IS NULL AND due_date < $1::date", [today]),
  ]);

  const coachOf = new Map<number, number>(groupsQ.rows.map((g: any) => [n(g.id), n(g.coach_id)]));
  const shopOf = new Map<string, number>(shopQ.rows.map((r: any) => [r.key, n(r.total)]));
  const moves = new Map<string, any>(countsQ.rows.filter((r: any) => r.key).map((r: any) => [r.key, r]));
  const since: string | null = countsQ.rows[0]?.since || null;
  const coachIncome = (k: string) => {
    const map = new Map<number, number>();
    for (const r of moneyQ.rows) if (keyOf(n(r.year), n(r.month)) === k) { const c = coachOf.get(n(r.group_id)) || 0; map.set(c, (map.get(c) || 0) + n(r.total)); }
    return map;
  };
  // Історія до обліку руху учнів: хто оплатив уперше і хто після оплаченого місяця не продовжив.
  const payers = payersQ.rows.map((r: any) => new Set<number>(r.m.map(Number)));
  const firstPaid = payers.length ? Math.min(...payers.flatMap((p: Set<number>) => [...p])) : Infinity;
  const nowIndex = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7));
  const months = keys.map((k) => {
    const index = Number(k.slice(0, 4)) * 12 + Number(k.slice(5));
    const income = [...coachIncome(k).values()].reduce((a, b) => a + b, 0) + (shopOf.get(k) || 0);
    const list = expensesOf(expensesQ.rows, k, coachIncome(k));
    const marks = marksQ.rows.filter((r: any) => r.key === k);
    const seen = marks.reduce((t: number, r: any) => t + r.seen, 0);
    return {
      key: k, income, expenses: list.length ? list.reduce((t, e) => t + e.sum, 0) : null,
      joined: moves.get(k)?.joined || 0, left: since && k >= since.slice(0, 7) ? moves.get(k)?.gone || 0 : null,
      started: index > firstPaid ? payers.filter((p: Set<number>) => p.has(index) && Math.min(...p) === index).length : null,
      stopped: index > firstPaid && index < nowIndex ? payers.filter((p: Set<number>) => p.has(index - 1) && !p.has(index)).length : null,
      visits: seen ? Math.round((marks.reduce((t: number, r: any) => t + r.present, 0) / seen) * 100) : null,
    };
  });
  const types: Record<string, number> = {};
  for (const r of moneyQ.rows) if (keyOf(n(r.year), n(r.month)) === key) types[r.type] = (types[r.type] || 0) + n(r.total);
  if (shopOf.get(key)) types.shop = shopOf.get(key)!;

  const before = keys[4];
  const perGroup: Record<number, any> = {};
  for (const g of groupsQ.rows) {
    const id = n(g.id);
    const last = marksQ.rows.find((r: any) => r.key === before && n(r.group_id) === id);
    const now = marksQ.rows.find((r: any) => r.key === key && n(r.group_id) === id);
    perGroup[id] = {
      present: now?.present || 0, seen: now?.seen || 0, before_present: last?.present || 0, before_seen: last?.seen || 0,
      joined: movesQ.rows.filter((m: any) => m.kind === 'in' && n(m.group_id) === id).length,
      left: movesQ.rows.filter((m: any) => m.kind === 'out' && n(m.group_id) === id).length,
      belts: movesQ.rows.filter((m: any) => m.kind === 'belt' && n(m.group_id) === id).length,
      medals: resultsQ.rows.filter((r: any) => n(r.group_id) === id && /^\s*[123](?!\d)/.test(String(r.result || ''))).length,
      starts: resultsQ.rows.filter((r: any) => n(r.group_id) === id && !['seminar', 'certification', 'club_event'].includes(r.type)).length,
      waiting: waitingQ.rows.find((r: any) => n(r.group_id) === id)?.n || 0,
      cancelled: cancelledQ.rows.find((r: any) => n(r.group_id) === id)?.n || 0,
      income_before: moneyQ.rows.filter((r: any) => n(r.group_id) === id && keyOf(n(r.year), n(r.month)) === before).reduce((t: number, r: any) => t + n(r.total), 0),
    };
  }
  let rules: Record<string, number> = {};
  try { rules = JSON.parse(readyQ.rows[0]?.rules || '{}') || {}; } catch { rules = {}; }
  const ready = readyQ.rows.map((r: any) => ({ id: r.id, name: r.name, group_name: r.group_name, belt: normalizeBelt(r.belt), trainings: r.trainings, need: n(rules[normalizeBelt(r.belt)]) })).filter((r: any) => r.need > 0 && r.trainings >= r.need);
  const expenses = expensesOf(expensesQ.rows, key, coachIncome(key));
  return {
    months, income_types: types, expenses, since, per_group: perGroup,
    joined: movesQ.rows.filter((m: any) => m.kind === 'in'), left: movesQ.rows.filter((m: any) => m.kind === 'out'), belts: movesQ.rows.filter((m: any) => m.kind === 'belt'),
    results: resultsQ.rows, risk: riskQ.rows, ready, belt_rules: Object.keys(rules).length > 0, homework_waiting: workQ.rows[0].n, trials_late: trialsQ.rows[0].n, substitutes: subsQ.rows, tasks_late: tasksQ.rows[0].n,
  };
}

type Deps = { app: express.Express; pool: any; requireOwner: express.RequestHandler; route: (label: string, run: (req: express.Request, res: express.Response) => Promise<any>) => express.RequestHandler; log: (req: express.Request, text: string, kind: string, id: number | null, details?: any) => any };

export function registerStats({ app, pool, requireOwner, route, log }: Deps) {
  const prevKey = (key: string) => keyOf(Number(key.slice(0, 4)), Number(key.slice(5)) - 1);
  const read = (b: any): { error?: string; month?: string; values?: any[] } => {
    const month = String(b?.month || '');
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return { error: 'Невірний місяць' };
    if (!EXPENSE_KINDS.includes(b.kind)) return { error: 'Оберіть, на що витрата' };
    const coach = b.kind === 'salary' ? Number(b.coach_id) || null : null;
    const percent = b.percent !== undefined && b.percent !== null && b.percent !== '' ? Number(b.percent) : null;
    const amount = percent === null ? Number(b.amount) : null;
    if (percent !== null && (!(percent > 0) || percent > 100)) return { error: 'Відсоток: від 1 до 100' };
    if (percent !== null && !coach) return { error: 'Для відсотка оберіть тренера' };
    if (percent === null && (!(amount! > 0) || amount! > 9999999)) return { error: 'Вкажіть суму' };
    return { month, values: [Boolean(b.monthly), b.kind, String(b.title || '').trim().slice(0, 120) || null, amount, percent, coach] };
  };
  const insert = (db: any, month: string, until: string | null, values: any[], by: string) => db.query(
    `INSERT INTO club_expenses (month, until, monthly, kind, title, amount, percent, coach_id, created_by) VALUES ($1::date, $2::date, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [`${month}-01`, until ? `${until}-01` : null, ...values, by]);
  const author = (req: express.Request) => String((req as any).user?.name || (req as any).user?.login || '');
  const find = async (id: any) => (await pool.query("SELECT id, monthly, kind, title, to_char(month, 'YYYY-MM') AS month, to_char(until, 'YYYY-MM') AS until FROM club_expenses WHERE id = $1", [Number(id) || 0])).rows[0];

  app.post('/api/admin/expenses', requireOwner, route('expense add', async (req, res) => {
    const e = read(req.body);
    if (e.error) return res.status(400).json({ error: e.error });
    const { rows } = await insert(pool, e.month!, null, e.values!, author(req));
    log(req, 'Додано витрату', 'expense', rows[0].id, { month: e.month, kind: req.body.kind });
    res.json({ success: true, id: rows[0].id });
  }));
  // Щомісячна витрата змінюється з обраного місяця: минулі місяці лишаються як були.
  app.put('/api/admin/expenses/:id', requireOwner, route('expense edit', async (req, res) => {
    const e = read(req.body);
    if (e.error) return res.status(400).json({ error: e.error });
    const old = await find(req.params.id);
    if (!old) return res.status(404).json({ error: 'Витрату не знайдено' });
    if (old.monthly && old.month < e.month!) {
      const db = await pool.connect();
      try {
        await db.query('BEGIN');
        await db.query('UPDATE club_expenses SET until = $2::date WHERE id = $1', [old.id, `${prevKey(e.month!)}-01`]);
        await insert(db, e.month!, e.values![0] ? old.until : null, e.values!, author(req));
        await db.query('COMMIT');
      } catch (error) { await db.query('ROLLBACK').catch(() => {}); throw error; } finally { db.release(); }
    } else await pool.query('UPDATE club_expenses SET monthly = $2, kind = $3, title = $4, amount = $5, percent = $6, coach_id = $7 WHERE id = $1', [old.id, ...e.values!]);
    log(req, 'Змінено витрату', 'expense', old.id, { month: e.month, kind: req.body.kind });
    res.json({ success: true });
  }));
  app.delete('/api/admin/expenses/:id', requireOwner, route('expense delete', async (req, res) => {
    const month = String(req.query.month || '');
    const old = await find(req.params.id);
    if (!old || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return res.status(404).json({ error: 'Витрату не знайдено' });
    if (old.monthly && old.month < month) await pool.query('UPDATE club_expenses SET until = $2::date WHERE id = $1', [old.id, `${prevKey(month)}-01`]);
    else await pool.query('DELETE FROM club_expenses WHERE id = $1', [old.id]);
    log(req, 'Прибрано витрату', 'expense', old.id, { month, kind: old.kind });
    res.json({ success: true });
  }));
  app.put('/api/admin/student-moves/:id', requireOwner, route('leave reason', async (req, res) => {
    const reason = req.body?.reason || null;
    if (reason && !REASONS.includes(reason)) return res.status(400).json({ error: 'Невідома причина' });
    const saved = await pool.query("UPDATE student_moves SET reason = $2 WHERE id = $1 AND kind = 'out'", [Number(req.params.id) || 0, reason]);
    if (!saved.rowCount) return res.status(404).json({ error: 'Запис не знайдено' });
    res.json({ success: true });
  }));
}
