// Захист для дітей на сторінці мерчу: товари, розміри й ціни. Одна таблиця для сайту й сервера.
import { dogiQuote, type DogiChoice, type DogiExtras, type DogiItem } from './dogi.js';

export type GearId = 'gloves' | 'shins';
export type GearSize = { id: string; note?: string };
export type GearLine = { id: GearId; size: string; qty: number };
export type GearPrices = Record<GearId, number>;

export const GEAR: Record<GearId, { id: GearId; title: string; short: string; about: string; price: number; sizes: GearSize[]; photos: string[]; alt: string }> = {
  gloves: {
    id: 'gloves', title: 'Рукавички для карате, панчоха', short: 'Рукавички',
    about: 'Білі накладки на руки. Натягуються як панчоха, на кулаці поролон, пальці відкриті.',
    price: 280,
    sizes: [{ id: 'XS' }, { id: 'S' }, { id: 'M' }, { id: 'L' }, { id: 'XL' }],
    photos: ['rukavytsi'], alt: 'Білі рукавички-панчоха для карате на руках',
  },
  shins: {
    id: 'shins', title: 'Щитки для карате, панчоха', short: 'Щитки',
    about: 'Білий захист гомілки та стопи. Натягується як панчоха, всередині поролон, пʼята й пальці відкриті.',
    price: 600,
    sizes: [{ id: 'XS', note: '110–125 см' }, { id: 'S', note: '125–140 см' }, { id: 'M', note: '140–150 см' }, { id: 'L', note: '150–160 см' }, { id: 'XL', note: '160–170 см' }],
    photos: ['shchytky', 'shchytky-2'], alt: 'Білі щитки-панчоха для карате на гомілках і стопах',
  },
};
export const GEAR_IDS = Object.keys(GEAR) as GearId[];
export const GEAR_PRICES = Object.fromEntries(GEAR_IDS.map((id) => [id, GEAR[id].price])) as GearPrices;

/** Лишає тільки справжні товари й розміри, по одному рядку на товар. */
export function cleanGear(raw: unknown): GearLine[] {
  if (!Array.isArray(raw)) return [];
  const out: GearLine[] = [];
  for (const g of raw.slice(0, 10) as any[]) {
    const id = String(g?.id ?? '') as GearId;
    if (!GEAR_IDS.includes(id) || out.some((x) => x.id === id)) continue;
    const size = GEAR[id].sizes.find((s) => s.id === g?.size)?.id;
    if (size) out.push({ id, size, qty: Math.min(10, Math.max(1, Math.round(Number(g.qty)) || 1)) });
  }
  return out;
}

const gearLabel = (g: GearLine) => `${GEAR[g.id].title}, ${g.size}${g.qty > 1 ? ` × ${g.qty}` : ''}`;

/** Спільний чек: доґі з кількістю і захист. Без доґі рахуємо лише захист. */
export function merchQuote(dogi: DogiChoice | null, gear: GearLine[], extras: DogiExtras, prices: GearPrices) {
  const d = dogi ? dogiQuote(dogi, extras) : null;
  const dq = dogi ? Math.min(10, Math.max(1, Math.round(dogi.qty) || 1)) : 1;
  const dogiItems: DogiItem[] = d?.ok ? d.items.map((i) => ({ label: `${i.label}${dq > 1 ? ` × ${dq}` : ''}`, sum: i.sum === null ? null : i.sum * dq })) : [];
  const gearItems: DogiItem[] = gear.map((g) => ({ label: gearLabel(g), sum: prices[g.id] * g.qty }));
  const items = [...dogiItems, ...gearItems];
  return {
    ok: items.length > 0 && (!dogi || !!d?.ok), items, gearItems, dogi: d,
    base: items.reduce((n, i) => n + (i.sum ?? 0), 0),
    open: items.some((i) => i.sum === null),
  };
}
