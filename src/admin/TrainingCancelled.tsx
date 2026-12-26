import { useCallback, useEffect, useState } from 'react';
import { CalendarX } from 'lucide-react';
import { toast } from 'sonner';
import { toDateInputValue } from './scheduleMatch';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` });
const REASONS = [['power', 'Немає світла'], ['alarm', 'Тривога'], ['coach', 'Тренер не зможе'], ['holiday', 'Вихідний'], ['other', 'Інше']] as const;

/** «Заняття не було»: день нікому не рахується пропуском. Для сьогодні й наперед можна одразу написати батькам. */
export const TrainingCancelled = ({ groupId, date, total, marked, onChanged, children }: { groupId: number | null; date: string; total: number; marked: number; onChanged: () => void; children: any }) => {
  const [cancelled, setCancelled] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('power');
  const [busy, setBusy] = useState(false);
  const ahead = date >= toDateInputValue();

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/trainings/cancelled?date=${date}`, { headers: headers() }).catch(() => null);
    const data = res?.ok ? await res.json().catch(() => []) : [];
    setCancelled(Array.isArray(data) ? data : []);
  }, [date]);
  useEffect(() => { setCancelled([]); setOpen(false); load(); }, [load, groupId]);

  const send = async (method: 'POST' | 'DELETE', notify = false) => {
    setBusy(true);
    try {
      const res = method === 'POST'
        ? await fetch('/api/admin/trainings/cancel', { method, headers: headers(), body: JSON.stringify({ group_id: groupId, date, reason, notify }) })
        : await fetch(`/api/admin/trainings/cancel?group_id=${groupId}&date=${date}`, { method, headers: headers() });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Не збереглося. Спробуйте ще раз');
      toast.success(out.told ? `Батькам написано: ${out.told}` : method === 'POST' ? 'Записано: заняття не було' : 'Заняття повернуто');
      setOpen(false);
      await load();
      onChanged();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const current = cancelled.find((c) => Number(c.group_id) === groupId);
  if (current) return (
    <div className="flex flex-wrap items-center gap-4 rounded-3xl border border-white/10 bg-zinc-900/50 p-5">
      <CalendarX size={24} className="shrink-0 text-amber-300" />
      <div className="min-w-0 flex-1 basis-3/4 sm:basis-0">
        <p className="font-bold">{ahead ? 'Заняття не буде' : 'Заняття не було'}: {String(current.label).toLowerCase()}</p>
        <p className="text-sm text-zinc-400">Пропусків за цей день немає.{current.notified ? ' Батькам написано.' : ''}</p>
      </div>
      <button type="button" disabled={busy} onClick={() => { if (!current.notified || !ahead || window.confirm('Повернути заняття? Батьки отримають повідомлення, що воно буде.')) send('DELETE'); }} className="min-h-11 w-full rounded-xl border border-white/15 px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto">Повернути заняття</button>
    </div>
  );

  return (
    <>
      {groupId && total > 0 && marked === 0 && !open && (
        <button type="button" onClick={() => setOpen(true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-white/15 text-[15px] font-semibold text-zinc-200 hover:border-white/30 lg:w-auto lg:px-6"><CalendarX size={18} />{ahead ? 'Заняття не буде' : 'Заняття не було'}</button>
      )}
      {open && (
        <div className="rounded-3xl border border-white/15 bg-zinc-900/60 p-5">
          <h3 className="text-lg font-bold">Чому {ahead ? 'не буде' : 'не було'}?</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {REASONS.map(([key, label]) => <button key={key} type="button" aria-pressed={reason === key} onClick={() => setReason(key)} className={`h-11 rounded-full px-4 text-sm font-semibold ${reason === key ? 'bg-white text-black' : 'border border-white/15 text-zinc-200'}`}>{label}</button>)}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {ahead && <button type="button" disabled={busy} onClick={() => send('POST', true)} className="min-h-12 rounded-2xl bg-white px-5 text-sm font-bold text-black disabled:opacity-50">Скасувати і написати батькам ({total})</button>}
            <button type="button" disabled={busy} onClick={() => send('POST')} className={`min-h-12 rounded-2xl px-5 text-sm font-bold disabled:opacity-50 ${ahead ? 'border border-white/15' : 'bg-white text-black'}`}>{ahead ? 'Без повідомлення' : 'Записати'}</button>
            <button type="button" onClick={() => setOpen(false)} className="min-h-12 px-4 text-sm font-semibold text-zinc-400">Закрити</button>
          </div>
        </div>
      )}
      {children}
    </>
  );
};
