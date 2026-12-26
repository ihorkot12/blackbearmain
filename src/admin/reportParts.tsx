import { useEffect, useRef, useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';

export const reportHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` });
export const uah = (v: any) => `${Math.round(Number(v) || 0).toLocaleString('uk-UA').replace('-', '−')} грн`;
export const monthTitle = (key: string, style: 'long' | 'short' = 'long') => {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1, 15);
  const t = style === 'short' ? d.toLocaleDateString('uk-UA', { month: 'short' }).replace('.', '') : d.toLocaleDateString('uk-UA', { month: 'long', year: 'numeric' }).replace(' р.', '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};
export const box = 'rounded-3xl border border-white/10 bg-zinc-900/50';
export const KINDS: Record<string, string> = { rent: 'Оренда', salary: 'Зарплата тренера', equipment: 'Інвентар і товар', ads: 'Реклама', taxes: 'Податки й комісії', other: 'Інше' };
export const REASONS: Record<string, string> = { moved: 'Переїхали', money: 'Дорого', time: 'Не підійшов час', health: 'Здоровʼя', lost_interest: 'Втратив інтерес', other_club: 'Інший клуб', conflict: 'Конфлікт', other: 'Інше' };

type Series = { key: string; label: string; tone: string };
/** Стовпчики за шість місяців. Дотик до місяця показує його числа зверху. */
export const MonthBars = ({ title, months, series, format, missing = 'немає даних' }: { title: string; months: any[]; series: Series[]; format: (v: any) => string; missing?: string }) => {
  const [pick, setPick] = useState(months.length - 1);
  useEffect(() => setPick(months.length - 1), [months]);
  const max = Math.max(1, ...months.flatMap((m) => series.map((s) => Number(m[s.key]) || 0)));
  const shown = months[pick] || months[months.length - 1];
  const text = (v: any) => (v === null || v === undefined ? missing : format(v));
  if (!months.some((m) => series.some((s) => Number(m[s.key]) > 0))) return <div className={`${box} p-5`}><p className="text-lg font-bold">{title}</p><p className="mt-1 text-zinc-400">За останні шість місяців змін немає.</p></div>;
  return (
    <figure className={`${box} p-5`}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="text-lg font-bold">{title}</span><span className="text-sm text-zinc-400">{monthTitle(shown.key)}</span></figcaption>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2" aria-live="polite">
        {series.map((s) => <div key={s.key}><dt className="flex items-center gap-2 text-sm text-zinc-400"><span className={`h-2.5 w-2.5 rounded-sm ${s.tone}`} />{s.label}</dt><dd className="text-xl font-bold">{text(shown[s.key])}</dd></div>)}
      </dl>
      <div className="mt-4 grid border-b border-white/15" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
        {months.map((m, i) => (
          <button key={m.key} type="button" aria-pressed={i === pick} aria-label={`${monthTitle(m.key)}: ${series.map((s) => `${s.label.toLowerCase()} ${text(m[s.key])}`).join(', ')}`} onClick={() => setPick(i)} onMouseEnter={() => setPick(i)} onFocus={() => setPick(i)}
            className={`flex h-32 items-end justify-center gap-0.5 rounded-t-xl px-1 pt-2 ${i === pick ? 'bg-white/5' : ''}`}>
            {series.map((s) => <span key={s.key} className={`w-full max-w-5 rounded-t ${s.tone}`} style={{ height: Number(m[s.key]) > 0 ? `max(3px, ${(Number(m[s.key]) / max) * 100}%)` : 0 }} />)}
          </button>
        ))}
      </div>
      <div aria-hidden className="mt-1.5 grid" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>{months.map((m, i) => <span key={m.key} className={`text-center text-sm ${i === pick ? 'font-bold text-white' : 'text-zinc-400'}`}>{monthTitle(m.key, 'short')}</span>)}</div>
      <details className="mt-3 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center text-zinc-400">Показати таблицею</summary>
        <table className="w-full tabular-nums"><thead><tr className="text-left text-zinc-400"><th className="py-1.5 font-normal">Місяць</th>{series.map((s) => <th key={s.key} className="py-1.5 text-right font-normal">{s.label}</th>)}</tr></thead>
          <tbody>{months.map((m) => <tr key={m.key} className="border-t border-white/10"><td className="py-1.5">{monthTitle(m.key)}</td>{series.map((s) => <td key={s.key} className="py-1.5 text-right">{text(m[s.key])}</td>)}</tr>)}</tbody></table>
      </details>
    </figure>
  );
};

const field = 'h-12 w-full rounded-2xl border border-white/10 bg-black px-4 text-base';
/** Витрати місяця: оренда, зарплати, реклама. Без них прибуток не порахувати. */
export const Expenses = ({ month, list, coaches, onChanged }: { month: string; list: any[]; coaches: Array<{ id: number; name: string }>; onChanged: () => void }) => {
  const [form, setForm] = useState<any>(null);
  const [remove, setRemove] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLFormElement>(null);
  const open = Boolean(form);
  useEffect(() => { if (open) panel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [open]);
  const send = async (method: string, url: string, body?: any) => {
    setBusy(true);
    const res = await fetch(url, { method, headers: { ...reportHeaders(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) { toast.error(data?.error || 'Немає звʼязку. Спробуйте ще раз'); return; }
    setForm(null); setRemove(null); onChanged();
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const body = { month, kind: form.kind, title: form.title, monthly: form.monthly, coach_id: form.coach_id || null, amount: form.byPercent ? null : String(form.amount).replace(',', '.').replace(/\s/g, ''), percent: form.byPercent ? String(form.amount).replace(',', '.') : null };
    void send(form.id ? 'PUT' : 'POST', form.id ? `/api/admin/expenses/${form.id}` : '/api/admin/expenses', body);
  };
  const edit = (e: any) => setForm({ id: e.id, kind: e.kind, title: e.title || '', monthly: e.monthly, coach_id: e.coach_id || '', byPercent: e.percent !== null, amount: String(e.percent ?? e.amount) });
  const total = list.reduce((t, e) => t + e.sum, 0);
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between px-1"><h3 className="text-lg font-bold">Витрати</h3>{list.length > 0 && <span className="font-bold tabular-nums">{uah(total)}</span>}</div>
      <div className={`${box} divide-y divide-white/10 overflow-hidden`}>
        {list.length === 0 && !form && <p className="px-5 py-4 text-zinc-300">Витрат за цей місяць ще немає. Внесіть оренду й зарплати один раз, далі вони повторюватимуться щомісяця.</p>}
        {list.map((e) => (
          <div key={e.id} className="flex items-center gap-2 py-3 pl-5 pr-3">
            <div className="min-w-0 flex-1"><p className="font-bold">{e.title || (e.kind === 'salary' && e.coach ? `Зарплата: ${e.coach}` : KINDS[e.kind])}</p><p className="text-sm text-zinc-400">{[e.title && KINDS[e.kind], e.title && e.coach, e.percent !== null && `${e.percent}% від оплат його груп`, e.monthly ? 'щомісяця' : 'разова'].filter(Boolean).join(', ')}</p></div>
            <span className="shrink-0 font-bold tabular-nums">{uah(e.sum)}</span>
            <button type="button" aria-label="Змінити витрату" onClick={() => { setRemove(null); edit(e); }} className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400"><Pencil size={17} /></button>
            <button type="button" aria-label="Прибрати витрату" onClick={() => { setForm(null); setRemove(e); }} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400"><Trash2 size={17} /></button>
          </div>
        ))}
        {remove && (
          <div className="bg-black/40 px-5 py-4">
            <p className="font-semibold">Прибрати «{remove.title || KINDS[remove.kind]}»?</p>
            {remove.monthly && <p className="text-sm text-zinc-400">З місяця «{monthTitle(month)}» і далі. Минулі місяці не зміняться.</p>}
            <div className="mt-3 flex gap-2"><button type="button" disabled={busy} onClick={() => send('DELETE', `/api/admin/expenses/${remove.id}?month=${month}`)} className="h-12 flex-1 rounded-2xl bg-[#C8102E] font-bold disabled:opacity-50">Прибрати</button><button type="button" onClick={() => setRemove(null)} className="h-12 flex-1 rounded-2xl border border-white/15 font-bold">Залишити</button></div>
          </div>
        )}
        {form ? (
          <form ref={panel} onSubmit={save} className="space-y-4 bg-black/40 px-5 py-5">
            <div className="flex items-center justify-between"><h4 className="font-bold">{form.id ? 'Змінити витрату' : 'Нова витрата'}</h4><button type="button" aria-label="Закрити" onClick={() => setForm(null)} className="flex h-11 w-11 items-center justify-center text-zinc-400"><X size={20} /></button></div>
            <div role="group" aria-label="На що" className="flex flex-wrap gap-2">{Object.entries(KINDS).map(([k, label]) => <button key={k} type="button" aria-pressed={form.kind === k} onClick={() => setForm({ ...form, kind: k, byPercent: k === 'salary' && form.byPercent, monthly: form.id ? form.monthly : k === 'rent' || k === 'salary' })} className={`min-h-11 rounded-full px-4 text-sm font-semibold ${form.kind === k ? 'bg-white text-black' : 'border border-white/15'}`}>{label}</button>)}</div>
            {form.kind === 'salary' && (
              <>
                <label className="block"><span className="mb-1.5 block text-sm text-zinc-300">Тренер</span><select required className={field} value={form.coach_id} onChange={(e) => setForm({ ...form, coach_id: e.target.value })}><option value="">Оберіть тренера</option>{coaches.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <div role="group" aria-label="Як рахувати" className="grid grid-cols-2 gap-2">{[[false, 'Сума'], [true, '% від оплат груп']].map(([v, label]) => <button key={String(label)} type="button" aria-pressed={form.byPercent === v} onClick={() => setForm({ ...form, byPercent: v, amount: '' })} className={`min-h-11 rounded-2xl px-3 text-sm font-semibold ${form.byPercent === v ? 'bg-white text-black' : 'border border-white/15'}`}>{String(label)}</button>)}</div>
              </>
            )}
            <label className="block"><span className="mb-1.5 block text-sm text-zinc-300">{form.byPercent ? 'Відсоток' : 'Сума, грн'}</span><input required inputMode="decimal" className={field} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/[^\d.,\s]/g, '') })} /></label>
            {form.kind !== 'salary' && <label className="block"><span className="mb-1.5 block text-sm text-zinc-300">Назва, якщо треба</span><input maxLength={120} placeholder="Зал на Бродських" className={field} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>}
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-6 w-6 accent-[#C8102E]" checked={form.monthly} onChange={(e) => setForm({ ...form, monthly: e.target.checked })} /><span>Повторювати щомісяця</span></label>
            <button disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#C8102E] font-bold disabled:opacity-50">{busy && <RefreshCw size={17} className="animate-spin" />}Зберегти</button>
          </form>
        ) : (
          <button type="button" onClick={() => { setRemove(null); setForm({ kind: 'rent', title: '', amount: '', monthly: true, byPercent: false, coach_id: '' }); }} className="flex min-h-14 w-full items-center justify-center gap-2 font-bold"><Plus size={19} />Додати витрату</button>
        )}
      </div>
    </section>
  );
};
