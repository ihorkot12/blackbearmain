import type express from 'express';
import { kyivToday } from '../_shared/billing.js';
import { inTransaction, saveAttendance } from '../_shared/points.js';
import { shiftDate } from '../_shared/trainings.js';
import { LESSON_AGES, LESSON_ROWS } from './lesson-plans.js';

// «Тренерська»: заміни, завдання тренерам і плани занять.

export const TEAM_SCHEMA = `
  CREATE TABLE IF NOT EXISTS training_substitutes (
    id SERIAL PRIMARY KEY,
    group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    coach_id INTEGER NOT NULL REFERENCES coaches(id) ON DELETE CASCADE,
    note TEXT, created_by TEXT, created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (group_id, date)
  );
  CREATE INDEX IF NOT EXISTS training_substitutes_coach_idx ON training_substitutes (coach_id, date);
  CREATE TABLE IF NOT EXISTS coach_tasks (
    id SERIAL PRIMARY KEY,
    coach_id INTEGER NOT NULL REFERENCES coaches(id) ON DELETE CASCADE,
    title TEXT NOT NULL, details TEXT, due_date DATE, done_at TIMESTAMPTZ, done_note TEXT, created_by TEXT, created_at TIMESTAMPTZ DEFAULT NOW()
  );
  CREATE TABLE IF NOT EXISTS lesson_plans (
    id SERIAL PRIMARY KEY,
    age TEXT NOT NULL, position INTEGER NOT NULL, title TEXT NOT NULL, goal TEXT, blocks JSONB NOT NULL DEFAULT '[]',
    approved BOOLEAN NOT NULL DEFAULT FALSE, updated_at TIMESTAMPTZ DEFAULT NOW()
  );
  CREATE TABLE IF NOT EXISTS lesson_log (
    id SERIAL PRIMARY KEY,
    group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    date DATE NOT NULL, plan_id INTEGER REFERENCES lesson_plans(id) ON DELETE SET NULL,
    coach_name TEXT, note TEXT, created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (group_id, date)
  );
`;
const literal = (v: string) => `'${v.replace(/'/g, "''")}'`;
export const LESSON_SEED = `INSERT INTO lesson_plans (age, position, title, goal, blocks)
  SELECT * FROM (VALUES ${LESSON_ROWS.map((r) => `(${literal(r.age)}, ${r.position}, ${literal(r.title)}, ${literal(r.goal)}, ${literal(JSON.stringify(r.blocks))}::jsonb)`).join(',\n')}) v
  WHERE NOT EXISTS (SELECT 1 FROM lesson_plans);`;

export type ClubDeps = {
  app: express.Express;
  pool: any;
  requireStaff: express.RequestHandler;
  requireOffice: express.RequestHandler;
  requireOwner: express.RequestHandler;
  getParentParticipantId: (req: express.Request) => Promise<number | null>;
  getParentFamilyParticipantIds: (participantId: number) => Promise<number[]>;
  canAccessParticipant: (user: any, participantId: any) => Promise<boolean>;
  notifyParent: (participantId: number, type: string, message: string) => Promise<any>;
  sendCoach: (chatId: string, text: string) => Promise<any>;
  logAuditAction: (...args: any[]) => any;
};
export const makeRoute = (pool: any) => (label: string, run: (req: express.Request, res: express.Response) => Promise<any>): express.RequestHandler => async (req, res) => {
  if (!pool) return res.status(500).json({ error: 'База недоступна' });
  try { await run(req, res); } catch (error) {
    console.error(`${label} failed:`, error);
    if (!res.headersSent) res.status(500).json({ error: 'Не вдалося. Спробуйте ще раз' });
  }
};
export const isDate = (v: unknown): v is string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return false;
  const t = Date.parse(`${v}T12:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
};
export const cut = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max) || null;
export const uaDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', timeZone: 'UTC' });
export const escapeHtml = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Картка тренера; null — адміністратор, йому доступні всі групи. */
export const scopeOf = (req: express.Request): number | null => { const u = (req as any).user; return u?.role === 'coach' ? Number(u.coach_id) || -1 : null; };
/** Одне повідомлення на родину, навіть якщо в клубі двоє дітей. */
export const FAMILY = `COALESCE(NULLIF(regexp_replace(COALESCE(p.parent_phone, ''), '[^0-9]', '', 'g'), ''), NULLIF(LOWER(TRIM(p.parent_login)), ''), 'id' || p.id)`;

export function registerTeam({ app, pool, requireStaff, requireOffice, requireOwner, notifyParent, sendCoach, logAuditAction }: ClubDeps) {
  const route = makeRoute(pool);
  const me = (req: express.Request) => (req as any).user || {};
  const author = (req: express.Request) => String(me(req).name || me(req).login || '');
  const log = (req: express.Request, text: string, kind: string, id: number | null, details = {}) => logAuditAction(me(req).id || null, me(req).role || 'coach', text, kind, id, details);
  const tellCoach = async (coachId: number, text: string) => {
    const chat = (await pool.query('SELECT telegram_chat_id FROM coaches WHERE id = $1', [coachId])).rows[0]?.telegram_chat_id;
    return chat ? Boolean(await sendCoach(String(chat), text).catch(() => false)) : false;
  };

  // ---------- Огляд ----------
  app.get('/api/admin/team', requireStaff, route('team', async (req, res) => {
    const mine = scopeOf(req);
    const today = kyivToday().date;
    const [subs, tasks, coaches, groups] = await Promise.all([
      pool.query(
        `SELECT s.id, s.group_id, to_char(s.date, 'YYYY-MM-DD') AS date, s.coach_id, s.note, g.name AS group_name, g.coach_id AS owner_id, c.name AS coach, o.name AS owner, l.name AS location
           FROM training_substitutes s JOIN groups g ON g.id = s.group_id JOIN coaches c ON c.id = s.coach_id LEFT JOIN coaches o ON o.id = g.coach_id LEFT JOIN locations l ON l.id = g.location_id
          WHERE s.date >= $1::date - 14 AND ($2::int IS NULL OR s.coach_id = $2 OR g.coach_id = $2) ORDER BY s.date, g.order_index, g.id`, [today, mine]),
      pool.query(
        `SELECT t.id, t.coach_id, t.title, t.details, to_char(t.due_date, 'YYYY-MM-DD') AS due_date, t.done_at, t.done_note, t.created_by, c.name AS coach
           FROM coach_tasks t JOIN coaches c ON c.id = t.coach_id
          WHERE ($1::int IS NULL OR t.coach_id = $1) AND (t.done_at IS NULL OR t.done_at > NOW() - INTERVAL '60 days')
          ORDER BY t.done_at IS NOT NULL, t.due_date NULLS LAST, t.id`, [mine]),
      pool.query(`SELECT id, name, telegram_chat_id IS NOT NULL AND telegram_chat_id <> '' AS telegram FROM coaches ORDER BY order_index NULLS LAST, id`),
      pool.query('SELECT g.id, g.name, g.coach_id, c.name AS coach FROM groups g LEFT JOIN coaches c ON c.id = g.coach_id WHERE ($1::int IS NULL OR g.coach_id = $1) ORDER BY g.order_index, g.id', [mine]),
    ]);
    res.json({ today, coach_id: mine, substitutes: subs.rows, tasks: tasks.rows, coaches: coaches.rows, groups: groups.rows });
  }));

  // ---------- Заміни ----------
  app.post('/api/admin/substitutes', requireStaff, route('substitute add', async (req, res) => {
    const { date } = req.body || {};
    const today = kyivToday().date;
    const mine = scopeOf(req);
    const group = (await pool.query('SELECT id, name, coach_id FROM groups WHERE id = $1 AND ($2::int IS NULL OR coach_id = $2)', [Number(req.body?.group_id) || 0, mine])).rows[0];
    if (!group) return res.status(403).json({ error: 'Немає доступу до групи' });
    if (!isDate(date) || date < today || date > shiftDate(today, 60)) return res.status(400).json({ error: 'Оберіть день від сьогодні до двох місяців уперед' });
    const coach = (await pool.query('SELECT id, name FROM coaches WHERE id = $1', [Number(req.body?.coach_id) || 0])).rows[0];
    if (!coach) return res.status(400).json({ error: 'Оберіть, хто замінить' });
    if (Number(coach.id) === Number(group.coach_id)) return res.status(400).json({ error: 'Це і є тренер групи' });
    const saved = await pool.query(
      `INSERT INTO training_substitutes (group_id, date, coach_id, note, created_by) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (group_id, date) DO UPDATE SET coach_id = EXCLUDED.coach_id, note = EXCLUDED.note, created_by = EXCLUDED.created_by RETURNING id`,
      [group.id, date, coach.id, cut(req.body?.note, 500), author(req)]);
    const told = await tellCoach(coach.id, `<b>Заміна</b>\n${uaDay(date)}: група «${escapeHtml(group.name)}».${req.body?.note ? `\n${escapeHtml(cut(req.body.note, 500))}` : ''}\n\nСписок учнів і відмітка: Тренерська → Заміни.`);
    let parents = 0;
    if (req.body?.tell_parents === true) {
      const people = await pool.query(`SELECT DISTINCT ON (${FAMILY}) p.id FROM participants p WHERE p.group_id = $1 AND COALESCE(p.status, 'active') = 'active' ORDER BY ${FAMILY}, p.id`, [group.id]);
      await Promise.allSettled(people.rows.map((p: any) => notifyParent(Number(p.id), 'announcement', `${uaDay(date)} тренування групи «${group.name}» проведе ${coach.name}. Час і зал без змін.`)));
      parents = people.rows.length;
    }
    log(req, `Заміна: ${group.name}, ${coach.name}`, 'training', group.id, { date });
    res.json({ success: true, id: saved.rows[0].id, told, parents });
  }));
  app.delete('/api/admin/substitutes/:id', requireStaff, route('substitute remove', async (req, res) => {
    const gone = (await pool.query(
      `DELETE FROM training_substitutes s USING groups g WHERE s.id = $1 AND g.id = s.group_id AND ($2::int IS NULL OR g.coach_id = $2) RETURNING s.coach_id, to_char(s.date, 'YYYY-MM-DD') AS date, g.name, g.id AS group_id`,
      [Number(req.params.id) || 0, scopeOf(req)])).rows[0];
    if (!gone) return res.status(404).json({ error: 'Заміну не знайдено' });
    const told = gone.date >= kyivToday().date ? await tellCoach(gone.coach_id, `<b>Заміну скасовано</b>\n${uaDay(gone.date)}: група «${escapeHtml(gone.name)}».`) : false;
    log(req, `Скасовано заміну: ${gone.name}`, 'training', gone.group_id, { date: gone.date });
    res.json({ success: true, told });
  }));

  /** Хто замінює, бачить лише імена, телефон і здоровʼя цієї групи і лише в день заняття та наступні два дні. */
  const sheetOf = async (req: express.Request, id: number) => {
    const mine = scopeOf(req);
    const today = kyivToday().date;
    const s = (await pool.query(
      `SELECT s.id, s.group_id, to_char(s.date, 'YYYY-MM-DD') AS date, s.coach_id, s.note, g.name AS group_name FROM training_substitutes s JOIN groups g ON g.id = s.group_id
        WHERE s.id = $1 AND ($2::int IS NULL OR s.coach_id = $2 OR g.coach_id = $2)`, [id, mine])).rows[0];
    if (!s) return { error: 'Заміну не знайдено', code: 404 };
    if (mine !== null && Number(s.coach_id) === mine && (today < s.date || today > shiftDate(s.date, 2))) return { error: today < s.date ? `Список відкриється ${uaDay(s.date)}` : 'Відмітити вже не можна: минуло понад два дні', code: 409 };
    return { s };
  };
  app.get('/api/admin/substitutes/:id/sheet', requireStaff, route('substitute sheet', async (req, res) => {
    const found = await sheetOf(req, Number(req.params.id) || 0);
    if (!found.s) return res.status(found.code!).json({ error: found.error });
    const people = await pool.query(
      `SELECT p.id, p.name, p.belt, COALESCE(NULLIF(p.parent_phone, ''), p.phone) AS phone, a.status,
              (SELECT string_agg(h.note, '; ') FROM participant_health_records h WHERE h.participant_id = p.id AND h.status <> 'rejected' AND COALESCE(h.note, '') <> '' AND h.valid_until >= CURRENT_DATE) AS health
         FROM participants p LEFT JOIN LATERAL (SELECT status FROM attendance WHERE participant_id = p.id AND date = $2::date ORDER BY id DESC LIMIT 1) a ON TRUE
        WHERE p.group_id = $1 AND COALESCE(p.status, 'active') IN ('active', 'new') ORDER BY p.name`, [found.s.group_id, found.s.date]).catch(async (e: any) => {
      if (e?.code !== '42P01') throw e; // модуль здоровʼя ще не запускали
      return pool.query(`SELECT p.id, p.name, p.belt, COALESCE(NULLIF(p.parent_phone, ''), p.phone) AS phone, a.status, NULL AS health FROM participants p LEFT JOIN LATERAL (SELECT status FROM attendance WHERE participant_id = p.id AND date = $2::date ORDER BY id DESC LIMIT 1) a ON TRUE WHERE p.group_id = $1 AND COALESCE(p.status, 'active') IN ('active', 'new') ORDER BY p.name`, [found.s.group_id, found.s.date]);
    });
    res.json({ ...found.s, people: people.rows });
  }));
  app.post('/api/admin/substitutes/:id/mark', requireStaff, route('substitute mark', async (req, res) => {
    const found = await sheetOf(req, Number(req.params.id) || 0);
    if (!found.s) return res.status(found.code!).json({ error: found.error });
    const status = req.body?.status ?? null;
    if (status !== null && !['present', 'absent', 'excused', 'late'].includes(String(status))) return res.status(400).json({ error: 'Невідома відмітка' });
    const person = (await pool.query('SELECT id FROM participants WHERE id = $1 AND group_id = $2', [Number(req.body?.participant_id) || 0, found.s.group_id])).rows[0];
    if (!person) return res.status(404).json({ error: 'Учня немає в цій групі' });
    await inTransaction(pool, (db: any) => saveAttendance(db, { participantId: Number(person.id), date: found.s.date, status, notes: null, coachId: me(req).role === 'coach' ? me(req).id : null }));
    log(req, `Відмічено відвідування: ${status || 'знято'}`, 'attendance', person.id, { date: found.s.date, substitute: true });
    res.json({ success: true });
  }));

  // ---------- Завдання ----------
  app.post('/api/admin/coach-tasks', requireOffice, route('task add', async (req, res) => {
    const title = cut(req.body?.title, 200);
    const due = req.body?.due_date || null;
    if (!title) return res.status(400).json({ error: 'Напишіть, що зробити' });
    if (due && !isDate(due)) return res.status(400).json({ error: 'Перевірте дату' });
    const ids = [...new Set<number>((Array.isArray(req.body?.coach_ids) ? req.body.coach_ids : []).map(Number))].filter(Number.isInteger);
    const coaches = (await pool.query('SELECT id, name FROM coaches WHERE id = ANY($1::int[])', [ids])).rows;
    if (!coaches.length) return res.status(400).json({ error: 'Оберіть тренера' });
    const details = cut(req.body?.details, 2000);
    let told = 0;
    for (const c of coaches) {
      await pool.query('INSERT INTO coach_tasks (coach_id, title, details, due_date, created_by) VALUES ($1, $2, $3, $4, $5)', [c.id, title, details, due, author(req)]);
      if (await tellCoach(c.id, `<b>Завдання</b>\n${escapeHtml(title)}${details ? `\n${escapeHtml(details)}` : ''}${due ? `\nЗробити до ${uaDay(due)}` : ''}`)) told += 1;
    }
    log(req, `Завдання тренеру: ${title}`, 'coach_task', null, { coaches: coaches.map((c: any) => c.name) });
    res.json({ success: true, added: coaches.length, told });
  }));
  app.post('/api/admin/coach-tasks/:id/done', requireStaff, route('task done', async (req, res) => {
    const done = req.body?.done !== false;
    const r = await pool.query(
      `UPDATE coach_tasks SET done_at = CASE WHEN $2 THEN NOW() END, done_note = CASE WHEN $2 THEN $3 END WHERE id = $1 AND ($4::int IS NULL OR coach_id = $4)`,
      [Number(req.params.id) || 0, done, cut(req.body?.note, 500), scopeOf(req)]);
    if (!r.rowCount) return res.status(404).json({ error: 'Завдання не знайдено' });
    res.json({ success: true });
  }));
  app.delete('/api/admin/coach-tasks/:id', requireOffice, route('task delete', async (req, res) => {
    const r = await pool.query('DELETE FROM coach_tasks WHERE id = $1', [Number(req.params.id) || 0]);
    if (!r.rowCount) return res.status(404).json({ error: 'Завдання не знайдено' });
    res.json({ success: true });
  }));

  // ---------- Плани занять ----------
  app.get('/api/admin/lesson-plans', requireStaff, route('lesson plans', async (req, res) => {
    const mine = scopeOf(req);
    const owner = me(req).is_owner === true;
    const [plans, last] = await Promise.all([
      pool.query('SELECT id, age, position, title, goal, blocks, approved FROM lesson_plans WHERE ($1 OR approved) ORDER BY age, position, id', [owner]),
      pool.query(
        `SELECT g.id AS group_id, g.name, ROUND(AVG(p.age))::int AS age, (SELECT COUNT(*)::int FROM lesson_log x WHERE x.group_id = g.id) AS done,
                l.plan_id, l.date, l.coach_name, l.note, l.title
           FROM groups g LEFT JOIN participants p ON p.group_id = g.id AND COALESCE(p.status, 'active') = 'active'
           LEFT JOIN LATERAL (SELECT x.plan_id, to_char(x.date, 'YYYY-MM-DD') AS date, x.coach_name, x.note, lp.title FROM lesson_log x LEFT JOIN lesson_plans lp ON lp.id = x.plan_id WHERE x.group_id = g.id ORDER BY x.date DESC LIMIT 1) l ON TRUE
          WHERE ($1::int IS NULL OR g.coach_id = $1 OR EXISTS (SELECT 1 FROM training_substitutes s WHERE s.group_id = g.id AND s.coach_id = $1 AND s.date = $2::date))
          GROUP BY g.id, l.plan_id, l.date, l.coach_name, l.note, l.title ORDER BY g.order_index, g.id`, [mine, kyivToday().date]),
    ]);
    res.json({ owner, ages: LESSON_AGES, plans: plans.rows, groups: last.rows, today: kyivToday().date });
  }));
  const readPlan = (b: any) => {
    const title = cut(b?.title, 120);
    if (!title) return { error: 'Напишіть назву заняття' };
    if (!Object.hasOwn(LESSON_AGES, String(b?.age))) return { error: 'Оберіть вік' };
    const blocks = (Array.isArray(b?.blocks) ? b.blocks : []).slice(0, 14).map((x: any) => ({ minutes: Math.min(120, Math.max(0, Math.round(Number(x?.minutes) || 0))), title: cut(x?.title, 80) || '', text: cut(x?.text, 1500) || '' })).filter((x: any) => x.title || x.text);
    if (!blocks.length) return { error: 'Додайте хоча б одну частину заняття' };
    return { plan: { title, age: String(b.age), goal: cut(b?.goal, 300), blocks } };
  };
  app.post('/api/admin/lesson-plans', requireOwner, route('plan add', async (req, res) => {
    const { error, plan } = readPlan(req.body);
    if (!plan) return res.status(400).json({ error });
    const r = await pool.query(`INSERT INTO lesson_plans (age, position, title, goal, blocks) VALUES ($1, (SELECT COALESCE(MAX(position), 0) + 1 FROM lesson_plans WHERE age = $1), $2, $3, $4) RETURNING id`, [plan.age, plan.title, plan.goal, JSON.stringify(plan.blocks)]);
    res.json({ success: true, id: r.rows[0].id });
  }));
  app.put('/api/admin/lesson-plans/:id', requireOwner, route('plan save', async (req, res) => {
    const id = Number(req.params.id) || 0;
    if (Object.keys(req.body || {}).length === 1 && typeof req.body.approved === 'boolean') {
      const r = await pool.query('UPDATE lesson_plans SET approved = $2, updated_at = NOW() WHERE id = $1', [id, req.body.approved]);
      return r.rowCount ? res.json({ success: true }) : res.status(404).json({ error: 'Заняття не знайдено' });
    }
    const { error, plan } = readPlan(req.body);
    if (!plan) return res.status(400).json({ error });
    const r = await pool.query('UPDATE lesson_plans SET age = $2, title = $3, goal = $4, blocks = $5, updated_at = NOW() WHERE id = $1', [id, plan.age, plan.title, plan.goal, JSON.stringify(plan.blocks)]);
    if (!r.rowCount) return res.status(404).json({ error: 'Заняття не знайдено' });
    res.json({ success: true });
  }));
  app.delete('/api/admin/lesson-plans/:id', requireOwner, route('plan delete', async (req, res) => {
    const r = await pool.query('DELETE FROM lesson_plans WHERE id = $1', [Number(req.params.id) || 0]);
    res.status(r.rowCount ? 200 : 404).json(r.rowCount ? { success: true } : { error: 'Заняття не знайдено' });
  }));
  app.post('/api/admin/lesson-log', requireStaff, route('lesson log', async (req, res) => {
    const mine = scopeOf(req);
    const today = kyivToday().date;
    const date = req.body?.date || today;
    if (!isDate(date) || date > today || date < shiftDate(today, -14)) return res.status(400).json({ error: 'Заняття можна записати за останні два тижні' });
    const group = (await pool.query(
      `SELECT g.id, g.name FROM groups g WHERE g.id = $1 AND ($2::int IS NULL OR g.coach_id = $2 OR EXISTS (SELECT 1 FROM training_substitutes s WHERE s.group_id = g.id AND s.coach_id = $2 AND s.date = $3::date))`,
      [Number(req.body?.group_id) || 0, mine, date])).rows[0];
    if (!group) return res.status(403).json({ error: 'Немає доступу до групи' });
    const plan = (await pool.query('SELECT id FROM lesson_plans WHERE id = $1 AND (approved OR $2)', [Number(req.body?.plan_id) || 0, me(req).is_owner === true])).rows[0];
    if (!plan) return res.status(400).json({ error: 'Оберіть заняття' });
    await pool.query(
      `INSERT INTO lesson_log (group_id, date, plan_id, coach_name, note) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (group_id, date) DO UPDATE SET plan_id = EXCLUDED.plan_id, coach_name = EXCLUDED.coach_name, note = EXCLUDED.note`, [group.id, date, plan.id, author(req), cut(req.body?.note, 1000)]);
    res.json({ success: true });
  }));
}
