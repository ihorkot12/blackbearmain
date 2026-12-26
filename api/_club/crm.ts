import { kyivToday } from '../_shared/billing.js';
import { shiftDate } from '../_shared/trainings.js';
import { cut, makeRoute, type ClubDeps } from './team.js';

// CRM: історія розмов по кожній заявці, причини відмов і воронка від заявки до учня.

export const CRM_SCHEMA = `
  CREATE TABLE IF NOT EXISTS lead_log (
    id SERIAL PRIMARY KEY, lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, note TEXT, by_name TEXT, created_at TIMESTAMPTZ DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS lead_log_lead_idx ON lead_log (lead_id);
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS refuse_reason TEXT;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS utm_source TEXT;
  CREATE OR REPLACE FUNCTION bbd_lead_status() RETURNS trigger AS $fn$
  BEGIN
    IF COALESCE(NEW.status, 'new') IS DISTINCT FROM COALESCE(OLD.status, 'new') THEN
      INSERT INTO lead_log (lead_id, kind) VALUES (NEW.id, 'status:' || COALESCE(NEW.status, 'new'));
    END IF;
    RETURN NEW;
  END $fn$ LANGUAGE plpgsql;
  DROP TRIGGER IF EXISTS bbd_lead_status_trg ON leads;
  CREATE TRIGGER bbd_lead_status_trg AFTER UPDATE OF status ON leads FOR EACH ROW EXECUTE FUNCTION bbd_lead_status();
`;
/** Підсумок дзвінка: що записати і коли нагадати (днів від сьогодні; null — не чіпати дату). */
const CONTACTS: Record<string, { title: string; next: number | null }> = {
  talked: { title: 'Поговорили', next: null }, no_answer: { title: 'Не відповів', next: 1 }, wrote: { title: 'Написали', next: 1 },
  came: { title: 'Був на пробному', next: 1 }, missed: { title: 'Не прийшов на пробне', next: 1 },
};
export const REFUSALS = ['Дорого', 'Далеко', 'Незручний час', 'Обрали іншу секцію', 'Дитина не захотіла', 'Не виходить на звʼязок', 'Інше'];
const NAMES: Record<string, string> = { new: 'Нова', contacted: 'Подзвонили', trial: 'Записали на пробне', waiting: 'У черзі', converted: 'Став учнем', rejected: 'Відмова', lost: 'Відмова' };

export function registerCrm({ app, pool, requireOffice }: ClubDeps) {
  const route = makeRoute(pool);
  const who = (req: any) => String(req.user?.name || req.user?.login || '');

  app.get('/api/leads/:id/log', requireOffice, route('lead log', async (req, res) => {
    const id = Number(req.params.id) || 0;
    const lead = (await pool.query('SELECT created_at, refuse_reason FROM leads WHERE id = $1', [id])).rows[0];
    if (!lead) return res.status(404).json({ error: 'Заявку не знайдено' });
    const rows = (await pool.query('SELECT id, kind, note, by_name, created_at FROM lead_log WHERE lead_id = $1 ORDER BY created_at DESC, id DESC LIMIT 60', [id])).rows;
    res.json({ created_at: lead.created_at, contacts: Object.fromEntries(Object.entries(CONTACTS).map(([k, c]) => [k, c.title])), refusals: REFUSALS, log: rows.map((r: any) => ({ ...r, title: r.kind.startsWith('status:') ? NAMES[r.kind.slice(7)] || 'Змінено стан' : CONTACTS[r.kind]?.title || r.kind })) });
  }));

  app.post('/api/leads/:id/contact', requireOffice, route('lead contact', async (req, res) => {
    const id = Number(req.params.id) || 0;
    const kind = String(req.body?.kind);
    if (!Object.hasOwn(CONTACTS, kind)) return res.status(400).json({ error: 'Оберіть, чим закінчилось' });
    const next = CONTACTS[kind].next;
    const lead = (await pool.query(
      `UPDATE leads SET status = CASE WHEN COALESCE(status, 'new') = 'new' AND $3 THEN 'contacted' WHEN $4 THEN 'trial' ELSE status END, next_date = COALESCE($2::date, next_date)
        WHERE id = $1 RETURNING *, to_char(next_date, 'YYYY-MM-DD') AS next_date`,
      [id, next === null ? null : shiftDate(kyivToday().date, next), kind !== 'no_answer', kind === 'came' || kind === 'missed'])).rows[0];
    if (!lead) return res.status(404).json({ error: 'Заявку не знайдено' });
    await pool.query('INSERT INTO lead_log (lead_id, kind, note, by_name) VALUES ($1, $2, $3, $4)', [id, kind, cut(req.body?.note, 500), who(req)]);
    res.json({ success: true, lead });
  }));

  /** Воронка за заявками, що прийшли в цей період. */
  app.get('/api/admin/crm', requireOffice, route('crm', async (req, res) => {
    const days = [30, 90, 365].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    const today = kyivToday().date;
    const rows = (await pool.query(
      `SELECT l.id, COALESCE(l.status, 'new') AS status, l.source, l.utm_source, l.utm_campaign, l.referrer_id, l.refuse_reason, l.created_at,
              (l.created_at::timestamptz AT TIME ZONE 'Europe/Kyiv')::date AS day,
              COALESCE(x.kinds, '{}') AS kinds, x.first
         FROM leads l LEFT JOIN LATERAL (SELECT array_agg(g.kind) AS kinds, (MIN(g.created_at) AT TIME ZONE 'Europe/Kyiv')::date AS first FROM lead_log g WHERE g.lead_id = l.id) x ON TRUE
        WHERE l.created_at >= $1::date`, [shiftDate(today, -days)])).rows;
    const STAGE: Record<string, number> = { new: 0, contacted: 1, waiting: 1, trial: 2, converted: 4 };
    const stage = (l: any) => Math.max(STAGE[l.status] || 0, ...l.kinds.map((k: string) => (k.startsWith('status:') ? STAGE[k.slice(7)] || 0 : k === 'came' ? 3 : k === 'missed' ? 2 : k === 'no_answer' ? 0 : 1)));
    const sourceOf = (l: any) => {
      if (l.referrer_id) return 'Порадили батьки';
      const s = `${l.source || ''} ${l.utm_source || ''}`.toLowerCase();
      if (s.includes('direct')) return 'Instagram Direct';
      if (s.includes('дзвінок')) return 'Дзвінок';
      if (/meta|insta|\big\b|facebook|\bfb\b/.test(s) || l.utm_campaign) return 'Реклама';
      return 'Сайт';
    };
    const reach = [0, 0, 0, 0, 0];
    const sources = new Map<string, { leads: number; students: number }>();
    const refusals = new Map<string, number>();
    let answered = 0; let sameDay = 0;
    for (const l of rows) {
      const at = stage(l);
      for (let i = 0; i <= at; i += 1) reach[i] += 1;
      const s = sources.get(sourceOf(l)) || { leads: 0, students: 0 };
      s.leads += 1; if (at === 4) s.students += 1;
      sources.set(sourceOf(l), s);
      if (['rejected', 'lost'].includes(l.status)) refusals.set(l.refuse_reason || 'Причину не вказано', (refusals.get(l.refuse_reason || 'Причину не вказано') || 0) + 1);
      if (l.first) { answered += 1; if (String(l.first) === String(l.day)) sameDay += 1; }
    }
    res.json({
      days, funnel: ['Заявки', 'Подзвонили', 'Записались на пробне', 'Прийшли', 'Стали учнями'].map((name, i) => ({ name, n: reach[i] })),
      sources: [...sources.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.leads - a.leads),
      refusals: [...refusals.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n), answered, same_day: sameDay,
    });
  }));
}
