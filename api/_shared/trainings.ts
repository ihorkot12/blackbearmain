// Тренування як подія: чи було воно, чи відмічене. Висновки про пропуски роблять лише за відміченими днями.

type Db = { query: (text: string, values?: any[]) => Promise<any> };

export const CANCEL_REASONS: Record<string, string> = { power: 'Немає світла', alarm: 'Повітряна тривога', coach: 'Тренер не зможе', holiday: 'Вихідний', other: 'Інша причина' };
/** За скільки днів назад нагадуємо про невідмічені групи. */
export const UNMARKED_DAYS = 7;

const schemaReady = new WeakMap<object, Promise<void>>();
export function ensureTrainingSchema(pool: any): Promise<void> {
  let ready = schemaReady.get(pool);
  if (!ready) {
    ready = pool.query(`
      CREATE TABLE IF NOT EXISTS training_cancellations (
        id SERIAL PRIMARY KEY,
        group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        date DATE NOT NULL,
        reason TEXT NOT NULL,
        notified BOOLEAN NOT NULL DEFAULT FALSE,
        created_by INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (group_id, date)
      )`).then(() => undefined);
    ready!.catch(() => schemaReady.delete(pool));
    schemaReady.set(pool, ready!);
  }
  return ready!;
}

const DAY_STARTS = [['нд', 'нед', 'sun'], ['пн', 'пон', 'mon'], ['вт', 'вів', 'tue'], ['ср', 'сер', 'wed'], ['чт', 'чет', 'thu'], ['пт', "п'ят", 'пят', 'fri'], ['сб', 'суб', 'sat']];
/** «Понеділок», «Пн», «Пн, Ср» — чи припадає рядок розкладу на цю дату. */
export const isTrainingDay = (dayText: unknown, date: string) => {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const words = String(dayText || '').toLowerCase().replace(/[’ʼ`]/g, "'").split(/[^a-zа-яіїєґ']+/).filter(Boolean);
  return words.some((w) => w === 'щодня' || w === 'daily' || DAY_STARTS[day].some((s) => w.startsWith(s)));
};
export const shiftDate = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

/** Той самий збіг розкладу з групою, що й у кабінеті батьків. */
const SAME_GROUP = `s.group_name IS NOT NULL
  AND (LOWER(TRIM(s.group_name)) = LOWER(TRIM(g.name))
    OR LOWER(TRIM(s.group_name)) LIKE LOWER(TRIM(g.name)) || ' %' OR LOWER(TRIM(s.group_name)) LIKE LOWER(TRIM(g.name)) || '(%'
    OR LOWER(TRIM(g.name)) LIKE LOWER(TRIM(s.group_name)) || ' %' OR LOWER(TRIM(g.name)) LIKE LOWER(TRIM(s.group_name)) || '(%')
  AND (g.location_id IS NULL OR s.location_id = g.location_id)
  AND (g.coach_id IS NULL OR s.coach_id = g.coach_id OR s.coach_id IS NULL)`;
const TRAINS = `COALESCE(p.status, 'active') IN ('active', 'new') AND NOT (COALESCE(p.attendance_frozen, FALSE) AND (p.attendance_frozen_until IS NULL OR p.attendance_frozen_until >= CURRENT_DATE))`;

/** Дні занять кожної групи: 1 — понеділок … 7 — неділя. */
export async function groupDays(pool: any): Promise<Map<number, number[]>> {
  const rows = (await pool.query(`SELECT g.id AS group_id, s.day_of_week FROM groups g JOIN schedule s ON ${SAME_GROUP}`)).rows;
  const out = new Map<number, number[]>();
  // 2026-06-01 — понеділок: від нього рахуємо, на які дні припадає рядок розкладу.
  for (let day = 1; day <= 7; day += 1) for (const r of rows) {
    const list = out.get(r.group_id) || [];
    if (!list.includes(day) && isTrainingDay(r.day_of_week, shiftDate('2026-06-01', day - 1))) out.set(r.group_id, [...list, day]);
  }
  return out;
}

export type UnmarkedTraining = { group_id: number; group_name: string; date: string; start_time: string };

/** Заняття за розкладом, де немає жодної відмітки і які не скасовано. Кінцева дата входить. */
export async function unmarkedTrainings(pool: any, coachId: number | null, from: string, to: string): Promise<UnmarkedTraining[]> {
  await ensureTrainingSchema(pool);
  const [slots, marked, cancelled] = await Promise.all([
    pool.query(
      `SELECT g.id AS group_id, g.name AS group_name, s.day_of_week, s.start_time,
              (SELECT to_char(MIN(p.created_at), 'YYYY-MM-DD') FROM participants p WHERE p.group_id = g.id AND ${TRAINS}) AS since
         FROM groups g JOIN schedule s ON ${SAME_GROUP}
        WHERE ($1::int IS NULL OR g.coach_id = $1)`, [coachId]),
    pool.query(
      `SELECT DISTINCT p.group_id, to_char(a.date, 'YYYY-MM-DD') AS date FROM attendance a JOIN participants p ON p.id = a.participant_id
        WHERE a.date BETWEEN $1::date AND $2::date`, [from, to]),
    pool.query(`SELECT group_id, to_char(date, 'YYYY-MM-DD') AS date FROM training_cancellations WHERE date BETWEEN $1::date AND $2::date`, [from, to]),
  ]);
  const closed = new Set([...marked.rows, ...cancelled.rows].map((r: any) => `${r.group_id}|${r.date}`));
  const out = new Map<string, UnmarkedTraining>();
  for (let date = to; date >= from; date = shiftDate(date, -1)) {
    for (const slot of slots.rows) {
      const key = `${slot.group_id}|${date}`;
      if (!slot.since || slot.since > date || closed.has(key) || !isTrainingDay(slot.day_of_week, date)) continue;
      const seen = out.get(key);
      if (!seen || String(slot.start_time) < seen.start_time) out.set(key, { group_id: slot.group_id, group_name: slot.group_name, date, start_time: String(slot.start_time || '') });
    }
  }
  return [...out.values()];
}

/** Чи всі заняття дитини від дати до вчора відмічені. Є пропущена відмітка — висновок робити рано. */
export async function hasUnmarkedSince(pool: any, participantId: number, from: string, yesterday: string): Promise<boolean> {
  await ensureTrainingSchema(pool);
  const r = await pool.query(
    `SELECT s.day_of_week,
            (SELECT COALESCE(array_agg(to_char(a.date, 'YYYY-MM-DD')), '{}') FROM attendance a WHERE a.participant_id = p.id AND a.date BETWEEN $2::date AND $3::date) AS marked,
            (SELECT COALESCE(array_agg(to_char(c.date, 'YYYY-MM-DD')), '{}') FROM training_cancellations c WHERE c.group_id = g.id AND c.date BETWEEN $2::date AND $3::date) AS cancelled
       FROM participants p JOIN groups g ON g.id = p.group_id JOIN schedule s ON ${SAME_GROUP}
      WHERE p.id = $1`, [participantId, from, yesterday]);
  if (!r.rows[0]) return false;
  const closed = new Set([...r.rows[0].marked, ...r.rows[0].cancelled]);
  for (let date = from; date <= yesterday; date = shiftDate(date, 1)) {
    if (!closed.has(date) && r.rows.some((row: any) => isTrainingDay(row.day_of_week, date))) return true;
  }
  return false;
}

/** «Давно не був» — це щонайменше два відмічені пропуски після останнього «був», а не дні без відміток. */
export const MISSED_SINCE_LAST = `(SELECT COUNT(*) FROM attendance missed WHERE missed.participant_id = p.id AND missed.status IN ('absent', 'excused') AND missed.date > COALESCE(p.last_attendance_date, DATE '1900-01-01')) >= 2`;
