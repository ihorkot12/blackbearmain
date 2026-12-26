import { useEffect, useState } from 'react';
import { BellRing, Clock, ScanFace } from 'lucide-react';
import { toast } from 'sonner';
import { enablePush, isNative, lockOn, platform, pushState, remindersOn, setLock, setReminders } from './bridge';

type Props = { tokenKey: 'parent_token' | 'admin_token' };

/** Налаштування самого додатка на цьому телефоні. На сайті не показується. */
export const AppSettings = ({ tokenKey }: Props) => (isNative() ? <Settings tokenKey={tokenKey} /> : null);

const Settings = ({ tokenKey }: Props) => {
  const [push, setPush] = useState<Awaited<ReturnType<typeof pushState>>>('off');
  const [remind, setRemind] = useState(remindersOn);
  const [lock, setLockState] = useState(lockOn);
  const [busy, setBusy] = useState('');

  useEffect(() => { pushState().then(setPush).catch(() => {}); }, []);

  const run = (key: string, action: () => Promise<void>) => async () => {
    if (busy) return;
    setBusy(key);
    try { await action(); } catch { toast.error('Не вдалося. Спробуйте ще раз'); } finally { setBusy(''); }
  };

  const denied = 'Сповіщення вимкнені в налаштуваннях телефона для Black Bear Dojo';
  const rows = [
    push !== 'off' && {
      key: 'push', icon: BellRing, title: 'Сповіщення від клубу', on: push === 'on',
      text: push === 'denied' ? denied : push === 'on' ? 'Вимкнути можна в налаштуваннях телефона' : 'Оголошення, зміни занять, оплата',
      action: async () => {
        if (push === 'on') return;
        if (push === 'denied' || !(await enablePush(tokenKey))) { setPush('denied'); toast.error(denied); return; }
        setPush('on');
      },
    },
    tokenKey === 'parent_token' && {
      key: 'remind', icon: Clock, title: 'Нагадати про тренування', on: remind, text: 'За 2 години до початку',
      action: async () => {
        if (!(await setReminders(!remind))) { toast.error(denied); return; }
        setRemind(!remind);
      },
    },
    {
      key: 'lock', icon: ScanFace, title: platform() === 'ios' ? 'Вхід за Face ID' : 'Вхід за відбитком', on: lock, text: 'Або за кодом телефона',
      action: async () => {
        const result = await setLock(!lock);
        if (result === 'no-code') toast.error('Спершу встановіть код блокування на телефоні');
        if (result === 'ok') setLockState(!lock);
      },
    },
  ].filter(Boolean) as { key: string; icon: typeof Clock; title: string; text: string; on: boolean; action: () => Promise<void> }[];

  return (
    <section>
      <h3 className="mb-2 px-1 text-base font-bold">Додаток на цьому телефоні</h3>
      <div className="divide-y divide-white/10 overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50">
        {rows.map((row) => (
          <button key={row.key} type="button" role="switch" aria-checked={row.on} disabled={busy === row.key} onClick={run(row.key, row.action)} className="flex min-h-[72px] w-full items-center gap-4 px-5 py-4 text-left disabled:opacity-60">
            <row.icon size={22} strokeWidth={1.8} className="shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{row.title}</span>
              <span className="block text-sm text-zinc-400">{row.text}</span>
            </span>
            <span aria-hidden="true" className={`flex h-8 w-[52px] shrink-0 items-center rounded-full p-1 transition-colors ${row.on ? 'justify-end bg-[#C8102E]' : 'justify-start bg-zinc-700'}`}><span className="h-6 w-6 rounded-full bg-white" /></span>
          </button>
        ))}
      </div>
    </section>
  );
};
