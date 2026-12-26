import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { plural } from './RatingScreen';
import { toDateInputValue } from './scheduleMatch';

const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` });
const uah = (n: any) => `${Math.round(Number(n) || 0).toLocaleString('uk-UA')} грн`;
const title = (key: string) => { const [y, m] = key.split('-').map(Number); const t = new Date(y, m - 1, 15).toLocaleDateString('uk-UA', { month: 'long', year: 'numeric' }).replace(' р.', ''); return t.charAt(0).toUpperCase() + t.slice(1); };
const shift = (key: string, by: number) => { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + by, 15); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const box = 'rounded-3xl border border-white/10 bg-zinc-900/50';

/** Звіт клубу для власника: гроші, групи, тренери за місяць на одному екрані. */
export const ClubReport = ({ onOpen }: { onOpen: (tab: string, action?: string) => void }) => {
  const now = toDateInputValue().slice(0, 7);
  const [month, setMonth] = useState(now);
  const [data, setData] = useState<any>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    let live = true;
    setData(null);
    setFailed(false);
    fetch(`/api/admin/club-report?month=${month}`, { headers: headers() }).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { if (live) setData(d); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [month]);
  useEffect(load, [load]);

  const t = data?.totals;
  const groups: any[] = data?.groups || [];
  const coaches = [...groups.reduce((map, g) => {
    const key = g.coach || 'Без тренера';
    const c = map.get(key) || { name: key, groups: 0, students: 0, income: 0, paid: 0, debt: 0, unmarked: 0 };
    c.groups += 1; c.students += g.students; c.income += g.income; c.paid += g.paid; c.debt += g.debt; c.unmarked += g.unmarked;
    return map.set(key, c);
  }, new Map<string, any>()).values()] as any[];
  const change = t?.previous ? Math.round(((t.income - t.previous) / t.previous) * 100) : null;
  const warnings = t ? [
    { n: t.unpaid, text: `${plural(t.unpaid, 'учень не оплатив', 'учні не оплатили', 'учнів не оплатили')}${data.current && t.debt ? `, це ${uah(t.debt)}` : ''}`, open: () => onOpen('participants', 'filter:unpaid'), show: data.current },
    { n: t.leads_untouched, text: `${plural(t.leads_untouched, 'заявка', 'заявки', 'заявок')} без дзвінка`, open: () => onOpen('leads') },
    { n: t.unmarked, text: `${plural(t.unmarked, 'тренування не відмічене', 'тренування не відмічені', 'тренувань не відмічено')} за тиждень`, open: () => onOpen('today') },
    { n: t.without_group, text: `${plural(t.without_group, 'учень', 'учні', 'учнів')} без групи: їх не бачить жоден тренер`, open: () => onOpen('participants', 'group:none') },
    { n: groups.filter((g) => !g.coach).length, text: `${plural(groups.filter((g) => !g.coach).length, 'група', 'групи', 'груп')} без тренера`, open: () => onOpen('groups') },
  ].filter((w) => w.n > 0 && w.show !== false) : [];
  const cell = (label: string, value: any, note?: any) => <div className="bg-zinc-950 px-5 py-4"><p className="text-sm text-zinc-400">{label}</p><p className="mt-0.5 text-2xl font-black tabular-nums">{value}</p>{note && <p className="mt-0.5 text-sm text-zinc-400">{note}</p>}</div>;

  return (
    <div className="space-y-6 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-black tracking-tight lg:text-4xl">Звіт клубу</h2>
        <div className="flex items-center rounded-2xl border border-white/10 bg-zinc-900/50">
          <button type="button" aria-label="Попередній місяць" onClick={() => setMonth(shift(month, -1))} className="flex h-12 w-12 items-center justify-center"><ChevronLeft size={20} /></button>
          <span className="min-w-36 text-center font-semibold">{title(month)}</span>
          <button type="button" aria-label="Наступний місяць" disabled={month >= now} onClick={() => setMonth(shift(month, 1))} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><ChevronRight size={20} /></button>
        </div>
      </header>
      {failed && <div className={`${box} p-8 text-center`}><p className="font-semibold">Звіт не завантажився</p><button type="button" onClick={load} className="mt-4 h-12 rounded-2xl bg-white px-6 font-bold text-black">Спробувати ще раз</button></div>}
      {!data && !failed && <div className="flex h-72 items-center justify-center"><RefreshCw className="animate-spin text-red-600" size={36} /></div>}
      {data && (
        <>
          <section className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 lg:grid-cols-4">
            {cell('Оплачено', uah(t.income), change === null ? 'за минулий місяць оплат немає' : `${change > 0 ? '+' : ''}${change}% до минулого місяця`)}
            {data.current ? cell('Ще мають заплатити', uah(t.debt), plural(t.unpaid, 'учень', 'учні', 'учнів')) : cell('Не оплатили', t.unpaid, 'учнів за цей місяць')}
            {cell('Учнів', t.students, t.places ? `з ${t.places} місць` : null)}
            {cell('Нових учнів', t.new_students, t.leads ? `${plural(t.leads, 'заявка', 'заявки', 'заявок')}, стали учнями ${t.leads_students}` : 'заявок не було')}
          </section>
          <p className="px-1 text-sm text-zinc-400">Готівкою {uah(t.cash)}, карткою {uah(t.card)}.</p>

          {warnings.length > 0 && (
            <section>
              <h3 className="mb-2 px-1 text-lg font-bold">Вирішити</h3>
              <div className={`${box} divide-y divide-white/10 overflow-hidden`}>
                {warnings.map((w) => <button key={w.text} type="button" onClick={w.open} className="flex min-h-14 w-full items-center justify-between gap-3 px-5 py-3 text-left font-semibold active:bg-white/5"><span>{w.text}</span><ChevronRight size={18} className="shrink-0 text-zinc-500" /></button>)}
              </div>
            </section>
          )}

          <section>
            <h3 className="mb-2 px-1 text-lg font-bold">Групи</h3>
            <ul className="grid gap-3 lg:grid-cols-2">
              {groups.map((g) => {
                const must = g.paid + g.unpaid;
                const full = g.capacity ? Math.min(100, Math.round((g.students / g.capacity) * 100)) : 0;
                return (
                  <li key={g.id} className={`${box} p-5`}>
                    <div className="flex items-baseline justify-between gap-3"><h4 className="min-w-0 truncate text-lg font-bold">{g.name}</h4><span className="shrink-0 font-bold tabular-nums">{uah(g.income)}</span></div>
                    <p className="text-sm text-zinc-400">{[g.coach || 'без тренера', g.location].filter(Boolean).join(', ')}</p>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`Зайнято ${g.students} з ${g.capacity || '?'} місць`}><div className="h-full rounded-full bg-[#C8102E]" style={{ width: `${full}%` }} /></div>
                    <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
                      <div><dt className="text-zinc-400">Учнів</dt><dd className="font-bold">{g.students}{g.capacity ? ` з ${g.capacity}` : ''}</dd></div>
                      <div><dt className="text-zinc-400">Оплатили</dt><dd className={`font-bold ${must && g.paid === must ? 'text-emerald-400' : ''}`}>{must ? `${g.paid} з ${must}` : 'немає'}</dd></div>
                      <div><dt className="text-zinc-400">Ходять</dt><dd className={`font-bold ${g.visits !== null && g.visits < 60 ? 'text-amber-300' : ''}`}>{g.visits === null ? 'немає відміток' : `${g.visits}%`}</dd></div>
                    </dl>
                    {(g.debt > 0 || g.unmarked > 0) && <p className="mt-3 text-sm text-amber-200">{[g.debt > 0 && `Борг ${uah(g.debt)}`, g.unmarked > 0 && `не відмічено: ${g.unmarked}`].filter(Boolean).join(', ')}</p>}
                  </li>
                );
              })}
            </ul>
          </section>

          {coaches.length > 0 && (
            <section>
              <h3 className="mb-2 px-1 text-lg font-bold">Тренери</h3>
              <ul className={`${box} divide-y divide-white/10 overflow-hidden`}>
                {coaches.map((c) => (
                  <li key={c.name} className="flex items-center justify-between gap-4 px-5 py-4">
                    <div className="min-w-0"><p className="truncate font-bold">{c.name}</p><p className="text-sm text-zinc-400">{[plural(c.groups, 'група', 'групи', 'груп'), plural(c.students, 'учень', 'учні', 'учнів'), c.unmarked > 0 && `не відмічено: ${c.unmarked}`].filter(Boolean).join(', ')}</p></div>
                    <div className="shrink-0 text-right"><p className="font-bold tabular-nums">{uah(c.income)}</p>{c.debt > 0 && <p className="text-sm text-amber-200">борг {uah(c.debt)}</p>}</div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
};
