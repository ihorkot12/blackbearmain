// Сповіщення в додаток з App Store (APNs) і Google Play (FCM). Без ключів у середовищі обидва вимкнені,
// і додаток навіть не питає дозволу. Ключі: APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY (вміст .p8),
// FCM_SERVICE_ACCOUNT (JSON сервісного акаунта Firebase).
import crypto from 'node:crypto';
import http2 from 'node:http2';

export type NativePlatform = 'ios' | 'android';
export type NativeMessage = { title: string; body: string; url: string; tag?: string };
/** gone — токена більше немає (додаток видалили), запис можна стерти. */
type Result = 'sent' | 'failed' | 'gone';

const TOPIC = 'ua.kyiv.shinkarate.app';
const PREFIX = { ios: 'apns:', android: 'fcm:' } as const;
const b64 = (v: string | Buffer) => Buffer.from(v).toString('base64url');
const pem = (v: string) => v.replace(/\\n/g, '\n').trim();

export const nativeEndpoint = (platform: NativePlatform, token: string) => PREFIX[platform] + token;
export const isNativeEndpoint = (endpoint: string) => endpoint.startsWith(PREFIX.ios) || endpoint.startsWith(PREFIX.android);

const apns = () => {
  const { APNS_KEY_ID: keyId, APNS_TEAM_ID: teamId, APNS_PRIVATE_KEY: key } = process.env;
  return keyId && teamId && key ? { keyId: keyId.trim(), teamId: teamId.trim(), key: pem(key) } : null;
};
const fcm = () => {
  try {
    const a = JSON.parse(process.env.FCM_SERVICE_ACCOUNT || '');
    return a.client_email && a.private_key && a.project_id ? a : null;
  } catch { return null; }
};

export const nativePushReady = () => ({ ios: Boolean(apns()), android: Boolean(fcm()) });

export const validNativeToken = (platform: unknown, token: unknown): platform is NativePlatform =>
  typeof token === 'string' && (platform === 'ios' ? /^[0-9a-f]{64,200}$/i.test(token) : platform === 'android' && /^[\w:-]{20,400}$/.test(token));

function jwt(header: object, claims: object, key: string, alg: 'ES256' | 'RS256') {
  const head = `${b64(JSON.stringify({ ...header, alg }))}.${b64(JSON.stringify(claims))}`;
  return `${head}.${b64(crypto.sign('sha256', Buffer.from(head), alg === 'ES256' ? { key, dsaEncoding: 'ieee-p1363' } : key))}`;
}

let apnsToken: { value: string; at: number } | null = null;
let fcmToken: { value: string; until: number } | null = null;

function apnsAuth(a: NonNullable<ReturnType<typeof apns>>) {
  // Apple просить оновлювати токен не частіше ніж раз на 20 хвилин і не рідше ніж раз на годину
  if (!apnsToken || Date.now() - apnsToken.at > 45 * 60_000) {
    apnsToken = { value: jwt({ kid: a.keyId }, { iss: a.teamId, iat: Math.floor(Date.now() / 1000) }, a.key, 'ES256'), at: Date.now() };
  }
  return apnsToken.value;
}

async function sendApple(tokens: string[], message: NativeMessage): Promise<Result[]> {
  const account = apns();
  if (!account) return tokens.map(() => 'failed');
  const auth = apnsAuth(account);
  const client = http2.connect(process.env.APNS_HOST || 'https://api.push.apple.com');
  client.on('error', () => {});
  const payload = JSON.stringify({ aps: { alert: { title: message.title, body: message.body }, sound: 'default' }, url: message.url });
  try {
    return await Promise.all(tokens.map((token) => new Promise<Result>((resolve) => {
      const req = client.request({
        ':method': 'POST', ':path': `/3/device/${token}`, authorization: `bearer ${auth}`, 'apns-topic': TOPIC, 'apns-push-type': 'alert',
        'apns-expiration': String(Math.floor(Date.now() / 1000) + 86400), ...(message.tag ? { 'apns-collapse-id': crypto.createHash('sha1').update(message.tag).digest('hex') } : {}),
      });
      let status = 0;
      let text = '';
      req.setTimeout(8000, () => req.close());
      req.on('response', (h) => { status = Number(h[':status']); });
      req.on('data', (c) => { text += c; });
      req.on('error', () => resolve('failed'));
      req.on('close', () => {
        if (status === 200) return resolve('sent');
        if (status === 410 || /BadDeviceToken|DeviceTokenNotForTopic/.test(text)) return resolve('gone');
        console.error('APNs refused', status, text.slice(0, 200));
        resolve('failed');
      });
      req.end(payload);
    })));
  } finally { client.close(); }
}

async function fcmAuth(a: any) {
  if (!fcmToken || fcmToken.until < Date.now()) {
    const now = Math.floor(Date.now() / 1000);
    const uri = a.token_uri || 'https://oauth2.googleapis.com/token';
    const assertion = jwt({ typ: 'JWT' }, { iss: a.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: uri, iat: now, exp: now + 3600 }, pem(a.private_key), 'RS256');
    const res = await fetch(uri, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }), signal: AbortSignal.timeout(8000) });
    const out: any = await res.json();
    if (!res.ok || !out.access_token) throw new Error(`FCM auth ${res.status}`);
    fcmToken = { value: out.access_token, until: Date.now() + 50 * 60_000 };
  }
  return fcmToken.value;
}

async function sendGoogle(tokens: string[], message: NativeMessage): Promise<Result[]> {
  const account = fcm();
  if (!account) return tokens.map(() => 'failed');
  let auth: string;
  try { auth = await fcmAuth(account); } catch (e) { console.error('FCM auth failed', e); return tokens.map(() => 'failed'); }
  return Promise.all(tokens.map(async (token): Promise<Result> => {
    try {
      const res = await fetch(`${process.env.FCM_HOST || 'https://fcm.googleapis.com'}/v1/projects/${account.project_id}/messages:send`, {
        method: 'POST', headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ message: { token, notification: { title: message.title, body: message.body }, data: { url: message.url }, android: { priority: 'HIGH', ttl: '86400s', notification: { ...(message.tag ? { tag: message.tag } : {}) } } } }),
      });
      if (res.ok) return 'sent';
      const text = await res.text();
      if (res.status === 404 || /UNREGISTERED/.test(text)) return 'gone';
      console.error('FCM refused', res.status, text.slice(0, 200));
      return 'failed';
    } catch { return 'failed'; }
  }));
}

/** Результати в тому ж порядку, що й адреси. */
export async function sendNative(endpoints: string[], message: NativeMessage): Promise<Result[]> {
  const pick = (p: NativePlatform) => endpoints.filter((e) => e.startsWith(PREFIX[p]));
  const [ios, android] = [pick('ios'), pick('android')];
  const [a, g] = await Promise.all([
    ios.length ? sendApple(ios.map((e) => e.slice(PREFIX.ios.length)), message) : [],
    android.length ? sendGoogle(android.map((e) => e.slice(PREFIX.android.length)), message) : [],
  ]);
  const by = new Map<string, Result>([...ios.map((e, i) => [e, a[i]] as const), ...android.map((e, i) => [e, g[i]] as const)]);
  return endpoints.map((e) => by.get(e) || 'failed');
}
