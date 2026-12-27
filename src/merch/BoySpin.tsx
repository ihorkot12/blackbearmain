import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

// Повний оберт хлопчика в доґі: 121 кадр, 24 к/с. Кадр 1 анфас, кадр 62 спиною.
// Напис на куртці малюємо самі, тому покупець бачить своє імʼя, а не зразок.
const FPS = 24, FRAMES = 121, BACK = 60, W = 1040, H = 1920, K = 2.5;
export type BoyLook = 'front' | 'back';

// Напис унизу куртки зліва: кадр, лівий і правий край, середина по висоті, нахил. Точки зняті з руху тканини на відео.
const TRACK = [[36, 304, 311, 461, -0.1], [39, 293, 310, 461, -0.08], [42, 283, 314.5, 461, -0.06], [45, 271, 314, 461, -0.04], [48, 256, 309, 460, -0.02], [51, 240, 300, 459, 0], [54, 224, 288, 458, 0.01], [57, 211, 275, 458, 0.02], [60, 200, 262, 458, 0.02], [63, 190, 247, 457, 0.03], [66, 184.5, 233, 456, 0.05], [69, 182.5, 221, 455, 0.07], [72, 185, 210, 455, 0.09], [75, 191, 201, 456, 0.1], [77, 195, 199, 457, 0.1]];
const place = (f: number) => {
  const i = TRACK.findIndex((p) => p[0] >= f);
  if (i < 1) return null;
  const a = TRACK[i - 1], b = TRACK[i], a0 = TRACK[i - 2] ?? a, b1 = TRACK[i + 1] ?? b, k = (f - a[0]) / (b[0] - a[0]);
  // крива Катмулла-Рома, щоб рух був без ривків
  const at = (c: number) => {
    const m0 = ((b[c] - a0[c]) / (b[0] - a0[0])) * (b[0] - a[0]), m1 = ((b1[c] - a[c]) / (b1[0] - a[0])) * (b[0] - a[0]), k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * a[c] + (k3 - 2 * k2 + k) * m0 + (-2 * k3 + 3 * k2) * b[c] + (k3 - k2) * m1;
  };
  return { x0: (at(1) - 48) * K, x1: (at(2) - 48) * K, y: at(3) * K, s: at(4), o: Math.min(1, (f - 36) / 2.5, (77 - f) / 2.5) };
};
const TW = 1000, TH = 440, TALL = 27 * K;
// Наближення до напису, коли хлопчик стоїть спиною
const ZOOM = 1.9, FX = (248 - 48) * K, FY = 458 * K;

const label = (text: string) => {
  const c = document.createElement('canvas');
  c.width = TW / 2; c.height = TH / 2;
  const g = c.getContext('2d')!;
  g.scale(0.5, 0.5);
  const [last, ...rest] = text.split(' '), first = rest.join(' ');
  const line = (s: string, y: number, size: number, max: number) => {
    g.font = `600 ${size}px Oswald, Impact, sans-serif`;
    (g as any).letterSpacing = `${size * 0.05}px`;
    const w = g.measureText(s).width, k = Math.min(1, max / w);
    g.save(); g.translate(TW / 2, y); g.scale(k, k < 0.6 ? k * 1.25 : 1 - (1 - k) * 0.6); g.fillText(s, 0, 0); g.restore();
  };
  g.fillStyle = '#0d0d0f'; g.textAlign = 'center'; g.textBaseline = 'middle';
  line(last, first ? 130 : 200, 180, 960);
  if (first) line(first, 320, 130, 760);
  return c;
};

export const BoySpin = ({ name, look }: { name: string; look: { id: BoyLook; n: number } | null }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const tex = useRef<HTMLCanvasElement | null>(null);
  const hold = useRef(0);          // до якої миті стоїмо на місці
  const stop = useRef(false);      // людина натиснула паузу або покрутила сама
  const last = useRef(-1);
  const near = useRef(0);          // наближення до напису: 0…1
  const close = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [front, setFront] = useState(true); // показуємо фото у повній чіткості

  const draw = () => {
    const v = video.current, g = canvas.current?.getContext('2d');
    if (!v || !g || v.readyState < 2) return;
    const e = near.current * near.current * (3 - 2 * near.current), z = 1 + (ZOOM - 1) * e;
    g.setTransform(z, 0, 0, z, e * (W * 0.5 - ZOOM * FX), e * (H * 0.5 - ZOOM * FY));
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.imageSmoothingQuality = 'high';
    g.drawImage(v, 0, 0, W, H);
    const p = tex.current && place(v.currentTime * FPS + 1);
    if (!p) return;
    g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.93 * Math.max(0, p.o);
    g.transform(1, p.s, 0, 1, p.x0, p.y - TALL / 2 - (p.s * (p.x1 - p.x0)) / 2);
    g.drawImage(tex.current!, 0, 0, p.x1 - p.x0, TALL);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  };

  useEffect(() => {
    const make = () => { tex.current = name ? label(name) : null; draw(); };
    make();
    document.fonts?.load('600 60px Oswald', 'ABC').then(make).catch(() => {});
  }, [name]);

  useEffect(() => {
    const v = video.current!;
    let id = 0, gone = false, time = 0;
    v.playbackRate = 0.85;
    const tick = () => {
      if (gone) return;
      id = requestAnimationFrame(tick);
      if (v.readyState < 2) return;
      const f = Math.round(v.currentTime * FPS), now = performance.now();
      const to = close.current && Math.abs(f - BACK) < 3 && !(hold.current && now > hold.current - 700) ? 1 : 0, dt = Math.min(50, now - time) / 700;
      time = now;
      if (near.current !== to) { near.current = to ? Math.min(1, near.current + dt) : Math.max(0, near.current - dt); draw(); }
      if (f !== last.current) {
        // зупинка спиною: наближаємось, щоб прочитати напис
        if (!stop.current && last.current < BACK && last.current > BACK - 12 && f >= BACK) { v.pause(); close.current = true; hold.current = now + 3400; }
        last.current = f;
        draw();
        setFront(f <= 1 || f >= FRAMES - 2);
      }
      if (v.ended && !hold.current) hold.current = now + 1600;
      if (hold.current && now > hold.current && !stop.current) {
        hold.current = 0; close.current = false;
        if (v.ended || f >= FRAMES - 2) v.currentTime = 0;
        v.play().catch(() => setPlaying(false));
      }
    };
    id = requestAnimationFrame(tick);
    const first = setTimeout(() => !stop.current && v.play().then(() => setPlaying(true)).catch(() => { stop.current = true; setPlaying(false); }), 900);
    v.addEventListener('seeked', draw);
    return () => { gone = true; cancelAnimationFrame(id); clearTimeout(first); v.removeEventListener('seeked', draw); };
  }, []);

  const go = (on: boolean) => {
    const v = video.current!;
    stop.current = !on; hold.current = 0; close.current = false; setPlaying(on);
    if (!on) return v.pause();
    if (v.ended || v.currentTime * FPS >= FRAMES - 2) v.currentTime = 0;
    v.play().catch(() => { stop.current = true; setPlaying(false); });
  };
  const seek = (f: number) => { const v = video.current!; v.currentTime = Math.min((FRAMES - 1) / FPS, Math.max(0, f / FPS)) + 0.001; };
  useEffect(() => {
    if (!look) return;
    go(false);
    seek(look.id === 'back' ? BACK : 0);
    close.current = look.id === 'back';
  }, [look]);

  const drag = useRef<{ x: number; f: number } | null>(null);
  const move = (e: React.PointerEvent) => {
    const d = drag.current, v = video.current!;
    if (!d || v.seeking) return;
    seek((((d.f - ((e.clientX - d.x) / e.currentTarget.clientWidth) * 110) % 120) + 120) % 120);
  };

  return (
    <div
      className="relative h-[66svh] min-h-[430px] cursor-grab touch-pan-y select-none overflow-hidden bg-black active:cursor-grabbing lg:h-[calc(100svh-4rem)]"
      onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); go(false); drag.current = { x: e.clientX, f: video.current!.currentTime * FPS }; }}
      onPointerMove={move}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    >
      <video ref={video} muted playsInline preload="auto" className="pointer-events-none absolute h-px w-px opacity-0" aria-hidden="true">
        <source src="/dogi/turn.mp4" type='video/mp4; codecs="avc1.640028"' />
        <source src="/dogi/turn.webm" type='video/webm; codecs="vp9"' />
      </video>
      <div className="absolute inset-0 mx-auto aspect-[13/24] h-full [mask-composite:intersect] [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent),linear-gradient(transparent,#000_5%,#000_95%,transparent)]">
        <canvas ref={canvas} width={W} height={H} role="img" aria-label="Хлопчик у доґі повертається: канджі на грудях, клубний шеврон збоку на рукаві, прізвище та імʼя внизу куртки" className="absolute inset-0 h-full w-full" />
        <img src="/dogi/front-780.webp" srcSet="/dogi/front-780.webp 780w, /dogi/front-1560.webp 1560w" sizes="(min-width:1024px) 50vw, 60vw" width={1560} height={2880} alt="Хлопчик у білому доґі Шінкіокушинкай з канджі на грудях і шевроном Black Bear Dojo на правому рукаві" draggable={false} className={`absolute inset-0 h-full w-full transition-opacity duration-300 ${front ? 'opacity-100' : 'opacity-0'}`} />
      </div>
      <button type="button" aria-label={playing ? 'Зупинити' : 'Крутити'} onClick={() => go(!playing)} className="absolute bottom-4 right-4 flex h-12 w-12 items-center justify-center rounded-lg bg-white text-black hover:bg-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        {playing ? <Pause size={20} fill="currentColor" aria-hidden="true" /> : <Play size={20} fill="currentColor" aria-hidden="true" />}
      </button>
    </div>
  );
};
