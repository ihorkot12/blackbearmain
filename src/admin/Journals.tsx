import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Phone, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { plural } from './RatingScreen';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` });
const when = (iso: string) => new Date(iso).toLocaleString('uk-UA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const box = 'overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50';
const chip = (on: boolean) => `min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold ${on ? 'border-white bg-white text-black' : 'border-white/15 text-zinc-300'}`;
const Head = ({ title, text }: { title: string; text: string }) => <header><h2 className="text-3xl font-black tracking-tight lg:text-4xl">{title}</h2><p className="mt-1 text-zinc-400">{text}</p></header>;
const useList = (url: string) => {
  const [items, setItems] = useState<any[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => { setFailed(false); fetch(url, { headers: headers() }).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => setItems(Array.isArray(d) ? d : [])).catch(() => setFailed(true)); }, [url]);
  useEffect(load, [load]);
  return { items, failed, load, setItems };
};
const State = ({ items, failed, load, empty }: { items: any[] | null; failed: boolean; load: () => void; empty: string }) => failed
  ? <div className="rounded-3xl border border-white/10 p-8 text-center"><p>Не завантажилось</p><button type="button" onClick={load} className="mt-4 h-12 rounded-2xl bg-white px-6 font-bold text-black">Спробувати ще раз</button></div>
  : !items ? <div className="flex h-60 items-center justify-center"><RefreshCw className="animate-spin text-red-600" size={34} /></div>
  : items.length === 0 ? <p className="rounded-3xl border border-white/10 px-5 py-8 text-center text-zinc-400">{empty}</p> : null;
const clear = async (what: string, question: string, done: () => void) => {
  if (!window.confirm(`${question} 30 днів це можна повернути з кошика.`)) return;
  const res = await fetch(`/api/admin/clear/${what}`, { method: 'DELETE', headers: headers() }).catch(() => null);
  const data = await res?.json().catch(() => ({}));
  if (res?.ok) { toast.success(`Перенесено в кошик: ${data.deleted}`); done(); } else toast.error(data?.error || 'Не вдалося очистити');
};

// ---------- Нові реєстрації ----------
export const Registrations = ({ onEdit }: { onEdit: (id: number) => void }) => {
  const { items, failed, load } = useList('/api/participants');
  const groups = useList('/api/groups').items || [];
  const [chosen, setChosen] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(0);
  const fresh = items ? items.filter((p) => p.status === 'new') : null;

  const accept = async (p: any) => {
    const group = chosen[p.id] ?? String(p.group_id || '');
    if (!group) { toast.error('Оберіть групу: без неї учня не побачить тренер'); return; }
    setBusy(p.id);
    const res = await fetch(`/api/participants/${p.id}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ status: 'active', group_id: Number(group) }) }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    setBusy(0);
    if (res?.ok) { toast.success(`${p.name}: прийнято`); load(); } else toast.error(data?.error || 'Немає звʼязку. Не збережено');
  };
  const reject = async (p: any) => {
    if (!window.confirm(`Видалити анкету: ${p.name}? 30 днів її можна повернути з кошика.`)) return;
    const res = await fetch(`/api/participants/${p.id}`, { method: 'DELETE', headers: headers() }).catch(() => null);
    if (res?.ok) { toast.success('Анкета в кошику'); load(); } else toast.error('Не вдалося видалити');
  };

  return (
    <div className="space-y-5 pb-10">
      <Head title="Нові реєстрації" text="Анкети із сайту. Перевірте групу і прийміть учня." />
      <State items={fresh} failed={failed} load={load} empty="Нових анкет немає" />
      <ul className="grid gap-3 lg:grid-cols-2">
        {(fresh || []).map((p) => {
          const phone = p.parent_phone || p.phone;
          return (
            <li key={p.id} className="rounded-3xl border border-white/10 bg-zinc-900/50 p-5">
              <div className="flex items-start gap-3">
                <button type="button" onClick={() => onEdit(p.id)} className="min-w-0 flex-1 text-left"><span className="block text-lg font-bold">{p.name}</span><span className="block text-sm text-zinc-400">{[p.age && plural(Number(p.age), 'рік', 'роки', 'років'), p.parent_name && p.parent_name !== p.name && p.parent_name, phone].filter(Boolean).join(', ')}</span><span className="mt-1 inline-block text-sm font-semibold text-zinc-300 underline underline-offset-4">Уся анкета</span></button>
                {phone && <a href={`tel:${String(phone).replace(/[^\d+]/g, '')}`} aria-label={`Подзвонити: ${p.name}`} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15"><Phone size={19} /></a>}
              </div>
              <label className="mt-4 block text-sm font-semibold text-zinc-300">Група<select value={chosen[p.id] ?? String(p.group_id || '')} onChange={(e) => setChosen({ ...chosen, [p.id]: e.target.value })} className="mt-2 h-12 w-full rounded-2xl border border-white/15 bg-black px-4 text-base text-white"><option value="">Оберіть групу</option>{groups.map((g: any) => <option key={g.id} value={String(g.id)}>{g.name}</option>)}</select></label>
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={busy === p.id} onClick={() => accept(p)} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-white font-bold text-black disabled:opacity-50"><Check size={18} />Прийняти</button>
                <button type="button" onClick={() => reject(p)} aria-label={`Видалити анкету: ${p.name}`} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 text-zinc-400"><Trash2 size={18} /></button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

// ---------- Сповіщення ----------
const KIND: Record<string, string> = { attendance: 'Відвідування', absence: 'Пропуск', payment: 'Оплата', announcement: 'Оголошення', message: 'Повідомлення', achievement: 'Досягнення', event: 'Подія', homework: 'Домашнє', health: 'Медогляд', reminder: 'Нагадування' };
export const Notifications = () => {
  const { items, failed, load } = useList('/api/notifications');
  const [kind, setKind] = useState('');
  const [open, setOpen] = useState('');
  // Одне оголошення всім батькам показуємо одним рядком.
  const packs = useMemo(() => {
    const map = new Map<string, any>();
    for (const n of items || []) {
      const key = `${n.type}|${n.message}|${String(n.created_at).slice(0, 13)}`;
      const pack = map.get(key) || { key, type: n.type, message: n.message, created_at: n.created_at, people: [], read: 0 };
      pack.people.push(n.participant_name);
      if (n.is_read) pack.read += 1;
      map.set(key, pack);
    }
    return [...map.values()];
  }, [items]);
  const kinds = [...new Set(packs.map((p) => p.type))];
  const shown = packs.filter((p) => !kind || p.type === kind);
  return (
    <div className="space-y-5 pb-10">
      <Head title="Сповіщення" text="Що отримали батьки в кабінеті." />
      <State items={items} failed={failed} load={load} empty="Сповіщень ще не було" />
      {kinds.length > 1 && <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"><button type="button" onClick={() => setKind('')} aria-pressed={!kind} className={chip(!kind)}>Усі</button>{kinds.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>{KIND[k] || 'Інше'}</button>)}</div>}
      {shown.length > 0 && (
        <ul className={`${box} divide-y divide-white/10`}>
          {shown.map((p) => (
            <li key={p.key} className="px-5 py-4">
              <p className="text-sm text-zinc-400">{KIND[p.type] || 'Інше'}, {when(p.created_at)}</p>
              <p className="mt-1 leading-relaxed">{p.message}</p>
              {p.people.length === 1 ? <p className="mt-1 text-sm font-semibold text-zinc-300">{p.people[0]}{p.read ? ', прочитано' : ''}</p>
                : <button type="button" aria-expanded={open === p.key} onClick={() => setOpen(open === p.key ? '' : p.key)} className="mt-1 min-h-11 text-left text-sm font-semibold text-zinc-300 underline underline-offset-4">{plural(p.people.length, 'отримувач', 'отримувачі', 'отримувачів')}, прочитали {p.read}</button>}
              {open === p.key && <p className="text-sm text-zinc-400">{p.people.join(', ')}</p>}
            </li>
          ))}
        </ul>
      )}
      {items && items.length > 0 && <button type="button" onClick={() => clear('notifications', 'Прибрати всі сповіщення з кабінетів батьків?', load)} className="min-h-11 px-1 text-sm font-semibold text-zinc-500 hover:text-white">Очистити історію сповіщень</button>}
    </div>
  );
};

// ---------- Журнал подій ----------
const STATUS: Record<string, string> = { present: 'був', absent: 'не був', late: 'запізнився', excused: 'поважна причина' };
const human = (log: any) => String(log.action || '').replace(/: (present|absent|late|excused)\b/, (_m, s) => `: ${STATUS[s]}`).replace(/ ₴/g, ' грн').replace(/\((subscription|undefined)\)/, '').trim();
const topic = (log: any) => { const a = String(log.action || '').toLowerCase(); return /оплат|готівк|хвороб/.test(a) ? 'money' : /відвідув|відмітк|заняття/.test(a) ? 'marks' : /видален|очищен|кошик/.test(a) ? 'deleted' : /акаунт|пароль|доступ/.test(a) ? 'access' : 'other'; };
const TOPICS: Array<[string, string]> = [['', 'Усе'], ['money', 'Гроші'], ['deleted', 'Видалене'], ['access', 'Доступи'], ['marks', 'Відмітки'], ['other', 'Інше']];
export const Journal = () => {
  const { items, failed, load } = useList('/api/audit-logs?limit=400');
  const [kind, setKind] = useState('');
  const [who, setWho] = useState('');
  const people = [...new Set((items || []).map((l) => l.user_name).filter(Boolean))] as string[];
  const shown = (items || []).filter((l) => (!kind || topic(l) === kind) && (!who || l.user_name === who));
  return (
    <div className="space-y-5 pb-10">
      <Head title="Журнал подій" text="Хто і що робив у системі: гроші, відмітки, доступи, видалення." />
      <State items={items} failed={failed} load={load} empty="Подій ще немає" />
      {items && items.length > 0 && (
        <>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">{TOPICS.map(([k, n]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>{n}</button>)}</div>
          {people.length > 1 && <select aria-label="Хто" value={who} onChange={(e) => setWho(e.target.value)} className="h-12 w-full rounded-2xl border border-white/15 bg-zinc-900 px-4 text-base text-white sm:w-72"><option value="">Усі люди</option>{people.map((p) => <option key={p}>{p}</option>)}</select>}
          {shown.length === 0 && <p className="rounded-3xl border border-white/10 px-5 py-8 text-center text-zinc-400">За цим фільтром нічого немає</p>}
          {shown.length > 0 && <ul className={`${box} divide-y divide-white/10`}>{shown.map((l) => <li key={l.id} className="px-5 py-3"><p className="font-semibold">{human(l)}{l.details?.date && topic(l) === 'marks' ? <span className="font-normal text-zinc-400">, {new Date(`${String(l.details.date).slice(0, 10)}T12:00:00`).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' })}</span> : null}</p><p className="text-sm text-zinc-400">{[l.user_name, when(l.created_at)].filter(Boolean).join(', ')}</p></li>)}</ul>}
          <details className="text-sm text-zinc-400"><summary className="flex min-h-11 cursor-pointer items-center font-semibold">Очищення</summary>
            <div className="flex flex-col items-start gap-1">
              <button type="button" onClick={() => clear('audit-logs', 'Очистити журнал подій?', load)} className="min-h-11 font-semibold hover:text-white">Очистити журнал</button>
              <button type="button" onClick={() => clear('messages', 'Видалити ВСІ переписки з батьками? Вони зникнуть і в батьків.', load)} className="min-h-11 font-semibold hover:text-white">Видалити всі чати з батьками</button>
            </div>
          </details>
        </>
      )}
    </div>
  );
};
