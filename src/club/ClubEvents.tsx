import { useEffect, useState } from 'react';
import { ChevronRight, MapPin } from 'lucide-react';
import { EventAnswer, type EventAnswers } from './ParentExtras';
import { eventMonth, eventWeekday, eventWhen } from '../../api/_shared/club-events';

export type ClubEvent = { id: number | string; kind: string; label: string; title: string; date: string; end_date: string | null; time: string | null; place: string | null; description: string | null; price_uah: number | null; deadline: string | null; children?: string[]; url?: string; open?: boolean; group_ids?: number[]; notified?: boolean; editable?: boolean };

export const useClubEvents = (childId?: number) => {
  const [data, setData] = useState<{ today: string; events: ClubEvent[] }>({ today: '', events: [] });
  useEffect(() => {
    if (!childId) return;
    let live = true;
    fetch('/api/parent/club-events', { headers: { Authorization: `Bearer ${localStorage.getItem('parent_token') || ''}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && Array.isArray(d?.events)) setData(d); })
      .catch(() => {});
    return () => { live = false; };
  }, [childId]);
  return data;
};

export const EventDate = ({ event }: { event: ClubEvent }) => (
  <div className="w-14 shrink-0 rounded-2xl bg-white py-2 text-center text-black">
    <div className="text-2xl font-black leading-none tabular-nums">{Number(event.date.slice(8))}</div>
    <div className="mt-0.5 text-xs font-semibold text-zinc-600">{eventMonth(event.date).slice(0, 3)}</div>
  </div>
);

const daysTo = (today: string, date: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
const until = (today: string, e: ClubEvent) => {
  const n = daysTo(today, e.date);
  return n < 0 ? 'Триває' : n === 0 ? 'Сьогодні' : n === 1 ? 'Завтра' : '';
};

/** Найближча подія на головній: лише та, до якої лишилося не більше шести тижнів. */
export const NextEvent = ({ events: { today, events }, onOpen }: { events: { today: string; events: ClubEvent[] }; onOpen: () => void }) => {
  const e = events[0];
  if (!e || daysTo(today, e.date) > 42) return null;
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-4 rounded-3xl border border-white/10 bg-zinc-900/50 px-5 py-4 text-left">
      <EventDate event={e} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block font-bold">{e.title}</span>
        <span className="block text-sm text-zinc-400">{[until(today, e) || e.label, e.time, e.children?.join(', ')].filter(Boolean).join(', ')}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-zinc-500" />
    </button>
  );
};

export const EventList = ({ events: { today, events }, answers }: { events: { today: string; events: ClubEvent[] }; answers: EventAnswers }) => {
  if (!events.length) return null;
  return (
    <section>
      <h3 className="text-xl font-bold">Події клубу</h3>
      <ul className="mt-3 divide-y divide-white/10 overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50">
        {events.map((e) => (
          <li key={e.id} className="flex items-start gap-4 px-5 py-4">
            <EventDate event={e} />
            <div className="min-w-0 flex-1">
              <div className="text-lg font-bold leading-snug">{e.title}</div>
              <div className="text-sm text-zinc-300">{e.label}, {e.end_date ? eventWhen(e) : [until(today, e).toLowerCase() || eventWeekday(e.date), e.time].filter(Boolean).join(', ')}</div>
              {e.children && e.children.length > 0 && <div className="text-sm text-zinc-400">Для: {e.children.join(', ')}</div>}
              {e.place && <div className="mt-1 flex items-start gap-1.5 text-sm text-zinc-400"><MapPin size={15} className="mt-0.5 shrink-0" />{e.place}</div>}
              {e.description && <p className="mt-2 whitespace-pre-line break-words text-[15px] leading-relaxed text-zinc-300">{e.description}</p>}
              {(e.price_uah !== null || e.deadline) && (
                <div className="mt-2 text-sm font-semibold">
                  {e.price_uah !== null && <span>{e.price_uah > 0 ? `Внесок ${e.price_uah.toLocaleString('uk-UA')} грн. ` : 'Безкоштовно. '}</span>}
                  {e.deadline && <span className={e.deadline < today ? 'text-zinc-500' : 'text-amber-300'}>{e.deadline < today ? 'Запис закрито' : `Записатися до ${eventWhen({ date: e.deadline })}`}</span>}
                </div>
              )}
              {!e.url && <EventAnswer id={e.id} answers={answers} price={e.price_uah} />}
              {e.url && <a href={e.url} className="mt-3 inline-flex min-h-11 items-center rounded-full border border-white/20 px-5 text-sm font-semibold">{e.open ? 'Записатися' : 'Докладніше'}</a>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
