// Пуш-сповіщення для сайту й додатка (Web Push): працюють на Android і на iPhone з iOS 16.4+,
// якщо сайт додано на екран «Додому». Ключі VAPID беруться з env, а якщо їх немає —
// генеруються один раз і зберігаються в таблиці settings, тож налаштовувати нічого не треба.
import webpush from 'web-push';
import { isNativeEndpoint, sendNative } from './native-push.js';

let vapidReady: Promise<{ publicKey: string; privateKey: string } | null> | null = null;
let schemaReady: Promise<void> | null = null;

// VAPID subject: адреса сайту (можна замінити змінною WEB_PUSH_SUBJECT)
const SUBJECT = process.env.WEB_PUSH_SUBJECT || 'https://shin-karate.kyiv.ua';

export function ensurePushSchema(pool: any) {
  if (!schemaReady) {
    schemaReady = pool
      .query(`CREATE TABLE IF NOT EXISTS push_subscriptions (
        id SERIAL PRIMARY KEY,
        endpoint TEXT UNIQUE NOT NULL,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        role TEXT NOT NULL,
        participant_id INTEGER,
        admin_user_id INTEGER,
        user_agent TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        last_success_at TIMESTAMPTZ
      )`)
      .then(() => pool.query('CREATE INDEX IF NOT EXISTS push_subscriptions_participant_idx ON push_subscriptions (participant_id)'))
      .then(() => undefined)
      .catch((error: unknown) => {
        schemaReady = null;
        throw error;
      });
  }
  return schemaReady as Promise<void>;
}

export function getVapidKeys(pool: any) {
  if (!vapidReady) {
    vapidReady = (async () => {
      const envPublic = process.env.WEB_PUSH_PUBLIC_KEY?.trim();
      const envPrivate = process.env.WEB_PUSH_PRIVATE_KEY?.trim();
      if (envPublic && envPrivate) return { publicKey: envPublic, privateKey: envPrivate };
      if (!pool) return null;
      const read = async () => {
        const r = await pool.query("SELECT key, value FROM settings WHERE key IN ('web_push_public_key', 'web_push_private_key')");
        return {
          pub: r.rows.find((x: any) => x.key === 'web_push_public_key')?.value as string | undefined,
          priv: r.rows.find((x: any) => x.key === 'web_push_private_key')?.value as string | undefined,
        };
      };
      let current = await read();
      if (!current.pub || !current.priv) {
        const keys = webpush.generateVAPIDKeys();
        // ON CONFLICT DO NOTHING: якщо два запити згенерували ключі одночасно, лишається перший
        await pool.query(
          `INSERT INTO settings (key, value) VALUES ('web_push_public_key', $1), ('web_push_private_key', $2)
           ON CONFLICT (key) DO NOTHING`,
          [keys.publicKey, keys.privateKey]
        );
        current = await read();
      }
      return current.pub && current.priv ? { publicKey: current.pub, privateKey: current.priv } : null;
    })().catch((error) => {
      vapidReady = null;
      console.error('Web push keys unavailable:', error);
      return null;
    });
  }
  return vapidReady;
}

type PushMessage = { title: string; body: string; url?: string; tag?: string };

/** Телефони з додатком і браузери лежать в одній таблиці: перші впізнаємо за адресою apns: або fcm:. */
async function sendToRows(pool: any, rows: any[], message: PushMessage) {
  const phones = rows.filter((r) => isNativeEndpoint(r.endpoint));
  const [web, app] = await Promise.all([sendToBrowsers(pool, rows.filter((r) => !isNativeEndpoint(r.endpoint)), message), sendToPhones(pool, phones, message)]);
  return { sent: web.sent + app.sent, failed: web.failed + app.failed };
}

async function sendToPhones(pool: any, rows: any[], message: PushMessage) {
  if (!rows.length) return { sent: 0, failed: 0 };
  const results = await sendNative(rows.map((r) => r.endpoint), { title: message.title.slice(0, 80), body: message.body.slice(0, 240), url: message.url || '/app', tag: message.tag });
  const ids = (kind: string) => rows.filter((_, i) => results[i] === kind).map((r) => r.id);
  const [sent, gone] = [ids('sent'), ids('gone')];
  if (sent.length) await pool.query('UPDATE push_subscriptions SET last_success_at = NOW() WHERE id = ANY($1)', [sent]).catch(() => {});
  if (gone.length) await pool.query('DELETE FROM push_subscriptions WHERE id = ANY($1)', [gone]).catch(() => {});
  return { sent: sent.length, failed: rows.length - sent.length };
}

async function sendToBrowsers(pool: any, rows: any[], message: PushMessage) {
  const keys = rows.length ? await getVapidKeys(pool) : null;
  if (!keys) return { sent: 0, failed: 0 };
  webpush.setVapidDetails(SUBJECT, keys.publicKey, keys.privateKey);
  const payload = JSON.stringify({
    title: message.title.slice(0, 80),
    body: message.body.slice(0, 240),
    url: message.url || '/app',
    tag: message.tag,
  });
  let sent = 0;
  let failed = 0;
  await Promise.all(
    rows.map(async (row) => {
      try {
        await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload, { TTL: 60 * 60 * 24 });
        sent += 1;
        await pool.query('UPDATE push_subscriptions SET last_success_at = NOW() WHERE id = $1', [row.id]).catch(() => {});
      } catch (error: any) {
        failed += 1;
        // 404/410 — підписки більше немає (видалили додаток або вимкнули сповіщення)
        if (error?.statusCode === 404 || error?.statusCode === 410) {
          await pool.query('DELETE FROM push_subscriptions WHERE id = $1', [row.id]).catch(() => {});
        }
      }
    })
  );
  return { sent, failed };
}

export async function sendPushToParticipant(pool: any, participantId: number, message: PushMessage) {
  if (!pool) return { sent: 0, failed: 0 };
  await ensurePushSchema(pool);
  const rows = await pool.query('SELECT * FROM push_subscriptions WHERE participant_id = $1', [participantId]);
  return sendToRows(pool, rows.rows, message);
}

/** Адміни і тренер групи цього учня. */
export async function sendPushToStaffOf(pool: any, participantId: number, message: PushMessage) {
  if (!pool) return { sent: 0, failed: 0 };
  await ensurePushSchema(pool);
  const rows = await pool.query(
    `SELECT s.* FROM push_subscriptions s JOIN admin_users u ON u.id = s.admin_user_id
      WHERE s.participant_id IS NULL AND (u.role <> 'coach' OR u.coach_id = (SELECT g.coach_id FROM participants p JOIN groups g ON g.id = p.group_id WHERE p.id = $1))`,
    [participantId]
  );
  return sendToRows(pool, rows.rows, message);
}

export async function sendPushToRole(pool: any, role: string, message: PushMessage) {
  if (!pool) return { sent: 0, failed: 0 };
  await ensurePushSchema(pool);
  const rows = await pool.query('SELECT * FROM push_subscriptions WHERE role = $1', [role]);
  return sendToRows(pool, rows.rows, message);
}

/** Працівники з цією роллю зараз (роль береться з акаунта, а не з часу підписки). 'owner' — головний тренер. */
export async function sendPushToTeam(pool: any, role: 'manager' | 'owner', message: PushMessage, userId: number | null = null) {
  if (!pool) return { sent: 0, failed: 0 };
  await ensurePushSchema(pool);
  const rows = await pool.query(
    `SELECT s.* FROM push_subscriptions s JOIN admin_users u ON u.id = s.admin_user_id WHERE s.participant_id IS NULL AND (CASE WHEN $1 = 'owner' THEN u.is_owner ELSE u.role = $1 END) AND ($2::int IS NULL OR u.id = $2)`, [role, userId]);
  return sendToRows(pool, rows.rows, message);
}

export async function savePushSubscription(
  pool: any,
  sub: { endpoint: string; p256dh: string; auth: string },
  owner: { role: string; participantId?: number | null; adminUserId?: number | null },
  userAgent: string
) {
  await ensurePushSchema(pool);
  await pool.query(
    `INSERT INTO push_subscriptions (endpoint, p256dh, auth, role, participant_id, admin_user_id, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (endpoint) DO UPDATE SET
       p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, role = EXCLUDED.role,
       participant_id = EXCLUDED.participant_id, admin_user_id = EXCLUDED.admin_user_id, user_agent = EXCLUDED.user_agent`,
    [sub.endpoint, sub.p256dh, sub.auth, owner.role, owner.participantId ?? null, owner.adminUserId ?? null, userAgent.slice(0, 300)]
  );
}

export async function deletePushSubscription(pool: any, endpoint: string) {
  await ensurePushSchema(pool);
  await pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [endpoint]);
}
