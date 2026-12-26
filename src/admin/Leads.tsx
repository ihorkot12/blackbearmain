import { useCallback, useEffect, useMemo, useState } from 'react';
import { Phone, Plus, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import { AccessDialog } from './StudentCard';
import { toDateInputValue } from './scheduleMatch';
import { Funnel } from './Funnel';
import { NewContact } from './ManagerHome';
import { sendAdmin, useAdmin } from './ui';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` });
const STATES: Array<[string, string, string]> = [
  ['new', 'Нова', 'bg-[#C8102E] text-white'], ['contacted', 'Подзвонили', 'bg-white/15 text-white'], ['trial', 'Пробне', 'bg-amber-400 text-black'],
  ['waiting', 'Черга', 'bg-sky-600 text-white'], ['converted', 'Учень', 'bg-emerald-600 text-white'], ['rejected', 'Відмова', 'bg-white/10 text-zinc-400'],
];
const stateOf = (lead: any) => (lead.status === 'lost' ? 'rejected' : STATES.some(([k]) => k === lead.status) ? lead.status : 'new');
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' });
const from = (lead: any) => {
  if (lead.referrer) return `порадила родина: ${lead.referrer}`;
  const s = String(lead.source || '').toLowerCase();
  if (s.includes('direct')) return 'Instagram Direct';
  if (s === 'дзвінок') return 'дзвінок';
  if (s.includes('meta')) return 'реклама Instagram і Facebook';
  if (lead.utm_campaign) return `реклама: ${lead.utm_campaign}`;
  return 'сайт';
};
const field = 'mt-2 h-14 w-full rounded-2xl border border-white/15 bg-black px-4 text-base text-white outline-none focus:border-white/50';

const when = (iso: string) => new Date(iso).toLocaleString('uk-UA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Що було з цією людиною: підсумок дзвінка одним дотиком і вся історія. */
const History = ({ lead, onSaved }: { lead: any; onSaved: (lead: any) => void }) => {
  const { data, load } = useAdmin(`/api/leads/${lead.id}/log`);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) load(); }, [lead.status]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return null;
  const done = async (kind: string) => {
    setBusy(true); const out = await sendAdmin('POST', `/api/leads/${lead.id}/contact`, { kind, note }); setBusy(false);
    if (out) { setNote(''); onSaved(out.lead); toast.success(data.contacts[kind], { id: 'lead' }); load(); }
  };
  const trial = stateOf(lead) === 'trial';
  const row = (x: any) => <li key={x.id}><p className="font-semibold">{x.title}</p>{x.note && <p className="text-zinc-200">{x.note}</p>}<p className="text-sm text-zinc-400">{[when(x.created_at), x.by_name].filter(Boolean).join(', ')}</p></li>;
  return (
    <section className="mt-6">
      <p className="text-sm font-semibold text-zinc-300">Чим закінчилась розмова</p>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} aria-label="Про що домовились" placeholder="Про що домовились" className={`${field} h-auto py-3`} />
      <div className="mt-2 flex flex-wrap gap-2">{Object.entries(data.contacts as Record<string, string>).filter(([k]) => trial || !['came', 'missed'].includes(k)).map(([k, name]) => <button key={k} type="button" disabled={busy} onClick={() => done(k)} className="min-h-12 rounded-full border border-white/15 px-4 font-semibold disabled:opacity-50">{name}</button>)}</div>
      {data.log.length > 0 && <ol className="mt-4 space-y-2.5 border-l border-white/15 pl-4">{data.log.slice(0, 2).map(row)}</ol>}
      {data.log.length > 2 && <details className="mt-1"><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-zinc-300">Уся історія: {data.log.length}</summary><ol className="space-y-2.5 border-l border-white/15 pl-4">{data.log.slice(2).map(row)}</ol></details>}
    </section>
  );
};
const REFUSALS = ['Дорого', 'Далеко', 'Незручний час', 'Обрали іншу секцію', 'Дитина не захотіла', 'Не виходить на звʼязок', 'Інше'];

/** Заявки: кому дзвонити сьогодні, що домовились, і одним дотиком з заявки в учня. */
export const Leads = ({ manager = false }: { manager?: boolean }) => {
  const [leads, setLeads] = useState<any[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [coaches, setCoaches] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [filter, setFilter] = useState('work');
  const [open, setOpen] = useState<any>(null);
  const [child, setChild] = useState<any>(null);
  const [access, setAccess] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const today = toDateInputValue();
  const [view, setView] = useState<'list' | 'funnel'>('list');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const get = (u: string) => fetch(u, { headers: headers() }).then((r) => (r.ok ? r.json() : Promise.reject()));
    try {
      setLeads(await get('/api/leads'));
      setCoaches(await get('/api/coaches').catch(() => []));
      setGroups(await get('/api/groups').catch(() => []));
    } catch { setFailed(true); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async (lead: any, patch: any, done?: string) => {
    const res = await fetch(`/api/leads/${lead.id}`, { method: 'PUT', headers: headers(), body: JSON.stringify(patch) }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    if (!res?.ok) { toast.error(data?.error || 'Немає звʼязку. Не збережено'); return false; }
    setLeads((list) => (list || []).map((l) => (l.id === lead.id ? { ...l, ...data.lead } : l)));
    setOpen((o: any) => (o?.id === lead.id ? { ...o, ...data.lead } : o));
    if (done) toast.success(done, { id: 'lead' });
    return true;
  };
  const remove = async (lead: any) => {
    if (!window.confirm(`Видалити заявку: ${lead.name}? 30 днів її можна повернути з кошика.`)) return;
    const res = await fetch(`/api/leads/${lead.id}`, { method: 'DELETE', headers: headers() }).catch(() => null);
    if (!res?.ok) { toast.error('Не вдалося видалити'); return; }
    setOpen(null);
    toast.success('Заявка в кошику');
    load();
  };
  const removeAll = async () => {
    if (!window.confirm(`Видалити всі заявки (${leads?.length})? 30 днів їх можна повернути з кошика.`)) return;
    const res = await fetch('/api/leads/delete-all', { method: 'DELETE', headers: headers() }).catch(() => null);
    if (res?.ok) { toast.success('Заявки в кошику'); load(); } else toast.error('Не вдалося видалити');
  };
  const makeStudent = async (force = false) => {
    if (!child.name.trim() || !child.group_id) { toast.error('Вкажіть імʼя учня і групу'); return; }
    setBusy(true);
    const res = await fetch('/api/participants', {
      method: 'POST', headers: headers(),
      body: JSON.stringify({ name: child.name.trim(), age: child.age, group_id: child.group_id, member_type: child.adult ? 'adult' : 'child', parent_name: child.adult ? child.name.trim() : open.name, phone: open.phone, parent_phone: open.phone, status: 'active', payment_status: 'unpaid', force }),
    }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    setBusy(false);
    if (data?.duplicate && !force) { if (window.confirm(`${data.error}. Додати ще одного?`)) await makeStudent(true); return; }
    if (!res?.ok) { toast.error(data?.error || 'Немає звʼязку. Учня не додано'); return; }
    await save(open, { status: 'converted', converted_participant_id: data.id, next_date: null });
    setAccess({ login: data.parent_login, password: data.parent_password, name: child.name.trim() });
    setChild(null);
    setOpen(null);
  };

  const counts = useMemo(() => (leads || []).reduce((c: any, l) => { const s = stateOf(l); c[s] = (c[s] || 0) + 1; return c; }, {}), [leads]);
  const shown = useMemo(() => {
    const list = (leads || []).filter((l) => (filter === 'all' ? true : filter === 'work' ? ['new', 'contacted', 'trial'].includes(stateOf(l)) : stateOf(l) === filter));
    // Спершу ті, кому обіцяли подзвонити сьогодні або раніше, далі нові, далі решта за датою.
    const rank = (l: any) => (l.next_date && l.next_date <= today ? 0 : stateOf(l) === 'new' ? 1 : 2);
    return filter === 'work' ? [...list].sort((a, b) => rank(a) - rank(b) || String(b.created_at).localeCompare(String(a.created_at))) : list;
  }, [leads, filter, today]);
  const tabs: Array<[string, string, number]> = [['work', 'В роботі', (counts.new || 0) + (counts.contacted || 0) + (counts.trial || 0)], ...STATES.map(([k, n]) => [k, n, counts[k] || 0] as [string, string, number]), ['all', 'Усі', leads?.length || 0]];

  return (
    <div className="space-y-5 pb-10">
      <header className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-3xl font-black tracking-tight lg:text-4xl">Заявки</h2><p className="mt-1 text-zinc-400">{view === 'list' ? 'Зверху ті, кому дзвонити зараз.' : 'Де губимо людей між заявкою і першою оплатою.'}</p></div><button type="button" onClick={() => setAdding(true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#C8102E] px-6 font-bold sm:w-auto"><Plus size={19} />Нове звернення</button></header>
      <div className="grid max-w-sm grid-cols-2 rounded-2xl border border-white/15 p-1">{([['list', 'Робота'], ['funnel', 'Воронка']] as const).map(([k, name]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={`min-h-11 rounded-xl font-semibold ${view === k ? 'bg-white text-black' : 'text-zinc-300'}`}>{name}</button>)}</div>
      {adding && <NewContact onClose={() => setAdding(false)} onSaved={load} />}
      {view === 'funnel' ? <Funnel /> : <>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {tabs.map(([key, name, n]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold ${filter === key ? 'border-white bg-white text-black' : 'border-white/15 text-zinc-300'}`}>{name} {n > 0 && <span className="tabular-nums opacity-70">{n}</span>}</button>)}
      </div>
      {failed && <div className="rounded-3xl border border-white/10 p-8 text-center"><p>Заявки не завантажились</p><button type="button" onClick={load} className="mt-4 h-12 rounded-2xl bg-white px-6 font-bold text-black">Спробувати ще раз</button></div>}
      {!leads && !failed && <div className="flex h-60 items-center justify-center"><RefreshCw className="animate-spin text-red-600" size={34} /></div>}
      {leads && shown.length === 0 && <p className="rounded-3xl border border-white/10 px-5 py-8 text-center text-zinc-400">{filter === 'work' ? 'Усі заявки опрацьовано' : 'Тут порожньо'}</p>}
      {shown.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {shown.map((lead) => {
            const [, label, tone] = STATES.find(([k]) => k === stateOf(lead))!;
            const due = lead.next_date && lead.next_date <= today && ['new', 'contacted', 'trial'].includes(stateOf(lead));
            return (
              <li key={lead.id} className={`flex items-center gap-2 rounded-3xl border bg-zinc-900/50 p-3 pl-5 ${due ? 'border-amber-400/60' : 'border-white/10'}`}>
                <button type="button" onClick={() => { setOpen(lead); setChild(null); }} className="min-w-0 flex-1 py-1 text-left">
                  <span className="flex items-center gap-2"><span className="truncate text-lg font-bold">{lead.name}</span><span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${tone}`}>{label}</span></span>
                  <span className="mt-0.5 block text-sm text-zinc-400">{[day(lead.created_at), lead.age_group, lead.location, from(lead)].filter(Boolean).join(', ')}</span>
                  {stateOf(lead) === 'waiting' && <span className="mt-0.5 block text-sm font-semibold text-sky-300">{lead.wait_group ? `Чекає місця: ${lead.wait_group}` : 'Оберіть групу, у яку чекає'}</span>}
                  {lead.next_date && <span className={`mt-0.5 block text-sm font-semibold ${due ? 'text-amber-300' : 'text-zinc-300'}`}>{stateOf(lead) === 'trial' ? 'Пробне' : 'Подзвонити'} {lead.next_date === today ? 'сьогодні' : day(lead.next_date)}</span>}
                  {lead.note && <span className="mt-0.5 line-clamp-2 block text-sm text-zinc-300">{lead.note}</span>}
                </button>
                <a href={`tel:${String(lead.phone || '').replace(/[^\d+]/g, '')}`} onClick={() => { if (stateOf(lead) === 'new') save(lead, { status: 'contacted' }); }} aria-label={`Подзвонити: ${lead.name}`} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white text-black"><Phone size={21} /></a>
              </li>
            );
          })}
        </ul>
      )}
      </>}
      {view === 'list' && !manager && leads && leads.length > 0 && <button type="button" onClick={removeAll} className="min-h-11 px-1 text-sm font-semibold text-zinc-500 hover:text-white">Видалити всі заявки</button>}

      {open && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/85 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={open.name} onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-zinc-950 p-5 pb-8 text-white sm:rounded-3xl sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><h3 className="text-2xl font-black">{open.name}</h3><p className="mt-1 text-zinc-400">{[open.age_group, open.location, [open.preferred_days, open.preferred_time].filter(Boolean).join(' '), from(open)].filter(Boolean).join(', ')}</p></div>
              <button type="button" onClick={() => setOpen(null)} aria-label="Закрити" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10"><X size={18} /></button>
            </div>
            {!child ? (
              <>
                <a href={`tel:${String(open.phone || '').replace(/[^\d+]/g, '')}`} onClick={() => { if (stateOf(open) === 'new') save(open, { status: 'contacted' }); }} className="mt-5 flex h-14 items-center justify-center gap-3 rounded-2xl bg-white text-lg font-bold text-black"><Phone size={20} />{open.phone}</a>
                <History key={open.id} lead={open} onSaved={(l) => { setLeads((list) => (list || []).map((x) => (x.id === l.id ? { ...x, ...l } : x))); setOpen((o: any) => ({ ...o, ...l })); }} />
                <p className="mt-6 text-sm font-semibold text-zinc-300">Що зараз</p>
                <div className="mt-2 flex flex-wrap gap-2">{STATES.filter(([k]) => k !== 'converted').map(([k, n, tone]) => <button key={k} type="button" aria-pressed={stateOf(open) === k} onClick={() => save(open, { status: k }, `Стан: ${n.toLowerCase()}`)} className={`min-h-12 rounded-full px-5 font-semibold ${stateOf(open) === k ? tone : 'border border-white/15 text-zinc-300'}`}>{n}</button>)}</div>
                {stateOf(open) === 'rejected' && <div className="mt-5"><p className="text-sm font-semibold text-zinc-300">Чому відмовились</p><div className="mt-2 flex flex-wrap gap-2">{REFUSALS.map((r) => <button key={r} type="button" aria-pressed={open.refuse_reason === r} onClick={() => save(open, { refuse_reason: open.refuse_reason === r ? null : r })} className={`min-h-11 rounded-full px-4 text-sm font-semibold ${open.refuse_reason === r ? 'bg-white text-black' : 'border border-white/15'}`}>{r}</button>)}</div></div>}
                {stateOf(open) === 'waiting' && <label className="mt-5 block text-sm font-semibold text-zinc-300">У яку групу чекає<select value={open.wait_group_id || ''} onChange={async (e) => { const g = groups.find((x) => String(x.id) === e.target.value); if (await save(open, { wait_group_id: e.target.value }, 'Записано в чергу')) { const patch = { wait_group: g?.name || null }; setOpen((o: any) => ({ ...o, ...patch })); setLeads((l) => (l || []).map((x) => (x.id === open.id ? { ...x, ...patch } : x))); } }} className={field}><option value="">Оберіть групу</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
                <label className="mt-5 block text-sm font-semibold text-zinc-300">{stateOf(open) === 'trial' ? 'Коли пробне' : 'Коли подзвонити ще'}<input type="date" value={open.next_date || ''} onChange={(e) => save(open, { next_date: e.target.value })} className={field} /></label>
                <label className="mt-4 block text-sm font-semibold text-zinc-300">Нотатка<textarea defaultValue={open.note || ''} onBlur={(e) => { if ((e.target.value.trim() || null) !== (open.note || null)) save(open, { note: e.target.value }, 'Нотатку збережено'); }} rows={3} placeholder="Дитині 6 років, хоче у вівторок" className={`${field} h-auto py-3`} /></label>
                <label className="mt-4 block text-sm font-semibold text-zinc-300">Тренер<select value={open.assigned_coach_id || ''} onChange={(e) => save(open, { assigned_coach_id: e.target.value }, 'Тренера обрано')} className={field}><option value="">Не обрано</option>{coaches.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                {stateOf(open) === 'converted' ? <p className="mt-6 rounded-2xl bg-emerald-600/20 px-4 py-3 text-emerald-200">Уже учень клубу</p>
                  : <button type="button" onClick={() => setChild({ name: '', age: '', group_id: open.wait_group_id || groups[0]?.id || '', adult: false })} className="mt-6 h-14 w-full rounded-2xl bg-[#C8102E] font-bold">Зробити учнем</button>}
                {!manager && <button type="button" onClick={() => remove(open)} className="mt-2 h-12 w-full rounded-2xl font-semibold text-zinc-400">Видалити заявку</button>}
              </>
            ) : (
              <>
                <p className="mt-4 text-zinc-300">Телефон і батьки візьмуться з заявки. Одразу отримаєте логін і пароль для кабінету.</p>
                <label className="mt-5 flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" checked={child.adult} onChange={(e) => setChild({ ...child, adult: e.target.checked, name: e.target.checked && !child.name ? open.name : child.name })} className="h-6 w-6 accent-[#C8102E]" />Дорослий учень</label>
                <label className="mt-3 block text-sm font-semibold text-zinc-300">Імʼя і прізвище учня<input value={child.name} onChange={(e) => setChild({ ...child, name: e.target.value })} className={field} /></label>
                <div className="mt-4 grid grid-cols-[110px_minmax(0,1fr)] gap-3">
                  <label className="block text-sm font-semibold text-zinc-300">Вік<input type="number" inputMode="numeric" value={child.age} onChange={(e) => setChild({ ...child, age: e.target.value })} className={field} /></label>
                  <label className="block text-sm font-semibold text-zinc-300">Група<select value={child.group_id} onChange={(e) => setChild({ ...child, group_id: e.target.value })} className={field}>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
                </div>
                <button type="button" disabled={busy} onClick={() => makeStudent()} className="mt-6 h-14 w-full rounded-2xl bg-[#C8102E] font-bold disabled:opacity-50">{busy ? 'Додаю' : 'Додати учня'}</button>
                <button type="button" onClick={() => setChild(null)} className="mt-2 h-12 w-full rounded-2xl font-semibold text-zinc-300">Назад</button>
              </>
            )}
          </div>
        </div>
      )}
      {access && <AccessDialog access={access} onClose={() => setAccess(null)} />}
    </div>
  );
};
