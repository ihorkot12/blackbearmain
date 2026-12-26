import { useState } from 'react';
import { Phone } from 'lucide-react';
import { toast } from 'sonner';
import { plural } from './RatingScreen';
import { Empty, Loading, box, dayText, field, ghost, label, red, sendAdmin, useAdmin } from './ui';

const cell = (name: string, value: any, note?: any) => <div className="bg-zinc-950 px-5 py-4"><p className="text-sm text-zinc-400">{name}</p><p className="mt-0.5 text-2xl font-black">{value}</p>{note && <p className="mt-0.5 text-sm text-zinc-400">{note}</p>}</div>;
const grid = 'grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 lg:grid-cols-4';

/** План набору: скільки ще треба, де вільні місця, хто в черзі і хто привів друзів. */
export const GrowthTab = ({ onOpen }: { onOpen: (tab: string, action?: string) => void }) => {
  const { data, failed, load } = useAdmin('/api/admin/growth');
  const [form, setForm] = useState<any>(null);
  if (!data) return <Loading failed={failed} load={load} />;
  const { plan } = data;
  const save = async (e: any) => { e.preventDefault(); if (await sendAdmin('PUT', '/api/admin/growth', form)) { toast.success('План збережено'); setForm(null); load(); } };
  const short = data.places > 0 && data.places < plan.target;
  return (
    <>
      <section className={`${box} p-5`}>
        <div className="flex items-baseline justify-between gap-3"><h3 className="text-lg font-bold">{data.students} з {plan.target} учнів</h3><button type="button" onClick={() => setForm({ target: plan.target, until: plan.until })} className="min-h-11 text-sm font-semibold text-zinc-300 underline underline-offset-4">Змінити ціль</button></div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${data.students} з ${plan.target}`}><div className="h-full rounded-full bg-[#C8102E]" style={{ width: `${Math.min(100, (data.students / plan.target) * 100)}%` }} /></div>
        <p className="mt-2 text-sm text-zinc-400">Ціль до {dayText(plan.until)} {plan.until.slice(0, 4)}.</p>
        {form && <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><label className={label}>Скільки учнів<input inputMode="numeric" className={field} value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value.replace(/\D/g, '') })} /></label><label className={label}>До якої дати<input type="date" className={field} value={form.until} onChange={(e) => setForm({ ...form, until: e.target.value })} /></label><button className={red}>Зберегти</button></form>}
      </section>
      <section className={grid}>
        {cell('Треба на місяць', data.per_month, data.churn === null ? 'без урахування тих, хто піде' : `з них ${data.churn} на заміну тих, хто йде`)}
        {cell('Цього місяця', `+${data.joined}`, data.gone ? `пішло ${data.gone}` : 'ніхто не пішов')}
        {cell('Заявок треба', data.leads_needed ?? '—', data.rate === null ? 'порахуємо після 10 заявок' : `учнями стають ${data.rate}%`)}
        {cell('Місць у групах', data.places || '—', short ? `для цілі бракує ${plan.target - data.places}` : null)}
      </section>
      {short && <p className="rounded-2xl border border-amber-400/40 bg-amber-400/10 px-5 py-3 text-amber-100">У групах разом {plural(data.places, 'місце', 'місця', 'місць')}, а ціль {plan.target}. Потрібна ще група або більша місткість.</p>}
      <section>
        <h3 className="mb-2 px-1 text-lg font-bold">Куди набирати</h3>
        <ul className={`${box} divide-y divide-white/10`}>{[...data.groups].sort((a: any, b: any) => (b.capacity - b.students) - (a.capacity - a.students)).map((g: any) => { const free = (g.capacity || 0) - g.students; return <li key={g.id}><button type="button" onClick={() => onOpen(g.waiting ? 'leads' : 'groups')} className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left"><span className="min-w-0"><span className="block truncate font-bold">{g.name}</span><span className="block text-sm text-zinc-400">{[g.coach || 'без тренера', g.waiting > 0 && `у черзі ${g.waiting}`].filter(Boolean).join(', ')}</span></span><span className={`shrink-0 font-bold ${free > 0 ? '' : 'text-amber-300'}`}>{!g.capacity ? 'місткість не вказана' : free > 0 ? plural(free, 'місце', 'місця', 'місць') : 'повна'}</span></button></li>; })}</ul>
      </section>
      <section>
        <h3 className="mb-2 px-1 text-lg font-bold">Хто приводить друзів</h3>
        {data.referrals.length === 0 ? <Empty>Ще ніхто. Посилання «Приведи друга» є у батьків у розділі «Сімʼя і доступи».</Empty> : <ul className={`${box} divide-y divide-white/10`}>{data.referrals.map((r: any) => <li key={r.name} className="flex justify-between gap-4 px-5 py-3.5"><span className="font-bold">Родина: {r.name}</span><span className="shrink-0 text-sm text-zinc-300">{plural(r.leads, 'заявка', 'заявки', 'заявок')}, {plural(r.students, 'учень', 'учні', 'учнів')}</span></li>)}</ul>}
      </section>
    </>
  );
};

/** Думка батьків: одна оцінка і два речення раз на сезон. */
export const SurveyTab = () => {
  const { data, failed, load } = useAdmin('/api/admin/surveys');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  if (!data) return <Loading failed={failed} load={load} />;
  const live = data.surveys.find((s: any) => !s.closed_at);
  const start = async () => { setBusy(true); const out = await sendAdmin('POST', '/api/admin/surveys', { notify }); setBusy(false); if (out) { toast.success(out.told ? `Опитування почато, написано родинам: ${out.told}` : 'Опитування почато'); load(); } };
  const stop = async () => { if (!window.confirm('Завершити опитування? Нові відповіді не прийматимуться.')) return; setBusy(true); const ok = await sendAdmin('POST', `/api/admin/surveys/${live.id}/close`); setBusy(false); if (ok) load(); };
  return (
    <>
      {!live && <section className={`${box} space-y-4 p-5`}><h3 className="text-lg font-bold">Опитування батьків</h3><p className="text-zinc-300">Батьки бачать на головній кабінету картку: оцінка від 1 до 5, що подобається, що покращити. Одна відповідь від родини. Читаєте лише ви.</p><label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-6 w-6 accent-[#C8102E]" />Написати батькам ({plural(data.families, 'родина', 'родини', 'родин')})</label><button type="button" disabled={busy} onClick={start} className={`${red} w-full sm:w-auto`}>Почати опитування</button></section>}
      {data.surveys.map((s: any) => (
        <section key={s.id}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1"><h3 className="text-lg font-bold">{s.closed_at ? `Опитування, ${dayText(s.opened_at)}` : 'Опитування триває'}</h3>{!s.closed_at && <button type="button" disabled={busy} onClick={stop} className={ghost}>Завершити</button>}</div>
          <div className={`${grid} lg:grid-cols-2`}>{cell('Середня оцінка', s.average ?? '—', 'з 5')}{cell('Відповіли', s.answers.length, `з ${plural(data.families, 'родини', 'родин', 'родин')}`)}</div>
          {s.answers.length > 0 && <ul className={`${box} mt-3 divide-y divide-white/10`}>{s.answers.map((a: any) => <li key={a.participant_id} className="flex items-start gap-4 px-5 py-4"><span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-black ${a.score <= 3 ? 'bg-[#C8102E]' : 'bg-white/10'}`}>{a.score}</span><div className="min-w-0 flex-1"><p className="font-bold">{a.parent_name || a.name}</p><p className="text-sm text-zinc-400">{[a.name, a.group_name].filter(Boolean).join(', ')}</p>{a.good && <p className="mt-1.5">Подобається: {a.good}</p>}{a.better && <p className="mt-1.5">Покращити: {a.better}</p>}</div>{a.score <= 3 && a.phone && <a href={`tel:${a.phone}`} aria-label={`Подзвонити: ${a.parent_name || a.name}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-black"><Phone size={17} /></a>}</li>)}</ul>}
        </section>
      ))}
    </>
  );
};
