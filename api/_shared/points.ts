// Бали і рейтинг в одному місці. Журнал points_log — єдине джерело; participants.rank_points — лише його готова сума.
import { kyivToday } from './billing.js';

export const POINT_RULES = {
  attendance: 1,
  homework: { easy: 3, medium: 5, hard: 7 } as Record<string, number>,
  homeworkMax: 10,
  badge: 10,
  place: { 1: 30, 2: 20, 3: 15 } as Record<number, number>,
  participation: 5,
  seminar: 10,
  club_event: 10,
  certification: 20,
};

/** Був на тренуванні: «присутній» або «запізнився». */
export const ATTENDED_SQL = `('present', 'late')`;
const ATTENDANCE_REASONS = `('attendance', 'attendance_removal', 'attendance_clear')`;
/** Перерва в тренуваннях, після якої серія починається спочатку. */
const STREAK_GAP_DAYS = 14;

type Db = { query: (sql: string, params?: any[]) => Promise<any> };

export async function inTransaction<T>(pool: any, work: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Замикає учня. Якщо в картці балів більше, ніж у журналі (старі ручні правки, імпорт), різниця стає рядком журналу. */
export async function openLedger(db: Db, participantId: number): Promise<number | null> {
  const locked = await db.query('SELECT COALESCE(rank_points, 0)::int AS total, created_at FROM participants WHERE id = $1 FOR UPDATE', [participantId]);
  if (!locked.rows[0]) return null;
  const sum = Number((await db.query('SELECT COALESCE(SUM(points), 0)::int AS sum FROM points_log WHERE participant_id = $1', [participantId])).rows[0].sum);
  const total = Number(locked.rows[0].total);
  if (total > sum) {
    await db.query(
      `INSERT INTO points_log (participant_id, points, reason, date) VALUES ($1, $2, 'opening_balance', COALESCE($3::timestamp::date, CURRENT_DATE))`,
      [participantId, total - sum, locked.rows[0].created_at || null]
    );
  }
  return Math.max(total, sum);
}

export async function closeLedger(db: Db, participantId: number): Promise<number> {
  const r = await db.query(
    `UPDATE participants SET rank_points = GREATEST(0, (SELECT COALESCE(SUM(points), 0) FROM points_log WHERE participant_id = $1))
      WHERE id = $1 RETURNING rank_points`,
    [participantId]
  );
  return Number(r.rows[0]?.rank_points || 0);
}

/** Бали за подію з посиланням (ДЗ, змагання, нагорода): завжди один рядок на подію, скільки б разів її не правили. */
export async function setReferencePoints(db: Db, participantId: number, reference: string, points: number, reason: string, date: string): Promise<number> {
  await openLedger(db, participantId);
  await db.query('DELETE FROM points_log WHERE participant_id = $1 AND reference_id = $2', [participantId, reference]);
  if (points !== 0) {
    await db.query(
      'INSERT INTO points_log (participant_id, points, reason, date, reference_id) VALUES ($1, $2, $3, $4, $5)',
      [participantId, points, reason, date, reference]
    );
  }
  return closeLedger(db, participantId);
}

export async function addPoints(db: Db, participantId: number, points: number, reason: string, date: string): Promise<number | null> {
  if ((await openLedger(db, participantId)) === null) return null;
  await db.query('INSERT INTO points_log (participant_id, points, reason, date) VALUES ($1, $2, $3, $4)', [participantId, points, reason, date]);
  return closeLedger(db, participantId);
}

/** Ручна зміна загальної суми: у журналі видно різницю, рейтинг місяця не змінюється. */
export async function setTotalPoints(db: Db, participantId: number, total: number): Promise<number | null> {
  const current = await openLedger(db, participantId);
  if (current === null) return null;
  const diff = Math.max(0, Math.trunc(total)) - current;
  if (diff !== 0) {
    await db.query(`INSERT INTO points_log (participant_id, points, reason, date) VALUES ($1, $2, 'balance_correction', $3)`, [participantId, diff, kyivToday().date]);
  }
  return closeLedger(db, participantId);
}

export async function recalculateStreak(db: Db, participantId: number) {
  const r = await db.query(
    `SELECT to_char(date, 'YYYY-MM-DD') AS date, status FROM attendance WHERE participant_id = $1 ORDER BY attendance.date DESC LIMIT 400`,
    [participantId]
  );
  let streak = 0;
  let last: string | null = null;
  let previous: string | null = null;
  let broken = false;
  for (const row of r.rows) {
    const attended = row.status === 'present' || row.status === 'late';
    if (attended && !last) last = row.date;
    // Пропуск без причини обриває серію, поважна причина — ні.
    if (row.status === 'absent') broken = true;
    if (!attended || broken) { if (broken && last) break; continue; }
    if (previous && (Date.parse(previous) - Date.parse(row.date)) / 86400000 > STREAK_GAP_DAYS) break;
    streak += 1;
    previous = row.date;
  }
  await db.query('UPDATE participants SET streak = $1, last_attendance_date = $2 WHERE id = $3', [streak, last, participantId]);
}

/** Єдиний спосіб записати відвідування. status = null знімає відмітку. Бал за день або є, або його немає. */
export async function saveAttendance(db: Db, row: { participantId: number; date: string; status: string | null; notes?: string | null; coachId?: number | null }) {
  const { participantId, date, status } = row;
  await openLedger(db, participantId);
  if (status === null) {
    await db.query('DELETE FROM attendance WHERE participant_id = $1 AND date = $2', [participantId, date]);
  } else {
    await db.query(
      `INSERT INTO attendance (participant_id, date, status, notes, coach_id) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (participant_id, date) DO UPDATE SET status = EXCLUDED.status, coach_id = EXCLUDED.coach_id${row.notes === undefined ? '' : ', notes = EXCLUDED.notes'}`,
      [participantId, date, status, row.notes ?? null, row.coachId ?? null]
    );
  }
  await db.query(`DELETE FROM points_log WHERE participant_id = $1 AND date = $2 AND reason IN ${ATTENDANCE_REASONS}`, [participantId, date]);
  if (status === 'present' || status === 'late') {
    await db.query(`INSERT INTO points_log (participant_id, points, reason, date) VALUES ($1, $2, 'attendance', $3)`, [participantId, POINT_RULES.attendance, date]);
  }
  await recalculateStreak(db, participantId);
  return closeLedger(db, participantId);
}

/** Після злиття двох записів однієї дитини: один бал за один день, сума — не менша за бачену раніше. */
export async function mergeLedgers(db: Db, participantId: number) {
  await db.query(
    `DELETE FROM points_log a USING points_log b
      WHERE a.participant_id = $1 AND b.participant_id = $1 AND a.reason = 'attendance' AND b.reason = 'attendance' AND a.date = b.date AND a.id > b.id`,
    [participantId]
  );
  await openLedger(db, participantId);
  await recalculateStreak(db, participantId);
  return closeLedger(db, participantId);
}

export function eventPoints(type: string, result?: string | null): number {
  if (type === 'seminar') return POINT_RULES.seminar;
  if (type === 'certification') return POINT_RULES.certification;
  if (type === 'club_event') return POINT_RULES.club_event;
  // «11 місце» — не перше: беремо число цілком.
  const place = Number(String(result || '').trim().match(/^(\d+)(?=\D|$)/)?.[1] || String(result || '').match(/(\d+)\s*(?:-?\S{0,2}\s+)?місце/i)?.[1] || 0);
  return POINT_RULES.place[place] || POINT_RULES.participation;
}

export const homeworkPoints = (difficulty?: string | null) => POINT_RULES.homework[String(difficulty)] ?? POINT_RULES.homework.medium;

// ---------- Рейтинг ----------

export type RatingPeriod = 'month' | 'season' | 'quarter' | 'year';
const MONTHS = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
const iso = (year: number, month0: number) => {
  const d = new Date(Date.UTC(year, month0, 1));
  return { text: d.toISOString().slice(0, 10), year: d.getUTCFullYear(), month0: d.getUTCMonth() };
};

/** shift = 0 — поточний період, −1 — попередній. Кінець не входить. */
export function periodRange(period: RatingPeriod, shift = 0, now = new Date()) {
  const today = kyivToday(now);
  const m0 = today.month - 1;
  if (period === 'year') {
    const s = iso(today.year + shift, 0);
    return { start: s.text, end: iso(s.year + 1, 0).text, label: `${s.year} рік` };
  }
  if (period === 'season') {
    // Зима: грудень–лютий, весна: березень–травень і так далі.
    const s = iso(today.year, m0 - (today.month % 3) + shift * 3);
    const name = ({ 11: 'Зима', 2: 'Весна', 5: 'Літо', 8: 'Осінь' } as Record<number, string>)[s.month0];
    return { start: s.text, end: iso(s.year, s.month0 + 3).text, label: `${name} ${s.month0 === 11 ? `${s.year}/${String(s.year + 1).slice(2)}` : s.year}` };
  }
  if (period === 'quarter') {
    const s = iso(today.year, Math.floor(m0 / 3) * 3 + shift * 3);
    return { start: s.text, end: iso(s.year, s.month0 + 3).text, label: `${s.month0 / 3 + 1} квартал ${s.year}` };
  }
  const s = iso(today.year, m0 + shift);
  return { start: s.text, end: iso(s.year, s.month0 + 1).text, label: `${MONTHS[s.month0]} ${s.year}` };
}

// Тренування рахуємо за самими відмітками відвідування, решту — за журналом балів.
const EARNED = `
  SELECT participant_id, date, ${POINT_RULES.attendance} AS points, 'training' AS kind FROM attendance WHERE status IN ${ATTENDED_SQL}
  UNION ALL
  SELECT participant_id, date, points,
         CASE WHEN reason = 'homework' THEN 'homework'
              WHEN reason = 'badge' THEN 'badge'
              WHEN reference_id LIKE 'comp\\_%' OR reason LIKE 'competition%' OR reason LIKE 'certification%' OR reason LIKE 'club\\_event%' THEN 'event'
              ELSE 'coach' END AS kind
    FROM points_log WHERE reason IS NULL OR reason NOT IN ('attendance', 'attendance_removal', 'attendance_clear', 'opening_balance', 'balance_correction')`;

const SCORE_COLUMNS = `
  COALESCE(SUM(e.points), 0)::int AS period_points,
  COUNT(*) FILTER (WHERE e.kind = 'training')::int AS trainings,
  COALESCE(SUM(e.points) FILTER (WHERE e.kind = 'homework'), 0)::int AS homework_points,
  COUNT(*) FILTER (WHERE e.kind = 'homework')::int AS homework_count,
  COALESCE(SUM(e.points) FILTER (WHERE e.kind = 'event'), 0)::int AS event_points,
  COUNT(*) FILTER (WHERE e.kind = 'event')::int AS event_count,
  COALESCE(SUM(e.points) FILTER (WHERE e.kind = 'badge'), 0)::int AS badge_points,
  COALESCE(SUM(e.points) FILTER (WHERE e.kind = 'coach'), 0)::int AS coach_points`;
/** Рівні бали: вище той, хто більше тренувався, далі — хто більше зробив удома. Якщо рівне все — місце спільне. */
const ORDER = 'period_points DESC, trainings DESC, homework_points DESC';

type Scope = { coachId?: number | null; groupId?: number | null };
const scopeSql = (scope: Scope, params: any[]) => {
  let sql = '';
  if (scope.coachId) { params.push(scope.coachId); sql += ` AND g.coach_id = $${params.length}`; }
  if (scope.groupId) { params.push(scope.groupId); sql += ` AND p.group_id = $${params.length}`; }
  return sql;
};

export async function getRating(db: Db, range: { start: string; end: string }, scope: Scope = {}, limit = 50, alsoIds: number[] = []): Promise<any[]> {
  const params: any[] = [range.start, range.end, kyivToday().date, alsoIds];
  const where = scopeSql(scope, params);
  params.push(limit);
  const r = await db.query(`
    WITH e AS (SELECT * FROM (${EARNED}) x WHERE date >= $1::date AND date < $2::date AND date <= $3::date),
    scored AS (
      SELECT p.id, p.name, p.belt, p.group_id, g.name AS group_name, l.name AS location_name,
             GREATEST(COALESCE(p.rank_points, 0), 0)::int AS total_points, ${SCORE_COLUMNS}
        FROM participants p
        LEFT JOIN groups g ON g.id = p.group_id
        LEFT JOIN locations l ON l.id = g.location_id
        LEFT JOIN e ON e.participant_id = p.id
       WHERE COALESCE(p.status, 'active') IN ('active', 'new')${where}
       GROUP BY p.id, g.name, l.name
    ), ranked AS (
      SELECT *, RANK() OVER (ORDER BY ${ORDER})::int AS place, ROW_NUMBER() OVER (ORDER BY ${ORDER}, name)::int AS row_no FROM scored
    )
    SELECT * FROM ranked WHERE row_no <= $${params.length} OR id = ANY($4::int[]) ORDER BY row_no`, params);
  return r.rows;
}

/** Спортсмен кожного завершеного місяця (за рівних показників — кілька). */
export async function getMonthlyWinners(db: Db, scope: Scope = {}, months = 12): Promise<any[]> {
  const params: any[] = [periodRange('month', -months).start, periodRange('month').start];
  const where = scopeSql(scope, params);
  const r = await db.query(`
    WITH scored AS (
      SELECT to_char(date_trunc('month', e.date), 'YYYY-MM') AS month, p.id, p.name, g.name AS group_name, ${SCORE_COLUMNS}
        FROM (${EARNED}) e
        JOIN participants p ON p.id = e.participant_id
        LEFT JOIN groups g ON g.id = p.group_id
       WHERE e.date >= $1::date AND e.date < $2::date${where}
       GROUP BY 1, p.id, g.name
    ), ranked AS (SELECT *, RANK() OVER (PARTITION BY month ORDER BY ${ORDER})::int AS place FROM scored WHERE period_points > 0)
    SELECT * FROM ranked WHERE place = 1 ORDER BY month DESC, name`, params);
  return r.rows.map((row: any) => ({ ...row, label: `${MONTHS[Number(row.month.slice(5)) - 1]} ${row.month.slice(0, 4)}` }));
}
