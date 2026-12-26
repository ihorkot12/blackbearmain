import { useCallback, useEffect, useState } from 'react';
import { Copy, Send } from 'lucide-react';
import { toast } from 'sonner';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('parent_token') || ''}` });
const send = async (url: string, body: any) => {
  const res = await fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify(body) }).catch(() => null);
  const out = await res?.json().catch(() => ({}));
  if (!res?.ok) { toast.error(out?.error || 'Немає звʼязку. Спробуйте ще раз'); return false; }
  return true;
};

export type EventAnswers = { of: (id: number | string) => any | null; answer: (eventId: number | string, childId: number, going: boolean) => Promise<void> };
export const useEventAnswers = (childId?: number): EventAnswers => {
  const [list, setList] = useState<any[]>([]);
  const load = useCallback(() => { if (childId) fetch('/api/parent/event-entries', { headers: headers() }).then((r) => (r.ok ? r.json() : [])).then((d) => setList(Array.isArray(d) ? d : [])).catch(() => {}); }, [childId]);
  useEffect(load, [load]);
  return {
    of: (id) => list.find((e) => e.id === id) || null,
    answer: async (eventId, kid, going) => { if (await send(`/api/parent/event-entries/${eventId}`, { participant_id: kid, going })) { toast.success(going ? 'Записали. Чекаємо вас' : 'Зрозуміли, не цього разу'); load(); } },
  };
};
/** «Будемо» або «Не будемо» під подією, окремо для кожної дитини. */
export const EventAnswer = ({ id, answers, price }: { id: number | string; answers: EventAnswers; price: number | null }) => {
  const [busy, setBusy] = useState(false);
  const e = answers.of(id);
  if (!e || (!e.open && !e.kids.some((k: any) => k.status))) return null;
  const go = async (kid: number, going: boolean) => { setBusy(true); await answers.answer(id, kid, going); setBusy(false); };
  return (
    <div className="mt-3 space-y-3">
      {e.kids.map((k: any) => (
        <div key={k.id}>
          {e.kids.length > 1 && <p className="mb-1.5 text-sm font-semibold text-zinc-300">{k.name}</p>}
          {e.open ? <div className="grid grid-cols-2 gap-2">{[[true, 'Будемо', 'going'], [false, 'Не будемо', 'declined']].map(([v, name, s]) => <button key={String(s)} type="button" disabled={busy} aria-pressed={k.status === s} onClick={() => k.status !== s && go(k.id, v as boolean)} className={`min-h-12 rounded-2xl font-bold disabled:opacity-60 ${k.status === s ? (v ? 'bg-emerald-600 text-white' : 'bg-white/15 text-white') : v ? 'bg-white text-black' : 'border border-white/20 text-zinc-200'}`}>{String(name)}</button>)}</div>
            : <p className="text-sm font-semibold">{k.status === 'going' ? 'Ви записані' : 'Ви відмовились'}</p>}
          {k.status === 'going' && (e.exam || (price || 0) > 0) && <p className="mt-1.5 text-sm text-zinc-400">{[e.exam && (k.allowed === true ? 'Тренер допустив до іспиту' : k.allowed === false ? 'Тренер радить ще підготуватись, напишіть йому' : 'Допуск дасть тренер'), (price || 0) > 0 && (k.paid ? 'внесок отримано' : 'внесок передайте тренеру')].filter(Boolean).join(', ')}.</p>}
        </div>
      ))}
    </div>
  );
};

export const ReferralCard = () => {
  const [data, setData] = useState<any>(null);
  useEffect(() => { let live = true; fetch('/api/parent/referral', { headers: headers() }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (live) setData(d); }).catch(() => {}); return () => { live = false; }; }, []);
  if (!data?.code) return null;
  const link = `https://shin-karate.kyiv.ua/?ref=${data.code}`;
  const text = `Ми займаємось кіокушин карате в Black Bear Dojo. Перше заняття безкоштовне, запис тут: ${link}`;
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast.success('Скопійовано'); } catch { toast.error('Не скопіювалось'); } };
  const share = async () => { if (navigator.share) { try { await navigator.share({ text }); } catch { /* закрили вікно */ } } else copy(); };
  return (
    <section className="rounded-3xl border border-white/10 bg-zinc-900/50 p-5">
      <h2 className="text-xl font-bold">Приведи друга</h2>
      <p className="mt-1 text-zinc-300">Надішліть посилання знайомим. Тренер побачить, що порадили ви.</p>
      <div className="mt-4 grid grid-cols-2 gap-2"><button type="button" onClick={share} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white font-bold text-black"><Send size={17} />Надіслати</button><button type="button" onClick={copy} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-white/20 font-semibold"><Copy size={17} />Копіювати</button></div>
      {data.leads > 0 && <p className="mt-3 text-sm text-zinc-300">За вашим посиланням записались: {data.leads}, займаються: {data.students}.</p>}
    </section>
  );
};

export const SurveyCard = () => {
  const [open, setOpen] = useState(false);
  const [score, setScore] = useState(0);
  const [good, setGood] = useState('');
  const [better, setBetter] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; fetch('/api/parent/survey', { headers: headers() }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (live) setOpen(Boolean(d?.open)); }).catch(() => {}); return () => { live = false; }; }, []);
  if (!open) return null;
  const save = async () => { setBusy(true); const ok = await send('/api/parent/survey', { score, good, better }); setBusy(false); if (ok) { toast.success('Дякуємо! Тренер прочитає'); setOpen(false); } };
  const area = 'mt-1.5 w-full rounded-2xl border border-white/15 bg-black px-4 py-3 text-base text-white outline-none focus:border-white/50';
  return (
    <section className="rounded-3xl border border-white/15 bg-zinc-900/60 p-5">
      <h2 className="text-xl font-bold">Як вам у клубі?</h2>
      <p className="mt-1 text-sm text-zinc-400">Відповідь читає лише головний тренер.</p>
      <div className="mt-4 grid grid-cols-5 gap-2" role="group" aria-label="Оцінка від 1 до 5">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={score === n} onClick={() => setScore(n)} className={`h-14 rounded-2xl text-xl font-black ${score === n ? 'bg-white text-black' : 'border border-white/20'}`}>{n}</button>)}</div>
      <div className="mt-1.5 flex justify-between text-sm text-zinc-400"><span>погано</span><span>чудово</span></div>
      {score > 0 && <div className="mt-4 space-y-4"><label className="block text-sm font-semibold text-zinc-300">Що подобається<textarea rows={2} maxLength={1000} value={good} onChange={(e) => setGood(e.target.value)} className={area} /></label><label className="block text-sm font-semibold text-zinc-300">Що покращити<textarea rows={2} maxLength={1000} value={better} onChange={(e) => setBetter(e.target.value)} className={area} /></label><button type="button" disabled={busy} onClick={save} className="min-h-12 w-full rounded-2xl bg-[#C8102E] font-bold disabled:opacity-50">Надіслати</button></div>}
    </section>
  );
};
