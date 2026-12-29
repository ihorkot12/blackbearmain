import React, { useEffect, useRef, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { GEAR, type GearId, type GearLine, type GearPrices } from '../../api/_shared/gear';
import { formatUah } from '../shop/shopApi';

export type Spot = 'dogi' | 'belt' | GearId;

// Точка на фото у частках ширини й висоти, бік підпису і куди наближаємось
const SPOTS: { id: Spot; x: number; y: number; side: 'l' | 'r'; title: string }[] = [
  { id: 'dogi', x: 0.655, y: 0.33, side: 'r', title: 'Доґі' },
  { id: 'belt', x: 0.42, y: 0.442, side: 'l', title: 'Пояс' },
  { id: 'gloves', x: 0.7, y: 0.556, side: 'r', title: 'Рукавички' },
  { id: 'shins', x: 0.345, y: 0.83, side: 'l', title: 'Щитки' },
];
const NEAR: Partial<Record<Spot, { y: number; to: number; z: number }>> = { gloves: { y: 0.55, to: 0.48, z: 1.7 }, shins: { y: 0.83, to: 0.72, z: 1.7 } };

/** Боєць у повній формі: торкаєшся речі й потрапляєш до її вибору. */
export const FighterMap = ({ near, notes, picked, onPick }: { near: GearId | null; notes: Record<Spot, string>; picked: Record<Spot, boolean>; onPick: (id: Spot) => void }) => {
  const n = near ? NEAR[near]! : null;
  return (
    <div className="relative h-[var(--h)] overflow-hidden bg-black [--h:max(72svh,500px)] [--w:calc((var(--h)-0.5rem)*0.5625)] lg:[--h:calc(100svh-4rem)]">
      <div
        className="absolute left-1/2 top-0 h-[calc(var(--h)-0.5rem)] w-[var(--w)] transition-transform duration-500 ease-out motion-reduce:transition-none"
        style={{ transform: n ? `translateX(-50%) scale(${n.z}) translateY(${(n.to - n.y) * 100}%)` : 'translateX(-50%)', transformOrigin: `50% ${(n?.to ?? 0.5) * 100}%` }}
      >
        <img src="/gear/fighter-756.webp" srcSet="/gear/fighter-756.webp 756w, /gear/fighter-1512.webp 1512w" sizes="(min-width:1024px) 45vw, 75vw" width={1512} height={2688} fetchPriority="high" draggable={false}
          alt="Хлопчик у білому доґі кіокушинкай, з поясом, у рукавичках і щитках для карате" className="h-full w-full [mask-composite:intersect] [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent),linear-gradient(#000_96%,transparent)]" />
      </div>
      <ul className={`transition-opacity duration-200 ${near ? 'pointer-events-none opacity-0' : ''}`} aria-hidden={near ? true : undefined}>
        {SPOTS.map((s) => {
          const at = `calc(50% + var(--w) * ${(s.side === 'r' ? s.x - 0.5 : 0.5 - s.x).toFixed(3)} - 0.75rem)`;
          const edge = 'max(0.5rem, calc(50% - var(--w) * 0.5 - 8rem))';
          const on = picked[s.id];
          return (
            <li key={s.id} className="absolute -translate-y-1/2" style={{ top: `calc((var(--h) - 0.5rem) * ${s.y})`, ...(s.side === 'r' ? { left: at, right: edge } : { right: at, left: edge }) }}>
              <button type="button" tabIndex={near ? -1 : 0} onClick={() => onPick(s.id)} className={`group flex min-h-12 w-full items-center ${s.side === 'l' ? 'flex-row-reverse' : ''} rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-white`}>
                <span aria-hidden="true" className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-white shadow-[0_0_0_4px_rgba(0,0,0,0.35)] transition-transform group-hover:scale-110 ${on ? 'bg-white text-black' : 'bg-red-600'}`}>
                  {!on && <span className="absolute inset-0 rounded-full bg-red-600 motion-safe:animate-ping [animation-duration:2.4s] -z-10" />}
                  {on && <Check size={14} strokeWidth={3.5} />}
                </span>
                <span aria-hidden="true" className="h-px min-w-2 flex-1 bg-white/70 mix-blend-difference" />
                <span className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-left leading-tight transition-colors ${on ? 'border-white bg-white text-black' : 'border-white/50 bg-black/85 text-white group-hover:border-white'}`}>
                  <span className="block text-sm font-bold">{s.title}</span>
                  <span className={`block text-xs tabular-nums ${on ? 'text-black/75' : 'text-zinc-300'}`}>{notes[s.id]}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

const sizeBtn = (on: boolean) => `flex min-h-12 flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-base font-semibold leading-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${on ? 'border-white bg-white text-black' : 'border-white/35 text-white hover:border-white'}`;

/** Картка товару: фото, розміри, ціна і замовлення. На телефоні виїжджає знизу, на компʼютері збоку. */
export const GearSheet = ({ id, line, prices, onSave, onRemove, onClose }: {
  id: GearId; line?: GearLine; prices: GearPrices; onSave: (line: GearLine, order: boolean) => void; onRemove: () => void; onClose: () => void;
}) => {
  const box = useRef<HTMLDialogElement>(null);
  const g = GEAR[id];
  const [size, setSize] = useState(line?.size ?? '');
  const [qty, setQty] = useState(line?.qty ?? 1);
  const [photo, setPhoto] = useState(0);
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    const d = box.current!, html = document.documentElement, was = html.style.overflow;
    if (!d.open) d.showModal();
    html.style.overflow = 'hidden';
    return () => { html.style.overflow = was; };
  }, []);
  const save = (order: boolean) => { if (!size) { setAsk(true); box.current?.querySelector('fieldset')?.scrollIntoView({ block: 'center' }); return; } onSave({ id, size, qty }, order); };
  return (
    <dialog ref={box} aria-labelledby="gear-title" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === box.current) onClose(); }}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[84svh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-2xl border-t border-white/25 bg-zinc-950 p-0 text-white backdrop:bg-black/55 lg:inset-y-0 lg:left-auto lg:right-0 lg:h-full lg:max-h-none lg:w-[min(520px,46vw)] lg:rounded-none lg:border-l lg:border-t-0 lg:backdrop:bg-black/25">
      <div className="px-5 pt-5 lg:px-8 lg:pt-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="gear-title" className="font-brand text-2xl font-semibold leading-tight lg:text-3xl">{g.title.split(',')[0]}</h2>
            <p className="mt-1 font-brand text-2xl font-semibold tabular-nums">{formatUah(prices[id])}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Закрити" className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><X size={22} /></button>
        </div>
        <div className="mt-4 flex gap-3">
          <img src={`/gear/${g.photos[photo]}-600.webp`} srcSet={`/gear/${g.photos[photo]}-600.webp 600w, /gear/${g.photos[photo]}-1200.webp 1200w`} sizes="(min-width:1024px) 440px, 60vw" width={1200} height={1200} alt={g.alt} className="aspect-square min-w-0 flex-1 rounded-lg bg-white object-contain max-h-[23svh] lg:max-h-[38svh]" />
          {g.photos.length > 1 && (
            <div className="flex w-16 shrink-0 flex-col gap-2">
              {g.photos.map((p, i) => (
                <button key={p} type="button" aria-label={`Фото ${i + 1}`} aria-pressed={photo === i} onClick={() => setPhoto(i)} className={`overflow-hidden rounded-lg border-2 bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${photo === i ? 'border-red-600' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                  <img src={`/gear/${p}-600.webp`} alt="" width={600} height={600} className="aspect-square w-full" />
                </button>
              ))}
            </div>
          )}
        </div>
        <fieldset className="mt-5">
          <legend className="mb-2 text-base font-semibold">{g.sizes[0].note ? 'Розмір за зростом' : 'Розмір'}</legend>
          <div className={`grid gap-2 ${g.sizes[0].note ? 'grid-cols-3' : 'grid-cols-5'}`}>
            {g.sizes.map((s) => (
              <button key={s.id} type="button" aria-pressed={size === s.id} onClick={() => { setSize(s.id); setAsk(false); }} className={sizeBtn(size === s.id)}>
                {s.id}{s.note && <span className="whitespace-nowrap text-xs font-medium opacity-80">{s.note}</span>}
              </button>
            ))}
          </div>
          <p role={ask ? 'alert' : undefined} className={`mt-2 text-sm ${ask ? 'text-red-400' : 'text-zinc-400'}`}>{ask ? 'Обери розмір' : g.sizes[0].note ? 'Зріст між розмірами? Спитай тренера.' : 'Не знаєш розміру? Напиши зріст у коментарі до замовлення, тренер підкаже.'}</p>
        </fieldset>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-base font-semibold">Скільки пар</span>
          <div className="flex items-center rounded-lg border border-white/35">
            <button type="button" aria-label="Менше" onClick={() => setQty((q) => Math.max(1, q - 1))} className="flex h-12 w-12 items-center justify-center"><Minus size={18} /></button>
            <span className="w-8 text-center text-lg font-semibold tabular-nums">{qty}</span>
            <button type="button" aria-label="Більше" onClick={() => setQty((q) => Math.min(10, q + 1))} className="flex h-12 w-12 items-center justify-center"><Plus size={18} /></button>
          </div>
        </div>
        <p className="mt-4 text-base text-zinc-200">{g.about}</p>
        {line && <button type="button" onClick={onRemove} className="mt-2 flex min-h-11 w-full items-center justify-center text-base text-zinc-300 underline decoration-white/35 underline-offset-4 hover:text-white">Прибрати із замовлення</button>}
        <p className="mb-4 mt-3 text-sm text-zinc-400">Фото товару: BSW.</p>
      </div>
      <div className="sticky bottom-0 border-t border-white/15 bg-zinc-950 px-5 pt-3 lg:px-8" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
        <button type="button" onClick={() => save(true)} className="flex min-h-14 w-full items-center justify-center rounded-lg bg-red-600 px-6 text-lg font-bold hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Замовити, {formatUah(prices[id] * qty)}</button>
        <button type="button" onClick={() => save(false)} className="mt-2 flex min-h-12 w-full items-center justify-center rounded-lg border border-white/35 px-6 text-base font-semibold hover:border-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Додати й обирати далі</button>
      </div>
    </dialog>
  );
};
