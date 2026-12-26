import { useCallback, useEffect, useRef, useState } from 'react';
import { homePath } from '../lib/appMode';
import { leaveAccount, lockOn, unlock } from './bridge';

const AWAY_MS = 60_000;

/** Екран поверх кабінету, поки людину не впізнали: на старті й після хвилини поза додатком. */
export const AppLock = () => {
  const [locked, setLocked] = useState(lockOn);
  const [asking, setAsking] = useState(false);
  const busy = useRef(false);
  const left = useRef(0);

  const ask = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setAsking(true);
    const ok = await unlock('Відкрити кабінет').catch(() => false);
    left.current = 0;
    if (ok) setLocked(false);
    setAsking(false);
    // вікно Face ID саме ховає і показує додаток, тож ці події не рахуємо
    window.setTimeout(() => { busy.current = false; }, 600);
  }, []);

  useEffect(() => {
    if (lockOn()) ask();
    const onVisible = () => {
      if (!lockOn() || busy.current) return;
      if (document.hidden) { left.current = Date.now(); return; }
      if (left.current && Date.now() - left.current > AWAY_MS) { setLocked(true); ask(); }
      left.current = 0;
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [ask]);

  if (!locked) return null;

  const signOut = async () => {
    for (const key of ['parent_token', 'admin_token'] as const) {
      if (localStorage.getItem(key)) await leaveAccount(key);
      localStorage.removeItem(key);
    }
    window.location.href = homePath();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Кабінет закрито" className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-black px-8 text-center text-white" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <img src="/bbd-emblem.svg" alt="Black Bear Dojo" className="h-24 w-24" />
      <h1 className="mt-6 text-2xl font-black">Кабінет закрито</h1>
      <button type="button" onClick={ask} disabled={asking} className="mt-8 min-h-14 w-full max-w-xs rounded-2xl bg-[#C8102E] text-base font-bold disabled:opacity-60">Відкрити</button>
      <button type="button" onClick={signOut} className="mt-3 min-h-11 text-sm font-semibold text-zinc-400">Вийти з акаунта</button>
    </div>
  );
};
