import { useState } from 'react';
import { Check, Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { plural } from './RatingScreen';
import { Empty, Loading, Sheet, Title, box, chip, dayText, field, label, red, sendAdmin, useAdmin } from './ui';

const BANDS: Array<[string, string]> = [['4-7', '4–7'], ['7-12', '7–12'], ['12+', '12+']];
/** Шлях учня: від першого заняття до кімоно, «лапи», захисту, старту і 10 кю, зі строками. */
export const Journey = () => {
  const { data, failed, load } = useAdmin('/api/admin/journey');
  const [filter, setFilter] = useState('late');
  const [open, setOpen] = useState<number | null>(null);
  const [terms, setTerms] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  if (!data) return <div className="space-y-5"><Title>Шлях учня</Title><Loading failed={failed} load={load} /></div>;
  const steps: any[] = data.steps;
  const title = (id: string) => steps.find((s) => s.id === id)?.title || '';
  const late = data.students.filter((s: any) => s.late);
  const tabs: Array<[string, string, any[]]> = [['late', 'Застрягли', late], ...steps.map((s) => [s.id, s.title, data.students.filter((x: any) => x.next === s.id)] as [string, string, any[]]), ['done', 'Пройшли все', data.students.filter((x: any) => !x.next)]];
  const shown = tabs.find(([k]) => k === filter)?.[2] || [];
  const person = data.students.find((s: any) => s.id === open);
  const mark = async (body: any) => { setBusy(true); const ok = await sendAdmin('PUT', `/api/admin/journey/${open}`, body); setBusy(false); if (ok) load(); };
  const manual = steps.find((s) => s.id === filter && !s.auto);
  const markAll = async () => {
    if (!window.confirm(`Відмітити «${manual.title}» усім у цьому списку: ${shown.length}?`)) return;
    setBusy(true); const out = await sendAdmin('POST', '/api/admin/journey/bulk', { step: filter, ids: shown.map((s: any) => s.id) }); setBusy(false);
    if (out) { toast.success(`Відмічено: ${out.count}`); load(); }
  };
  const saveTerms = async () => { setBusy(true); const ok = await sendAdmin('PUT', '/api/admin/journey/steps', terms); setBusy(false); if (ok) { toast.success('Строки збережено'); setTerms(null); load(); } };
  return (
    <div className="max-w-4xl space-y-5 pb-10">
      <div className="flex items-start justify-between gap-3"><Title text="На якому етапі кожен учень і хто затримався довше строку.">Шлях учня</Title>{data.owner && <button type="button" onClick={() => setTerms(Object.fromEntries(steps.map((s) => [s.id, { ...s.weeks }])))} aria-label="Строки етапів" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15"><Settings2 size={19} /></button>}</div>
      <div className="flex gap-2 overflow-x-auto scrollbar-hide">{tabs.map(([k, name, list]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={chip(filter === k)}>{name} {list.length > 0 && <span className="opacity-70">{list.length}</span>}</button>)}</div>
      {manual && shown.length > 1 && <button type="button" disabled={busy} onClick={markAll} className="min-h-12 w-full rounded-2xl border border-white/15 px-5 font-semibold sm:w-auto">Уже є в усіх зі списку: {shown.length}</button>}
      {shown.length === 0 ? <Empty>{filter === 'late' ? 'Усі йдуть за строками.' : 'На цьому етапі нікого немає.'}</Empty> : (
        <ul className={`${box} divide-y divide-white/10`}>{shown.map((s: any) => <li key={s.id}><button type="button" onClick={() => setOpen(s.id)} className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left"><span className="min-w-0"><span className="block truncate font-bold">{s.name}</span><span className="block text-sm text-zinc-400">{[s.group_name || 'без групи', s.coach].filter(Boolean).join(', ')}</span></span>{s.next && <span className="shrink-0 text-right"><span className="block text-sm font-semibold">{title(s.next)}</span>{s.due && <span className={`block text-sm ${s.late ? 'text-amber-300' : 'text-zinc-400'}`}>{s.late ? 'строк був' : 'до'} {dayText(s.due)}</span>}</span>}</button></li>)}</ul>
      )}
      {person && (
        <Sheet title={person.name} text={[person.age ? plural(Number(person.age), 'рік', 'роки', 'років') : '', person.group_name].filter(Boolean).join(', ')} onClose={() => setOpen(null)}>
          <label className={label}>Займається з<input type="date" max={data.today} className={field} value={person.started || ''} onChange={(e) => { if (e.target.value) mark({ started: e.target.value }); }} /></label>
          {!person.exact && <p className="mt-1.5 text-sm text-zinc-400">Дата взята з системи. Якщо учень прийшов раніше, поставте справжню: від неї рахуються строки.</p>}
          <ol className="mt-5 space-y-2">{person.steps.map((x: any) => { const s = steps.find((q) => q.id === x.id); return (
            <li key={x.id} className={`${box} flex items-center gap-4 p-4`}>
              {s.auto ? <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 ${x.done ? 'border-emerald-500 bg-emerald-600' : 'border-white/15'}`}>{x.done && <Check size={20} />}</span>
                : <button type="button" disabled={busy} aria-pressed={x.done} aria-label={`${s.title}: ${x.done ? 'прибрати' : 'є'}`} onClick={() => mark({ step: x.id, done: !x.done })} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 ${x.done ? 'border-emerald-500 bg-emerald-600' : 'border-white/40'}`}>{x.done && <Check size={20} />}</button>}
              <div className="min-w-0"><p className="font-bold">{s.title}</p><p className={`text-sm ${x.late ? 'text-amber-300' : 'text-zinc-400'}`}>{x.done ? (x.date ? dayText(x.date) : 'є') : x.due ? `${x.late ? 'строк був' : 'очікуємо до'} ${dayText(x.due)}` : 'без строку'}{s.auto && !x.done ? (x.id === 'belt' ? '. Зʼявиться, коли зміниться пояс' : '. Зʼявиться з результатом змагань') : ''}</p></div>
            </li>); })}</ol>
        </Sheet>
      )}
      {terms && (
        <Sheet title="Строки етапів" text="Через скільки тижнів від першого заняття. Стоять строки з «Системи клубу», за потреби змініть." onClose={() => setTerms(null)}>
          <div className="space-y-4">{steps.map((s) => <fieldset key={s.id}><legend className="font-bold">{s.title}{s.from ? `, з ${s.from} років` : s.to ? `, до ${s.to} років` : ''}</legend><div className="mt-1 grid grid-cols-3 gap-2">{BANDS.filter(([k]) => !(s.from >= 7 && k === '4-7') && !(s.to <= 12 && k === '12+')).map(([k, name]) => <label key={k} className={label}>{name}<input inputMode="numeric" className={field} value={terms[s.id][k]} onChange={(e) => setTerms({ ...terms, [s.id]: { ...terms[s.id], [k]: e.target.value.replace(/\D/g, '') } })} /></label>)}</div></fieldset>)}</div>
          <button type="button" disabled={busy} onClick={saveTerms} className={`${red} mt-6 w-full`}>Зберегти</button>
        </Sheet>
      )}
    </div>
  );
};
