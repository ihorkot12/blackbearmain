// Режим додатка: сайт відкрито з іконки на екрані (PWA), у нативній оболонці Capacitor
// або через вхід /app. У цьому режимі «додому» веде на /app, а не на лендинг.
export const APP_MODE_KEY = 'bb_app_mode';

export function markAppMode() {
  try {
    localStorage.setItem(APP_MODE_KEY, '1');
  } catch {
    /* приватний режим Safari */
  }
}

export function isAppMode(): boolean {
  try {
    if (localStorage.getItem(APP_MODE_KEY) === '1') return true;
  } catch {
    /* ignore */
  }
  try {
    if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  } catch {
    /* ignore */
  }
  if ((navigator as any).standalone === true) return true;
  return Boolean((window as any).Capacitor?.isNativePlatform?.());
}

export function homePath(): string {
  return isAppMode() ? '/app' : '/';
}
