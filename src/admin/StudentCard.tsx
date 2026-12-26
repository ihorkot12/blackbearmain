import { useEffect, useState } from 'react';
import { Copy, KeyRound, MessageSquare, Pencil, Phone, RefreshCw, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import { getBeltColorClass, hasSilverStripe, normalizeBeltName } from '../belts';
import { plural } from './RatingScreen';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` });
const day = (iso: string) => new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' });
const MARK: Record<string, [string, string]> = {
  present: ['Був', 'bg-emerald-600 text-white'], late: ['Запізнився', 'bg-amber-500 text-black'],
  absent: ['Не був', 'bg-[#C8102E] text-white'], excused: ['Поважна причина', 'bg-white/15 text-white'],
};

/** Вхід для батьків: видно один раз, тому одразу можна скопіювати або надіслати. */
export const AccessDialog = ({ access, onClose }: { access: any; onClose: () => void }) => {
  const text = `Кабінет Black Bear Dojo: ${access.url || `${window.location.origin}/parent`}\nЛогін: ${access.login}\nПароль: ${access.password}`;
  const copy = () => navigator.clipboard?.writeText(text).then(() => toast.success('Скопійовано')).catch(() => window.prompt('Скопіюйте вхід', text));
  const share = () => ((navigator as any).share ? (navigator as any).share({ text }).catch(() => {}) : copy());
  return (
    <div className="fixed inset-0 z-[130] flex items-end justify-center bg-black/85 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Вхід для батьків">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-zinc-950 p-6 text-white">
        <h3 className="text-2xl font-black">Вхід для батьків</h3>
        {access.name && <p className="mt-1 text-zinc-400">{access.name}</p>}
        <dl className="mt-5 divide-y divide-white/10 rounded-2xl border border-white/10">
          <div className="flex items-baseline justify-between gap-4 px-4 py-3"><dt className="text-zinc-400">Логін</dt><dd className="break-all text-right font-bold">{access.login}</dd></div>
          <div className="flex items-baseline justify-between gap-4 px-4 py-3"><dt className="text-zinc-400">Пароль</dt><dd className="text-xl font-bold tabular-nums tracking-wide">{access.password}</dd></div>
        </dl>
        <p className="mt-3 text-sm text-zinc-400">{access.telegram ? 'Батькам уже надіслано в Telegram. ' : ''}Пароль видно лише зараз. Батьки можуть змінити його у своєму кабінеті.</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={share} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-white font-bold text-black"><Send size={18} />Надіслати</button>
          <button type="button" onClick={copy} className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-white/15 font-bold"><Copy size={18} />Скопіювати</button>
        </div>
        <button type="button" onClick={onClose} className="mt-2 h-12 w-full rounded-2xl font-semibold text-zinc-300">Готово</button>
      </div>
    </div>
  );
};

export const makeParentPassword = async (p: { id: number; name: string }): Promise<any | null> => {
  if (!window.confirm(`Створити новий пароль для батьків: ${p.name}? Старий перестане діяти.`)) return null;
  const res = await fetch('/api/parent/send-credentials', { method: 'POST', headers: headers(), body: JSON.stringify({ participantId: p.id }) }).catch(() => null);
  const data = await res?.json().catch(() => ({}));
  if (!res?.ok) { toast.error(data?.error || 'Немає звʼязку. Спробуйте ще раз'); return null; }
  return { ...data, name: p.name };
};

/** Коротка картка учня: усе, що тренеру треба знати й зробити, без форми на два екрани. */
export const StudentCard = ({ student, onClose, onEdit, onChat, onCash }: { student: any; onClose: () => void; onEdit: () => void; onChat: () => void; onCash: () => void }) => {
  const [info, setInfo] = useState<any>(null);
  const [failed, setFailed] = useState(false);
  const [access, setAccess] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/admin/student/${student.id}`, { headers: headers() }).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { if (live) setInfo(d); }).catch(() => { if (live) setFailed(true); });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => { live = false; window.removeEventListener('keydown', esc); };
  }, [student.id]);

  const phone = student.parent_phone || student.phone;
  const paid = student.payment_status === 'paid';
  const act = 'flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 text-sm font-semibold text-zinc-200 active:bg-white/10';
  const line = (label: string, value: any, tone = '') => <div className="flex items-baseline justify-between gap-4 px-4 py-3"><dt className="shrink-0 text-zinc-400">{label}</dt><dd className={`text-right font-semibold ${tone}`}>{value}</dd></div>;
  const seen = info ? Number(info.present) + Number(info.absent) : 0;

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/85 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={student.name} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-zinc-950 p-5 pb-8 text-white sm:rounded-3xl sm:p-7">
        <div className="flex items-start gap-3">
          <span className={`relative mt-1 h-12 w-2.5 shrink-0 overflow-hidden rounded-full ${getBeltColorClass(student.belt)}`}>{hasSilverStripe(student.belt) && <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-zinc-200" />}</span>
          <div className="min-w-0 flex-1">
            <h3 className="text-2xl font-black leading-tight">{student.name}</h3>
            <p className="mt-1 text-zinc-400">{[student.age ? plural(Number(student.age), 'рік', 'роки', 'років') : '', student.group_name || 'без групи', normalizeBeltName(student.belt)].filter(Boolean).join(', ')}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Закрити" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10"><X size={18} /></button>
        </div>

        {info?.health && <p className="mt-4 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-amber-100">Здоровʼя: {info.health}</p>}

        <div className="mt-5 grid grid-cols-4 gap-2">
          {phone ? <a href={`tel:${String(phone).replace(/[^\d+]/g, '')}`} className={act}><Phone size={19} />Дзвінок</a> : <span className={`${act} opacity-40`}><Phone size={19} />Дзвінок</span>}
          <button type="button" onClick={onChat} className={act}><MessageSquare size={19} />Чат</button>
          <button type="button" disabled={busy} onClick={async () => { setBusy(true); setAccess(await makeParentPassword(student)); setBusy(false); }} className={act}><KeyRound size={19} />Вхід</button>
          <button type="button" onClick={onEdit} className={act}><Pencil size={19} />Змінити</button>
        </div>

        <dl className="mt-5 divide-y divide-white/10 rounded-3xl border border-white/10">
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div><dt className="text-zinc-400">Цей місяць</dt><dd className={`font-bold ${paid ? 'text-emerald-400' : 'text-[#ff6b7d]'}`}>{paid ? 'Оплачено' : info?.due > 0 ? `Не оплачено, ${info.due} грн` : 'Не оплачено'}</dd></div>
            {!paid && <button type="button" onClick={onCash} className="min-h-12 shrink-0 rounded-2xl bg-white px-5 font-bold text-black">Готівка</button>}
          </div>
          {info && line('За 60 днів', seen ? `був ${info.present} з ${seen}` : 'відміток немає')}
          {info?.last_present && line('Останнє тренування', day(info.last_present))}
          {line('Бали', student.rank_points || 0)}
          {info?.medical_until && line('Медогляд до', day(info.medical_until), info.medical_expired ? 'text-[#ff6b7d]' : '')}
          {info && !info.medical_until && line('Медогляд', 'немає', 'text-amber-300')}
          {student.parent_name && line('Батьки', student.parent_name)}
          {phone && line('Телефон', phone)}
        </dl>

        {!info && !failed && <div className="flex justify-center py-6"><RefreshCw className="animate-spin text-zinc-500" size={22} /></div>}
        {failed && <p className="py-4 text-center text-zinc-400">Відвідування й медогляд не завантажились. Перевірте інтернет.</p>}
        {info?.marks?.length > 0 && (
          <div className="mt-5">
            <h4 className="font-bold">Останні відмітки</h4>
            <ul className="mt-2 flex flex-wrap gap-2">
              {info.marks.map((m: any) => <li key={m.date} title={MARK[m.status]?.[0]} className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${MARK[m.status]?.[1] || 'bg-white/10'}`}>{day(m.date)}</li>)}
            </ul>
            <p className="mt-2 text-sm text-zinc-500">Зелене: був. Червоне: не був. Жовте: запізнився. Сіре: поважна причина.</p>
          </div>
        )}
        {info?.payments?.length > 0 && (
          <div className="mt-5">
            <h4 className="font-bold">Останні оплати</h4>
            <ul className="mt-1 divide-y divide-white/10">{info.payments.map((p: any) => <li key={p.id} className="flex justify-between py-2.5"><span className="text-zinc-400">{day(p.date)}, {p.method === 'cash' ? 'готівка' : 'картка'}</span><span className="font-semibold tabular-nums">{Number(p.amount).toLocaleString('uk-UA')} грн</span></li>)}</ul>
          </div>
        )}
      </div>
      {access && <AccessDialog access={access} onClose={() => setAccess(null)} />}
    </div>
  );
};
