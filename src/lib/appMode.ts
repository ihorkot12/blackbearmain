// Режим додатка: сайт відкрито з іконки на екрані (PWA) або в нативній оболонці Capacitor.
// У цьому режимі «додому» веде на /app, а не на лендинг. Звичайна вкладка браузера додатком не буває,
// навіть якщо в ній колись відкривали кабінет.
export function isAppMode(): boolean {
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

/** «Назад»: туди, звідки прийшли на нашому сайті; якщо прийшли ззовні, то на головну. */
export function goBack(navigate: (to: any) => void) {
  const idx = Number(window.history.state?.idx) || 0;
  let own = false;
  try {
    own = Boolean(document.referrer) && new URL(document.referrer).origin === window.location.origin && window.history.length > 1;
  } catch {
    /* ignore */
  }
  if (idx > 0) navigate(-1);
  else if (own) window.history.back();
  else navigate(homePath());
}
