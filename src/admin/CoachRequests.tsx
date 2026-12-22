import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Banknote, Stethoscope } from 'lucide-react';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` });
const MONTHS = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];
const ua = (iso: string) => iso.split('-').reverse().slice(0, 2).join('.');

/** Що чекає на рішення тренера: готівка і довідки про хворобу. Порожнє — блока немає. */
export const CoachRequestsPanel = ({ onChanged }: { onChanged?: () => void }) => {
  const [cash, setCash] = useState<any[]>([]);
  const [illness, setIllness] = useState<any[]>([]);
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/club-requests', { headers: headers() });
      const data = res.ok ? await res.json() : {};
      setCash(Array.isArray(data.cash) ? data.cash : []);
      setIllness(Array.isArray(data.illness) ? data.illness : []);
    } catch { /* блок просто не з'явиться */ }
  }, []);
  useEffect(() => { load(); }, [load]);

  const decide = async (kind: 'cash-claims' | 'illness-requests', id: number, status: 'confirmed' | 'rejected', question: string, amount?: string) => {
    if (status === 'rejected' && !window.confirm(question)) return;
    setBusy(`${kind}${id}`);
    try {
      const res = await fetch(`/api/admin/${kind}/${id}`, { method: 'PATCH', headers: headers(), body: JSON.stringify({ status, amount }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Не вдалося. Спробуйте ще раз');
      toast.success(status === 'rejected' ? 'Відхилено, батькам надіслано' : kind === 'cash-claims' ? 'Оплату зараховано' : `Перенесено ${out.amount} грн на ${MONTHS[out.month - 1]}`);
      onChanged?.();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(''); await load(); }
  };
  const openFile = async (id: number) => {
    // вкладку відкриваємо до запиту: інакше iPhone її блокує
    const tab = window.open('', '_blank');
    const res = await fetch(`/api/admin/illness-requests/${id}/file`, { headers: headers() }).catch(() => null);
    if (!res?.ok) { tab?.close(); toast.error('Файл недоступний'); return; }
    const url = URL.createObjectURL(await res.blob());
    if (tab) tab.location.href = url; else window.location.href = url;
  };

  if (!cash.length && !illness.length) return null;
  const yes = 'h-12 rounded-2xl bg-white text-[15px] font-bold text-black disabled:opacity-50';
  const no = 'h-12 rounded-2xl border border-white/15 text-[15px] font-semibold text-white disabled:opacity-50';
  return (
    <section className="rounded-3xl border border-amber-500/40 bg-amber-500/[0.07]">
      <h3 className="px-5 pt-5 text-lg font-bold">Чекає на вас: {cash.length + illness.length}</h3>
      <ul className="divide-y divide-white/10">
        {cash.map((c) => (
          <li key={`c${c.id}`} className="p-5">
            <div className="flex items-start gap-3">
              <Banknote size={20} className="mt-0.5 shrink-0 text-amber-300" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{c.name}</div>
                <div className="text-sm text-zinc-400">Готівка за {MONTHS[c.month - 1]}{c.group_name ? `, ${c.group_name}` : ''}</div>
              </div>
              <label className="flex shrink-0 items-center gap-1 text-sm text-zinc-400">
                <input inputMode="numeric" aria-label={`Сума: ${c.name}`} value={amounts[c.id] ?? String(Number(c.amount))} onChange={(e) => setAmounts({ ...amounts, [c.id]: e.target.value })} className="h-11 w-20 rounded-xl border border-white/15 bg-black px-2 text-right text-base font-bold text-white" /> грн
              </label>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className={no} disabled={Boolean(busy)} onClick={() => decide('cash-claims', c.id, 'rejected', `${c.name}: гроші не отримано? Батькам прийде повідомлення.`)}>Не отримано</button>
              <button type="button" className={yes} disabled={Boolean(busy)} onClick={() => decide('cash-claims', c.id, 'confirmed', '', amounts[c.id] ?? String(Number(c.amount)))}>Отримано</button>
            </div>
          </li>
        ))}
        {illness.map((i) => (
          <li key={`i${i.id}`} className="p-5">
            <div className="flex items-start gap-3">
              <Stethoscope size={20} className="mt-0.5 shrink-0 text-amber-300" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{i.name}</div>
                <div className="text-sm text-zinc-400">Хвороба {ua(i.date_from)}–{ua(i.date_to)}, {i.days} дн.{i.group_name ? `, ${i.group_name}` : ''}</div>
                {i.trained > 0 && <div className="text-sm font-semibold text-[#ff4d63]">За ці дні є відмітки «був»: {i.trained}</div>}
                {!i.month_paid && <div className="text-sm font-semibold text-[#ff4d63]">Місяць хвороби не оплачений</div>}
              </div>
              <button type="button" onClick={() => openFile(i.id)} className="h-11 shrink-0 rounded-xl border border-white/15 px-4 text-sm font-semibold">Довідка</button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className={no} disabled={Boolean(busy)} onClick={() => decide('illness-requests', i.id, 'rejected', `Відхилити довідку: ${i.name}? Батькам прийде повідомлення.`)}>Відхилити</button>
              <button type="button" className={yes} disabled={Boolean(busy)} onClick={() => decide('illness-requests', i.id, 'confirmed', '')}>Перенести 50%</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};

/** Хто з батьків попередив, що дитини не буде цього дня: id учня → причина. */
export const useAbsences = (date: string) => {
  const [map, setMap] = useState<Record<number, string>>({});
  useEffect(() => {
    let active = true;
    setMap({});
    fetch(`/api/admin/absences?date=${date}`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (active && Array.isArray(d?.absences)) setMap(Object.fromEntries(d.absences.map((a: any) => [a.participant_id, a.reason]))); })
      .catch(() => {});
    return () => { active = false; };
  }, [date]);
  return map;
};
