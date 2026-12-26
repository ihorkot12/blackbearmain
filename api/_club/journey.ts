import { BELT_FLOW, normalizeBelt } from '../_admin/participant-tools.js';
import { kyivToday } from '../_shared/billing.js';
import { EVENT_KINDS, type EventKind } from '../_shared/club-events.js';
import { eventPoints, inTransaction, setReferencePoints } from '../_shared/points.js';
import { shiftDate } from '../_shared/trainings.js';
import { cut, isDate, makeRoute, scopeOf, type ClubDeps } from './team.js';

// Шлях учня від пробного до змагань, запис на події й атестація до присвоєння поясу.

export const JOURNEY_SCHEMA = `
  ALTER TABLE participants ADD COLUMN IF NOT EXISTS started_on DATE;
  CREATE TABLE IF NOT EXISTS student_steps (
    participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    step TEXT NOT NULL, date DATE NOT NULL, set_by TEXT, PRIMARY KEY (participant_id, step)
  );
  CREATE TABLE IF NOT EXISTS event_entries (
    id SERIAL PRIMARY KEY,
    event_id INTEGER NOT NULL REFERENCES club_events(id) ON DELETE CASCADE,
    participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'going', added_by TEXT NOT NULL DEFAULT 'parent',
    allowed BOOLEAN, marks JSONB NOT NULL DEFAULT '{}', result TEXT, belt_to TEXT, comment TEXT,
    payment_id INTEGER, awarded_at TIMESTAMPTZ, competition_id INTEGER, created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (event_id, participant_id)
  );
`;
type Weeks = Record<'4-7' | '7-12' | '12+', number>;
/** from / to — з якого віку етап потрібен і до якого. */
type Step = { id: string; title: string; auto: boolean; from?: number; to?: number; weeks: Weeks };
export const STEPS_KEY = 'journey_steps';
/** Строки з каркаса клубу (верхня межа, у тижнях): кімоно на 10-му занятті, «лапа» 2–3 місяці, старт 3–4, 10 кю 4–7. Головний тренер змінює їх у «Шляху учня». */
const STEPS: Step[] = [
  { id: 'kimono', title: 'Кімоно і білий пояс', auto: false, weeks: { '4-7': 4, '7-12': 4, '12+': 4 } },
  { id: 'paw', title: 'Перша «лапа»', auto: false, to: 12, weeks: { '4-7': 13, '7-12': 13, '12+': 13 } },
  { id: 'gear', title: 'Захисне спорядження', auto: false, from: 7, weeks: { '4-7': 13, '7-12': 13, '12+': 9 } },
  { id: 'competition', title: 'Перший старт', auto: true, weeks: { '4-7': 17, '7-12': 17, '12+': 13 } },
  { id: 'belt', title: 'Перша атестація, 10 кю', auto: true, from: 6, weeks: { '4-7': 30, '7-12': 26, '12+': 26 } },
];
const readSteps = async (pool: any): Promise<Step[]> => {
  let saved: any = {};
  try { saved = JSON.parse((await pool.query('SELECT value FROM settings WHERE key = $1', [STEPS_KEY])).rows[0]?.value || '{}') || {}; } catch { saved = {}; }
  const week = (v: any, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 1 && n <= 260 ? n : d; };
  return STEPS.map((s) => ({ ...s, weeks: { '4-7': week(saved[s.id]?.['4-7'], s.weeks['4-7']), '7-12': week(saved[s.id]?.['7-12'], s.weeks['7-12']), '12+': week(saved[s.id]?.['12+'], s.weeks['12+']) } }));
};
const bandOf = (age: any): keyof Weeks => { const n = Number(age); return n && n < 7 ? '4-7' : n && n < 12 ? '7-12' : '12+'; };
const nextBelt = (belt: any) => { const i = BELT_FLOW.findIndex((b) => b.toLowerCase() === normalizeBelt(belt).toLowerCase()); return i >= 0 ? BELT_FLOW[Math.min(i + 1, BELT_FLOW.length - 1)] : BELT_FLOW[1]; };
export const EXAM_MARKS: Record<string, string> = { kihon: 'Кіхон', kata: 'Ката', kumite: 'Куміте', fitness: 'Фізпідготовка' };
const TYPE_OF: Record<string, string> = { exam: 'certification', tournament: 'competition', seminar: 'seminar', camp: 'club_event', party: 'club_event', other: 'club_event' };

export function registerJourney({ app, pool, requireStaff, requireOwner, canAccessParticipant, getParentParticipantId, getParentFamilyParticipantIds, notifyParent, logAuditAction }: ClubDeps) {
  const route = makeRoute(pool);
  const me = (req: any) => req.user || {};
  const log = (req: any, text: string, kind: string, id: number | null, details = {}) => logAuditAction(me(req).id || null, me(req).role || 'coach', text, kind, id, details);

  // ---------- Шлях учня ----------
  app.get('/api/admin/journey', requireStaff, route('journey', async (req, res) => {
    const today = kyivToday().date;
    const [steps, people, done] = await Promise.all([
      readSteps(pool),
      pool.query(
        `SELECT p.id, p.name, COALESCE(EXTRACT(YEAR FROM AGE(p.birthday))::int, p.age) AS age, to_char(p.birthday, 'YYYY-MM-DD') AS birthday, p.belt, g.name AS group_name, c.name AS coach, to_char(COALESCE(p.started_on, LEAST(p.created_at::date, (SELECT MIN(a.date) FROM attendance a WHERE a.participant_id = p.id AND a.status IN ('present', 'late')))), 'YYYY-MM-DD') AS started,
                p.started_on IS NOT NULL AS exact, to_char(p.belt_since, 'YYYY-MM-DD') AS belt_since,
                (SELECT to_char(MIN(x.date), 'YYYY-MM-DD') FROM competitions x WHERE x.participant_id = p.id AND x.type = 'competition') AS competed
           FROM participants p LEFT JOIN groups g ON g.id = p.group_id LEFT JOIN coaches c ON c.id = g.coach_id
          WHERE COALESCE(p.status, 'active') = 'active' AND ($1::int IS NULL OR g.coach_id = $1) ORDER BY p.name`, [scopeOf(req)]),
      pool.query(`SELECT participant_id, step, to_char(date, 'YYYY-MM-DD') AS date FROM student_steps`),
    ]);
    const manual = new Map<string, string>(done.rows.map((r: any) => [`${r.participant_id}|${r.step}`, r.date]));
    const students = people.rows.map((p: any) => {
      const band = bandOf(p.age);
      const age = Number(p.age) || 0;
      const belted = normalizeBelt(p.belt) !== 'Білий';
      const list = steps.filter((s) => manual.has(`${p.id}|${s.id}`) || !((age && s.from && age < s.from) || (s.to && (belted || age >= s.to)))).map((s) => {
        const auto = s.id === 'belt' ? (belted ? p.belt_since || 'yes' : null) : s.id === 'competition' ? p.competed : null;
        const at = auto || manual.get(`${p.id}|${s.id}`) || null;
        // Хто почав раніше потрібного віку, для того строк іде від дня народження.
        const ripe = s.from && p.birthday ? `${Number(p.birthday.slice(0, 4)) + s.from}${p.birthday.slice(4).replace('-02-29', '-02-28')}` : '';
        const due = p.started ? shiftDate(ripe > p.started ? ripe : p.started, s.weeks[band] * 7) : null;
        return { id: s.id, done: Boolean(at), date: at === 'yes' ? null : at, due, late: !at && Boolean(due) && due! < today };
      });
      const next = list.find((s) => !s.done) || null;
      return { id: p.id, name: p.name, age: p.age, band, group_name: p.group_name, coach: p.coach, started: p.started, exact: p.exact, steps: list, next: next?.id || null, late: Boolean(next?.late), due: next?.due || null };
    });
    res.json({ today, owner: me(req).is_owner === true, steps, students });
  }));
  app.put('/api/admin/journey/steps', requireOwner, route('journey steps', async (req, res) => {
    const clean: any = {};
    for (const s of STEPS) { clean[s.id] = {}; for (const band of ['4-7', '7-12', '12+']) { const n = Math.round(Number(req.body?.[s.id]?.[band])); if (!(n >= 1 && n <= 260)) return res.status(400).json({ error: 'Строк: від 1 до 260 тижнів' }); clean[s.id][band] = n; } }
    await pool.query('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2', [STEPS_KEY, JSON.stringify(clean)]);
    log(req, 'Змінено строки шляху учня', 'settings', null, clean);
    res.json({ success: true });
  }));
  /** Для тих, хто займається давно: відмітити етап одразу всім зі списку. */
  app.post('/api/admin/journey/bulk', requireStaff, route('journey bulk', async (req, res) => {
    if (!STEPS.some((s) => s.id === req.body?.step && !s.auto)) return res.status(400).json({ error: 'Цей етап рахується сам' });
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(Number).filter(Number.isInteger).slice(0, 1000);
    const r = await pool.query(
      `INSERT INTO student_steps (participant_id, step, date, set_by) SELECT p.id, $2, $3, $4 FROM participants p LEFT JOIN groups g ON g.id = p.group_id WHERE p.id = ANY($1::int[]) AND ($5::int IS NULL OR g.coach_id = $5) ON CONFLICT DO NOTHING`,
      [ids, req.body.step, kyivToday().date, String(me(req).name || ''), scopeOf(req)]);
    log(req, `Етап «${STEPS.find((s) => s.id === req.body.step)!.title}» відмічено: ${r.rowCount}`, 'participant', null);
    res.json({ success: true, count: r.rowCount });
  }));
  app.put('/api/admin/journey/:id', requireStaff, route('journey mark', async (req, res) => {
    const id = Number(req.params.id) || 0;
    if (!id || !(await canAccessParticipant(me(req), id))) return res.status(403).json({ error: 'Немає доступу' });
    const today = kyivToday().date;
    if (req.body?.started !== undefined) {
      if (!isDate(req.body.started) || req.body.started > today || req.body.started < '1990-01-01') return res.status(400).json({ error: 'Перевірте дату' });
      await pool.query('UPDATE participants SET started_on = $2 WHERE id = $1', [id, req.body.started]);
      return res.json({ success: true });
    }
    if (!STEPS.some((s) => s.id === req.body?.step && !s.auto)) return res.status(400).json({ error: 'Цей етап рахується сам: з поясу або результату змагань' });
    if (req.body.done === false) await pool.query('DELETE FROM student_steps WHERE participant_id = $1 AND step = $2', [id, req.body.step]);
    else await pool.query('INSERT INTO student_steps (participant_id, step, date, set_by) VALUES ($1, $2, $3, $4) ON CONFLICT (participant_id, step) DO NOTHING', [id, req.body.step, today, String(me(req).name || '')]);
    res.json({ success: true });
  }));

  // ---------- Запис на події ----------
  const EVENT = `SELECT e.id, e.kind, e.title, to_char(e.date, 'YYYY-MM-DD') AS date, to_char(COALESCE(e.end_date, e.date), 'YYYY-MM-DD') AS last, to_char(e.deadline, 'YYYY-MM-DD') AS deadline, e.price_uah, e.group_ids FROM club_events e WHERE e.id = $1`;
  const findEvent = async (id: unknown) => (await pool.query(EVENT, [Number.isInteger(Number(id)) ? Number(id) : 0])).rows[0] || null;
  const fits = (e: any, groupId: any) => !e.group_ids.length || e.group_ids.map(Number).includes(Number(groupId));

  app.get('/api/parent/event-entries', route('parent entries', async (req, res) => {
    const own = await getParentParticipantId(req);
    if (!own) return res.status(401).json({ error: 'Not logged in as parent' });
    const family = await getParentFamilyParticipantIds(own);
    const today = kyivToday().date;
    const [events, kids, entries] = await Promise.all([
      pool.query(`SELECT e.id, e.kind, to_char(e.date, 'YYYY-MM-DD') AS date, to_char(e.deadline, 'YYYY-MM-DD') AS deadline, e.price_uah, e.group_ids FROM club_events e WHERE COALESCE(e.end_date, e.date) >= $1::date`, [today]),
      pool.query(`SELECT id, name, group_id FROM participants WHERE id = ANY($1::int[]) AND COALESCE(status, 'active') = 'active' ORDER BY id`, [family]),
      pool.query('SELECT event_id, participant_id, status, allowed, payment_id IS NOT NULL AS paid, result FROM event_entries WHERE participant_id = ANY($1::int[])', [family]),
    ]);
    res.json(events.rows.map((e: any) => ({
      id: e.id, exam: e.kind === 'exam', open: today <= (e.deadline || e.date),
      kids: kids.rows.filter((k: any) => fits(e, k.group_id)).map((k: any) => { const x = entries.rows.find((r: any) => r.event_id === e.id && r.participant_id === k.id); return { id: k.id, name: k.name, status: x?.status || null, allowed: x?.allowed ?? null, paid: x?.paid || false }; }),
    })).filter((e: any) => e.kids.length));
  }));
  app.post('/api/parent/event-entries/:id', route('parent entry', async (req, res) => {
    const own = await getParentParticipantId(req);
    if (!own) return res.status(401).json({ error: 'Not logged in as parent' });
    const family = await getParentFamilyParticipantIds(own);
    const childId = Number(req.body?.participant_id) || 0;
    const e = await findEvent(req.params.id);
    const child = family.map(Number).includes(childId) ? (await pool.query(`SELECT id, group_id FROM participants WHERE id = $1 AND COALESCE(status, 'active') = 'active'`, [childId])).rows[0] : null;
    if (!e || !child || !fits(e, child.group_id)) return res.status(404).json({ error: 'Подію не знайдено' });
    if (kyivToday().date > (e.deadline || e.date)) return res.status(409).json({ error: 'Запис уже закрито. Напишіть тренеру в чат' });
    const going = req.body?.going === true;
    const old = (await pool.query('SELECT payment_id, allowed FROM event_entries WHERE event_id = $1 AND participant_id = $2', [e.id, childId])).rows[0];
    if (!going && old?.payment_id) return res.status(409).json({ error: 'Внесок уже сплачено. Напишіть тренеру в чат, якщо не зможете' });
    await pool.query(
      `INSERT INTO event_entries (event_id, participant_id, status, added_by) VALUES ($1, $2, $3, 'parent') ON CONFLICT (event_id, participant_id) DO UPDATE SET status = EXCLUDED.status`, [e.id, childId, going ? 'going' : 'declined']);
    res.json({ success: true });
  }));

  /** Тренер бачить у події лише своїх учнів; адміністратор усіх. */
  app.get('/api/admin/club-events/:id/entries', requireStaff, route('event entries', async (req, res) => {
    const e = await findEvent(req.params.id);
    if (!e) return res.status(404).json({ error: 'Подію не знайдено' });
    const people = await pool.query(
      `SELECT p.id, p.name, p.belt, COALESCE(EXTRACT(YEAR FROM AGE(p.birthday))::int, p.age) AS age, g.name AS group_name, x.status, x.added_by, x.allowed, x.marks, x.result, x.belt_to, x.comment, x.awarded_at IS NOT NULL AS awarded, y.amount::float AS paid,
              COALESCE(NULLIF(LEFT(regexp_replace(p.exam_readiness::text, '[^0-9].*$', ''), 3), '')::int, 0) AS readiness, (SELECT COUNT(*)::int FROM attendance a WHERE a.participant_id = p.id AND a.status IN ('present', 'late') AND a.date >= COALESCE(p.belt_since, p.created_at::date)) AS trainings
         FROM participants p LEFT JOIN groups g ON g.id = p.group_id LEFT JOIN event_entries x ON x.participant_id = p.id AND x.event_id = $1 LEFT JOIN payments y ON y.id = x.payment_id
        WHERE ($2::int IS NULL OR g.coach_id = $2) AND (x.id IS NOT NULL OR (COALESCE(p.status, 'active') = 'active' AND (cardinality($3::int[]) = 0 OR p.group_id = ANY($3::int[])))) ORDER BY p.name`, [e.id, scopeOf(req), e.group_ids]);
    res.json({ viewer: me(req).role === 'manager' ? 'manager' : 'staff', event: { ...e, label: EVENT_KINDS[e.kind as EventKind] }, today: kyivToday().date, marks: EXAM_MARKS, belts: BELT_FLOW, people: people.rows.map((p: any) => ({ ...p, belt: normalizeBelt(p.belt), next_belt: nextBelt(p.belt) })) });
  }));
  app.put('/api/admin/club-events/:id/entries/:pid', requireStaff, route('event entry', async (req, res) => {
    const pid = Number(req.params.pid) || 0;
    const e = await findEvent(req.params.id);
    if (!e) return res.status(404).json({ error: 'Подію не знайдено' });
    if (!(await canAccessParticipant(me(req), pid))) return res.status(403).json({ error: 'Немає доступу до учня' });
    const b = req.body || {};
    if (me(req).role === 'manager' && ['allowed', 'marks', 'belt_to', 'result', 'paid'].some((k) => b[k] !== undefined)) return res.status(403).json({ error: 'Допуск, оцінки й внески ставить тренер' });
    const out = await inTransaction(pool, async (db: any): Promise<{ error?: string; code?: number }> => {
      const person = (await db.query('SELECT id, name, belt FROM participants WHERE id = $1', [pid])).rows[0];
      if (!person) return { error: 'Учня не знайдено', code: 404 };
      await db.query(`INSERT INTO event_entries (event_id, participant_id, status, added_by) VALUES ($1, $2, 'going', 'staff') ON CONFLICT DO NOTHING`, [e.id, pid]);
      const x = (await db.query('SELECT * FROM event_entries WHERE event_id = $1 AND participant_id = $2 FOR UPDATE', [e.id, pid])).rows[0];
      if (x.awarded_at && ['status', 'result', 'belt_to', 'marks', 'allowed'].some((k) => b[k] !== undefined)) return { error: 'Результат уже зараховано. Змінити пояс можна в картці учня', code: 409 };
      if (b.status !== undefined) {
        if (!['going', 'declined'].includes(b.status)) return { error: 'Невідомий стан', code: 400 };
        if (b.status === 'declined' && x.payment_id) return { error: 'Спершу зніміть внесок', code: 409 };
        await db.query('UPDATE event_entries SET status = $2 WHERE id = $1', [x.id, b.status]);
      }
      if (b.allowed !== undefined) await db.query('UPDATE event_entries SET allowed = $2 WHERE id = $1', [x.id, b.allowed === null ? null : Boolean(b.allowed)]);
      if (b.comment !== undefined) await db.query('UPDATE event_entries SET comment = $2 WHERE id = $1', [x.id, cut(b.comment, 500)]);
      if (b.marks !== undefined) {
        const marks: any = {};
        for (const k of Object.keys(EXAM_MARKS)) { const n = Number(b.marks?.[k]); if (Number.isInteger(n) && n >= 1 && n <= 5) marks[k] = n; }
        await db.query('UPDATE event_entries SET marks = $2 WHERE id = $1', [x.id, JSON.stringify(marks)]);
      }
      if (b.belt_to !== undefined) {
        if (b.belt_to && !BELT_FLOW.includes(b.belt_to)) return { error: 'Невідомий пояс', code: 400 };
        await db.query('UPDATE event_entries SET belt_to = $2 WHERE id = $1', [x.id, b.belt_to || null]);
      }
      if (b.result !== undefined) {
        const allowedResults = e.kind === 'exam' ? ['passed', 'failed'] : e.kind === 'tournament' ? ['1 місце', '2 місце', '3 місце', 'участь'] : ['участь'];
        if (b.result && !allowedResults.includes(b.result)) return { error: 'Невідомий результат', code: 400 };
        await db.query(`UPDATE event_entries SET result = $2, belt_to = CASE WHEN $2 = 'passed' THEN COALESCE(belt_to, $3) ELSE belt_to END WHERE id = $1`, [x.id, b.result || null, nextBelt(person.belt)]);
      }
      if (b.paid !== undefined) {
        const alive = x.payment_id ? (await db.query(`SELECT id, created_at > NOW() - INTERVAL '24 hours' AS fresh FROM payments WHERE id = $1`, [x.payment_id])).rows[0] : null;
        if (b.paid === true && !alive) {
          const amount = Number(e.price_uah) || 0;
          if (amount <= 0) return { error: 'У події не вказано внесок', code: 400 };
          const t = kyivToday();
          const pay = await db.query(
            `INSERT INTO payments (participant_id, amount, date, month, year, type, method, notes) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
            [pid, amount, t.date, t.month, t.year, e.kind === 'exam' ? 'exam' : 'other', b.method === 'card' ? 'card' : 'cash', `Внесок: ${e.title}`]);
          await db.query('UPDATE event_entries SET payment_id = $2 WHERE id = $1', [x.id, pay.rows[0].id]);
        } else if (b.paid === false && alive) {
          if (me(req).role === 'coach' && !alive.fresh) return { error: 'Минула доба. Скасувати внесок може адміністратор', code: 403 };
          await db.query('DELETE FROM payments WHERE id = $1', [alive.id]);
          await db.query('UPDATE event_entries SET payment_id = NULL WHERE id = $1', [x.id]);
        }
      }
      return {};
    });
    if (out.error) return res.status(out.code!).json({ error: out.error });
    if (b.paid !== undefined) log(req, b.paid ? `Внесок за подію: ${e.title}` : `Скасовано внесок: ${e.title}`, 'payment', pid, { event_id: e.id });
    if (b.allowed === true && e.kind === 'exam' && b.tell !== false) void notifyParent(pid, 'announcement', `Допуск до атестації «${e.title}» є. Чекаємо на іспиті.`).catch(() => {});
    res.json({ success: true });
  }));

  /** Зарахувати результати: пояси, бали й запис у досягнення. Кожен учень зараховується один раз. */
  app.post('/api/admin/club-events/:id/award', requireStaff, route('event award', async (req, res) => {
    const e = await findEvent(req.params.id);
    if (!e) return res.status(404).json({ error: 'Подію не знайдено' });
    if (e.date > kyivToday().date) return res.status(409).json({ error: 'Подія ще не відбулась' });
    const done = await inTransaction(pool, async (db: any) => {
      const rows = (await db.query(
        `SELECT x.id, x.participant_id, x.result, x.belt_to, p.name, p.belt FROM event_entries x JOIN participants p ON p.id = x.participant_id LEFT JOIN groups g ON g.id = p.group_id
          WHERE x.event_id = $1 AND x.awarded_at IS NULL AND x.status = 'going' AND x.result IS NOT NULL AND x.result <> 'failed' AND ($2::int IS NULL OR g.coach_id = $2) ORDER BY p.id FOR UPDATE OF x, p`, [e.id, scopeOf(req)])).rows;
      const list: any[] = [];
      for (const r of rows) {
        const belt = e.kind === 'exam' ? r.belt_to || nextBelt(r.belt) : null;
        if (belt) await db.query('UPDATE participants SET belt = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1', [r.participant_id, belt]);
        const type = TYPE_OF[e.kind] || 'club_event';
        const result = belt ? `склав, ${belt.toLowerCase()} пояс` : r.result;
        const same = (await db.query('SELECT id FROM competitions WHERE participant_id = $1 AND LOWER(TRIM(name)) = LOWER(TRIM($2)) AND type = $3 AND date = $4', [r.participant_id, e.title, type, e.date])).rows[0];
        const made = same || (await db.query('INSERT INTO competitions (participant_id, name, type, result, date) VALUES ($1, $2, $3, $4, $5) RETURNING id', [r.participant_id, e.title, type, result, e.date])).rows[0];
        if (!same) await setReferencePoints(db, Number(r.participant_id), `comp_${made.id}`, eventPoints(type, r.result), `${type}_${r.result}`, e.date);
        await db.query('UPDATE event_entries SET awarded_at = NOW(), competition_id = $2 WHERE id = $1', [r.id, made.id]);
        list.push({ id: r.participant_id, name: r.name, belt, result: r.result });
      }
      return list;
    });
    for (const d of done) void notifyParent(Number(d.id), 'announcement', d.belt ? `${d.name}: іспит складено. Новий пояс: ${d.belt.toLowerCase()}. Вітаємо!` : `${d.name}: ${e.title}, ${d.result}. Дякуємо за участь!`).catch(() => {});
    if (done.length) log(req, `Зараховано результати: ${e.title} (${done.length})`, 'club_event', e.id, { people: done.map((d: any) => d.name) });
    res.json({ success: true, count: done.length });
  }));
}
