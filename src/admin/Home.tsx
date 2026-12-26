import { useCallback, useEffect, useState } from 'react';
import { Bell, BookOpen, ChevronRight, ClipboardCheck, CreditCard, MessageSquare, Phone, Plus, RefreshCw, Trophy, UserPlus, Users, Wallet, Zap } from 'lucide-react';
import { CoachRequestsPanel } from './CoachRequests';
import { plural } from './RatingScreen';
import { scheduleMatchesDay, scheduleMatchesGroup, toDateInputValue } from './scheduleMatch';

type Open = (tab: string, action?: string) => void;
const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` });
const get = (url: string) => fetch(url, { headers: headers() }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const list = (v: any): any[] => (Array.isArray(v) ? v : []);
const uah = (n: any) => `${Math.round(Number(n) || 0).toLocaleString('uk-UA')} грн`;
const card = 'rounded-3xl border border-white/10 bg-zinc-900/50';
const rowBtn = 'flex min-h-16 w-full items-center gap-4 px-5 py-3 text-left transition-colors hover:bg-white/[0.04] active:bg-white/[0.06]';
const round = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10 text-zinc-300 transition-colors hover:border-white/30 hover:text-white';

const Section = ({ title, more, onMore, children }: { title: string; more?: string; onMore?: () => void; children: any }) => (
  <section>
    <div className="mb-2 flex min-h-11 items-center justify-between gap-3 px-1">
      <h3 className="text-lg font-bold">{title}</h3>
      {more && <button type="button" onClick={onMore} className="min-h-11 text-sm font-semibold text-zinc-400 hover:text-white">{more}</button>}
    </div>
    {children}
  </section>
);

/** Головна тренера: спочатку сьогоднішні заняття і те, що чекає рішення, потім цифри. */
export const AdminHome = ({ onOpen, role, owner }: { onOpen: Open; role: string; owner: boolean }) => {
  const coach = role === 'coach';
  const today = toDateInputValue();
  const [home, setHome] = useState<any>(null);
  const [schedule, setSchedule] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [birthdays, setBirthdays] = useState<any[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async () => {
    const [h, s, st, b] = await Promise.all([get(`/api/admin/home?date=${today}`), get('/api/admin/schedule'), get('/api/dashboard/stats'), get('/api/birthdays?days=14')]);
    setHome(h);
    setSchedule(list(s));
    setStats(st);
    setBirthdays(list(b));
    setState(h || st ? 'ready' : 'error');
  }, [today]);
  useEffect(() => {
    load();
    const again = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [load]);

  if (state === 'loading') return <div className="flex h-96 items-center justify-center"><RefreshCw className="animate-spin text-red-600" size={40} /></div>;
  if (state === 'error') return (
    <div className={`${card} p-8 text-center`}>
      <p className="font-semibold">Не вдалося завантажити головну</p>
      <button type="button" onClick={() => { setState('loading'); load(); }} className="mt-4 h-12 rounded-2xl bg-white px-6 font-bold text-black">Спробувати ще раз</button>
    </div>
  );

  const groups = list(home?.groups);
  const lessons = groups
    .flatMap((g) => schedule.filter((e) => scheduleMatchesDay(e.day_of_week, today) && scheduleMatchesGroup(e, g)).map((e) => ({ g, e })))
    .sort((a, b) => String(a.e.start_time || '').padStart(5, '0').localeCompare(String(b.e.start_time || '').padStart(5, '0')));
  const totals = stats?.totals || {};
  const debtors = Number(totals.unpaid_participants) || 0;
  const away = list(stats?.churnRisk);
  const leads = list(stats?.recentLeads);
  const waiting = list(home?.waiting_chats);
  const unmarked = list(home?.unmarked);
  const shortDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('uk-UA', { weekday: 'short', day: 'numeric', month: 'short' });
  const subs = list(home?.substitutes);
  const covering = coach ? subs.filter((s) => s.coach_id === home?.coach_id) : [];
  const covered = subs.filter((s) => !covering.includes(s));
  const todo = [
    { n: covering.length, title: covering[0]?.date === today ? 'Сьогодні ви замінюєте' : 'Ви замінюєте', text: covering.slice(0, 2).map((s) => `${shortDay(s.date)}: ${s.group_name}`).join(', '), icon: Users, open: () => onOpen('team', 'subs') },
    { n: coach ? Number(home?.tasks?.n) || 0 : Number(home?.tasks?.late) || 0, title: coach ? 'Завдання від головного тренера' : 'Прострочені завдання тренерам', text: coach ? String(home?.tasks?.title || '') : 'Перевірити, що заважає', icon: ClipboardCheck, open: () => onOpen('team', 'tasks') },
    { n: covered.length, title: 'Заміни цього тижня', text: covered.slice(0, 2).map((s) => `${shortDay(s.date)}: ${s.group_name}, ${s.coach}`).join('; '), icon: Users, open: () => onOpen('team', 'subs') },
    { n: unmarked.length, title: 'Не відмічені тренування', text: unmarked.slice(0, 2).map((t) => `${shortDay(t.date)}: ${t.group_name}`).join(', '), icon: ClipboardCheck, open: () => onOpen('today', `group:${unmarked[0].group_id}:${unmarked[0].date}`) },
    { n: Number(home?.waiting_count) || 0, title: 'Чати без відповіді', text: waiting.map((c) => c.name).join(', '), icon: MessageSquare, open: () => onOpen('parent_messages') },
    { n: debtors, title: 'Не оплатили місяць', text: 'Прийняти готівку або нагадати', icon: CreditCard, open: () => onOpen('participants', 'filter:unpaid') },
    { n: coach ? 0 : Number(totals.new_leads) || 0, title: 'Нові заявки', text: 'Подзвонити і записати на пробне', icon: UserPlus, open: () => onOpen('leads') },
    { n: coach ? 0 : Number(home?.new_registrations) || 0, title: 'Нові реєстрації', text: 'Перевірити і додати до групи', icon: Users, open: () => onOpen('registrations') },
  ].filter((t) => t.n > 0);
  const numbers = [
    { label: 'Учнів', value: Number(totals.total_participants) || 0, tab: 'participants' },
    { label: coach ? 'Мої оплати за місяць' : 'Оплати за місяць', value: uah(totals.monthly_revenue), tab: 'crm' },
    { label: 'Місць зайнято', value: `${Number(totals.avg_occupancy) || 0}%`, tab: 'groups' },
    { label: 'Груп', value: groups.length, tab: 'groups' },
  ];
  const actions = [
    { label: 'Новий учень', icon: Plus, open: () => onOpen('participants', 'add') },
    { label: 'Додати оплату', icon: Wallet, open: () => onOpen('crm', 'add_payment') },
    { label: 'Домашні', icon: ClipboardCheck, open: () => onOpen('homework') },
    { label: 'Захід чи турнір', icon: Trophy, open: () => onOpen('rank_management', 'add_activity') },
    { label: 'Бали й рейтинг', icon: Zap, open: () => onOpen('rating') },
    { label: 'Методичка', icon: BookOpen, open: () => onOpen('manual') },
  ];
  const date = new Date().toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="space-y-8 pb-10">
      <header>
        <h2 className="text-3xl font-black tracking-tight lg:text-4xl">Головна</h2>
        <p className="mt-1 text-zinc-400">{date.charAt(0).toUpperCase() + date.slice(1)}</p>
      </header>

      {coach && home && groups.length === 0 && (
        <p className="rounded-3xl border border-amber-400/40 bg-amber-400/10 px-5 py-4 text-amber-100">Вам ще не призначили групу, тому учнів тут немає. Попросіть адміністратора обрати вас тренером у розділі «Групи».</p>
      )}

      <CoachRequestsPanel onChanged={load} />

      {owner && (
        <button type="button" onClick={() => onOpen('report')} className="flex min-h-16 w-full items-center justify-between gap-4 rounded-3xl bg-white px-5 py-3 text-left text-black">
          <span><span className="block text-lg font-bold">Звіт клубу</span><span className="block text-sm text-zinc-600">Прибуток, учні, тренери, успіхи й підказки</span></span>
          <ChevronRight size={22} className="shrink-0" />
        </button>
      )}

      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Тренування сьогодні" more="Розклад" onMore={() => onOpen('schedule')}>
          {lessons.length === 0 ? (
            <p className={`${card} px-5 py-6 text-zinc-400`}>Сьогодні занять за розкладом немає.</p>
          ) : (
            <ul className={`${card} divide-y divide-white/10 overflow-hidden`}>
              {lessons.map(({ g, e }) => {
                const done = g.total > 0 && g.marked >= g.total;
                return (
                  <li key={`${g.id}-${e.id}`}>
                    <button type="button" onClick={() => onOpen('today', `group:${g.id}`)} className={rowBtn}>
                      <span className="w-14 shrink-0 text-lg font-bold tabular-nums">{e.start_time}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold">{g.name}</span>
                        <span className="block truncate text-sm text-zinc-400">{[e.location_name || g.location_name, plural(g.total, 'учень', 'учні', 'учнів')].filter(Boolean).join(', ')}</span>
                      </span>
                      <span className={`shrink-0 text-sm font-semibold ${g.cancelled ? 'text-zinc-400' : done ? 'text-emerald-400' : g.marked ? 'text-amber-300' : 'text-white'}`}>
                        {g.cancelled ? 'Не було' : done ? `Було ${g.present}` : g.marked ? `${g.marked} з ${g.total}` : 'Відмітити'}
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-zinc-600" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section title="Потребує уваги">
          {todo.length === 0 ? (
            <p className={`${card} px-5 py-6 text-zinc-400`}>Усе закрито: чати, оплати і заявки в порядку.</p>
          ) : (
            <div className={`${card} divide-y divide-white/10 overflow-hidden`}>
              {todo.map((t) => (
                <button key={t.title} type="button" onClick={t.open} className={rowBtn}>
                  <t.icon size={22} strokeWidth={1.8} className="shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{t.title}</span>
                    <span className="block truncate text-sm text-zinc-400">{t.text}</span>
                  </span>
                  <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-[#C8102E] px-2 text-sm font-bold text-white">{t.n}</span>
                  <ChevronRight size={18} className="shrink-0 text-zinc-600" />
                </button>
              ))}
            </div>
          )}
        </Section>
      </div>

      <div className={`${card} grid grid-cols-2 overflow-hidden lg:grid-cols-4`}>
        {numbers.map((n, i) => (
          <button key={n.label} type="button" onClick={() => onOpen(n.tab)} className={`px-5 py-4 text-left transition-colors hover:bg-white/[0.04] ${i % 2 ? 'border-l border-white/10' : ''} ${i > 1 ? 'border-t border-white/10 lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}>
            <span className="block text-sm text-zinc-400">{n.label}</span>
            <span className="mt-1 block whitespace-nowrap text-2xl font-black tabular-nums lg:text-3xl">{n.value}</span>
          </button>
        ))}
      </div>

      <Section title="Швидкі дії">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-6">
          {actions.map((a) => (
            <button key={a.label} type="button" onClick={a.open} className={`${card} flex min-h-14 items-center gap-3 px-4 text-left text-[15px] font-semibold transition-colors hover:border-white/30`}>
              <a.icon size={20} strokeWidth={1.8} className="shrink-0 text-zinc-400" />
              {a.label}
            </button>
          ))}
        </div>
      </Section>

      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Давно не були">
          {away.length === 0 ? <p className={`${card} px-5 py-6 text-zinc-400`}>За відмітками довгих пропусків немає.</p> : (
            <ul className={`${card} divide-y divide-white/10 overflow-hidden`}>
              {away.map((p) => (
                <li key={p.id} className="flex min-h-16 items-center gap-3 px-5 py-2">
                  <button type="button" onClick={() => onOpen('participants', `edit:${p.id}`)} className="min-h-12 min-w-0 flex-1 text-left">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block truncate text-sm text-zinc-400">{[p.group_name, p.last_attendance_date ? `${plural(Number(p.days_since_last) || 0, 'день', 'дні', 'днів')} без занять` : 'ще не приходив'].filter(Boolean).join(', ')}</span>
                  </button>
                  <button type="button" aria-label={`Написати батькам: ${p.name}`} onClick={() => onOpen('parent_messages', `remind_churn:${p.id}:${p.name}`)} className={round}><MessageSquare size={18} /></button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Не оплатили" more={debtors > 0 ? `Усі ${debtors}` : undefined} onMore={() => onOpen('participants', 'filter:unpaid')}>
          {list(stats?.debtors).length === 0 ? <p className={`${card} px-5 py-6 text-zinc-400`}>Усі оплатили.</p> : (
            <ul className={`${card} divide-y divide-white/10 overflow-hidden`}>
              {list(stats?.debtors).map((p) => (
                <li key={p.id} className="flex min-h-16 items-center gap-2 px-5 py-2">
                  <button type="button" onClick={() => onOpen('participants', `edit:${p.id}`)} className="min-h-12 min-w-0 flex-1 text-left">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block truncate text-sm text-zinc-400">{p.group_name || 'Без групи'}</span>
                  </button>
                  {p.phone && <a href={`tel:${String(p.phone).replace(/[^\d+]/g, '')}`} aria-label={`Подзвонити: ${p.name}`} className={round}><Phone size={18} /></a>}
                  <button type="button" aria-label={`Нагадати про оплату: ${p.name}`} onClick={() => onOpen('parent_messages', `remind_debt:${p.id}:${p.name}`)} className={round}><Bell size={18} /></button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Групи" more="Усі групи" onMore={() => onOpen('groups')}>
          <ul className={`${card} space-y-4 p-5`}>
            {groups.map((g) => {
              const room = Number(g.capacity) || 0;
              return (
                <li key={g.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-semibold">{g.name}</span>
                    <span className="shrink-0 text-sm tabular-nums text-zinc-400">{room ? `${g.total} з ${room}` : g.total}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#C8102E]" style={{ width: `${Math.min(100, (g.total / Math.max(1, room || Math.max(...groups.map((x) => x.total)))) * 100)}%` }} /></div>
                </li>
              );
            })}
            {groups.length === 0 && <li className="text-zinc-400">Груп ще немає.</li>}
          </ul>
        </Section>

        {!coach && (
          <Section title="Останні заявки" more="Усі заявки" onMore={() => onOpen('leads')}>
            {leads.length === 0 ? <p className={`${card} px-5 py-6 text-zinc-400`}>Заявок ще немає.</p> : (
              <ul className={`${card} divide-y divide-white/10 overflow-hidden`}>
                {leads.map((l) => (
                  <li key={l.id} className="flex min-h-16 items-center gap-3 px-5 py-2">
                    <button type="button" onClick={() => onOpen('leads')} className="min-h-12 min-w-0 flex-1 text-left">
                      <span className="block truncate font-semibold">{l.name}</span>
                      <span className="block truncate text-sm text-zinc-400">{[l.status === 'new' ? 'Нова' : '', l.created_at ? new Date(l.created_at).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' }) : '', l.location].filter(Boolean).join(', ')}</span>
                    </button>
                    {l.phone && <a href={`tel:${String(l.phone).replace(/[^\d+]/g, '')}`} aria-label={`Подзвонити: ${l.name}`} className={round}><Phone size={18} /></a>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )}

        {birthdays.length > 0 && (
          <Section title="Дні народження">
            <ul className={`${card} divide-y divide-white/10 overflow-hidden`}>
              {birthdays.map((b) => {
                const left = Number(b.days_until) || 0;
                return (
                  <li key={b.id}>
                    <button type="button" onClick={() => onOpen('participants', `edit:${b.id}`)} className={rowBtn}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{b.name}</span>
                        <span className="block truncate text-sm text-zinc-400">{b.group_name || 'Без групи'}</span>
                      </span>
                      <span className={`shrink-0 text-sm font-semibold ${left === 0 ? 'text-amber-300' : 'text-zinc-400'}`}>{left === 0 ? 'Сьогодні' : left === 1 ? 'Завтра' : `Через ${plural(left, 'день', 'дні', 'днів')}`}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Section>
        )}
      </div>
    </div>
  );
};
