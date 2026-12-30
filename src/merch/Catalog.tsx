import React, { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { DOGI_LINES, type DogiLine } from '../../api/_shared/dogi';
import { GEAR, GEAR_IDS, GEAR_SECTIONS, SHOP_CATEGORIES, gearFrom, gearPick, gearTo, type GearId, type GearLine, type GearPrices, type GoodsLine, type ShopCategory } from '../../api/_shared/gear';
import { formatUah, productImageUrl, type ShopProduct } from '../shop/shopApi';
import { range, type DogiPick } from './Sheets';
import { SOON, SOON_TEXT, type SoonItem } from './soon';

type Row = { key: string; title: string; sizes: string; price: string; low?: string; img: string | null; alt: string; picked?: string; onOpen: () => void };
export type Category = { id: ShopCategory; title: string; groups: { title?: string; rows: Row[] }[]; from: string | null; img: string | null; soon: SoonItem[] };

const times = (n: number) => (n > 1 ? ` × ${n}` : '');

export const catalog = ({ dogi, gear, cart, prices, off, goods, onDogi, onGear, onGoods }: {
  dogi: DogiPick | null; gear: GearLine[]; cart: GoodsLine[]; prices: GearPrices; off: string[]; goods: ShopProduct[]; onDogi: (l: DogiLine) => void; onGear: (id: GearId) => void; onGoods: (g: ShopProduct) => void;
}): Category[] => SHOP_CATEGORIES.map(({ id, title }) => {
  const mine = goods.filter((g) => (g.category || 'other') === id);
  const own: Row[] = mine.map((g) => {
    const line = cart.find((x) => x.id === g.id);
    return { key: `g${g.id}`, title: g.title, sizes: g.sizes.join(', '), price: formatUah(g.price_uah), img: g.has_image ? productImageUrl(g) : null, alt: g.title, picked: line && `${line.size || 'Додано'}${times(line.qty)}`, onOpen: () => onGoods(g) };
  });
  const groups: Category['groups'] = [], cost = mine.map((g) => g.price_uah);
  let img = own.find((r) => r.img)?.img ?? null;
  if (id === 'dogi') {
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
  const soon = own.length ? [] : SOON.filter((x) => x.cat === id);
  if (id !== 'other') img = `/merch3d/thumb-${id}.webp?v=2`;
  if (own.length) groups.push({ title: groups.length > 1 ? 'Інше' : undefined, rows: own });
  return { id, title, groups: groups.filter((g) => g.rows.length), from: cost.length ? `від ${formatUah(Math.min(...cost))}` : null, img, soon };
}).filter((c) => c.groups.length || c.soon.length);

const Emblem = ({ className }: { className: string }) => <span className={`flex items-center justify-center bg-zinc-900 ${className}`}><img src="/bbd-emblem.svg" alt="" width={64} height={64} className="h-3/5 w-3/5 max-w-[72px] opacity-90" /></span>;

/** Вкладки розділів: прилипають під шапкою й підсвічують розділ, який зараз на екрані. */
export const CategoryTabs = ({ list, active, onPick }: { list: Category[]; active: ShopCategory; onPick: (id: ShopCategory) => void }) => {
  const row = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const u = row.current, b = u?.querySelector<HTMLElement>('[aria-current]');
    if (u && b) u.scrollTo({ left: b.offsetLeft - (u.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
  }, [active]);
  return (
    <nav aria-label="Розділи мерчу" className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-20 -mx-4 border-b border-white/15 bg-black lg:-mx-10 lg:px-10">
      <ul ref={row} className="relative flex gap-1 overflow-x-auto px-4 py-2 [scrollbar-width:none] lg:grid lg:auto-cols-fr lg:grid-flow-col lg:px-0">
        {list.map((c) => {
          const on = active === c.id;
          return (
            <li key={c.id} className="shrink-0">
              <button type="button" aria-current={on || undefined} onClick={() => onPick(c.id)} className={`flex min-h-12 w-full items-center gap-2 rounded-lg py-1 pl-1 pr-3 text-base font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white lg:flex-col lg:gap-1.5 lg:px-1 lg:py-2 lg:text-sm xl:text-base ${on ? 'bg-white text-black' : 'text-zinc-200 hover:bg-white/10'}`}>
                {c.img ? <img src={c.img} alt="" width={160} height={160} className="h-10 w-10 shrink-0 rounded-md bg-zinc-900 object-cover lg:h-16 lg:w-16" /> : <Emblem className="h-10 w-10 shrink-0 rounded-md lg:h-16 lg:w-16" />}
                {c.title}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

/** Розділ із товаром, який ще їде: головне тут 3D-сцена, поруч коротко про річ. */
export const SoonSection = ({ c, active, onPick, children }: { c: Category; active: string; onPick: (id: string) => void; children?: React.ReactNode }) => {
  const many = c.soon.length > 1;
  return (
    <section id={`sec-${c.id}`} aria-labelledby={`cat-${c.id}`} className="scroll-mt-36 lg:scroll-mt-56">
      <h2 id={`cat-${c.id}`} className="font-brand text-3xl font-semibold leading-tight">{c.title}</h2>
      {children}
      <div className={many ? 'mt-4 grid grid-cols-2 gap-4 lg:gap-6' : ''}>
        {c.soon.map((x) => {
          const on = many && active === x.id;
          return (
            <article key={x.id} className={many ? '' : 'mt-4'}>
              {many && (
                <button type="button" aria-pressed={on} aria-label={`${x.title}, показати в 3D`} onClick={() => onPick(x.id)} className={`mb-3 block w-full overflow-hidden rounded-lg border-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${on ? 'border-white' : 'border-transparent opacity-80 hover:opacity-100'}`}>
                  <img src={`/gear/${x.photos[0].src}-600.webp`} alt={x.photos[0].alt} width={600} height={600} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                </button>
              )}
              <h3 className="font-brand text-2xl font-semibold leading-tight">{x.title}</h3>
              <p className="mt-1 text-base font-semibold text-zinc-300">{SOON_TEXT}</p>
              <p className="mt-2 max-w-[60ch] text-base text-zinc-200">{x.about}</p>
              {!many && x.photos.length > 0 && <div className="mt-4 grid max-w-md grid-cols-2 gap-3">{x.photos.map((p) => <img key={p.src} src={`/gear/${p.src}-600.webp`} alt={p.alt} width={600} height={600} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />)}</div>}
            </article>
          );
        })}
      </div>
    </section>
  );
};

/** Розділ таблицею: товар, розміри, ціна. Рядок відкриває вибір розміру. */
export const CategoryTable = ({ c, children }: { c: Category; children?: React.ReactNode }) => (
  <section id={`sec-${c.id}`} aria-labelledby={`cat-${c.id}`} className="scroll-mt-36 lg:scroll-mt-56">
    <h2 id={`cat-${c.id}`} className="font-brand text-3xl font-semibold leading-tight">{c.title}</h2>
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
                      <p className="mt-0.5 text-sm text-zinc-400 xl:hidden">{r.sizes}</p>
                      {r.picked && <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-black"><Check size={13} strokeWidth={3.5} aria-hidden="true" /></span>{r.picked}</p>}
                    </div>
                  </div>
                </td>
                <td className="hidden w-[170px] py-3 pr-4 text-sm text-zinc-300 xl:table-cell">{r.sizes}</td>
                <td className="w-[1%] py-3 text-right xl:w-[170px]">
                  <span className="block whitespace-nowrap font-brand text-lg font-semibold tabular-nums sm:text-xl">{r.low ? <><span className="sm:hidden">від {r.low}</span><span className="hidden sm:inline">{r.price}</span></> : r.price}</span>
                  <span aria-hidden="true" className="mt-0.5 block text-sm font-semibold underline decoration-white/35 underline-offset-4 group-hover:text-red-400">{r.picked ? 'Змінити' : 'Обрати'}</span>
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
  </section>
);
