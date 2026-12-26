import type express from 'express';
import { getMonthlyDue, kyivToday } from '../_shared/billing.js';
import { CANCEL_REASONS, UNMARKED_DAYS, ensureTrainingSchema, shiftDate, unmarkedTrainings } from '../_shared/trainings.js';
import { saveAttendance } from '../_shared/points.js';

// Головна адмінки, список чатів і точна сума абонемента.

type Deps = {
  app: express.Express;
  pool: any;
  requireStaff: express.RequestHandler;
  canAccessParticipant: (user: any, participantId: any) => Promise<boolean>;
  notifyParent: (participantId: number, type: string, message: string) => Promise<any>;
  logAuditAction: (...args: any[]) => any;
};

export function registerStaffHome({ app, pool, requireStaff, canAccessParticipant, notifyParent, logAuditAction }: Deps) {
  // Тренер без прив'язки до картки тренера не бачить нічиїх учнів.
  const coachScope = (req: express.Request): number | null => {
    const user = (req as any).user;
    return user?.role === 'coach' ? Number(user.coach_id) || -1 : null;
  };
  const route = (label: string, run: (req: express.Request, res: express.Response) => Promise<any>): express.RequestHandler => async (req, res) => {
    if (!pool) return res.status(500).json({ error: 'База недоступна' });
    try { await run(req, res); } catch (error) {
      console.error(`${label} failed:`, error);
      if (!res.headersSent) res.status(500).json({ error: 'Не вдалося. Спробуйте ще раз' });
    }
  };

  /** Остання репліка кожного чату. Чекає відповіді той, де останнім написали батьки (за 30 днів) і тренер не закрив розмову. */
  const chats = async (coachId: number | null) => (await pool.query(
    `SELECT p.id, p.name, p.parent_name, COALESCE(NULLIF(p.parent_phone, ''), p.phone) AS phone, g.name AS group_name,
            m.content AS last_text, m.sender_type AS last_from, m.created_at AS last_at,
            COALESCE(m.sender_type = 'parent' AND NOT COALESCE(m.is_read, FALSE) AND m.created_at > NOW() - INTERVAL '30 days', FALSE) AS waiting
       FROM participants p
       LEFT JOIN groups g ON g.id = p.group_id
       LEFT JOIN LATERAL (SELECT content, sender_type, created_at, is_read FROM messages WHERE participant_id = p.id ORDER BY created_at DESC, id DESC LIMIT 1) m ON TRUE
      WHERE ($1::int IS NULL OR g.coach_id = $1)
      ORDER BY m.created_at DESC NULLS LAST, p.name`, [coachId])).rows;

  app.get('/api/admin/chats', requireStaff, route('staff chats', async (req, res) => {
    res.json(await chats(coachScope(req)));
  }));

  /** «Відповідь не потрібна»: розмова зникає зі списку тих, що чекають, переписка лишається. */
  app.post('/api/admin/chats/:id/done', requireStaff, route('chat done', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0 || !(await canAccessParticipant((req as any).user, id))) return res.status(403).json({ error: 'Немає доступу' });
    await pool.query(`UPDATE messages SET is_read = TRUE WHERE participant_id = $1 AND sender_type = 'parent' AND NOT COALESCE(is_read, FALSE)`, [id]);
    res.json({ success: true });
  }));

  app.get('/api/admin/home', requireStaff, route('staff home', async (req, res) => {
    const date = String(req.query.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return res.status(400).json({ error: 'Невірна дата' });
    const coachId = coachScope(req);
    await ensureTrainingSchema(pool);
    const [groups, fresh, waiting, unmarked, cancelled, subs, tasks] = await Promise.all([
      pool.query(
        `SELECT g.id, g.name, g.location_id, g.coach_id, g.capacity, l.name AS location_name,
                COUNT(p.id)::int AS total, COUNT(a.participant_id)::int AS marked,
                COUNT(*) FILTER (WHERE a.status IN ('present', 'late'))::int AS present
           FROM groups g
           LEFT JOIN locations l ON l.id = g.location_id
           LEFT JOIN participants p ON p.group_id = g.id
           LEFT JOIN (SELECT DISTINCT ON (participant_id) participant_id, status FROM attendance WHERE date = $2::date ORDER BY participant_id, id DESC) a ON a.participant_id = p.id
          WHERE ($1::int IS NULL OR g.coach_id = $1)
          GROUP BY g.id, l.name ORDER BY g.order_index, g.id`, [coachId, date]),
      pool.query(`SELECT COUNT(*)::int AS n FROM participants p LEFT JOIN groups g ON g.id = p.group_id WHERE p.status = 'new' AND ($1::int IS NULL OR g.coach_id = $1)`, [coachId]),
      chats(coachId),
      unmarkedTrainings(pool, coachId, shiftDate(date, -UNMARKED_DAYS), shiftDate(date, -1)),
      pool.query('SELECT group_id, reason FROM training_cancellations WHERE date = $1::date', [date]),
      pool.query(
        `SELECT s.id, s.group_id, to_char(s.date, 'YYYY-MM-DD') AS date, g.name AS group_name, c.name AS coach, s.coach_id FROM training_substitutes s JOIN groups g ON g.id = s.group_id JOIN coaches c ON c.id = s.coach_id
          WHERE s.date BETWEEN $2::date AND $2::date + 7 AND ($1::int IS NULL OR s.coach_id = $1 OR g.coach_id = $1) ORDER BY s.date, g.id`, [coachId, date]),
      pool.query('SELECT COUNT(*)::int AS n, COUNT(*) FILTER (WHERE due_date < $2::date)::int AS late, MIN(title) AS title FROM coach_tasks WHERE done_at IS NULL AND ($1::int IS NULL OR coach_id = $1)', [coachId, date]),
    ]);
    const reasons = new Map(cancelled.rows.map((c: any) => [Number(c.group_id), CANCEL_REASONS[c.reason] || CANCEL_REASONS.other]));
    res.json({ coach_id: coachId, substitutes: subs.rows, tasks: tasks.rows[0], unmarked, groups: groups.rows.map((g: any) => ({ ...g, cancelled: reasons.get(Number(g.id)) || null })), new_registrations: fresh.rows[0].n, waiting_chats: waiting.filter((c: any) => c.waiting).slice(0, 3), waiting_count: waiting.filter((c: any) => c.waiting).length });
  }));

  // ---------- «Заняття не було» ----------
  const isDate = (v: any) => /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !Number.isNaN(Date.parse(String(v)));
  const uaDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const ownGroup = async (req: express.Request, id: number) =>
    (await pool.query('SELECT id, name FROM groups WHERE id = $1 AND ($2::int IS NULL OR coach_id = $2)', [id, coachScope(req)])).rows[0] || null;
  const tellGroup = async (groupId: number, message: string) => {
    const people = await pool.query(`SELECT id FROM participants WHERE group_id = $1 AND COALESCE(status, 'active') IN ('active', 'new')`, [groupId]);
    await Promise.allSettled(people.rows.map((p: any) => notifyParent(Number(p.id), 'announcement', message)));
    return people.rows.length;
  };

  app.get('/api/admin/trainings/cancelled', requireStaff, route('cancelled trainings', async (req, res) => {
    if (!isDate(req.query.date)) return res.status(400).json({ error: 'Невірна дата' });
    await ensureTrainingSchema(pool);
    const r = await pool.query('SELECT group_id, reason, notified FROM training_cancellations WHERE date = $1::date', [req.query.date]);
    res.json(r.rows.map((c: any) => ({ ...c, label: CANCEL_REASONS[c.reason] || CANCEL_REASONS.other })));
  }));

  app.post('/api/admin/trainings/cancel', requireStaff, route('cancel training', async (req, res) => {
    const { date, reason, notify } = req.body || {};
    const group = await ownGroup(req, Number(req.body?.group_id) || 0);
    if (!group) return res.status(403).json({ error: 'Немає доступу до групи' });
    const today = kyivToday().date;
    if (!isDate(date) || date > shiftDate(today, 60) || date < shiftDate(today, -60)) return res.status(400).json({ error: 'Оберіть день у межах двох місяців' });
    if (!Object.hasOwn(CANCEL_REASONS, String(reason))) return res.status(400).json({ error: 'Оберіть причину' });
    await ensureTrainingSchema(pool);
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      const marks = await db.query(
        'SELECT a.participant_id, a.status FROM attendance a JOIN participants p ON p.id = a.participant_id WHERE p.group_id = $1 AND a.date = $2::date ORDER BY a.participant_id', [group.id, date]);
      if (marks.rows.some((m: any) => m.status === 'present' || m.status === 'late')) {
        await db.query('ROLLBACK');
        return res.status(409).json({ error: 'У групі вже є присутні. Спершу зніміть ці відмітки' });
      }
      // Заняття не було, отже й пропусків за цей день немає.
      for (const m of marks.rows) await saveAttendance(db, { participantId: Number(m.participant_id), date, status: null });
      await db.query(
        `INSERT INTO training_cancellations (group_id, date, reason, notified, created_by) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (group_id, date) DO UPDATE SET reason = EXCLUDED.reason, notified = training_cancellations.notified OR EXCLUDED.notified`,
        [group.id, date, reason, notify === true && date >= today, (req as any).user?.id || null]);
      await db.query('COMMIT');
    } catch (error) { await db.query('ROLLBACK').catch(() => {}); throw error; } finally { db.release(); }
    const told = notify === true && date >= today
      ? await tellGroup(group.id, `${date === today ? 'Сьогодні' : uaDay(date)} тренування групи «${group.name}» не буде. ${reason === 'other' ? 'Деталі уточніть у тренера.' : `Причина: ${CANCEL_REASONS[reason].toLowerCase()}.`}`)
      : 0;
    logAuditAction((req as any).user?.id || null, (req as any).user?.role || 'coach', `Заняття не було: ${group.name}`, 'training', group.id, { date, reason, told });
    res.json({ success: true, told });
  }));

  app.delete('/api/admin/trainings/cancel', requireStaff, route('restore training', async (req, res) => {
    const date = String(req.query.date || '');
    const group = await ownGroup(req, Number(req.query.group_id) || 0);
    if (!group || !isDate(date)) return res.status(403).json({ error: 'Немає доступу до групи' });
    await ensureTrainingSchema(pool);
    const r = await pool.query('DELETE FROM training_cancellations WHERE group_id = $1 AND date = $2::date RETURNING notified', [group.id, date]);
    const today = kyivToday().date;
    // Хто отримав «не буде», має дізнатися, що заняття все-таки є.
    const told = r.rows[0]?.notified && date >= today ? await tellGroup(group.id, `${date === today ? 'Сьогодні' : uaDay(date)} тренування групи «${group.name}» буде за розкладом.`) : 0;
    logAuditAction((req as any).user?.id || null, (req as any).user?.role || 'coach', `Повернуто заняття: ${group.name}`, 'training', group.id, { date, told });
    res.json({ success: true, told });
  }));

  /** Коротка картка учня: відвідування за 60 днів, медогляд, останні оплати, борг. */
  app.get('/api/admin/student/:id', requireStaff, route('student card', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0 || !(await canAccessParticipant((req as any).user, id))) return res.status(403).json({ error: 'Немає доступу' });
    const today = kyivToday().date;
    const [marks, payments, health, due] = await Promise.all([
      pool.query(`SELECT to_char(date, 'YYYY-MM-DD') AS date, status FROM attendance WHERE participant_id = $1 AND date > $2::date - 60 ORDER BY date DESC`, [id, today]),
      pool.query(`SELECT id, amount, to_char(date, 'YYYY-MM-DD') AS date, method FROM payments WHERE participant_id = $1 ORDER BY date DESC, id DESC LIMIT 3`, [id]),
      pool.query(`SELECT to_char(valid_until, 'YYYY-MM-DD') AS until, note FROM participant_health_records WHERE participant_id = $1 AND kind = 'medical' AND status <> 'rejected' ORDER BY valid_until DESC NULLS LAST, id DESC LIMIT 1`, [id]).catch(() => ({ rows: [] })),
      getMonthlyDue(pool, id).catch(() => null),
    ]);
    const was = (s: string) => s === 'present' || s === 'late';
    const medical = health.rows[0];
    res.json({
      present: marks.rows.filter((m: any) => was(m.status)).length,
      absent: marks.rows.filter((m: any) => m.status === 'absent').length,
      last_present: marks.rows.find((m: any) => was(m.status))?.date || null,
      marks: marks.rows.slice(0, 10),
      payments: payments.rows,
      due: Math.round(Number(due?.dueUah) || 0),
      health: String(medical?.note || '').trim() || null,
      medical_until: medical?.until || null,
      medical_expired: Boolean(medical?.until && medical.until < today),
    });
  }));

  /** Скільки платить саме цей учень цього місяця: зі знижкою на сімʼю, УБД і перенесенням за хворобу. */
  app.get('/api/admin/due/:id', requireStaff, route('staff due', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0 || !(await canAccessParticipant((req as any).user, id))) return res.status(403).json({ error: 'Немає доступу' });
    res.json(await getMonthlyDue(pool, id));
  }));
}
