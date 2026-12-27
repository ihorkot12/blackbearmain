// Доґі для сторінки мерчу: лінійка, розміри і ціни. Одна таблиця для сайту й сервера,
// тому сума на екрані і сума в рахунку завжди збігаються.
export type DogiLine = 'child' | 'adult' | 'canvas';
export type DogiSize = { id: string; label: string; price: number; chest?: string; hips?: string };

const row = (id: string, price: number, chest: string, hips: string, label = id): DogiSize => ({ id, label, price, chest, hips });

const CHILD: DogiSize[] = [
  row('110', 1710, '54–56', '64–66'), row('115', 1710, '54–56', '64–66'), row('120', 1710, '56–60', '68–72'), row('125', 1710, '56–60', '68–72'),
  row('130', 1775, '64–68', '72–74'), row('135', 1775, '64–68', '72–74'), row('140', 1775, '68–72', '74–78'),
  row('145', 1890, '68–72', '74–78'), row('150', 1890, '72–76', '80–84'), row('155', 1890, '72–76', '80–84'),
];
const ADULT: DogiSize[] = [
  row('160', 2115, '80–84', '86–92', '160 / 40–42'), row('165', 2115, '84–88', '94–96', '165 / 42–44'), row('170', 2115, '88–92', '96–100', '170 / 44–46'),
  row('175', 2285, '92–96', '100–104', '175 / 46–48'), row('180', 2285, '96–100', '104–108', '180 / 48–50'), row('185', 2285, '100–104', '108–112', '185 / 50–52'),
  row('190', 2425, '104–108', '112–116', '190 / 52–54'),
];

export const DOGI_LINES: Record<DogiLine, { title: string; short: string; about: string; sizes: DogiSize[]; confirm?: boolean }> = {
  child: { title: 'Доґі Шінкіокушинкай, дитяче', short: 'Дитяче', about: 'Бавовна 100 %, 280 г/м². Штани на резинці. Пояс окремо.', sizes: CHILD },
  adult: { title: 'Доґі Шінкіокушинкай, доросле', short: 'Доросле', about: 'Штани на завʼязках. Пояс окремо.', sizes: ADULT },
  canvas: { title: 'Доґі Canvas Premium', short: 'Canvas Premium', about: 'Щільна канва. Чи є твій розмір, тренер підтвердить до оплати.', sizes: ADULT.map((s) => ({ ...s, price: 3200 })), confirm: true },
};

export const DOGI_BELT_PRICE = 260;
export const DOGI_BELTS = [
  { id: 'white', title: 'Білий', note: 'початковий', color: '#ffffff' },
  { id: 'orange', title: 'Помаранчевий', color: '#e8640c' },
  { id: 'blue', title: 'Синій', color: '#123a9c' },
  { id: 'yellow', title: 'Жовтий', color: '#f0b90b' },
  { id: 'green', title: 'Зелений', color: '#0d6b3a' },
  { id: 'brown', title: 'Коричневий', color: '#4a2715' },
] as { id: string; title: string; color: string; note?: string }[];

/** Ціна вишивки і шеврона: null означає, що тренер ще не вніс її в адмінці. */
export type DogiExtras = { patch: number | null; name: number | null };
export type DogiChoice = { line: DogiLine; size: string; qty: number; belt: string | null; patch: boolean; name: string };
export type DogiItem = { label: string; sum: number | null };

// Імʼя на куртці пишемо латиницею за офіційною таблицею (постанова КМУ № 55), великими літерами
const LAT: Record<string, string> = { а: 'A', б: 'B', в: 'V', г: 'H', ґ: 'G', д: 'D', е: 'E', є: 'IE', ж: 'ZH', з: 'Z', и: 'Y', і: 'I', ї: 'I', й: 'I', к: 'K', л: 'L', м: 'M', н: 'N', о: 'O', п: 'P', р: 'R', с: 'S', т: 'T', у: 'U', ф: 'F', х: 'KH', ц: 'TS', ч: 'CH', ш: 'SH', щ: 'SHCH', ь: '', ю: 'IU', я: 'IA', ы: 'Y', э: 'E', ё: 'YO', ъ: '' };
const FIRST: Record<string, string> = { є: 'YE', ї: 'YI', й: 'Y', ю: 'YU', я: 'YA' };
export const latinName = (raw: unknown) => {
  let out = '';
  for (const c of String(raw ?? '').toLowerCase()) {
    if (c === 'г' && out.endsWith('Z')) out += 'GH';
    else if (c in LAT) out += (!out || /[ -]$/.test(out) ? FIRST[c] : undefined) ?? LAT[c];
    else if (/[a-z -]/.test(c)) out += c.toUpperCase();
  }
  return out.replace(/ {2,}/g, ' ').replace(/^ /, '').slice(0, 28);
};
export const cleanDogiName = (raw: unknown) => latinName(raw).trim();

/** Рядки чека. open: у чеку є позиція, ціну якої назве тренер. */
export function dogiQuote(c: DogiChoice, extras: DogiExtras): { ok: boolean; items: DogiItem[]; unit: number; base: number; open: boolean; title: string; confirm: boolean } {
  const line = DOGI_LINES[c.line], size = line?.sizes.find((s) => s.id === c.size);
  if (!line || !size) return { ok: false, items: [], unit: 0, base: 0, open: false, title: '', confirm: false };
  const items: DogiItem[] = [{ label: `${line.title}, ${size.label}`, sum: size.price }];
  const belt = DOGI_BELTS.find((b) => b.id === c.belt);
  if (belt) items.push({ label: `Пояс, ${belt.title.toLowerCase()}`, sum: DOGI_BELT_PRICE });
  if (c.patch) items.push({ label: 'Клубний шеврон на рукав', sum: extras.patch });
  if (c.name) items.push({ label: `Напис на куртці: ${c.name}`, sum: extras.name });
  const unit = items.reduce((n, i) => n + (i.sum ?? 0), 0), qty = Math.min(10, Math.max(1, Math.round(c.qty) || 1));
  return { ok: true, items, unit, base: unit * qty, open: items.some((i) => i.sum === null), title: line.title, confirm: !!line.confirm };
}
