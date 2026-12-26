import type express from 'express';
import { kyivToday } from '../_shared/billing.js';
import { EVENT_KINDS, eventWhen, type EventKind } from '../_shared/club-events.js';
import { shiftDate } from '../_shared/trainings.js';

// Календар подій клубу: атестації, турніри, семінари. SHIN GI підтягується зі свого модуля.

type Deps = {
  app: express.Express;
  pool: any;
  requireStaff: express.RequestHandler;
  getParentParticipantId: (req: express.Request) => Promise<number | null>;
  getParentFamilyParticipantIds: (participantId: number) => Promise<number[]>;
  notifyParent: (participantId: number, type: string, message: string) => Promise<any>;
  logAuditAction: (...args: any[]) => any;
};

export const EVENTS_SCHEMA = `
      CREATE TABLE IF NOT EXISTS club_events (
        id SERIAL PRIMARY KEY,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        date DATE NOT NULL,
        end_date DATE,
        time TEXT,
        place TEXT,
        description TEXT,
        price_uah INTEGER,
        deadline DATE,
        -- порожньо: для всього клубу
        group_ids INTEGER[] NOT NULL DEFAULT '{}',
        notified BOOLEAN NOT NULL DEFAULT FALSE,
        created_by INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_club_events_date ON club_events(date);
`;
const schemaReady = new WeakMap<object, Promise<void>>();
function ensureEventSchema(pool: any): Promise<void> {
  let ready = schemaReady.get(pool);
  if (!ready) {
    ready = pool.query(EVENTS_SCHEMA).then(() => undefined);
    ready!.catch(() => schemaReady.delete(pool));
    schemaReady.set(pool, ready!);
  }
  return ready!;
}

const COLUMNS = `e.id, e.kind, e.title, to_char(e.date, 'YYYY-MM-DD') AS date, to_char(e.end_date, 'YYYY-MM-DD') AS end_date, e.time, e.place, e.description,
  e.price_uah, to_char(e.deadline, 'YYYY-MM-DD') AS deadline, e.group_ids, e.notified`;
const isDate = (v: unknown): v is string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return false;
  const t = Date.parse(`${v}T12:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
};
const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max) || null;

export function registerClubEvents({ app, pool, requireStaff, getParentParticipantId, getParentFamilyParticipantIds, notifyParent, logAuditAction }: Deps) {
  const route = (label: string, run: (req: express.Request, res: express.Response) => Promise<any>): express.RequestHandler => async (req, res) => {
    if (!pool) return res.status(500).json({ error: 'База недоступна' });
    try { await ensureEventSchema(pool); await run(req, res); } catch (error) {
      console.error(`${label} failed:`, error);
      if (!res.headersSent) res.status(500).json({ error: 'Не вдалося. Спробуйте ще раз' });
    }
  };

  /** Групи тренера; null — адмін, йому доступні всі. */
  const ownGroups = async (req: express.Request): Promise<number[] | null> => {
    const user = (req as any).user;
    if (user?.role !== 'coach') return null;
    return (await pool.query('SELECT id FROM groups WHERE coach_id = $1', [Number(user.coach_id) || -1])).rows.map((g: any) => Number(g.id));
  };
  const mayEdit = (own: number[] | null, groupIds: number[]) => own === null || (groupIds.length > 0 && groupIds.every((id) => own.includes(id)));

  const shinGi = async (today: string) => {
    try {
      return (await pool.query(
        `SELECT id, title, to_char(event_date, 'YYYY-MM-DD') AS date, address, fee_uah, to_char(deadline_apps, 'YYYY-MM-DD') AS deadline, status
           FROM shingi_events WHERE status IN ('announced', 'registration', 'groups_published') AND event_date >= $1::date`, [today]
      )).rows.map((e: any) => ({
        id: `shingi-${e.id}`, kind: 'tournament', label: 'Спаринги', title: e.title, date: e.date, end_date: null, time: null, place: e.address, description: null,
        price_uah: e.fee_uah, deadline: e.deadline, group_ids: [], url: '/shin-gi', open: e.status === 'registration',
      }));
    } catch { return []; /* модуль SHIN GI ще не запускали */ }
  };
  const withLabel = (e: any) => ({ ...e, label: EVENT_KINDS[e.kind as EventKind] || EVENT_KINDS.other });
  const byDate = (a: any, b: any) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || ''));

  /** Одне повідомлення на родину, навіть якщо в клубі двоє дітей. */
  const tell = async (groupIds: number[], message: string) => {
    const family = `COALESCE(NULLIF(regexp_replace(COALESCE(p.parent_phone, ''), '[^0-9]', '', 'g'), ''), NULLIF(LOWER(TRIM(p.parent_login)), ''), 'id' || p.id)`;
    const families = (await pool.query(
      `SELECT DISTINCT ON (${family}) p.id FROM participants p
        WHERE (p.status IS NULL OR p.status = 'active') AND (cardinality($1::int[]) = 0 OR p.group_id = ANY($1::int[]))
        ORDER BY ${family}, p.id`, [groupIds])).rows;
    for (let i = 0; i < families.length; i += 15) await Promise.all(families.slice(i, i + 15).map((f: any) => notifyParent(Number(f.id), 'announcement', message)));
    return families.length;
  };
  const describe = (e: any) => `${EVENT_KINDS[e.kind as EventKind]}: ${e.title}. ${eventWhen(e)}${e.place ? `, ${e.place}` : ''}.${e.deadline ? ` Записатися до ${eventWhen({ date: e.deadline })}.` : ''}`;

  app.get('/api/parent/club-events', route('parent events', async (req, res) => {
    const me = await getParentParticipantId(req);
    if (!me) return res.status(401).json({ error: 'Not logged in as parent' });
    const today = kyivToday().date;
    const family = await getParentFamilyParticipantIds(me);
    const [own, spar] = await Promise.all([
      pool.query(
        `SELECT ${COLUMNS}, ARRAY(SELECT p.name FROM participants p WHERE p.id = ANY($2::int[]) AND p.group_id = ANY(e.group_ids) ORDER BY p.id) AS children
           FROM club_events e
          WHERE COALESCE(e.end_date, e.date) >= $1::date
            AND (cardinality(e.group_ids) = 0 OR EXISTS (SELECT 1 FROM participants p WHERE p.id = ANY($2::int[]) AND p.group_id = ANY(e.group_ids)))`, [today, family]),
      shinGi(today),
    ]);
    // Імʼя дитини потрібне, лише коли в родині їх кілька і подія не для всіх.
    const events = own.rows.map(({ group_ids, notified, children, ...e }: any) => withLabel({ ...e, children: family.length > 1 && children.length < family.length ? children : [] }));
    res.json({ today, events: [...events, ...spar].sort(byDate) });
  }));

  app.get('/api/admin/club-events', requireStaff, route('staff events', async (req, res) => {
    const today = kyivToday().date;
    const own = await ownGroups(req);
    const [events, groups, spar] = await Promise.all([
      pool.query(`SELECT ${COLUMNS} FROM club_events e WHERE COALESCE(e.end_date, e.date) >= $1::date AND ($2::int[] IS NULL OR cardinality(e.group_ids) = 0 OR e.group_ids && $2::int[])`, [shiftDate(today, -120), own]),
      pool.query('SELECT id, name FROM groups WHERE ($1::int[] IS NULL OR id = ANY($1::int[])) ORDER BY order_index, id', [own]),
      shinGi(today),
    ]);
    res.json({ today, all: own === null, groups: groups.rows, events: [...events.rows.map((e: any) => withLabel({ ...e, editable: mayEdit(own, e.group_ids) })), ...spar].sort(byDate) });
  }));

  const read = async (req: express.Request, res: express.Response, before: any | null) => {
    const b = req.body || {};
    const fail = (error: string, code = 400) => { res.status(code).json({ error }); return null; };
    const own = await ownGroups(req);
    const today = kyivToday().date;
    const title = text(b.title, 120);
    if (!Object.hasOwn(EVENT_KINDS, String(b.kind))) return fail('Оберіть вид події');
    if (!title || title.length < 3) return fail('Напишіть назву події');
    if (!isDate(b.date)) return fail('Оберіть дату');
    if (b.date !== before?.date && (b.date < today || b.date > shiftDate(today, 730))) return fail('Дата має бути попереду');
    const end = b.end_date || null;
    if (end && (!isDate(end) || end < b.date || end > shiftDate(b.date, 60))) return fail('Перевірте дату завершення');
    const deadline = b.deadline || null;
    if (deadline && (!isDate(deadline) || deadline > b.date)) return fail('Запис має закінчитися не пізніше дня події');
    const time = b.time || null;
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(time))) return fail('Перевірте час');
    const price = b.price_uah === '' || b.price_uah === null || b.price_uah === undefined ? null : Number(b.price_uah);
    if (price !== null && (!Number.isInteger(price) || price < 0 || price > 100000)) return fail('Перевірте ціну');
    const groupIds: number[] = [...new Set<number>((Array.isArray(b.group_ids) ? b.group_ids : []).map(Number))];
    if (groupIds.length && (await pool.query('SELECT COUNT(*)::int AS n FROM groups WHERE id = ANY($1::int[])', [groupIds.filter(Number.isInteger)])).rows[0].n !== groupIds.length) return fail('Групу не знайдено');
    if (!mayEdit(own, groupIds)) return fail(groupIds.length ? 'Немає доступу до групи' : 'Оберіть свої групи', groupIds.length ? 403 : 400);
    return { kind: b.kind as string, title, date: b.date as string, end_date: end === b.date ? null : end, time, place: text(b.place, 160), description: text(b.description, 1500), price_uah: price, deadline, group_ids: groupIds };
  };
  const values = (e: any) => [e.kind, e.title, e.date, e.end_date, e.time, e.place, e.description, e.price_uah, e.deadline, e.group_ids];
  const find = async (id: unknown) => (await pool.query(`SELECT ${COLUMNS} FROM club_events e WHERE e.id = $1`, [Number.isInteger(Number(id)) ? Number(id) : 0])).rows[0] || null;
  const log = (req: express.Request, action: string, id: number, extra: any) => logAuditAction((req as any).user?.id || null, (req as any).user?.role || 'coach', action, 'club_event', id, extra);
  const ahead = (e: any) => (e.end_date || e.date) >= kyivToday().date;

  app.post('/api/admin/club-events', requireStaff, route('create event', async (req, res) => {
    const e = await read(req, res, null);
    if (!e) return;
    const id = (await pool.query(
      `INSERT INTO club_events (kind, title, date, end_date, time, place, description, price_uah, deadline, group_ids, notified, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`, [...values(e), req.body.notify === true, (req as any).user?.id || null])).rows[0].id;
    const told = req.body.notify === true ? await tell(e.group_ids, describe(e)) : 0;
    log(req, `Додано подію: ${e.title}`, id, { date: e.date, told });
    res.json({ success: true, id, told });
  }));

  app.put('/api/admin/club-events/:id', requireStaff, route('update event', async (req, res) => {
    const before = await find(req.params.id);
    if (!before || !mayEdit(await ownGroups(req), before.group_ids)) return res.status(404).json({ error: 'Подію не знайдено' });
    const e = await read(req, res, before);
    if (!e) return;
    const notify = req.body.notify === true && ahead(e);
    await pool.query(
      `UPDATE club_events SET kind = $1, title = $2, date = $3, end_date = $4, time = $5, place = $6, description = $7, price_uah = $8, deadline = $9, group_ids = $10, notified = notified OR $11 WHERE id = $12`,
      [...values(e), notify, before.id]);
    const told = notify ? await tell(e.group_ids, `${before.notified ? 'Зміни. ' : ''}${describe(e)}`) : 0;
    log(req, `Змінено подію: ${e.title}`, before.id, { date: e.date, told });
    res.json({ success: true, told });
  }));

  app.delete('/api/admin/club-events/:id', requireStaff, route('delete event', async (req, res) => {
    const e = await find(req.params.id);
    if (!e || !mayEdit(await ownGroups(req), e.group_ids)) return res.status(404).json({ error: 'Подію не знайдено' });
    if ((req as any).user?.role === 'manager' && (await pool.query(`SELECT 1 FROM event_entries WHERE event_id = $1 AND status = 'going' LIMIT 1`, [e.id]).catch(() => ({ rows: [] }))).rows.length) return res.status(409).json({ error: 'На подію вже записані учні. Видалити її може головний тренер' });
    const gone = await pool.query('DELETE FROM club_events WHERE id = $1', [e.id]);
    // Кого запрошували, той має дізнатися, що події не буде.
    const told = gone.rowCount && e.notified && ahead(e) ? await tell(e.group_ids, `${EVENT_KINDS[e.kind as EventKind]}: ${e.title}, ${eventWhen(e)}. Подію скасовано.`) : 0;
    log(req, `Видалено подію: ${e.title}`, e.id, { date: e.date, told });
    res.json({ success: true, told });
  }));
}
