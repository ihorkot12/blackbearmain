/**
 * Сайт усередині Telegram (Mini App). Telegram передає дані входу в адресі після #,
 * тож окремий скрипт Telegram не потрібен: говоримо з ним його ж подіями.
 */
const KEY = 'tgInit';

const post = (type: string, data: object = {}) => {
  try {
    const w = window as any;
    if (w.TelegramWebviewProxy) w.TelegramWebviewProxy.postEvent(type, JSON.stringify(data));
    else if (w.external && 'notify' in w.external) w.external.notify(JSON.stringify({ eventType: type, eventData: data }));
    else if (window.parent !== window) window.parent.postMessage(JSON.stringify({ eventType: type, eventData: data }), 'https://web.telegram.org');
  } catch { /* поза Telegram */ }
};

/** Викликати один раз до малювання: маршрути сайту стирають частину адреси після #. */
export const startTelegram = () => {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  if (!hash.has('tgWebAppVersion') && !hash.has('tgWebAppData')) return;
  try { sessionStorage.setItem(KEY, hash.get('tgWebAppData') || ''); } catch { /* приватний режим */ }
  post('web_app_ready');
  post('web_app_expand');
  post('web_app_set_header_color', { color: '#000000' });
  post('web_app_set_background_color', { color: '#000000' });
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
};

const initData = () => { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } };
export const isTelegram = () => Boolean(initData());

const call = (path: string, token?: string) =>
  fetch(`/api/telegram/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ initData: initData() }),
  });

/** Вхід без пароля, якщо цей Telegram уже підключений до кабінету. */
export const telegramSignIn = async (): Promise<boolean> => {
  if (!isTelegram()) return false;
  try {
    const res = await call('webapp-auth');
    const data = await res.json();
    if (!res.ok || !data.token) return false;
    localStorage.setItem('parent_token', data.token);
    localStorage.setItem('parent_name', data.name || '');
    return true;
  } catch { return false; }
};

/** Після входу паролем або реєстрації: сповіщення приходитимуть у цей Telegram. */
export const telegramLink = async (): Promise<boolean> => {
  const token = localStorage.getItem('parent_token');
  if (!isTelegram() || !token || sessionStorage.getItem('tgLinked')) return false;
  try {
    const res = await call('webapp-link', token);
    if (!res.ok) return false;
    sessionStorage.setItem('tgLinked', '1');
    return !(await res.json()).already;
  } catch { return false; }
};
