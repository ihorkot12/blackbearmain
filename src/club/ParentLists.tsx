import { CalendarCheck, Clock, MapPin, Receipt } from 'lucide-react';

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

export const AttendanceHistory = ({ records }: { records: any[] }) => {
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
      {months.map((month) => (
        <section key={month.key || 'none'}>
          <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
            <h3 className="text-base font-bold">{month.title}</h3>
            <span className="text-sm text-zinc-400">{month.items.filter(wasAtTraining).length} з {month.items.length} тренувань</span>
          </div>
          <ul className="divide-y divide-white/10 overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50">
            {month.items.map((record, i) => {
              const state = ATTENDANCE[record.status] || ATTENDANCE.absent;
              return (
                <li key={i} className="flex min-h-14 items-center gap-3 px-5 py-3">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${state.dot}`} />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{new Date(record.date).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', weekday: 'short' })}</div>
                    {record.note && <div className="text-sm text-zinc-500">{record.note}</div>}
                  </div>
                  <span className={`shrink-0 text-sm font-semibold ${state.tone}`}>{state.label}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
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

/** Найближче заняття від поточного моменту, а не перший рядок розкладу. */
export const nextTrainingEntry = (items: any[], now = new Date()) => {
  const time = clock(now);
  const wait = (item: any) => {
    const index = dayIndex(item.day_of_week);
    if (index < 0) return 99;
    const days = (index - now.getDay() + 7) % 7;
    return days === 0 && endedBy(item, time) ? 7 : days;
  };
  return [...(items || [])].sort((a, b) => wait(a) - wait(b) || String(a.start_time).padStart(5, '0').localeCompare(String(b.start_time).padStart(5, '0')))[0];
};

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

export const ScheduleList = ({ items, fallbackGroup }: { items: any[]; fallbackGroup?: string }) => {
  const today = new Date().getDay();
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
            return (
              <li key={i} className="flex items-start gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-bold">{index >= 0 ? FULL_DAYS[index] : item.day_of_week}</span>
                    {isToday && <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-black">Сьогодні</span>}
                  </div>
                  <div className="mt-0.5 text-sm text-zinc-400">
                    {[item.group_name || fallbackGroup, item.coach_name && `тренер ${item.coach_name}`].filter(Boolean).join(', ')}
                  </div>
                  {item.location_name && (
                    <div className="mt-1 flex items-center gap-1.5 text-sm text-zinc-400">
                      <MapPin size={14} className="shrink-0" /> {item.location_name}
                    </div>
                  )}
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
