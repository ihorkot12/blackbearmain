import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CalendarX, Camera, FileText, Paperclip, Stethoscope, X } from 'lucide-react';
import { fileToDataUrl } from './ClubDocs';
import { nextTrainingDates } from './ParentLists';
import type { PayableMonth } from './PayMonth';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('parent_token') || ''}` });
const REASONS = [['illness', 'Хвороба'], ['school', 'Навчання'], ['trip', 'Поїздка'], ['other', 'Інше']] as const;
const MONTHS = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];
const uah = (v: any) => `${Number(v).toLocaleString('uk-UA')} грн`;
const parseDay = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const dayLabel = (iso: string, today?: string) =>
  iso === today ? 'Сьогодні' : parseDay(iso).toLocaleDateString('uk-UA', { weekday: 'short', day: 'numeric', month: 'long' });
const shortDate = (iso: string) => iso.split('-').reverse().slice(0, 2).join('.');

export type ClubRequests = { today: string; due: any; cash: any; absences: any[]; illness: any[]; cancelled?: { date: string; reason: string }[]; months?: PayableMonth[] };

/** Стан прохань поточної дитини: готівка на підтвердженні, попередження про пропуск, довідки. */
export const useClubRequests = (participantId?: number | null) => {
  const [data, setData] = useState<ClubRequests | null>(null);
  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/parent/club-requests', { headers: headers() });
      const body = res.ok ? await res.json() : null;
      setData(body && Array.isArray(body.absences) ? body : null);
    } catch { setData(null); }
  }, []);
  useEffect(() => { setData(null); if (participantId) reload(); }, [participantId, reload]);
  return { data, reload };
};

const send = async (url: string, method: string, body?: any) => {
  const res = await fetch(url, { method, headers: headers(), body: body ? JSON.stringify(body) : undefined });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || 'Не вдалося. Спробуйте ще раз');
  return out;
};

export const AbsenceCard = ({ schedule, requests, reload }: { schedule: any[]; requests: ClubRequests | null; reload: () => Promise<void> }) => {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  const [saving, setSaving] = useState(false);
  if (!requests) return null;
  const warned = new Set(requests.absences.map((a) => a.date));
  const off = new Set((requests.cancelled || []).map((c) => c.date));
  const days = nextTrainingDates(schedule, requests.today, 6).filter((d) => !warned.has(d) && !off.has(d)).slice(0, 4);
  const chosen = date && !warned.has(date) ? date : days[0] || '';

  const submit = async (reason: string) => {
    if (!chosen) { toast.error('Оберіть день'); return; }
    setSaving(true);
    try {
      await send('/api/parent/absence', 'POST', { date: chosen, reason });
      toast.success('Тренера попереджено');
      setOpen(false);
      setDate('');
      await reload();
    } catch (e: any) { toast.error(e.message); } finally { setSaving(false); }
  };
  const cancel = async (id: number) => {
    try { await send(`/api/parent/absence/${id}`, 'DELETE'); toast.success('Чекаємо на тренуванні'); await reload(); } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="space-y-2">
      {requests.absences.map((a) => (
        <div key={a.id} className="flex min-h-14 items-center gap-3 rounded-2xl border border-white/10 bg-zinc-900/50 py-2 pl-5 pr-2">
          <CalendarX size={20} className="shrink-0 text-amber-300" />
          <span className="min-w-0 flex-1 text-[15px]">
            <span className="font-semibold">{dayLabel(a.date, requests.today)}: не прийдемо</span>
            <span className="block text-sm text-zinc-400">{REASONS.find(([k]) => k === a.reason)?.[1]}</span>
          </span>
          <button type="button" onClick={() => cancel(a.id)} className="h-11 shrink-0 rounded-xl px-4 text-sm font-semibold text-zinc-300 active:bg-white/10">Скасувати</button>
        </div>
      ))}
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-white/15 text-[15px] font-semibold text-white active:bg-white/[0.06]">
          <CalendarX size={18} /> Не прийдемо на тренування
        </button>
      ) : (
        <div className="rounded-3xl border border-white/15 bg-zinc-900/60 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold">Коли не прийдете?</h3>
            <button type="button" onClick={() => setOpen(false)} aria-label="Закрити" className="-mr-2 flex h-11 w-11 items-center justify-center text-zinc-400"><X size={20} /></button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {days.map((d) => (
              <button key={d} type="button" aria-pressed={d === chosen} onClick={() => setDate(d)} className={`h-11 rounded-full px-4 text-sm font-semibold ${d === chosen ? 'bg-white text-black' : 'border border-white/15 text-zinc-200'}`}>{dayLabel(d, requests.today)}</button>
            ))}
            <input type="date" aria-label="Інший день" min={requests.today} value={chosen} onChange={(e) => setDate(e.target.value)} className="h-11 rounded-full border border-white/15 bg-black px-4 text-sm text-white" />
          </div>
          <h3 className="mt-5 text-lg font-bold">Причина</h3>
          <p className="text-sm text-zinc-400">Торкніться причини, і тренер одразу побачить.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {REASONS.map(([key, label]) => (
              <button key={key} type="button" disabled={saving} onClick={() => submit(key)} className="h-12 rounded-2xl border border-white/15 text-[15px] font-semibold text-white active:bg-white active:text-black disabled:opacity-50">{label}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/** Довідка про хворобу: сфотографувати або вибрати файл. start — відкрити форму одразу (кнопка на головній). */
export const IllnessCard = ({ requests, reload, start = false }: { requests: ClubRequests | null; reload: () => Promise<void>; start?: boolean }) => {
  const [open, setOpen] = useState(start);
  const box = useRef<HTMLElement>(null);
  const ready = Boolean(requests);
  useEffect(() => { if (start && ready) box.current?.scrollIntoView({ block: 'start' }); }, [start, ready]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const [saving, setSaving] = useState(false);
  if (!requests) return null;
  const pick = (e: any) => { const next = e.target.files?.[0]; if (next) setFile(next); e.target.value = ''; };
  const half = Math.round(Number(requests.due?.priceUah || 0) / 2);
  const submit = async () => {
    if (!from || !to) { toast.error('Вкажіть перший і останній день хвороби'); return; }
    if (!file) { toast.error('Додайте фото довідки'); return; }
    setSaving(true);
    try {
      await send('/api/parent/illness', 'POST', { date_from: from, date_to: to, file: await fileToDataUrl(file) });
      toast.success('Довідку надіслано тренеру');
      setOpen(false); setFrom(''); setTo(''); setFile(null);
      await reload();
    } catch (e: any) { toast.error(e?.message || 'Не вдалося прочитати файл'); } finally { setSaving(false); }
  };
  const field = 'mt-1 h-12 w-full rounded-xl border border-white/10 bg-black px-3 text-white outline-none focus:border-red-600';
  return (
    <section ref={box} className="scroll-mt-20 rounded-3xl border border-white/10 bg-zinc-900/50 p-5">
      <div className="flex items-start gap-3">
        <Stethoscope size={20} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <h3 className="font-bold">Хворіли пів місяця або довше?</h3>
          <p className="mt-0.5 text-sm text-zinc-400">З довідкою від лікаря половина абонемента ({uah(half)}) переноситься на наступний місяць.</p>
        </div>
      </div>
      {requests.illness.length > 0 && (
        <ul className="mt-4 divide-y divide-white/10 border-t border-white/10">
          {requests.illness.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 py-3 text-sm">
              <span className="shrink-0">{shortDate(i.date_from)}–{shortDate(i.date_to)}</span>
              <span className={`text-right font-semibold ${i.status === 'confirmed' ? 'text-emerald-400' : i.status === 'rejected' ? 'text-[#ff4d63]' : 'text-amber-300'}`}>
                {i.status === 'confirmed' ? `${uah(i.amount)} на ${MONTHS[i.apply_month - 1]}` : i.status === 'rejected' ? 'Не прийнято' : 'На перевірці'}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-4 h-12 w-full rounded-2xl border border-white/15 text-[15px] font-semibold active:bg-white/[0.06]">Надіслати довідку</button>
      ) : (
        <div className="mt-4 grid gap-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="min-w-0 text-sm text-zinc-400">Перший день<input type="date" max={requests.today} value={from} onChange={(e) => setFrom(e.target.value)} className={field} /></label>
            <label className="min-w-0 text-sm text-zinc-400">Останній день<input type="date" min={from} max={requests.today} value={to} onChange={(e) => setTo(e.target.value)} className={field} /></label>
          </div>
          {file ? (
            <div className="flex items-center gap-3 rounded-2xl border border-white/15 p-2 pr-1">
              {preview ? <img src={preview} alt="Довідка" className="h-20 w-16 shrink-0 rounded-xl object-cover" /> : <span className="grid h-20 w-16 shrink-0 place-items-center rounded-xl bg-white/10"><FileText size={24} /></span>}
              <span className="min-w-0 flex-1"><span className="block font-semibold">Довідку додано</span><span className="block text-sm text-zinc-400">Перевірте, щоб текст і печатку було видно</span></span>
              <button type="button" aria-label="Прибрати довідку" onClick={() => setFile(null)} className="grid h-11 w-11 shrink-0 place-items-center text-zinc-400"><X size={20} /></button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-white px-2 text-center text-[15px] font-bold text-black focus-within:ring-2 focus-within:ring-[#C8102E]"><Camera size={22} />Сфотографувати<input type="file" accept="image/*" capture="environment" onChange={pick} className="sr-only" /></label>
              <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/20 px-2 text-center text-[15px] font-bold focus-within:ring-2 focus-within:ring-[#C8102E]"><Paperclip size={22} />Завантажити<input type="file" accept="image/*,application/pdf" onChange={pick} className="sr-only" /></label>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setOpen(false)} className="h-12 rounded-2xl border border-white/15 font-semibold">Закрити</button>
            <button type="button" onClick={submit} disabled={saving} className="h-12 rounded-2xl bg-[#C8102E] font-semibold text-white disabled:opacity-60">{saving ? 'Надсилаємо…' : 'Надіслати'}</button>
          </div>
        </div>
      )}
    </section>
  );
};
