import React, { useEffect, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { enablePush, isNative, pushState } from '../native/bridge';

// Картка «Увімкнути сповіщення». Показується, коли пуші можливі, ще не дозволені і картку не закривали.
// На iPhone пуші працюють лише з іконки на екрані «Додому» (iOS 16.4+), тож у звичайному Safari підказуємо, як її додати.
const DISMISS_KEY = 'bb_push_prompt_dismissed';

const urlBase64ToUint8Array = (base64: string) => {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;

export const PushPrompt = ({ tokenKey }: { tokenKey: 'parent_token' | 'admin_token' }) => {
  const [state, setState] = useState<'hidden' | 'ask' | 'ios-install' | 'busy' | 'done' | 'error'>('hidden');

  useEffect(() => {
    try {
      if (localStorage.getItem(DISMISS_KEY) === '1') return;
    } catch {
      /* ignore */
    }
    if (isNative()) {
      pushState().then((s) => { if (s === 'ask') setState('ask'); }).catch(() => {});
      return;
    }
    if (!('serviceWorker' in navigator) || window.location.protocol !== 'https:') return;
    if (isIos() && !isStandalone()) {
      setState('ios-install');
      return;
    }
    if (!('PushManager' in window) || !('Notification' in window)) return;
    if (Notification.permission === 'denied') return;
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setState(sub && Notification.permission === 'granted' ? 'hidden' : 'ask'))
      .catch(() => {});
  }, []);

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* ignore */
    }
    setState('hidden');
  };

  const enable = async () => {
    setState('busy');
    try {
      if (isNative()) {
        if (!(await enablePush(tokenKey))) return setState('hidden');
        setState('done');
        setTimeout(() => setState('hidden'), 2500);
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') return setState('hidden');
      const keyRes = await fetch('/api/push/public-key');
      const { publicKey } = await keyRes.json();
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
      const token = localStorage.getItem(tokenKey) || '';
      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setState('done');
      setTimeout(() => setState('hidden'), 2500);
    } catch {
      setState('error');
    }
  };

  if (state === 'hidden') return null;

  return (
    <div className="mb-6 flex items-start gap-4 rounded-2xl border border-white/10 bg-zinc-950 p-4">
      <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C8102E]/15 text-[#ff4d63]">
        <BellRing size={20} />
      </div>
      <div className="min-w-0 flex-1">
        {state === 'ios-install' ? (
          <>
            <p className="font-bold">Сповіщення на iPhone</p>
            <p className="mt-1 text-sm leading-relaxed text-zinc-400">
              Натисніть «Поділитися» в Safari, потім «На екран Додому». Відкрийте клуб з іконки — і тут зʼявиться кнопка сповіщень.
            </p>
          </>
        ) : state === 'done' ? (
          <p className="font-bold">Сповіщення увімкнено</p>
        ) : (
          <>
            <p className="font-bold">Сповіщення від тренера</p>
            <p className="mt-1 text-sm leading-relaxed text-zinc-400">
              Перенесення тренувань, оголошення і нагадування про оплату — одразу на телефон.
            </p>
            {state === 'error' && <p className="mt-2 text-sm text-red-500">Не вдалося увімкнути. Спробуйте ще раз.</p>}
            <button
              onClick={enable}
              disabled={state === 'busy'}
              className="mt-3 rounded-xl bg-[#C8102E] px-4 py-2.5 text-sm font-bold disabled:opacity-50"
            >
              {state === 'busy' ? 'Вмикаємо…' : 'Увімкнути сповіщення'}
            </button>
          </>
        )}
      </div>
      {state !== 'busy' && (
        <button onClick={dismiss} aria-label="Закрити" className="-mr-1 -mt-1 flex h-8 w-8 items-center justify-center rounded-full text-zinc-500">
          <X size={16} />
        </button>
      )}
    </div>
  );
};

export default PushPrompt;
