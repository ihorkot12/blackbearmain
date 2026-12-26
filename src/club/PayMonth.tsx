import { useEffect, useState } from 'react';
import { CheckCircle2, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { grossUp } from '../../api/_shared/card-fee';
import { isNative, openPayment } from '../native/bridge';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('parent_token') || ''}` });
const uah = (v: any) => `${Number(v).toLocaleString('uk-UA')} грн`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type PayableMonth = { key: string; month: number; year: number; label: string; baseUah: number; priceUah: number; creditUah: number; dueUah: number; discountPercent: number; discountLabel: string | null; paid: boolean; cash: any };

/** Оплата за обраний місяць: карткою через monobank або готівкою тренеру. */
export const PayMonth = ({ months, frozen, onChanged }: { months: PayableMonth[]; frozen: boolean; onChanged: () => Promise<any> }) => {
  const [key, setKey] = useState('');
  const [config, setConfig] = useState<{ enabled: boolean; feePercent: number } | null>(null);
  const [custom, setCustom] = useState<string | null>(null);
  const [extra, setExtra] = useState(false);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let live = true;
    fetch('/api/parent/payments/monobank-config', { headers: headers(), cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}))
      .then((d: any) => { if (live) setConfig({ enabled: d.enabled !== false && d.monobankPaymentsEnabled !== false, feePercent: Number.isFinite(Number(d.feePercent)) ? Number(d.feePercent) : 1.3 }); });
    // після повернення назад із monobank кнопка має знову працювати
    const back = () => setBusy('');
    window.addEventListener('pageshow', back);
    return () => { live = false; window.removeEventListener('pageshow', back); };
  }, []);

  const current = months.find((m) => m.key === key) || months[0];
  if (!current) return null;
  const choose = (next: string) => { setKey(next); setCustom(null); setExtra(false); };
  const pending = current.cash?.status === 'pending';
  const base = custom === null ? current.dueUah : Number(custom.replace(',', '.').replace(/\s/g, ''));
  const quote = grossUp(Number.isFinite(base) ? base : 0, config?.feePercent ?? 1.3);
  const payable = !current.paid || extra;

  const payCard = async () => {
    if (!(base >= 1 && base <= 100000)) { toast.error('Вкажіть суму від 1 до 100 000 грн'); return; }
    setBusy('card');
    try {
      const res = await fetch('/api/parent/payments/monobank-invoice', { method: 'POST', headers: headers(), body: JSON.stringify({ amount: Math.round(base), month: current.key, app: isNative() }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.pageUrl) throw new Error(out.error || 'Не вдалося створити рахунок. Спробуйте ще раз');
      await openPayment(out.pageUrl, () => { setBusy(''); onChanged(); });
    } catch (e: any) { toast.error(e.message); setBusy(''); }
  };
  const payCash = async () => {
    if (!window.confirm(`Готівку за ${current.label} вже віддали тренеру? Він отримає повідомлення і підтвердить оплату.`)) return;
    setBusy('cash');
    try {
      const res = await fetch('/api/parent/payments/cash', { method: 'POST', headers: headers(), body: JSON.stringify({ month: current.key }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Не вдалося надіслати. Спробуйте ще раз');
      toast.success(out.alreadyPaid ? `Оплату за ${current.label} вже зараховано` : 'Тренеру надіслано. Чекаємо підтвердження');
      await onChanged();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(''); }
  };

  return (
    <section className="rounded-3xl border border-white/10 bg-zinc-900/50 p-5 lg:p-6">
      <h3 className="text-lg font-bold">За який місяць</h3>
      <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Місяць оплати">
        {months.map((m) => {
          const on = m.key === current.key;
          return (
            <button key={m.key} type="button" role="radio" aria-checked={on} onClick={() => choose(m.key)} className={`min-h-16 rounded-2xl border px-4 py-2.5 text-left ${on ? 'border-white bg-white text-black' : 'border-white/15 text-white'}`}>
              <span className="block font-bold">{cap(m.label)}</span>
              <span className={`block text-sm ${on ? 'text-zinc-600' : m.paid ? 'text-emerald-400' : 'text-zinc-400'}`}>{m.paid ? 'Оплачено' : m.cash?.status === 'pending' ? 'Чекає тренера' : uah(m.dueUah)}</span>
            </button>
          );
        })}
      </div>

      {current.paid && !extra && (
        <div className="mt-5 flex items-center gap-3">
          <CheckCircle2 size={22} className="shrink-0 text-emerald-400" />
          <p className="min-w-0 flex-1 font-semibold">{cap(current.label)} оплачено</p>
          <button type="button" onClick={() => { setExtra(true); setCustom(''); }} className="min-h-11 text-sm font-semibold text-zinc-400 underline">Доплатити</button>
        </div>
      )}
      {pending && !current.paid && (
        <div className="mt-5 flex items-start gap-3 rounded-2xl bg-amber-500/10 p-4">
          <Clock size={20} className="mt-0.5 shrink-0 text-amber-300" />
          <p className="text-[15px]"><span className="font-semibold">Готівка {uah(current.cash.amount)} чекає підтвердження.</span> <span className="text-zinc-300">Тренер підтвердить, і місяць стане оплаченим.</span></p>
        </div>
      )}
      {current.cash?.status === 'rejected' && !current.paid && <p className="mt-5 rounded-2xl bg-[#C8102E]/15 p-4 text-[15px]">Тренер не підтвердив готівку за {current.label}. Напишіть йому або оплатіть карткою.</p>}

      {payable && !pending && (
        <div className="mt-5">
          {frozen && <p className="mb-3 text-sm text-amber-300">Зараз у дитини канікули. Перевірте з тренером, чи потрібна оплата.</p>}
          {current.discountPercent > 0 && !extra && <p className="text-sm text-zinc-400">{uah(current.baseUah)} − {current.discountPercent}% ({current.discountLabel}) = {uah(current.priceUah)}</p>}
          {current.creditUah > 0 && !extra && <p className="text-sm text-zinc-400">Перенесено за хворобу: {uah(current.creditUah)}</p>}
          {custom !== null && (
            <label className="mb-3 mt-1 block text-sm font-semibold text-zinc-300">Сума, грн
              <input autoFocus inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^\d.,]/g, ''))} className="mt-1.5 h-12 w-full rounded-xl border border-white/15 bg-black px-4 text-lg font-bold text-white outline-none focus:border-white/40" />
            </label>
          )}
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {config?.enabled !== false && (
              <button type="button" disabled={Boolean(busy) || !config || !(quote.base_uah > 0)} onClick={payCard} className="min-h-14 rounded-2xl bg-[#C8102E] px-5 text-base font-bold text-white disabled:opacity-50">
                {busy === 'card' ? 'Відкриваємо monobank' : quote.total_uah > 0 ? `Карткою ${uah(quote.total_uah)}` : 'Карткою'}
              </button>
            )}
            {!current.paid && custom === null && <button type="button" disabled={Boolean(busy)} onClick={payCash} className="min-h-14 rounded-2xl border border-white/20 px-5 text-base font-bold text-white disabled:opacity-50">{busy === 'cash' ? 'Надсилаємо' : 'Віддали готівкою'}</button>}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
            {config?.enabled !== false && quote.fee_uah > 0 && <p className="text-sm text-zinc-500">{uah(quote.base_uah)} і комісія банку {uah(quote.fee_uah)}</p>}
            {config?.enabled !== false && !extra && <button type="button" onClick={() => setCustom(custom === null ? String(current.dueUah) : null)} className="min-h-11 text-sm font-semibold text-zinc-400 underline">{custom === null ? 'Інша сума' : 'Сума абонемента'}</button>}
          </div>
        </div>
      )}
    </section>
  );
};
