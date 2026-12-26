import { useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { NewContact } from './ManagerHome';
import { plural } from './RatingScreen';
import { Empty, Loading, Sheet, Title, box, dayText, field, ghost, label, red, sendAdmin, useAdmin } from './ui';

const TONE: Record<string, string> = { idea: 'border border-white/20 text-zinc-200', work: 'bg-white/15 text-white', review: 'bg-amber-400 text-black', approved: 'bg-emerald-600 text-white', published: 'border border-emerald-500/60 text-emerald-300' };
const move = (iso: string, days: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const COUNT: Record<string, [string, string, string]> = { reels: ['рілс', 'рілси', 'рілсів'], carousel: ['карусель', 'каруселі', 'каруселей'], post: ['фото', 'фото', 'фото'], story: ['сторіс', 'сторіс', 'сторіс'] };
const n = (v: any) => (v === null || v === undefined ? '' : Number(v).toLocaleString('uk-UA'));

/** Instagram: план тижня, ідеї, перевірка головним тренером і цифри. */
export const Smm = () => {
  const [week, setWeek] = useState('');
  const { data, failed, load } = useAdmin(`/api/admin/manager/content${week ? `?week=${week}` : ''}`);
  const [post, setPost] = useState<any>(null);
  const [numbers, setNumbers] = useState<any>(null);
  const [contact, setContact] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!data) return <div className="space-y-5"><Title>Instagram</Title><Loading failed={failed} load={load} /></div>;
  const owner = data.owner;
  const days = Array.from({ length: 7 }, (_, i) => move(data.from, i));
  const current = data.weeks[data.weeks.length - 1];
  const before = data.weeks[data.weeks.length - 2];
  const toReview = data.posts.filter((p: any) => p.status === 'review').length;
  const counts = Object.keys(data.formats).map((f) => { const c = data.posts.filter((p: any) => p.format === f).length; return c ? plural(c, ...COUNT[f]) : ''; }).filter(Boolean).join(', ');
  const blank = (date: string) => ({ date, time: '', format: 'post', title: '', body: '', media: '', url: '', status: date ? 'work' : 'idea' });
  const save = async (patch: any = {}, done = 'Збережено') => {
    if (!post.title.trim()) { toast.error('Напишіть, про що публікація'); return; }
    setBusy(true);
    const { id, status, answer, created_by, ...rest } = post;
    const out = id ? await sendAdmin('PUT', `/api/admin/manager/posts/${id}`, { ...rest, ...patch }) : await sendAdmin('POST', '/api/admin/manager/posts', rest);
    // Нову публікацію спершу записуємо, тоді міняємо стан.
    const ok = out && !id && patch.status ? await sendAdmin('PUT', `/api/admin/manager/posts/${out.id}`, patch) : out;
    setBusy(false);
    if (out) { if (ok) toast.success(id && status === 'approved' && out.status === 'review' ? 'Текст змінено, публікація знову на перевірці' : done); setPost(null); load(); }
  };
  const remove = async () => { if (window.confirm(`Видалити «${post.title}» назавжди?`) && await sendAdmin('DELETE', `/api/admin/manager/posts/${post.id}`)) { setPost(null); load(); } };
  const approve = async () => { setBusy(true); const out = await sendAdmin('POST', '/api/admin/manager/posts/approve', { week: data.from }); setBusy(false); if (out) { toast.success(`Затверджено: ${out.count}`); load(); } };
  const saveNumbers = async () => { setBusy(true); const ok = await sendAdmin('PUT', '/api/admin/manager/content-week', { week: data.from, ...numbers }); setBusy(false); if (ok) { toast.success('Цифри записано'); setNumbers(null); load(); } };
  const set = (patch: any) => setPost((p: any) => ({ ...p, ...patch }));
  const row = (p: any) => <button key={p.id} type="button" onClick={() => setPost({ ...p, time: p.time || '', body: p.body || '', media: p.media || '', url: p.url || '', date: p.date || '' })} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-white/[0.05] px-4 py-2.5 text-left hover:bg-white/10"><span className="min-w-0 flex-1"><span className="block font-semibold">{p.title}</span><span className="block text-sm text-zinc-400">{[data.formats[p.format], p.time].filter(Boolean).join(', ')}</span>{p.answer && p.status === 'work' && <span className="mt-1 block text-sm font-semibold text-amber-200">Виправити: {p.answer}</span>}</span><span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${TONE[p.status]}`}>{data.states[p.status]}</span></button>;
  const stat = (name: string, key: string) => { const v = current[key]; const d = v !== null && v !== undefined && before?.[key] !== null && before?.[key] !== undefined ? v - before[key] : null; return <div key={key} className="bg-zinc-950 px-5 py-4"><p className="text-sm text-zinc-400">{name}</p><p className="mt-0.5 text-2xl font-black tabular-nums">{v === null || v === undefined ? 'не вписано' : n(v)}</p>{d !== null && d !== 0 && <p className={`text-sm font-semibold ${d > 0 ? 'text-emerald-400' : 'text-amber-300'}`}>{d > 0 ? `+${n(d)}` : `−${n(-d)}`} за тиждень</p>}</div>; };
  return (
    <div className="max-w-5xl space-y-6 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4"><Title text="План публікацій. Виходить лише те, що затвердив головний тренер.">Instagram</Title><div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto"><button type="button" onClick={() => setPost(blank(days.includes(data.today) ? data.today : data.from))} className={red}><Plus size={19} />Публікація</button><button type="button" onClick={() => setContact(true)} className={ghost}>З Direct</button></div></div>

      <div className="flex items-center justify-between gap-3">
        <button type="button" aria-label="Попередній тиждень" onClick={() => setWeek(move(data.from, -7))} className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15"><ChevronLeft size={20} /></button>
        <div className="text-center"><p className="text-lg font-bold">{dayText(days[0])} – {dayText(days[6])}</p><p className="text-sm text-zinc-400">{counts || 'ще нічого не заплановано'}</p></div>
        <button type="button" aria-label="Наступний тиждень" onClick={() => setWeek(move(data.from, 7))} className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15"><ChevronRight size={20} /></button>
      </div>
      {toReview > 0 && (owner ? <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-white p-5 text-black"><p className="min-w-0 flex-1 basis-56 font-semibold">На вашу перевірку цього тижня: {toReview}. Відкрийте, щоб прочитати, або затвердіть усе разом.</p><button type="button" disabled={busy} onClick={approve} className="min-h-12 rounded-2xl bg-[#C8102E] px-5 font-bold text-white disabled:opacity-50">Затвердити тиждень</button></div> : <p className="rounded-3xl border border-amber-400/40 bg-amber-400/10 px-5 py-4 text-amber-100">Чекають перевірки головного тренера: {toReview}.</p>)}
      {owner && toReview === 0 && data.review.n > 0 && <button type="button" onClick={() => setWeek(data.review.first)} className={`${ghost} w-full`}>На перевірці в інші тижні: {data.review.n}</button>}

      <ol className={`${box} divide-y divide-white/10`}>{days.map((d) => { const list = data.posts.filter((p: any) => p.date === d); return (
        <li key={d} className="px-4 py-3 sm:flex sm:items-start sm:gap-5 sm:px-5"><div className="flex items-center justify-between sm:w-44 sm:pt-2.5"><p className={`font-bold ${d === data.today ? 'text-[#ff5a6e]' : ''}`}>{dayText(d, true)}</p><button type="button" aria-label={`Додати на ${dayText(d)}`} onClick={() => setPost(blank(d))} className="flex h-11 w-11 items-center justify-center rounded-full text-zinc-300"><Plus size={19} /></button></div><div className="min-w-0 flex-1 space-y-2">{list.map(row)}</div></li>); })}</ol>

      <section><div className="mb-2 flex min-h-11 items-center justify-between px-1"><h3 className="text-lg font-bold">Ідеї без дати</h3><button type="button" onClick={() => setPost(blank(''))} className="flex min-h-11 items-center gap-1.5 font-semibold"><Plus size={18} />Ідея</button></div>{data.ideas.length ? <div className="space-y-2">{data.ideas.map(row)}</div> : <Empty>Запишіть сюди все, що спало на думку. Дату поставите пізніше.</Empty>}</section>

      <section><div className="mb-2 flex min-h-11 items-center justify-between px-1"><h3 className="text-lg font-bold">Цифри тижня</h3><button type="button" onClick={() => setNumbers({ followers: current.followers ?? '', reach: current.reach ?? '', messages: current.messages ?? '' })} className="min-h-11 font-semibold">Вписати</button></div>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 lg:grid-cols-4">{stat('Підписники', 'followers')}{stat('Охоплення', 'reach')}{stat('Звернення в Direct', 'messages')}{stat('Заявки з Instagram', 'instagram')}</div></section>

      {post && (
        <Sheet title={post.id ? 'Публікація' : post.date ? 'Нова публікація' : 'Нова ідея'} text={post.id ? data.states[post.status] : undefined} onClose={() => setPost(null)}>
          <div className="space-y-4">
            {post.answer && <p className="border-l-2 border-amber-400 pl-4 text-amber-100">Головний тренер: {post.answer}</p>}
            <div className="grid grid-cols-4 gap-2">{Object.entries(data.formats as Record<string, string>).map(([k, name]) => <button key={k} type="button" aria-pressed={post.format === k} onClick={() => set({ format: k })} className={`min-h-12 rounded-2xl px-1 text-sm font-semibold ${post.format === k ? 'bg-white text-black' : 'border border-white/15'}`}>{name}</button>)}</div>
            <label className={label}>Про що<input maxLength={160} className={field} value={post.title} onChange={(e) => set({ title: e.target.value })} /></label>
            <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-3"><label className={label}>Дата виходу<input type="date" className={field} value={post.date} onChange={(e) => set({ date: e.target.value })} /></label><label className={label}>Час<input type="time" className={field} value={post.time} onChange={(e) => set({ time: e.target.value })} /></label></div>
            <label className={label}>Текст<textarea rows={8} maxLength={6000} className={`${field} h-auto py-3 leading-relaxed`} value={post.body} onChange={(e) => set({ body: e.target.value })} /></label>
            <label className={label}>Посилання на фото чи відео<input inputMode="url" maxLength={500} className={field} value={post.media} onChange={(e) => set({ media: e.target.value })} placeholder="Google Диск, Canva" /></label>
            {/^https?:\/\//i.test(post.media) && <a href={post.media} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4"><ExternalLink size={17} />Відкрити матеріал</a>}
            <p className="text-sm text-zinc-400">Є діти в кадрі? Перевірте згоду на фото в розділі «Діти».</p>
            {(post.status === 'approved' || post.status === 'published') && <label className={label}>Посилання на публікацію<input inputMode="url" maxLength={500} className={field} value={post.url} onChange={(e) => set({ url: e.target.value })} /></label>}
            <div className="grid gap-2 pt-2">
              {owner && post.status === 'review' && <><button type="button" disabled={busy} onClick={() => save({ status: 'approved' }, 'Затверджено')} className={red}>Затвердити</button><button type="button" disabled={busy} onClick={() => { const answer = window.prompt('Що виправити?'); if (answer?.trim()) save({ status: 'work', answer: answer.trim() }, 'Повернуто на правки'); }} className={ghost}>Повернути на правки</button></>}
              {owner && post.id && ['idea', 'work'].includes(post.status) && post.date && <button type="button" disabled={busy} onClick={() => save({ status: 'approved' }, 'Затверджено')} className={red}>Затвердити</button>}
              {!owner && ['idea', 'work'].includes(post.status) && post.date && <button type="button" disabled={busy} onClick={() => save({ status: 'review' }, 'Надіслано на перевірку')} className={red}>На перевірку</button>}
              {post.status === 'approved' && <button type="button" disabled={busy} onClick={() => save({ status: 'published' }, 'Відмічено: вийшло')} className={red}>Уже вийшло в Instagram</button>}
              <button type="button" disabled={busy} onClick={() => save(post.id && post.status === 'idea' && post.date ? { status: 'work' } : {})} className={ghost}>Зберегти</button>
              {post.id && <button type="button" onClick={remove} className="flex min-h-11 items-center justify-center gap-2 font-semibold text-zinc-400"><Trash2 size={17} />Видалити</button>}
            </div>
          </div>
        </Sheet>
      )}
      {numbers && (
        <Sheet title="Цифри тижня" text={`${dayText(days[0])} – ${dayText(days[6])}. Беруться зі статистики Instagram.`} onClose={() => setNumbers(null)}>
          <div className="space-y-4">{[['followers', 'Підписники на кінець тижня'], ['reach', 'Охоплення за тиждень'], ['messages', 'Скільки людей написало в Direct']].map(([k, name]) => <label key={k} className={label}>{name}<input inputMode="numeric" className={field} value={numbers[k]} onChange={(e) => setNumbers({ ...numbers, [k]: e.target.value.replace(/\D/g, '') })} /></label>)}</div>
          <button type="button" disabled={busy} onClick={saveNumbers} className={`${red} mt-6 w-full`}>Зберегти</button>
        </Sheet>
      )}
      {contact && <NewContact onClose={() => setContact(false)} onSaved={load} />}
    </div>
  );
};
