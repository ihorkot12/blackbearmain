// Дати, канікули і збіг розкладу з групою: спільне для екранів адмінки.

export const toDateInputValue = (date = new Date()) => {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().split('T')[0];
};

export const toDateOnlyValue = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return date.toISOString().slice(0, 10);
};

export const isAttendanceFreezeActive = (participant?: any) => {
  if (!participant?.attendance_frozen) return false;
  const until = toDateOnlyValue(participant.attendance_frozen_until);
  return !until || until >= toDateInputValue();
};

export const formatAttendanceFreezeLabel = (participant?: any) => {
  const until = toDateOnlyValue(participant?.attendance_frozen_until);
  if (!until) return 'Канікули';
  return `Канікули до ${new Date(`${until}T12:00:00`).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' })}`;
};

export const shiftDateInputValue = (value: string, days: number) => {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return toDateInputValue(date);
};

export const weekdayLabels = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

export const getWeekdayLabelFromInput = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return weekdayLabels[date.getDay()] || '';
};

export const normalizeScheduleText = (value?: string | null) =>
  String(value || '')
    .toLowerCase()
    .replace(/[().,;:|/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const scheduleMatchesDay = (dayText: string | null | undefined, dateValue: string) => {
  const normalized = normalizeScheduleText(dayText);
  if (!normalized) return false;
  if (normalized.includes('щодня') || normalized.includes('daily')) return true;

  const label = getWeekdayLabelFromInput(dateValue).toLowerCase();
  const variants: Record<string, string[]> = {
    'пн': ['пн', 'понед'],
    'вт': ['вт', 'вівт', 'втор'],
    'ср': ['ср', 'серед'],
    'чт': ['чт', 'четв'],
    'пт': ['пт', 'пʼят', "п'ят", 'пят', 'пятн'],
    'сб': ['сб', 'суб'],
    'нд': ['нд', 'нед', 'неді']
  };

  return (variants[label] || [label]).some(token => normalized.includes(token));
};

export const scheduleMatchesGroup = (entry: any, group: any) => {
  const entryGroup = normalizeScheduleText(entry?.group_name);
  const groupName = normalizeScheduleText(group?.name);
  if (entryGroup && groupName) {
    return entryGroup.includes(groupName) || groupName.includes(entryGroup);
  }
  return Boolean(
    !entryGroup &&
    group?.location_id &&
    entry?.location_id &&
    Number(group.location_id) === Number(entry.location_id) &&
    group?.coach_id &&
    entry?.coach_id &&
    Number(group.coach_id) === Number(entry.coach_id)
  );
};
