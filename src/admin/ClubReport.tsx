import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Phone, RefreshCw, Send } from 'lucide-react';
import { toast } from 'sonner';
import { plural } from './RatingScreen';
import { toDateInputValue } from './scheduleMatch';
import { GrowthTab, SurveyTab } from './reportGrowth';
import { Expenses, KINDS, MonthBars, REASONS, box, monthTitle, reportHeaders, uah } from './reportParts';

const shift = (key: string, by: number) => { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + by, 15); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });
const share = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
const INCOME: Record<string, string> = { subscription: 'Абонементи', exam: 'Атестації', equipment: 'Екіпірування', other: 'Інше', shop: 'Магазин' };
const RESULT_TYPES: Record<string, string> = { seminar: 'семінар', certification: 'атестація', club_event: 'клубна подія' };
const TABS = [['main', 'Огляд'], ['money', 'Гроші'], ['students', 'Учні'], ['groups', 'Тренери й групи'], ['wins', 'Успіхи'], ['growth', 'Набір'], ['survey', 'Батьки']] as const;
type Hint = { text: string; tip: string; open: () => void };

/** Кабінет власника: гроші, рух учнів, результати тренерів і груп, успіхи й підказки за місяць. */
export const ClubReport = ({ onOpen }: { onOpen: (tab: string, action?: string) => void }) => {
  const now = toDateInputValue().slice(0, 7);
  const [month, setMonth] = useState(now);
  const [tab, setTab] = useState<string>('main');
  const [data, setData] = useState<any>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  const reload = useCallback(() => setTurn((x) => x + 1), []);
  useEffect(() => { setData(null); }, [month]);
  useEffect(() => {
    let live = true;
    setFailed(false);
    fetch(`/api/admin/club-report?month=${month}`, { headers: reportHeaders() }).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { if (live) setData(d); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [month, turn]);

  const t = data?.totals;
  const s = data?.stats;
  const groups: any[] = data?.groups || [];
  const last = s?.months[5];
  const prev = s?.months[4];
  const profit = last && last.expenses !== null ? last.income - last.expenses : null;
  const prevProfit = prev && prev.expenses !== null ? prev.income - prev.expenses : null;

  const coaches = useMemo(() => {
    const map = new Map<string, any>();
    for (const g of groups) {
      const key = String(g.coach_id || 0);
      const c = map.get(key) || { id: g.coach_id, name: g.coach || 'Без тренера', groups: 0, students: 0, income: 0, income_before: 0, paid: 0, unpaid: 0, debt: 0, unmarked: 0, trainings: 0, cancelled: 0, present: 0, seen: 0, before_present: 0, before_seen: 0, joined: 0, left: 0, belts: 0, medals: 0 };
      c.groups += 1;
      for (const k of ['students', 'income', 'income_before', 'paid', 'unpaid', 'debt', 'unmarked', 'trainings', 'cancelled', 'present', 'seen', 'before_present', 'before_seen', 'joined', 'left', 'belts', 'medals']) c[k] += Number(g[k]) || 0;
      map.set(key, c);
    }
    return [...map.values()].map((c) => {
      const pay = (s?.expenses || []).filter((e: any) => e.kind === 'salary' && c.id && e.coach_id === c.id);
      return { ...c, substitutes: (s?.substitutes || []).find((x: any) => x.coach_id === c.id)?.n || 0, salary: pay.length ? pay.reduce((x: number, e: any) => x + e.sum, 0) : null };
    }).sort((a, b) => b.students - a.students);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const hints: Hint[] = [];
  if (t && s) {
    const add = (show: any, text: string, tip: string, open: () => void) => { if (show) hints.push({ text, tip, open }); };
    if (data.current) {
      add(t.leads_untouched, `${plural(t.leads_untouched, 'заявка', 'заявки', 'заявок')} без дзвінка`, 'Подзвоніть сьогодні, поки людина ще шукає секцію.', () => onOpen('leads'));
      add(s.trials_late, `${plural(s.trials_late, 'пробне минуло', 'пробних минуло', 'пробних минуло')} без результату`, 'Дізнайтесь, чи прийшли, і зробіть учнем або відмовою.', () => onOpen('leads'));
      add(t.unpaid, `${plural(t.unpaid, 'учень не оплатив', 'учні не оплатили', 'учнів не оплатили')}${t.debt ? `, це ${uah(t.debt)}` : ''}`, 'Надішліть нагадування зі списку.', () => onOpen('participants', 'filter:unpaid'));
      add(s.risk.length, `${plural(s.risk.length, 'учень не був', 'учні не були', 'учнів не були')} два тижні й довше`, 'Так зазвичай починають кидати. Подзвоніть батькам.', () => setTab('students'));
      add(t.unmarked, `${plural(t.unmarked, 'тренування не відмічене', 'тренування не відмічені', 'тренувань не відмічено')} за тиждень`, 'Без відміток відвідуваність у звіті неточна.', () => onOpen('today'));
      for (const g of groups) add(g.waiting && g.capacity > g.students, `«${g.name}»: є місце, у черзі ${g.waiting}`, 'Подзвоніть першому в черзі.', () => onOpen('leads'));
      add(s.tasks_late, `${plural(s.tasks_late, 'завдання тренерам прострочене', 'завдання тренерам прострочені', 'завдань тренерам прострочено')}`, 'Перевірте, що заважає.', () => onOpen('team', 'tasks'));
      add(t.without_group, `${plural(t.without_group, 'учень', 'учні', 'учнів')} без групи`, 'Їх не бачить жоден тренер.', () => onOpen('participants', 'group:none'));
      const lost = groups.filter((g) => !g.coach);
      add(lost.length, `Без тренера: ${lost.map((g) => g.name).join(', ')}`, 'Призначте тренера, інакше групу ніхто не веде.', () => onOpen('groups'));
      add(s.homework_waiting, `${plural(s.homework_waiting, 'домашнє чекає', 'домашніх чекають', 'домашніх чекають')} на перевірку`, 'Дитина чекає відповіді й балів.', () => onOpen('homework'));
      add(s.ready.length, `${plural(s.ready.length, 'учень набрав', 'учні набрали', 'учнів набрали')} тренування на наступний пояс`, 'Час планувати атестацію.', () => setTab('wins'));
    }
    add(profit === null, 'Прибуток ще не рахується', 'Внесіть оренду й зарплати: далі вони повторюються самі.', () => setTab('money'));
    add(profit !== null && profit < 0, `Місяць у мінусі на ${uah(-profit!)}`, 'Перевірте борги й витрати.', () => setTab('money'));
    for (const g of groups) {
      const a = share(g.present, g.seen), b = share(g.before_present, g.before_seen);
      add(a !== null && b !== null && g.seen >= 10 && b - a >= 10, `«${g.name}»: ходять ${a}%, минулого місяця було ${b}%`, `Поговоріть з тренером: ${g.coach || 'тренера немає'}.`, () => setTab('groups'));
      if (data.current && g.capacity) {
        add(g.students >= g.capacity * 0.95, `«${g.name}» заповнена: ${g.students} з ${g.capacity}`, 'Час відкривати ще одну групу або піднімати ціну для нових.', () => onOpen('groups'));
        add(g.students < g.capacity * 0.5, `«${g.name}»: ${plural(g.capacity - g.students, 'вільне місце', 'вільні місця', 'вільних місць')}`, 'Рекламу й нові заявки ведіть сюди.', () => onOpen('leads'));
      }
    }
    add(s.left.length > s.joined.length, `Пішло більше, ніж прийшло: ${s.left.length} проти ${s.joined.length}`, 'Подивіться причини й проставте, де порожньо.', () => setTab('students'));
  }

  const saveReason = async (id: number, reason: string) => {
    const res = await fetch(`/api/admin/student-moves/${id}`, { method: 'PUT', headers: { ...reportHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: reason || null }) }).catch(() => null);
    if (!res?.ok) return void toast.error('Не збереглося. Спробуйте ще раз');
    setData((d: any) => ({ ...d, stats: { ...d.stats, left: d.stats.left.map((m: any) => (m.id === id ? { ...m, reason: reason || null } : m)) } }));
  };

  const [sending, setSending] = useState(false);
  const telegram = async () => {
    setSending(true);
    const res = await fetch('/api/admin/club-report/telegram', { method: 'POST', headers: { ...reportHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ month }) }).catch(() => null);
    const out = await res?.json().catch(() => ({}));
    setSending(false);
    if (res?.ok) toast.success('Звіт у вашому Telegram'); else toast.error(out?.error || 'Немає звʼязку');
  };
  const download = () => {
    const cell = (v: any) => { const x = String(v ?? '').replace(/"/g, '""'); return `"${/^[=+\-@]/.test(x) && !/^-?\d+([.,]\d+)?$/.test(x) ? `'${x}` : x}"`; };
    const rows: any[][] = [
      ['Звіт клубу', monthTitle(month)], [],
      ['Дохід', Math.round(last.income)], ['Витрати', last.expenses ?? 'не внесено'], ['Прибуток', profit === null ? 'не порахувати' : Math.round(profit)], ['Учнів', t.students], ['Додалось', s.joined.length], ['Пішло', last.left ?? 'немає даних'], ['Заявок', t.leads], [],
      ['Група', 'Тренер', 'Учнів', 'Місць', 'Оплатили', 'Не оплатили', 'Дохід', 'Борг', 'Ходять, %', 'Тренувань', 'Додалось', 'Пішло', 'Поясів', 'Медалей'],
      ...groups.map((g) => [g.name, g.coach || '', g.students, g.capacity || '', g.paid, g.unpaid, Math.round(g.income), data.current ? g.debt : '', g.visits ?? '', g.trainings, g.joined, g.left, g.belts, g.medals]), [],
      ['Витрата', 'Сума'], ...s.expenses.map((e: any) => [e.title || (e.coach ? `Зарплата: ${e.coach}` : KINDS[e.kind]), e.sum]), [],
      ['Місяць', 'Дохід', 'Витрати', 'Додалось', 'Пішло', 'Ходять, %'], ...s.months.map((m: any) => [monthTitle(m.key), Math.round(m.income), m.expenses ?? '', m.joined, m.left ?? '', m.visits ?? '']),
    ];
    const url = URL.createObjectURL(new Blob([`\uFEFF${rows.map((r) => r.map(cell).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `zvit-klubu-${month}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const cell = (label: string, value: any, note?: any) => <div className="bg-zinc-950 px-5 py-4"><p className="text-sm text-zinc-400">{label}</p><p className="mt-0.5 text-2xl font-black">{value}</p>{note && <p className="mt-0.5 text-sm text-zinc-400">{note}</p>}</div>;
  const grid = 'grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 lg:grid-cols-4';
  const head = (text: string, note?: any) => <div className="mb-2 flex items-baseline justify-between gap-3 px-1"><h3 className="text-lg font-bold">{text}</h3>{note !== undefined && <span className="shrink-0 font-bold tabular-nums">{note}</span>}</div>;
  const empty = (text: string) => <p className={`${box} px-5 py-4 text-zinc-400`}>{text}</p>;
  const delta = (a: any, b: any, unit = '') => { if (a === null || b === null || a === undefined || b === undefined || a === b) return null; return `${a > b ? '+' : '−'}${Math.abs(Math.round(a - b))}${unit} до минулого місяця`; };
  const facts = (items: Array<[string, any, boolean?]>) => <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-3 text-sm">{items.map(([label, value, warn]) => <div key={label}><dt className="text-zinc-400">{label}</dt><dd className={`font-bold ${warn ? 'text-amber-300' : ''}`}>{value}</dd></div>)}</dl>;
  const visits = (g: any) => { const a = share(g.present, g.seen), b = share(g.before_present, g.before_seen); return a === null ? 'немає відміток' : `${a}%${b !== null && a !== b ? ` (було ${b}%)` : ''}`; };
  const change = prev?.income ? Math.round(((last.income - prev.income) / prev.income) * 100) : null;
  const incomeNote = change === null ? 'минулого місяця оплат немає' : change === 0 ? 'як минулого місяця' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change)}% до минулого місяця`;
  const leftCell = () => cell('Пішло', last.left ?? '—', last.left === null || s.since?.slice(0, 7) === month ? `рахуємо з ${day(s.since)}` : delta(last.left, prev.left));

  return (
    <div className="space-y-6 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-black tracking-tight lg:text-4xl">Звіт клубу</h2>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-2xl border border-white/10 bg-zinc-900/50">
            <button type="button" aria-label="Попередній місяць" onClick={() => setMonth(shift(month, -1))} className="flex h-12 w-12 items-center justify-center"><ChevronLeft size={20} /></button>
            <span className="min-w-36 text-center font-semibold">{monthTitle(month)}</span>
            <button type="button" aria-label="Наступний місяць" disabled={month >= now} onClick={() => setMonth(shift(month, 1))} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><ChevronRight size={20} /></button>
          </div>
          <button type="button" aria-label="Надіслати звіт мені в Telegram" title="Надіслати звіт мені в Telegram" disabled={!data || sending} onClick={telegram} className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 disabled:opacity-40"><Send size={18} /></button>
          <button type="button" aria-label="Завантажити звіт таблицею" title="Завантажити звіт таблицею" disabled={!data} onClick={download} className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 disabled:opacity-40"><Download size={19} /></button>
        </div>
      </header>
      <nav aria-label="Розділи звіту" className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-hide lg:mx-0 lg:px-0">
        {TABS.map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`min-h-11 shrink-0 rounded-full px-5 font-semibold ${tab === id ? 'bg-white text-black' : 'border border-white/15'}`}>{label}</button>)}
      </nav>
      {failed && !data && <div className={`${box} p-8 text-center`}><p className="font-semibold">Звіт не завантажився</p><button type="button" onClick={reload} className="mt-4 h-12 rounded-2xl bg-white px-6 font-bold text-black">Спробувати ще раз</button></div>}
      {!data && !failed && <div className="flex h-72 items-center justify-center"><RefreshCw className="animate-spin text-red-600" size={36} /></div>}

      {data && tab === 'main' && (
        <>
          <section className={grid}>
            {cell('Прибуток', profit === null ? '—' : uah(profit), profit === null ? 'внесіть витрати' : prevProfit === null ? `витрати ${uah(last.expenses)}` : `минулого місяця ${uah(prevProfit)}`)}
            {cell('Дохід', uah(last.income), incomeNote)}
            {cell('Додалось учнів', last.joined, data.current ? `зараз займається ${t.students}` : delta(last.joined, prev.joined))}
            {leftCell()}
          </section>
          <section>
            {head('Підказки')}
            {hints.length === 0 ? empty('Усе зроблено: термінових справ немає.') : (
              <div className={`${box} divide-y divide-white/10 overflow-hidden`}>
                {hints.map((h) => <button key={h.text} type="button" onClick={h.open} className="flex min-h-14 w-full items-center justify-between gap-3 px-5 py-3 text-left active:bg-white/5"><span><span className="block font-semibold">{h.text}</span><span className="block text-sm text-zinc-400">{h.tip}</span></span><ChevronRight size={18} className="shrink-0 text-zinc-500" /></button>)}
              </div>
            )}
          </section>
          <div className="grid gap-4 lg:grid-cols-2">
            <MonthBars title="Гроші" months={s.months} series={[{ key: 'income', label: 'Дохід', tone: 'bg-zinc-200' }, { key: 'expenses', label: 'Витрати', tone: 'bg-[#C8102E]' }]} format={uah} />
            <MonthBars title="Учні" months={s.months} series={[{ key: 'joined', label: 'Додалось', tone: 'bg-zinc-200' }, { key: 'left', label: 'Пішло', tone: 'bg-[#C8102E]' }]} format={(v) => String(v)} />
          </div>
        </>
      )}

      {data && tab === 'money' && (
        <>
          <section className={grid}>
            {cell('Прибуток', profit === null ? '—' : uah(profit), profit === null ? 'внесіть витрати нижче' : last.income ? `${Math.round((profit / last.income) * 100)}% від доходу` : null)}
            {cell('Дохід', uah(last.income), incomeNote)}
            {cell('Витрати', last.expenses === null ? '—' : uah(last.expenses), prev.expenses === null ? null : `минулого місяця ${uah(prev.expenses)}`)}
            {data.current ? cell('Ще мають заплатити', uah(t.debt), plural(t.unpaid, 'учень', 'учні', 'учнів')) : cell('Не оплатили', t.unpaid, 'учнів за цей місяць')}
          </section>
          <section>
            {head('Доходи', uah(last.income))}
            {last.income === 0 ? empty('Оплат за цей місяць немає.') : <ul className={`${box} divide-y divide-white/10`}>{Object.entries(s.income_types as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([k, v]) => <li key={k} className="flex justify-between gap-4 px-5 py-3.5"><span>{INCOME[k] || INCOME.other}</span><span className="font-bold tabular-nums">{uah(v)}</span></li>)}</ul>}
            <p className="mt-2 px-1 text-sm text-zinc-400">Оплати учнів: готівкою {uah(t.cash)}, карткою {uah(t.card)}. Внески SHIN GI сюди не входять, вони у своєму розділі.</p>
          </section>
          <Expenses month={month} list={s.expenses} coaches={coaches.filter((c) => c.id)} onChanged={reload} />
          <MonthBars title="Дохід і витрати" months={s.months} series={[{ key: 'income', label: 'Дохід', tone: 'bg-zinc-200' }, { key: 'expenses', label: 'Витрати', tone: 'bg-[#C8102E]' }]} format={uah} />
          <button type="button" onClick={() => onOpen('crm')} className="flex min-h-14 w-full items-center justify-between rounded-3xl border border-white/10 px-5 font-semibold">Усі оплати<ChevronRight size={18} className="text-zinc-500" /></button>
        </>
      )}

      {data && tab === 'students' && (
        <>
          <section className={grid}>
            {data.current ? cell('Займається', t.students, t.places ? `з ${t.places} місць` : null) : cell('Ходять', last.visits === null ? '—' : `${last.visits}%`, delta(last.visits, prev.visits, '%'))}
            {cell('Додалось', last.joined, delta(last.joined, prev.joined))}
            {leftCell()}
            {cell('Заявок', t.leads, t.leads ? `стали учнями ${t.leads_students}, це ${share(t.leads_students, t.leads)}%` : null)}
          </section>
          {data.current && s.risk.length > 0 && (
            <section>
              {head('Можуть піти', s.risk.length)}
              <ul className={`${box} divide-y divide-white/10`}>
                {s.risk.slice(0, 30).map((p: any) => <li key={p.id} className="flex items-center gap-3 py-3 pl-5 pr-3"><button type="button" onClick={() => onOpen('participants', `view:${p.id}`)} className="min-h-11 min-w-0 flex-1 text-left"><span className="block truncate font-bold">{p.name}</span><span className="block text-sm text-zinc-400">{[p.group_name, p.last ? `останнє тренування ${day(p.last)}` : 'ще не приходив'].join(', ')}</span></button>{p.phone && <a href={`tel:${p.phone}`} aria-label={`Подзвонити: ${p.name}`} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-black"><Phone size={18} /></a>}</li>)}
              </ul>
            </section>
          )}
          <MonthBars title="Абонементи" months={s.months} series={[{ key: 'started', label: 'Оплатили вперше', tone: 'bg-zinc-200' }, { key: 'stopped', label: 'Не продовжили', tone: 'bg-[#C8102E]' }]} format={(v) => String(v)} missing={data.current ? 'місяць ще триває' : 'немає даних'} />
          <section>
            {head('Хто пішов', s.left.length || undefined)}
            {s.left.length === 0 ? empty(last.left === null ? `Облік ведеться з ${day(s.since)}: за раніші місяці даних немає.` : 'Цього місяця ніхто не пішов.') : (
              <ul className={`${box} divide-y divide-white/10`}>
                {s.left.map((m: any) => <li key={m.id} className="px-5 py-3.5"><p className="font-bold">{m.name}</p><p className="text-sm text-zinc-400">{[day(m.date), m.group_name || 'без групи', m.coach_name].filter(Boolean).join(', ')}</p><label className="mt-2 block"><span className="sr-only">Чому пішов</span><select value={m.reason || ''} onChange={(e) => saveReason(m.id, e.target.value)} className="h-11 w-full rounded-2xl border border-white/10 bg-black px-3 sm:w-64"><option value="">Причину не вказано</option>{Object.entries(REASONS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label></li>)}
              </ul>
            )}
            <p className="mt-2 px-1 text-sm text-zinc-400">Учень потрапляє сюди, коли його переводять в архів або видаляють.</p>
          </section>
          <section>
            {head('Хто додався', s.joined.length || undefined)}
            {s.joined.length === 0 ? empty('Цього місяця нових учнів немає.') : <ul className={`${box} divide-y divide-white/10`}>{s.joined.slice(0, 60).map((m: any) => <li key={m.id} className="flex justify-between gap-4 px-5 py-3.5"><span className="min-w-0"><span className="block truncate font-bold">{m.name}</span><span className="block text-sm text-zinc-400">{[m.group_name || 'без групи', m.coach_name].filter(Boolean).join(', ')}</span></span><span className="shrink-0 text-sm text-zinc-400">{day(m.date)}</span></li>)}</ul>}
            {s.joined.length > 60 && <p className="mt-2 px-1 text-sm text-zinc-400">Показано 60 з {s.joined.length}.</p>}
          </section>
        </>
      )}

      {data && tab === 'groups' && (
        <>
          <section>
            {head('Результати тренерів')}
            <ul className="grid gap-3 lg:grid-cols-2">
              {coaches.map((c) => (
                <li key={c.id || 0} className={`${box} p-5`}>
                  <div className="flex items-baseline justify-between gap-3"><h4 className="min-w-0 truncate text-lg font-bold">{c.name}</h4><span className="shrink-0 font-bold tabular-nums">{uah(c.income)}</span></div>
                  <p className="text-sm text-zinc-400">{[plural(c.groups, 'група', 'групи', 'груп'), c.substitutes > 0 && `замін провів: ${c.substitutes}`, c.salary !== null && `зарплата ${uah(c.salary)}, клубу лишається ${uah(c.income - c.salary)}`].filter(Boolean).join(', ')}</p>
                  {facts([['Учнів', c.students], ['Ходять', visits(c), (share(c.present, c.seen) ?? 100) < 60], ['Оплатили', c.paid + c.unpaid ? `${c.paid} з ${c.paid + c.unpaid}` : 'немає'], ['Додалось', c.joined], ['Пішло', last.left === null ? '—' : c.left, c.left > c.joined], ['Тренувань', c.trainings], ['Нові пояси', c.belts], ['Медалі', c.medals], ['Скасовано', c.cancelled]])}
                  {(c.debt > 0 || c.unmarked > 0) && <p className="mt-3 text-sm text-amber-200">{[c.debt > 0 && `Борг ${uah(c.debt)}`, c.unmarked > 0 && `не відмічено тренувань: ${c.unmarked}`].filter(Boolean).join(', ')}</p>}
                </li>
              ))}
            </ul>
          </section>
          <section>
            {head('Групи')}
            <ul className="grid gap-3 lg:grid-cols-2">
              {groups.map((g) => (
                <li key={g.id} className={`${box} p-5`}>
                  <div className="flex items-baseline justify-between gap-3"><h4 className="min-w-0 truncate text-lg font-bold">{g.name}</h4><span className="shrink-0 font-bold tabular-nums">{uah(g.income)}</span></div>
                  <p className="text-sm text-zinc-400">{[g.coach || 'без тренера', g.location].filter(Boolean).join(', ')}</p>
                  {g.capacity > 0 && <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`Зайнято ${g.students} з ${g.capacity} місць`}><div className="h-full rounded-full bg-[#C8102E]" style={{ width: `${Math.min(100, (g.students / g.capacity) * 100)}%` }} /></div>}
                  {facts([['Учнів', `${g.students}${g.capacity ? ` з ${g.capacity}` : ''}`], ['Ходять', visits(g), (share(g.present, g.seen) ?? 100) < 60], ['Оплатили', g.paid + g.unpaid ? `${g.paid} з ${g.paid + g.unpaid}` : 'немає'], ['Додалось', g.joined], ['Пішло', last.left === null ? '—' : g.left, g.left > g.joined], ['Тренувань', g.trainings]])}
                  {(g.debt > 0 || g.unmarked > 0) && <p className="mt-3 text-sm text-amber-200">{[g.debt > 0 && `Борг ${uah(g.debt)}`, g.unmarked > 0 && `не відмічено: ${g.unmarked}`].filter(Boolean).join(', ')}</p>}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {tab === 'growth' && <GrowthTab onOpen={onOpen} />}
      {tab === 'survey' && <SurveyTab />}
      {data && tab === 'wins' && (
        <>
          <section className={grid}>
            {cell('Нові пояси', s.belts.length)}
            {cell('Медалі', groups.reduce((x, g) => x + g.medals, 0), 'місця з 1 по 3')}
            {cell('Виступи', groups.reduce((x, g) => x + g.starts, 0), 'на змаганнях')}
            {cell('Ходять', last.visits === null ? '—' : `${last.visits}%`, prev.visits === null ? null : `минулого місяця ${prev.visits}%`)}
          </section>
          <section>
            {head('Змагання й семінари', s.results.length || undefined)}
            {s.results.length === 0 ? empty('За цей місяць результатів не внесено.') : <ul className={`${box} divide-y divide-white/10`}>{s.results.map((r: any) => <li key={r.id} className="flex items-baseline justify-between gap-4 px-5 py-3.5"><span className="min-w-0"><span className="block font-bold">{r.name}</span><span className="block text-sm text-zinc-400">{[r.event, day(r.date), r.group_name].filter(Boolean).join(', ')}</span></span><span className="shrink-0 font-bold">{r.result || RESULT_TYPES[r.type] || 'участь'}</span></li>)}</ul>}
          </section>
          <section>
            {head('Нові пояси', s.belts.length || undefined)}
            {s.belts.length === 0 ? empty(last.left === null ? `Облік поясів ведеться з ${day(s.since)}.` : 'Цього місяця поясів не змінювали.') : <ul className={`${box} divide-y divide-white/10`}>{s.belts.map((m: any) => <li key={m.id} className="px-5 py-3.5"><p className="font-bold">{m.name}</p><p className="text-sm text-zinc-300">Був {String(m.belt_from).toLowerCase()}, тепер {String(m.belt_to).toLowerCase()}</p><p className="text-sm text-zinc-400">{[day(m.date), m.group_name].filter(Boolean).join(', ')}</p></li>)}</ul>}
          </section>
          {data.current && (
            <section>
              {head('Готові до наступного поясу', s.ready.length || undefined)}
              {s.ready.length === 0 ? empty(s.belt_rules ? 'Поки ніхто не набрав потрібну кількість тренувань.' : 'Вкажіть у налаштуваннях, скільки тренувань треба до кожного поясу, і тут зʼявиться список.') : <ul className={`${box} divide-y divide-white/10`}>{s.ready.map((p: any) => <li key={p.id}><button type="button" onClick={() => onOpen('participants', `view:${p.id}`)} className="flex w-full items-baseline justify-between gap-4 px-5 py-3.5 text-left"><span><span className="block font-bold">{p.name}</span><span className="block text-sm text-zinc-400">{[p.belt.toLowerCase(), p.group_name].filter(Boolean).join(', ')}</span></span><span className="shrink-0 text-sm">{p.trainings} з {p.need}</span></button></li>)}</ul>}
            </section>
          )}
          <button type="button" onClick={() => onOpen('rank_management')} className="flex min-h-14 w-full items-center justify-between rounded-3xl border border-white/10 px-5 font-semibold">Внести пояс або результат<ChevronRight size={18} className="text-zinc-500" /></button>
        </>
      )}
    </div>
  );
};
