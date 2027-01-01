// Рейтинг гри «Шлях Куми»: псевдонім гравця і найкращий нескінченний біг за тиждень та за весь час.
// Сервер видає підписаний квиток на старті забігу, тому рекорд не можна надіслати швидше, ніж його можна пробігти.
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS game_players (
    uid TEXT PRIMARY KEY,
    name TEXT,
    hidden BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS game_players_name ON game_players (lower(name));
  CREATE TABLE IF NOT EXISTS game_runs (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL REFERENCES game_players(uid) ON DELETE CASCADE,
    df SMALLINT NOT NULL,
    m INTEGER NOT NULL,
    c INTEGER NOT NULL,
    score INTEGER NOT NULL,
    at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS game_runs_at ON game_runs (at);
  CREATE INDEX IF NOT EXISTS game_runs_uid ON game_runs (uid, score DESC);`;

/** Складність множить метри: легко, нормально, складно. Те саме написано гравцю в грі. */
export const DF_K = [0.6, 1, 1.4];
/** Найбільша можлива швидкість на кожній складності з запасом, метрів за секунду. */
const V_MAX = [14, 16.5, 19];
export const gameScore = (df: number, m: number, c: number) => Math.round(m * DF_K[df]) + c;

const LOOK: Record<string, string> = { a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', i: 'і', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у', '0': 'о', '3': 'з', '4': 'ч', '1': 'і', '@': 'а', '6': 'б' };
const BAD = /(х+у+[йїєюяі]|п+[іиї]+[зс]+д|бл[яа]+[дтц]|бля|(^|за|на|ви|вы|у|по|до|про|от)[єеї]+б+[алуин]|йоб|сук[аио]|курв|муд[аио]|г[ао]нд[оа]н|п[іие]д[ао]р|^п[іи]др$|шлюх|залуп|дроч|срак|срал|жоп|г[оі]вн|чмо|фаш[иі]|нац[иі]ст|гітлер|гитлер|путін|путин|русн|москал|кацап|хохол|чурк|секс|порн)/u;
const BAD_LAT = /(fuck|shit|bitch|cunt|dick|cock|nigg|fagg|porn|sex|hitler|nazi|putin|blya|suka|huy|hui|pizd|ebat|eblan)/;
/** Псевдонім: 2–14 знаків, літери, цифри, пробіл, дефіс. Повертає чисте імʼя або причину відмови. */
export function cleanName(raw: unknown): { name: string } | { error: string } {
  const name = String(raw ?? '').normalize('NFC').replace(/[’'`]/g, 'ʼ').replace(/\s+/g, ' ').trim();
  if (name.length < 2) return { error: 'Імʼя закоротке, треба хоча б 2 літери.' };
  if (name.length > 14) return { error: 'Імʼя задовге, вміщається 14 знаків.' };
  if (!/^[\p{Script=Cyrillic}\p{Script=Latin}0-9ʼ _-]+$/u.test(name) || !/\p{L}{2}/u.test(name)) return { error: 'Лише літери, цифри, пробіл і дефіс.' };
  if ((name.match(/\d/g) || []).length > 4) return { error: 'Забагато цифр. Номер телефону писати не можна.' };
  const low = name.toLowerCase();
  const cyr = [...low].map((ch) => LOOK[ch] || ch).join('').replace(/[^\p{Script=Cyrillic}]/gu, '').replace(/(.)\1+/gu, '$1');
  if (BAD.test(cyr) || BAD.test(low.replace(/[^\p{Script=Cyrillic}]/gu, '')) || BAD_LAT.test(low.replace(/[^a-z]/g, ''))) return { error: 'Таке імʼя не підійде. Вигадай інше.' };
  return { name };
}

const ready = new WeakMap<object, Promise<void>>();
const ensure = (pool: any) => {
  let p = ready.get(pool);
  if (!p) { p = pool.query(SCHEMA).then(() => undefined); p!.catch(() => ready.delete(pool)); ready.set(pool, p!); }
  return p!;
};
const UID = /^[0-9a-f-]{20,40}$/i;
/** Тиждень рейтингу починається в понеділок за Києвом. */
const WEEK = `r.at >= (date_trunc('week', now() AT TIME ZONE 'Europe/Kyiv') AT TIME ZONE 'Europe/Kyiv')`;

async function board(pool: any, all: boolean, uid = '', limit = 20) {
  const { rows } = await pool.query(
    `WITH best AS (
       SELECT DISTINCT ON (r.uid) r.uid, p.name, r.score, r.m, r.df, r.at FROM game_runs r JOIN game_players p ON p.uid = r.uid
       WHERE ${all ? 'TRUE' : WEEK} AND p.name IS NOT NULL AND NOT p.hidden ORDER BY r.uid, r.score DESC, r.at
     ), placed AS (SELECT *, row_number() OVER (ORDER BY score DESC, at) AS place FROM best)
     SELECT place::int, uid, name, score, m, df, (SELECT count(*)::int FROM placed) AS total FROM placed WHERE place <= $1 OR uid = $2 ORDER BY place`, [limit, uid]);
  const view = (r: any) => ({ p: r.place, name: r.name, score: r.score, m: r.m, df: r.df, me: !!uid && r.uid === uid });
  const mine = rows.find((r: any) => uid && r.uid === uid);
  return { rows: rows.filter((r: any) => r.place <= limit).map(view), me: mine ? view(mine) : null, total: rows[0]?.total || 0 };
}

export function registerGameRoutes({ app, pool, secret, requireStaff }: { app: any; pool: any; secret: string; requireStaff: any }) {
  const key = crypto.createHash('sha256').update(`${secret}:game-run-v1`).digest();
  const sign = (body: string) => crypto.createHmac('sha256', key).update(body).digest('base64url').slice(0, 27);
  const limit = rateLimit({ windowMs: 10 * 60 * 1000, max: 120, message: { error: 'Забагато спроб. Зачекай кілька хвилин.' }, standardHeaders: true, legacyHeaders: false, validate: false });
  const safe = (fn: (req: any, res: any) => Promise<any>) => async (req: any, res: any) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!pool) return res.status(503).json({ error: 'Рейтинг зараз недоступний' });
    try { await ensure(pool); await fn(req, res); } catch (e) { console.error('game', e); if (!res.headersSent) res.status(500).json({ error: 'Рейтинг зараз недоступний' }); }
  };

  app.post('/api/game/board', limit, safe(async (req, res) => {
    const uid = UID.test(String(req.body?.uid || '')) ? String(req.body.uid) : '';
    const [week, all] = await Promise.all([board(pool, false, uid), board(pool, true, uid)]);
    res.json({ week, all });
  }));

  app.post('/api/game/start', limit, safe(async (req, res) => {
    const uid = String(req.body?.uid || ''), df = Number(req.body?.df);
    if (!UID.test(uid) || ![0, 1, 2].includes(df)) return res.status(400).json({ error: 'Невірний запит' });
    const body = [crypto.randomBytes(9).toString('base64url'), Date.now().toString(36), df, crypto.createHash('sha256').update(uid).digest('base64url').slice(0, 12)].join('.');
    res.json({ t: `${body}.${sign(body)}` });
  }));

  app.post('/api/game/finish', limit, safe(async (req, res) => {
    const uid = String(req.body?.uid || ''), part = String(req.body?.t || '').split('.'), m = Math.round(Number(req.body?.m)), c = Math.round(Number(req.body?.c));
    if (!UID.test(uid) || part.length !== 5 || !(m >= 0) || !(c >= 0)) return res.status(400).json({ error: 'Невірний запит' });
    const sig = part[4], body = part.slice(0, 4).join('.'), want = sign(body);
    if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want)) || part[3] !== crypto.createHash('sha256').update(uid).digest('base64url').slice(0, 12)) return res.status(400).json({ error: 'Невірний запит' });
    const sec = (Date.now() - parseInt(part[1], 36)) / 1000, df = Number(part[2]);
    if (sec > 3 * 3600 || m > sec * V_MAX[df] + 40 || c > sec * 12 + 60) return res.status(400).json({ error: 'Результат не зараховано' });
    await pool.query('INSERT INTO game_players (uid) VALUES ($1) ON CONFLICT DO NOTHING', [uid]);
    const score = gameScore(df, m, c);
    await pool.query('INSERT INTO game_runs (id, uid, df, m, c, score) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING', [part[0], uid, df, m, c, score]);
    // зберігаємо лише найкращі: старі слабкі забіги гравця прибираємо
    await pool.query(`DELETE FROM game_runs WHERE uid = $1 AND at < now() - interval '8 days' AND id <> (SELECT id FROM game_runs WHERE uid = $1 ORDER BY score DESC LIMIT 1)`, [uid]);
    const named = (await pool.query('SELECT name, hidden FROM game_players WHERE uid = $1', [uid])).rows[0];
    const [week, all] = await Promise.all([board(pool, false, uid), board(pool, true, uid)]);
    res.json({ score, name: named?.name || null, week, all });
  }));

  app.post('/api/game/name', limit, safe(async (req, res) => {
    const uid = String(req.body?.uid || ''), q = cleanName(req.body?.name);
    if (!UID.test(uid)) return res.status(400).json({ error: 'Невірний запит' });
    if ('error' in q) return res.status(400).json({ error: q.error });
    try {
      await pool.query('INSERT INTO game_players (uid, name) VALUES ($1, $2) ON CONFLICT (uid) DO UPDATE SET name = EXCLUDED.name', [uid, q.name]);
    } catch (e: any) {
      if (e?.code === '23505') return res.status(409).json({ error: 'Таке імʼя вже є. Додай цифру або вигадай інше.' });
      throw e;
    }
    const [week, all] = await Promise.all([board(pool, false, uid), board(pool, true, uid)]);
    res.json({ name: q.name, week, all });
  }));

  // Адмінка: прибрати імʼя з рейтингу або повернути. Номер гравця назовні не віддаємо, лише його відбиток.
  const tag = (uid: string) => crypto.createHash('sha256').update(`${secret}:${uid}`).digest('base64url').slice(0, 16);
  app.get('/api/game/players', requireStaff, safe(async (_req, res) => {
    const { rows } = await pool.query(`SELECT p.uid, p.name, p.hidden, max(r.score) AS score, max(r.score) FILTER (WHERE ${WEEK}) AS week, count(r.id)::int AS runs, max(r.at) AS last
      FROM game_players p LEFT JOIN game_runs r ON r.uid = p.uid WHERE p.name IS NOT NULL GROUP BY p.uid ORDER BY max(r.score) FILTER (WHERE ${WEEK}) DESC NULLS LAST, max(r.score) DESC NULLS LAST LIMIT 200`);
    res.json(rows.map((r: any) => ({ id: tag(r.uid), name: r.name, hidden: r.hidden, score: r.score, week: r.week, runs: r.runs, last: r.last })));
  }));
  app.post('/api/game/players/hide', requireStaff, safe(async (req, res) => {
    const id = String(req.body?.id || ''), hidden = req.body?.hidden === true;
    const uid = (await pool.query('SELECT uid FROM game_players WHERE name IS NOT NULL')).rows.map((r: any) => r.uid).find((u: string) => tag(u) === id);
    if (!uid) return res.status(404).json({ error: 'Гравця не знайдено' });
    await pool.query('UPDATE game_players SET hidden = $2 WHERE uid = $1', [uid, hidden]);
    res.json({ success: true });
  }));
}
