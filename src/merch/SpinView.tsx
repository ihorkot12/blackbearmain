import React, { useEffect, useRef, useState } from 'react';
import { StageButton, StageShell } from './stage';

/** Повний оберт речі з кадрів 3D-моделі. looks: кадр у частках оберту, точка й збільшення; still: той самий ракурс у високій чіткості, box у частках кадру. */
export type Spin = { dir: string; count: number; w: number; h: number; alt: string; looks: { title: string; at: number; x?: number; y?: number; z?: number; still?: { src: string; box: [number, number, number, number] } }[] };
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const SpinView = ({ s }: { s: Spin }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [look, setLook] = useState<number | null>(0), [ready, setReady] = useState(false), [touched, setTouched] = useState(false);
  const st = useRef({ pos: 0, goal: 0, v: 0, z: 1, gz: 1, x: 0.5, y: 0.5, gx: 0.5, gy: 0.5, auto: true, look: 0, drag: null as null | { x: number; pos: number; last: number; t: number } });

  useEffect(() => {
    const c = canvas.current!, g = c.getContext('2d')!, N = s.count, img: (HTMLImageElement | undefined)[] = Array(N), a = st.current;
    let id = 0, gone = false, last = performance.now(), drawn = '', seen = false, vis = false, wait = 0;
    Object.assign(a, { pos: 0, goal: 0, v: 0, z: 1, gz: 1, auto: !calm() });
    const load = (i: number) => new Promise<void>((ok) => {
      const m = new Image(); m.decoding = 'async'; m.onload = () => { if (!gone) { img[i] = m; drawn = ''; if (i === 0) setReady(true); } ok(); }; m.onerror = () => ok(); m.src = `${s.dir}/${String(i).padStart(2, '0')}.webp?v=2`;
    });
    // спершу анфас, далі через кілька кадрів, потім решта: крутити можна вже за мить
    const start = async () => {
      await load(0);
      const rest: number[] = [], got = new Set([0]);
      for (const step of [8, 4, 2, 1]) for (let i = 0; i < N; i += step) if (!got.has(i)) { got.add(i); rest.push(i); }
      const work = async () => { while (rest.length && !gone) await load(rest.shift()!); };
      await Promise.all([1, 2, 3, 4, 5].map(work));
    };
    const crisp: (HTMLImageElement | undefined)[] = [];
    const sharp = (n: number) => { const q = s.looks[n]?.still; if (!q || crisp[n]) return; const m = new Image(); crisp[n] = m; m.onload = () => { drawn = ''; }; m.src = `${s.dir}/${q.src}.webp?v=2`; };
    const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (vis && !seen) { seen = true; wait = performance.now() + 2600; start(); } }, { rootMargin: '300px' });
    io.observe(c);
    const near = (i: number) => { for (let d = 0; d < N; d++) for (const k of [i - d, i + d]) { const m = img[((k % N) + N) % N]; if (m) return m; } return null; };
    const tick = (now: number) => {
      if (gone) return; id = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!vis) return;
      if (a.auto && now > wait && img.filter(Boolean).length > N / 3) a.goal += dt * 0.085;
      if (!a.drag && Math.abs(a.v) > 0.0002) { a.goal += a.v; a.v *= Math.pow(0.03, dt); }
      const k = 1 - Math.pow(0.0008, dt); a.pos += (a.goal - a.pos) * k; a.z += (a.gz - a.z) * k; a.x += (a.gx - a.x) * k; a.y += (a.gy - a.y) * k;
      const f = (((a.pos % 1) + 1) % 1) * N, i = Math.floor(f), t = f - i, key = `${c.clientWidth}|${c.clientHeight}|${i}|${t.toFixed(2)}|${a.z.toFixed(3)}|${a.x.toFixed(3)}|${a.y.toFixed(3)}`;
      if (key === drawn) return; const A = near(i), B = img[(i + 1) % N]; if (!A) return; drawn = key;
      // полотно на всю сцену: річ стоїть угорі над підказкою й кнопками, а зблизька займає все
      const dpr = Math.min(2.5, window.devicePixelRatio || 1), W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
      if (!W || !H) { drawn = ''; return; }
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const top = 16 * dpr, low = 104 * dpr, k0 = Math.min((W * 0.94) / s.w, (H - top - low) / s.h), k1 = k0 * a.z, zoomed = Math.min(1, (a.z - 1) / 0.8);
      const cx = W / 2, cy = (top + (k0 * s.h) / 2 + Math.max(0, H - top - low - k0 * s.h) * 0.3) * (1 - zoomed) + (H - low * 0.6) / 2 * zoomed;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
      g.setTransform(k1, 0, 0, k1, cx - k1 * a.x * s.w, cy - k1 * a.y * s.h); g.imageSmoothingQuality = 'high';
      g.drawImage(t > 0.5 && B ? B : A, 0, 0, s.w, s.h);
      const l = s.looks[a.look], off = l && Math.abs(((a.pos - l.at + 0.5) % 1 + 1) % 1 - 0.5);
      if (l?.still && a.gz > 1) {
        sharp(a.look);
        const m = crisp[a.look];
        if (off < 0.5 / N && m?.complete && m.naturalWidth) { const [x, y, w, h] = l.still.box; g.clearRect(x * s.w, y * s.h, w * s.w, h * s.h); g.drawImage(m, x * s.w, y * s.h, w * s.w, h * s.h); }
      }
    };
    id = requestAnimationFrame(tick);
    return () => { gone = true; cancelAnimationFrame(id); io.disconnect(); };
  }, [s]);

  const show = (i: number) => {
    const a = st.current, l = s.looks[i]; a.auto = false; a.v = 0; setTouched(true); setLook(i);
    const base = Math.round(a.goal - l.at); a.goal = base + l.at; a.gz = l.z ?? 1; a.gx = l.x ?? 0.5; a.gy = l.y ?? 0.5; a.look = i;
  };
  const stopDrag = () => { st.current.drag = null; };
  return (
    <StageShell raised label={s.alt} hint={touched ? undefined : 'Покрути'} controls={s.looks.map((l, i) => <StageButton key={l.title} on={look === i && touched} onClick={() => show(i)}>{l.title}</StageButton>)}
      onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button')) return; const a = st.current; e.currentTarget.setPointerCapture(e.pointerId); a.auto = false; a.v = 0; a.goal = a.pos; a.gz = 1; a.gx = a.gy = 0.5; a.drag = { x: e.clientX, pos: a.pos, last: a.pos, t: performance.now() }; setTouched(true); setLook(null); }}
      onPointerMove={(e) => { const a = st.current, d = a.drag; if (!d) return; const n = d.pos + ((e.clientX - d.x) / e.currentTarget.clientWidth) * 0.85; a.v = (n - a.goal) * 0.6; a.goal = n; }}
      onPointerUp={stopDrag} onPointerCancel={stopDrag} style={{ touchAction: 'pan-y', cursor: 'grab' }}>
      <canvas ref={canvas} role="img" aria-label={s.alt} className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${ready ? 'opacity-100' : 'opacity-0'}`} />
    </StageShell>
  );
};
