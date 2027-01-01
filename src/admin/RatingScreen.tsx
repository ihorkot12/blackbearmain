import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Trophy } from 'lucide-react';

type Period = 'month' | 'season' | 'year';
const PERIODS: Array<[Period, string]> = [['month', 'Місяць'], ['season', 'Сезон'], ['year', 'Рік']];

export const plural = (n: number, one: string, few: string, many: string) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return `${n} ${a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many}`;
};
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/** З чого склалися бали за період. */
export const scoreParts = (r: any): string => [
  r.trainings ? plural(r.trainings, 'тренування', 'тренування', 'тренувань') : '',
  r.homework_points ? `домашні ${signed(r.homework_points)}` : '',
  r.event_points ? `заходи ${signed(r.event_points)}` : '',
  r.badge_points ? `нагороди ${signed(r.badge_points)}` : '',
  r.coach_points ? `від тренера ${signed(r.coach_points)}` : '',
].filter(Boolean).join(', ');

export const RatingScreen = ({ manager = false }: { manager?: boolean }) => {
  const [period, setPeriod] = useState<Period>('month');
  const [shift, setShift] = useState(0);
  const [scope, setScope] = useState(manager ? 'club' : 'mine');
  const [groups, setGroups] = useState<any[]>([]);
  const [data, setData] = useState<any>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const headers = { Authorization: `Bearer ${localStorage.getItem('admin_token')}` };

  useEffect(() => {
    fetch('/api/groups', { headers }).then((r) => (r.ok ? r.json() : [])).then((g) => setGroups(Array.isArray(g) ? g : [])).catch(() => {});
  }, []);

  useEffect(() => {
    let current = true;
    setState('loading');
    const where = scope === 'club' ? '&global=true' : scope === 'mine' ? '' : `&group_id=${scope}`;
    fetch(`/api/ratings?period=${period}&shift=${shift}${where}`, { headers })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((d) => { if (current) { setData(d); setState('ready'); } })
      .catch(() => { if (current) setState('error'); });
    return () => { current = false; };
  }, [period, shift, scope, attempt]);

  const rows: any[] = (data?.rows || []).filter((r: any) => r.period_points !== 0 || r.trainings > 0);
  const leaders = rows.filter((r) => r.place === 1 && r.period_points > 0);
  const rules = data?.rules;
  const title = period === 'month' ? 'Спортсмен місяця' : period === 'season' ? 'Спортсмен сезону' : 'Спортсмен року';

  return (
    <div className="space-y-6 pb-20">
      <div>
        <h2 className="text-3xl font-bold">Рейтинг</h2>
        <p className="mt-1 text-zinc-400">Рахуються лише бали, зароблені за обраний період.</p>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="grid grid-cols-3 rounded-2xl border border-white/10 bg-zinc-900/60 p-1" role="group" aria-label="Період">
          {PERIODS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={period === id} onClick={() => { setPeriod(id); setShift(0); }}
              className={`min-h-11 rounded-xl px-5 text-sm font-semibold ${period === id ? 'bg-white text-black' : 'text-zinc-400'}`}>{label}</button>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-zinc-900/60 p-1 lg:min-w-64">
          <button type="button" aria-label="Попередній період" onClick={() => setShift((s) => s - 1)} className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-300 active:bg-white/10"><ChevronLeft size={20} /></button>
          <span className="text-sm font-semibold">{data?.label || ' '}</span>
          <button type="button" aria-label="Наступний період" disabled={shift === 0} onClick={() => setShift((s) => Math.min(0, s + 1))} className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-300 active:bg-white/10 disabled:opacity-25"><ChevronRight size={20} /></button>
        </div>
        <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Чий рейтинг" className="h-13 min-h-12 rounded-2xl border border-white/10 bg-zinc-900 px-4 text-white lg:min-w-56">
          {!manager && <option value="mine">Мої групи</option>}
          <option value="club">Весь клуб</option>
          {groups.map((g) => <option key={g.id} value={String(g.id)}>{g.name}</option>)}
        </select>
      </div>

      {state === 'error' ? (
        <div className="rounded-3xl border border-white/10 bg-zinc-900/40 p-8 text-center">
          <p className="text-zinc-300">Рейтинг не завантажився. Перевірте інтернет.</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="mt-4 min-h-11 rounded-xl bg-white px-5 font-semibold text-black">Спробувати ще раз</button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {leaders.length > 0 && (
              <section className="rounded-3xl border border-amber-500/30 bg-amber-500/10 p-5">
                <p className="flex items-center gap-2 text-sm font-semibold text-amber-400"><Trophy size={18} />{title}{shift === 0 ? ', поки що' : ''}</p>
                {leaders.map((r) => (
                  <div key={r.id} className="mt-3 flex items-end justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-2xl font-bold">{r.name}</p>
                      <p className="mt-1 text-sm text-zinc-300">{scoreParts(r)}</p>
                    </div>
                    <p className="shrink-0 text-right"><span className="text-3xl font-bold tabular-nums">{r.period_points}</span><span className="block text-sm text-zinc-400">{plural(r.period_points, 'бал', 'бали', 'балів').replace(/^\S+ /, '')}</span></p>
                  </div>
                ))}
              </section>
            )}

            <section className="overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/40" aria-busy={state === 'loading'}>
              {state === 'loading' && !data ? (
                <div className="flex justify-center p-12"><RefreshCw className="animate-spin text-zinc-500" /></div>
              ) : rows.length === 0 ? (
                <p className="p-10 text-center text-zinc-400">За цей період балів ще немає. Перші зʼявляться після відмітки на тренуванні.</p>
              ) : (
                <ol className={`divide-y divide-white/10 ${state === 'loading' ? 'opacity-50' : ''}`}>
                  {rows.map((r) => (
                    <li key={r.id} className="flex items-center gap-4 px-4 py-3">
                      <span className={`w-8 shrink-0 text-center text-lg font-bold tabular-nums ${r.place <= 3 && r.period_points > 0 ? 'text-amber-400' : 'text-zinc-500'}`}>{r.place}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{r.name}</span>
                        <span className="block text-sm text-zinc-400">{scoreParts(r)}</span>
                        {(scope === 'club' || scope === 'mine') && r.group_name && <span className="block truncate text-sm text-zinc-500">{r.group_name}</span>}
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-xl font-bold tabular-nums">{r.period_points}</span>
                        <span className="block text-xs text-zinc-500">усього {r.total_points}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <div className="space-y-6">
            <section className="rounded-3xl border border-white/10 bg-zinc-900/40 p-5">
              <h3 className="text-lg font-bold">Спортсмени місяця</h3>
              {(data?.winners || []).length === 0 ? <p className="mt-2 text-sm text-zinc-400">Перший запис зʼявиться, коли завершиться місяць із балами.</p> : (
                <ul className="mt-3 divide-y divide-white/10">
                  {data.winners.map((w: any) => (
                    <li key={`${w.month}-${w.id}`} className="flex items-baseline justify-between gap-3 py-2.5">
                      <span className="min-w-0"><span className="block truncate font-semibold">{w.name}</span><span className="block text-sm text-zinc-400">{w.label}</span></span>
                      <span className="shrink-0 font-bold tabular-nums">{w.period_points}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {rules && (
              <section className="rounded-3xl border border-white/10 bg-zinc-900/40 p-5">
                <h3 className="text-lg font-bold">За що бали</h3>
                <dl className="mt-3 divide-y divide-white/10 text-sm">
                  {[
                    ['Тренування, і з запізненням', `+${rules.attendance}`],
                    ['Домашнє: легко, норма, сильно', `+${rules.homework.easy}, ${rules.homework.medium}, ${rules.homework.hard}`],
                    ['Змагання: участь', `+${rules.participation}`],
                    ['Змагання: 3, 2, 1 місце', `+${rules.place[3]}, ${rules.place[2]}, ${rules.place[1]}`],
                    ['Семінар або захід клубу', `+${rules.seminar}`],
                    ['Атестація', `+${rules.certification}`],
                    ['Нагорода від клубу', `+${rules.badge}`],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-4 py-2.5"><dt className="text-zinc-300">{label}</dt><dd className="shrink-0 font-semibold tabular-nums">{value}</dd></div>
                  ))}
                </dl>
                <p className="mt-3 text-sm text-zinc-400">За домашнє тренер може поставити від 0 до {rules.homeworkMax}. Якщо бали рівні, вище той, хто більше тренувався.</p>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/** Рейтинг гри «Шлях Куми»: імена вигадують діти, тому невдале можна прибрати з сайту. */
export const GameRating = () => {
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const headers = { Authorization: `Bearer ${localStorage.getItem('admin_token')}`, 'Content-Type': 'application/json' };
  const load = () => fetch('/api/game/players', { headers }).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then((d) => { setRows(d); setError(''); }).catch(() => setError('Не вдалося завантажити рейтинг гри.'));
  useEffect(() => { load(); }, []);
  const hide = async (r: any) => {
    const ok = await fetch('/api/game/players/hide', { method: 'POST', headers, body: JSON.stringify({ id: r.id, hidden: !r.hidden }) }).then((x) => x.ok).catch(() => false);
    if (ok) load(); else setError('Не вдалося зберегти. Спробуйте ще раз.');
  };
  if (!error && rows && !rows.length) return null;
  return (
    <section className="rounded-3xl border border-white/10 bg-zinc-900/50 p-5 md:p-6" aria-label="Рейтинг гри">
      <h3 className="text-xl font-bold">Гра «Шлях Куми»</h3>
      <p className="mt-1 text-zinc-400">Імена вигадують гравці. Невдале імʼя можна прибрати з рейтингу на сайті.</p>
      {error && <p role="alert" className="mt-3 text-red-400">{error}</p>}
      {!rows && !error && <p className="mt-3 text-zinc-400">Завантажуємо…</p>}
      {!!rows?.length && (
        <ul className="mt-4 divide-y divide-white/10">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className={`min-w-0 flex-1 truncate font-bold ${r.hidden ? 'text-zinc-500 line-through' : ''}`}>{r.name}</span>
              <span className="text-sm tabular-nums text-zinc-400">тиждень {r.week ?? 0}, найкраще {r.score ?? 0}, забігів {r.runs}</span>
              <button type="button" onClick={() => hide(r)} className="min-h-11 rounded-xl border border-white/15 px-4 text-sm font-bold hover:bg-white/5">{r.hidden ? 'Повернути' : 'Прибрати'}</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
