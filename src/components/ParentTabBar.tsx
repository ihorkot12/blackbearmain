import React from 'react';
import { motion } from 'motion/react';
import { tap } from '../native/bridge';
import { LayoutDashboard, Clock, CreditCard, ShoppingBag, Menu } from 'lucide-react';

// Нижня панель кабінету батьків на телефоні: головні розділи одним дотиком, як у звичайному додатку.
export const ParentTabBar = ({
  active,
  onSelect,
  onMenu,
}: {
  active: string;
  onSelect: (id: string) => void;
  onMenu: () => void;
}) => {
  const items = [
    { id: 'overview', label: 'Головна', icon: LayoutDashboard },
    { id: 'schedule', label: 'Розклад', icon: Clock },
    { id: 'payments', label: 'Оплата', icon: CreditCard },
    { id: 'shop', label: 'Магазин', icon: ShoppingBag },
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
              id={`parent-tab-${item.id}`}
              onClick={() => { tap(); return (item.id === 'shop' ? (window.location.href = '/shop') : onSelect(item.id)); }}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors duration-150 ${isActive ? 'text-white' : 'text-zinc-500'}`}
            >
              {isActive && (
                <motion.span
                  layoutId="parent-tab-line"
                  className="absolute top-0 inset-x-0 mx-auto w-8 h-[2px] rounded-full bg-[#C8102E]"
                  transition={{ type: 'spring', stiffness: 520, damping: 42 }}
                />
              )}
              <item.icon size={21} strokeWidth={isActive ? 2.4 : 1.8} />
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

export default ParentTabBar;
