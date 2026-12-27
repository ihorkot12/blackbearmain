import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

// Повний оберт хлопчика в доґі: 121 кадр, 24 к/с. Кадр 1 анфас, кадр 62 спиною.
// Напис на куртці малюємо самі, тому покупець бачить своє імʼя, а не зразок.
const FPS = 24, FRAMES = 121, W = 1040, H = 1920, K = 2.5, X0 = 48;
export type BoyLook = 'front' | 'patch' | 'name';

// Де зупиняємось і наближаємось: кадр, точка на кадрі, збільшення, скільки стоїмо
const STOPS = {
  name: { f: 60, x: (250 - X0) * K, y: 452 * K, z: 1.9, ms: 3600 },
  patch: { f: 92, x: (212 - X0) * K, y: 306 * K, z: 2.5, ms: 3000 },
};
type Stop = keyof typeof STOPS;

// Напис унизу куртки зліва одним рядком: кадр, лівий край, середина, правий край, висота, нахил.
// Точки зняті з руху тканини на відео.
const TRACK = [
  [36, 303, 309, 312, 463, -0.06], [39, 293, 307, 312, 463, -0.05], [42, 283, 307, 317, 463, -0.03], [45, 271, 305.5, 324, 463, -0.01],
  [48, 256, 298, 325.5, 463, 0.005], [51, 240, 287, 326.5, 463, 0.015], [54, 224, 275.5, 320, 463, 0.025], [57, 211, 263, 311, 463, 0.035],
  [60, 200, 250, 300, 463, 0.04], [63, 190, 236.5, 285, 463, 0.045], [66, 184.5, 222.5, 270, 463, 0.055], [69, 182.5, 212, 256.5, 463, 0.07],
  [72, 185, 207, 243, 463, 0.08], [75, 191, 205, 233, 463, 0.08], [78, 198, 205, 222, 463, 0.08], [81, 199, 204, 213, 463, 0.08],
];
const place = (f: number) => {
  const i = TRACK.findIndex((p) => p[0] >= f);
  if (i < 1) return null;
  const a = TRACK[i - 1], b = TRACK[i], a0 = TRACK[i - 2] ?? a, b1 = TRACK[i + 1] ?? b, k = (f - a[0]) / (b[0] - a[0]);
  // крива Катмулла-Рома, щоб рух був без ривків
  const at = (c: number) => {
    const m0 = ((b[c] - a0[c]) / (b[0] - a0[0])) * (b[0] - a[0]), m1 = ((b1[c] - a[c]) / (b1[0] - a[0])) * (b[0] - a[0]), k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * a[c] + (k3 - 2 * k2 + k) * m0 + (-2 * k3 + 3 * k2) * b[c] + (k3 - k2) * m1;
  };
  const x0 = (at(1) - X0) * K, xm = (at(2) - X0) * K, x1 = (at(3) - X0) * K;
  return { x0, xm, x1, y: at(4) * K, s: at(5), o: Math.max(0, Math.min(1, (f - 36) / 2.5, (81 - f) / 2.5)) };
};
const TW = 1500, TH = 240, TALL = 16 * K;

let font: Promise<unknown> | null = null;
const loadFont = () => (font ??= typeof FontFace === 'undefined' ? Promise.resolve() : new FontFace('DogiName', 'url(/dogi/oswald-700.woff2)', { weight: '700' }).load().then((f) => (document as any).fonts.add(f)).catch(() => {}));

const label = (text: string) => {
  const c = document.createElement('canvas');
  c.width = TW; c.height = TH;
  const g = c.getContext('2d')!;
  let size = 196;
  const set = () => { g.font = `700 ${size}px DogiName, Oswald, Impact, sans-serif`; (g as any).letterSpacing = `${size * 0.045}px`; return g.measureText(text).width; };
  const w = set();
  if (w > TW - 20) { size *= (TW - 20) / w; set(); }
  g.fillStyle = g.strokeStyle = '#08080a'; g.lineWidth = size * 0.035; g.lineJoin = 'round'; g.textBaseline = 'middle';
  g.fillText(text, 8, TH / 2 + size * 0.05); g.strokeText(text, 8, TH / 2 + size * 0.05);
  return c;
};

/** Напис лягає на тканину: далекий край стискається, нахил як у низу куртки. */
const drawName = (g: CanvasRenderingContext2D, tex: HTMLCanvasElement, bend: HTMLCanvasElement, p: NonNullable<ReturnType<typeof place>>) => {
  const n = Math.max(2, Math.round((p.x1 - p.x0) * 2)), b = 4 * p.xm - 3 * p.x0 - p.x1, c = 2 * (p.x0 + p.x1 - 2 * p.xm);
  bend.width = n; bend.height = Math.round(TALL * 2);
  const q = bend.getContext('2d')!, u = (d: number) => Math.min(1, Math.max(0, Math.abs(c) < 0.5 ? d / b : (Math.sqrt(Math.max(0, b * b + 4 * c * d)) - b) / (2 * c)));
  q.imageSmoothingQuality = 'high';
  if (Math.abs(c) < 6) q.drawImage(tex, 0, 0, n, bend.height);
  else for (let x = 0; x < n; x++) { const a = u(x / 2) * TW; q.drawImage(tex, a, 0, Math.max(1, u((x + 1) / 2) * TW - a), TH, x, 0, 1, bend.height); }
  g.save();
  g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.95 * p.o;
  g.transform(1, p.s, 0, 1, p.x0, p.y - TALL / 2 - (p.s * (p.x1 - p.x0)) / 2);
  g.drawImage(bend, 0, 0, p.x1 - p.x0, TALL);
  g.restore();
};

/** Низ куртки з написом біля самого поля вводу: на телефоні великого фото в цю мить не видно. */
export const NamePreview = ({ name }: { name: string }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let gone = false;
    const img = new Image();
    const draw = () => {
      const g = ref.current?.getContext('2d');
      if (gone || !g || !img.complete || !img.naturalWidth) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(img, 0, 0, 1040, 600);
      g.setTransform(2, 0, 0, 2, -260 * 2, -960 * 2);
      const p = place(61);
      if (p && name) drawName(g, label(name), document.createElement('canvas'), p);
    };
    img.onload = draw;
    img.src = '/dogi/name.webp';
    draw();
    loadFont().then(draw);
    return () => { gone = true; };
  }, [name]);
  return <canvas ref={ref} width={1040} height={600} role="img" aria-label={`Низ куртки з написом ${name}`} className="mt-3 block aspect-[26/15] w-full rounded-lg border border-white/15 bg-black" />;
};

const VIEWS: { id: BoyLook; title: string }[] = [{ id: 'front', title: 'Спереду' }, { id: 'patch', title: 'Шеврон' }, { id: 'name', title: 'Імʼя' }];

export const BoySpin = ({ name, look }: { name: string; look: { id: BoyLook; n: number } | null }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const tex = useRef<HTMLCanvasElement | null>(null);
  const bend = useRef<HTMLCanvasElement | null>(null);
  const hold = useRef(0);          // до якої миті стоїмо на місці
  const stop = useRef(false);      // людина натиснула паузу або покрутила сама
  const last = useRef(-1);
  const near = useRef(0);          // наближення: 0…1
  const at = useRef<Stop>('name'); // до чого наближаємось
  const close = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [front, setFront] = useState(true); // показуємо фото у повній чіткості
  const [view, setView] = useState<BoyLook | null>(null);

  const draw = () => {
    const v = video.current, g = canvas.current?.getContext('2d');
    if (!v || !g || v.readyState < 2) return;
    const s = STOPS[at.current], e = near.current * near.current * (3 - 2 * near.current), z = 1 + (s.z - 1) * e;
    g.setTransform(z, 0, 0, z, e * (W * 0.5 - s.z * s.x), e * (H * 0.46 - s.z * s.y));
    g.imageSmoothingQuality = 'high';
    g.drawImage(v, 0, 0, W, H);
    const p = tex.current && place(v.currentTime * FPS + 1);
    if (p) drawName(g, tex.current!, (bend.current ??= document.createElement('canvas')), p);
  };

  useEffect(() => {
    const make = () => { tex.current = name ? label(name) : null; draw(); };
    make();
    loadFont().then(make);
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
      const to = close.current && Math.abs(f - STOPS[at.current].f) < 3 && !(hold.current && now > hold.current - 700) ? 1 : 0, dt = Math.min(50, now - time) / 700;
      time = now;
      if (near.current !== to) { near.current = to ? Math.min(1, near.current + dt) : Math.max(0, near.current - dt); draw(); }
      if (f !== last.current) {
        // зупинка на написі й на шевроні: наближаємось, щоб роздивитись
        if (!stop.current && !hold.current) for (const k of ['name', 'patch'] as Stop[]) {
          const s = STOPS[k];
          if (last.current < s.f && last.current > s.f - 12 && f >= s.f) { v.pause(); at.current = k; close.current = true; hold.current = now + s.ms; }
        }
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
    stop.current = !on; hold.current = 0; close.current = false; setPlaying(on); setView(null);
    if (!on) return v.pause();
    if (v.ended || v.currentTime * FPS >= FRAMES - 2) v.currentTime = 0;
    v.play().catch(() => { stop.current = true; setPlaying(false); });
  };
  const seek = (f: number) => { const v = video.current!; v.currentTime = Math.min((FRAMES - 1) / FPS, Math.max(0, f / FPS)) + 0.001; };
  const showView = (id: BoyLook) => {
    go(false);
    setView(id);
    if (id === 'front') return seek(0);
    if (at.current !== id) near.current = 0;
    at.current = id; close.current = true;
    seek(STOPS[id].f);
  };
  useEffect(() => { if (look) showView(look.id); }, [look]);

  const drag = useRef<{ x: number; f: number } | null>(null);
  const move = (e: React.PointerEvent) => {
    const d = drag.current, v = video.current!;
    if (!d || v.seeking) return;
    seek((((d.f - ((e.clientX - d.x) / e.currentTarget.clientWidth) * 110) % 120) + 120) % 120);
  };

  const btn = 'flex min-h-11 items-center justify-center rounded-lg text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
  return (
    <div
      className="relative h-[70svh] min-h-[470px] cursor-grab touch-pan-y select-none overflow-hidden bg-black active:cursor-grabbing lg:h-[calc(100svh-4rem)]"
      onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); go(false); drag.current = { x: e.clientX, f: video.current!.currentTime * FPS }; }}
      onPointerMove={move}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    >
      <video ref={video} muted playsInline preload="auto" className="pointer-events-none absolute h-px w-px opacity-0" aria-hidden="true">
        <source src="/dogi/turn2.mp4" type='video/mp4; codecs="avc1.640028"' />
        <source src="/dogi/turn2.webm" type='video/webm; codecs="vp9"' />
      </video>
      <div className="absolute inset-x-0 top-0 mx-auto aspect-[13/24] h-[calc(100%-4rem)] lg:h-[calc(100%-5rem)] [mask-composite:intersect] [mask-image:linear-gradient(90deg,transparent,#000_13%,#000_87%,transparent),linear-gradient(transparent,#000_5%,#000_95%,transparent)]">
        <canvas ref={canvas} width={W} height={H} role="img" aria-label="Хлопчик у доґі повертається: канджі на грудях, клубний шеврон збоку на рукаві, прізвище та імʼя внизу куртки" className="absolute inset-0 h-full w-full" />
        <img src="/dogi/full-780.webp" srcSet="/dogi/full-780.webp 780w, /dogi/full-1560.webp 1560w" sizes="(min-width:1024px) 50vw, 60vw" width={1560} height={2880} alt="Хлопчик у білому доґі Шінкіокушинкай з канджі на грудях і шевроном Black Bear Dojo на правому рукаві" draggable={false} className={`absolute inset-0 h-full w-full transition-opacity duration-300 ${front ? 'opacity-100' : 'opacity-0'}`} />
      </div>
      <div className="absolute inset-x-0 bottom-2.5 flex justify-center gap-2 px-4 lg:bottom-5">
        {VIEWS.map((x) => (
          <button key={x.id} type="button" aria-pressed={view === x.id} onClick={() => showView(x.id)} className={`${btn} px-4 ${view === x.id ? 'bg-white text-black' : 'border border-white/30 bg-black/70 text-white hover:border-white'}`}>{x.title}</button>
        ))}
        <button type="button" aria-label={playing ? 'Зупинити' : 'Крутити'} onClick={() => go(!playing)} className={`${btn} w-11 border border-white/30 bg-black/70 text-white hover:border-white`}>
          {playing ? <Pause size={18} fill="currentColor" aria-hidden="true" /> : <Play size={18} fill="currentColor" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
};
