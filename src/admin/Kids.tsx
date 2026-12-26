import { useEffect, useMemo, useState } from 'react';
import { Check, MessageSquare, Phone, Search, X } from 'lucide-react';
import { plural } from './RatingScreen';
import { KidActions } from './KidActions';
import { Empty, Loading, Sheet, Title, box, chip, dayText, field, label, useAdmin } from './ui';

const tel = (v: any) => String(v || '').replace(/[^\d+]/g, '');
const FILTERS: Array<[string, string, (k: any) => boolean]> = [
  ['all', 'Усі', () => true], ['away', 'Не ходять', (k) => k.away && !k.frozen], ['missed', 'Пропускають', (k) => k.missed >= 2 && !k.frozen], ['unpaid', 'Не оплатили', (k) => !k.paid && !k.frozen],
  ['frozen', 'Заморожені', (k) => k.frozen], ['nophoto', 'Без згоди на фото', (k) => !k.photo], ['nomedical', 'Без довідки', (k) => !k.medical], ['nogroup', 'Без групи', (k) => !k.group_id],
];
/** Діти клубу для менеджера: контакти, відвідування, згода на фото й довідка. Без паролів і даних про здоровʼя. */
export const Kids = ({ onOpen, initialAction, onActionComplete }: { onOpen: (tab: string, action?: string) => void; initialAction?: string | null; onActionComplete?: () => void }) => {
  const { data, failed, load } = useAdmin('/api/admin/manager/kids');
  const [filter, setFilter] = useState('all');
  const [group, setGroup] = useState('');
  const [text, setText] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    if (!initialAction) return;
    const id = /^(?:open|edit):(\d+)/.exec(initialAction)?.[1];
    if (id) setOpen(Number(id)); else if (FILTERS.some(([k]) => k === initialAction)) setFilter(initialAction);
    onActionComplete?.();
  }, [initialAction]); // eslint-disable-line react-hooks/exhaustive-deps
  const kids: any[] = useMemo(() => data?.kids || [], [data]);
  const groups = useMemo(() => [...new Map(kids.filter((k) => k.group_id).map((k) => [k.group_id, k.group_name])).entries()], [kids]);
  if (!data) return <div className="space-y-5"><Title>Діти</Title><Loading failed={failed} load={load} /></div>;
  const q = text.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  const base = kids.filter((k) => (!group || String(k.group_id) === group) && (!q || [k.name, k.parent_name].some((v) => String(v || '').toLowerCase().includes(q)) || (digits.length > 3 && tel(k.phone).includes(digits))));
  const shown = base.filter(FILTERS.find(([k]) => k === filter)![2]);
  const kid = kids.find((k) => k.id === open);
  const fact = (ok: boolean, yes: string, no: string) => <li className="flex items-center gap-3"><span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${ok ? 'bg-emerald-600' : 'bg-white/10 text-amber-300'}`}>{ok ? <Check size={17} /> : <X size={17} />}</span><span className={ok ? '' : 'font-semibold text-amber-200'}>{ok ? yes : no}</span></li>;
  return (
    <div className="max-w-4xl space-y-5 pb-10">
      <Title text="Контакти батьків, відвідування, оплата, згода на фото й довідка.">Діти</Title>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_240px]">
        <label className="relative block"><span className="sr-only">Пошук</span><Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" /><input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ім'я або телефон" className={`${field} !mt-0 pl-11`} /></label>
        <label><span className="sr-only">Група</span><select value={group} onChange={(e) => setGroup(e.target.value)} className={`${field} !mt-0`}><option value="">Усі групи</option>{groups.map(([id, name]) => <option key={id} value={String(id)}>{name}</option>)}</select></label>
      </div>
      <div className="flex gap-2 overflow-x-auto scrollbar-hide">{FILTERS.map(([k, name, test]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={chip(filter === k)}>{name} <span className="opacity-70">{base.filter(test).length}</span></button>)}</div>
      {shown.length === 0 ? <Empty>Нікого не знайдено.</Empty> : <ul className={`${box} divide-y divide-white/10`}>{shown.map((k) => <li key={k.id} className="flex items-center gap-3 px-5 py-2.5"><button type="button" onClick={() => setOpen(k.id)} className="min-h-12 min-w-0 flex-1 text-left"><span className="block truncate font-bold">{k.name}</span><span className="block truncate text-sm text-zinc-400">{[k.age ? plural(Number(k.age), 'рік', 'роки', 'років') : '', k.group_name || 'без групи', k.frozen ? `заморожено${k.frozen_until ? ` до ${dayText(k.frozen_until)}` : ''}` : k.away ? (k.last_present ? `не був з ${dayText(k.last_present)}` : 'ще не приходив') : k.missed >= 2 ? `${plural(k.missed, 'пропуск', 'пропуски', 'пропусків')} поспіль` : ''].filter(Boolean).join(', ')}</span></button>{k.phone && <a href={`tel:${tel(k.phone)}`} aria-label={`Подзвонити батькам: ${k.name}`} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/15"><Phone size={18} /></a>}</li>)}</ul>}
      {kid && (
        <Sheet title={kid.name} text={[kid.age ? plural(Number(kid.age), 'рік', 'роки', 'років') : '', kid.group_name || 'без групи', kid.coach].filter(Boolean).join(', ')} onClose={() => setOpen(null)}>
          <div className={`${box} p-5`}><p className={label}>Батьки</p><p className="mt-1 text-lg font-bold">{kid.parent_name || "Ім'я не вказано"}</p><p className="text-zinc-300">{kid.phone || 'Телефону немає'}</p></div>
          <div className="mt-3 grid grid-cols-2 gap-2">{kid.phone ? <a href={`tel:${tel(kid.phone)}`} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white font-bold text-black"><Phone size={18} />Подзвонити</a> : <span />}<button type="button" onClick={() => { setOpen(null); onOpen('parent_messages', `chat:${kid.id}`); }} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-white/15 font-semibold"><MessageSquare size={18} />Написати</button></div>
          <ul className="mt-6 space-y-3">
            {fact(kid.photo, 'Згода на фото й відео є', 'Згоди на фото немає: у соцмережі не ставимо')}
            {fact(kid.medical, `Довідка до ${kid.medical_until ? dayText(kid.medical_until) : ''}`, kid.medical_until ? `Довідка закінчилась ${dayText(kid.medical_until)}` : 'Медичної довідки немає')}
            {fact(kid.paid || kid.frozen, kid.frozen ? `Заморожено${kid.frozen_until ? ` до ${dayText(kid.frozen_until)}` : ''}${kid.freeze_note ? `: ${kid.freeze_note}` : ''}` : 'Місяць оплачено', 'Місяць не оплачено')}
            {fact(kid.missed < 2, kid.last_present ? `Останнє тренування ${dayText(kid.last_present)}` : 'Відміток ще немає', `${plural(kid.missed, 'пропуск', 'пропуски', 'пропусків')} поспіль${kid.last_present ? `, був ${dayText(kid.last_present)}` : ''}`)}
          </ul>
          <KidActions key={kid.id} kid={kid} reload={load} />
          <p className="mt-5 text-zinc-300">{[`${kid.belt || 'Білий'} пояс`, kid.birthday && `день народження ${dayText(kid.birthday)}`].filter(Boolean).join(', ')}</p>
        </Sheet>
      )}
    </div>
  );
};
