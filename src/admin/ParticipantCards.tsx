import { Bell, Phone } from 'lucide-react';

/** Список учнів для телефона: дотик по учню відкриває картку, дзвінок і повідомлення батькам — поруч. */
export const ParticipantCards = ({ items, isFrozen, onEdit, onNotify }: {
  items: any[];
  isFrozen: (p: any) => boolean;
  onEdit: (p: any) => void;
  onNotify: (p: any) => void;
}) => (
  <ul className="divide-y divide-white/10 overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/40 lg:hidden">
    {items.length === 0 && <li className="px-5 py-10 text-center text-sm text-zinc-500">Нікого не знайдено. Змініть пошук або фільтр.</li>}
    {items.map((p) => {
      const phone = p.parent_phone || p.phone;
      const archived = Boolean(p.status) && p.status !== 'active' && p.status !== 'new';
      const [label, tone] = archived ? ['Архів', 'text-zinc-500']
        : isFrozen(p) ? ['Канікули', 'text-amber-300']
        : p.payment_status === 'paid' ? ['Оплачено', 'text-emerald-400'] : ['Борг', 'text-[#ff4d63]'];
      return (
        <li key={p.id} className="flex items-center gap-1 py-2 pl-4 pr-2">
          <button type="button" onClick={() => onEdit(p)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 text-left">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 font-bold">{p.name?.[0] || '?'}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{p.name}</span>
              <span className="block truncate text-sm text-zinc-400">
                <span className={`font-semibold ${tone}`}>{label}</span>
                {[p.group_name || 'без групи', p.belt && `${String(p.belt).toLowerCase()} пояс`].filter(Boolean).map((text) => `, ${text}`).join('')}
              </span>
            </span>
          </button>
          {phone && (
            <a href={`tel:${phone}`} aria-label={`Подзвонити: ${p.name}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-400 active:bg-white/10"><Phone size={18} /></a>
          )}
          <button type="button" onClick={() => onNotify(p)} aria-label={`Написати батькам: ${p.name}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-400 active:bg-white/10"><Bell size={18} /></button>
        </li>
      );
    })}
  </ul>
);
