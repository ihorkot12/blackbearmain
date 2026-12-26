// Міст до телефона. Працює лише всередині додатка з App Store або Google Play;
// на сайті й у PWA кожна функція тихо нічого не робить, а плагіни не завантажуються.
type Token = 'parent_token' | 'admin_token';
type Platform = 'ios' | 'android' | 'web';

const REMIND = 'bb_remind';
const LOCK = 'bb_lock';
const PUSH = 'bb_push_token';
const HOURS_BEFORE = 2;
const PER_CHILD = 10;

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string | null) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* сховище недоступне */ }
};

export const isNative = () => Boolean((window as any).Capacitor?.isNativePlatform?.());
export const platform = (): Platform => (isNative() ? (window as any).Capacitor.getPlatform() : 'web');

/** Адреса, куди додатку можна перейти зовні: лише наші екрани. */
export const safePath = (value: unknown): string | null => {
  const path = String(value || '');
  return /^\/(app|parent|admin|dashboard|shop|documents|encyclopedia)(?:[/?#]|$)/.test(path) && !path.includes('\\') ? path : null;
};
const go = (value: unknown) => { const path = safePath(value); if (path) window.location.assign(path); };

/** Оплата: у додатку сторінка monobank відкривається поверх кабінету. onClose — коли її закрили. */
export async function openPayment(url: string, onClose?: () => void) {
  if (!isNative()) { window.location.assign(url); return; }
  const { Browser } = await import('@capacitor/browser');
  const handle = await Browser.addListener('browserFinished', () => { handle.remove(); onClose?.(); });
  await Browser.open({ url, toolbarColor: '#050505' });
}

export async function tap() {
  if (!isNative()) return;
  const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
  Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}

// --- Замок: Face ID, відбиток або код телефона ---

export const lockOn = () => isNative() && read(LOCK) === '1';

/** true — людину впізнано або на телефоні взагалі немає коду, тож питати нічого. */
export async function unlock(reason: string): Promise<boolean> {
  const { BiometricAuth } = await import('@aparajita/capacitor-biometric-auth');
  const info = await BiometricAuth.checkBiometry();
  if (!info.isAvailable && !info.deviceIsSecure) return true;
  try {
    await BiometricAuth.authenticate({ reason, cancelTitle: 'Скасувати', allowDeviceCredential: true, iosFallbackTitle: 'Код телефона', androidTitle: 'Black Bear Dojo', androidSubtitle: reason });
    return true;
  } catch { return false; }
}

export async function setLock(on: boolean): Promise<'ok' | 'no-code' | 'cancelled'> {
  if (on) {
    const { BiometricAuth } = await import('@aparajita/capacitor-biometric-auth');
    const info = await BiometricAuth.checkBiometry();
    if (!info.isAvailable && !info.deviceIsSecure) return 'no-code';
  }
  if (!(await unlock(on ? 'Увімкнути захист кабінету' : 'Вимкнути захист кабінету'))) return 'cancelled';
  write(LOCK, on ? '1' : null);
  return 'ok';
}

// --- Нагадування про тренування (працюють і без інтернету) ---

export const remindersOn = () => read(REMIND) === '1';

export async function setReminders(on: boolean): Promise<boolean> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  if (on) {
    const { display } = await LocalNotifications.requestPermissions();
    if (display !== 'granted') return false;
    write(REMIND, '1');
  } else {
    write(REMIND, null);
    await clearReminders();
  }
  window.dispatchEvent(new Event('bb-reminders'));
  return true;
}

async function clearReminders(of?: (id: number) => boolean) {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const { notifications } = await LocalNotifications.getPending();
  const mine = notifications.filter((n) => !of || of(n.id)).map((n) => ({ id: n.id }));
  if (mine.length) await LocalNotifications.cancel({ notifications: mine });
}

/** Перепланувати нагадування дитини за свіжим розкладом: скасовані заняття й канікули випадають. */
export async function planReminders(child: { id: number; name: string; frozen: boolean }, items: any[], cancelled: { date: string }[], today: string) {
  if (!isNative() || !remindersOn() || !(child.id > 0)) return;
  const [{ LocalNotifications }, { nextTrainingDates, trainingAt }] = await Promise.all([import('@capacitor/local-notifications'), import('../club/ParentLists')]);
  const base = child.id * 100;
  await clearReminders((id) => id >= base && id < base + 100);
  if (child.frozen) return;
  const off = new Set(cancelled.map((c) => c.date));
  const notifications = nextTrainingDates(items, today, PER_CHILD + off.size)
    .filter((date) => !off.has(date))
    .slice(0, PER_CHILD)
    .flatMap((date, i) => {
      const entry = trainingAt(items, date);
      const [h, m] = String(entry?.start_time || '').split(':').map(Number);
      if (!entry || !Number.isFinite(h) || !Number.isFinite(m)) return [];
      const [y, mo, d] = date.split('-').map(Number);
      const at = new Date(y, mo - 1, d, h - HOURS_BEFORE, m);
      if (at.getTime() <= Date.now()) return [];
      return [{
        id: base + i,
        title: `${child.name}: тренування о ${entry.start_time}`,
        body: [entry.location_name, 'зміни дивіться в розкладі'].filter(Boolean).join(', '),
        schedule: { at, allowWhileIdle: true },
        extra: { url: '/parent?tab=schedule' },
      }];
    });
  if (notifications.length) await LocalNotifications.schedule({ notifications });
}

// --- Сповіщення від клубу ---

/** Чи може клуб зараз надсилати сповіщення в цей додаток і чи дозволила їх людина. */
export async function pushState(): Promise<'off' | 'ask' | 'on' | 'denied'> {
  const ready = await fetch('/api/push/native').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  if (!ready[platform()]) return 'off';
  const { PushNotifications } = await import('@capacitor/push-notifications');
  const { receive } = await PushNotifications.checkPermissions();
  if (receive === 'denied') return 'denied';
  return receive === 'granted' && read(PUSH) ? 'on' : 'ask';
}

const authed = (tokenKey: Token, path: string, body: unknown) =>
  fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${read(tokenKey) || ''}` }, body: JSON.stringify(body) });

export async function enablePush(tokenKey: Token): Promise<boolean> {
  const { PushNotifications } = await import('@capacitor/push-notifications');
  const { receive } = await PushNotifications.requestPermissions();
  if (receive !== 'granted') return false;
  const token = await new Promise<string>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('timeout')), 20000);
    const done = (fn: () => void) => { window.clearTimeout(timer); fn(); };
    PushNotifications.addListener('registration', (t) => done(() => resolve(t.value)));
    PushNotifications.addListener('registrationError', (e) => done(() => reject(new Error(e.error))));
    PushNotifications.register().catch((e) => done(() => reject(e)));
  });
  await PushNotifications.removeAllListeners();
  await listenToPush();
  const res = await authed(tokenKey, '/api/push/native', { platform: platform(), token });
  if (!res.ok) throw new Error(String(res.status));
  write(PUSH, token);
  return true;
}

async function listenToPush() {
  const { PushNotifications } = await import('@capacitor/push-notifications');
  await PushNotifications.addListener('pushNotificationActionPerformed', (e) => go(e.notification.data?.url));
}

/** Вихід з акаунта: цей телефон більше не отримує нічого про дитину. Викликати до видалення токена. */
export async function leaveAccount(tokenKey: Token) {
  if (!isNative()) return;
  const token = read(PUSH);
  try {
    if (token) await authed(tokenKey, '/api/push/unsubscribe', { endpoint: `${platform() === 'ios' ? 'apns' : 'fcm'}:${token}` });
    if (tokenKey === 'parent_token') await clearReminders();
  } catch { /* вихід важливіший */ }
  write(PUSH, null);
  write(REMIND, null);
  write(LOCK, null);
}

/** Запуск разом із додатком: кнопка «Назад», повернення з оплати, дотик до сповіщення. */
export async function startNative() {
  if (!isNative()) return;
  const [{ App }, { Browser }, { LocalNotifications }] = await Promise.all([
    import('@capacitor/app'), import('@capacitor/browser'), import('@capacitor/local-notifications'),
  ]);
  App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) { window.history.back(); return; }
    // екран, відкритий зі сповіщення чи після оплати: «Назад» веде в кабінет, а вже звідти згортає додаток
    if (/^\/(app|parent|admin|dashboard)\/?$/.test(window.location.pathname)) App.minimizeApp(); else window.location.replace('/app');
  });
  App.addListener('appUrlOpen', ({ url }) => {
    let path: string | null = null;
    try { path = new URL(url).searchParams.get('to'); } catch { return; }
    if (platform() === 'ios') Browser.close().catch(() => {});
    go(path);
  });
  LocalNotifications.addListener('localNotificationActionPerformed', (e) => go(e.notification.extra?.url));
  listenToPush().catch(() => {});
}
