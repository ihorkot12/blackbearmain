import React, { useState } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { toast } from 'sonner';

/** Зміна власного пароля: батьки, тренер, адміністратор. Після зміни інші пристрої виходять, цей лишається. */
export const PasswordDialog = ({ tokenKey, least, forced = false, onClose }: { tokenKey: 'parent_token' | 'admin_token'; least: number; forced?: boolean; onClose: () => void }) => {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = current.length > 0 && next.trim().length >= least;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem(tokenKey) || ''}` },
        body: JSON.stringify({ currentPassword: current, newPassword: next.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'Не вдалося змінити пароль'); return; }
      if (data.token) localStorage.setItem(tokenKey, data.token);
      toast.success('Пароль змінено. На інших пристроях доведеться увійти знову');
      onClose();
    } catch { setError('Немає звʼязку. Спробуйте ще раз'); } finally { setBusy(false); }
  };
  const field = 'h-14 w-full rounded-2xl border border-white/15 bg-black px-4 pr-14 text-base text-white outline-none focus:border-white/50';

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/85 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Зміна пароля">
      <form onSubmit={save} className="w-full max-w-md rounded-3xl border border-white/10 bg-zinc-950 p-6 text-white">
        <div className="flex items-start justify-between gap-4">
          <h3 className="text-2xl font-black">{forced ? 'Задайте новий пароль' : 'Змінити пароль'}</h3>
          {!forced && <button type="button" onClick={onClose} aria-label="Закрити" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10"><X size={18} /></button>}
        </div>
        {forced && <p className="mt-2 text-zinc-300">Ваш пароль закороткий, його легко підібрати. Без нового пароля далі не можна.</p>}
        <label className="mt-5 block text-sm font-semibold text-zinc-300" htmlFor="pw-old">Старий пароль</label>
        <div className="relative mt-2"><input id="pw-old" type={show ? 'text' : 'password'} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={field} />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Сховати' : 'Показати'} className="absolute right-1 top-1 flex h-12 w-12 items-center justify-center text-zinc-400">{show ? <EyeOff size={19} /> : <Eye size={19} />}</button></div>
        <label className="mt-4 block text-sm font-semibold text-zinc-300" htmlFor="pw-new">Новий пароль, від {least} символів</label>
        <input id="pw-new" type={show ? 'text' : 'password'} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={`${field} mt-2`} />
        {error && <p role="alert" className="mt-3 text-[#ff6b7d]">{error}</p>}
        <button type="submit" disabled={!ready || busy} className="mt-6 h-14 w-full rounded-2xl bg-[#C8102E] font-bold disabled:opacity-40">{busy ? 'Зберігаю' : 'Зберегти пароль'}</button>
      </form>
    </div>
  );
};
