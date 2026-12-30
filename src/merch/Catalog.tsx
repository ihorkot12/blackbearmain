import React from 'react';
import { Check } from 'lucide-react';
import { DOGI_LINES, type DogiLine } from '../../api/_shared/dogi';
import { GEAR, GEAR_IDS, GEAR_SECTIONS, SHOP_CATEGORIES, gearFrom, gearPick, gearTo, type GearId, type GearLine, type GearPrices, type GoodsLine, type ShopCategory } from '../../api/_shared/gear';
import { formatUah, productImageUrl, type ShopProduct } from '../shop/shopApi';
import { range, type DogiPick } from './Sheets';
import { SOON, SOON_TEXT, type SoonItem } from './soon';

type Row = { key: string; title: string; sizes: string; price: string; low?: string; img: string | null; alt: string; picked?: string; soon?: boolean; onOpen: () => void };
export type Category = { id: ShopCategory; title: string; groups: { title?: string; rows: Row[] }[]; from: string | null; img: string | null };

const times = (n: number) => (n > 1 ? ` × ${n}` : '');

export const catalog = ({ dogi, gear, cart, prices, off, goods, onDogi, onGear, onGoods, onSoon }: {
  dogi: DogiPick | null; gear: GearLine[]; cart: GoodsLine[]; prices: GearPrices; off: string[]; goods: ShopProduct[]; onDogi: (l: DogiLine) => void; onGear: (id: GearId) => void; onGoods: (g: ShopProduct) => void; onSoon: (s: SoonItem) => void;
}): Category[] => SHOP_CATEGORIES.map(({ id, title }) => {
  const mine = goods.filter((g) => (g.category || 'other') === id);
  const own: Row[] = mine.map((g) => {
    const line = cart.find((x) => x.id === g.id);
    return { key: `g${g.id}`, title: g.title, sizes: g.sizes.join(', '), price: formatUah(g.price_uah), img: g.has_image ? productImageUrl(g) : null, alt: g.title, picked: line && `${line.size || 'Додано'}${times(line.qty)}`, onOpen: () => onGoods(g) };
  });
  const groups: Category['groups'] = [], cost = mine.map((g) => g.price_uah);
  let img = own.find((r) => r.img)?.img ?? null;
  if (id === 'dogi') {
    img = '/gear/dogi-dytiache-600.webp';
    groups.push({
      rows: (Object.keys(DOGI_LINES) as DogiLine[]).map((l) => {
        const { short, sizes } = DOGI_LINES[l], all = sizes.map((s) => s.price), low = Math.min(...all);
        cost.push(low);
        return {
          key: l, title: `${short} доґі Шінкіокушинкай`, sizes: `на зріст ${sizes[0].id}–${sizes[sizes.length - 1].id} см`, price: range(low, Math.max(...all)), low: formatUah(low),
          img: `/gear/dogi-${l === 'child' ? 'dytiache' : 'dorosle'}-600.webp`, alt: `${short} кімоно для карате Шінкіокушинкай`,
          picked: dogi?.line === l ? `${dogi.size}${times(dogi.qty)}` : undefined, onOpen: () => onDogi(l),
        };
      }),
    });
  }
  if (id === 'kit') {
    img = '/gear/klub-sholom-zabralo-600.webp';
    for (const s of GEAR_SECTIONS) {
      groups.push({
        title: s.title,
        rows: GEAR_IDS.filter((g) => GEAR[g].section === s.id && !off.includes(g)).map((gid) => {
          const g = GEAR[gid], line = gear.find((x) => x.id === gid), low = gearFrom(gid, prices), high = gearTo(gid, prices);
          cost.push(low);
          return { key: gid, title: g.title, sizes: g.range, price: range(low, high), low: low < high ? formatUah(low) : undefined, img: `/gear/${g.photos[0]}-600.webp`, alt: g.alt, picked: line && `${gearPick(line)}${times(line.qty)}`, onOpen: () => onGear(gid) };
        }),
      });
    }
  }
  if (!own.length) {
    const soon = SOON.filter((s) => s.cat === id).map((s): Row => ({ key: s.id, title: s.title, sizes: '', price: SOON_TEXT, soon: true, img: `/gear/${s.photos[0].src}-600.webp`, alt: s.photos[0].alt, onOpen: () => onSoon(s) }));
    if (soon.length) { img = soon[soon.length - 1].img; groups.push({ rows: soon }); }
  }
  if (own.length) groups.push({ title: groups.length > 1 ? 'Інше' : undefined, rows: own });
  return { id, title, groups: groups.filter((g) => g.rows.length), from: cost.length ? `від ${formatUah(Math.min(...cost))}` : null, img };
}).filter((c) => c.groups.length);

const Emblem = ({ className }: { className: string }) => <span className={`flex items-center justify-center bg-zinc-900 ${className}`}><img src="/bbd-emblem.svg" alt="" width={64} height={64} className="h-3/5 w-3/5 max-w-[72px] opacity-90" /></span>;

/** Плитки розділів: з них починається каталог. */
export const CategoryTiles = ({ list, active, onPick }: { list: Category[]; active: ShopCategory | null; onPick: (id: ShopCategory) => void }) => (
  <nav aria-label="Розділи мерчу">
    <ul className={`grid grid-cols-2 gap-2.5 lg:gap-4 ${list.length > 5 ? 'lg:grid-cols-3' : list.length > 4 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
      {list.map((c, i) => {
        const on = active === c.id, wide = i === list.length - 1 && i % 2 === 0; // непарна остання плитка на телефоні на всю ширину
        return (
          <li key={c.id} className={wide ? 'max-lg:col-span-2' : undefined}>
            <button type="button" aria-pressed={on} onClick={() => onPick(c.id)} className={`flex h-full w-full ${wide ? 'max-lg:items-center' : 'max-lg:flex-col'} overflow-hidden rounded-lg border text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:flex-row lg:items-center ${on ? 'border-white bg-white text-black' : 'border-white/25 hover:border-white'}`}>
              {c.img ? <img src={c.img} alt="" width={600} height={600} className={`h-24 ${wide ? 'w-24 shrink-0' : 'w-full'} bg-white object-cover object-[50%_30%] lg:h-28 lg:w-28 lg:shrink-0`} /> : <Emblem className="h-24 w-full lg:h-28 lg:w-28 lg:shrink-0" />}
              <span className="block px-3 py-2.5 lg:px-4">
                <span className="block font-brand text-xl font-semibold leading-tight lg:text-2xl">{c.title}</span>
                <span className={`mt-0.5 block text-sm tabular-nums ${on ? 'text-black/70' : 'text-zinc-300'}`}>{c.from ?? SOON_TEXT}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  </nav>
);

/** Розділ таблицею: товар, розміри, ціна. Рядок відкриває вибір розміру. */
export const CategoryTable = ({ c, children }: { c: Category; children?: React.ReactNode }) => (
  <section aria-labelledby={`cat-${c.id}`}>
    <h2 id={`cat-${c.id}`} className="scroll-mt-20 font-brand text-3xl font-semibold leading-tight">{c.title}</h2>
    {children}
      <table className="mt-3 w-full border-collapse text-left">
        <caption className="sr-only">{c.title}: товари, розміри й ціни</caption>
        <thead className="sr-only"><tr><th scope="col">Товар</th><th scope="col">Розміри</th><th scope="col">Ціна</th></tr></thead>
        {c.groups.map((s, n) => (
          <tbody key={s.title ?? 'all'}>
            {s.title && <tr><th colSpan={3} scope="rowgroup" className={`pb-2 ${n ? 'pt-7' : 'pt-2'}`}><h3 className="text-lg font-semibold text-zinc-300">{s.title}</h3></th></tr>}
            {s.rows.map((r) => (
              <tr key={r.key} onClick={r.onOpen} className={`group cursor-pointer border-t border-white/15 ${r.picked ? 'bg-white/10' : 'hover:bg-white/5'}`}>
                <td className="py-3 pr-3">
                  <div className="flex items-center gap-3.5">
                    {r.img ? <img src={r.img} alt={r.alt} width={600} height={600} loading="lazy" className="h-[72px] w-[72px] shrink-0 rounded-lg bg-white object-cover sm:h-20 sm:w-20" /> : <Emblem className="h-[72px] w-[72px] shrink-0 rounded-lg sm:h-20 sm:w-20" />}
                    <div className="min-w-0">
                      <button type="button" onClick={(e) => { e.stopPropagation(); r.onOpen(); }} className="text-left text-base font-semibold leading-snug focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">{r.title}</button>
                      {r.sizes && <p className="mt-0.5 text-sm text-zinc-400 xl:hidden">{r.sizes}</p>}
                      {r.picked && <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-black"><Check size={13} strokeWidth={3.5} aria-hidden="true" /></span>{r.picked}</p>}
                    </div>
                  </div>
                </td>
                <td className="hidden w-[170px] py-3 pr-4 text-sm text-zinc-300 xl:table-cell">{r.sizes}</td>
                <td className="w-[1%] py-3 text-right xl:w-[170px]">
                  <span className={`block whitespace-nowrap font-semibold ${r.soon ? 'text-sm text-zinc-300 sm:text-base' : 'font-brand text-lg tabular-nums sm:text-xl'}`}>{r.low ? <><span className="sm:hidden">від {r.low}</span><span className="hidden sm:inline">{r.price}</span></> : r.price}</span>
                  <span aria-hidden="true" className="mt-0.5 block text-sm font-semibold underline decoration-white/35 underline-offset-4 group-hover:text-red-400">{r.soon ? 'Дивитись' : r.picked ? 'Змінити' : 'Обрати'}</span>
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
  </section>
);
