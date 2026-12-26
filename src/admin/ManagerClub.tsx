import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { plural } from './RatingScreen';
import { KINDS, MonthBars, REASONS, monthTitle, uah } from './reportParts';
import { toDateInputValue } from './scheduleMatch';
import { Empty, Loading, Title, box, dayText, sendAdmin, useAdmin } from './ui';

const INCOME: Record<string, string> = { subscription: 'Абонементи', exam: 'Атестації', equipment: 'Екіпірування', other: 'Інше', shop: 'Магазин' };
const step = (key: string, by: number) => { const [y, m] = key.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + by, 15)); return d.toISOString().slice(0, 7); };
const Rows = ({ list, empty }: { list: Array<[string, string, string?]>; empty: string }) => (list.length ? <ul className={`${box} divide-y divide-white/10`}>{list.map(([name, value, text]) => <li key={name} className="flex min-h-14 items-center justify-between gap-4 px-5 py-2.5"><span className="min-w-0"><span className="block font-semibold">{name}</span>{text && <span className="block text-sm text-zinc-400">{text}</span>}</span><span className="shrink-0 font-bold tabular-nums">{value}</span></li>)}</ul> : <Empty>{empty}</Empty>);

/** Фінанси клубу загалом і рух учнів: хто прийшов, хто пішов і чому. */
export const ManagerClub = ({ onOpen }: { onOpen: (tab: string, action?: string) => void }) => {
  const now = toDateInputValue().slice(0, 7);
  const [month, setMonth] = useState(now);
  const [tab, setTab] = useState<'money' | 'moves'>('money');
  const { data, failed, load } = useAdmin(`/api/admin/manager/club?month=${month}`);
  const head = (
    <>
      <Title>Фінанси й рух учнів</Title>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid w-full grid-cols-2 rounded-2xl border border-white/15 p-1 sm:w-80">{([['money', 'Фінанси'], ['moves', 'Рух учнів']] as const).map(([k, name]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`min-h-11 rounded-xl font-semibold ${tab === k ? 'bg-white text-black' : 'text-zinc-300'}`}>{name}</button>)}</div>
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto"><button type="button" aria-label="Попередній місяць" onClick={() => setMonth(step(month, -1))} className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15"><ChevronLeft size={19} /></button><span className="min-w-40 text-center font-bold">{monthTitle(month)}</span><button type="button" aria-label="Наступний місяць" disabled={month >= now} onClick={() => setMonth(step(month, 1))} className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 disabled:opacity-30"><ChevronRight size={19} /></button></div>
      </div>
    </>
  );
  if (!data || data.month !== month) return <div className="max-w-5xl space-y-5">{head}<Loading failed={failed} load={load} /></div>;
  const t = data.totals;
  const last = data.months[data.months.length - 1];
  const known = last.expenses !== null;
  const tiles = (list: Array<[string, string, string?]>) => <section className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 lg:grid-cols-4">{list.map(([name, value, text]) => <div key={name} className="bg-zinc-950 px-5 py-4"><p className="text-sm text-zinc-400">{name}</p><p className={`mt-0.5 font-black tabular-nums ${/\d/.test(value) ? 'text-2xl' : 'text-lg leading-tight'}`}>{value}</p>{text && <p className="text-sm text-zinc-400">{text}</p>}</div>)}</section>;
  const net = t.joined - t.left;
  return (
    <div className="max-w-5xl space-y-6 pb-10">
      {head}
      {tab === 'money' ? (
        <>
          {tiles([['Дохід', uah(last.income), t.previous ? `минулого місяця ${uah(t.previous)}` : undefined], ['Витрати', known ? uah(last.expenses) : 'не внесено'], ['Прибуток', known ? uah(last.income - last.expenses) : 'не пораховано', known ? undefined : 'спершу потрібні витрати'], data.current ? ['Не сплачено', uah(t.debt), plural(t.unpaid, 'учень', 'учні', 'учнів')] : ['Готівка', uah(t.cash), `картка ${uah(t.card)}`]])}
          {data.current && t.unpaid > 0 && <button type="button" onClick={() => onOpen('kids', 'unpaid')} className="min-h-12 w-full rounded-2xl bg-white px-5 font-bold text-black sm:w-auto">Хто не оплатив: {t.unpaid}</button>}
          <MonthBars title="Дохід і витрати" months={data.months} series={[{ key: 'income', label: 'Дохід', tone: 'bg-zinc-200' }, { key: 'expenses', label: 'Витрати', tone: 'bg-[#C8102E]' }]} format={uah} missing="не внесено" />
          <div className="grid gap-6 lg:grid-cols-2">
            <section><h3 className="mb-2 px-1 text-lg font-bold">За що платять</h3><Rows list={Object.entries(data.income_types as Record<string, number>).filter(([, v]) => v).sort((a, b) => b[1] - a[1]).map(([k, v]) => [INCOME[k] || k, uah(v)])} empty="Оплат цього місяця ще немає." /></section>
            <section><h3 className="mb-2 px-1 text-lg font-bold">На що витрачаємо</h3><Rows list={data.expenses.map((e: any) => [e.kind === 'salary' ? 'Зарплати' : KINDS[e.kind] || e.kind, uah(e.sum)])} empty="Витрати вносить головний тренер у звіті клубу." /></section>
          </div>
          <section><h3 className="mb-2 px-1 text-lg font-bold">По групах</h3><Rows list={data.groups.map((g: any) => [g.name, uah(g.income), [`оплатили ${g.paid} з ${g.students}`, g.debt ? `не сплачено ${uah(g.debt)}` : '', g.frozen ? `заморожено ${g.frozen}` : ''].filter(Boolean).join(', ')])} empty="Груп ще немає." /></section>
        </>
      ) : (
        <>
          {tiles([['Учнів', String(t.students), t.places ? `з ${t.places} місць` : undefined], ['Прийшло', String(t.joined)], ['Пішло', String(t.left)], ['Різниця', net > 0 ? `+${net}` : net < 0 ? `−${-net}` : '0']])}
          <MonthBars title="Притік і відтік" months={data.months} series={[{ key: 'joined', label: 'Прийшло', tone: 'bg-zinc-200' }, { key: 'left', label: 'Пішло', tone: 'bg-[#C8102E]' }]} format={(v) => String(v)} missing="обліку ще не було" />
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <section><h3 className="mb-2 px-1 text-lg font-bold">Хто пішов</h3>{data.left.length === 0 ? <Empty>Цього місяця ніхто не пішов.</Empty> : <ul className={`${box} divide-y divide-white/10`}>{data.left.map((m: any) => <li key={m.id} className="px-5 py-3"><p className="font-bold">{m.name}</p><p className="text-sm text-zinc-400">{[m.group_name, dayText(m.date)].filter(Boolean).join(', ')}</p><label className="mt-2 block"><span className="sr-only">Причина</span><select value={m.reason || ''} onChange={async (e) => { if (await sendAdmin('PUT', `/api/admin/manager/moves/${m.id}`, { reason: e.target.value || null })) load(); }} className="h-12 w-full rounded-2xl border border-white/15 bg-black px-4"><option value="">Чому пішли</option>{Object.entries(REASONS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></label></li>)}</ul>}</section>
            <section><h3 className="mb-2 px-1 text-lg font-bold">Хто прийшов</h3>{data.joined.length === 0 ? <Empty>Цього місяця нових немає.</Empty> : <ul className={`${box} divide-y divide-white/10`}>{data.joined.map((m: any) => <li key={m.id}><button type="button" disabled={!m.participant_id} onClick={() => onOpen('kids', `open:${m.participant_id}`)} className="min-h-14 w-full px-5 py-2.5 text-left"><span className="block font-bold">{m.name}</span><span className="block text-sm text-zinc-400">{[m.group_name, dayText(m.date)].filter(Boolean).join(', ')}</span></button></li>)}</ul>}</section>
          </div>
          <button type="button" onClick={() => onOpen('kids', 'away')} className="min-h-12 w-full rounded-2xl border border-white/20 px-5 font-bold sm:w-auto">Хто не ходить зараз</button>
          <section><h3 className="mb-2 px-1 text-lg font-bold">По групах</h3><Rows list={data.groups.map((g: any) => [g.name, `${g.students}${g.capacity ? ` з ${g.capacity}` : ''}`, `прийшло ${g.joined || 0}, пішло ${g.left || 0}`])} empty="Груп ще немає." /></section>
        </>
      )}
    </div>
  );
};
