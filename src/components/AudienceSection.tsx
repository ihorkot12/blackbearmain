import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, UserPlus, Users } from 'lucide-react';

/**
 * Кабінети клубу за аудиторіями: батьки, тренери, учні.
 * SHIN GI тут немає навмисно: у нього свій лендинг, вхід до нього з меню.
 */
const CLUB_SECTIONS = [
  { title: 'Батькам', text: 'Кабінет: розклад, оплати, домашні завдання дитини', to: '/auth?role=parent', action: 'Увійти', icon: Users },
  { title: 'Тренерам клубу', text: 'Журнал, відвідуваність, CRM та аналітика', to: '/auth?role=admin', action: 'Управління', icon: ShieldCheck },
  { title: 'Спортсменам клубу', text: 'Анкета нового учасника клубу Black Bear', to: '/register-member', action: 'Записатись', icon: UserPlus },
];

export const AudienceSection = () => {
  return (
    <section id="sections" className="relative bg-black py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-6">
        <p className="mb-3 text-[11px] font-black uppercase tracking-[0.3em] text-red-500">Оберіть свій розділ</p>
        <h2 className="mb-10 text-3xl font-black uppercase tracking-tighter text-white md:text-5xl">Кожному — своє</h2>

        <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.25em] text-zinc-500">Клуб Black Bear Dojo</p>
        <div className="grid gap-4 md:grid-cols-3">
          {CLUB_SECTIONS.map((s) => (
            <Link
              key={s.title}
              to={s.to}
              className="group flex flex-col rounded-3xl border border-white/10 bg-zinc-950 p-6 transition-colors hover:border-red-600/60"
            >
              <s.icon size={26} className="mb-5 text-red-500" />
              <h3 className="text-xl font-black uppercase tracking-tight text-white">{s.title}</h3>
              <p className="mt-2 flex-1 text-sm text-zinc-400">{s.text}</p>
              <span className="mt-5 inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.18em] text-zinc-300 group-hover:text-red-400">
                {s.action} <ArrowRight size={14} />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};
