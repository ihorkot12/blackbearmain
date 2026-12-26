import { mergeLedgers } from '../_shared/points.js';
import type express from 'express';

// Інструменти для тренера/адміна і батьків:
// - пошук дублів і об'єднання акаунтів (та сама дитина від мами й тата, або брати/сестри в одну сім'ю);
// - правило «скільки тренувань до наступного пояса» і шкала для батьків.

type Deps = {
  app: express.Express;
  pool: any;
  requireStaff: express.RequestHandler;
  requireAdmin: express.RequestHandler;
  getParentParticipantId: (req: express.Request) => Promise<number | null>;
  getParentFamilyParticipantIds: (participantId: number) => Promise<number[]>;
  logAuditAction: (userId: number, role: string, action: string, type: string, entityId?: number, details?: any) => Promise<void> | void;
};

export const BELT_REQUIREMENTS_KEY = 'belt_training_requirements';

export const BELT_FLOW: string[] = [
  'Білий',
  'Оранжевий',
  'Оранжевий зі сріблястою смужкою',
  'Синій',
  'Синій зі сріблястою смужкою',
  'Жовтий',
  'Жовтий зі сріблястою смужкою',
  'Зелений',
  'Зелений зі сріблястою смужкою',
  'Коричневий',
  'Коричневий зі сріблястою смужкою',
  'Чорний',
];

export const normalizeBelt = (belt?: string | null) => {
  const value = String(belt || '').trim();
  if (!value) return 'Білий';
  return value
    .replace(/\s+з[і]?\s+(синьою|жовтою|зеленою|коричневою|золотою|чорною)\s+смужкою/gi, ' зі сріблястою смужкою')
    .replace(/\s+зі\s+смужкою/gi, ' зі сріблястою смужкою');
};

const normalizeName = (name?: string | null) =>
  String(name || '').toLowerCase().replace(/[’'`ʼ]/g, '').replace(/\s+/g, ' ').trim();

let beltSchemaReady: Promise<void> | null = null;
const ensureBeltSchema = (pool: any) => {
  if (!beltSchemaReady) {
    beltSchemaReady = (async () => {
      await pool.query(`ALTER TABLE participants ADD COLUMN IF NOT EXISTS belt_since DATE`);
      await pool.query(`
        CREATE OR REPLACE FUNCTION bbd_set_belt_since() RETURNS trigger AS $$
        BEGIN
          IF NEW.belt IS DISTINCT FROM OLD.belt THEN
            NEW.belt_since := CURRENT_DATE;
          END IF;
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
      `);
      await pool.query(`DROP TRIGGER IF EXISTS bbd_participants_belt_since ON participants`);
      await pool.query(`
        CREATE TRIGGER bbd_participants_belt_since
        BEFORE UPDATE ON participants
        FOR EACH ROW EXECUTE FUNCTION bbd_set_belt_since()
      `);
    })().catch((error) => {
      beltSchemaReady = null;
      throw error;
    });
  }
  return beltSchemaReady;
};

const readRequirements = async (pool: any): Promise<Record<string, number>> => {
  const result = await pool.query('SELECT value FROM settings WHERE key = $1', [BELT_REQUIREMENTS_KEY]);
  if (!result.rows[0]?.value) return {};
  try {
    const parsed = JSON.parse(result.rows[0].value);
    const clean: Record<string, number> = {};
    for (const belt of BELT_FLOW) {
      const n = Math.trunc(Number(parsed?.[belt]));
      if (Number.isFinite(n) && n > 0) clean[belt] = n;
    }
    return clean;
  } catch {
    return {};
  }
};

// Тренер працює тільки зі своїми групами; записи без групи (нові реєстрації) йому теж видно.
const coachScope = (req: express.Request) => {
  const user = (req as any).user;
  return user?.role === 'coach' && user?.coach_id ? Number(user.coach_id) : null;
};

export function registerParticipantTools(deps: Deps) {
  const { app, pool, requireStaff, requireAdmin, getParentParticipantId, getParentFamilyParticipantIds, logAuditAction } = deps;

  // Тригер дати отримання поясу ставимо одразу, щоб наступні зміни поясу вже записувались.
  ensureBeltSchema(pool).catch((error) => console.warn('belt schema init failed', error));

  // ---------- Пояси ----------

  app.get('/api/belt-requirements', requireStaff, async (_req, res) => {
    try {
      res.json({ belts: BELT_FLOW, requirements: await readRequirements(pool) });
    } catch (e) {
      console.error('belt requirements read failed', e);
      res.status(500).json({ error: 'Не вдалося прочитати правила поясів' });
    }
  });

  app.put('/api/belt-requirements', requireAdmin, async (req, res) => {
    const input = req.body?.requirements || {};
    const clean: Record<string, number> = {};
    for (const belt of BELT_FLOW) {
      const n = Math.trunc(Number(input?.[belt]));
      if (Number.isFinite(n) && n > 0 && n <= 1000) clean[belt] = n;
    }
    try {
      await pool.query(
        'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2',
        [BELT_REQUIREMENTS_KEY, JSON.stringify(clean)]
      );
      const user = (req as any).user;
      logAuditAction(user?.id || null, user?.role || 'admin', 'Оновлено правила поясів (тренувань до наступного)', 'settings', undefined, clean);
      res.json({ success: true, requirements: clean });
    } catch (e) {
      console.error('belt requirements save failed', e);
      res.status(500).json({ error: 'Не вдалося зберегти правила поясів' });
    }
  });

  // Шкала для батьків: для кожної дитини сім'ї — пояс, наступний пояс, скільки тренувань уже є і скільки потрібно.
  app.get('/api/parent/belt-scale', async (req, res) => {
    try {
      const participantId = await getParentParticipantId(req);
      if (!participantId) return res.status(401).json({ error: 'Not logged in as parent' });
      await ensureBeltSchema(pool);
      const familyIds = await getParentFamilyParticipantIds(participantId);
      const ids = familyIds.length > 0 ? familyIds : [participantId];
      const requirements = await readRequirements(pool);
      const result = await pool.query(
        `SELECT p.id, p.name, p.belt, COALESCE(p.belt_since, p.created_at::date) AS since,
                (SELECT COUNT(*)::int FROM attendance a
                  WHERE a.participant_id = p.id AND a.status = 'present'
                    AND a.date >= COALESCE(p.belt_since, p.created_at::date)) AS trainings
           FROM participants p
          WHERE p.id = ANY($1::int[])
          ORDER BY p.name ASC`,
        [ids]
      );
      const children = result.rows.map((row: any) => {
        const belt = normalizeBelt(row.belt);
        const index = BELT_FLOW.findIndex((b) => b.toLowerCase() === belt.toLowerCase());
        const nextBelt = index >= 0 && index < BELT_FLOW.length - 1 ? BELT_FLOW[index + 1] : null;
        const required = requirements[belt] || null;
        return {
          id: row.id,
          name: row.name,
          belt,
          nextBelt,
          since: row.since,
          trainings: Number(row.trainings || 0),
          required,
        };
      });
      res.json({ children, configured: Object.keys(requirements).length > 0 });
    } catch (e) {
      console.error('belt scale failed', e);
      res.status(500).json({ error: 'Не вдалося порахувати шкалу поясу' });
    }
  });

  // ---------- Дублі й об'єднання ----------

  // Можливі дублі: однакове ім'я дитини (без урахування регістру й пробілів) у різних записах.
  app.get('/api/admin/participants/duplicates', requireStaff, async (req, res) => {
    try {
      const coachId = coachScope(req);
      const result = await pool.query(
        `SELECT p.id, p.name, p.birthday, p.belt, p.parent_name, p.parent_phone, p.phone, p.parent_login,
                p.created_at, g.name AS group_name
           FROM participants p
           LEFT JOIN groups g ON g.id = p.group_id
          WHERE COALESCE(p.status, 'active') <> 'deleted'
            AND ($1::int IS NULL OR p.group_id IS NULL OR g.coach_id = $1)`,
        [coachId]
      );
      const groups = new Map<string, any[]>();
      for (const row of result.rows) {
        const key = normalizeName(row.name);
        if (!key) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(row);
      }
      const duplicates = Array.from(groups.values())
        .filter((rows) => rows.length > 1)
        .map((rows) => rows.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()));
      res.json({ duplicates });
    } catch (e) {
      console.error('duplicates failed', e);
      res.status(500).json({ error: 'Не вдалося знайти дублі' });
    }
  });

  // Об'єднання двох записів.
  // mode = 'same_child': це та сама дитина. Усе з другого запису (відвідування, оплати, бали, повідомлення,
  //   доступи) переходить у перший, вхід другого з батьків додається як ще один доступ до сім'ї, другий запис видаляється.
  // mode = 'siblings': різні діти однієї сім'ї. Обидва батьки отримують вхід до обох дітей.
  app.post('/api/admin/participants/merge', requireStaff, async (req, res) => {
    const primaryId = Number(req.body?.primary_id);
    const secondaryId = Number(req.body?.secondary_id);
    const mode = req.body?.mode === 'siblings' ? 'siblings' : 'same_child';
    if (!Number.isInteger(primaryId) || !Number.isInteger(secondaryId) || primaryId === secondaryId) {
      return res.status(400).json({ error: 'Оберіть два різні записи' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const both = await client.query('SELECT * FROM participants WHERE id = ANY($1::int[]) FOR UPDATE', [[primaryId, secondaryId]]);
      const primary = both.rows.find((r: any) => Number(r.id) === primaryId);
      const secondary = both.rows.find((r: any) => Number(r.id) === secondaryId);
      if (!primary || !secondary) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Запис не знайдено' });
      }

      const coachId = coachScope(req);
      if (coachId !== null) {
        const scope = await client.query(
          `SELECT p.id, p.group_id, g.coach_id FROM participants p LEFT JOIN groups g ON g.id = p.group_id WHERE p.id = ANY($1::int[])`,
          [[primaryId, secondaryId]]
        );
        const allowed = scope.rows.every((r: any) => r.group_id === null || Number(r.coach_id) === coachId);
        const ownsOne = scope.rows.some((r: any) => r.group_id !== null && Number(r.coach_id) === coachId);
        if (!allowed || !ownsOne) {
          await client.query('ROLLBACK');
          return res.status(403).json({ error: 'Можна об\'єднувати тільки учнів своїх груп' });
        }
      }

      // Усі входи (логін + пароль) кожного запису: основний вхід батьків і додаткові доступи.
      const loginsOf = async (p: any) => {
        const list: Array<{ login: string; password_hash: string; name: string | null; phone: string | null; email: string | null }> = [];
        if (p.parent_login && p.parent_password) {
          list.push({ login: String(p.parent_login), password_hash: String(p.parent_password), name: p.parent_name || null, phone: p.parent_phone || p.phone || null, email: p.email || null });
        }
        const acc = await client.query(
          'SELECT login, password_hash, name, phone, email FROM participant_accesses WHERE participant_id = $1 AND can_login = TRUE',
          [p.id]
        );
        for (const a of acc.rows) list.push({ login: String(a.login), password_hash: String(a.password_hash), name: a.name, phone: a.phone, email: a.email });
        return list;
      };

      const grantLogins = async (targetId: number, target: any, logins: Awaited<ReturnType<typeof loginsOf>>) => {
        let added = 0;
        for (const l of logins) {
          if (!l.login || !l.password_hash) continue;
          if (target.parent_login && String(target.parent_login).toLowerCase() === l.login.toLowerCase()) continue;
          const exists = await client.query(
            'SELECT 1 FROM participant_accesses WHERE participant_id = $1 AND LOWER(login) = LOWER($2)',
            [targetId, l.login]
          );
          if (exists.rows.length > 0) continue;
          await client.query(
            `INSERT INTO participant_accesses (participant_id, access_type, name, phone, login, password_hash, email, can_login)
             VALUES ($1, 'guardian', $2, $3, $4, $5, $6, TRUE)`,
            [targetId, l.name, l.phone, l.login, l.password_hash, l.email]
          );
          added += 1;
        }
        return added;
      };

      const primaryLogins = await loginsOf(primary);
      const secondaryLogins = await loginsOf(secondary);

      if (mode === 'siblings') {
        const a = await grantLogins(primaryId, primary, secondaryLogins);
        const b = await grantLogins(secondaryId, secondary, primaryLogins);
        await client.query('COMMIT');
        const user = (req as any).user;
        logAuditAction(user?.id || null, user?.role || 'admin', `Об'єднано в одну сім'ю: ${primary.name} і ${secondary.name}`, 'participant', primaryId, { secondaryId, mode });
        return res.json({ success: true, mode, accessesAdded: a + b });
      }

      // ----- Та сама дитина -----
      // 1) Рядки, що конфліктували б з унікальними ключами. Присутність не губимо:
      //    якщо в другому записі дитина «є», а в першому ні — перший стає «є».
      await client.query(
        `UPDATE attendance p SET status = 'present'
           FROM attendance s
          WHERE p.participant_id = $1 AND s.participant_id = $2 AND p.date = s.date
            AND s.status = 'present' AND p.status IS DISTINCT FROM 'present'`,
        [primaryId, secondaryId]
      );
      await client.query(
        `DELETE FROM attendance s WHERE s.participant_id = $2
           AND EXISTS (SELECT 1 FROM attendance p WHERE p.participant_id = $1 AND p.date = s.date)`,
        [primaryId, secondaryId]
      );
      const tableExists = async (name: string) => {
        const r = await client.query(`SELECT to_regclass($1) AS t`, [`public.${name}`]);
        return Boolean(r.rows[0]?.t);
      };
      if (await tableExists('homework_assignment_participants')) {
        // Для того самого завдання лишаємо повніший запис (далі за статусом, більше щоденника, хвилин, балів).
        const progressRank = `(CASE status WHEN 'approved' THEN 5 WHEN 'submitted' THEN 4 WHEN 'needs_work' THEN 3 WHEN 'in_progress' THEN 2 WHEN 'assigned' THEN 1 ELSE 0 END)`;
        const score = (alias: string) => `(${progressRank.replace(/status/g, `${alias}.status`)} * 1000000 + COALESCE(jsonb_array_length(${alias}.diary_entries), 0) * 1000 + COALESCE(${alias}.total_minutes, 0) + COALESCE(${alias}.points_awarded, 0))`;
        await client.query(
          `DELETE FROM homework_assignment_participants p
            USING homework_assignment_participants s
            WHERE p.participant_id = $1 AND s.participant_id = $2 AND p.assignment_id = s.assignment_id
              AND ${score('s')} > ${score('p')}`,
          [primaryId, secondaryId]
        );
        await client.query(
          `DELETE FROM homework_assignment_participants s WHERE s.participant_id = $2
             AND EXISTS (SELECT 1 FROM homework_assignment_participants p WHERE p.participant_id = $1 AND p.assignment_id = s.assignment_id)`,
          [primaryId, secondaryId]
        );
      }
      if (await tableExists('telegram_subscriptions')) {
        await client.query(
          `DELETE FROM telegram_subscriptions s WHERE s.participant_id = $2
             AND EXISTS (SELECT 1 FROM telegram_subscriptions p WHERE p.participant_id = $1 AND p.telegram_chat_id = s.telegram_chat_id)`,
          [primaryId, secondaryId]
        );
      }

      // Той самий захід, етап чи опитування в обох записах: лишаємо запис основного.
      for (const [table, key] of [['event_entries', 'event_id'], ['student_steps', 'step'], ['survey_answers', 'survey_id']]) {
        await client.query(`DELETE FROM ${table} s WHERE s.participant_id = $2 AND EXISTS (SELECT 1 FROM ${table} p WHERE p.participant_id = $1 AND p.${key} = s.${key})`, [primaryId, secondaryId]);
      }

      // 2) Доступи другого запису, що збігаються з основним входом першого, — зайві.
      if (primary.parent_login) {
        await client.query(
          'DELETE FROM participant_accesses WHERE participant_id = $1 AND LOWER(login) = LOWER($2)',
          [secondaryId, primary.parent_login]
        );
      }
      await client.query(
        `DELETE FROM participant_accesses s WHERE s.participant_id = $2
           AND EXISTS (SELECT 1 FROM participant_accesses p WHERE p.participant_id = $1 AND LOWER(p.login) = LOWER(s.login))`,
        [primaryId, secondaryId]
      );

      // 3) Переносимо все, що посилається на учня, з другого запису в перший (усі таблиці з participant_id).
      const refs = await client.query(
        `SELECT table_name, column_name FROM information_schema.columns
          WHERE table_schema = 'public'
            AND column_name IN ('participant_id', 'converted_participant_id', 'referrer_id')
            AND table_name <> 'participants'`
      );
      const moved: Record<string, number> = {};
      for (const ref of refs.rows) {
        const table = String(ref.table_name).replace(/[^a-z0-9_]/gi, '');
        const column = String(ref.column_name).replace(/[^a-z0-9_]/gi, '');
        const r = await client.query(`UPDATE "${table}" SET "${column}" = $1 WHERE "${column}" = $2`, [primaryId, secondaryId]);
        if (r.rowCount) moved[`${table}.${column}`] = r.rowCount;
      }

      // 4) Вхід другого з батьків — як ще один доступ до тієї ж дитини.
      const secondaryMainLogin = secondaryLogins.filter((l) => l.login === String(secondary.parent_login || ''));
      const accessesAdded = await grantLogins(primaryId, primary, secondaryMainLogin);

      // 5) Порожні поля першого запису заповнюємо з другого; оплату і бали не губимо.
      await client.query(
        `UPDATE participants p SET
            birthday = COALESCE(p.birthday, s.birthday),
            age = COALESCE(p.age, s.age),
            group_id = COALESCE(p.group_id, s.group_id),
            phone = COALESCE(NULLIF(p.phone, ''), s.phone),
            parent_phone = COALESCE(NULLIF(p.parent_phone, ''), s.parent_phone),
            parent_name = COALESCE(NULLIF(p.parent_name, ''), s.parent_name),
            email = COALESCE(NULLIF(p.email, ''), s.email),
            telegram_chat_id = COALESCE(NULLIF(p.telegram_chat_id, ''), s.telegram_chat_id),
            achievements_text = COALESCE(NULLIF(p.achievements_text, ''), s.achievements_text),
            rank_points = GREATEST(COALESCE(p.rank_points, 0), COALESCE(s.rank_points, 0)),
            payment_status = CASE WHEN p.payment_status = 'paid' OR s.payment_status = 'paid' THEN 'paid' ELSE p.payment_status END,
            updated_at = CURRENT_TIMESTAMP
          FROM participants s
         WHERE p.id = $1 AND s.id = $2`,
        [primaryId, secondaryId]
      );

      // Дубль прибрали, учень нікуди не пішов: у статистиці це не втрата.
      await client.query("SELECT set_config('bbd.quiet', '1', true)");
      await client.query("DELETE FROM student_moves WHERE participant_id = $1", [secondaryId]);
      await client.query('DELETE FROM participants WHERE id = $1', [secondaryId]);
      await mergeLedgers(client, primaryId);
      await client.query('COMMIT');

      const user = (req as any).user;
      logAuditAction(user?.id || null, user?.role || 'admin', `Об'єднано записи однієї дитини: #${secondaryId} → #${primaryId} (${primary.name})`, 'participant', primaryId, { secondaryId, moved, accessesAdded });
      res.json({ success: true, mode, moved, accessesAdded });
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('merge failed', e);
      res.status(500).json({ error: 'Не вдалося об\'єднати записи' });
    } finally {
      client.release();
    }
  });
}
