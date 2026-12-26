import { useState } from 'react';
import { toast } from 'sonner';
import { Loading, box, dayText, field, ghost, label, red, sendAdmin, useAdmin } from './ui';

const uah = (v: any) => `${Math.round(Number(v) || 0).toLocaleString('uk-UA')} грн`;
const MARKS: Array<[string, string, string]> = [['present', 'Був', 'bg-emerald-600'], ['late', 'Запізнився', 'bg-amber-400 text-black'], ['absent', 'Не був', 'bg-[#C8102E]'], ['excused', 'Поважна', 'bg-white text-black']];
const STATUS: Record<string, string> = { present: 'був', late: 'запізнився', absent: 'не був', excused: 'поважна причина' };
const TYPES: Record<string, string> = { subscription: 'Абонемент', exam: 'Атестація', equipment: 'Екіпірування', other: 'Інше' };
const back = (iso: string, days: number) => new Date(Date.parse(`${iso}T12:00:00Z`) - days * 86400000).toISOString().slice(0, 10);

/** Що менеджер може зробити з карткою дитини: відмітити, записати оплату, перенести половину, заморозити. */
export const KidActions = ({ kid, reload }: { kid: any; reload: () => void }) => {
  const { data, failed, load } = useAdmin(`/api/admin/manager/kids/${kid.id}`);
  const [mode, setMode] = useState<'' | 'mark' | 'pay' | 'carry' | 'freeze'>('');
  const [form, setForm] = useState<any>({});
  const [busy, setBusy] = useState(false);
  if (!data) return <div className="mt-6"><Loading failed={failed} load={load} /></div>;
  const set = (patch: any) => setForm((f: any) => ({ ...f, ...patch }));
  const after = async (out: any, text: string, close = true) => { if (!out) return; toast.success(text); if (close) setMode(''); await Promise.all([load(), reload()]); };
  const run = async (work: () => Promise<void>) => { setBusy(true); try { await work(); } finally { setBusy(false); } };
  const unpaid = data.months.find((m: any) => !m.paid) || data.months[0];
  const open = (m: typeof mode) => {
    setMode(mode === m ? '' : m);
    setForm(m === 'mark' ? { date: data.today } : m === 'pay' ? { key: unpaid.key, amount: String(unpaid.dueUah), method: 'cash' } : m === 'carry' ? { date_from: '', date_to: data.today } : { until: '', note: '' });
  };
  const mark = data.marks.find((m: any) => m.date === form.date)?.status || null;
  const month = data.months.find((m: any) => m.key === form.key);
  const pay = (force = false) => run(async () => {
    const res = await fetch('/api/payments', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` }, body: JSON.stringify({ participant_id: kid.id, amount: Number(form.amount), date: data.today, month: month.month, year: month.year, type: 'subscription', method: form.method, force }) }).catch(() => null);
    const out = await res?.json().catch(() => ({}));
    if (out?.duplicate && !force) { if (window.confirm(`${out.error}. Записати ще одну?`)) await pay(true); return; }
    if (!res?.ok) { toast.error(out?.error || 'Немає звʼязку. Не збережено'); return; }
    await after(out, 'Оплату записано');
  });
  return (
    <section className="mt-6">
      <div className="grid grid-cols-2 gap-2">{([['mark', 'Відмітити'], ['pay', 'Записати оплату'], ['carry', 'Перенести оплату'], ['freeze', kid.frozen ? 'Розморозити' : 'Заморозити']] as const).map(([k, name]) => <button key={k} type="button" disabled={busy} aria-expanded={mode === k} onClick={() => (k === 'freeze' && kid.frozen ? run(async () => { if (window.confirm(`Розморозити: ${kid.name}?`)) await after(await sendAdmin('PUT', `/api/admin/manager/kids/${kid.id}/freeze`, { frozen: false }), 'Розморожено'); }) : open(k))} className={`min-h-12 rounded-2xl px-2 font-semibold disabled:opacity-50 ${mode === k ? 'bg-white text-black' : 'border border-white/20'}`}>{name}</button>)}</div>

      {mode === 'mark' && <div className={`${box} mt-3 p-4`}><label className={label}>День<input type="date" min={back(data.today, 44)} max={data.today} className={field} value={form.date} onChange={(e) => set({ date: e.target.value || data.today })} /></label><div className="mt-3 grid grid-cols-2 gap-2">{MARKS.map(([k, name, tone]) => <button key={k} type="button" disabled={busy} aria-pressed={mark === k} onClick={() => run(async () => after(await sendAdmin('POST', '/api/attendance', { participant_id: kid.id, date: form.date, status: mark === k ? null : k }), mark === k ? 'Відмітку знято' : `${dayText(form.date)}: ${name.toLowerCase()}`, false))} className={`min-h-12 rounded-2xl font-semibold ${mark === k ? tone : 'border border-white/15'}`}>{name}</button>)}</div></div>}

      {mode === 'pay' && <div className={`${box} mt-3 space-y-4 p-4`}>
        <div className="grid grid-cols-2 gap-2">{data.months.map((m: any) => <button key={m.key} type="button" aria-pressed={form.key === m.key} onClick={() => set({ key: m.key, amount: String(m.dueUah) })} className={`min-h-14 rounded-2xl px-2 ${form.key === m.key ? 'bg-white text-black' : 'border border-white/15'}`}><span className="block font-semibold">{m.label}</span><span className="block text-sm">{m.paid ? 'вже оплачено' : uah(m.dueUah)}</span></button>)}</div>
        <label className={label}>Сума, грн<input inputMode="numeric" className={field} value={form.amount} onChange={(e) => set({ amount: e.target.value.replace(/\D/g, '') })} /></label>
        <div className="grid grid-cols-2 gap-2">{[['cash', 'Готівка'], ['card', 'Картка']].map(([k, name]) => <button key={k} type="button" aria-pressed={form.method === k} onClick={() => set({ method: k })} className={`min-h-12 rounded-2xl font-semibold ${form.method === k ? 'bg-white text-black' : 'border border-white/15'}`}>{name}</button>)}</div>
        <button type="button" disabled={busy || !Number(form.amount) || month?.paid} onClick={() => pay()} className={`${red} w-full`}>{month?.paid ? 'Цей місяць уже оплачено' : `Записати ${uah(form.amount)}`}</button>
        <p className="text-sm text-zinc-400">Батькам прийде повідомлення, що оплату зараховано.</p>
      </div>}

      {mode === 'carry' && <div className={`${box} mt-3 space-y-4 p-4`}>
        <p className="text-zinc-300">За правилом клубу: хвороба від {data.min_days} днів, половина абонемента йде на наступний неоплачений місяць.</p>
        <div className="grid grid-cols-2 gap-3"><label className={label}>Хворів з<input type="date" max={data.today} className={field} value={form.date_from} onChange={(e) => set({ date_from: e.target.value })} /></label><label className={label}>по<input type="date" max={data.today} className={field} value={form.date_to} onChange={(e) => set({ date_to: e.target.value })} /></label></div>
        <button type="button" disabled={busy || !form.date_from || !form.date_to} onClick={() => run(async () => { const out = await sendAdmin('POST', `/api/admin/manager/kids/${kid.id}/carry`, form); await after(out, `Перенесено ${uah(out?.amount)} на ${out?.label}`); })} className={`${red} w-full`}>Перенести половину</button>
      </div>}

      {mode === 'freeze' && !kid.frozen && <div className={`${box} mt-3 space-y-4 p-4`}>
        <p className="text-zinc-300">Місце в групі лишається, у боржниках і пропусках дитини не буде.</p>
        <label className={label}>До якого дня, якщо відомо<input type="date" min={data.today} className={field} value={form.until} onChange={(e) => set({ until: e.target.value })} /></label>
        <label className={label}>Причина<input maxLength={300} className={field} value={form.note} onChange={(e) => set({ note: e.target.value })} placeholder="Поїхали до бабусі" /></label>
        <button type="button" disabled={busy} onClick={() => run(async () => after(await sendAdmin('PUT', `/api/admin/manager/kids/${kid.id}/freeze`, { frozen: true, until: form.until || null, note: form.note }), 'Заморожено'))} className={`${red} w-full`}>Заморозити</button>
      </div>}

      {data.carried.length > 0 && <p className="mt-4 border-l-2 border-emerald-500 pl-4">{data.carried.map((c: any) => `На ${c.label} перенесено ${uah(c.amount)}`).join('. ')}.</p>}
      <details className="mt-4"><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-zinc-300">Відвідування за 45 днів: {data.marks.filter((m: any) => ['present', 'late'].includes(m.status)).length} з {data.marks.length}</summary><ul className="space-y-1.5">{data.marks.length ? data.marks.map((m: any) => <li key={m.date} className="flex justify-between gap-3"><span>{dayText(m.date, true)}</span><span className={m.status === 'absent' ? 'text-amber-200' : 'text-zinc-300'}>{STATUS[m.status] || m.status}</span></li>) : <li className="text-zinc-400">Відміток немає.</li>}</ul></details>
      <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-zinc-300">Останні оплати: {data.payments.length}</summary><ul className="space-y-2">{data.payments.length ? data.payments.map((p: any) => <li key={p.id} className="flex items-center justify-between gap-3"><span><span className="block font-semibold">{uah(p.amount)}</span><span className="block text-sm text-zinc-400">{[TYPES[p.type] || p.type, `${String(p.month).padStart(2, '0')}.${p.year}`, p.method === 'cash' ? 'готівка' : 'картка', dayText(p.date)].join(', ')}</span></span>{p.undo && <button type="button" disabled={busy} onClick={() => window.confirm(`Скасувати оплату ${uah(p.amount)}?`) && run(async () => after(await sendAdmin('DELETE', `/api/payments/${p.id}`), 'Оплату скасовано', false))} className={`${ghost} !min-h-11 !px-4 text-sm`}>Скасувати</button>}</li>) : <li className="text-zinc-400">Оплат ще немає.</li>}</ul></details>
    </section>
  );
};
