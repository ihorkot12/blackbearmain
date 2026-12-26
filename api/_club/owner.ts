import type express from 'express';
import { getMonthlyDue, kyivToday } from '../_shared/billing.js';
import { UNMARKED_DAYS, ensureTrainingSchema, shiftDate, unmarkedTrainings } from '../_shared/trainings.js';
import { ALL_PAYMENTS, clubStats, registerStats } from './owner-stats.js';
import { inTransaction } from '../_shared/points.js';

// Для власника: звіт клубу, заявки і безпечне очищення журналів.

type Deps = {
  app: express.Express;
  pool: any;
  requireOwner: express.RequestHandler;
  requireOffice: express.RequestHandler;
  requireStaff: express.RequestHandler;
  logAuditAction: (...args: any[]) => any;
};

export const OWNER_SCHEMA = `
  ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT FALSE;
  CREATE UNIQUE INDEX IF NOT EXISTS admin_users_one_owner_idx ON admin_users (is_owner) WHERE is_owner;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS source TEXT;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS utm_campaign TEXT;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS preferred_days TEXT;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS preferred_time TEXT;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS note TEXT;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS next_date DATE;
`;
const LEAD_STATUSES = ['new', 'contacted', 'trial', 'waiting', 'converted', 'rejected'];

export function registerOwner({ app, pool, requireOwner, requireOffice, requireStaff, logAuditAction }: Deps) {
  const route = (label: string, run: (req: express.Request, res: express.Response) => Promise<any>): express.RequestHandler => async (req, res) => {
    try { await run(req, res); } catch (error) {
      console.error(`${label} failed:`, error);
      if (!res.headersSent) res.status(500).json({ error: 'Не вдалося. Спробуйте ще раз' });
    }
  };
  const log = (req: express.Request, text: string, kind: string, id: number | null, details = {}) =>
    logAuditAction((req as any).user?.id || null, (req as any).user?.role || 'admin', text, kind, id, details);

  // ---------- Звіт клубу ----------
  const report = async (year: number, month: number) => {
    const today = kyivToday();
    const current = year === today.year && month === today.month;
    const from = `${year}-${String(month).padStart(2, '0')}-01`;
    const prev = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
    await ensureTrainingSchema(pool);

    const [stats, people, marks, money, before, leads, unmarked, coachless] = await Promise.all([
      clubStats(pool, year, month, today.date, current),
      pool.query(
        `SELECT g.id, g.name, g.capacity, g.coach_id, c.name AS coach_name, l.name AS location_name,
                p.id AS pid, p.name AS person, (COALESCE(p.payment_status, '') = 'paid') AS paid_flag,
                (COALESCE(p.attendance_frozen, FALSE) AND (p.attendance_frozen_until IS NULL OR p.attendance_frozen_until >= $3::date)) AS frozen,
                EXISTS (SELECT 1 FROM payments y WHERE y.participant_id = p.id AND y.type = 'subscription' AND y.month = $1 AND y.year = $2) AS paid_row
           FROM groups g
           LEFT JOIN coaches c ON c.id = g.coach_id
           LEFT JOIN locations l ON l.id = g.location_id
           LEFT JOIN participants p ON p.group_id = g.id AND COALESCE(p.status, 'active') IN ('active', 'new')
                AND (p.created_at IS NULL OR p.created_at < make_date($2, $1, 1) + INTERVAL '1 month' OR EXISTS (SELECT 1 FROM payments z WHERE z.participant_id = p.id AND z.month = $1 AND z.year = $2))
          ORDER BY g.order_index, g.id, p.name`, [month, year, today.date]),
      pool.query(
        `SELECT p.group_id, COUNT(*) FILTER (WHERE a.status IN ('present', 'late'))::int AS present, COUNT(*) FILTER (WHERE a.status = 'absent')::int AS absent, COUNT(DISTINCT a.date)::int AS days
           FROM attendance a JOIN participants p ON p.id = a.participant_id
          WHERE a.date >= $1::date AND a.date < $1::date + INTERVAL '1 month' GROUP BY 1`, [from]),
      pool.query(
        `SELECT group_id, COALESCE(SUM(amount), 0)::float AS total, COALESCE(SUM(amount) FILTER (WHERE method = 'cash'), 0)::float AS cash
           FROM ${ALL_PAYMENTS} a WHERE month = $1 AND year = $2 GROUP BY 1`, [month, year]),
      pool.query(`SELECT COALESCE(SUM(amount), 0)::float AS total FROM ${ALL_PAYMENTS} a WHERE month = $1 AND year = $2`, [prev.month, prev.year]),
      pool.query(
        `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'converted')::int AS students, COUNT(*) FILTER (WHERE status = 'new')::int AS untouched
           FROM leads WHERE created_at >= $1::date AND created_at < $1::date + INTERVAL '1 month'`, [from]),
      current ? unmarkedTrainings(pool, null, shiftDate(today.date, -UNMARKED_DAYS), shiftDate(today.date, -1)) : Promise.resolve([]),
      pool.query(`SELECT COUNT(*)::int AS n FROM participants WHERE group_id IS NULL AND COALESCE(status, 'active') = 'active'`),
    ]);

    const byGroup = (rows: any[]) => new Map(rows.map((r) => [Number(r.group_id), r]));
    const marksOf = byGroup(marks.rows);
    const moneyOf = byGroup(money.rows);
    const groups = new Map<number, any>();
    const unpaid: Array<{ id: number; group: number }> = [];
    for (const row of people.rows) {
      const id = Number(row.id);
      if (!groups.has(id)) {
        const m = marksOf.get(id) || { present: 0, absent: 0, days: 0 };
        const seen = Number(m.present) + Number(m.absent);
        groups.set(id, {
          id, name: row.name, coach_id: row.coach_id, coach: row.coach_name || null, location: row.location_name || null, capacity: Number(row.capacity) || 0,
          students: 0, paid: 0, unpaid: 0, frozen: 0, debt: 0,
          income: Number(moneyOf.get(id)?.total) || 0, trainings: Number(m.days) || 0, visits: seen ? Math.round((Number(m.present) / seen) * 100) : null,
          unmarked: unmarked.filter((t: any) => Number(t.group_id) === id).length, ...stats.per_group[id],
        });
      }
      if (!row.pid) continue;
      const g = groups.get(id);
      g.students += 1;
      const paid = row.paid_row || (current && row.paid_flag);
      if (paid) g.paid += 1;
      else if (row.frozen) g.frozen += 1;
      else { g.unpaid += 1; if (current) unpaid.push({ id: Number(row.pid), group: id }); }
    }
    // Борг рахуємо тією ж функцією, що показує суму батькам: зі знижками й перенесенням за хворобу.
    for (let i = 0; i < unpaid.length; i += 5) {
      await Promise.all(unpaid.slice(i, i + 5).map(async (u) => {
        const due = await getMonthlyDue(pool, u.id).catch(() => null);
        groups.get(u.group).debt += Math.round(Number(due?.dueUah) || 0);
      }));
    }
    const list = [...groups.values()];
    const sum = (key: string) => list.reduce((total, g) => total + (Number(g[key]) || 0), 0);
    const income = money.rows.reduce((t: number, r: any) => t + Number(r.total), 0);
    const cash = money.rows.reduce((t: number, r: any) => t + Number(r.cash), 0);
    return {
      month: `${year}-${String(month).padStart(2, '0')}`, current, groups: list, stats: { ...stats, per_group: undefined },
      totals: {
        income, cash, card: income - cash, previous: Number(before.rows[0].total) || 0, debt: sum('debt'),
        students: sum('students'), paid: sum('paid'), unpaid: sum('unpaid'), frozen: sum('frozen'), places: sum('capacity'),
        unmarked: unmarked.length, without_group: coachless.rows[0].n, joined: stats.joined.length, left: stats.left.length,
        leads: leads.rows[0].total, leads_students: leads.rows[0].students, leads_untouched: leads.rows[0].untouched,
      },
    };
  };
  app.get('/api/admin/club-report', requireOwner, route('club report', async (req, res) => {
    const today = kyivToday();
    const asked = /^(\d{4})-(\d{2})$/.exec(String(req.query.month || ''));
    const year = asked ? Number(asked[1]) : today.year;
    const month = asked ? Number(asked[2]) : today.month;
    if (month < 1 || month > 12 || year < 2020 || year > today.year + 1) return res.status(400).json({ error: 'Невірний місяць' });
    res.json(await report(year, month));
  }));

  registerStats({ app, pool, requireOwner, route, log });

  // ---------- Заявки ----------
  app.put('/api/leads/:id', requireOffice, route('lead save', async (req, res) => {
    const id = Number(req.params.id) || 0;
    const b = req.body || {};
    const set: string[] = [];
    const values: any[] = [];
    const put = (column: string, value: any) => { values.push(value); set.push(`${column} = $${values.length}`); };
    if (b.name !== undefined) { if (!String(b.name).trim()) return res.status(400).json({ error: 'Вкажіть імʼя' }); put('name', String(b.name).trim()); }
    if (b.phone !== undefined) put('phone', String(b.phone || '').trim());
    if (b.age_group !== undefined) put('age_group', b.age_group || null);
    if (b.location !== undefined) put('location', b.location || null);
    if (b.status !== undefined) { if (!LEAD_STATUSES.includes(b.status)) return res.status(400).json({ error: 'Невідомий стан заявки' }); put('status', b.status); }
    if (b.refuse_reason !== undefined) put('refuse_reason', String(b.refuse_reason || '').trim().slice(0, 100) || null);
    if (b.value !== undefined) put('value', Number(b.value) || 0);
    if (b.assigned_coach_id !== undefined) put('assigned_coach_id', Number(b.assigned_coach_id) || null);
    if (b.converted_participant_id !== undefined) put('converted_participant_id', Number(b.converted_participant_id) || null);
    if (b.wait_group_id !== undefined) put('wait_group_id', Number(b.wait_group_id) || null);
    if (b.note !== undefined) put('note', String(b.note || '').trim().slice(0, 1000) || null);
    if (b.next_date !== undefined) put('next_date', /^\d{4}-\d{2}-\d{2}/.test(String(b.next_date || '')) ? String(b.next_date).slice(0, 10) : null);
    if (!set.length) return res.json({ success: true });
    values.push(id);
    const saved = await pool.query(`UPDATE leads SET ${set.join(', ')} WHERE id = $${values.length} RETURNING *, to_char(next_date, 'YYYY-MM-DD') AS next_date`, values);
    if (!saved.rows[0]) return res.status(404).json({ error: 'Заявку не знайдено' });
    res.json({ success: true, lead: saved.rows[0] });
  }));

  // ---------- Очищення журналів: усе йде в кошик ----------
  const TITLES: Record<string, [string, string]> = { messages: ['messages', 'Чати з батьками'], notifications: ['notifications', 'Сповіщення батькам'], 'audit-logs': ['audit_logs', 'Журнал подій'] };
  app.delete('/api/admin/clear/:what', requireOffice, route('clear', async (req, res) => {
    const target = Object.hasOwn(TITLES, req.params.what) ? TITLES[req.params.what] : null;
    if (!target) return res.status(404).json({ error: 'Невідомий розділ' });
    const [table, title] = target;
    const n = await inTransaction(pool, async (db: any) => {
      const { rows } = await db.query(`SELECT to_jsonb(t) AS row FROM ${table} t`);
      if (!rows.length) return 0;
      await db.query('INSERT INTO deleted_records (kind, title, data, deleted_by) VALUES ($1, $2, $3, $4)',
        [table, `${title}: ${rows.length}`, JSON.stringify({ tables: { [table]: rows.map((r: any) => r.row) } }), String((req as any).user?.name || (req as any).user?.login || '')]);
      await db.query(`DELETE FROM ${table}`);
      return rows.length;
    });
    if (n) log(req, `Очищено: ${title.toLowerCase()} (${n})`, 'trash', null);
    res.json({ success: true, deleted: n });
  }));
  return report;
}
