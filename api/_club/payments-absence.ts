import type express from 'express';
import { sendPushToStaffOf } from '../_shared/web-push.js';
import { CANCEL_REASONS, ensureTrainingSchema } from '../_shared/trainings.js';
import {
  MIN_ILLNESS_DAYS, createCashClaim, ensureBillingSchema, getMonthlyDue, kyivToday, monthLabel, reviewCashClaim, reviewIllness, getPayableMonths, parsePayablePeriod } from '../_shared/billing.js';

// Готівка з підтвердженням, «не прийдемо», перенесення половини абонемента за хворобу.

type Deps = {
  app: express.Express;
  pool: any;
  requireStaff: express.RequestHandler;
  getParentParticipantId: (req: express.Request) => Promise<number | null>;
  getParentFamilyParticipantIds: (participantId: number) => Promise<number[]>;
  notifyParent: (participantId: number, type: string, message: string) => Promise<any>;
  sendAdminTelegram: (text: string) => Promise<any>;
  sendCoachTelegram: (chatId: string, text: string) => Promise<any>;
  logAuditAction: (userId: number, role: string, action: string, type: string, entityId?: number, details?: any) => Promise<void> | void;
};

export const ABSENCE_REASONS: Record<string, string> = { illness: 'хвороба', school: 'навчання', trip: 'поїздка', other: 'інша причина' };
const MAX_FILE_BYTES = 3 * 1024 * 1024;
const MAX_DAYS_AHEAD = 30;

const escapeHtml = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
const uaDate = (v: string) => v.split('-').reverse().join('.');

export function registerPaymentsAndAbsence({ app, pool, requireStaff, getParentParticipantId, getParentFamilyParticipantIds, notifyParent, sendAdminTelegram, sendCoachTelegram, logAuditAction }: Deps) {
  // Тренер без прив'язки до картки тренера не бачить нічиїх учнів.
  const coachScope = (req: express.Request): number | null => {
    const user = (req as any).user;
    return user?.role === 'coach' ? Number(user.coach_id) || -1 : null;
  };
  const familyIds = async (req: express.Request) => {
    const me = await getParentParticipantId(req);
    return me ? { me, ids: await getParentFamilyParticipantIds(me).then((ids) => (ids.includes(me) ? ids : [me, ...ids])) } : null;
  };
  const tellStaff = async (participantId: number, title: string, body: string, coachChatId: string | null, tab: string, admin = true) => {
    const text = `<b>${escapeHtml(title)}</b>\n${escapeHtml(body)}\n\nhttps://shin-karate.kyiv.ua/admin?tab=${tab}`;
    await Promise.allSettled([
      sendPushToStaffOf(pool, participantId, { title, body, url: `/admin?tab=${tab}` }),
      coachChatId ? sendCoachTelegram(coachChatId, text) : Promise.resolve(),
      admin ? sendAdminTelegram(text) : Promise.resolve(),
    ]);
  };
  const person = async (participantId: number) => (await pool.query(
    `SELECT p.name, g.name AS group_name, c.telegram_chat_id AS coach_chat_id FROM participants p
       LEFT JOIN groups g ON g.id = p.group_id LEFT JOIN coaches c ON c.id = g.coach_id WHERE p.id = $1`, [participantId])).rows[0];
  const route = (label: string, run: (req: express.Request, res: express.Response) => Promise<any>): express.RequestHandler => async (req, res) => {
    if (!pool) return res.status(500).json({ error: 'База недоступна' });
    try {
      await ensureBillingSchema(pool);
      await run(req, res);
    } catch (error) {
      console.error(`${label} failed:`, error);
      if (!res.headersSent) res.status(500).json({ error: 'Не вдалося. Спробуйте ще раз' });
    }
  };

  // ---------- Батьки ----------
  app.get('/api/parent/club-requests', route('parent club requests', async (req, res) => {
    const family = await familyIds(req);
    if (!family) return res.status(401).json({ error: 'Not logged in as parent' });
    const today = kyivToday();
    await ensureTrainingSchema(pool);
    const [months, due, cash, absences, illness, cancelled] = await Promise.all([
      getPayableMonths(pool, family.me),
      getMonthlyDue(pool, family.me, today),
      pool.query(
        `SELECT c.id, c.amount, c.status, c.created_at FROM cash_payment_claims c
          WHERE c.participant_id = $1 AND c.month = $2 AND c.year = $3
            AND NOT EXISTS (SELECT 1 FROM payments pay WHERE pay.participant_id = c.participant_id AND pay.month = c.month AND pay.year = c.year AND COALESCE(pay.type, 'subscription') = 'subscription')
          ORDER BY c.id DESC LIMIT 1`, [family.me, today.month, today.year]),
      pool.query(`SELECT id, participant_id, to_char(date, 'YYYY-MM-DD') AS date, reason FROM absence_notices WHERE participant_id = $1 AND date >= $2 ORDER BY date`, [family.me, today.date]),
      pool.query(
        `SELECT id, to_char(date_from, 'YYYY-MM-DD') AS date_from, to_char(date_to, 'YYYY-MM-DD') AS date_to, status, amount, apply_month, apply_year
           FROM illness_requests WHERE participant_id = $1 ORDER BY id DESC LIMIT 5`, [family.me]),
      pool.query(
        `SELECT to_char(c.date, 'YYYY-MM-DD') AS date, c.reason FROM training_cancellations c JOIN participants p ON p.group_id = c.group_id
          WHERE p.id = $1 AND c.date >= $2::date ORDER BY c.date`, [family.me, today.date]),
    ]);
    res.json({ today: today.date, months, due, cash: cash.rows[0] || null, absences: absences.rows, illness: illness.rows, cancelled: cancelled.rows.map((c: any) => ({ date: c.date, reason: CANCEL_REASONS[c.reason] || CANCEL_REASONS.other })) });
  }));

  app.post('/api/parent/payments/cash', route('cash claim', async (req, res) => {
    const family = await familyIds(req);
    if (!family) return res.status(401).json({ error: 'Not logged in as parent' });
    const period = parsePayablePeriod(req.body?.month);
    if (!period) return res.status(400).json({ error: 'Оберіть поточний або наступний місяць' });
    const claim = await createCashClaim(pool, family.me, 'portal', period);
    if (claim.created) {
      await tellStaff(family.me, 'Підтвердьте готівку', `${claim.participantName}: батьки кажуть, що віддали ${claim.amount} грн за ${monthLabel(claim.month, claim.year)}.`, claim.coachChatId, 'dashboard');
    }
    res.json(claim);
  }));

  app.post('/api/parent/absence', route('absence notice', async (req, res) => {
    const family = await familyIds(req);
    if (!family) return res.status(401).json({ error: 'Not logged in as parent' });
    const date = req.body?.date;
    const reason = String(req.body?.reason || '');
    const today = kyivToday().date;
    if (!isDate(date) || daysBetween(today, date) < 0 || daysBetween(today, date) > MAX_DAYS_AHEAD) return res.status(400).json({ error: 'Оберіть день: сьогодні або найближчий місяць' });
    if (!Object.hasOwn(ABSENCE_REASONS, reason)) return res.status(400).json({ error: 'Оберіть причину' });
    const updated = await pool.query('UPDATE absence_notices SET reason = $3 WHERE participant_id = $1 AND date = $2 RETURNING id', [family.me, date, reason]);
    if (!updated.rowCount) {
      await pool.query('INSERT INTO absence_notices (participant_id, date, reason) VALUES ($1, $2, $3)', [family.me, date, reason]);
      const p = await person(family.me);
      await tellStaff(family.me, `${p?.name} не прийде ${date === today ? 'сьогодні' : uaDate(date)}`, `Причина: ${ABSENCE_REASONS[reason]}.${p?.group_name ? ` Група: ${p.group_name}.` : ''}`, p?.coach_chat_id ? String(p.coach_chat_id) : null, 'today', false);
    }
    res.json({ success: true });
  }));

  app.delete('/api/parent/absence/:id', route('absence cancel', async (req, res) => {
    const family = await familyIds(req);
    if (!family) return res.status(401).json({ error: 'Not logged in as parent' });
    const r = await pool.query(`DELETE FROM absence_notices WHERE id = $1 AND participant_id = ANY($2::int[]) AND date >= $3 RETURNING participant_id, to_char(date, 'YYYY-MM-DD') AS date`, [Number(req.params.id) || 0, family.ids, kyivToday().date]);
    const row = r.rows[0];
    if (!row) return res.status(404).json({ error: 'Не знайдено' });
    const p = await person(Number(row.participant_id));
    await tellStaff(Number(row.participant_id), `${p?.name} все-таки прийде`, `Тренування ${uaDate(row.date)}.`, p?.coach_chat_id ? String(p.coach_chat_id) : null, 'today', false);
    res.json({ success: true });
  }));

  app.post('/api/parent/illness', route('illness request', async (req, res) => {
    const family = await familyIds(req);
    if (!family) return res.status(401).json({ error: 'Not logged in as parent' });
    const { date_from: from, date_to: to, file } = req.body || {};
    if (!isDate(from) || !isDate(to) || to < from) return res.status(400).json({ error: 'Вкажіть, з якого по який день тривала хвороба' });
    if (to > kyivToday().date) return res.status(400).json({ error: 'Надішліть довідку, коли хвороба закінчиться' });
    if (daysBetween(to, kyivToday().date) > 92) return res.status(400).json({ error: 'Після хвороби минуло більше трьох місяців. Напишіть тренеру' });
    if (daysBetween(from, to) + 1 < MIN_ILLNESS_DAYS) return res.status(400).json({ error: `Половина абонемента переноситься, якщо хвороба тривала пів місяця або довше (від ${MIN_ILLNESS_DAYS} днів)` });
    const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(String(file || ''));
    if (!m) return res.status(400).json({ error: 'Додайте фото або PDF довідки від лікаря' });
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > MAX_FILE_BYTES) return res.status(400).json({ error: 'Файл більший за 3 МБ' });
    const r = await pool.query(
      `INSERT INTO illness_requests (participant_id, date_from, date_to, file_mime, file_data)
       SELECT $1, $2::date, $3::date, $4, $5
        WHERE NOT EXISTS (SELECT 1 FROM illness_requests WHERE participant_id = $1 AND status <> 'rejected' AND date_from <= $3::date AND date_to >= $2::date)
       RETURNING id`, [family.me, from, to, m[1], buf]);
    if (!r.rows[0]) return res.status(409).json({ error: 'Довідку за ці дні вже надіслано' });
    const p = await person(family.me);
    await tellStaff(family.me, 'Перевірте довідку про хворобу', `${p?.name}: ${uaDate(from)}–${uaDate(to)}.`, p?.coach_chat_id ? String(p.coach_chat_id) : null, 'dashboard');
    res.json({ success: true, id: r.rows[0].id });
  }));

  // ---------- Тренер і адмін ----------
  app.get('/api/admin/club-requests', requireStaff, route('staff club requests', async (req, res) => {
    const coachId = coachScope(req);
    const cash = await pool.query(
      `SELECT c.id, c.participant_id, p.name, g.name AS group_name, c.amount, c.month, c.year, c.created_at
         FROM cash_payment_claims c JOIN participants p ON p.id = c.participant_id LEFT JOIN groups g ON g.id = p.group_id
        WHERE c.status = 'pending' AND ($1::int IS NULL OR g.coach_id = $1)
          AND NOT EXISTS (SELECT 1 FROM payments pay WHERE pay.participant_id = c.participant_id AND pay.month = c.month AND pay.year = c.year AND COALESCE(pay.type, 'subscription') = 'subscription')
        ORDER BY c.created_at`, [coachId]);
    const illness = await pool.query(
      `SELECT i.id, i.participant_id, p.name, g.name AS group_name, to_char(i.date_from, 'YYYY-MM-DD') AS date_from, to_char(i.date_to, 'YYYY-MM-DD') AS date_to,
              (i.date_to - i.date_from + 1) AS days,
              (SELECT COUNT(*)::int FROM attendance a WHERE a.participant_id = i.participant_id AND a.date BETWEEN i.date_from AND i.date_to AND a.status IN ('present', 'late')) AS trained,
              EXISTS (SELECT 1 FROM payments pay WHERE pay.participant_id = i.participant_id AND COALESCE(pay.type, 'subscription') = 'subscription'
                        AND make_date(pay.year::int, pay.month::int, 1) BETWEEN date_trunc('month', i.date_from)::date AND i.date_to) AS month_paid
         FROM illness_requests i JOIN participants p ON p.id = i.participant_id LEFT JOIN groups g ON g.id = p.group_id
        WHERE i.status = 'pending' AND ($1::int IS NULL OR g.coach_id = $1) ORDER BY i.created_at`, [coachId]);
    res.json({ cash: cash.rows, illness: illness.rows });
  }));

  const readReview = (req: express.Request) => {
    const status = req.body?.status;
    return status === 'confirmed' || status === 'rejected' ? { status: status as 'confirmed' | 'rejected', userId: Number((req as any).user?.id) || null, coachId: coachScope(req) } : null;
  };

  app.patch('/api/admin/cash-claims/:id', requireStaff, route('cash review', async (req, res) => {
    const review = readReview(req);
    if (!review) return res.status(400).json({ error: 'Невідома дія' });
    let amount: number | null = null;
    if (req.body?.amount !== undefined && req.body.amount !== null) {
      amount = Number(String(req.body.amount).replace(',', '.').replace(/\s/g, ''));
      if (!(amount > 0 && amount <= 100000)) return res.status(400).json({ error: 'Вкажіть суму' });
    }
    const r = await reviewCashClaim(pool, Number(req.params.id) || 0, { ...review, amount });
    if (!r) return res.status(404).json({ error: 'Уже опрацьовано або учень не з вашої групи' });
    const period = monthLabel(r.month, r.year);
    if (!r.alreadyPaid) {
      notifyParent(r.participantId, 'payment', review.status === 'confirmed'
        ? `Готівку отримано: ${r.amount} грн за ${period}. Дякуємо!`
        : `Клуб не підтвердив готівку за ${period}. Напишіть тренеру або оплатіть карткою в кабінеті.`).catch(() => {});
    }
    logAuditAction(review.userId || 0, (req as any).user?.role || 'admin', review.status === 'confirmed' ? `Готівку підтверджено: ${r.amount} ₴` : 'Готівку не підтверджено', 'payment', r.participantId, { month: r.month, year: r.year });
    res.json({ success: true, alreadyPaid: r.alreadyPaid });
  }));

  app.patch('/api/admin/illness-requests/:id', requireStaff, route('illness review', async (req, res) => {
    const review = readReview(req);
    if (!review) return res.status(400).json({ error: 'Невідома дія' });
    const r = await reviewIllness(pool, Number(req.params.id) || 0, review);
    if (!r) return res.status(404).json({ error: 'Уже опрацьовано або учень не з вашої групи' });
    notifyParent(r.participantId, 'payment', review.status === 'confirmed'
      ? `Довідку прийнято. На ${monthLabel(r.month, r.year)} перенесено ${r.amount} грн, сума до оплати вже зменшена.`
      : 'Довідку про хворобу не прийнято. Щоб дізнатися причину, напишіть тренеру.').catch(() => {});
    logAuditAction(review.userId || 0, (req as any).user?.role || 'admin', review.status === 'confirmed' ? `Перенесення за хворобу: ${r.amount} ₴` : 'Перенесення за хворобу відхилено', 'payment', r.participantId, { month: r.month, year: r.year });
    res.json({ success: true, amount: r.amount, month: r.month, year: r.year });
  }));

  app.get('/api/admin/illness-requests/:id/file', requireStaff, route('illness file', async (req, res) => {
    const row = (await pool.query(
      `SELECT i.file_mime, i.file_data FROM illness_requests i JOIN participants p ON p.id = i.participant_id LEFT JOIN groups g ON g.id = p.group_id
        WHERE i.id = $1 AND ($2::int IS NULL OR g.coach_id = $2)`, [Number(req.params.id) || 0, coachScope(req)])).rows[0];
    if (!row?.file_data) return res.sendStatus(404);
    res.setHeader('Content-Type', row.file_mime);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(row.file_data);
  }));

  app.get('/api/admin/absences', requireStaff, route('absences', async (req, res) => {
    if (!isDate(req.query.date)) return res.status(400).json({ error: 'Вкажіть день' });
    const r = await pool.query(
      `SELECT DISTINCT ON (n.participant_id) n.participant_id, n.reason FROM absence_notices n JOIN participants p ON p.id = n.participant_id LEFT JOIN groups g ON g.id = p.group_id
        WHERE n.date = $1 AND ($2::int IS NULL OR g.coach_id = $2) ORDER BY n.participant_id, n.id DESC`, [req.query.date, coachScope(req)]);
    res.json({ absences: r.rows.map((x: any) => ({ participant_id: Number(x.participant_id), reason: ABSENCE_REASONS[x.reason] || x.reason })) });
  }));
}
