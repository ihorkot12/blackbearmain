import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { FileText, X, ChevronDown, ChevronUp, HeartPulse, Upload, Check } from 'lucide-react';
import { ClubEmblem } from '../components/ClubEmblem';
import { homePath } from '../lib/appMode';

type Doc = { key: string; title: string; required: boolean; version: number; text: string };
type Answers = Record<string, boolean | undefined>;

const parentHeaders = () => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${localStorage.getItem('parent_token') || ''}`,
});

// Згоди, які батьки ставлять під час реєстрації (до появи акаунта).
export const RegistrationConsents = ({ answers, onChange }: { answers: Answers; onChange: (a: Answers) => void }) => {
  const [docs, setDocs] = useState<Doc[]>([]);
  useEffect(() => {
    fetch('/api/documents').then((r) => (r.ok ? r.json() : null)).then((d) => setDocs(Array.isArray(d?.documents) ? d.documents : [])).catch(() => {});
  }, []);
  if (!docs.length) return null;
  return (
    <section className="space-y-3">
      <h3 className="text-base font-bold text-white">Договір і згоди</h3>
      {docs.map((d) => (
        <label key={d.key} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-black/60 p-4 cursor-pointer">
          <input
            type="checkbox"
            checked={answers[d.key] === true}
            onChange={(e) => onChange({ ...answers, [d.key]: e.target.checked })}
            className="mt-0.5 h-5 w-5 shrink-0 accent-red-600"
          />
          <span className="text-sm leading-relaxed text-zinc-300">
            {d.required ? 'Погоджуюсь' : 'Дозволяю'}:{' '}
            <a href={`/documents/${d.key}`} target="_blank" rel="noreferrer" className="text-white underline underline-offset-2">{d.title}</a>
            {!d.required && <span className="text-zinc-500"> (необов'язково)</span>}
          </span>
        </label>
      ))}
    </section>
  );
};

export const useRequiredDocKeys = () => {
  const [keys, setKeys] = useState<string[] | null>(null);
  useEffect(() => {
    // Поки список не завантажився (або не вдалося), реєстрацію не пускаємо: null = невідомо.
    fetch('/api/documents')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setKeys(Array.isArray(d?.documents) ? d.documents.filter((x: Doc) => x.required).map((x: Doc) => x.key) : null))
      .catch(() => setKeys(null));
  }, []);
  return keys;
};

export const submitConsents = async (answers: Answers, signedName: string) => {
  const payload: Record<string, boolean> = {};
  Object.entries(answers).forEach(([k, v]) => { payload[k] = v === true; });
  const res = await fetch('/api/parent/documents/accept', {
    method: 'POST',
    headers: parentHeaders(),
    body: JSON.stringify({ answers: payload, signed_name: signedName }),
  });
  return res.ok;
};

// Кабінет батьків: якщо договір чи обов'язкові згоди не підписані (або вийшла нова редакція) — картка і лист підписання.
export const ParentDocumentsCard = () => {
  const [state, setState] = useState<{ documents: Doc[]; children: any[] } | null>(null);
  const [fullDocs, setFullDocs] = useState<Doc[]>([]);
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<Answers>({});
  const [signedName, setSignedName] = useState(localStorage.getItem('parent_name') || '');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () => {
    fetch('/api/parent/documents', { headers: parentHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setState(d); })
      .catch(() => {});
  };
  useEffect(() => {
    load();
    fetch('/api/documents').then((r) => (r.ok ? r.json() : null)).then((d) => setFullDocs(d?.documents || [])).catch(() => {});
  }, []);

  const missing = useMemo(() => (state?.children || []).some((c: any) => c.missingRequired.length > 0), [state]);
  const mediaAnswer = useMemo(() => {
    const c = state?.children?.[0];
    return c?.documents?.find((d: any) => d.key === 'media_consent')?.accepted ?? null;
  }, [state]);

  useEffect(() => {
    if (!state) return;
    const init: Answers = {};
    state.documents.forEach((d) => {
      const allYes = state.children.every((c: any) => c.documents.find((x: any) => x.key === d.key)?.accepted === true);
      init[d.key] = allYes ? true : undefined;
    });
    setAnswers(init);
  }, [state]);

  if (!state) return null;

  const save = async () => {
    const requiredMissing = state.documents.filter((d) => d.required && answers[d.key] !== true);
    if (requiredMissing.length) {
      toast.error('Позначте договір і обов\'язкові згоди');
      return;
    }
    if (signedName.trim().length < 3) {
      toast.error('Вкажіть ПІБ того, хто підписує');
      return;
    }
    setSaving(true);
    const ok = await submitConsents(answers, signedName.trim()).catch(() => false);
    setSaving(false);
    if (!ok) {
      toast.error('Не вдалося зберегти. Спробуйте ще раз.');
      return;
    }
    toast.success('Договір і згоди підписано');
    setOpen(false);
    load();
  };

  return (
    <>
      {missing ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full text-left rounded-[1.5rem] border border-[#C8102E]/50 bg-[#C8102E]/10 p-5 flex items-center gap-4"
        >
          <FileText className="shrink-0 text-[#ff4d63]" size={22} />
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold text-white">Підпишіть договір і згоди</span>
            <span className="block text-sm text-zinc-400">Без цього тренер не зможе допустити дитину до тренувань. 1 хвилина.</span>
          </span>
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="w-full text-left rounded-[1.25rem] border border-white/10 px-5 py-4 flex items-center gap-3">
          <Check size={18} className="shrink-0 text-green-500" />
          <span className="flex-1 text-sm text-zinc-300">Договір і згоди підписано{mediaAnswer === false ? ' · фото й відео без згоди' : ''}</span>
          <span className="text-sm text-zinc-500">Відкрити</span>
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-[80] bg-black/80 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label="Договір і згоди">
          <div className="w-full sm:max-w-lg max-h-[92svh] overflow-y-auto rounded-t-[1.75rem] sm:rounded-[1.75rem] bg-zinc-950 border border-white/10 p-5 pb-[calc(20px+env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-white">Договір і згоди</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Закрити" className="w-10 h-10 rounded-full flex items-center justify-center text-zinc-400 hover:text-white"><X size={20} /></button>
            </div>
            <p className="mt-1 text-sm text-zinc-500">Діє для всіх дітей у вашому акаунті.</p>
            <div className="mt-4 space-y-3">
              {fullDocs.map((d) => (
                <div key={d.key} className="rounded-2xl border border-white/10">
                  <div className="flex items-start gap-3 p-4">
                    {d.required ? (
                      <input type="checkbox" aria-label={d.title} checked={answers[d.key] === true} onChange={(e) => setAnswers({ ...answers, [d.key]: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-red-600" />
                    ) : (
                      <span className="w-5 shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-[15px] font-semibold text-white">{d.title}</div>
                      <button type="button" onClick={() => setExpanded(expanded === d.key ? null : d.key)} className="mt-1 text-sm text-zinc-400 underline underline-offset-2 inline-flex items-center gap-1">
                        {expanded === d.key ? 'Згорнути' : 'Прочитати'} {expanded === d.key ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      </button>
                      {!d.required && (
                        <div className="mt-3 flex gap-2">
                          <button type="button" onClick={() => setAnswers({ ...answers, [d.key]: true })} className={`h-9 px-4 rounded-full text-sm font-semibold ${answers[d.key] === true ? 'bg-white text-black' : 'border border-white/15 text-zinc-300'}`}>Дозволяю</button>
                          <button type="button" onClick={() => setAnswers({ ...answers, [d.key]: false })} className={`h-9 px-4 rounded-full text-sm font-semibold ${answers[d.key] === false ? 'bg-white text-black' : 'border border-white/15 text-zinc-300'}`}>Не дозволяю</button>
                        </div>
                      )}
                    </div>
                  </div>
                  {expanded === d.key && (
                    <div className="border-t border-white/10 p-4 max-h-[40svh] overflow-y-auto whitespace-pre-line text-[13px] leading-relaxed text-zinc-300">{d.text}</div>
                  )}
                </div>
              ))}
            </div>
            <label className="mt-4 block">
              <span className="text-sm text-zinc-400">ПІБ того, хто підписує</span>
              <input value={signedName} onChange={(e) => setSignedName(e.target.value)} className="mt-1 w-full h-12 rounded-xl bg-black border border-white/10 px-4 text-[15px] text-white outline-none focus:border-red-600" />
            </label>
            <button type="button" onClick={save} disabled={saving} className="mt-4 w-full h-14 rounded-2xl bg-[#C8102E] hover:bg-[#a50d26] disabled:opacity-60 text-white text-[15px] font-semibold">
              {saving ? 'Збереження…' : 'Підписати'}
            </button>
            <p className="mt-3 text-xs text-zinc-500">Ми зберігаємо дату, час і ваш акаунт як підтвердження підпису.</p>
          </div>
        </div>
      )}
    </>
  );
};

// Зменшуємо фото довідки до 1600 px, щоб не вантажити 10-мегабайтні знімки з телефона.
export const fileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    if (file.type === 'application/pdf') {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(file);
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = reject;
    img.src = url;
  });

const formatDate = (v?: string | null) => (v ? new Date(v).toLocaleDateString('uk-UA') : '');
const daysLeft = (v: string) => Math.ceil((new Date(v).getTime() - Date.now()) / 86400000);

// Медогляд і страховка поточної дитини на головній батьків.
export const ParentHealthCard = ({ participantId }: { participantId?: number | null }) => {
  const [records, setRecords] = useState<any[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [kind, setKind] = useState<'medical' | 'insurance'>('medical');
  const [validUntil, setValidUntil] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () => {
    fetch('/api/parent/health', { headers: parentHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setRecords(Array.isArray(d?.records) ? d.records : []))
      .catch(() => {});
  };
  useEffect(() => { load(); }, [participantId]);

  if (!participantId) return null;
  const mine = records.filter((r) => Number(r.participant_id) === Number(participantId));
  const medical = mine.find((r) => r.kind === 'medical');
  const insurance = mine.find((r) => r.kind === 'insurance');

  const medState = !medical
    ? { tone: 'bad', text: 'Медогляду немає', sub: 'Завантажте фото довідки від лікаря.' }
    : daysLeft(medical.valid_until) < 0
      ? { tone: 'bad', text: `Медогляд закінчився ${formatDate(medical.valid_until)}`, sub: 'Завантажте нову довідку.' }
      : medical.status === 'pending'
        ? { tone: 'wait', text: `Довідка до ${formatDate(medical.valid_until)} на перевірці`, sub: 'Тренер перевірить найближчим часом.' }
        : daysLeft(medical.valid_until) <= 14
          ? { tone: 'warn', text: `Медогляд діє до ${formatDate(medical.valid_until)}`, sub: 'Скоро закінчиться — оновіть довідку.' }
          : { tone: 'ok', text: `Медогляд діє до ${formatDate(medical.valid_until)}`, sub: insurance && daysLeft(insurance.valid_until) >= 0 ? `Страховка до ${formatDate(insurance.valid_until)}` : '' };

  const save = async () => {
    if (!validUntil) { toast.error('Вкажіть, до якої дати діє довідка'); return; }
    setSaving(true);
    try {
      const data = file ? await fileToDataUrl(file) : null;
      const res = await fetch('/api/parent/health', {
        method: 'POST',
        headers: parentHeaders(),
        body: JSON.stringify({ participant_id: participantId, kind, valid_until: validUntil, file: data }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Помилка');
      toast.success('Довідку надіслано тренеру');
      setFormOpen(false);
      setFile(null);
      setValidUntil('');
      load();
    } catch (e: any) {
      toast.error(e?.message || 'Не вдалося завантажити');
    } finally {
      setSaving(false);
    }
  };

  const toneClass = medState.tone === 'bad' ? 'border-[#C8102E]/50 bg-[#C8102E]/10' : medState.tone === 'warn' ? 'border-amber-500/40 bg-amber-500/10' : 'border-white/10';

  return (
    <div className={`rounded-[1.5rem] border p-5 ${toneClass}`}>
      <div className="flex items-start gap-4">
        <HeartPulse size={22} className={`shrink-0 ${medState.tone === 'ok' ? 'text-green-500' : medState.tone === 'bad' ? 'text-[#ff4d63]' : 'text-amber-400'}`} />
        <div className="flex-1 min-w-0">
          <div className="text-[15px] font-semibold text-white">{medState.text}</div>
          {medState.sub && <div className="text-sm text-zinc-400">{medState.sub}</div>}
        </div>
        <button type="button" onClick={() => setFormOpen((v) => !v)} className="shrink-0 h-10 px-4 rounded-full border border-white/15 text-sm font-semibold text-white inline-flex items-center gap-2">
          <Upload size={15} /> Довідка
        </button>
      </div>
      {formOpen && (
        <div className="mt-4 grid gap-3">
          <div className="flex gap-2">
            {(['medical', 'insurance'] as const).map((k) => (
              <button key={k} type="button" onClick={() => setKind(k)} className={`h-9 px-4 rounded-full text-sm font-semibold ${kind === k ? 'bg-white text-black' : 'border border-white/15 text-zinc-300'}`}>
                {k === 'medical' ? 'Медогляд' : 'Страховка'}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="text-sm text-zinc-400">Діє до</span>
            <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="mt-1 w-full h-12 rounded-xl bg-black border border-white/10 px-4 text-[15px] text-white outline-none focus:border-red-600" />
          </label>
          <label className="block">
            <span className="text-sm text-zinc-400">Фото або PDF довідки</span>
            <input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} className="mt-1 block w-full text-sm text-zinc-300 file:mr-3 file:h-10 file:rounded-full file:border-0 file:bg-white file:px-4 file:text-black file:font-semibold" />
          </label>
          <button type="button" onClick={save} disabled={saving} className="h-12 rounded-xl bg-[#C8102E] hover:bg-[#a50d26] disabled:opacity-60 text-white text-[15px] font-semibold">
            {saving ? 'Надсилаємо…' : 'Надіслати тренеру'}
          </button>
        </div>
      )}
    </div>
  );
};

// Публічна сторінка документів: /documents і /documents/:key
export const DocumentsPage = () => {
  const { key } = useParams();
  const [docs, setDocs] = useState<Doc[]>([]);
  useEffect(() => {
    fetch('/api/documents').then((r) => (r.ok ? r.json() : null)).then((d) => setDocs(d?.documents || [])).catch(() => {});
  }, []);
  const doc = key ? docs.find((d) => d.key === key) : null;
  return (
    <div className="bb-calm min-h-[100svh] bg-black text-white">
      <header className="flex items-center gap-3 px-5 py-4 border-b border-white/10">
        <ClubEmblem size={36} />
        <Link to={homePath()} className="bb-keep-caps text-sm font-black uppercase tracking-tighter">Black Bear <span className="text-zinc-500">Dojo</span></Link>
      </header>
      <main className="mx-auto max-w-2xl px-5 py-8">
        {doc ? (
          <>
            <Link to="/documents" className="text-sm text-zinc-500">← Усі документи</Link>
            <h1 className="mt-3 text-2xl font-bold">{doc.title}</h1>
            <p className="mt-1 text-xs text-zinc-500">Редакція {doc.version}</p>
            <div className="mt-6 whitespace-pre-line text-[15px] leading-relaxed text-zinc-300">{doc.text}</div>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold">Договір і згоди</h1>
            <div className="mt-6 divide-y divide-white/10 rounded-2xl border border-white/10">
              {docs.map((d) => (
                <Link key={d.key} to={`/documents/${d.key}`} className="flex items-center justify-between gap-3 px-5 py-4">
                  <span className="text-[15px] text-white">{d.title}</span>
                  <span className="text-xs text-zinc-500">{d.required ? 'обов\'язково' : 'за бажанням'}</span>
                </Link>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
};
