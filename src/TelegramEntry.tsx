import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { isTelegram, telegramSignIn } from './lib/telegram';

/** Перший екран кабінету в Telegram. Підключеного батька одразу ведемо в кабінет, новому показуємо вхід, реєстрацію і гру. */
export const TelegramEntry = () => {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let off = false;
    (async () => {
      const out = sessionStorage.getItem('tgOut');
      const inside = out ? false : (await telegramSignIn()) || Boolean(localStorage.getItem('parent_token'));
      if (off) return;
      if (inside) navigate(`/parent${window.location.search}`, { replace: true });
      else setReady(true);
    })();
    return () => { off = true; };
  }, [navigate]);

  const row = 'flex min-h-16 w-full items-center justify-between rounded-2xl px-6 py-4 text-left text-lg font-bold transition-transform active:scale-[.98]';
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-black px-5 py-10 text-white">
      <Helmet><title>Кабінет Black Bear Dojo в Telegram</title><meta name="robots" content="noindex" /></Helmet>
      <img src="/bbd-logo.svg" alt="Black Bear Dojo" width={128} height={128} className="h-32 w-32" />
      {!ready ? <p className="mt-6 text-zinc-400" role="status">Відкриваю кабінет…</p> : (
        <div className="mt-8 w-full max-w-sm">
          <h1 className="text-center text-3xl font-black">Кабінет клубу</h1>
          <p className="mb-8 mt-3 text-center text-zinc-300">
            {isTelegram()
              ? 'Увійдіть один раз. Далі кабінет відкриватиметься сам, а сповіщення приходитимуть у цей чат.'
              : 'Розклад, оплата, завдання й рейтинг дитини.'}
          </p>
          <div className="grid gap-3">
            <Link to="/auth?role=parent" className={`${row} bg-red-600 text-white`}>Увійти в кабінет</Link>
            <Link to="/register-member" className={`${row} bg-white text-black`}>Зареєструвати дитину</Link>
            <a href="/gra" className={`${row} border border-white/25 text-white`}>Грати</a>
          </div>
        </div>
      )}
    </div>
  );
};

export default TelegramEntry;
