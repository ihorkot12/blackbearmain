/** Види подій клубу. Спільне для сервера, адмінки і кабінету батьків. */
export const EVENT_KINDS = { exam: 'Атестація', tournament: 'Турнір', seminar: 'Семінар', camp: 'Збори', party: 'Свято', other: 'Подія' } as const;
export type EventKind = keyof typeof EVENT_KINDS;

const MONTHS = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
const DAYS = ['неділя', 'понеділок', 'вівторок', 'середа', 'четвер', "п'ятниця", 'субота'];
const parts = (iso: string) => iso.split('-').map(Number);
export const eventWeekday = (iso: string) => DAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()];
export const eventMonth = (iso: string) => MONTHS[parts(iso)[1] - 1];

/** «24 січня, 10:00», «24–26 січня», «30 січня – 2 лютого». */
export function eventWhen(e: { date: string; end_date?: string | null; time?: string | null }): string {
  const [, m, d] = parts(e.date);
  let text = `${d} ${MONTHS[m - 1]}`;
  if (e.end_date && e.end_date !== e.date) {
    const [, m2, d2] = parts(e.end_date);
    text = m === m2 ? `${d}–${d2} ${MONTHS[m - 1]}` : `${text} – ${d2} ${MONTHS[m2 - 1]}`;
  }
  return e.time ? `${text}, ${e.time}` : text;
}
