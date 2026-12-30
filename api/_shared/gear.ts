// Екіпіровка на сторінці мерчу: товари, розміри й ціни. Одна таблиця для сайту й сервера.
// Ціни взяті з bsw-sport.com.ua 29.12.2026. Новий товар: додай рядок у GEAR і фото в public/gear.
import { DOGI_BELTS, DOGI_BELT_PRICE, dogiQuote, type DogiChoice, type DogiExtras, type DogiItem } from './dogi.js';

export type GearId = 'belt' | 'gloves' | 'gloves2' | 'shins' | 'shins2' | 'helmet' | 'helmet2' | 'chest' | 'chest2' | 'groin' | 'groin2' | 'knees';
export type GearSection = 'belts' | 'hands' | 'legs' | 'body';
/** pk: ключ ціни, коли розмір коштує інакше, ніж решта. */
export type GearSize = { id: string; note?: string; pk?: string };
export type GearColor = { id: string; title: string; color: string; note?: string; photo?: number };
export type GearLine = { id: GearId; size: string; qty: number; color?: string };
export type GearPrices = Record<string, number>;
type GearItem = {
  id: GearId; section: GearSection; title: string; short: string; about: string; price: number;
  sizeLabel: string; range: string; sizes: GearSize[]; colors?: GearColor[]; pair?: boolean; extraPrices?: Record<string, { label: string; price: number }>;
  photos: string[]; big: number; alt: string;
  /** Справжнє фото товару. Решта зображень зроблені для прикладу. */
  real?: boolean;
};

/** Розділи каталогу. Товар з адмінки потрапляє в один із них. */
export type ShopCategory = 'dogi' | 'form' | 'tshirts' | 'kit' | 'pins' | 'other';
export const SHOP_CATEGORIES: { id: ShopCategory; title: string }[] = [
  { id: 'dogi', title: 'Доґі' },
  { id: 'form', title: 'Форма' },
  { id: 'tshirts', title: 'Футболки' },
  { id: 'kit', title: 'Екіпіровка' },
  { id: 'pins', title: 'Піни' },
  { id: 'other', title: 'Інше' },
];
/** Товар, заведений в адмінці, у кошику. */
export type GoodsLine = { id: number; size: string; qty: number };

export const GEAR_SECTIONS: { id: GearSection; title: string }[] = [
  { id: 'hands', title: 'Рукавички' },
  { id: 'legs', title: 'Щитки' },
  { id: 'body', title: 'Шоломи й захист тіла' },
  { id: 'belts', title: 'Пояси' },
];

const sizes = (...list: string[]): GearSize[] => list.map((s) => { const [id, note, pk] = s.split('|'); return { id, ...(note ? { note } : {}), ...(pk ? { pk } : {}) }; });
const BLACK = { id: 'black', title: 'Чорний', color: '#111111' }, WHITE = { id: 'white', title: 'Білий', color: '#ffffff' };
const BLUE = { id: 'blue', title: 'Синій', color: '#1c4fc4' }, RED = { id: 'red', title: 'Червоний', color: '#c8102e' };

export const GEAR: Record<GearId, GearItem> = {
  belt: {
    id: 'belt', section: 'belts', title: 'Пояс Шінкіокушинкай', short: 'Пояс', price: DOGI_BELT_PRICE,
    about: 'Бавовна 100 %. Починають із білого, інший колір дають після іспиту.',
    sizeLabel: 'Довжина за зростом', range: 'на зріст 110–190 см', colors: DOGI_BELTS,
    sizes: sizes('210|110 см', '220|115–125 см', '230|130–135 см', '240|140–145 см', '250|150–155 см', '260|160–165 см', '270|165–170 см', '280|170–175 см', '290|175–180 см', '300|180–185 см', '310|185–190 см', '320|190 см'),
    photos: ['klub-poiasy'], big: 800, alt: 'Пояси для карате Шінкіокушинкай: білий, помаранчевий, синій, жовтий, зелений, коричневий',
  },
  gloves: {
    id: 'gloves', section: 'hands', title: 'Рукавички для карате, панчоха', short: 'Рукавички', price: 280, pair: true,
    about: 'Білі накладки на руки. Натягуються як панчоха, на кулаці поролон, пальці відкриті.',
    sizeLabel: 'Розмір', range: 'XS–XL', sizes: sizes('XS', 'S', 'M', 'L', 'XL'),
    photos: ['rukavytsi'], big: 1200, real: true, alt: 'Білі рукавички-панчоха для карате на руках',
  },
  gloves2: {
    id: 'gloves2', section: 'hands', title: 'Рукавички шкіряні Шінкіокушинкай', short: 'Шкіряні рукавички', price: 960, pair: true,
    about: 'Для роботи в парах і на снарядах. Шкіра, застібка на липучці.',
    sizeLabel: 'Розмір', range: 'XS–XL', sizes: sizes('XS', 'S', 'M', 'L', 'XL'), colors: [{ ...BLACK, photo: 0 }, { ...WHITE, photo: 1 }],
    photos: ['klub-rukavychky-chorni', 'klub-rukavychky-bili'], big: 800, alt: 'Шкіряні рукавички для карате Шінкіокушинкай',
  },
  shins: {
    id: 'shins', section: 'legs', title: 'Щитки для карате, панчоха', short: 'Щитки', price: 600, pair: true,
    about: 'Білий захист гомілки та стопи. Натягується як панчоха, всередині поролон, пʼята й пальці відкриті.',
    sizeLabel: 'Розмір за зростом', range: 'на зріст 110–170 см', sizes: sizes('XS|110–125 см', 'S|125–140 см', 'M|140–150 см', 'L|150–160 см', 'XL|160–170 см'),
    photos: ['shchytky', 'shchytky-2'], big: 1200, real: true, alt: 'Білі щитки-панчоха для карате на гомілках і стопах',
  },
  shins2: {
    id: 'shins2', section: 'legs', title: 'Щитки посилені Шінкіокушинкай', short: 'Посилені щитки', price: 700, pair: true,
    about: 'Посилений захист гомілки та підйому. Чорні, кріплення на липучках.',
    sizeLabel: 'Розмір за зростом', range: 'на зріст від 120 см', sizes: sizes('S|120–140 см', 'M|145–160 см', 'L|165–180 см|shins2_l', 'XL|від 185 см|shins2_l'),
    extraPrices: { shins2_l: { label: 'L і XL', price: 900 } },
    photos: ['klub-shchytky-chorni'], big: 800, alt: 'Чорні посилені щитки для карате Шінкіокушинкай',
  },
  helmet: {
    id: 'helmet', section: 'body', title: 'Шолом із пластиковим забралом', short: 'Шолом', price: 1400,
    about: 'Прозоре забрало спереду закриває обличчя і знімається.',
    sizeLabel: 'Обхват голови', range: 'S–L', sizes: sizes('S|до 53 см', 'M|53–54 см', 'L|55–56 см'), colors: [RED, BLUE, BLACK],
    photos: ['klub-sholom-zabralo'], big: 800, alt: 'Червоний шолом для карате з прозорим пластиковим забралом',
  },
  helmet2: {
    id: 'helmet2', section: 'body', title: 'Шолом із металевим забралом', short: 'Шолом', price: 1700,
    about: 'Металева решітка спереду закриває обличчя і знімається.',
    sizeLabel: 'Обхват голови', range: 'S–L', sizes: sizes('S|до 53 см', 'M|53–54 см', 'L|55–56 см'), colors: [BLUE, BLACK],
    photos: ['klub-sholom-reshitka'], big: 800, alt: 'Синій шолом для карате з металевим забралом',
  },
  chest: {
    id: 'chest', section: 'body', title: 'Нагрудник дитячий Шінкіокушинкай', short: 'Нагрудник', price: 560,
    about: 'Помʼякшує удари в спарингу. Тримається на еластичних ременях і липучці.',
    sizeLabel: 'Розмір одягу', range: 'S–L', sizes: sizes('S|36', 'M|38', 'L|40'),
    photos: ['klub-nahrudnyk'], big: 800, alt: 'Білий дитячий нагрудник для карате Шінкіокушинкай',
  },
  chest2: {
    id: 'chest2', section: 'body', title: 'Нагрудник із чашками', short: 'Нагрудник', price: 670,
    about: 'Захист грудей для спарингу, жіночий. Еластичні ремені й липучка.',
    sizeLabel: 'Розмір', range: 'S–L', sizes: sizes('S', 'M', 'L'),
    photos: ['klub-nahrudnyk-zhin'], big: 800, alt: 'Білий захист грудей із чашками для карате',
  },
  groin: {
    id: 'groin', section: 'body', title: 'Захист паху чоловічий', short: 'Захист паху', price: 300,
    about: 'Захищає від випадкових ударів у пах.',
    sizeLabel: 'Розмір', range: 'XS–XL', sizes: sizes('XS', 'S', 'M', 'L', 'XL'),
    photos: ['klub-pakh-chol'], big: 800, alt: 'Чоловічий захист паху для карате',
  },
  groin2: {
    id: 'groin2', section: 'body', title: 'Захист паху жіночий', short: 'Захист паху', price: 400,
    about: 'Захищає від випадкових ударів у пах.',
    sizeLabel: 'Розмір', range: 'S–XL', sizes: sizes('S', 'M', 'L', 'XL'),
    photos: ['klub-pakh-zhin'], big: 800, alt: 'Жіночий захист паху для карате',
  },
  knees: {
    id: 'knees', section: 'body', title: 'Наколінники', short: 'Наколінники', price: 600, pair: true,
    about: 'Закривають усю колінну чашечку. Дві широкі резинки й липучка під коліном, щоб не сповзали.',
    sizeLabel: 'Обхват коліна', range: 'обхват 25–45 см', sizes: sizes('S|25–30 см', 'M|30–35 см', 'L|35–40 см', 'XL|40–45 см'),
    photos: ['klub-nakolinnyky'], big: 800, alt: 'Білі наколінники для карате',
  },
};
export const GEAR_IDS = Object.keys(GEAR) as GearId[];

/** Усі ціни, які можна змінити в адмінці. Пояс тут не міняємо: він коштує однаково окремо й разом із доґі. */
export const GEAR_PRICE_ROWS: { key: string; id: GearId; label: string; price: number }[] = GEAR_IDS.flatMap((id) => {
  const g = GEAR[id], more = Object.entries(g.extraPrices ?? {});
  return [{ key: id as string, id, label: `${g.title}${more.length ? ', S і M' : ''}`, price: g.price }, ...more.map(([key, x]) => ({ key, id, label: `${g.title}, ${x.label}`, price: x.price }))];
});
export const GEAR_PRICES: GearPrices = Object.fromEntries(GEAR_PRICE_ROWS.map((r) => [r.key, r.price]));

export const gearPrice = (id: GearId, size: string, prices: GearPrices) => prices[GEAR[id].sizes.find((s) => s.id === size)?.pk ?? id];
export const gearFrom = (id: GearId, prices: GearPrices) => Math.min(prices[id], ...Object.keys(GEAR[id].extraPrices ?? {}).map((k) => prices[k]));
export const gearTo = (id: GearId, prices: GearPrices) => Math.max(prices[id], ...Object.keys(GEAR[id].extraPrices ?? {}).map((k) => prices[k]));

/** Лишає тільки справжні товари, розміри й кольори, по одному рядку на товар. */
export function cleanGear(raw: unknown): GearLine[] {
  if (!Array.isArray(raw)) return [];
  const out: GearLine[] = [];
  for (const g of raw.slice(0, 30) as any[]) {
    const id = String(g?.id ?? '') as GearId;
    if (!GEAR_IDS.includes(id) || out.some((x) => x.id === id)) continue;
    const size = GEAR[id].sizes.find((s) => s.id === g?.size)?.id, color = GEAR[id].colors?.find((c) => c.id === g?.color)?.id;
    if (size && (color || !GEAR[id].colors)) out.push({ id, size, qty: Math.min(10, Math.max(1, Math.round(Number(g.qty)) || 1)), ...(color ? { color } : {}) });
  }
  return out;
}

export const gearPick = (g: GearLine) => [GEAR[g.id].colors?.find((c) => c.id === g.color)?.title.toLowerCase(), g.size].filter(Boolean).join(', ');
const gearLabel = (g: GearLine) => `${GEAR[g.id].title}, ${gearPick(g)}${g.qty > 1 ? ` × ${g.qty}` : ''}`;

type Goods = { id: number; title: string; price_uah: number; sizes: string[] };
/** Рядки чека для товарів з адмінки. null: чогось уже немає або розмір не той. */
export function goodsItems(raw: unknown, list: Goods[]): { label: string; sum: number }[] | null {
  if (!Array.isArray(raw)) return [];
  const out: { label: string; sum: number }[] = [];
  for (const x of raw as any[]) {
    const g = list.find((p) => p.id === Number(x?.id)), size = String(x?.size ?? ''), qty = Math.min(10, Math.max(1, Math.round(Number(x?.qty)) || 1));
    if (!g || (g.sizes.length > 0 && !g.sizes.includes(size))) return null;
    out.push({ label: `${g.title}${g.sizes.length ? `, ${size}` : ''}${qty > 1 ? ` × ${qty}` : ''}`, sum: g.price_uah * qty });
  }
  return out;
}

/** Спільний чек: доґі з кількістю й екіпіровка. Без доґі рахуємо лише екіпіровку. */
export function merchQuote(dogi: DogiChoice | null, gear: GearLine[], extras: DogiExtras, prices: GearPrices, goods: DogiItem[] = []) {
  const d = dogi ? dogiQuote(dogi, extras) : null;
  const dq = dogi ? Math.min(10, Math.max(1, Math.round(dogi.qty) || 1)) : 1;
  const dogiItems: DogiItem[] = d?.ok ? d.items.map((i) => ({ label: `${i.label}${dq > 1 ? ` × ${dq}` : ''}`, sum: i.sum === null ? null : i.sum * dq })) : [];
  const gearItems: DogiItem[] = [...gear.map((g) => ({ label: gearLabel(g), sum: gearPrice(g.id, g.size, prices) * g.qty })), ...goods];
  const items = [...dogiItems, ...gearItems];
  return {
    ok: items.length > 0 && (!dogi || !!d?.ok), items, gearItems, dogi: d,
    base: items.reduce((n, i) => n + (i.sum ?? 0), 0),
    open: items.some((i) => i.sum === null),
  };
}
