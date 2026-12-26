import { useMemo, useState } from 'react';
import { Check, ChevronLeft, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { plural } from './RatingScreen';
import { Empty, Loading, Sheet, box, chip, dayText, field, label, red, sendAdmin, useAdmin } from './ui';

const uah = (n: any) => `${Math.round(Number(n) || 0).toLocaleString('uk-UA')} грн`;
/** Учасники події: запис, внески, а для атестації ще допуск, оцінки і присвоєння поясів. */
export const EventEntries = ({ id, onBack }: { id: number; onBack: () => void }) => {
  const { data, failed, load } = useAdmin(`/api/admin/club-events/${id}/entries`);
  const [open, setOpen] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const people: any[] = useMemo(() => data?.people || [], [data]);
  const back = <button type="button" onClick={onBack} className="flex min-h-11 items-center gap-1 font-semibold text-zinc-300"><ChevronLeft size={18} />Усі події</button>;
  if (!data) return <div className="space-y-5">{back}<Loading failed={failed} load={load} /></div>;
  const e = data.event;
  const exam = e.kind === 'exam';
  const held = e.date <= data.today;
  const helper = data.viewer === 'manager';
  const going = people.filter((p) => p.status === 'going');
  const declined = people.filter((p) => p.status === 'declined');
  const silent = people.filter((p) => !p.status);
  const paid = going.filter((p) => p.paid);
  const toAward = going.filter((p) => p.result && p.result !== 'failed' && !p.awarded);
  const results: Array<[string, string]> = exam ? [['passed', 'Склав'], ['failed', 'Не склав']] : e.kind === 'tournament' ? [['1 місце', '1 місце'], ['2 місце', '2 місце'], ['3 місце', '3 місце'], ['участь', 'Участь']] : [['участь', 'Був']];
  const put = async (pid: number, body: any) => { setBusy(true); const ok = await sendAdmin('PUT', `/api/admin/club-events/${id}/entries/${pid}`, body); setBusy(false); if (ok) await load(); return Boolean(ok); };
  const award = async () => {
    if (!window.confirm(exam ? `Присвоїти нові пояси: ${toAward.map((p) => `${p.name}, ${(p.belt_to || p.next_belt).toLowerCase()}`).join('; ')}? Батькам піде повідомлення.` : `Зарахувати результати: ${toAward.length}? Учні отримають бали, батькам піде повідомлення.`)) return;
    setBusy(true); const out = await sendAdmin('POST', `/api/admin/club-events/${id}/award`, {}); setBusy(false);
    if (out) { toast.success(exam ? `Пояси присвоєно: ${out.count}` : `Зараховано: ${out.count}`); load(); }
  };
  const p = people.find((x) => x.id === open);
  const line = (x: any) => [x.group_name, exam && `${x.belt.toLowerCase()} пояс`, x.added_by === 'staff' && x.status === 'going' && 'записав тренер'].filter(Boolean).join(', ');
  const state = (x: any) => x.awarded ? ['зараховано', 'text-emerald-400'] : x.result ? [results.find(([k]) => k === x.result)?.[1] || x.result, x.result === 'failed' ? 'text-[#ff6b7d]' : 'text-white'] : exam ? (x.allowed === true ? ['допущено', 'text-emerald-400'] : x.allowed === false ? ['не допущено', 'text-[#ff6b7d]'] : ['без допуску', 'text-amber-300']) : ['', ''];
  return (
    <div className="max-w-4xl space-y-5 pb-10">
      {back}
      <header><h2 className="text-3xl font-black tracking-tight lg:text-4xl">{e.title}</h2><p className="mt-1 text-zinc-400">{[e.label, dayText(e.date, true), e.deadline && `запис до ${dayText(e.deadline)}`].filter(Boolean).join(', ')}</p></header>
      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 sm:grid-cols-4">
        {[['Будуть', going.length], ['Не будуть', declined.length], ['Ще не відповіли', silent.length], ['Внески', e.price_uah ? uah(paid.reduce((t, x) => t + x.paid, 0)) : 'без внеску']].map(([name, v]) => <div key={name} className="bg-zinc-950 px-5 py-4"><p className="text-sm text-zinc-400">{name}</p><p className="mt-0.5 text-2xl font-black">{v}</p></div>)}
      </section>
      {toAward.length > 0 && held && !helper && <button type="button" disabled={busy} onClick={award} className={`${red} w-full`}>{exam ? `Присвоїти пояси: ${toAward.length}` : `Зарахувати результати: ${toAward.length}`}</button>}
      <section>
        <div className="mb-2 flex items-center justify-between px-1"><h3 className="text-lg font-bold">Учасники</h3><button type="button" onClick={() => setAdding(true)} className="flex min-h-11 items-center gap-1.5 font-semibold"><Plus size={18} />Записати</button></div>
        {going.length === 0 ? <Empty>Ніхто ще не записався. Батьки натискають «Будемо» в кабінеті, або запишіть самі.</Empty> : <ul className={`${box} divide-y divide-white/10`}>{going.map((x) => { const [text, tone] = state(x); return <li key={x.id}><button type="button" onClick={() => setOpen(x.id)} className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left"><span className="min-w-0"><span className="block truncate font-bold">{x.name}</span><span className="block text-sm text-zinc-400">{line(x)}</span></span><span className="shrink-0 text-right text-sm font-semibold"><span className={`block ${tone}`}>{text}</span>{e.price_uah > 0 && <span className={`block ${x.paid ? 'text-zinc-300' : 'text-amber-300'}`}>{x.paid ? 'внесок є' : 'без внеску'}</span>}</span></button></li>; })}</ul>}
      </section>
      {declined.length > 0 && <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-zinc-300">Не будуть: {declined.length}</summary><p className="mt-1 text-zinc-300">{declined.map((x) => x.name).join(', ')}</p></details>}
      {silent.length > 0 && <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-zinc-300">Ще не відповіли: {silent.length}</summary><p className="mt-1 text-zinc-300">{silent.map((x) => x.name).join(', ')}</p></details>}

      {adding && (
        <Sheet title="Записати учня" text="Торкніться імені" onClose={() => setAdding(false)}>
          {[...silent, ...declined].length === 0 ? <Empty>Усі вже записані.</Empty> : <ul className={`${box} divide-y divide-white/10`}>{[...silent, ...declined].map((x) => <li key={x.id}><button type="button" disabled={busy} onClick={() => put(x.id, { status: 'going' })} className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left disabled:opacity-50"><span><span className="block font-bold">{x.name}</span><span className="block text-sm text-zinc-400">{x.group_name || 'без групи'}{x.status === 'declined' ? ', батьки відмовились' : ''}</span></span><Plus size={18} /></button></li>)}</ul>}
        </Sheet>
      )}
      {p && (
        <Sheet title={p.name} text={[p.age ? plural(Number(p.age), 'рік', 'роки', 'років') : '', p.group_name, `${p.belt.toLowerCase()} пояс`].filter(Boolean).join(', ')} onClose={() => setOpen(null)}>
          <div className="space-y-5">
            {exam && <p className="text-zinc-300">Тренувань на цьому поясі: {p.trainings}. Готовність у картці: {p.readiness}%.</p>}
            {e.price_uah > 0 && <div className={`${box} flex items-center justify-between gap-3 p-4`}><span><span className="block font-bold">Внесок {uah(e.price_uah)}</span><span className="block text-sm text-zinc-400">{p.paid ? 'записано у фінанси' : 'ще не сплачено'}</span></span>{helper ? null : p.paid ? <button type="button" disabled={busy} onClick={() => window.confirm('Скасувати внесок? Він зникне і з фінансів.') && put(p.id, { paid: false })} className="min-h-11 rounded-2xl border border-white/15 px-4 font-semibold">Скасувати</button> : <span className="flex gap-2"><button type="button" disabled={busy} onClick={() => put(p.id, { paid: true, method: 'cash' })} className="min-h-11 rounded-2xl bg-white px-4 font-bold text-black">Готівка</button><button type="button" disabled={busy} onClick={() => put(p.id, { paid: true, method: 'card' })} className="min-h-11 rounded-2xl border border-white/15 px-4 font-semibold">Картка</button></span>}</div>}
            {p.awarded ? <p className="rounded-2xl bg-emerald-600/20 px-4 py-3 text-emerald-200"><Check size={18} className="mr-2 inline" />Зараховано{exam && p.belt_to ? `: ${p.belt_to.toLowerCase()} пояс` : `: ${p.result}`}</p> : (
              <>
                {helper && <p className="text-zinc-300">Допуск, оцінки, результат і внесок ставить тренер.</p>}
                {!helper && exam && <div><p className={label}>Допуск до іспиту</p><div className="mt-2 flex gap-2">{[[true, 'Допустити'], [false, 'Не допустити']].map(([v, name]) => <button key={String(name)} type="button" disabled={busy} aria-pressed={p.allowed === v} onClick={() => put(p.id, { allowed: p.allowed === v ? null : v })} className={chip(p.allowed === v)}>{String(name)}</button>)}</div></div>}
                {!helper && exam && Object.entries(data.marks as Record<string, string>).map(([k, name]) => <div key={k}><p className={label}>{name}</p><div className="mt-2 flex gap-2">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" disabled={busy} aria-pressed={p.marks?.[k] === n} aria-label={`${name}: ${n}`} onClick={() => put(p.id, { marks: { ...(p.marks || {}), [k]: p.marks?.[k] === n ? null : n } })} className={`h-12 flex-1 rounded-2xl text-lg font-bold ${p.marks?.[k] === n ? 'bg-white text-black' : 'border border-white/15'}`}>{n}</button>)}</div></div>)}
                {!helper && <div><p className={label}>Результат</p><div className="mt-2 flex flex-wrap gap-2">{results.map(([k, name]) => <button key={k} type="button" disabled={busy || !held} aria-pressed={p.result === k} onClick={() => put(p.id, { result: p.result === k ? null : k })} className={`${chip(p.result === k)} disabled:opacity-40`}>{name}</button>)}</div>{!held && <p className="mt-2 text-sm text-zinc-400">Відкриється в день події.</p>}</div>}
                {!helper && exam && p.result === 'passed' && <label className={label}>Новий пояс<select disabled={busy} className={field} value={p.belt_to || p.next_belt} onChange={(ev) => put(p.id, { belt_to: ev.target.value })}>{data.belts.map((b: string) => <option key={b} value={b}>{b}</option>)}</select></label>}
                <label className={label}>Коментар<textarea rows={3} maxLength={500} defaultValue={p.comment || ''} onBlur={(ev) => { if (ev.target.value.trim() !== (p.comment || '')) put(p.id, { comment: ev.target.value }); }} className={`${field} h-auto py-3`} /></label>
                <button type="button" disabled={busy} onClick={async () => { if (await put(p.id, { status: 'declined' })) setOpen(null); }} className="min-h-11 w-full font-semibold text-zinc-400">Прибрати з учасників</button>
              </>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
};
