import React, { useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import type { PinId } from './pin3d';
import { StageButton, StageShell } from './stage';

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 3D-пін. Поки модель вантажиться або якщо браузер не вміє 3D, видно фото. */
export const PinView = ({ id, alt, pins, onPick }: { id: PinId; alt: string; pins: { id: PinId; short: string }[]; onPick: (id: PinId) => void }) => {
  const canvas = useRef<HTMLCanvasElement>(null), api = useRef<{ flip: () => void; stop: () => void } | null>(null);
  const [ready, setReady] = useState(false), [flat, setFlat] = useState(false);
  useEffect(() => {
    let gone = false; setReady(false);
    import('./pin3d').then((m) => { if (!gone && canvas.current) api.current = m.mountPin(canvas.current, id, calm(), () => setReady(true)); }).catch(() => setFlat(true));
    return () => { gone = true; api.current?.stop(); api.current = null; };
  }, [id]);
  return (
    <StageShell hint={flat ? undefined : 'Покрути або торкнись, щоб перевернути'} label={alt}
      controls={<>
        {pins.map((p) => <StageButton key={p.id} on={p.id === id} onClick={() => onPick(p.id)}>{p.short}</StageButton>)}
        {!flat && <StageButton onClick={() => api.current?.flip()} aria-label="Перевернути"><RotateCw size={18} aria-hidden="true" /></StageButton>}
      </>}>
      {(!ready || flat) && <img src={`/gear/${id}-600.webp`} alt={alt} width={600} height={600} className="absolute left-1/2 top-[44%] w-[min(58%,380px)] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60" />}
      {!flat && <canvas key={id} ref={canvas} role="img" aria-label={alt} className={`absolute inset-0 h-full w-full cursor-grab touch-pan-y active:cursor-grabbing transition-opacity duration-500 ${ready ? 'opacity-100' : 'opacity-0'}`} />}
    </StageShell>
  );
};
