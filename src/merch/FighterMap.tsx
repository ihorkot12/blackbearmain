import React from 'react';
import { Check } from 'lucide-react';

export type Spot = 'dogi' | 'belt' | 'gloves' | 'shins';

// Точка на фото у частках ширини й висоти, бік підпису і куди наближаємось
const SPOTS: { id: Spot; x: number; y: number; side: 'l' | 'r'; title: string }[] = [
  { id: 'dogi', x: 0.655, y: 0.33, side: 'r', title: 'Доґі' },
  { id: 'belt', x: 0.42, y: 0.442, side: 'l', title: 'Пояс' },
  { id: 'gloves', x: 0.7, y: 0.556, side: 'r', title: 'Рукавички' },
  { id: 'shins', x: 0.345, y: 0.83, side: 'l', title: 'Щитки' },
];
const NEAR: Partial<Record<Spot, { y: number; to: number; z: number }>> = { gloves: { y: 0.55, to: 0.48, z: 1.7 }, shins: { y: 0.83, to: 0.72, z: 1.7 } };

/** Боєць у повній формі: торкаєшся речі й потрапляєш до її вибору. */
export const FighterMap = ({ near, notes, picked, hide, onPick }: { near: string | null; hide: string[]; notes: Record<Spot, string>; picked: Record<Spot, boolean>; onPick: (id: Spot) => void }) => {
  const n = (near && NEAR[near as Spot]) || null;
  return (
    <div className="relative h-[var(--h)] overflow-hidden bg-black [--h:max(72svh,500px)] [--w:calc((var(--h)-0.5rem)*0.5625)] lg:[--h:calc(100svh-4rem)]">
      <div
        className="absolute left-1/2 top-0 h-[calc(var(--h)-0.5rem)] w-[var(--w)] transition-transform duration-500 ease-out motion-reduce:transition-none"
        style={{ transform: n ? `translateX(-50%) scale(${n.z}) translateY(${(n.to - n.y) * 100}%)` : 'translateX(-50%)', transformOrigin: `50% ${(n?.to ?? 0.5) * 100}%` }}
      >
        <img src="/gear/fighter-756.webp" srcSet="/gear/fighter-756.webp 756w, /gear/fighter-1512.webp 1512w" sizes="(min-width:1024px) 45vw, 75vw" width={1512} height={2688} fetchPriority="high" draggable={false}
          alt="Хлопчик у білому доґі кіокушинкай, з поясом, у рукавичках і щитках для карате" className="h-full w-full [mask-composite:intersect] [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent),linear-gradient(#000_96%,transparent)]" />
      </div>
      <ul className={`transition-opacity duration-200 ${n ? 'pointer-events-none opacity-0' : ''}`} aria-hidden={n ? true : undefined}>
        {SPOTS.filter((s) => !hide.includes(s.id)).map((s) => {
          const at = `calc(50% + var(--w) * ${(s.side === 'r' ? s.x - 0.5 : 0.5 - s.x).toFixed(3)} - 0.75rem)`;
          const edge = 'max(0.5rem, calc(50% - var(--w) * 0.5 - 8rem))';
          const on = picked[s.id];
          return (
            <li key={s.id} className="absolute -translate-y-1/2" style={{ top: `calc((var(--h) - 0.5rem) * ${s.y})`, ...(s.side === 'r' ? { left: at, right: edge } : { right: at, left: edge }) }}>
              <button type="button" tabIndex={n ? -1 : 0} onClick={() => onPick(s.id)} className={`group flex min-h-12 w-full items-center ${s.side === 'l' ? 'flex-row-reverse' : ''} rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-white`}>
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
