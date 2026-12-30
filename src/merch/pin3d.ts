import {
  ACESFilmicToneMapping, CanvasTexture, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  Path, PerspectiveCamera, PMREMGenerator, Scene, Shape, ShapeGeometry, SRGBColorSpace, TextureLoader, Vector2, WebGLRenderer, type BufferGeometry,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { KUMA_SHAPE } from './kumaShape';

export type PinId = 'pin-klub' | 'pin-kuma';
const H = 2; // висота Куми у сцені
const RIM = 0.035, DEPTH = 0.09;

const outline = (id: PinId, inset: number) => {
  const s = new Shape();
  if (id === 'pin-klub') { s.absarc(0, 0, 0.86 - inset, 0, Math.PI * 2, false); return s; }
  const [out, hole] = KUMA_SHAPE.map((c) => {
    const p = c.map(([x, y]) => new Vector2(x * H, y * H));
    if (!inset) return p;
    // край усередину по нормалі: емаль трохи менша за метал
    const area = p.reduce((n, a, i) => n + a.cross(p[(i + 1) % p.length]), 0), dir = area > 0 ? 1 : -1;
    return p.map((a, i) => { const t = p[(i + 1) % p.length].clone().sub(p[(i - 1 + p.length) % p.length]).normalize(); return a.clone().add(new Vector2(-t.y, t.x).multiplyScalar(inset * dir)); });
  });
  s.setFromPoints(out);
  if (inset && hole) hole.forEach((p, i) => p.copy(new Vector2(KUMA_SHAPE[1][i][0] * H, KUMA_SHAPE[1][i][1] * H)));
  if (hole) s.holes.push(new Path().setFromPoints(hole));
  return s;
};
const planar = (g: BufferGeometry, size: number) => {
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / size + 0.5, p.getY(i) / size + 0.5);
  return g;
};

/** Гравіювання на звороті. */
const engraving = (px: number) => {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d')!; g.fillStyle = '#808080'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 26000; i++) { const v = 118 + Math.random() * 22; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2); }
  g.fillStyle = '#101010'; g.textAlign = 'center'; g.font = `700 ${px}px Oswald, Arial Narrow, sans-serif`; (g as any).letterSpacing = `${px / 10}px`;
  g.fillText('BLACK BEAR DOJO', 512, 500); g.fillText('KYIV', 512, 500 + px * 1.3);
  return new CanvasTexture(c);
};

/** Живий пін: крутиться пальцем, мишею й нахилом телефона. */
export function mountPin(canvas: HTMLCanvasElement, id: PinId, still: boolean, onReady: () => void) {
  const r = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  const scene = new Scene(), cam = new PerspectiveCamera(26, 1, 0.1, 30), pm = new PMREMGenerator(r);
  const env = pm.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environment = env; scene.environmentIntensity = 0.62;
  const key = new DirectionalLight(0xffffff, 2.1); key.position.set(-2.4, 3, 4); scene.add(key);
  const rim = new DirectionalLight(0xffe2dc, 1.4); rim.position.set(3, 1, -3); scene.add(rim);

  const pin = new Group(); scene.add(pin);
  const metal = new MeshStandardMaterial({ color: 0x55504a, metalness: 1, roughness: 0.27 });
  const back = new MeshStandardMaterial({ color: 0x5d5852, metalness: 1, roughness: 0.42, bumpScale: 3.2 });
  const seg = id === 'pin-klub' ? 128 : 12;
  const body = new Mesh(new ExtrudeGeometry(outline(id, 0.012), { depth: DEPTH, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.02, bevelSegments: 4, curveSegments: seg }), metal);
  body.position.z = -DEPTH / 2; pin.add(body);

  let live = true, dirty = true;
  const size = id === 'pin-klub' ? 1.72 : H;
  const map = new TextureLoader().load(`/merch3d/${id}.webp`, () => { if (live) { onReady(); dirty = true; } });
  map.colorSpace = SRGBColorSpace; map.anisotropy = r.capabilities.getMaxAnisotropy();
  const enamel = new MeshPhysicalMaterial({ map, roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, bumpMap: map, bumpScale: 0.9, envMapIntensity: 0.9 });
  const face = new Mesh(planar(new ShapeGeometry(outline(id, RIM * (id === 'pin-klub' ? 1.3 : 0.16)), seg), size), enamel);
  face.position.z = DEPTH / 2 + 0.0215; pin.add(face);

  back.bumpMap = engraving(id === 'pin-kuma' ? 38 : 58);
  const rear = new Mesh(planar(new ShapeGeometry(outline(id, 0.03), seg), size), back);
  rear.rotation.y = Math.PI; rear.position.z = -DEPTH / 2 - 0.0215;
  if (id === 'pin-kuma') { const p = rear.geometry.attributes.position, u = rear.geometry.attributes.uv; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); u.setX(i, 1 - u.getX(i)); } const ix = rear.geometry.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } }
  pin.add(rear);
  // застібка «метелик»
  const brass = new MeshStandardMaterial({ color: 0x8b8378, metalness: 1, roughness: 0.3 });
  for (const y of id === 'pin-kuma' ? [0.42, -0.42] : [0.36]) {
    const c = new Group(); c.position.set(0, y, -DEPTH / 2 - 0.02); c.rotation.x = -Math.PI / 2;
    c.add(new Mesh(new LatheGeometry([[0, 0], [0.13, 0], [0.145, 0.015], [0.14, 0.035], [0.085, 0.05], [0.075, 0.11], [0.05, 0.14], [0.03, 0.142], [0.03, 0.15]].map(([x, z]) => new Vector2(x, z)), 40), brass));
    for (const s of [-1, 1]) { const w = new Mesh(new CylinderGeometry(0.052, 0.052, 0.02, 24), brass); w.position.set(s * 0.115, 0.085, 0); w.rotation.z = Math.PI / 2 - s * 0.35; w.scale.set(1, 1, 1.25); c.add(w); }
    const n = new Mesh(new CylinderGeometry(0.011, 0.011, 0.2, 12), brass); n.position.y = 0.08; c.add(n);
    pin.add(c);
  }

  let yaw = still ? -0.35 : -1.2, pitch = 0.12, vy = 0, goalYaw = -0.35, goalPitch = 0.1, down: { x: number; y: number; yaw: number; pitch: number; t: number } | null = null, touched = false, moved = 0, id_ = 0, last = performance.now(), seen = true;
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(w, h, false);
    cam.aspect = w / h; cam.position.z = (id === 'pin-klub' ? 5.5 : 5.7) * Math.max(1, 0.86 / cam.aspect); cam.updateProjectionMatrix(); dirty = true;
  };
  const ro = new ResizeObserver(fit); ro.observe(canvas); fit();
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(canvas);
  const pd = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY, yaw: goalYaw, pitch: goalPitch, t: performance.now() }; moved = 0; touched = true; vy = 0; canvas.setPointerCapture(e.pointerId); };
  const pmv = (e: PointerEvent) => {
    if (!down) { if (e.pointerType === 'mouse' && !touched) { const b = canvas.getBoundingClientRect(); goalYaw = ((e.clientX - b.left) / b.width - 0.5) * 1.1; goalPitch = ((e.clientY - b.top) / b.height - 0.5) * 0.6; } return; }
    const n = down.yaw + ((e.clientX - down.x) / canvas.clientWidth) * 5; vy = n - goalYaw; goalYaw = n;
    goalPitch = Math.max(-0.7, Math.min(0.7, down.pitch + ((e.clientY - down.y) / canvas.clientHeight) * (e.pointerType === 'mouse' ? 2 : 0)));
    moved = Math.max(moved, Math.abs(e.clientX - down.x));
  };
  const flip = () => { touched = true; vy = 0; const back_ = Math.cos(goalYaw) < 0; const turn = Math.round(goalYaw / (Math.PI * 2)) * Math.PI * 2; goalYaw = back_ ? Math.ceil(goalYaw / (Math.PI * 2)) * Math.PI * 2 - 0.3 : turn + Math.PI - 0.3; goalPitch = 0.08; };
  const pu = () => { if (down && moved < 6 && performance.now() - down.t < 350) flip(); down = null; };
  canvas.addEventListener('pointerdown', pd); canvas.addEventListener('pointermove', pmv); canvas.addEventListener('pointerup', pu); canvas.addEventListener('pointercancel', () => { down = null; });
  // нахил телефона, де браузер дає його без запиту
  let zero: number | null = null;
  const tilt = (e: DeviceOrientationEvent) => { if (touched || e.gamma === null || e.beta === null) return; zero ??= e.beta; goalYaw = Math.max(-0.8, Math.min(0.8, e.gamma / 35)); goalPitch = Math.max(-0.4, Math.min(0.4, (e.beta - zero) / 60)); };
  if (!still) window.addEventListener('deviceorientation', tilt);

  const tick = (now: number) => {
    id_ = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!seen) return;
    if (!down && Math.abs(vy) > 0.0005) { goalYaw += vy; vy *= Math.pow(0.02, dt); }
    const sway = still || touched ? 0 : Math.sin(now / 1500) * 0.22, k = 1 - Math.pow(0.0015, dt), dy = goalYaw + sway - yaw, dp = goalPitch - pitch;
    if (!dirty && Math.abs(dy) < 0.0004 && Math.abs(dp) < 0.0004) return;
    yaw += dy * k; pitch += dp * k; pin.rotation.set(pitch, yaw, 0); r.render(scene, cam); dirty = false;
  };
  id_ = requestAnimationFrame(tick);
  return {
    flip,
    stop: () => {
      live = false; cancelAnimationFrame(id_); ro.disconnect(); io.disconnect(); window.removeEventListener('deviceorientation', tilt);
      canvas.removeEventListener('pointerdown', pd); canvas.removeEventListener('pointermove', pmv); canvas.removeEventListener('pointerup', pu);
      scene.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); }); [metal, back, enamel, brass].forEach((m) => m.dispose()); map.dispose(); back.bumpMap?.dispose(); env.dispose(); pm.dispose(); r.dispose();
    },
  };
}
