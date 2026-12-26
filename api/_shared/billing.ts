// Гроші місяця в одному місці: скільки винні батьки, готівка на підтвердженні, перенесення за хворобу, перехід на новий місяць.
import { DISCOUNT_REASON_LABELS, discountedMonthly, parentDiscount, parseDiscountPercent } from './parent-pricing.js';

const PAID = `('paid', 'оплачено', 'ok', 'success')`;
const FEE_KEYS = ['parent_cash_payment_amount', 'monthly_subscription_amount', 'subscription_amount', 'default_payment_amount', 'club_monthly_fee'];
/** «Пів місяця і більше»: менша хвороба не переноситься (політика клубу, п. 3.6 договору). */
export const MIN_ILLNESS_DAYS = 15;

export const MONTHS_ACC = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];
export const monthLabel = (month: number, year: number) => `${MONTHS_ACC[month - 1]} ${year}`;

export function kyivToday(now = new Date()) {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const [year, month, day] = date.split('-').map(Number);
  return { date, year, month, day };
}

export const nextMonth = (p: { year: number; month: number }) => (p.month === 12 ? { year: p.year + 1, month: 1 } : { year: p.year, month: p.month + 1 });

export type Period = { year: number; month: number };
export const periodKey = (p: Period) => `${p.year}-${String(p.month).padStart(2, '0')}`;
/** За які місяці можна платити: поточний і наступний. */
export function payablePeriods(now = new Date()): Period[] {
  const { year, month } = kyivToday(now);
  return [{ year, month }, nextMonth({ year, month })];
}
/** «2027-01» → місяць, якщо за нього вже можна платити. Порожньо — поточний, чужий місяць — null. */
export function parsePayablePeriod(value: unknown, now = new Date()): Period | null {
  const periods = payablePeriods(now);
  if (value === undefined || value === null || value === '') return periods[0];
  return periods.find((p) => periodKey(p) === String(value)) || null;
}

const schemaReady = new WeakMap<object, Promise<void>>();
export function ensureBillingSchema(pool: any): Promise<void> {
  let ready = schemaReady.get(pool);
  if (!ready) {
    ready = pool.query(`
      ALTER TABLE participants ADD COLUMN IF NOT EXISTS discount_ubd BOOLEAN DEFAULT FALSE;
      CREATE TABLE IF NOT EXISTS cash_payment_claims (
        id SERIAL PRIMARY KEY,
        participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
        month INTEGER NOT NULL,
        year INTEGER NOT NULL,
        amount NUMERIC(10,2) NOT NULL,
        source TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        payment_id INTEGER,
        reviewed_by INTEGER,
        reviewed_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_cash_claims_status ON cash_payment_claims(status, participant_id);
      CREATE TABLE IF NOT EXISTS absence_notices (
        id SERIAL PRIMARY KEY,
        participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
        date DATE NOT NULL,
        reason TEXT NOT NULL,
        note TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_absence_notices_date ON absence_notices(date, participant_id);
      CREATE TABLE IF NOT EXISTS illness_requests (
        id SERIAL PRIMARY KEY,
        participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
        date_from DATE NOT NULL,
        date_to DATE NOT NULL,
        file_mime TEXT,
        file_data BYTEA,
        status TEXT NOT NULL DEFAULT 'pending',
        amount NUMERIC(10,2),
        apply_month INTEGER,
        apply_year INTEGER,
        reviewed_by INTEGER,
        reviewed_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_illness_participant ON illness_requests(participant_id, status);
    `).then(() => undefined);
    schemaReady.set(pool, ready!);
    ready!.catch(() => schemaReady.delete(pool));
  }
  return ready!;
}

async function readSetting(pool: any, keys: string[]): Promise<string | null> {
  for (const table of ['settings', 'site_content']) {
    try {
      const rows = (await pool.query(`SELECT key, value FROM ${table} WHERE key = ANY($1)`, [keys])).rows;
      for (const key of keys) {
        const value = String(rows.find((r: any) => r.key === key)?.value ?? '').trim();
        if (value) return value;
      }
    } catch { /* таблиці може не бути */ }
  }
  return null;
}

export type MonthlyDue = {
  baseUah: number; priceUah: number; creditUah: number; dueUah: number;
  discountPercent: number; discountReason: string | null; discountLabel: string | null;
};

/** Ціна місяця для учня: база − знижка (УБД або 2+ дітей) − перенесення за хворобу на цей місяць. */
export async function getMonthlyDue(pool: any, participantId: number, period: { year: number; month: number } = kyivToday()): Promise<MonthlyDue> {
  await ensureBillingSchema(pool);
  const rawBase = Number(String((await readSetting(pool, FEE_KEYS)) ?? '').replace(',', '.').replace(/\s/g, ''));
  const baseUah = rawBase > 0 ? rawBase : 2500;
  const percent = parseDiscountPercent(await readSetting(pool, ['parent_discount_percent']));
  const row = (await pool.query(
    `SELECT me.discount_ubd,
            (SELECT COUNT(*)::int FROM participants p
              WHERE (p.status IS NULL OR p.status = 'active')
                AND COALESCE(p.member_type, 'child') = 'child'
                AND (
                  (regexp_replace(COALESCE(me.parent_phone, ''), '[^0-9]', '', 'g') <> ''
                     AND regexp_replace(COALESCE(p.parent_phone, ''), '[^0-9]', '', 'g') = regexp_replace(COALESCE(me.parent_phone, ''), '[^0-9]', '', 'g'))
                  OR (TRIM(COALESCE(me.parent_login, '')) <> ''
                     AND LOWER(TRIM(COALESCE(p.parent_login, ''))) = LOWER(TRIM(me.parent_login)))
                )) AS siblings,
            (SELECT MAX(i.amount) FROM illness_requests i
              WHERE i.participant_id = me.id AND i.status = 'confirmed' AND i.apply_month = $2 AND i.apply_year = $3) AS credit
       FROM participants me WHERE me.id = $1`,
    [participantId, period.month, period.year]
  )).rows[0];
  const discount = parentDiscount({ ubd: Boolean(row?.discount_ubd), siblings: Number(row?.siblings || 0), percent });
  const priceUah = discountedMonthly(baseUah, discount.percent);
  const creditUah = Math.min(priceUah, Number(row?.credit || 0));
  return {
    baseUah, priceUah, creditUah, dueUah: Math.max(0, priceUah - creditUah),
    discountPercent: discount.percent,
    discountReason: discount.reason,
    discountLabel: discount.reason ? DISCOUNT_REASON_LABELS[discount.reason] : null,
  };
}

const hasSubscription = async (db: any, participantId: number, p: { year: number; month: number }) => (await db.query(
  `SELECT id, amount FROM payments WHERE participant_id = $1 AND month = $2 AND year = $3 AND COALESCE(type, 'subscription') = 'subscription' ORDER BY id DESC LIMIT 1`,
  [participantId, p.month, p.year]
)).rows[0] || null;

/** Місяці для екрана оплати: скільки за кожен, чи оплачено, чи чекає готівка. */
export async function getPayableMonths(pool: any, participantId: number, now = new Date()) {
  await ensureBillingSchema(pool);
  const periods = payablePeriods(now);
  const status = String((await pool.query('SELECT payment_status FROM participants WHERE id = $1', [participantId])).rows[0]?.payment_status || '').trim().toLowerCase();
  const rolled = await readSetting(pool, ['billing_rollover_month']);
  return Promise.all(periods.map(async (period, i) => {
    const [due, payment, claim] = await Promise.all([
      getMonthlyDue(pool, participantId, period),
      hasSubscription(pool, participantId, period),
      pool.query('SELECT id, amount, status FROM cash_payment_claims WHERE participant_id = $1 AND month = $2 AND year = $3 ORDER BY id DESC LIMIT 1', [participantId, period.month, period.year]),
    ]);
    // Статус в анкеті стосується поточного місяця і лише після переходу на нього.
    const byStatus = i === 0 && ['paid', 'оплачено', 'ok', 'success'].includes(status) && (!rolled || rolled >= periodKey(period));
    const paid = Boolean(payment) || byStatus;
    return { key: periodKey(period), ...period, label: monthLabel(period.month, period.year), ...due, paid, cash: paid ? null : claim.rows[0] || null };
  }));
}

/** Оплата карткою йде на місяць, який обрали батьки в рахунку. Старі рахунки без місяця — на поточний. */
export async function bookCardPayment(pool: any, invoice: any, creditedUah: number, now = new Date()): Promise<Period & { inserted: boolean }> {
  const today = kyivToday(now);
  const period: Period = invoice.month && invoice.year ? { month: Number(invoice.month), year: Number(invoice.year) } : { month: today.month, year: today.year };
  const r = await pool.query(
    `INSERT INTO payments (participant_id, amount, date, month, year, type, method, notes, reference_id)
     SELECT $1, $2, $3, $4, $5, 'subscription', 'monobank', $6, $7
     WHERE NOT EXISTS (SELECT 1 FROM payments WHERE reference_id = $7)
     RETURNING id`,
    [invoice.participant_id, creditedUah, today.date, period.month, period.year, `Оплата monobank, рахунок ${invoice.invoice_id}`, `monobank:${invoice.invoice_id}`]
  );
  if (period.month === today.month && period.year === today.year) {
    await pool.query("UPDATE participants SET payment_status = 'paid' WHERE id = $1", [invoice.participant_id]);
  }
  return { ...period, inserted: (r.rowCount || 0) > 0 };
}

async function inTransaction<T>(pool: any, participantId: number, run: (client: any) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // одна дія на учня за раз: подвійний дотик або двоє працівників не створять дві оплати
    await client.query('SELECT pg_advisory_xact_lock(4207, $1)', [participantId]);
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export type CashClaimResult = {
  success: true; alreadyPaid: boolean; pending: boolean; created: boolean; id: number | null; amount: number;
  month: number; year: number; participantName: string; groupName: string | null; coachChatId: string | null;
};

/** Батьки кажуть, що віддали готівку. Борг лишається, доки тренер не підтвердить. */
export async function createCashClaim(pool: any, participantId: number, source: 'portal' | 'telegram', chosen?: Period): Promise<CashClaimResult> {
  const today = kyivToday();
  const period = chosen || { month: today.month, year: today.year };
  const due = await getMonthlyDue(pool, participantId, period);
  return inTransaction(pool, participantId, async (db) => {
    const p = (await db.query(
      `SELECT p.id, p.name, g.name AS group_name, c.telegram_chat_id AS coach_chat_id
         FROM participants p LEFT JOIN groups g ON g.id = p.group_id LEFT JOIN coaches c ON c.id = g.coach_id WHERE p.id = $1`,
      [participantId]
    )).rows[0];
    if (!p) throw new Error('Participant not found');
    const common = { success: true as const, month: period.month, year: period.year, participantName: p.name, groupName: p.group_name || null, coachChatId: p.coach_chat_id ? String(p.coach_chat_id) : null };
    const paid = await hasSubscription(db, participantId, period);
    if (paid) {
      if (period.month === today.month && period.year === today.year) await db.query("UPDATE participants SET payment_status = 'paid' WHERE id = $1", [participantId]);
      return { ...common, alreadyPaid: true, pending: false, created: false, id: null, amount: Number(paid.amount) };
    }
    const open = (await db.query(
      `SELECT id, amount FROM cash_payment_claims WHERE participant_id = $1 AND month = $2 AND year = $3 AND status = 'pending' LIMIT 1`,
      [participantId, period.month, period.year]
    )).rows[0];
    if (open) return { ...common, alreadyPaid: false, pending: true, created: false, id: Number(open.id), amount: Number(open.amount) };
    const row = (await db.query(
      `INSERT INTO cash_payment_claims (participant_id, month, year, amount, source) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [participantId, period.month, period.year, due.dueUah, source]
    )).rows[0];
    return { ...common, alreadyPaid: false, pending: true, created: true, id: Number(row.id), amount: due.dueUah };
  });
}

export type Review = { status: 'confirmed' | 'rejected'; userId: number | null; coachId: number | null };

/** Тренер отримав (або не отримав) гроші. null — запису немає, він не з його групи або вже опрацьований. */
export async function reviewCashClaim(pool: any, claimId: number, review: Review & { amount?: number | null }) {
  await ensureBillingSchema(pool);
  const found = (await pool.query(
    `SELECT c.participant_id FROM cash_payment_claims c JOIN participants p ON p.id = c.participant_id LEFT JOIN groups g ON g.id = p.group_id
      WHERE c.id = $1 AND ($2::int IS NULL OR g.coach_id = $2)`,
    [claimId, review.coachId]
  )).rows[0];
  if (!found) return null;
  return inTransaction(pool, Number(found.participant_id), async (db) => {
    const claim = (await db.query(
      `UPDATE cash_payment_claims SET status = $2, reviewed_by = $3, reviewed_at = CURRENT_TIMESTAMP, amount = COALESCE($4, amount)
        WHERE id = $1 AND status = 'pending' RETURNING *`,
      [claimId, review.status, review.userId, review.amount ?? null]
    )).rows[0];
    if (!claim) return null;
    const period = { month: Number(claim.month), year: Number(claim.year) };
    const result = { participantId: Number(claim.participant_id), amount: Number(claim.amount), ...period, alreadyPaid: false };
    if (review.status === 'rejected') return result;
    let payment = await hasSubscription(db, result.participantId, period);
    if (payment) result.alreadyPaid = true;
    else {
      payment = (await db.query(
        `INSERT INTO payments (participant_id, amount, date, month, year, type, method, notes)
         VALUES ($1, $2, $3, $4, $5, 'subscription', 'cash', $6) RETURNING id`,
        [result.participantId, result.amount, kyivToday().date, period.month, period.year, 'Готівка: батьки повідомили, клуб підтвердив']
      )).rows[0];
    }
    await db.query('UPDATE cash_payment_claims SET payment_id = $2 WHERE id = $1', [claimId, payment.id]);
    const now = kyivToday();
    if (now.month === period.month && now.year === period.year) {
      await db.query("UPDATE participants SET payment_status = 'paid' WHERE id = $1", [result.participantId]);
    }
    return result;
  });
}

/** Підтверджена хвороба 15+ днів: половина абонемента — на перший неоплачений місяць після хвороби. */
export async function reviewIllness(pool: any, requestId: number, review: Review) {
  await ensureBillingSchema(pool);
  const found = (await pool.query(
    `SELECT i.participant_id, to_char(i.date_to, 'YYYY-MM') AS ended FROM illness_requests i JOIN participants p ON p.id = i.participant_id LEFT JOIN groups g ON g.id = p.group_id
      WHERE i.id = $1 AND i.status = 'pending' AND ($2::int IS NULL OR g.coach_id = $2)`,
    [requestId, review.coachId]
  )).rows[0];
  if (!found) return null;
  const participantId = Number(found.participant_id);
  const price = (await getMonthlyDue(pool, participantId)).priceUah;
  return inTransaction(pool, participantId, async (db) => {
    if (review.status === 'rejected') {
      const r = await db.query(`UPDATE illness_requests SET status = 'rejected', reviewed_by = $2, reviewed_at = CURRENT_TIMESTAMP WHERE id = $1 AND status = 'pending' RETURNING id`, [requestId, review.userId]);
      return r.rows[0] ? { participantId, amount: 0, month: 0, year: 0 } : null;
    }
    const [endYear, endMonth] = String(found.ended).split('-').map(Number);
    const today = kyivToday();
    let target = nextMonth({ year: endYear, month: endMonth });
    if (target.year * 12 + target.month < today.year * 12 + today.month) target = { year: today.year, month: today.month };
    for (let i = 0; i < 24; i += 1) {
      const used = (await db.query(
        `SELECT 1 FROM illness_requests WHERE participant_id = $1 AND status = 'confirmed' AND apply_month = $2 AND apply_year = $3 LIMIT 1`,
        [participantId, target.month, target.year]
      )).rows[0];
      if (!used && !(await hasSubscription(db, participantId, target))) break;
      target = nextMonth(target);
    }
    const amount = Math.round(price / 2);
    const r = await db.query(
      `UPDATE illness_requests SET status = 'confirmed', amount = $2, apply_month = $3, apply_year = $4, reviewed_by = $5, reviewed_at = CURRENT_TIMESTAMP
        WHERE id = $1 AND status = 'pending' RETURNING id`,
      [requestId, amount, target.month, target.year, review.userId]
    );
    return r.rows[0] ? { participantId, amount, month: target.month, year: target.year } : null;
  });
}

/**
 * Новий місяць: статус «Оплачено» знімається з усіх, у кого немає оплати за цей місяць.
 * Перший запуск лише запам'ятовує поточний місяць і нікого не чіпає.
 */
export async function rolloverMonth(pool: any, now = new Date()) {
  const { year, month } = kyivToday(now);
  const key = `${year}-${String(month).padStart(2, '0')}`;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(4208)');
    const last = (await client.query("SELECT value FROM settings WHERE key = 'billing_rollover_month'")).rows[0]?.value || null;
    if (last && last >= key) { await client.query('COMMIT'); return { rolled: false, month: key, reset: 0 }; }
    await client.query("INSERT INTO settings (key, value) VALUES ('billing_rollover_month', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [key]);
    let reset = 0;
    if (last) {
      const paidNow = `EXISTS (SELECT 1 FROM payments pay WHERE pay.participant_id = p.id AND pay.month = $1 AND pay.year = $2 AND COALESCE(pay.type, 'subscription') = 'subscription')`;
      reset = (await client.query(`UPDATE participants p SET payment_status = 'unpaid' WHERE LOWER(TRIM(COALESCE(p.payment_status, ''))) IN ${PAID} AND NOT ${paidNow}`, [month, year])).rowCount || 0;
      await client.query(`UPDATE participants p SET payment_status = 'paid' WHERE COALESCE(p.payment_status, 'unpaid') <> 'paid' AND ${paidNow}`, [month, year]);
    }
    await client.query('COMMIT');
    return { rolled: Boolean(last), month: key, reset };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
