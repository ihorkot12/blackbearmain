import type express from 'express';
import { getMonthlyDue } from '../_shared/billing.js';

// Головна адмінки, список чатів і точна сума абонемента.

type Deps = {
  app: express.Express;
  pool: any;
  requireStaff: express.RequestHandler;
  canAccessParticipant: (user: any, participantId: any) => Promise<boolean>;
};

export function registerStaffHome({ app, pool, requireStaff, canAccessParticipant }: Deps) {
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
    const [groups, fresh, waiting] = await Promise.all([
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
    ]);
    res.json({ groups: groups.rows, new_registrations: fresh.rows[0].n, waiting_chats: waiting.filter((c: any) => c.waiting).slice(0, 3), waiting_count: waiting.filter((c: any) => c.waiting).length });
  }));

  /** Скільки платить саме цей учень цього місяця: зі знижкою на сімʼю, УБД і перенесенням за хворобу. */
  app.get('/api/admin/due/:id', requireStaff, route('staff due', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0 || !(await canAccessParticipant((req as any).user, id))) return res.status(403).json({ error: 'Немає доступу' });
    res.json(await getMonthlyDue(pool, id));
  }));
}
