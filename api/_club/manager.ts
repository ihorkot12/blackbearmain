import { EVENT_KINDS, type EventKind } from '../_shared/club-events.js';
import { kyivToday } from '../_shared/billing.js';
import { ensureTrainingSchema, isTrainingDay, shiftDate } from '../_shared/trainings.js';
import { sendPushToTeam } from '../_shared/web-push.js';
import { cut, isDate, makeRoute, type ClubDeps } from './team.js';

// Кабінет менеджера: заявки, діти, план Instagram, підготовка подій і таборів.

export const MANAGER_SCHEMA = `
  CREATE TABLE IF NOT EXISTS content_posts (
    id SERIAL PRIMARY KEY,
    date DATE, time TEXT, format TEXT NOT NULL DEFAULT 'post', title TEXT NOT NULL, body TEXT, media TEXT, url TEXT,
    status TEXT NOT NULL DEFAULT 'idea', answer TEXT, created_by TEXT, updated_at TIMESTAMPTZ DEFAULT NOW(), published_at TIMESTAMPTZ
  );
  CREATE INDEX IF NOT EXISTS content_posts_date_idx ON content_posts (date);
  CREATE TABLE IF NOT EXISTS content_weeks (
    monday DATE PRIMARY KEY, followers INTEGER, reach INTEGER, messages INTEGER, updated_at TIMESTAMPTZ DEFAULT NOW()
  );
  CREATE TABLE IF NOT EXISTS event_tasks (
    id SERIAL PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES club_events(id) ON DELETE CASCADE,
    title TEXT NOT NULL, due_date DATE, done_at TIMESTAMPTZ, done_by TEXT
  );
  CREATE INDEX IF NOT EXISTS event_tasks_event_idx ON event_tasks (event_id);
  CREATE TABLE IF NOT EXISTS event_costs (
    id SERIAL PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES club_events(id) ON DELETE CASCADE,
    title TEXT NOT NULL, amount INTEGER NOT NULL, per_child BOOLEAN NOT NULL DEFAULT FALSE
  );
  CREATE INDEX IF NOT EXISTS event_costs_event_idx ON event_costs (event_id);
  ALTER TABLE club_events ADD COLUMN IF NOT EXISTS seats INTEGER;
  ALTER TABLE club_events ADD COLUMN IF NOT EXISTS program JSONB NOT NULL DEFAULT '{}';
  ALTER TABLE event_entries ADD COLUMN IF NOT EXISTS papers JSONB NOT NULL DEFAULT '{}';
  ALTER TABLE coach_tasks ALTER COLUMN coach_id DROP NOT NULL;
  ALTER TABLE coach_tasks ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES admin_users(id) ON DELETE CASCADE;
`;

/**
 * Що дозволено менеджеру. Усе, чого тут немає, для нього закрито: гроші клубу, акаунти, паролі, кошик, налаштування,
 * оцінки й пояси, картки здоровʼя. Новий маршрут теж закритий, доки його сюди не додадуть.
 */
const ID = '\\d+';
const MAY: Array<[string, RegExp]> = ([
  ['GET', '/api/check-auth'], ['POST', '/api/auth/change-password'], ['POST', '/api/push/(subscribe|unsubscribe)'], ['POST', '/api/account/delete-request'], ['POST', '/api/bug-report'],
  ['GET|POST|PUT|DELETE', '/api/admin/manager(/.*)?'],
  ['GET', '/api/leads'], ['PUT', `/api/leads/${ID}`], ['GET', `/api/leads/${ID}/log`], ['POST', `/api/leads/${ID}/contact`], ['GET', '/api/admin/crm'], ['POST', '/api/participants'], ['GET', '/api/groups'],
  ['GET', '/api/admin/chats'], ['POST', `/api/admin/chats/${ID}/done`], ['GET', `/api/messages/${ID}`], ['POST', '/api/messages'],
  ['GET', '/api/admin/club-events'], ['POST', '/api/admin/club-events'], ['PUT|DELETE', `/api/admin/club-events/${ID}`], ['GET', `/api/admin/club-events/${ID}/entries`], ['PUT', `/api/admin/club-events/${ID}/entries/${ID}`],
  ['GET', '/api/admin/trainings/cancelled'], ['POST|DELETE', '/api/admin/trainings/cancel'],
  ['GET', '/api/admin/team'], ['POST', '/api/admin/substitutes'], ['DELETE', `/api/admin/substitutes/${ID}`], ['POST', '/api/admin/coach-tasks'], ['POST', `/api/admin/coach-tasks/${ID}/done`], ['DELETE', `/api/admin/coach-tasks/${ID}`],
  ['GET', '/api/admin/lesson-plans'], ['GET', '/api/admin/handbook'],
  ['GET', '/api/admin/journey'], ['PUT', `/api/admin/journey/${ID}`], ['GET|POST', '/api/admin/roster'], ['DELETE', `/api/admin/roster/${ID}`],
] as Array<[string, string]>).map(([m, p]) => [m, new RegExp(`^${p}/?$`)]);
export const managerMay = (method: string, path: string) => MAY.some(([m, p]) => m.split('|').includes(method.toUpperCase() === 'HEAD' ? 'GET' : method.toUpperCase()) && p.test(path));

export const POST_FORMATS: Record<string, string> = { reels: 'Рілс', carousel: 'Карусель', post: 'Фото', story: 'Сторіс' };
/** ідея → робимо → на перевірці → затверджено → вийшло. Затверджує лише головний тренер. */
export const POST_STATES: Record<string, string> = { idea: 'Ідея', work: 'Робимо', review: 'На перевірці', approved: 'Затверджено', published: 'Вийшло' };
const PAPERS: Record<string, string> = { consent: 'Згода батьків на виїзд', documents: 'Копія документа', insurance: 'Страховка' };
const TRIPS = ['camp', 'tournament'];

/** Кроки підготовки: за скільки днів до події (мінус — після неї). */
const STEPS: Record<string, Array<[number, string]>> = {
  camp: [
    [60, 'Порівняти 3 бази: ціна за дитину, харчування, укриття, умови для тренера'], [55, 'Домовитися з базою: договір і завдаток'], [50, 'Порахувати внесок на дитину'], [45, 'Оголосити батькам і відкрити запис'],
    [30, 'Замовити автобус або квитки'], [21, 'Зібрати внески'], [14, 'Зібрати згоди батьків, копії документів і довідки'], [10, 'Оформити страховку'], [7, 'Надіслати батькам список речей'],
    [5, 'Затвердити з тренером програму днів'], [3, 'Аптечка, контакти батьків, адреса найближчої лікарні'], [1, 'Нагадати батькам час і місце збору'], [-2, 'Фото батькам, відгуки, підрахунок витрат'],
  ],
  tournament: [
    [30, 'Уточнити в тренера, хто їде'], [21, 'Подати заявку клубу'], [14, 'Перевірити довідки, документи і страховку'], [14, 'Транспорт і житло'], [10, 'Зібрати внески'], [3, 'Надіслати батькам час, адресу і що взяти'], [0, 'Фото й результати в Instagram'], [-2, 'Привітати всіх, хто виступав'],
  ],
  party: [
    [21, 'Місце, час і програма'], [14, 'Оголосити батькам'], [10, 'Подарунки й солодке'], [7, 'Хто з батьків допомагає'], [3, 'Прикраси, музика, реквізит'], [1, 'Нагадати батькам'], [-1, 'Фото батькам, подяка помічникам поіменно'],
  ],
  exam: [[21, 'Оголосити дату батькам'], [14, 'Отримати від тренерів список допущених'], [7, 'Зібрати внески'], [7, 'Замовити пояси'], [1, 'Нагадати час і що взяти'], [-1, 'Фото з новими поясами']],
  seminar: [[21, 'Домовитися з гостем і залом'], [14, 'Оголосити й відкрити запис'], [7, 'Зібрати внески'], [1, 'Нагадати учасникам'], [-1, 'Фото й подяка']],
  other: [[14, 'Оголосити батькам'], [3, 'Перевірити, що все готове'], [1, 'Нагадати учасникам'], [-1, 'Фото й подяка']],
};
const mondayOf = (date: string) => shiftDate(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7));
const whole = (v: unknown, max: number): number | null | undefined => { if (v === '' || v === null || v === undefined) return null; const n = Number(v); return Number.isInteger(n) && n >= 0 && n <= max ? n : undefined; };

export function registerManager({ app, pool, requireOffice, requireOwner, logAuditAction }: ClubDeps) {
  const route = makeRoute(pool);
  const me = (req: any) => req.user || {};
  const log = (req: any, text: string, kind: string, id: number | null, details = {}) => logAuditAction(me(req).id || null, me(req).role || 'admin', text, kind, id, details);
  const POST = `id, to_char(date, 'YYYY-MM-DD') AS date, time, format, title, body, media, url, status, answer, created_by`;

  // ---------- Діти ----------
  const kidsOf = async (id: number | null) => {
    const today = kyivToday();
    const rows = (await pool.query(
      `SELECT p.id, p.name, COALESCE(EXTRACT(YEAR FROM AGE(p.birthday))::int, p.age) AS age, to_char(p.birthday, 'YYYY-MM-DD') AS birthday, p.belt, p.parent_name, COALESCE(NULLIF(p.parent_phone, ''), p.phone) AS phone,
              p.group_id, g.name AS group_name, c.name AS coach, (COALESCE(p.attendance_frozen, FALSE) AND (p.attendance_frozen_until IS NULL OR p.attendance_frozen_until >= CURRENT_DATE)) AS frozen,
              COALESCE(p.payment_status, 'unpaid') <> 'unpaid' AS paid,
              (SELECT to_char(MAX(a.date), 'YYYY-MM-DD') FROM attendance a WHERE a.participant_id = p.id AND a.status IN ('present', 'late')) AS last_present,
              (SELECT COALESCE(json_agg(x.status ORDER BY x.date DESC), '[]') FROM (SELECT a.status, a.date FROM attendance a WHERE a.participant_id = p.id ORDER BY a.date DESC LIMIT 8) x) AS marks
         FROM participants p LEFT JOIN groups g ON g.id = p.group_id LEFT JOIN coaches c ON c.id = g.coach_id
        WHERE COALESCE(p.status, 'active') IN ('active', 'new') AND ($1::int IS NULL OR p.id = $1) ORDER BY p.name`, [id])).rows;
    const optional = async (sql: string, args: any[] = []) => (await pool.query(sql, args).catch((e: any) => { if (e?.code === '42P01') return { rows: [] }; throw e; })).rows;
    const [photo, medical] = await Promise.all([
      optional(`SELECT DISTINCT ON (participant_id) participant_id, accepted FROM club_document_acceptances WHERE document_key = 'media_consent' ORDER BY participant_id, created_at DESC, id DESC`),
      optional(`SELECT participant_id, to_char(MAX(valid_until), 'YYYY-MM-DD') AS until FROM participant_health_records WHERE kind = 'medical' AND status <> 'rejected' GROUP BY participant_id`),
    ]);
    const photos = new Map(photo.map((r: any) => [r.participant_id, r.accepted === true]));
    const until = new Map(medical.map((r: any) => [r.participant_id, r.until]));
    return rows.map(({ marks, ...p }: any) => {
      let missed = 0;
      for (const s of marks) { if (s === 'absent') missed += 1; else if (s !== 'excused') break; }
      const medicalUntil = until.get(p.id) || null;
      return { ...p, missed, photo: photos.get(p.id) || false, medical_until: medicalUntil, medical: medicalUntil ? medicalUntil >= today.date : false };
    });
  };
  app.get('/api/admin/manager/kids', requireOffice, route('manager kids', async (_req, res) => { res.json({ today: kyivToday().date, kids: await kidsOf(null) }); }));

  // ---------- Головна менеджера ----------
  app.get('/api/admin/manager/home', requireOffice, route('manager home', async (req, res) => {
    const today = kyivToday().date;
    const far = shiftDate(today, 14);
    await ensureTrainingSchema(pool);
    const [leads, events, steps, posts, tasks, kids, schedule, groups, off, subs, chats] = await Promise.all([
      pool.query(`SELECT id, name, phone, status, to_char(next_date, 'YYYY-MM-DD') AS next_date, note, age_group FROM leads WHERE status IN ('new', 'contacted', 'trial', 'waiting') OR status IS NULL ORDER BY created_at DESC`),
      pool.query(`SELECT e.id, e.kind, e.title, to_char(e.date, 'YYYY-MM-DD') AS date, to_char(e.end_date, 'YYYY-MM-DD') AS end_date, e.seats, (SELECT COUNT(*)::int FROM event_entries x WHERE x.event_id = e.id AND x.status = 'going') AS going,
                         (SELECT COUNT(*)::int FROM event_tasks t WHERE t.event_id = e.id) AS steps, (SELECT COUNT(*)::int FROM event_tasks t WHERE t.event_id = e.id AND t.done_at IS NOT NULL) AS ready
                    FROM club_events e WHERE COALESCE(e.end_date, e.date) >= $1::date ORDER BY e.date, e.id`, [today]),
      pool.query(`SELECT t.id, t.event_id, t.title, to_char(t.due_date, 'YYYY-MM-DD') AS due_date, e.title AS event FROM event_tasks t JOIN club_events e ON e.id = t.event_id WHERE t.done_at IS NULL AND t.due_date <= $1::date ORDER BY t.due_date, t.id`, [far]),
      pool.query(`SELECT ${POST} FROM content_posts WHERE date BETWEEN $1::date - 7 AND $2::date ORDER BY date, time NULLS LAST, id`, [today, far]),
      pool.query(`SELECT id, title, details, to_char(due_date, 'YYYY-MM-DD') AS due_date, created_by FROM coach_tasks WHERE user_id = $1 AND done_at IS NULL ORDER BY due_date NULLS LAST, id`, [me(req).id || 0]),
      kidsOf(null),
      pool.query(`SELECT s.id, s.day_of_week, s.start_time, s.end_time, s.group_name, s.location_id, s.coach_id, l.name AS location_name FROM schedule s LEFT JOIN locations l ON l.id = s.location_id`),
      pool.query(`SELECT g.id, g.name, g.location_id, g.coach_id, g.capacity, c.name AS coach, (SELECT COUNT(*)::int FROM participants p WHERE p.group_id = g.id AND COALESCE(p.status, 'active') IN ('active', 'new')) AS total FROM groups g LEFT JOIN coaches c ON c.id = g.coach_id ORDER BY g.order_index, g.id`),
      pool.query('SELECT group_id FROM training_cancellations WHERE date = $1::date', [today]),
      pool.query('SELECT s.group_id, c.name FROM training_substitutes s JOIN coaches c ON c.id = s.coach_id WHERE s.date = $1::date', [today]),
      pool.query(`SELECT COUNT(*)::int AS n FROM participants p JOIN LATERAL (SELECT sender_type, is_read, created_at FROM messages WHERE participant_id = p.id ORDER BY created_at DESC, id DESC LIMIT 1) m ON TRUE WHERE m.sender_type = 'parent' AND NOT COALESCE(m.is_read, FALSE) AND m.created_at > NOW() - INTERVAL '30 days'`),
    ]);
    const birthdays = kids.filter((k: any) => k.birthday).map((k: any) => {
      const md = k.birthday.slice(5).replace('02-29', '02-28');
      const year = Number(today.slice(0, 4));
      const date = `${year}-${md}` >= today ? `${year}-${md}` : `${year + 1}-${md}`;
      return { id: k.id, name: k.name, group_name: k.group_name, photo: k.photo, date, turns: Number(date.slice(0, 4)) - Number(k.birthday.slice(0, 4)) };
    }).filter((b: any) => b.date <= far).sort((a: any, b: any) => a.date.localeCompare(b.date));
    const cancelled = new Set(off.rows.map((r: any) => r.group_id));
    const sub = new Map(subs.rows.map((r: any) => [r.group_id, r.name]));
    const due = (l: any) => (l.status || 'new') === 'new' || (l.next_date && l.next_date <= today);
    res.json({
      today, waiting_count: chats.rows[0].n,
      calls: leads.rows.filter(due), trials: leads.rows.filter((l: any) => l.status === 'trial' && l.next_date && l.next_date >= today && l.next_date <= far),
      missed: kids.filter((k: any) => k.missed >= 2 && !k.frozen).sort((a: any, b: any) => b.missed - a.missed).map((k: any) => ({ id: k.id, name: k.name, phone: k.phone, group_name: k.group_name, coach: k.coach, missed: k.missed, last_present: k.last_present })),
      unpaid: kids.filter((k: any) => !k.paid && !k.frozen).length, kids: kids.length,
      no_photo: kids.filter((k: any) => !k.photo).length, no_medical: kids.filter((k: any) => !k.medical).length,
      events: events.rows.map((e: any) => ({ ...e, label: EVENT_KINDS[e.kind as EventKind] })), steps: steps.rows, posts: posts.rows, tasks: tasks.rows, birthdays,
      schedule: schedule.rows.filter((s: any) => isTrainingDay(s.day_of_week, today)),
      groups: groups.rows.map((g: any) => ({ ...g, cancelled: cancelled.has(g.id), substitute: sub.get(g.id) || null })),
    });
  }));

  /** Звернення з Direct чи дзвінка: одразу в заявки, щоб не загубилось. */
  app.post('/api/admin/manager/leads', requireOffice, route('manager lead', async (req, res) => {
    const name = cut(req.body?.name, 120);
    const phone = cut(req.body?.phone, 60);
    if (!name || !phone) return res.status(400).json({ error: "Вкажіть ім'я і телефон або нік" });
    const next = req.body?.next_date || null;
    if (next && !isDate(next)) return res.status(400).json({ error: 'Перевірте дату' });
    const status = next ? 'trial' : 'contacted';
    const digits = phone.replace(/\D/g, '');
    const twin = digits.length >= 9 ? (await pool.query(`SELECT name FROM leads WHERE RIGHT(regexp_replace(phone, '[^0-9]', '', 'g'), 9) = $1 AND status IN ('new', 'contacted', 'trial', 'waiting') LIMIT 1`, [digits.slice(-9)])).rows[0] : null;
    if (twin && req.body?.force !== true) return res.status(409).json({ error: `Такий телефон уже є в заявках: ${twin.name}`, duplicate: true });
    const r = await pool.query(`INSERT INTO leads (name, phone, age_group, note, status, next_date, source) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [name, phone, cut(req.body?.age_group, 60), cut(req.body?.note, 1000), status, next, req.body?.from === 'call' ? 'Дзвінок' : 'Instagram Direct']);
    res.json({ success: true, id: r.rows[0].id });
  }));

  // ---------- Instagram ----------
  app.get('/api/admin/manager/content', requireOffice, route('content plan', async (req, res) => {
    const today = kyivToday().date;
    const from = isDate(req.query.week) ? mondayOf(req.query.week) : mondayOf(today);
    const [posts, ideas, review, weeks, leads] = await Promise.all([
      pool.query(`SELECT ${POST} FROM content_posts WHERE date BETWEEN $1::date AND $1::date + 6 ORDER BY date, time NULLS LAST, id`, [from]),
      pool.query(`SELECT ${POST} FROM content_posts WHERE date IS NULL AND status <> 'published' ORDER BY id DESC`),
      pool.query(`SELECT COUNT(*)::int AS n, to_char(MIN(date), 'YYYY-MM-DD') AS first FROM content_posts WHERE status = 'review' AND date IS NOT NULL`),
      pool.query(`SELECT to_char(monday, 'YYYY-MM-DD') AS monday, followers, reach, messages FROM content_weeks WHERE monday BETWEEN $1::date - 77 AND $1::date ORDER BY monday`, [from]),
      pool.query(`SELECT to_char(date_trunc('week', created_at), 'YYYY-MM-DD') AS monday, COUNT(*)::int AS leads, COUNT(*) FILTER (WHERE source ILIKE '%direct%' OR source ILIKE '%instagram%' OR source ILIKE '%meta%' OR utm_source ILIKE '%ig%' OR utm_source ILIKE '%insta%')::int AS instagram
                    FROM leads WHERE created_at >= $1::date - 77 AND created_at < $1::date + 7 GROUP BY 1`, [from]).catch((e: any) => { if (e?.code === '42703') return { rows: [] }; throw e; }),
    ]);
    const counts = new Map(leads.rows.map((r: any) => [r.monday, r]));
    const numbers = new Map(weeks.rows.map((r: any) => [r.monday, r]));
    const list = Array.from({ length: 12 }, (_, i) => shiftDate(from, (i - 11) * 7)).map((monday) => ({ monday, followers: null, reach: null, messages: null, ...(numbers.get(monday) as any), leads: (counts.get(monday) as any)?.leads || 0, instagram: (counts.get(monday) as any)?.instagram || 0 }));
    res.json({ today, from, owner: me(req).is_owner === true, formats: POST_FORMATS, states: POST_STATES, posts: posts.rows, ideas: ideas.rows, review: review.rows[0], weeks: list });
  }));
  const readPost = (b: any) => {
    const title = cut(b?.title, 160);
    if (!title) return { error: 'Напишіть, про що публікація' };
    if (!Object.hasOwn(POST_FORMATS, String(b?.format))) return { error: 'Оберіть формат' };
    const date = b?.date || null;
    if (date && !isDate(date)) return { error: 'Перевірте дату' };
    const time = b?.time || null;
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(time))) return { error: 'Перевірте час' };
    const link = (v: unknown) => { const t = cut(v, 500); return !t || /^https?:\/\//i.test(t) ? t : `https://${t}`; };
    return { post: { date, time, format: String(b.format), title, body: cut(b?.body, 6000), media: link(b?.media), url: link(b?.url) } };
  };
  app.post('/api/admin/manager/posts', requireOffice, route('post add', async (req, res) => {
    const { error, post } = readPost(req.body);
    if (!post) return res.status(400).json({ error });
    const r = await pool.query(`INSERT INTO content_posts (date, time, format, title, body, media, url, status, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [post.date, post.time, post.format, post.title, post.body, post.media, post.url, post.date ? 'work' : 'idea', String(me(req).name || '')]);
    res.json({ success: true, id: r.rows[0].id });
  }));
  app.put('/api/admin/manager/posts/:id', requireOffice, route('post save', async (req, res) => {
    const old = (await pool.query(`SELECT ${POST} FROM content_posts WHERE id = $1`, [Number(req.params.id) || 0])).rows[0];
    if (!old) return res.status(404).json({ error: 'Публікацію не знайдено' });
    const owner = me(req).is_owner === true;
    const { error, post } = readPost({ ...old, ...req.body });
    if (!post) return res.status(400).json({ error });
    const changed = (['date', 'time', 'format', 'title', 'body', 'media'] as const).some((k) => (post[k] || null) !== (old[k] || null));
    let status = req.body?.status === undefined ? old.status : String(req.body.status);
    if (!Object.hasOwn(POST_STATES, status)) return res.status(400).json({ error: 'Невідомий стан' });
    if (!owner) {
      if (status === 'approved' && old.status !== 'approved') return res.status(403).json({ error: 'Затверджує головний тренер' });
      if (status === 'published' && old.status !== 'published' && old.status !== 'approved') return res.status(409).json({ error: 'Спершу публікацію має затвердити головний тренер' });
      // Затверджений текст змінили — потрібна нова перевірка.
      if (changed && status === 'approved') status = 'review';
      if (changed && status === 'published' && old.status === 'approved') return res.status(409).json({ error: 'Текст змінено після затвердження. Збережіть і дочекайтесь перевірки' });
    }
    if (['review', 'approved', 'published'].includes(status) && !post.date) return res.status(400).json({ error: 'Поставте дату виходу' });
    const answer = owner && req.body?.answer !== undefined ? cut(req.body.answer, 1000) : status === 'work' || status === old.status ? old.answer : null;
    await pool.query(
      `UPDATE content_posts SET date = $2, time = $3, format = $4, title = $5, body = $6, media = $7, url = $8, status = $9, answer = $10, updated_at = NOW(), published_at = CASE WHEN $9 = 'published' THEN COALESCE(published_at, NOW()) END WHERE id = $1`,
      [old.id, post.date, post.time, post.format, post.title, post.body, post.media, post.url, status, answer]);
    if (status === 'review' && old.status !== 'review') await sendPushToTeam(pool, 'owner', { title: 'Публікація на перевірку', body: post.title, url: '/admin?tab=smm', tag: 'smm-review' }).catch(() => {});
    if (owner && old.status === 'review' && ['approved', 'work'].includes(status)) await sendPushToTeam(pool, 'manager', { title: status === 'approved' ? 'Публікацію затверджено' : 'Публікацію повернуто', body: post.title, url: '/admin?tab=smm' }).catch(() => {});
    res.json({ success: true, status });
  }));
  app.delete('/api/admin/manager/posts/:id', requireOffice, route('post delete', async (req, res) => {
    const r = await pool.query('DELETE FROM content_posts WHERE id = $1 RETURNING title', [Number(req.params.id) || 0]);
    if (!r.rowCount) return res.status(404).json({ error: 'Публікацію не знайдено' });
    log(req, `Видалено публікацію: ${r.rows[0].title}`, 'content_post', Number(req.params.id));
    res.json({ success: true });
  }));
  /** Одне «ок» на весь тиждень. */
  app.post('/api/admin/manager/posts/approve', requireOwner, route('week approve', async (req, res) => {
    if (!isDate(req.body?.week)) return res.status(400).json({ error: 'Перевірте тиждень' });
    const r = await pool.query(`UPDATE content_posts SET status = 'approved', answer = NULL, updated_at = NOW() WHERE status = 'review' AND date BETWEEN $1::date AND $1::date + 6`, [mondayOf(req.body.week)]);
    log(req, `Затверджено публікації на тиждень: ${r.rowCount}`, 'content_post', null, { week: mondayOf(req.body.week) });
    res.json({ success: true, count: r.rowCount });
  }));
  app.put('/api/admin/manager/content-week', requireOffice, route('content numbers', async (req, res) => {
    if (!isDate(req.body?.week) || mondayOf(req.body.week) > kyivToday().date) return res.status(400).json({ error: 'Перевірте тиждень' });
    const values = ['followers', 'reach', 'messages'].map((k) => whole(req.body?.[k], 100000000));
    if (values.some((v) => v === undefined)) return res.status(400).json({ error: 'Впишіть цілі числа' });
    await pool.query(`INSERT INTO content_weeks (monday, followers, reach, messages) VALUES ($1, $2, $3, $4) ON CONFLICT (monday) DO UPDATE SET followers = $2, reach = $3, messages = $4, updated_at = NOW()`, [mondayOf(req.body.week), ...values]);
    res.json({ success: true });
  }));

  // ---------- Підготовка події чи табору ----------
  const findEvent = async (id: unknown) => (await pool.query(`SELECT id, kind, title, to_char(date, 'YYYY-MM-DD') AS date, to_char(end_date, 'YYYY-MM-DD') AS end_date, place, price_uah, seats, program FROM club_events WHERE id = $1`, [Number(id) || 0])).rows[0];
  app.get('/api/admin/manager/events/:id/plan', requireOffice, route('event plan', async (req, res) => {
    const e = await findEvent(req.params.id);
    if (!e) return res.status(404).json({ error: 'Подію не знайдено' });
    const [steps, costs, people] = await Promise.all([
      pool.query(`SELECT id, title, to_char(due_date, 'YYYY-MM-DD') AS due_date, done_at IS NOT NULL AS done, done_by FROM event_tasks WHERE event_id = $1 ORDER BY due_date NULLS LAST, id`, [e.id]),
      pool.query('SELECT id, title, amount, per_child FROM event_costs WHERE event_id = $1 ORDER BY id', [e.id]),
      pool.query(`SELECT x.participant_id AS id, p.name, COALESCE(NULLIF(p.parent_phone, ''), p.phone) AS phone, g.name AS group_name, x.papers, y.id IS NOT NULL AS paid FROM event_entries x JOIN participants p ON p.id = x.participant_id LEFT JOIN groups g ON g.id = p.group_id LEFT JOIN payments y ON y.id = x.payment_id WHERE x.event_id = $1 AND x.status = 'going' ORDER BY p.name`, [e.id]),
    ]);
    const last = e.end_date || e.date;
    const kids = new Map((people.rows.length ? await kidsOf(null) : []).map((k: any) => [k.id, k]));
    const days: string[] = [];
    for (let d = e.date; d <= last && days.length < 21; d = shiftDate(d, 1)) days.push(d);
    res.json({
      today: kyivToday().date, event: { ...e, label: EVENT_KINDS[e.kind as EventKind] }, days, steps: steps.rows, costs: costs.rows, papers: TRIPS.includes(e.kind) ? PAPERS : {},
      people: people.rows.map((p: any) => { const k: any = kids.get(p.id); return { ...p, medical: Boolean(k?.medical_until && k.medical_until >= last), medical_until: k?.medical_until || null, photo: Boolean(k?.photo) }; }),
    });
  }));
  /** Готовий список кроків за видом події; строки, що вже минули, стають сьогоднішніми. */
  app.post('/api/admin/manager/events/:id/plan/start', requireOffice, route('event plan start', async (req, res) => {
    const e = await findEvent(req.params.id);
    if (!e) return res.status(404).json({ error: 'Подію не знайдено' });
    const today = kyivToday().date;
    const last = e.end_date || e.date;
    if (last < today) return res.status(409).json({ error: 'Подія вже минула' });
    const list = (STEPS[e.kind] || STEPS.other).map(([before, title]) => { const due = before < 0 ? shiftDate(last, -before) : shiftDate(e.date, -before); return [title, due < today ? today : due]; });
    const r = await pool.query(
      `INSERT INTO event_tasks (event_id, title, due_date) SELECT $1, t.title, t.due::date FROM unnest($2::text[], $3::text[]) WITH ORDINALITY AS t(title, due, n) WHERE NOT EXISTS (SELECT 1 FROM event_tasks WHERE event_id = $1) ORDER BY t.n`, [e.id, list.map((x) => x[0]), list.map((x) => x[1])]);
    res.json({ success: true, count: r.rowCount });
  }));
  app.post('/api/admin/manager/events/:id/steps', requireOffice, route('event step add', async (req, res) => {
    const e = await findEvent(req.params.id);
    const title = cut(req.body?.title, 200);
    const due = req.body?.due_date || null;
    if (!e) return res.status(404).json({ error: 'Подію не знайдено' });
    if (!title) return res.status(400).json({ error: 'Напишіть, що зробити' });
    if (due && !isDate(due)) return res.status(400).json({ error: 'Перевірте дату' });
    await pool.query('INSERT INTO event_tasks (event_id, title, due_date) VALUES ($1, $2, $3)', [e.id, title, due]);
    res.json({ success: true });
  }));
  app.put('/api/admin/manager/steps/:id', requireOffice, route('event step', async (req, res) => {
    const id = Number(req.params.id) || 0;
    const due = req.body?.due_date;
    if (due && !isDate(due)) return res.status(400).json({ error: 'Перевірте дату' });
    if (req.body?.title !== undefined && !cut(req.body.title, 200)) return res.status(400).json({ error: 'Напишіть, що зробити' });
    const done = typeof req.body?.done === 'boolean' ? req.body.done : null;
    const r = await pool.query(
      `UPDATE event_tasks SET title = COALESCE($2, title), due_date = CASE WHEN $3 THEN $4::date ELSE due_date END, done_at = CASE WHEN $5::boolean IS NULL THEN done_at WHEN $5 THEN COALESCE(done_at, NOW()) END, done_by = CASE WHEN $5::boolean IS NULL THEN done_by WHEN $5 THEN $6 END WHERE id = $1`,
      [id, cut(req.body?.title, 200), due !== undefined, due || null, done, String(me(req).name || '')]);
    res.status(r.rowCount ? 200 : 404).json(r.rowCount ? { success: true } : { error: 'Крок не знайдено' });
  }));
  app.delete('/api/admin/manager/steps/:id', requireOffice, route('event step delete', async (req, res) => {
    const r = await pool.query('DELETE FROM event_tasks WHERE id = $1', [Number(req.params.id) || 0]);
    res.status(r.rowCount ? 200 : 404).json(r.rowCount ? { success: true } : { error: 'Крок не знайдено' });
  }));
  app.post('/api/admin/manager/events/:id/costs', requireOffice, route('event cost add', async (req, res) => {
    const e = await findEvent(req.params.id);
    const title = cut(req.body?.title, 160);
    const amount = whole(req.body?.amount, 100000000);
    if (!e) return res.status(404).json({ error: 'Подію не знайдено' });
    if (!title || !amount) return res.status(400).json({ error: 'Вкажіть, за що і скільки' });
    await pool.query('INSERT INTO event_costs (event_id, title, amount, per_child) VALUES ($1, $2, $3, $4)', [e.id, title, amount, req.body?.per_child === true]);
    res.json({ success: true });
  }));
  app.delete('/api/admin/manager/costs/:id', requireOffice, route('event cost delete', async (req, res) => {
    const r = await pool.query('DELETE FROM event_costs WHERE id = $1', [Number(req.params.id) || 0]);
    res.status(r.rowCount ? 200 : 404).json(r.rowCount ? { success: true } : { error: 'Рядок не знайдено' });
  }));
  app.put('/api/admin/manager/events/:id/plan', requireOffice, route('event plan save', async (req, res) => {
    const e = await findEvent(req.params.id);
    if (!e) return res.status(404).json({ error: 'Подію не знайдено' });
    if (req.body?.seats !== undefined) {
      const seats = whole(req.body.seats, 1000);
      if (seats === undefined) return res.status(400).json({ error: 'Перевірте кількість місць' });
      await pool.query('UPDATE club_events SET seats = $2 WHERE id = $1', [e.id, seats || null]);
    }
    if (req.body?.day !== undefined) {
      if (!isDate(req.body.day) || req.body.day < e.date || req.body.day > (e.end_date || e.date)) return res.status(400).json({ error: 'Цього дня в події немає' });
      await pool.query(`UPDATE club_events SET program = program || jsonb_build_object($2::text, $3::text) WHERE id = $1`, [e.id, req.body.day, cut(req.body.text, 1500) || '']);
    }
    res.json({ success: true });
  }));
  app.put('/api/admin/manager/events/:id/papers/:pid', requireOffice, route('event papers', async (req, res) => {
    const key = String(req.body?.key);
    if (!Object.hasOwn(PAPERS, key)) return res.status(400).json({ error: 'Невідомий документ' });
    const r = await pool.query(`UPDATE event_entries SET papers = papers || jsonb_build_object($3::text, $4::boolean) WHERE event_id = $1 AND participant_id = $2`, [Number(req.params.id) || 0, Number(req.params.pid) || 0, key, req.body?.has === true]);
    res.status(r.rowCount ? 200 : 404).json(r.rowCount ? { success: true } : { error: 'Учня немає серед учасників' });
  }));
}
