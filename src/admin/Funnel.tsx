import { useState } from 'react';
import { plural } from './RatingScreen';
import { Empty, Loading, box, chip, useAdmin } from './ui';

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
/** Воронка: скільки людей доходить від заявки до учня, звідки вони і чому відмовляються. */
export const Funnel = () => {
  const [days, setDays] = useState(30);
  const { data, failed, load } = useAdmin(`/api/admin/crm?days=${days}`);
  const periods = <div className="flex gap-2">{([[30, 'Місяць'], [90, '3 місяці'], [365, 'Рік']] as const).map(([d, name]) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={chip(days === d)}>{name}</button>)}</div>;
  if (!data) return <div className="space-y-5">{periods}<Loading failed={failed} load={load} /></div>;
  const total = data.funnel[0].n;
  // Найбільша втрата між сусідніми кроками: з неї і починати.
  const steps = data.funnel.slice(1).map((s: any, i: number) => ({ from: data.funnel[i].name, to: s.name, lost: data.funnel[i].n - s.n, share: pct(s.n, data.funnel[i].n) }));
  const worst = steps.filter((s: any) => s.lost > 0).sort((a: any, b: any) => b.lost - a.lost)[0];
  if (!total) return <div className="space-y-5">{periods}<Empty>За цей час заявок не було.</Empty></div>;
  return (
    <div className="space-y-6">
      {periods}
      <section className={`${box} p-5 sm:p-6`}>
        <ol className="space-y-4">{data.funnel.map((s: any, i: number) => <li key={s.name}><div className="flex items-baseline justify-between gap-3"><span className="font-semibold">{s.name}</span><span><span className="text-xl font-black tabular-nums">{s.n}</span>{i > 0 && <span className="ml-2 text-sm text-zinc-400">{pct(s.n, data.funnel[i - 1].n)}%</span>}</span></div><div className="mt-1.5 h-3 rounded-full bg-white/10"><div className="h-full rounded-full bg-[#C8102E]" style={{ width: `${s.n ? Math.max(2, pct(s.n, total)) : 0}%` }} /></div></li>)}</ol>
        <p className="mt-4 text-sm text-zinc-400">Відсоток показує, скільки людей дійшло з попереднього кроку.</p>
        {worst && <p className="mt-6 border-l-2 border-amber-400 pl-4 text-zinc-100">Найбільше губимо між «{worst.from}» і «{worst.to}»: {plural(worst.lost, 'людина', 'людини', 'людей')}.</p>}
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <section><h3 className="mb-2 px-1 text-lg font-bold">Звідки приходять</h3><ul className={`${box} divide-y divide-white/10`}>{data.sources.map((s: any) => <li key={s.name} className="flex min-h-14 items-center justify-between gap-4 px-5 py-2"><span className="font-semibold">{s.name}</span><span className="text-right"><span className="block font-bold tabular-nums">{plural(s.leads, 'заявка', 'заявки', 'заявок')}</span><span className="block text-sm text-zinc-400">стали учнями {s.students}</span></span></li>)}</ul></section>
        <section><h3 className="mb-2 px-1 text-lg font-bold">Чому відмовляються</h3>{data.refusals.length ? <ul className={`${box} divide-y divide-white/10`}>{data.refusals.map((r: any) => <li key={r.name} className="flex min-h-14 items-center justify-between gap-4 px-5 py-2"><span className="font-semibold">{r.name}</span><span className="font-bold tabular-nums">{r.n}</span></li>)}</ul> : <Empty>Відмов за цей час немає.</Empty>}</section>
      </div>
      {data.answered > 0 && <p className="px-1 text-zinc-300">У день заявки звʼязалися: {data.same_day} з {data.answered}.</p>}
    </div>
  );
};
