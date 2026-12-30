import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { DOGI_BELTS, DOGI_BELT_PRICE, DOGI_LINES, cleanDogiName, latinName, type DogiExtras, type DogiLine } from '../../api/_shared/dogi';
import { GEAR, gearFrom, gearPrice, gearTo, type GearColor, type GearId, type GearLine, type GearPrices, type GoodsLine } from '../../api/_shared/gear';
import { formatUah, productImageUrl, type ShopProduct } from '../shop/shopApi';
import { NamePreview } from './BoySpin';
import { SOON_TEXT, type SoonItem } from './soon';

export type DogiPick = { line: DogiLine; size: string; belt: string | null; nameRaw: string; qty: number };
export const EXAMPLE = 'NAZARENKO TARAS';
export const range = (a: number, b: number) => (a === b ? formatUah(a) : `${formatUah(a).replace(' грн', '')}–${formatUah(b)}`);

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
const legend = 'mb-2 text-base font-semibold';
const pickBtn = (on: boolean) => `rounded-lg border text-base font-semibold leading-tight ${focus} ${on ? 'border-white bg-white text-black' : 'border-white/35 text-white hover:border-white'}`;

/** Віконце товару: на телефоні виїжджає знизу, на компʼютері збоку. */
const Sheet = ({ title, price, sum, picked, onSave, onRemove, onClose, children }: {
  title: string; price: string; sum?: number | null; picked?: boolean; onSave?: (order: boolean) => boolean; onRemove?: () => void; onClose: () => void; children: React.ReactNode;
}) => {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = box.current!, html = document.documentElement, was = html.style.overflow;
    if (!d.open) d.showModal();
    html.style.overflow = 'hidden';
    return () => { html.style.overflow = was; };
  }, []);
  const save = (order: boolean) => { if (!onSave?.(order)) setTimeout(() => box.current?.querySelector('[role=alert]')?.scrollIntoView({ block: 'center' })); };
  return (
    <dialog ref={box} aria-labelledby="sheet-title" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === box.current) onClose(); }}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[88svh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-2xl border-t border-white/25 bg-zinc-950 p-0 text-white backdrop:bg-black/55 lg:inset-y-0 lg:left-auto lg:right-0 lg:h-full lg:max-h-none lg:w-[min(560px,48vw)] lg:rounded-none lg:border-l lg:border-t-0 lg:backdrop:bg-black/25">
      <div className="flex min-h-full flex-col">
        <div className="flex-1 px-5 pt-5 lg:px-8 lg:pt-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="sheet-title" className="font-brand text-2xl font-semibold leading-tight lg:text-3xl">{title}</h2>
              <p className="mt-1 font-brand text-2xl font-semibold tabular-nums">{price}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Закрити" className={`-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/10 ${focus}`}><X size={22} /></button>
          </div>
          {children}
          {picked && <button type="button" onClick={onRemove} className="mt-2 flex min-h-11 w-full items-center justify-center text-base text-zinc-300 underline decoration-white/35 underline-offset-4 hover:text-white">Прибрати із замовлення</button>}
        </div>
        {onSave ? <div className="sticky bottom-0 mt-4 border-t border-white/15 bg-zinc-950 px-5 pt-3 lg:px-8" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
          <button type="button" onClick={() => save(true)} className={`flex min-h-14 w-full items-center justify-center rounded-lg bg-red-600 px-6 text-lg font-bold hover:bg-red-700 ${focus}`}>Замовити{sum == null ? '' : `, ${formatUah(sum)}`}</button>
          <button type="button" onClick={() => save(false)} className={`mt-2 flex min-h-12 w-full items-center justify-center rounded-lg border border-white/35 px-6 text-base font-semibold hover:border-white ${focus}`}>Додати й обирати далі</button>
        </div> : <div style={{ height: 'calc(1.5rem + env(safe-area-inset-bottom))' }} />}
      </div>
    </dialog>
  );
};

const Qty = ({ label, qty, set }: { label: string; qty: number; set: (n: number) => void }) => (
  <div className="mt-5 flex items-center justify-between">
    <span className="text-base font-semibold">{label}</span>
    <div className="flex items-center rounded-lg border border-white/35">
      <button type="button" aria-label="Менше" onClick={() => set(Math.max(1, qty - 1))} className={`flex h-12 w-12 items-center justify-center ${focus}`}><Minus size={18} /></button>
      <span className="w-8 text-center text-lg font-semibold tabular-nums">{qty}</span>
      <button type="button" aria-label="Більше" onClick={() => set(Math.min(10, qty + 1))} className={`flex h-12 w-12 items-center justify-center ${focus}`}><Plus size={18} /></button>
    </div>
  </div>
);

const Colors = ({ list, value, onPick }: { list: GearColor[]; value: string | null; onPick: (c: GearColor) => void }) => (
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
    {list.map((c) => (
      <button key={c.id} type="button" aria-pressed={value === c.id} onClick={() => onPick(c)} className={`${pickBtn(value === c.id)} flex min-h-12 items-center gap-2 px-2.5 py-1.5 text-left max-sm:text-[15px]`}>
        <span aria-hidden="true" className={`h-4 w-5 shrink-0 rounded-[2px] sm:w-7 border ${value === c.id ? 'border-black/40' : 'border-white/50'}`} style={{ background: c.color }} />
        <span>{c.title}{c.note && <span className="block text-xs font-medium opacity-80">{c.note}</span>}</span>
      </button>
    ))}
  </div>
);
const Ask = ({ children }: { children: string }) => <p role="alert" className="mt-2 text-sm text-red-400">{children}</p>;

export const GearSheet = ({ id, line, prices, onSave, onRemove, onClose }: {
  id: GearId; line?: GearLine; prices: GearPrices; onSave: (line: GearLine, order: boolean) => void; onRemove: () => void; onClose: () => void;
}) => {
  const g = GEAR[id], noted = !!g.sizes[0].note;
  const [size, setSize] = useState(line?.size ?? '');
  const [color, setColor] = useState<string | null>(line?.color ?? null);
  const [qty, setQty] = useState(line?.qty ?? 1);
  const [photo, setPhoto] = useState(g.colors?.find((c) => c.id === line?.color)?.photo ?? 0);
  const [ask, setAsk] = useState(false);
  const one = size ? gearPrice(id, size, prices) : null, from = gearFrom(id, prices), to = gearTo(id, prices);
  const save = (order: boolean) => {
    if (!size || (g.colors && !color)) { setAsk(true); return false; }
    onSave({ id, size, qty, ...(color ? { color } : {}) }, order);
    return true;
  };
  return (
    <Sheet title={g.title} price={one ? formatUah(one) : range(from, to)} sum={one ? one * qty : from === to ? from * qty : null} picked={!!line} onSave={save} onRemove={onRemove} onClose={onClose}>
      <div className="mt-4 flex gap-3">
        <img src={`/gear/${g.photos[photo]}-600.webp`} srcSet={`/gear/${g.photos[photo]}-600.webp 600w, /gear/${g.photos[photo]}-${g.big}.webp ${g.big}w`} sizes="(min-width:1024px) 440px, 60vw" width={600} height={600} alt={g.alt} className={`aspect-square min-w-0 flex-1 rounded-lg object-contain max-h-[23svh] lg:max-h-[38svh] ${g.real ? 'bg-white' : 'bg-[#ebebeb]'}`} />
        {g.photos.length > 1 && (
          <div className="flex w-16 shrink-0 flex-col gap-2">
            {g.photos.map((p, i) => (
              <button key={p} type="button" aria-label={`Фото ${i + 1}`} aria-pressed={photo === i} onClick={() => setPhoto(i)} className={`overflow-hidden rounded-lg border-2 bg-white ${focus} ${photo === i ? 'border-red-600' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                <img src={`/gear/${p}-600.webp`} alt="" width={600} height={600} className="aspect-square w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="mt-4 text-base text-zinc-200">{g.about}</p>
      {g.colors && (
        <fieldset className="mt-5">
          <legend className={legend}>Колір</legend>
          <Colors list={g.colors} value={color} onPick={(c) => { setColor(c.id); if (c.photo !== undefined) setPhoto(c.photo); }} />
          {ask && !color && <Ask>Обери колір</Ask>}
        </fieldset>
      )}
      <fieldset className="mt-5">
        <legend className={legend}>{g.sizeLabel}</legend>
        <div className={`grid gap-2 ${!noted ? 'grid-cols-5' : g.sizes.length === 4 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {g.sizes.map((s) => (
            <button key={s.id} type="button" aria-pressed={size === s.id} onClick={() => setSize(s.id)} className={`${pickBtn(size === s.id)} flex min-h-12 flex-col items-center justify-center px-1 py-1.5`}>
              {s.id}{s.note && <span className="whitespace-nowrap text-xs font-medium opacity-80">{s.note}</span>}{from !== to && <span className="whitespace-nowrap text-xs font-medium opacity-80">{formatUah(gearPrice(id, s.id, prices))}</span>}
            </button>
          ))}
        </div>
        {ask && !size ? <Ask>Обери розмір</Ask> : <p className="mt-2 text-sm text-zinc-400">{id === 'belt' ? 'Угорі довжина пояса, під нею зріст.' : g.sizeLabel.startsWith('Обхват') ? 'Поміряй сантиметровою стрічкою.' : 'Не знаєш розміру? Напиши зріст у коментарі до замовлення, тренер підкаже.'}</p>}
      </fieldset>
      <Qty label={g.pair ? 'Скільки пар' : 'Скільки'} qty={qty} set={setQty} />
      {!g.real && <p className="mt-4 text-sm text-zinc-400">Зображення для прикладу, сам товар може трохи відрізнятися.{g.colors && id !== 'belt' && g.colors[0].photo === undefined ? ' На ньому один із кольорів.' : ''}</p>}
    </Sheet>
  );
};

/** Товар, який ще їде: подивитись можна, замовити ще ні. */
export const SoonSheet = ({ item, onClose }: { item: SoonItem; onClose: () => void }) => {
  const [photo, setPhoto] = useState(0), p = item.photos[photo];
  return (
    <Sheet title={item.title} price={SOON_TEXT} onClose={onClose}>
      <img src={`/gear/${p.src}-800.webp`} width={800} height={800} alt={p.alt} className="mt-4 aspect-square w-full rounded-lg bg-zinc-200 object-contain max-h-[44svh] lg:max-h-[56svh]" />
      <div className="mt-2 grid grid-cols-4 gap-2">
        {item.photos.map((x, i) => (
          <button key={x.src} type="button" aria-label={`Фото ${i + 1}`} aria-pressed={photo === i} onClick={() => setPhoto(i)} className={`overflow-hidden rounded-lg border-2 ${focus} ${photo === i ? 'border-red-600' : 'border-transparent opacity-70 hover:opacity-100'}`}>
            <img src={`/gear/${x.src}-600.webp`} alt="" width={600} height={600} className="aspect-square w-full object-cover" />
          </button>
        ))}
      </div>
      <p className="mt-4 text-base text-zinc-200">{item.about}</p>
      <p className="mt-3 text-base text-zinc-400">Ціну напишемо тут, коли приїде.</p>
    </Sheet>
  );
};

/** Товар з адмінки: футболка, костюм та інше. */
export const GoodsSheet = ({ g, line, onSave, onRemove, onClose }: { g: ShopProduct; line?: GoodsLine; onSave: (line: GoodsLine, order: boolean) => void; onRemove: () => void; onClose: () => void }) => {
  const [size, setSize] = useState(line?.size ?? (g.sizes.length === 1 ? g.sizes[0] : ''));
  const [qty, setQty] = useState(line?.qty ?? 1);
  const [ask, setAsk] = useState(false);
  const save = (order: boolean) => { if (g.sizes.length && !size) { setAsk(true); return false; } onSave({ id: g.id, size, qty }, order); return true; };
  return (
    <Sheet title={g.title} price={formatUah(g.price_uah)} sum={g.price_uah * qty} picked={!!line} onSave={save} onRemove={onRemove} onClose={onClose}>
      {g.has_image && <img src={productImageUrl(g)} alt={g.title} className="mt-4 max-h-[34svh] w-full rounded-lg bg-white object-contain lg:max-h-[46svh]" />}
      {g.description && <p className="mt-4 whitespace-pre-line text-base text-zinc-200">{g.description}</p>}
      {g.sizes.length > 0 && (
        <fieldset className="mt-5">
          <legend className={legend}>Розмір</legend>
          <div className="grid grid-cols-4 gap-2">{g.sizes.map((s) => <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)} className={`${pickBtn(size === s)} min-h-12 px-1`}>{s}</button>)}</div>
          {ask && !size && <Ask>Обери розмір</Ask>}
        </fieldset>
      )}
      <Qty label="Скільки" qty={qty} set={setQty} />
    </Sheet>
  );
};

export const DogiSheet = ({ start, picked, extras, onName, onSave, onRemove, onClose }: {
  start: DogiPick; picked: boolean; extras: DogiExtras; onName: (name: string) => void; onSave: (d: DogiPick, order: boolean) => void; onRemove: () => void; onClose: () => void;
}) => {
  const [d, setD] = useState(start);
  const [ask, setAsk] = useState(false);
  const put = (x: Partial<DogiPick>) => setD((was) => ({ ...was, ...x }));
  const def = DOGI_LINES[d.line], size = def.sizes.find((s) => s.id === d.size), name = cleanDogiName(d.nameRaw), all = def.sizes.map((s) => s.price);
  const sum = size ? (size.price + (d.belt ? DOGI_BELT_PRICE : 0) + (extras.patch ?? 0) + (name ? extras.name ?? 0 : 0)) * d.qty : null;
  const save = (order: boolean) => { if (!size) { setAsk(true); return false; } onSave(d, order); return true; };
  return (
    <Sheet title={`${def.short} доґі Шінкіокушинкай`} price={size ? formatUah(size.price) : range(Math.min(...all), Math.max(...all))} sum={sum} picked={picked} onSave={save} onRemove={onRemove} onClose={onClose}>
      <p className="mt-3 text-base text-zinc-200">{def.about} Клубний шеврон на рукаві.</p>
      {ask && !size && <Ask>Обери розмір</Ask>}
      <table className="mt-3 w-full border-separate border-spacing-0 text-left text-base tabular-nums">
        <caption className="sr-only">Розміри й ціни, обхвати в сантиметрах</caption>
        <thead className="text-sm text-zinc-400"><tr>{[d.line === 'child' ? 'Зріст, см' : 'Зріст / розмір', 'Груди', 'Стегна', 'Ціна'].map((h) => <th key={h} scope="col" className="border-b border-white/20 py-2 pr-3 font-medium first:pl-3 last:text-right">{h}</th>)}</tr></thead>
        <tbody>
          {def.sizes.map((s) => {
            const on = d.size === s.id, td = `border-b py-3 pr-3 first:pl-3 last:text-right ${on ? 'border-white' : 'border-white/10'}`;
            return (
              <tr key={s.id} onClick={() => put({ size: on ? '' : s.id })} className={`cursor-pointer ${on ? 'bg-white text-black' : 'hover:bg-white/10'}`}>
                <td className={td}><button type="button" aria-pressed={on} className="font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current">{s.label}</button></td>
                <td className={td}>{s.chest}</td><td className={td}>{s.hips}</td><td className={`${td} whitespace-nowrap font-semibold`}>{formatUah(s.price)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-sm text-zinc-400">Якщо зріст між розмірами, бери більший.</p>

      <fieldset className="mt-6">
        <legend className={legend}>Пояс</legend>
        <div className="mb-2 grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={!d.belt} onClick={() => put({ belt: null })} className={`${pickBtn(!d.belt)} min-h-12 px-2`}>Без пояса</button>
          <button type="button" aria-pressed={!!d.belt} onClick={() => put({ belt: d.belt ?? 'white' })} className={`${pickBtn(!!d.belt)} min-h-12 whitespace-nowrap px-1 max-sm:text-[15px]`}>З поясом, +{formatUah(DOGI_BELT_PRICE)}</button>
        </div>
        {d.belt && <Colors list={DOGI_BELTS} value={d.belt} onPick={(c) => put({ belt: c.id })} />}
      </fieldset>

      <div className="mt-6">
        <label htmlFor="napys" className={`${legend} block`}>Прізвище та імʼя на куртці</label>
        <input id="napys" className="min-h-12 w-full rounded-lg border border-white/35 bg-black px-4 text-base uppercase text-white outline-none placeholder:text-zinc-400 focus:border-white" placeholder={EXAMPLE} aria-describedby="napys-note" value={d.nameRaw} autoComplete="off" autoCapitalize="characters" spellCheck={false}
          onFocus={() => onName(name)} onChange={(e) => { const nameRaw = latinName(e.target.value); put({ nameRaw }); onName(cleanDogiName(nameRaw)); }} />
        <div className="lg:hidden"><NamePreview name={name || EXAMPLE} /></div>
        <p id="napys-note" className="mt-2 text-sm text-zinc-400">Чорним, унизу куртки зліва. Пиши українською, літери самі стануть англійськими. Звір із закордонним паспортом.{extras.name === null ? ' Ціну напису назве тренер.' : ` Напис: ${formatUah(extras.name)}.`}</p>
      </div>
      <Qty label="Скільки доґі" qty={d.qty} set={(qty) => put({ qty })} />
    </Sheet>
  );
};
