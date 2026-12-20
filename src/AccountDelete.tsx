import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Trash2, CheckCircle2 } from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import { homePath } from './lib/appMode';

// Видалення акаунта з додатка (вимога App Store 5.1.1(v)).
// Запит іде адміністратору клубу, дані видаляються протягом 30 днів.
export const AccountDelete = () => {
  const navigate = useNavigate();
  const [token, setToken] = useState('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');

  useEffect(() => {
    try {
      setToken(localStorage.getItem('parent_token') || localStorage.getItem('admin_token') || '');
    } catch {
      setToken('');
    }
  }, []);

  const submit = async () => {
    if (!token || !confirmed || state === 'sending') return;
    setState('sending');
    try {
      const res = await fetch('/api/account/delete-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason: reason.trim().slice(0, 500) }),
      });
      if (!res.ok) throw new Error(String(res.status));
      try {
        ['parent_token', 'parent_name', 'admin_token', 'admin_role'].forEach((k) => localStorage.removeItem(k));
      } catch {
        /* ignore */
      }
      setState('done');
    } catch {
      setState('error');
    }
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="p-6 flex items-center justify-between border-b border-white/5">
        <button
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(homePath()))}
          aria-label="Назад"
          className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center"
        >
          <ArrowLeft size={20} />
        </button>
        <BrandLogo size="sm" />
        <div className="w-10" />
      </header>

      <main className="flex-1 p-6 max-w-lg mx-auto w-full">
        {state === 'done' ? (
          <div className="text-center pt-16">
            <CheckCircle2 size={48} className="mx-auto mb-6 text-emerald-500" />
            <h1 className="text-2xl font-black uppercase tracking-tight mb-3">Запит прийнято</h1>
            <p className="text-zinc-400 text-sm leading-relaxed mb-10">
              Акаунт і повʼязані з ним дані буде видалено протягом 30 днів. Ви вийшли з кабінету на цьому пристрої.
            </p>
            <button
              onClick={() => navigate(homePath(), { replace: true })}
              className="w-full py-4 rounded-2xl bg-white/5 font-bold"
            >
              На головну
            </button>
          </div>
        ) : !token ? (
          <div className="pt-10">
            <h1 className="text-2xl font-black uppercase tracking-tight mb-3">Видалення акаунта</h1>
            <p className="text-zinc-400 text-sm leading-relaxed mb-8">
              Щоб видалити акаунт, спершу увійдіть у кабінет, який хочете видалити.
            </p>
            <button
              onClick={() => navigate('/app')}
              className="w-full py-4 rounded-2xl bg-red-600 font-bold"
            >
              Увійти
            </button>
          </div>
        ) : (
          <div className="pt-6">
            <h1 className="text-2xl font-black uppercase tracking-tight mb-3">Видалення акаунта</h1>
            <p className="text-zinc-400 text-sm leading-relaxed mb-6">
              Буде видалено вхід у кабінет, профіль учня, історію відвідувань, оплат і повідомлень. Строк — до 30 днів.
              Дані, які клуб мусить зберігати за законом (наприклад, фінансові записи), зберігаються до кінця строку,
              а потім теж видаляються.
            </p>

            <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 mb-2" htmlFor="del-reason">
              Причина (необовʼязково)
            </label>
            <textarea
              id="del-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              rows={3}
              className="w-full mb-6 rounded-2xl bg-zinc-900 border border-white/10 p-4 text-sm outline-none focus:border-red-600"
            />

            <label className="flex items-start gap-3 mb-8 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-1 h-5 w-5 accent-red-600"
              />
              Розумію, що відновити акаунт після видалення не можна
            </label>

            {state === 'error' && (
              <p className="mb-4 text-sm text-red-500">Не вдалося надіслати запит. Перевірте інтернет і спробуйте ще раз.</p>
            )}

            <button
              id="account-delete-submit"
              onClick={submit}
              disabled={!confirmed || state === 'sending'}
              className="w-full py-4 rounded-2xl bg-red-600 font-bold flex items-center justify-center gap-3 disabled:opacity-40"
            >
              <Trash2 size={18} />
              {state === 'sending' ? 'Надсилаємо…' : 'Видалити акаунт'}
            </button>
          </div>
        )}
      </main>
    </div>
  );
};

export default AccountDelete;
