import { useState } from 'react';
import { CalendarCheck, Clock, MapPin, Navigation, Receipt } from 'lucide-react';
import { CoachLine, type CoachContact } from './ParentMessages';

/** Прості списки кабінету батьків: один рядок — одна подія, без таблиць, що не влазять у телефон. */

const Empty = ({ icon: Icon, title, text }: { icon: any; title: string; text: string }) => (
  <div className="rounded-3xl border border-dashed border-white/10 px-6 py-10 text-center">
    <Icon size={28} className="mx-auto mb-3 text-zinc-600" strokeWidth={1.6} />
    <p className="font-semibold text-zinc-200">{title}</p>
    <p className="mt-1 text-sm text-zinc-500">{text}</p>
  </div>
);

const ATTENDANCE: Record<string, { label: string; tone: string; dot: string }> = {
  present: { label: 'Був', tone: 'text-emerald-400', dot: 'bg-emerald-500' },
  late: { label: 'Запізнення', tone: 'text-amber-300', dot: 'bg-amber-400' },
  excused: { label: 'Поважна причина', tone: 'text-sky-300', dot: 'bg-sky-400' },
  absent: { label: 'Не був', tone: 'text-[#ff4d63]', dot: 'bg-[#C8102E]' },
};

export const wasAtTraining = (record: any) => record?.status === 'present' || record?.status === 'late';

const monthKey = (value: any) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${d.getMonth()}`;
};

const DAY_FILL: Record<string, string> = { present: 'bg-emerald-600 text-white', late: 'bg-amber-400 text-black', excused: 'bg-sky-500 text-white', absent: 'bg-[#C8102E] text-white' };

/** Місяць однією сіткою: видно всі тренування одразу, без довгого списку. */
const MonthGrid = ({ items }: { items: any[] }) => {
  const first = new Date(items[0].date);
  const year = first.getFullYear(), month = first.getMonth();
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const byDay = new Map(items.map((r) => [new Date(r.date).getDate(), r]));
  return (
    <div className="grid grid-cols-7 gap-y-1.5 rounded-3xl border border-white/10 bg-zinc-900/50 px-3 py-4 text-center">
      {['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'].map((d) => <span key={d} className="pb-1 text-xs text-zinc-500">{d}</span>)}
      {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
      {Array.from({ length: days }, (_, i) => {
        const record = byDay.get(i + 1);
        return (
          <span key={i} aria-label={record ? `${i + 1}: ${(ATTENDANCE[record.status] || ATTENDANCE.absent).label}` : undefined} className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm tabular-nums ${record ? `font-bold ${DAY_FILL[record.status] || DAY_FILL.absent}` : 'text-zinc-600'}`}>{i + 1}</span>
        );
      })}
    </div>
  );
};

export const AttendanceHistory = ({ records }: { records: any[] }) => {
  const [all, setAll] = useState(false);
  const months: { key: string; title: string; items: any[] }[] = [];
  for (const record of records) {
    const key = monthKey(record.date);
    let month = months.find((m) => m.key === key);
    if (!month) {
      const title = key ? new Date(record.date).toLocaleDateString('uk-UA', { month: 'long', year: 'numeric' }).replace(' р.', '') : 'Без дати';
      month = { key, title: title.charAt(0).toUpperCase() + title.slice(1), items: [] };
      months.push(month);
    }
    month.items.push(record);
  }

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-black tracking-tight">Відвідуваність</h2>
      {records.length === 0 && <Empty icon={CalendarCheck} title="Відміток ще немає" text="З'являться після першого тренування, яке відмітить тренер." />}
      {records.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-sm text-zinc-300">
          {Object.entries(ATTENDANCE).filter(([key]) => records.some((x) => x.status === key)).map(([key, v]) => <span key={key} className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${v.dot}`} />{v.label}</span>)}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
      {months.slice(0, all ? undefined : 2).map((month) => (
        <section key={month.key || 'none'}>
          <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
            <h3 className="text-base font-bold">{month.title}</h3>
            <span className="text-sm text-zinc-400">{month.items.filter(wasAtTraining).length} з {month.items.length} тренувань</span>
          </div>
          {month.key && <MonthGrid items={month.items} />}
        </section>
      ))}
      </div>
      {months.length > 2 && !all && <button type="button" onClick={() => setAll(true)} className="min-h-12 w-full rounded-2xl border border-white/15 text-[15px] font-semibold text-zinc-200">Попередні місяці</button>}
    </div>
  );
};

const DAYS = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const FULL_DAYS = ['Неділя', 'Понеділок', 'Вівторок', 'Середа', 'Четвер', "П'ятниця", 'Субота'];
const dayIndex = (value: any) => {
  const text = String(value || '').trim().toLowerCase().replace(/[’ʼ]/g, "'");
  const full = FULL_DAYS.findIndex((d) => d.toLowerCase() === text);
  return full >= 0 ? full : DAYS.indexOf(text);
};

const clock = (now: Date) => `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
const endedBy = (item: any, time: string) => String(item.end_time || item.start_time || '').padStart(5, '0') <= time;

/** Дати найближчих занять за розкладом, у форматі РРРР-ММ-ДД. */
export const nextTrainingDates = (items: any[], today: string, count: number, now = new Date()): string[] => {
  const days = new Set((items || []).map((i) => dayIndex(i.day_of_week)));
  const time = clock(now);
  const [y, m, d] = today.split('-').map(Number);
  const out: string[] = [];
  for (let i = 0; i <= 30 && out.length < count; i += 1) {
    const day = new Date(Date.UTC(y, m - 1, d + i));
    if (i === 0 && !(items || []).some((item) => dayIndex(item.day_of_week) === day.getUTCDay() && !endedBy(item, time))) continue;
    if (days.has(day.getUTCDay())) out.push(day.toISOString().slice(0, 10));
  }
  return out;
};

export type Cancelled = { date: string; reason: string };
const parseIso = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const isoToday = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
/** «Сьогодні», «Завтра» або «Понеділок, 28 грудня». */
export const trainingDayLabel = (iso: string, today = isoToday()) => {
  const left = Math.round((parseIso(iso).getTime() - parseIso(today).getTime()) / 86400000);
  if (left === 0) return 'Сьогодні';
  if (left === 1) return 'Завтра';
  return `${FULL_DAYS[parseIso(iso).getDay()]}, ${parseIso(iso).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' })}`;
};

/** Перше заняття цього дня; after відсіює ті, що до цієї години вже закінчились. */
export const trainingAt = (items: any[], date: string, after = '') => [...items]
  .filter((i) => dayIndex(i.day_of_week) === parseIso(date).getDay() && !(after && endedBy(i, after)))
  .sort((a, b) => String(a.start_time).padStart(5, '0').localeCompare(String(b.start_time).padStart(5, '0')))[0];

/** Найближче заняття від поточного моменту, яке не скасовано. */
export const nextTrainingOf = (items: any[], cancelled: Cancelled[], today = isoToday(), now = new Date()) => {
  const off = new Set(cancelled.map((c) => c.date));
  const date = nextTrainingDates(items, today, 12, now).find((d) => !off.has(d));
  if (!date) return null;
  const entry = trainingAt(items, date, date === today ? clock(now) : '');
  return entry ? { date, entry } : null;
};

const mapUrl = (item: any) => {
  const link = String(item.location_map_link || '').trim();
  if (/^https?:\/\//.test(link)) return link;
  const address = String(item.location_address || '').trim();
  return address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${address}, Київ`)}` : '';
};

export const ScheduleList = ({ items, fallbackGroup, cancelled, coach, onChat, events }: { items: any[]; fallbackGroup?: string; cancelled: Cancelled[]; coach: CoachContact; onChat: () => void; events?: any }) => {
  const today = new Date().getDay();
  const places = [...new Map(items.filter((i) => i.location_name).map((i) => [i.location_name, i])).values()];
  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-black tracking-tight">Розклад</h2>
      {items.length === 0 ? (
        <Empty icon={Clock} title="Розкладу ще немає" text="З'явиться, коли тренер додасть дитину до групи." />
      ) : (
        <ul className="divide-y divide-white/10 overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50">
          {items.map((item, i) => {
            const index = dayIndex(item.day_of_week);
            const isToday = index === today;
            const off = cancelled.find((c) => parseIso(c.date).getDay() === index);
            return (
              <li key={i} className="flex items-start gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-bold">{index >= 0 ? FULL_DAYS[index] : item.day_of_week}</span>
                    {isToday && <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-black">Сьогодні</span>}
                  </div>
                  <div className="mt-0.5 text-sm text-zinc-400">
                    {[item.group_name || fallbackGroup, places.length > 1 && item.location_name].filter(Boolean).join(', ')}
                  </div>
                  {off && <div className="mt-1 text-sm font-semibold text-amber-300">{trainingDayLabel(off.date)} не буде: {off.reason.toLowerCase()}</div>}
                </div>
                <div className="shrink-0 whitespace-nowrap text-right text-lg font-bold tabular-nums">
                  {item.start_time}
                  <div className="text-sm font-medium text-zinc-500">до {item.end_time}</div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {events}
      {places.map((place: any) => (
        <div key={place.location_name} className="flex items-center gap-3 rounded-3xl border border-white/10 bg-zinc-900/50 px-5 py-4">
          <MapPin size={20} strokeWidth={1.8} className="shrink-0 text-zinc-400" />
          <div className="min-w-0 flex-1">
            <div className="font-bold">{place.location_name}</div>
            {place.location_address && <div className="text-sm text-zinc-400">{place.location_address}</div>}
          </div>
          {mapUrl(place) && <a href={mapUrl(place)} target="_blank" rel="noopener noreferrer" className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-white/15 px-4 text-sm font-semibold hover:border-white/40"><Navigation size={16} />Маршрут</a>}
        </div>
      ))}
      <div className="rounded-3xl border border-white/10 bg-zinc-900/50 px-5 py-4"><CoachLine coach={coach} onChat={onChat} /></div>
    </div>
  );
};

const MONTHS = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
const PAYMENT_TYPES: Record<string, string> = { subscription: 'Абонемент', exam: 'Атестація', equipment: 'Екіпірування' };

export const PaymentsList = ({ payments }: { payments: any[] }) => (
  <section>
    <h3 className="mb-2 px-1 text-base font-bold">Попередні оплати</h3>
    {payments.length === 0 ? (
      <Empty icon={Receipt} title="Оплат ще немає" text="Тут буде кожна оплата: карткою або готівкою тренеру." />
    ) : (
      <ul className="divide-y divide-white/10 overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50">
        {payments.map((payment, i) => {
          const paidOn = payment.date ? new Date(payment.date).toLocaleDateString('uk-UA') : '';
          const period = payment.month && payment.year ? `${MONTHS[payment.month - 1]} ${payment.year}` : '';
          return (
            <li key={payment.id || i} className="flex min-h-16 items-center gap-4 px-5 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{period || PAYMENT_TYPES[payment.type] || 'Інше'}</div>
                <div className="text-sm text-zinc-500">{[period && (PAYMENT_TYPES[payment.type] || 'Інше'), paidOn].filter(Boolean).join(', ')}</div>
              </div>
              <div className="shrink-0 whitespace-nowrap text-right">
                <div className="font-bold tabular-nums">{Number(payment.amount).toLocaleString('uk-UA')} грн</div>
                <div className="text-sm text-emerald-400">Оплачено</div>
              </div>
            </li>
          );
        })}
      </ul>
    )}
  </section>
);
