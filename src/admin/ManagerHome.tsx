import { useMemo, useState } from 'react';
import { CalendarX, ChevronRight, MessageSquare, Phone, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { plural } from './RatingScreen';
import { CoachRequestsPanel } from './CoachRequests';
import { TrainingCancelled } from './TrainingCancelled';
import { scheduleMatchesGroup } from './scheduleMatch';
import { Loading, Sheet, Title, box, dayText, field, label, red, sendAdmin, useAdmin } from './ui';

type Open = (tab: string, action?: string) => void;
const tel = (v: any) => String(v || '').replace(/[^\d+]/g, '');
const round = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/15';
const Block = ({ title, more, onMore, children }: { title: string; more?: string; onMore?: () => void; children: any }) => (
  <section><div className="mb-1 flex min-h-11 items-center justify-between gap-3 px-1"><h3 className="text-lg font-bold">{title}</h3>{more && <button type="button" onClick={onMore} className="min-h-11 text-sm font-semibold text-zinc-300">{more}</button>}</div>{children}</section>
);

/** Нове звернення з Direct або дзвінка: воно одразу стає заявкою. */
export const NewContact = ({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) => {
  const [form, setForm] = useState<any>({ name: '', phone: '', age_group: '', next_date: '', note: '', from: 'direct' });
  const [busy, setBusy] = useState(false);
  const set = (patch: any) => setForm((f: any) => ({ ...f, ...patch }));
  const save = async (e: any) => {
    e.preventDefault(); setBusy(true);
    const out = await sendAdmin('POST', '/api/admin/manager/leads', form); setBusy(false);
    if (out) { toast.success(form.next_date ? `Пробне ${dayText(form.next_date)}` : 'Заявку записано'); onSaved(); onClose(); }
  };
  return (
    <Sheet title="Нове звернення" text="Запишіть одразу, щоб не загубилось у листуванні." onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">{[['direct', 'Instagram Direct'], ['call', 'Дзвінок']].map(([k, name]) => <button key={k} type="button" aria-pressed={form.from === k} onClick={() => set({ from: k })} className={`min-h-12 rounded-2xl font-semibold ${form.from === k ? 'bg-white text-black' : 'border border-white/15'}`}>{name}</button>)}</div>
        <label className={label}>Ім'я<input required maxLength={120} className={field} value={form.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label className={label}>Телефон або нік<input required maxLength={60} className={field} value={form.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
        <label className={label}>Вік дитини<input maxLength={60} className={field} value={form.age_group} onChange={(e) => set({ age_group: e.target.value })} /></label>
        <label className={label}>Коли пробне, якщо домовились<input type="date" className={field} value={form.next_date} onChange={(e) => set({ next_date: e.target.value })} /></label>
        <label className={label}>Про що питали<textarea rows={3} maxLength={1000} className={`${field} h-auto py-3`} value={form.note} onChange={(e) => set({ note: e.target.value })} /></label>
        <button disabled={busy} className={`${red} w-full`}>Записати</button>
      </form>
    </Sheet>
  );
};

/** Головна менеджера: кому дзвонити, що сьогодні в залі, що готувати далі. */
export const ManagerHome = ({ onOpen }: { onOpen: Open }) => {
  const { data, failed, load } = useAdmin('/api/admin/manager/home');
  const [adding, setAdding] = useState(false);
  const [group, setGroup] = useState<any>(null);
  const agenda = useMemo(() => {
    if (!data) return [];
    const items: Array<{ date: string; kind: string; title: string; text: string; open: () => void }> = [
      ...data.events.filter((e: any) => e.date >= data.today).map((e: any) => ({ date: e.date, kind: e.label, title: e.title, text: [`записано ${e.going}${e.seats ? ` з ${e.seats}` : ''}`, e.steps ? `готово ${e.ready} з ${e.steps}` : ''].filter(Boolean).join(', '), open: () => onOpen('events', `plan:${e.id}`) })),
      ...data.trials.map((l: any) => ({ date: l.next_date, kind: 'Пробне', title: l.name, text: [l.age_group, l.phone].filter(Boolean).join(', '), open: () => onOpen('leads') })),
      ...data.steps.filter((s: any) => s.due_date > data.today).map((s: any) => ({ date: s.due_date, kind: 'Підготовка', title: s.title, text: s.event, open: () => onOpen('events', `plan:${s.event_id}`) })),
      ...data.posts.filter((p: any) => p.date > data.today && p.status !== 'published').map((p: any) => ({ date: p.date, kind: 'Instagram', title: p.title, text: STATE[p.status], open: () => onOpen('smm') })),
      ...data.birthdays.map((b: any) => ({ date: b.date, kind: 'Іменинник', title: b.name, text: [`${plural(b.turns, 'рік', 'роки', 'років')}`, b.group_name, b.photo ? '' : 'без фото в соцмережах'].filter(Boolean).join(', '), open: () => onOpen('kids', `open:${b.id}`) })),
    ];
    const last = new Date(new Date(`${data.today}T12:00:00`).getTime() + 14 * 86400000).toISOString().slice(0, 10);
    const days = new Map<string, typeof items>();
    items.filter((i) => i.date <= last).sort((a, b) => a.date.localeCompare(b.date)).forEach((i) => days.set(i.date, [...(days.get(i.date) || []), i]));
    return [...days.entries()];
  }, [data, onOpen]);
  if (!data) return <div className="space-y-5"><Title>Головна</Title><Loading failed={failed} load={load} /></div>;

  const lessons = data.groups.flatMap((g: any) => data.schedule.filter((e: any) => scheduleMatchesGroup(e, g)).map((e: any) => ({ g, e }))).sort((a: any, b: any) => String(a.e.start_time || '').padStart(5, '0').localeCompare(String(b.e.start_time || '').padStart(5, '0')));
  const late = data.steps.filter((s: any) => s.due_date <= data.today);
  const posts = data.posts.filter((p: any) => p.status !== 'published' && p.date <= data.today);
  const free = data.groups.filter((g: any) => Number(g.capacity) > 0 && g.total < Number(g.capacity));
  const work = [
    { n: data.calls.length, title: 'Подзвонити', text: data.calls.slice(0, 3).map((l: any) => l.name).join(', '), open: () => onOpen('leads') },
    { n: data.waiting_count, title: 'Батьки чекають відповіді', text: 'Чати кабінету', open: () => onOpen('parent_messages') },
    { n: data.tasks.length, title: 'Мої завдання', text: data.tasks.slice(0, 2).map((t: any) => t.title).join('; '), open: () => onOpen('team', 'tasks') },
    { n: posts.length, title: 'Вийти в Instagram', text: posts.slice(0, 2).map((p: any) => `${p.title}: ${STATE[p.status].toLowerCase()}`).join('; '), open: () => onOpen('smm') },
    { n: late.length, title: 'Підготовка подій', text: late.slice(0, 2).map((s: any) => s.title).join('; '), open: () => onOpen('events', `plan:${late[0].event_id}`) },
    { n: data.away, title: 'Не ходять понад два тижні', text: 'Подзвонити або заморозити', open: () => onOpen('kids', 'away') },
    { n: data.unpaid, title: 'Не оплатили місяць', text: 'Кому нагадати', open: () => onOpen('kids', 'unpaid') },
  ].filter((w) => w.n > 0);
  return (
    <div className="max-w-5xl space-y-8 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4"><Title text={dayText(data.today, true)}>Головна</Title><button type="button" onClick={() => setAdding(true)} className={`${red} w-full sm:w-auto`}><Plus size={19} />Нове звернення</button></div>

      <CoachRequestsPanel onChanged={load} />

      <Block title="Зробити сьогодні">{work.length === 0 ? <p className={`${box} px-5 py-5 text-zinc-300`}>На сьогодні все закрито.</p> : <ul className={`${box} divide-y divide-white/10 overflow-hidden`}>{work.map((w) => <li key={w.title}><button type="button" onClick={w.open} className="flex min-h-16 w-full items-center gap-4 px-5 py-3 text-left"><span className="flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full bg-[#C8102E] px-2 font-black">{w.n}</span><span className="min-w-0 flex-1"><span className="block font-bold">{w.title}</span><span className="block truncate text-sm text-zinc-400">{w.text}</span></span><ChevronRight size={18} className="shrink-0 text-zinc-500" /></button></li>)}</ul>}</Block>

      <div className="grid gap-8 lg:grid-cols-2">
        <Block title="Сьогодні в залі">{lessons.length === 0 ? <p className={`${box} px-5 py-5 text-zinc-400`}>Занять за розкладом немає.</p> : <ul className={`${box} divide-y divide-white/10`}>{lessons.map(({ g, e }: any) => <li key={`${g.id}-${e.id}`} className="flex items-center gap-4 px-5 py-3"><span className="w-14 shrink-0 text-lg font-bold tabular-nums">{e.start_time}</span><span className="min-w-0 flex-1"><span className={`block font-bold ${g.cancelled ? 'text-zinc-400 line-through' : ''}`}>{g.name}</span><span className="block text-sm text-zinc-400">{[g.substitute ? `${g.substitute}, заміна` : g.coach || 'тренера немає', e.location_name, plural(g.total, 'учень', 'учні', 'учнів')].filter(Boolean).join(', ')}</span></span><button type="button" onClick={() => setGroup(g)} aria-label={`${g.name}: ${g.cancelled ? 'заняття скасовано' : 'скасувати заняття'}`} className={round}><CalendarX size={18} className={g.cancelled ? 'text-amber-300' : ''} /></button></li>)}</ul>}</Block>

        <Block title="Пропустили двічі й більше" more={data.missed.length > 5 ? `Усі ${data.missed.length}` : undefined} onMore={() => onOpen('kids', 'missed')}>{data.missed.length === 0 ? <p className={`${box} px-5 py-5 text-zinc-400`}>За відмітками таких немає.</p> : <ul className={`${box} divide-y divide-white/10`}>{data.missed.slice(0, 5).map((k: any) => <li key={k.id} className="flex items-center gap-3 px-5 py-3"><button type="button" onClick={() => onOpen('kids', `open:${k.id}`)} className="min-h-12 min-w-0 flex-1 text-left"><span className="block truncate font-bold">{k.name}</span><span className="block truncate text-sm text-zinc-400">{[k.group_name, `${plural(k.missed, 'пропуск', 'пропуски', 'пропусків')} поспіль`].filter(Boolean).join(', ')}</span></button>{k.phone && <a href={`tel:${tel(k.phone)}`} aria-label={`Подзвонити батькам: ${k.name}`} className={round}><Phone size={18} /></a>}<button type="button" onClick={() => onOpen('parent_messages', `remind_churn:${k.id}:${k.name}`)} aria-label={`Написати батькам: ${k.name}`} className={round}><MessageSquare size={18} /></button></li>)}</ul>}</Block>
      </div>

      <Block title="Найближчі два тижні">{agenda.length === 0 ? <p className={`${box} px-5 py-5 text-zinc-400`}>Попереду порожньо. Додайте подію або сплануйте публікації.</p> : <ol className={`${box} divide-y divide-white/10`}>{agenda.map(([date, items]) => <li key={date} className="px-5 py-4 sm:flex sm:gap-6"><p className="shrink-0 font-bold sm:w-40">{dayText(date, true)}</p><ul className="mt-1 min-w-0 flex-1 sm:mt-0">{items.map((i, n) => <li key={n}><button type="button" onClick={i.open} className="flex min-h-11 w-full items-baseline gap-3 py-1.5 text-left"><span className="w-28 shrink-0 text-sm text-zinc-400">{i.kind}</span><span className="min-w-0 flex-1"><span className="block font-semibold">{i.title}</span>{i.text && <span className="block text-sm text-zinc-400">{i.text}</span>}</span></button></li>)}</ul></li>)}</ol>}</Block>

      {free.length > 0 && <Block title="Куди записувати нових"><ul className={`${box} divide-y divide-white/10`}>{free.map((g: any) => <li key={g.id} className="flex min-h-14 items-center justify-between gap-4 px-5 py-2"><span className="min-w-0"><span className="block font-semibold">{g.name}</span><span className="block text-sm text-zinc-400">{g.coach || 'тренера немає'}</span></span><span className="shrink-0 font-bold">{plural(Number(g.capacity) - g.total, 'місце', 'місця', 'місць')}</span></li>)}</ul></Block>}

      {adding && <NewContact onClose={() => setAdding(false)} onSaved={load} />}
      {group && <Sheet title={group.name} text="Немає світла, тривога чи захворів тренер: день нікому не стане пропуском." onClose={() => setGroup(null)}><TrainingCancelled groupId={group.id} date={data.today} total={group.total} marked={0} onChanged={load}>{null}</TrainingCancelled></Sheet>}
    </div>
  );
};
const STATE: Record<string, string> = { idea: 'Ідея', work: 'Робимо', review: 'На перевірці', approved: 'Затверджено', published: 'Вийшло' };
