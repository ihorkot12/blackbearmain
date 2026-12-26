import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { EventEntries } from './EventEntries';
import { EventPlan } from './EventPlan';
import { EVENT_KINDS, eventWhen } from '../../api/_shared/club-events';
import { EventDate, type ClubEvent } from '../club/ClubEvents';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` });
const field = 'mt-1.5 h-12 w-full min-w-0 rounded-xl border border-white/15 bg-black px-4 text-base text-white outline-none focus:border-white/40 [color-scheme:dark]';
const label = 'block min-w-0 text-sm font-semibold text-zinc-300';
const chip = (on: boolean) => `min-h-11 rounded-full px-4 text-sm font-semibold ${on ? 'bg-white text-black' : 'border border-white/15 text-zinc-200'}`;
const EMPTY = { id: 0, kind: 'exam', title: '', date: '', end_date: '', time: '', place: '', description: '', price_uah: '', deadline: '', group_ids: [] as number[], notified: false };

/** Події клубу: що додано тут, батьки бачать у кабінеті на головній і в розкладі. */
export const EventsManager = ({ role, initialAction, onActionComplete }: { role: string; initialAction?: string | null; onActionComplete?: () => void }) => {
  const [data, setData] = useState<{ today: string; all: boolean; groups: any[]; events: ClubEvent[] } | null>(null);
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [people, setPeople] = useState<number | null>(null);
  const [plan, setPlan] = useState<number | null>(null);
  useEffect(() => { const id = /^plan:(\d+)$/.exec(initialAction || '')?.[1]; if (id) { setPeople(null); setPlan(Number(id)); onActionComplete?.(); } }, [initialAction]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/club-events', { headers: headers() }).catch(() => null);
    const out = res?.ok ? await res.json().catch(() => null) : null;
    setFailed(!out);
    if (out) setData(out);
  }, []);
  useEffect(() => { load(); }, [load]);

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const edit = (e: ClubEvent) => {
    setNotify(false);
    setForm({ id: Number(e.id), kind: e.kind, title: e.title, date: e.date, end_date: e.end_date || '', time: e.time || '', place: e.place || '', description: e.description || '', price_uah: e.price_uah === null ? '' : String(e.price_uah), deadline: e.deadline || '', group_ids: e.group_ids || [], notified: Boolean(e.notified) });
    window.scrollTo({ top: 0 });
  };
  const send = async (url: string, method: string, body?: any) => {
    setBusy(true);
    try {
      const res = await fetch(url, { method, headers: headers(), ...(body ? { body: JSON.stringify(body) } : {}) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Не збереглося. Спробуйте ще раз');
      toast.success(`${method === 'DELETE' ? 'Подію видалено' : 'Подію збережено'}${out.told ? `, батькам написано: ${out.told}` : ''}`);
      setForm(null);
      await load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const save = (ev: any) => {
    ev.preventDefault();
    if (!form) return;
    if (data && !data.all && !form.group_ids.length) { toast.error('Оберіть групи'); return; }
    send(form.id ? `/api/admin/club-events/${form.id}` : '/api/admin/club-events', form.id ? 'PUT' : 'POST', { ...form, notify });
  };
  const remove = (e: ClubEvent) => {
    const ahead = (e.end_date || e.date) >= (data?.today || '');
    if (window.confirm(`Видалити «${e.title}»?${e.notified && ahead ? ' Батьки отримають повідомлення, що подію скасовано.' : ''}`)) send(`/api/admin/club-events/${e.id}`, 'DELETE');
  };

  if (plan !== null && people === null) return <EventPlan id={plan} onBack={() => setPlan(null)} onPeople={() => { setPeople(plan); window.scrollTo({ top: 0 }); }} />;
  if (people !== null) return <EventEntries id={people} onBack={() => setPeople(null)} />;
  if (!data) return failed
    ? <div className="rounded-3xl border border-white/10 bg-zinc-900/50 p-6"><p className="font-semibold">Події не завантажились</p><button type="button" onClick={load} className="mt-3 min-h-11 rounded-xl border border-white/15 px-5 text-sm font-semibold">Спробувати ще раз</button></div>
    : <p className="text-zinc-400">Завантажуємо</p>;

  const names = new Map(data.groups.map((g) => [Number(g.id), g.name]));
  const upcoming = data.events.filter((e) => (e.end_date || e.date) >= data.today);
  const past = data.events.filter((e) => (e.end_date || e.date) < data.today).reverse();
  const row = (e: ClubEvent) => (
    <li key={e.id} className="flex flex-wrap items-start gap-4 px-5 py-4 sm:flex-nowrap">
      <EventDate event={e} />
      <div className="min-w-0 flex-1">
        <div className="text-lg font-bold leading-snug">{e.title}</div>
        <div className="text-sm text-zinc-300">{e.label}, {eventWhen(e)}</div>
        {e.place && <div className="text-sm text-zinc-400">{e.place}</div>}
        <div className="text-sm text-zinc-400">{e.url ? 'Налаштовується в розділі SHIN GI' : `${e.group_ids?.length ? e.group_ids.map((id) => names.get(id) || 'інша група').join(', ') : 'Увесь клуб'}${e.notified ? '. Батькам написано' : ''}`}</div>
      </div>
      {!e.url && <div className={`order-last grid w-full gap-2 sm:order-none sm:flex sm:w-auto ${role === 'coach' ? '' : 'grid-cols-2'}`}><button type="button" onClick={() => { setPeople(Number(e.id)); window.scrollTo({ top: 0 }); }} className="min-h-11 rounded-xl bg-white px-4 font-bold text-black">Учасники</button>{role !== 'coach' && <button type="button" onClick={() => { setPlan(Number(e.id)); window.scrollTo({ top: 0 }); }} className="min-h-11 rounded-xl border border-white/25 px-4 font-bold">Підготовка</button>}</div>}
      {e.editable && (
        <div className="flex shrink-0 gap-2">
          <button type="button" aria-label={`Змінити: ${e.title}`} onClick={() => edit(e)} className="grid h-11 w-11 place-items-center rounded-xl border border-white/15"><Pencil size={17} /></button>
          <button type="button" aria-label={`Видалити: ${e.title}`} disabled={busy} onClick={() => remove(e)} className="grid h-11 w-11 place-items-center rounded-xl border border-white/15 disabled:opacity-50"><Trash2 size={17} /></button>
        </div>
      )}
    </li>
  );
  const list = 'divide-y divide-white/10 overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50';

  return (
    <div className="max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight lg:text-4xl">Події</h2>
          <p className="mt-1 text-zinc-400">Атестації, турніри, табори й свята. Батьки бачать їх у кабінеті.</p>
        </div>
        {!form && <button type="button" onClick={() => { setNotify(true); setForm({ ...EMPTY, group_ids: [] }); }} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#C8102E] px-6 font-bold sm:w-auto"><Plus size={19} />Додати подію</button>}
      </header>

      {form && (
        <form onSubmit={save} className="space-y-5 rounded-3xl border border-white/15 bg-zinc-900/60 p-5 lg:p-6">
          <h3 className="text-xl font-bold">{form.id ? 'Змінити подію' : 'Нова подія'}</h3>
          <div className="flex flex-wrap gap-2">{Object.entries(EVENT_KINDS).map(([k, v]) => <button key={k} type="button" aria-pressed={form.kind === k} onClick={() => set({ kind: k })} className={chip(form.kind === k)}>{v}</button>)}</div>
          <label className={label}>Назва<input required minLength={3} maxLength={120} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Зимова атестація на пояси" className={field} /></label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className={label}>Дата<input required type="date" min={form.id ? undefined : data.today} value={form.date} onChange={(e) => set({ date: e.target.value })} className={field} /></label>
            <label className={label}>Початок<input type="time" value={form.time} onChange={(e) => set({ time: e.target.value })} className={field} /></label>
            <label className={label}>Останній день, якщо кілька<input type="date" min={form.date || data.today} value={form.end_date} onChange={(e) => set({ end_date: e.target.value })} className={field} /></label>
          </div>
          <label className={label}>Де<input maxLength={160} value={form.place} onChange={(e) => set({ place: e.target.value })} className={field} /></label>
          <label className={label}>Що треба знати батькам<textarea rows={4} maxLength={1500} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Що взяти, коли прийти, хто допущений" className={`${field} h-auto py-3`} /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={label}>Внесок, грн<input inputMode="numeric" value={form.price_uah} onChange={(e) => set({ price_uah: e.target.value.replace(/\D/g, '') })} className={field} /></label>
            <label className={label}>Записатися до<input type="date" max={form.date || undefined} value={form.deadline} onChange={(e) => set({ deadline: e.target.value })} className={field} /></label>
          </div>
          <div>
            <p className={label}>Для кого</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {data.all && <button type="button" aria-pressed={!form.group_ids.length} onClick={() => set({ group_ids: [] })} className={chip(!form.group_ids.length)}>Увесь клуб</button>}
              {data.groups.map((g) => { const on = form.group_ids.includes(Number(g.id)); return <button key={g.id} type="button" aria-pressed={on} onClick={() => set({ group_ids: on ? form.group_ids.filter((x) => x !== Number(g.id)) : [...form.group_ids, Number(g.id)] })} className={chip(on)}>{g.name}</button>; })}
            </div>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-[15px] font-semibold"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-5 w-5 accent-[#C8102E]" />{form.id && form.notified ? 'Написати батькам про зміни' : 'Написати батькам одразу'}</label>
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => setForm(null)} className="min-h-12 rounded-2xl border border-white/15 font-semibold">Скасувати</button>
            <button type="submit" disabled={busy} className="min-h-12 rounded-2xl bg-white font-bold text-black disabled:opacity-50">{busy ? 'Зберігаємо' : notify ? 'Зберегти й написати' : 'Зберегти'}</button>
          </div>
        </form>
      )}

      {upcoming.length ? <ul className={list}>{upcoming.map(row)}</ul> : !form && <p className="rounded-3xl border border-white/10 bg-zinc-900/50 px-5 py-6 text-zinc-400">Попереду подій немає. Додайте першу, і батьки побачать її в кабінеті.</p>}
      {past.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-semibold text-zinc-300">Минулі: {past.length}</summary>
          <ul className={`${list} mt-2`}>{past.map(row)}</ul>
        </details>
      )}
    </div>
  );
};
