import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, Pencil, Phone, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { plural } from './RatingScreen';
import { Empty, Loading, Sheet, Title, box, chip, dayText, field, ghost, label, red, sendAdmin, useAdmin } from './ui';

const TABS = [['subs', 'Заміни'], ['tasks', 'Завдання'], ['plans', 'Плани занять'], ['handbook', 'Методичка']] as const;

/** «Тренерська»: хто кого замінює, що треба зробити і за яким планом вести заняття. */
export const Team = ({ role, initialAction, onActionComplete }: { role: string; initialAction?: string | null; onActionComplete?: () => void }) => {
  const [tab, setTab] = useState<string>(role === 'manager' ? 'tasks' : 'subs');
  useEffect(() => { if (initialAction && TABS.some(([k]) => k === initialAction)) { setTab(initialAction); onActionComplete?.(); } }, [initialAction]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="max-w-4xl space-y-5 pb-10">
      <Title>{role === 'manager' ? 'Завдання й заміни' : 'Тренерська'}</Title>
      <div className="flex gap-2 overflow-x-auto scrollbar-hide">{TABS.map(([k, name]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={chip(tab === k)}>{name}</button>)}</div>
      {tab === 'plans' ? <Plans /> : tab === 'handbook' ? <Handbook /> : <Board tab={tab} admin={role !== 'coach'} />}
    </div>
  );
};

const Board = ({ tab, admin }: { tab: string; admin: boolean }) => {
  const { data, failed, load } = useAdmin('/api/admin/team');
  const [form, setForm] = useState<any>(null);
  const [task, setTask] = useState<any>(null);
  const [sheet, setSheet] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  if (!data) return <Loading failed={failed} load={load} />;
  const mine = data.coach_id;

  const saveSub = async (e: any) => {
    e.preventDefault(); setBusy(true);
    const out = await sendAdmin('POST', '/api/admin/substitutes', form); setBusy(false);
    if (!out) return;
    toast.success(['Заміну записано', out.told ? 'тренеру надіслано в Telegram' : 'Telegram тренера не підключено, скажіть йому самі', out.parents ? `батькам написано: ${out.parents}` : ''].filter(Boolean).join(', '));
    setForm(null); load();
  };
  const saveTask = async (e: any) => {
    e.preventDefault(); setBusy(true);
    const out = await sendAdmin('POST', '/api/admin/coach-tasks', task); setBusy(false);
    if (!out) return;
    toast.success(out.told === out.added ? 'Завдання надіслано' : 'Завдання записано. Не в усіх підключено Telegram');
    setTask(null); load();
  };
  const dropSub = async (s: any) => { if (window.confirm(`Скасувати заміну: ${s.group_name}, ${dayText(s.date)}?`) && await sendAdmin('DELETE', `/api/admin/substitutes/${s.id}`)) { toast.success('Заміну скасовано'); load(); } };
  const finish = async (t: any, done: boolean) => { if (await sendAdmin('POST', `/api/admin/coach-tasks/${t.id}/done`, { done })) load(); };
  const dropTask = async (t: any) => { if (window.confirm(`Видалити завдання «${t.title}»?`) && await sendAdmin('DELETE', `/api/admin/coach-tasks/${t.id}`)) load(); };

  if (tab === 'subs') {
    const ahead = data.substitutes.filter((s: any) => s.date >= data.today);
    const past = data.substitutes.filter((s: any) => s.date < data.today).reverse();
    const row = (s: any) => {
      const iLead = mine !== null && s.coach_id === mine;
      return (
        <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
          <div className="min-w-0 basis-full sm:flex-1 sm:basis-0"><p className="font-bold">{s.group_name}</p><p className="text-sm text-zinc-300">{[dayText(s.date, true), s.location].filter(Boolean).join(', ')}</p><p className="text-sm text-zinc-400">{iLead ? `Ви замість: ${s.owner || 'тренера групи'}` : `${s.coach} замість: ${s.owner || 'тренера немає'}`}</p>{s.note && <p className="mt-1 text-sm text-zinc-300">{s.note}</p>}</div>
          {(s.date === data.today || s.date < data.today) && !data.manager && <button type="button" onClick={() => setSheet(s.id)} className="min-h-12 flex-1 rounded-2xl bg-white px-5 font-bold text-black sm:flex-none">Відмітити</button>}
          {!iLead && s.date >= data.today && <button type="button" aria-label="Скасувати заміну" onClick={() => dropSub(s)} className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 text-zinc-300"><Trash2 size={18} /></button>}
        </li>
      );
    };
    return (
      <>
        <p className="text-zinc-400">Хто замінює, у день заняття бачить список групи й відмічає її. Решта даних учнів лишається закритою.</p>
        {!form && data.groups.length > 0 && <button type="button" onClick={() => setForm({ group_id: data.groups[0].id, date: data.today, coach_id: '', note: '', tell_parents: false })} className={`${red} w-full sm:w-auto`}><Plus size={19} />Призначити заміну</button>}
        {form && (
          <form onSubmit={saveSub} className={`${box} space-y-4 p-5`}>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className={label}>Група<select className={field} value={form.group_id} onChange={(e) => setForm({ ...form, group_id: e.target.value })}>{data.groups.map((g: any) => <option key={g.id} value={g.id}>{g.name}{g.coach && mine === null ? ` (${g.coach})` : ''}</option>)}</select></label>
              <label className={label}>День<input type="date" required min={data.today} className={field} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
              <label className={label}>Хто проведе<select required className={field} value={form.coach_id} onChange={(e) => setForm({ ...form, coach_id: e.target.value })}><option value="">Оберіть тренера</option>{data.coaches.filter((c: any) => c.id !== data.groups.find((g: any) => String(g.id) === String(form.group_id))?.coach_id).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            </div>
            <label className={label}>Що передати<textarea rows={3} maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Готуємось до атестації, повторити Тайкіоку" className={`${field} h-auto py-3`} /></label>
            <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" checked={form.tell_parents} onChange={(e) => setForm({ ...form, tell_parents: e.target.checked })} className="h-6 w-6 accent-[#C8102E]" />Написати батькам групи</label>
            <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setForm(null)} className={ghost}>Скасувати</button><button disabled={busy} className={red}>Призначити</button></div>
          </form>
        )}
        {ahead.length ? <ul className={`${box} divide-y divide-white/10`}>{ahead.map(row)}</ul> : !form && <Empty>Замін попереду немає.</Empty>}
        {past.length > 0 && <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-zinc-300">За останні два тижні: {past.length}</summary><ul className={`${box} mt-2 divide-y divide-white/10`}>{past.map(row)}</ul></details>}
        {sheet !== null && <MarkSheet id={sheet} onClose={() => setSheet(null)} />}
      </>
    );
  }

  const open = data.tasks.filter((t: any) => !t.done_at);
  const done = data.tasks.filter((t: any) => t.done_at);
  const taskRow = (t: any) => {
    const late = !t.done_at && t.due_date && t.due_date < data.today;
    return (
      <li key={t.id} className="flex items-start gap-3 px-5 py-4">
        <button type="button" aria-pressed={Boolean(t.done_at)} aria-label={t.done_at ? `Повернути в роботу: ${t.title}` : `Виконано: ${t.title}`} onClick={() => finish(t, !t.done_at)} className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 ${t.done_at ? 'border-emerald-500 bg-emerald-600' : 'border-white/30'}`}>{t.done_at && <Check size={20} />}</button>
        <div className="min-w-0 flex-1"><p className={`font-bold ${t.done_at ? 'text-zinc-400 line-through' : ''}`}>{t.title}</p>{t.details && <p className="whitespace-pre-line text-sm text-zinc-300">{t.details}</p>}<p className={`text-sm ${late ? 'font-semibold text-amber-300' : 'text-zinc-400'}`}>{[admin && t.coach, t.due_date ? `${late ? 'прострочено з' : 'до'} ${dayText(t.due_date)}` : 'без терміну'].filter(Boolean).join(', ')}</p></div>
        {admin && <button type="button" aria-label={`Видалити: ${t.title}`} onClick={() => dropTask(t)} className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-500"><Trash2 size={18} /></button>}
      </li>
    );
  };
  return (
    <>
      {admin && !task && <button type="button" onClick={() => setTask({ title: '', details: '', due_date: '', coach_ids: data.coaches.length === 1 && !data.managers.length ? [data.coaches[0].id] : [], user_ids: [] })} className={`${red} w-full sm:w-auto`}><Plus size={19} />Дати завдання</button>}
      {task && (
        <form onSubmit={saveTask} className={`${box} space-y-4 p-5`}>
          <div><p className={label}>Кому</p><div className="mt-2 flex flex-wrap gap-2">{data.coaches.map((c: any) => { const on = task.coach_ids.includes(c.id); return <button key={c.id} type="button" aria-pressed={on} onClick={() => setTask({ ...task, coach_ids: on ? task.coach_ids.filter((x: number) => x !== c.id) : [...task.coach_ids, c.id] })} className={chip(on)}>{c.name}</button>; })}{data.managers.map((m: any) => { const on = task.user_ids.includes(m.id); return <button key={`m${m.id}`} type="button" aria-pressed={on} onClick={() => setTask({ ...task, user_ids: on ? task.user_ids.filter((x: number) => x !== m.id) : [...task.user_ids, m.id] })} className={chip(on)}>{m.name}, менеджер</button>; })}</div></div>
          <label className={label}>Що зробити<input required maxLength={200} className={field} value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })} placeholder="Подзвонити батькам, хто не був два тижні" /></label>
          <label className={label}>Подробиці, якщо треба<textarea rows={3} maxLength={2000} className={`${field} h-auto py-3`} value={task.details} onChange={(e) => setTask({ ...task, details: e.target.value })} /></label>
          <label className={label}>Зробити до<input type="date" min={data.today} className={field} value={task.due_date} onChange={(e) => setTask({ ...task, due_date: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setTask(null)} className={ghost}>Скасувати</button><button disabled={busy || !(task.coach_ids.length + task.user_ids.length)} className={red}>Надіслати</button></div>
        </form>
      )}
      {open.length ? <ul className={`${box} divide-y divide-white/10`}>{open.map(taskRow)}</ul> : !task && <Empty>{admin ? 'Відкритих завдань немає.' : 'Завдань від головного тренера немає.'}</Empty>}
      {done.length > 0 && <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-zinc-300">Виконані за 60 днів: {done.length}</summary><ul className={`${box} mt-2 divide-y divide-white/10`}>{done.map(taskRow)}</ul></details>}
    </>
  );
};

const MARKS = [['present', 'Був', 'bg-emerald-600 text-white'], ['late', 'Запізнився', 'bg-amber-400 text-black'], ['absent', 'Не був', 'bg-[#C8102E] text-white']];
const MarkSheet = ({ id, onClose }: { id: number; onClose: () => void }) => {
  const [data, setData] = useState<any>(null);
  useEffect(() => { let live = true; fetch(`/api/admin/substitutes/${id}/sheet`, { headers: { Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` } }).then(async (r) => { const d = await r.json().catch(() => ({})); if (!live) return; if (r.ok) setData(d); else { toast.error(d.error || 'Список не відкрився'); onClose(); } }).catch(() => { if (live) { toast.error('Немає звʼязку'); onClose(); } }); return () => { live = false; }; }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const mark = async (p: any, status: string) => {
    const next = p.status === status ? null : status;
    setData((d: any) => ({ ...d, people: d.people.map((x: any) => (x.id === p.id ? { ...x, status: next } : x)) }));
    if (!(await sendAdmin('POST', `/api/admin/substitutes/${id}/mark`, { participant_id: p.id, status: next }))) setData((d: any) => ({ ...d, people: d.people.map((x: any) => (x.id === p.id ? { ...x, status: p.status } : x)) }));
  };
  return (
    <Sheet title={data?.group_name || 'Група'} text={data ? `${dayText(data.date, true)}, ${plural(data.people.length, 'учень', 'учні', 'учнів')}` : undefined} onClose={onClose}>
      {!data ? <Loading failed={false} load={() => {}} /> : (
        <>
          {data.note && <p className={`${box} mb-4 px-4 py-3`}>{data.note}</p>}
          <ul className="space-y-3">{data.people.map((p: any) => (
            <li key={p.id} className={`${box} p-4`}>
              <div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="truncate font-bold">{p.name}</p><p className="text-sm text-zinc-400">{String(p.belt || 'Білий').toLowerCase()} пояс</p></div>{p.phone && <a href={`tel:${p.phone}`} aria-label={`Подзвонити батькам: ${p.name}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/15"><Phone size={17} /></a>}</div>
              {p.health && <p className="mt-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">Здоровʼя: {p.health}</p>}
              <div className="mt-3 grid grid-cols-3 gap-2">{MARKS.map(([k, name, tone]) => <button key={k} type="button" aria-pressed={p.status === k} onClick={() => mark(p, k)} className={`min-h-12 rounded-2xl text-sm font-bold ${p.status === k ? tone : 'border border-white/15 text-zinc-200'}`}>{name}</button>)}</div>
            </li>
          ))}</ul>
        </>
      )}
    </Sheet>
  );
};

/** Методичка тренера: ті самі правила, слова і чек-листи для всіх залів. */
const Handbook = () => {
  const { data, failed, load } = useAdmin('/api/admin/handbook');
  if (!data) return <Loading failed={failed} load={load} />;
  return (
    <>
      <p className="text-zinc-400">Один шаблон для всіх залів, груп і тренерів. Торкніться розділу.</p>
      <div className={`${box} divide-y divide-white/10 overflow-hidden`}>{data.sections.map((s: any) => { const List = s.ordered ? 'ol' : 'ul'; return (
        <details key={s.id} className="group">
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 text-lg font-bold [&::-webkit-details-marker]:hidden">{s.title}<ChevronDown size={20} className="shrink-0 text-zinc-400 transition-transform group-open:rotate-180" /></summary>
          <div className="space-y-3 px-5 pb-6 leading-relaxed text-zinc-200">
            {s.text && <p>{s.text}</p>}
            {s.list && <List className={`space-y-2 pl-5 marker:text-zinc-400 ${s.ordered ? 'list-decimal' : 'list-disc'}`}>{s.list.map((x: string) => <li key={x}>{x}</li>)}</List>}
            {s.rows && <dl className="space-y-3">{s.rows.map(([k, v]: [string, string], i: number) => <div key={k} className="grid gap-x-5 gap-y-0.5 sm:grid-cols-[200px_minmax(0,1fr)]"><dt className="font-bold text-white">{s.ordered ? `${i + 1}. ${k}` : k}</dt><dd>{v}</dd></div>)}</dl>}
            {s.foot && <p className="border-l-2 border-[#C8102E] pl-4">{s.foot}</p>}
          </div>
        </details>); })}</div>
    </>
  );
};

const Plans = () => {
  const { data, failed, load } = useAdmin('/api/admin/lesson-plans');
  const [age, setAge] = useState('');
  const [open, setOpen] = useState<any>(null);
  const [edit, setEdit] = useState<any>(null);
  const [log, setLog] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  if (!data) return <Loading failed={failed} load={load} />;
  const owner = data.owner;
  const band = age || (data.groups[0]?.age || '7-12');
  const plans = data.plans.filter((p: any) => p.age === band);
  const drafts = plans.filter((p: any) => !p.approved).length;
  const allDrafts = data.plans.filter((p: any) => !p.approved).length;
  const own = plans.filter((p: any) => !p.week);
  const weeks = Array.from({ length: data.weeks }, (_, i) => ({ n: i + 1, days: plans.filter((p: any) => p.week === i + 1) })).filter((w) => w.days.length);
  const near = data.groups.map((g: any) => ({ g, p: data.plans.find((x: any) => x.id === g.plan) })).filter((x: any) => x.p);
  const place = (p: any) => (p.week ? `Тиждень ${p.week}, ${String(data.days[p.day]).toLowerCase()}` : data.ages[p.age].label);
  const setWeek = async (week: number) => { setBusy(true); const ok = await sendAdmin('PUT', '/api/admin/lesson-week', { week }); setBusy(false); if (ok) { toast.success(`Тиждень клубу: ${week}`); load(); } };
  const approve = async (p: any, approved: boolean) => { if (await sendAdmin('PUT', `/api/admin/lesson-plans/${p.id}`, { approved })) { toast.success(approved ? 'Тренери бачать це заняття' : 'Заняття знову чернетка'); setOpen(null); load(); } };
  const approveAll = async (only: string | null, count: number) => {
    if (!window.confirm(`Затвердити ${only ? `чернетки «${data.ages[only].label}»` : 'всю програму'}: ${count}? Тренери одразу побачать ці заняття.`)) return;
    setBusy(true); const out = await sendAdmin('POST', '/api/admin/lesson-plans/approve', { age: only }); setBusy(false);
    if (out) { toast.success(`Затверджено: ${out.count}`); load(); }
  };
  const save = async (e: any) => {
    e.preventDefault(); setBusy(true);
    const out = await sendAdmin(edit.id ? 'PUT' : 'POST', edit.id ? `/api/admin/lesson-plans/${edit.id}` : '/api/admin/lesson-plans', edit); setBusy(false);
    if (out) { toast.success('Заняття збережено'); setEdit(null); setOpen(null); load(); }
  };
  const saveLog = async () => { setBusy(true); const out = await sendAdmin('POST', '/api/admin/lesson-log', log); setBusy(false); if (out) { toast.success('Записано'); setLog(null); setOpen(null); load(); } };
  const total = (p: any) => p.blocks.reduce((t: number, b: any) => t + Number(b.minutes || 0), 0);

  if (edit) return (
    <form onSubmit={save} className={`${box} space-y-4 p-5`}>
      <button type="button" onClick={() => setEdit(null)} className="flex min-h-11 items-center gap-1 font-semibold text-zinc-300"><ChevronLeft size={18} />Назад</button>
      <label className={label}>Назва<input required maxLength={120} className={field} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></label>
      <label className={label}>Що має вийти в учня<input maxLength={300} className={field} value={edit.goal || ''} onChange={(e) => setEdit({ ...edit, goal: e.target.value })} /></label>
      {edit.blocks.map((b: any, i: number) => { const put = (patch: any) => setEdit({ ...edit, blocks: edit.blocks.map((x: any, j: number) => (j === i ? { ...x, ...patch } : x)) }); return (
        <fieldset key={i} className="rounded-2xl border border-white/10 p-4">
          <div className="grid grid-cols-[84px_minmax(0,1fr)_44px] items-end gap-3"><label className={label}>Хвилин<input inputMode="numeric" className={field} value={b.minutes} onChange={(e) => put({ minutes: e.target.value.replace(/\D/g, '') })} /></label><label className={label}>Частина<input className={field} value={b.title} onChange={(e) => put({ title: e.target.value })} /></label><button type="button" aria-label={`Прибрати частину: ${b.title}`} onClick={() => setEdit({ ...edit, blocks: edit.blocks.filter((_: any, j: number) => j !== i) })} className="flex h-12 items-center justify-center text-zinc-400"><Trash2 size={18} /></button></div>
          <label className={`${label} mt-3`}>Що робимо<textarea rows={4} className={`${field} h-auto py-3`} value={b.text} onChange={(e) => put({ text: e.target.value })} /></label>
        </fieldset>); })}
      <button type="button" onClick={() => setEdit({ ...edit, blocks: [...edit.blocks, { minutes: 5, title: '', text: '' }] })} className={`${ghost} w-full`}><Plus size={18} />Додати частину</button>
      <p className="text-sm text-zinc-400">Разом {total(edit)} хв, заняття цього віку триває {data.ages[edit.age].minutes} хв.</p>
      <button disabled={busy} className={`${red} w-full`}>Зберегти</button>
    </form>
  );
  return (
    <>
      <section className={`${box} p-5`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 flex-1 basis-64"><h3 className="text-2xl font-black">{data.week ? `Тиждень ${data.week}` : 'Тиждень клубу не вказано'}</h3><p className="mt-1 text-zinc-300">{data.week ? (data.plans.find((p: any) => p.week === data.week)?.title || 'Заняття цього тижня ще не затверджені') : owner ? 'Оберіть, з якого тижня методички клуб займається зараз. Далі номер росте сам щопонеділка.' : 'Його ставить головний тренер.'}</p></div>
          {owner && <label className={`${label} w-40`}>{data.week ? 'Змінити' : 'Зараз тиждень'}<select disabled={busy} className={field} value={data.week || ''} onChange={(e) => setWeek(Number(e.target.value))}>{!data.week && <option value="">Оберіть</option>}{Array.from({ length: data.weeks }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>}
        </div>
        <p className="mt-3 text-sm text-zinc-400">Увесь клуб вчить одну техніку, кожна група у своєму вигляді. Після {data.weeks}-го тижня коло починається спочатку.</p>
      </section>
      {owner && allDrafts > 0 && <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-white p-5 text-black"><p className="min-w-0 flex-1 basis-64 font-semibold">Заняття складено за вашою методичкою. Тренери побачать їх, коли ви затвердите.</p><button type="button" disabled={busy} onClick={() => approveAll(null, allDrafts)} className="min-h-12 rounded-2xl bg-[#C8102E] px-5 font-bold text-white disabled:opacity-50">Затвердити все: {allDrafts}</button></div>}
      {near.length > 0 && (
        <section><h3 className="mb-2 px-1 text-lg font-bold">Найближче заняття</h3><ul className={`${box} divide-y divide-white/10`}>{near.map(({ g, p }: any) => <li key={g.group_id}><button type="button" onClick={() => setOpen({ ...p, group: g })} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"><span className="min-w-0"><span className="block text-sm text-zinc-400">{g.name}{g.next ? `, ${dayText(g.next, true)}` : ''}</span><span className="block font-bold">{p.title}</span>{g.date && <span className="block text-sm text-zinc-400">Минуле: {g.title || 'заняття видалено'}, {dayText(g.date)}{g.note ? `. ${g.note}` : ''}</span>}</span><span className="shrink-0 text-sm text-zinc-300">{total(p)} хв</span></button></li>)}</ul></section>
      )}
      <h3 className="px-1 pt-2 text-lg font-bold">Уся програма</h3>
      <div className="flex gap-2 overflow-x-auto scrollbar-hide">{Object.entries(data.ages as Record<string, any>).map(([k, a]) => <button key={k} type="button" aria-pressed={band === k} onClick={() => setAge(k)} className={chip(band === k)}>{a.label}</button>)}</div>
      {plans.length === 0 ? <Empty>{owner ? 'Занять для цього віку немає.' : 'Головний тренер ще не затвердив заняття для цього віку.'}</Empty> : <ol className={`${box} divide-y divide-white/10`}>{weeks.map((w) => <li key={w.n} className="flex gap-4 px-5 py-4"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-black ${w.n === data.week ? 'bg-[#C8102E]' : 'bg-white/10'}`}>{w.n}</span><div className="min-w-0 flex-1"><p className="font-bold">{w.days[0].title}</p><p className="text-sm text-zinc-400">{w.days[0].goal}</p><div className="mt-2.5 grid max-w-sm grid-cols-3 gap-1.5">{w.days.map((p: any) => <button key={p.id} type="button" onClick={() => setOpen(p)} aria-label={`${data.days[p.day]}, ${p.title}${p.approved ? '' : ', чернетка'}`} className={`min-h-11 rounded-full border px-1 text-sm font-semibold ${p.approved ? 'border-white/25' : 'border-dashed border-amber-400 text-amber-200'}`}>{data.days[p.day]}</button>)}</div></div></li>)}{own.map((p: any) => <li key={p.id}><button type="button" onClick={() => setOpen(p)} className="flex min-h-16 w-full items-center justify-between gap-4 px-5 py-3 text-left"><span className="min-w-0"><span className="block font-bold">{p.title}</span><span className="block text-sm text-zinc-400">{p.goal || 'Своє заняття'}</span></span>{!p.approved && <span className="shrink-0 text-sm font-semibold text-amber-200">Чернетка</span>}</button></li>)}</ol>}
      {owner && <div className="flex flex-wrap gap-2">{drafts > 0 && drafts < allDrafts && <button type="button" disabled={busy} onClick={() => approveAll(band, drafts)} className="min-h-12 rounded-2xl bg-white px-5 font-bold text-black disabled:opacity-50">Затвердити {data.ages[band].label}: {drafts}</button>}<button type="button" onClick={() => setEdit({ age: band, title: '', goal: '', blocks: [{ minutes: 5, title: 'Початок', text: '' }] })} className={ghost}><Plus size={18} />Своє заняття</button></div>}
      {open && !log && (
        <Sheet title={open.title} text={[place(open), `${total(open)} хв`].join(', ')} onClose={() => setOpen(null)}>
          {open.week && <p className="mb-4 rounded-2xl bg-[#C8102E] px-5 py-4 text-xl font-black leading-snug">{open.goal}</p>}
          {!open.week && open.goal && <p className="mb-4 text-zinc-300">{open.goal}</p>}
          {open.group?.kata && <p className="mb-4 border-l-2 border-amber-400 pl-4 text-zinc-200">Група займається двічі на тиждень, тож ката середи поділіть між цими заняттями. {open.group.kata}</p>}
          <ol className="space-y-3">{open.blocks.map((b: any, i: number) => <li key={i} className={`${box} p-4`}><div className="flex items-baseline justify-between gap-3"><h4 className="font-bold">{b.title}</h4><span className="shrink-0 text-sm font-semibold text-zinc-300">{b.minutes} хв</span></div><p className="mt-1.5 whitespace-pre-line leading-relaxed text-zinc-200">{b.text}</p></li>)}</ol>
          <div className="mt-5 grid gap-2">
            {(open.approved || owner) && data.groups.length > 0 && <button type="button" onClick={() => setLog({ plan_id: open.id, group_id: open.group?.group_id || data.groups.find((g: any) => g.age === open.age)?.group_id || data.groups[0].group_id, date: data.today, note: '' })} className={open.approved ? red : ghost}>Заняття проведено</button>}
            {owner && <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => approve(open, !open.approved)} className={open.approved ? ghost : 'min-h-12 rounded-2xl bg-white px-5 font-bold text-black'}>{open.approved ? 'Зняти з показу' : 'Затвердити'}</button><button type="button" onClick={() => setEdit(open)} className={ghost}><Pencil size={17} />Змінити</button></div>}
            {owner && <button type="button" onClick={async () => { if (window.confirm(`Видалити заняття «${open.title}» назавжди?`) && await sendAdmin('DELETE', `/api/admin/lesson-plans/${open.id}`)) { setOpen(null); load(); } }} className="min-h-11 font-semibold text-zinc-400">Видалити заняття</button>}
          </div>
        </Sheet>
      )}
      {log && (
        <Sheet title="Заняття проведено" text={open?.title} onClose={() => setLog(null)}>
          <label className={label}>Група<select className={field} value={log.group_id} onChange={(e) => setLog({ ...log, group_id: e.target.value })}>{data.groups.map((g: any) => <option key={g.group_id} value={g.group_id}>{g.name}</option>)}</select></label>
          <label className={`${label} mt-4`}>Коли<input type="date" max={data.today} className={field} value={log.date} onChange={(e) => setLog({ ...log, date: e.target.value })} /></label>
          <label className={`${label} mt-4`}>Що повторити наступного разу<textarea rows={3} maxLength={1000} className={`${field} h-auto py-3`} value={log.note} onChange={(e) => setLog({ ...log, note: e.target.value })} /></label>
          <button type="button" disabled={busy} onClick={saveLog} className={`${red} mt-5 w-full`}>Записати</button>
        </Sheet>
      )}
    </>
  );
};
