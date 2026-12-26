import crypto from 'crypto';
import { kyivToday } from '../_shared/billing.js';
import { FAMILY, cut, escapeHtml, isDate, makeRoute, type ClubDeps } from './team.js';

// Ріст клубу: звірка реєстрацій, план набору, лист очікування, «приведи друга», опитування батьків і звіт власнику.

export const GROWTH_SCHEMA = `
  CREATE TABLE IF NOT EXISTS club_roster (
    id SERIAL PRIMARY KEY, name TEXT NOT NULL, group_id INTEGER REFERENCES groups(id) ON DELETE SET NULL, created_at TIMESTAMPTZ DEFAULT NOW()
  );
  ALTER TABLE participants ADD COLUMN IF NOT EXISTS ref_code TEXT;
  CREATE UNIQUE INDEX IF NOT EXISTS participants_ref_code_idx ON participants (ref_code) WHERE ref_code IS NOT NULL;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS wait_group_id INTEGER REFERENCES groups(id) ON DELETE SET NULL;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS referrer_id INTEGER REFERENCES participants(id) ON DELETE SET NULL;
  CREATE TABLE IF NOT EXISTS club_surveys (id SERIAL PRIMARY KEY, opened_at TIMESTAMPTZ DEFAULT NOW(), closed_at TIMESTAMPTZ);
  CREATE UNIQUE INDEX IF NOT EXISTS club_surveys_one_open_idx ON club_surveys ((closed_at IS NULL)) WHERE closed_at IS NULL;
  CREATE TABLE IF NOT EXISTS survey_answers (
    id SERIAL PRIMARY KEY,
    survey_id INTEGER NOT NULL REFERENCES club_surveys(id) ON DELETE CASCADE,
    participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    score INTEGER NOT NULL, good TEXT, better TEXT, created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (survey_id, participant_id)
  );
`;
const PLAN_KEY = 'growth_plan';
const SENT_KEY = 'owner_report_sent';
const words = (name: string) => name.toLowerCase().replace(/[’'`ʼ"«»]/g, '').replace(/ё/g, 'е').split(/[^a-zа-яіїєґ-]+/i).filter(Boolean).sort();
/** Та сама людина: імʼя й прізвище збігаються в будь-якому порядку, по батькові не заважає. */
export const samePerson = (a: string, b: string) => { const x = words(a), y = words(b); const [s, l] = x.length <= y.length ? [x, y] : [y, x]; return s.length >= 2 && s.every((w) => l.includes(w)); };
const uah = (n: any) => `${Math.round(Number(n) || 0).toLocaleString('uk-UA').replace(/\u00a0/g, ' ')} грн`;
const monthName = (key: string) => new Date(`${key}-15T12:00:00Z`).toLocaleDateString('uk-UA', { month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(' р.', '');

type Report = (year: number, month: number) => Promise<any>;
/** Підсумок місяця для Telegram: лише в особистий чат власника, у спільний чат клубу не йде ніколи. */
export function ownerSummary(r: any): string {
  const last = r.stats.months[5], prev = r.stats.months[4];
  const coaches = new Map<string, any>();
  for (const g of r.groups) { const c = coaches.get(g.coach || 'Без тренера') || { income: 0, students: 0, joined: 0, left: 0, present: 0, seen: 0 }; for (const k of Object.keys(c)) c[k] += Number(g[k]) || 0; coaches.set(g.coach || 'Без тренера', c); }
  const medals = r.groups.reduce((t: number, g: any) => t + (Number(g.medals) || 0), 0);
  return [
    `<b>Клуб, ${monthName(r.month)}</b>`, '',
    `Дохід: ${uah(last.income)}${prev.income ? ` (минулого місяця ${uah(prev.income)})` : ''}`,
    last.expenses === null ? 'Витрати не внесено, тому прибуток не рахується' : `Витрати: ${uah(last.expenses)}\nПрибуток: <b>${uah(last.income - last.expenses)}</b>`,
    `Не оплатили: ${r.totals.unpaid}`, '',
    `Учнів: ${r.totals.students}. Додалось ${last.joined}, пішло ${last.left ?? 'немає даних'}`,
    `Заявок: ${r.totals.leads}, стали учнями ${r.totals.leads_students}`,
    last.visits === null ? '' : `Ходять: ${last.visits}%`,
    `Нові пояси: ${r.stats.belts.length}, медалі: ${medals}`, '',
    '<b>Тренери</b>',
    ...[...coaches].map(([name, c]) => `${escapeHtml(name)}: учнів ${c.students}, ${uah(c.income)}${c.seen ? `, ходять ${Math.round((c.present / c.seen) * 100)}%` : ''}, +${c.joined} −${c.left}`),
  ].filter((x) => x !== '' || true).join('\n').replace(/\n{3,}/g, '\n\n');
}
const ownerChat = async (pool: any): Promise<string | null> => (await pool.query(`SELECT c.telegram_chat_id AS chat FROM admin_users u JOIN coaches c ON c.id = u.coach_id WHERE u.is_owner AND COALESCE(c.telegram_chat_id, '') <> ''`)).rows[0]?.chat || null;
/** Щоранку з 1 до 5 числа: надсилає звіт за минулий місяць один раз. */
export async function sendMonthlyOwnerReport(pool: any, report: Report, sendCoach: (chat: string, text: string) => Promise<any>): Promise<string> {
  const today = kyivToday();
  if (Number(today.date.slice(8)) > 5) return 'not-time';
  const year = today.month === 1 ? today.year - 1 : today.year, month = today.month === 1 ? 12 : today.month - 1;
  const key = `${year}-${String(month).padStart(2, '0')}`;
  if ((await pool.query('SELECT value FROM settings WHERE key = $1', [SENT_KEY])).rows[0]?.value === key) return 'sent-before';
  const chat = await ownerChat(pool);
  if (!chat) return 'no-chat';
  if (!(await sendCoach(chat, ownerSummary(await report(year, month))))) return 'failed';
  await pool.query('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2', [SENT_KEY, key]);
  return 'sent';
}

export function registerGrowth({ app, pool, requireOffice, requireOwner, getParentParticipantId, getParentFamilyParticipantIds, notifyParent, sendCoach, logAuditAction, report }: ClubDeps & { report: Report }) {
  const route = makeRoute(pool);
  const log = (req: any, text: string, details = {}) => logAuditAction(req.user?.id || null, req.user?.role || 'admin', text, 'growth', null, details);

  // ---------- Звірка: хто вже зареєстрований ----------
  app.get('/api/admin/roster', requireOffice, route('roster', async (_req, res) => {
    const [list, people, groups] = await Promise.all([
      pool.query('SELECT r.id, r.name, r.group_id, g.name AS group_name FROM club_roster r LEFT JOIN groups g ON g.id = r.group_id ORDER BY g.order_index NULLS LAST, g.id, r.name'),
      pool.query(`SELECT p.id, p.name, p.status, g.name AS group_name FROM participants p LEFT JOIN groups g ON g.id = p.group_id WHERE COALESCE(p.status, 'active') IN ('active', 'new') ORDER BY p.name`),
      pool.query('SELECT id, name FROM groups ORDER BY order_index, id'),
    ]);
    const rows = list.rows.map((r: any) => { const p = people.rows.find((x: any) => samePerson(x.name, r.name)); return { ...r, found: p ? { id: p.id, name: p.name, waiting: p.status === 'new' } : null }; });
    const extra = list.rows.length ? people.rows.filter((p: any) => !list.rows.some((r: any) => samePerson(p.name, r.name))).map((p: any) => ({ id: p.id, name: p.name, group_name: p.group_name })) : [];
    res.json({ rows, extra, registered: people.rows.length, groups: groups.rows });
  }));
  app.post('/api/admin/roster', requireOffice, route('roster add', async (req, res) => {
    const group = Number(req.body?.group_id) || null;
    const names = [...new Set<string>(String(req.body?.names || '').split(/\r?\n|;/).map((x) => x.replace(/^\s*\d+[.)\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, 100)).filter((x) => words(x).length >= 2))];
    if (!names.length) return res.status(400).json({ error: 'Вставте список: імʼя і прізвище, кожен з нового рядка' });
    if (names.length > 400) return res.status(400).json({ error: 'Забагато за один раз: до 400 імен' });
    const old = (await pool.query('SELECT name FROM club_roster')).rows.map((r: any) => r.name);
    const fresh = names.filter((name) => !old.some((x: string) => samePerson(x, name)));
    if (fresh.length) await pool.query('INSERT INTO club_roster (name, group_id) SELECT unnest($1::text[]), $2', [fresh, group]);
    res.json({ success: true, added: fresh.length, skipped: names.length - fresh.length });
  }));
  app.delete('/api/admin/roster/:id', requireOffice, route('roster delete', async (req, res) => {
    await pool.query('DELETE FROM club_roster WHERE id = $1', [Number(req.params.id) || 0]);
    res.json({ success: true });
  }));

  // ---------- План набору ----------
  app.get('/api/admin/growth', requireOwner, route('growth', async (_req, res) => {
    const today = kyivToday();
    let plan: any = null;
    try { plan = JSON.parse((await pool.query('SELECT value FROM settings WHERE key = $1', [PLAN_KEY])).rows[0]?.value || 'null'); } catch { plan = null; }
    if (!plan?.target) plan = { target: 100, until: `${today.year + (today.month > 9 ? 1 : 0)}-12-31`, draft: true };
    const [groups, moves, leads, refs, since] = await Promise.all([
      pool.query(
        `SELECT g.id, g.name, g.capacity, c.name AS coach, (SELECT COUNT(*)::int FROM participants p WHERE p.group_id = g.id AND COALESCE(p.status, 'active') = 'active') AS students,
                (SELECT COUNT(*)::int FROM leads l WHERE l.wait_group_id = g.id AND l.status = 'waiting') AS waiting FROM groups g LEFT JOIN coaches c ON c.id = g.coach_id ORDER BY g.order_index, g.id`),
      pool.query(`SELECT COUNT(*) FILTER (WHERE kind = 'in' AND date >= $1::date)::int AS joined, COUNT(*) FILTER (WHERE kind = 'out' AND date >= $1::date)::int AS gone, COUNT(*) FILTER (WHERE kind = 'out' AND date >= $1::date - INTERVAL '3 months' AND date < $1::date)::int AS gone3 FROM student_moves`, [`${today.date.slice(0, 7)}-01`]),
      pool.query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'converted')::int AS students FROM leads WHERE created_at > NOW() - INTERVAL '90 days'`),
      pool.query(`SELECT p.name, COUNT(*)::int AS leads, COUNT(*) FILTER (WHERE l.status = 'converted')::int AS students FROM leads l JOIN participants p ON p.id = l.referrer_id GROUP BY p.id ORDER BY 3 DESC, 2 DESC LIMIT 20`),
      pool.query(`SELECT to_char(MIN(date), 'YYYY-MM-DD') AS d FROM student_moves WHERE kind = 'start'`),
    ]);
    const students = (await pool.query(`SELECT COUNT(*)::int AS n FROM participants WHERE COALESCE(status, 'active') = 'active'`)).rows[0].n;
    const [uy, um] = String(plan.until).split('-').map(Number);
    const left = Math.max(1, (uy - today.year) * 12 + (um - today.month) + 1);
    const tracked = Math.min(3, Math.max(0, (today.year - Number(since.rows[0].d.slice(0, 4))) * 12 + today.month - Number(since.rows[0].d.slice(5, 7))));
    const churn = tracked ? moves.rows[0].gone3 / tracked : 0;
    const need = Math.max(0, Math.ceil((plan.target - students) / left + churn));
    const rate = leads.rows[0].total >= 10 && leads.rows[0].students > 0 ? leads.rows[0].students / leads.rows[0].total : null;
    res.json({ plan, students, months_left: left, per_month: need, churn: tracked ? Math.round(churn * 10) / 10 : null, joined: moves.rows[0].joined, gone: moves.rows[0].gone, rate: rate === null ? null : Math.round(rate * 100), leads_needed: rate === null ? null : Math.ceil(need / rate), groups: groups.rows, places: groups.rows.reduce((t: number, g: any) => t + (Number(g.capacity) || 0), 0), referrals: refs.rows });
  }));
  app.put('/api/admin/growth', requireOwner, route('growth save', async (req, res) => {
    const target = Math.round(Number(req.body?.target));
    const until = req.body?.until;
    if (!(target >= 1 && target <= 5000)) return res.status(400).json({ error: 'Вкажіть, скільки учнів хочете' });
    if (!isDate(until) || until <= kyivToday().date) return res.status(400).json({ error: 'Дата має бути попереду' });
    await pool.query('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2', [PLAN_KEY, JSON.stringify({ target, until })]);
    res.json({ success: true });
  }));

  // ---------- «Приведи друга» ----------
  app.get('/api/parent/referral', route('referral', async (req, res) => {
    const id = await getParentParticipantId(req);
    if (!id) return res.status(401).json({ error: 'Not logged in as parent' });
    await pool.query('UPDATE participants SET ref_code = $2 WHERE id = $1 AND ref_code IS NULL', [id, crypto.randomBytes(5).toString('hex')]);
    const family = await getParentFamilyParticipantIds(id);
    const code = (await pool.query('SELECT ref_code FROM participants WHERE id = $1', [id])).rows[0]?.ref_code;
    const n = (await pool.query(`SELECT COUNT(*)::int AS leads, COUNT(*) FILTER (WHERE status = 'converted')::int AS students FROM leads WHERE referrer_id = ANY($1::int[])`, [family])).rows[0];
    res.json({ code, ...n });
  }));

  // ---------- Опитування батьків ----------
  app.get('/api/parent/survey', route('survey', async (req, res) => {
    const id = await getParentParticipantId(req);
    if (!id) return res.status(401).json({ error: 'Not logged in as parent' });
    const s = (await pool.query('SELECT id FROM club_surveys WHERE closed_at IS NULL')).rows[0];
    if (!s) return res.json({ open: false });
    const family = await getParentFamilyParticipantIds(id);
    const answered = (await pool.query('SELECT 1 FROM survey_answers WHERE survey_id = $1 AND participant_id = ANY($2::int[]) LIMIT 1', [s.id, family])).rows.length > 0;
    res.json({ open: !answered, id: s.id });
  }));
  app.post('/api/parent/survey', route('survey answer', async (req, res) => {
    const id = await getParentParticipantId(req);
    if (!id) return res.status(401).json({ error: 'Not logged in as parent' });
    const score = Number(req.body?.score);
    if (!Number.isInteger(score) || score < 1 || score > 5) return res.status(400).json({ error: 'Оберіть оцінку від 1 до 5' });
    const s = (await pool.query('SELECT id FROM club_surveys WHERE closed_at IS NULL')).rows[0];
    if (!s) return res.status(409).json({ error: 'Опитування вже завершено' });
    const family = await getParentFamilyParticipantIds(id);
    if ((await pool.query('SELECT 1 FROM survey_answers WHERE survey_id = $1 AND participant_id = ANY($2::int[])', [s.id, family])).rows.length) return res.status(409).json({ error: 'Ви вже відповіли. Дякуємо!' });
    await pool.query('INSERT INTO survey_answers (survey_id, participant_id, score, good, better) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING', [s.id, id, score, cut(req.body?.good, 1000), cut(req.body?.better, 1000)]);
    res.json({ success: true });
  }));
  app.get('/api/admin/surveys', requireOwner, route('surveys', async (_req, res) => {
    const [surveys, answers, families] = await Promise.all([
      pool.query('SELECT id, opened_at, closed_at FROM club_surveys ORDER BY id DESC LIMIT 6'),
      pool.query(`SELECT a.survey_id, a.score, a.good, a.better, a.created_at, p.id AS participant_id, p.name, p.parent_name, COALESCE(NULLIF(p.parent_phone, ''), p.phone) AS phone, g.name AS group_name FROM survey_answers a JOIN participants p ON p.id = a.participant_id LEFT JOIN groups g ON g.id = p.group_id ORDER BY a.score, a.id DESC`),
      pool.query(`SELECT COUNT(DISTINCT ${FAMILY})::int AS n FROM participants p WHERE COALESCE(p.status, 'active') = 'active'`),
    ]);
    res.json({ families: families.rows[0].n, surveys: surveys.rows.map((s: any) => { const list = answers.rows.filter((a: any) => a.survey_id === s.id); return { ...s, answers: list, average: list.length ? Math.round((list.reduce((t: number, a: any) => t + a.score, 0) / list.length) * 10) / 10 : null }; }) });
  }));
  app.post('/api/admin/surveys', requireOwner, route('survey open', async (req, res) => {
    const made = await pool.query('INSERT INTO club_surveys (closed_at) SELECT NULL WHERE NOT EXISTS (SELECT 1 FROM club_surveys WHERE closed_at IS NULL) RETURNING id');
    if (!made.rows[0]) return res.status(409).json({ error: 'Опитування вже йде' });
    let told = 0;
    if (req.body?.notify === true) {
      const people = (await pool.query(`SELECT DISTINCT ON (${FAMILY}) p.id FROM participants p WHERE COALESCE(p.status, 'active') = 'active' ORDER BY ${FAMILY}, p.id`)).rows;
      for (let i = 0; i < people.length; i += 15) await Promise.allSettled(people.slice(i, i + 15).map((p: any) => notifyParent(Number(p.id), 'announcement', 'Як вам у клубі? Одна оцінка і два речення на головній кабінету. Відповідь читає лише головний тренер.')));
      told = people.length;
    }
    log(req, 'Почато опитування батьків', { told });
    res.json({ success: true, told });
  }));
  app.post('/api/admin/surveys/:id/close', requireOwner, route('survey close', async (req, res) => {
    const r = await pool.query('UPDATE club_surveys SET closed_at = NOW() WHERE id = $1 AND closed_at IS NULL', [Number(req.params.id) || 0]);
    res.status(r.rowCount ? 200 : 404).json(r.rowCount ? { success: true } : { error: 'Опитування вже завершено' });
  }));

  // ---------- Звіт власнику в Telegram ----------
  app.post('/api/admin/club-report/telegram', requireOwner, route('report telegram', async (req, res) => {
    const m = /^(20\d{2})-(0[1-9]|1[0-2])$/.exec(String(req.body?.month || ''));
    if (!m) return res.status(400).json({ error: 'Невірний місяць' });
    const chat = await ownerChat(pool);
    if (!chat) return res.status(409).json({ error: 'Ваш Telegram ще не підключено. Розділ «Тренери», ваша картка, поле Telegram ID' });
    if (!(await sendCoach(chat, ownerSummary(await report(Number(m[1]), Number(m[2])))))) return res.status(502).json({ error: 'Telegram не прийняв повідомлення. Відкрийте бота тренерів і натисніть Start' });
    res.json({ success: true });
  }));
}
