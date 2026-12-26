import { useState } from 'react';
import { Check, ChevronLeft, Phone, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { plural } from './RatingScreen';
import { Empty, Loading, box, dayText, field, ghost, label, red, sendAdmin, useAdmin } from './ui';

const uah = (v: any) => `${Math.round(Number(v) || 0).toLocaleString('uk-UA')} грн`;
/** Підготовка події чи табору: кроки зі строками, витрати на дитину, документи учасників, програма днів. */
export const EventPlan = ({ id, onBack, onPeople }: { id: number; onBack: () => void; onPeople: () => void }) => {
  const url = `/api/admin/manager/events/${id}`;
  const { data, failed, load } = useAdmin(`${url}/plan`);
  const [step, setStep] = useState<any>(null);
  const [cost, setCost] = useState<any>(null);
  const [seats, setSeats] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const back = <button type="button" onClick={onBack} className="flex min-h-11 items-center gap-1 font-semibold text-zinc-300"><ChevronLeft size={18} />Усі події</button>;
  if (!data) return <div className="space-y-5">{back}<Loading failed={failed} load={load} /></div>;
  const e = data.event;
  const act = async (method: string, path: string, body?: any) => { setBusy(true); const out = await sendAdmin(method, path, body); setBusy(false); if (out) await load(); return out; };
  const going = data.people.length;
  const done = data.steps.filter((s: any) => s.done).length;
  const fixed = data.costs.filter((c: any) => !c.per_child).reduce((t: number, c: any) => t + c.amount, 0);
  const each = data.costs.filter((c: any) => c.per_child).reduce((t: number, c: any) => t + c.amount, 0);
  const heads = Number(e.seats) || going;
  const perChild = heads ? Math.ceil(fixed / heads) + each : 0;
  const price = Number(e.price_uah) || 0;
  const cover = price > each ? Math.max(1, Math.ceil(fixed / (price - each))) : 0;
  const papers = Object.entries(data.papers as Record<string, string>);
  const trip = papers.length > 0;
  const ready = (p: any) => p.medical && (!price || p.paid) && papers.every(([k]) => p.papers?.[k]);
  return (
    <div className="max-w-4xl space-y-8 pb-10">
      <div>{back}<header className="mt-2 flex flex-wrap items-end justify-between gap-4"><div className="min-w-0"><h2 className="text-3xl font-black tracking-tight lg:text-4xl">{e.title}</h2><p className="mt-1 text-zinc-400">{[e.label, `${dayText(e.date)}${e.end_date ? ` – ${dayText(e.end_date)}` : ''}`, e.place].filter(Boolean).join(', ')}</p></div><button type="button" onClick={onPeople} className={`${ghost} w-full sm:w-auto`}>Записати учасників</button></header></div>

      <section>
        <div className="mb-2 flex min-h-11 items-center justify-between px-1"><h3 className="text-lg font-bold">Що зробити{data.steps.length > 0 && <span className="ml-2 font-semibold text-zinc-400">{done} з {data.steps.length}</span>}</h3>{!step && data.steps.length > 0 && <button type="button" onClick={() => setStep({ title: '', due_date: '' })} className="flex min-h-11 items-center gap-1.5 font-semibold"><Plus size={18} />Крок</button>}</div>
        {data.steps.length === 0 && !step && <div className={`${box} p-5`}><p className="text-zinc-300">Візьміть готовий список: строки рахуються від дати події, далі правте під себе.</p><div className="mt-4 grid gap-2 sm:flex"><button type="button" disabled={busy} onClick={() => act('POST', `${url}/plan/start`)} className={red}>Скласти список</button><button type="button" onClick={() => setStep({ title: '', due_date: '' })} className={ghost}>Почати з порожнього</button></div></div>}
        {data.steps.length > 0 && <ul className={`${box} divide-y divide-white/10`}>{data.steps.map((s: any) => { const late = !s.done && s.due_date && s.due_date < data.today; return (
          <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5"><button type="button" disabled={busy} aria-pressed={s.done} aria-label={`${s.title}: ${s.done ? 'повернути в роботу' : 'зроблено'}`} onClick={() => act('PUT', `/api/admin/manager/steps/${s.id}`, { done: !s.done })} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 ${s.done ? 'border-emerald-500 bg-emerald-600' : 'border-white/40'}`}>{s.done && <Check size={20} />}</button><button type="button" onClick={() => setStep({ id: s.id, title: s.title, due_date: s.due_date || '' })} className="min-h-12 min-w-0 flex-1 text-left"><span className={`block font-semibold ${s.done ? 'text-zinc-400 line-through' : ''}`}>{s.title}</span><span className={`block text-sm ${late ? 'font-semibold text-amber-300' : 'text-zinc-400'}`}>{s.done ? s.done_by || 'зроблено' : s.due_date ? `${late ? 'строк був' : 'до'} ${dayText(s.due_date)}` : 'без строку'}</span></button></li>); })}</ul>}
        {step && <form onSubmit={async (x) => { x.preventDefault(); if (await (step.id ? act('PUT', `/api/admin/manager/steps/${step.id}`, { title: step.title, due_date: step.due_date || null }) : act('POST', `${url}/steps`, step))) setStep(null); }} className={`${box} mt-3 space-y-4 p-5`}><label className={label}>Що зробити<input required autoFocus maxLength={200} className={field} value={step.title} onChange={(x) => setStep({ ...step, title: x.target.value })} /></label><label className={label}>До якого дня<input type="date" className={field} value={step.due_date} onChange={(x) => setStep({ ...step, due_date: x.target.value })} /></label><div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setStep(null)} className={ghost}>Скасувати</button><button disabled={busy} className={red}>Зберегти</button></div>{step.id && <button type="button" onClick={async () => { if (await act('DELETE', `/api/admin/manager/steps/${step.id}`)) setStep(null); }} className="min-h-11 w-full font-semibold text-zinc-400">Видалити крок</button>}</form>}
      </section>

      <section>
        <div className="mb-2 flex min-h-11 items-center justify-between px-1"><h3 className="text-lg font-bold">Гроші й місця</h3>{!cost && <button type="button" onClick={() => setCost({ title: '', amount: '', per_child: trip })} className="flex min-h-11 items-center gap-1.5 font-semibold"><Plus size={18} />Витрата</button>}</div>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 lg:grid-cols-4">
          <div className="bg-zinc-950 px-5 py-4"><p className="text-sm text-zinc-400">Записано</p><p className="mt-0.5 text-2xl font-black">{going}{e.seats ? ` з ${e.seats}` : ''}</p><button type="button" onClick={() => setSeats(String(e.seats || ''))} className="min-h-11 text-sm font-semibold text-zinc-300 underline underline-offset-4">{e.seats ? 'змінити місця' : 'скільки місць?'}</button></div>
          <div className="bg-zinc-950 px-5 py-4"><p className="text-sm text-zinc-400">Внесок</p><p className="mt-0.5 text-2xl font-black">{price ? uah(price) : 'немає'}</p>{price > 0 && <p className="text-sm text-zinc-400">сплатили {data.people.filter((p: any) => p.paid).length} з {going}</p>}</div>
          <div className="bg-zinc-950 px-5 py-4"><p className="text-sm text-zinc-400">Витрати на дитину</p><p className={`mt-0.5 font-black ${data.costs.length && (heads || cover) ? 'text-2xl' : 'text-lg leading-tight'}`}>{data.costs.length && heads ? uah(perChild) : 'не пораховано'}</p>{data.costs.length > 0 && heads > 0 && <p className="text-sm text-zinc-400">якщо їде {heads}</p>}</div>
          <div className="bg-zinc-950 px-5 py-4"><p className="text-sm text-zinc-400">Витрати покриє</p><p className={`mt-0.5 font-black ${data.costs.length && (heads || cover) ? 'text-2xl' : 'text-lg leading-tight'}`}>{data.costs.length && cover ? plural(cover, 'дитина', 'дитини', 'дітей') : data.costs.length && price ? 'внеску замало' : 'не пораховано'}</p></div>
        </div>
        {seats !== null && <form onSubmit={async (x) => { x.preventDefault(); if (await act('PUT', `${url}/plan`, { seats })) setSeats(null); }} className={`${box} mt-3 flex items-end gap-3 p-5`}><label className={`${label} flex-1`}>Скільки місць усього<input autoFocus inputMode="numeric" className={field} value={seats} onChange={(x) => setSeats(x.target.value.replace(/\D/g, ''))} /></label><button disabled={busy} className={red}>Зберегти</button></form>}
        {cost && <form onSubmit={async (x) => { x.preventDefault(); if (await act('POST', `${url}/costs`, { ...cost, amount: Number(cost.amount) })) setCost(null); }} className={`${box} mt-3 space-y-4 p-5`}><label className={label}>За що<input required autoFocus maxLength={160} className={field} value={cost.title} onChange={(x) => setCost({ ...cost, title: x.target.value })} placeholder={trip ? 'Проживання й харчування' : 'Подарунки'} /></label><label className={label}>Сума, грн<input required inputMode="numeric" className={field} value={cost.amount} onChange={(x) => setCost({ ...cost, amount: x.target.value.replace(/\D/g, '') })} /></label><div className="grid grid-cols-2 gap-2">{[[true, 'За кожну дитину'], [false, 'За всю групу']].map(([v, name]) => <button key={String(name)} type="button" aria-pressed={cost.per_child === v} onClick={() => setCost({ ...cost, per_child: v })} className={`min-h-12 rounded-2xl text-sm font-semibold ${cost.per_child === v ? 'bg-white text-black' : 'border border-white/15'}`}>{name}</button>)}</div><div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setCost(null)} className={ghost}>Скасувати</button><button disabled={busy} className={red}>Додати</button></div></form>}
        {data.costs.length > 0 && <ul className={`${box} mt-3 divide-y divide-white/10`}>{data.costs.map((c: any) => <li key={c.id} className="flex min-h-14 items-center gap-3 py-1.5 pl-5 pr-3"><span className="min-w-0 flex-1 font-semibold">{c.title}</span><span className="shrink-0 text-right"><span className="block font-bold tabular-nums">{uah(c.amount)}</span><span className="block text-sm text-zinc-400">{c.per_child ? 'за дитину' : 'за групу'}</span></span><button type="button" aria-label={`Прибрати: ${c.title}`} onClick={() => act('DELETE', `/api/admin/manager/costs/${c.id}`)} className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400"><Trash2 size={17} /></button></li>)}</ul>}
      </section>

      <section>
        <h3 className="mb-2 px-1 text-lg font-bold">Учасники{going > 0 && trip && <span className="ml-2 font-semibold text-zinc-400">готові {data.people.filter(ready).length} з {going}</span>}</h3>
        {going === 0 ? <Empty>Ще ніхто не записався. Батьки натискають «Будемо» в кабінеті, або запишіть самі.</Empty> : <ul className={`${box} divide-y divide-white/10`}>{data.people.map((p: any) => (
          <li key={p.id} className="px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-3"><span className="min-w-0 flex-1"><span className="block font-bold">{p.name}</span><span className="block text-sm text-zinc-400">{p.group_name || 'без групи'}</span></span>{p.phone && <a href={`tel:${String(p.phone).replace(/[^\d+]/g, '')}`} aria-label={`Подзвонити батькам: ${p.name}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15"><Phone size={17} /></a>}</div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {price > 0 && <Mark ok={p.paid} yes="внесок є" no="внеску немає" />}
              {(trip || e.kind === 'exam') && <Mark ok={p.medical} yes="довідка є" no={p.medical_until ? `довідка лише до ${dayText(p.medical_until)}` : 'довідки немає'} />}
              {papers.map(([k, name]) => { const has = Boolean(p.papers?.[k]); return <button key={k} type="button" disabled={busy} aria-pressed={has} onClick={() => act('PUT', `${url}/papers/${p.id}`, { key: k, has: !has })} className={`flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ${has ? 'bg-emerald-600' : 'border border-dashed border-white/40'}`}>{has && <Check size={15} />}{name}</button>; })}
              {!p.photo && <Mark ok={false} yes="" no="без фото в соцмережах" />}
            </div>
          </li>))}</ul>}
      </section>

      {data.days.length > 1 && <section><h3 className="mb-2 px-1 text-lg font-bold">Програма днів</h3><ol className={`${box} divide-y divide-white/10`}>{data.days.map((d: string, i: number) => <li key={d} className="p-5"><label className={label}>День {i + 1}, {dayText(d, true)}<textarea rows={3} maxLength={1500} defaultValue={e.program?.[d] || ''} onBlur={async (x) => { const text = x.target.value; if (text.trim() !== String(e.program?.[d] || '') && await sendAdmin('PUT', `${url}/plan`, { day: d, text })) { e.program = { ...(e.program || {}), [d]: text.trim() }; toast.success(`День ${i + 1} збережено`); } }} placeholder="Підйом, ранкове тренування, похід, вечірка" className={`${field} h-auto py-3 leading-relaxed`} /></label></li>)}</ol></section>}
    </div>
  );
};
const Mark = ({ ok, yes, no }: { ok: boolean; yes: string; no: string }) => <span className={`flex min-h-9 items-center gap-1.5 self-center text-sm font-semibold ${ok ? 'text-emerald-400' : 'text-amber-200'}`}>{ok ? <Check size={15} /> : <X size={15} />}{ok ? yes : no}</span>;
