import React from 'react';
import { motion } from 'motion/react';
import { tap } from '../native/bridge';
import { Camera, UserPlus, Zap, MessageSquare, Users, LayoutDashboard, Menu } from 'lucide-react';

// Нижня панель адмінки на телефоні: тренер у залі робить головне одним дотиком,
// а рідкісні розділи лишаються в меню «Ще».
export const AdminTabBar = ({
  active,
  waiting = 0,
  onSelect,
  onMenu,
  manager = false,
}: {
  active: string;
  waiting?: number;
  onSelect: (tab: string) => void;
  onMenu: () => void;
  manager?: boolean;
}) => {
  const items = manager ? [
    { id: 'dashboard', label: 'Головна', icon: LayoutDashboard },
    { id: 'leads', label: 'Заявки', icon: UserPlus },
    { id: 'smm', label: 'Instagram', icon: Camera },
    { id: 'kids', label: 'Діти', icon: Users },
  ] : [
    { id: 'dashboard', label: 'Головна', icon: LayoutDashboard },
    { id: 'today', label: 'Сьогодні', icon: Zap },
    { id: 'parent_messages', label: 'Чати', icon: MessageSquare },
    { id: 'participants', label: 'Учні', icon: Users },
  ];
  return (
    <nav
      aria-label="Головні розділи"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-black/95 backdrop-blur-md border-t border-white/10"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="grid grid-cols-5 h-16">
        {items.map((item) => {
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              id={`admin-tab-${item.id}`}
              onClick={() => { tap(); onSelect(item.id); }}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors duration-150 ${isActive ? 'text-white' : 'text-zinc-500'}`}
            >
              {isActive && (
                <motion.span
                  layoutId="admin-tab-line"
                  className="absolute top-0 inset-x-0 mx-auto w-8 h-[2px] rounded-full bg-[#C8102E]"
                  transition={{ type: 'spring', stiffness: 520, damping: 42 }}
                />
              )}
              <span className="relative">
                <item.icon size={21} strokeWidth={isActive ? 2.4 : 1.8} />
                {item.id === 'parent_messages' && waiting > 0 && <span aria-label={`Чекають відповіді: ${waiting}`} className="absolute -right-3 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#C8102E] px-1 text-[11px] font-bold leading-none text-white">{waiting}</span>}
              </span>
              {item.label}
            </button>
          );
        })}
        <button onClick={onMenu} className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-zinc-500">
          <Menu size={21} strokeWidth={1.8} />
          Ще
        </button>
      </div>
    </nav>
  );
};

export default AdminTabBar;
