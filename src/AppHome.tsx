import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

// Стартовий екран додатка для того, хто ще не входив.
// Головне на екрані — справжнє фото з клубної фотосесії, далі одна червона кнопка для батьків
// і кілька спокійних рядків для решти. Без карток різних кольорів і без декоративних підписів.
const rows = [
  { path: '/auth?role=admin', title: 'Тренер, менеджер, адмін', hint: 'Журнал, групи, оплати' },
  { path: '/register-member', title: 'Записати дитину', hint: 'Анкета нового учня, 3 хвилини' },
  { path: '/merch', title: 'Мерч', hint: 'Доґі з клубним шевроном, розміри й ціни' },
];

export const AppHome = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-[100svh] bg-black text-white flex flex-col w-full md:max-w-[480px] md:mx-auto md:border-x md:border-white/10">
      <section className="relative h-[58svh] min-h-[360px] overflow-hidden">
        <img
          src="/kids/coach-kid.webp"
          alt="Тренер Black Bear Dojo з учнем"
          className="absolute inset-0 w-full h-full object-cover object-[50%_18%]"
          fetchPriority="high"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black" />
        <div
          className="absolute inset-x-0 top-0 flex items-center justify-between px-6"
          style={{ paddingTop: 'max(1.25rem, env(safe-area-inset-top))' }}
        >
          <img src="/bbd-logo-anim.svg" alt="Black Bear Dojo" className="w-11 h-11" />
          <a href="/shin-gi" className="text-[13px] font-semibold text-white/80 underline-offset-4 hover:underline">
            SHIN GI
          </a>
        </div>
        <div className="absolute inset-x-0 bottom-0 px-6 pb-2">
          <h1 className="font-[var(--font-display)] text-[44px] leading-[0.95] font-black tracking-[-0.03em]">
            Black Bear
            <br />
            Dojo
          </h1>
          <p className="mt-3 text-[15px] text-zinc-400">Кіокушин карате для дітей і дорослих у Києві.</p>
        </div>
      </section>

      <main className="flex-1 flex flex-col px-6 pt-7" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
        <button
          id="app-home-parent"
          onClick={() => navigate('/auth?role=parent')}
          className="w-full h-[60px] rounded-2xl bg-[#C8102E] active:bg-[#a50d26] text-[17px] font-bold flex items-center justify-between px-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          Увійти як батьки
          <ChevronRight size={20} />
        </button>

        <nav className="mt-5 border-t border-white/10" aria-label="Інші розділи">
          {rows.map((row) => (
            <button
              key={row.path}
              onClick={() => navigate(row.path)}
              className="w-full flex items-center justify-between gap-4 py-[18px] border-b border-white/10 text-left focus:outline-none focus-visible:bg-white/5"
            >
              <span>
                <span className="block text-[16px] font-semibold">{row.title}</span>
                <span className="block mt-0.5 text-[13px] text-zinc-500">{row.hint}</span>
              </span>
              <ChevronRight size={18} className="text-zinc-600 shrink-0" />
            </button>
          ))}
        </nav>

        <div className="mt-auto pt-8 flex items-center justify-between text-[12px] text-zinc-600">
          <span>shin-karate.kyiv.ua</span>
          <a href="/account/delete" className="underline underline-offset-4">Видалити акаунт</a>
        </div>
      </main>
    </div>
  );
};

export default AppHome;
