// 3D-доґі для сторінки мерчу. Форма зшита з пласкої викрійки й лягла складками в симуляції тканини.
// Строчки, переплетення ниток і дрібні замʼятини малює шейдер, тому вони чіткі на будь-якому наближенні.
import * as T from 'three';

type Part = { name: string; n: number; m: number; pos: number; nor: number; uv?: number; at?: number; ao?: number; ix: number };
export type DogiView = {
  setName(name: string): void;
  setPatch(on: boolean): void;
  setBelt(color: string | null): void;
  spin(on: boolean): void;
  /** миттєво поставити кут, для запису обертання у відео */
  angle(rad: number): void;
  look(view: 'front' | 'chest' | 'patch' | 'back'): void;
  dispose(): void;
};

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
/* один шов: стібок 3,2 мм через 1 мм, нитка втоплена в тканину */
vec2 stitch(float d,float at,float s,float w){float x=abs(d-at),aa=max(fwidth(d),1e-5),q=fract(s/.0042),on=smoothstep(.0,.07,q)*(1.-smoothstep(.72,.79,q));
 float fd=clamp(1.15-aa/.0034,0.,1.),g=exp(-x*x/(.0011*.0011)),t=(1.-smoothstep(w*.5-aa*.5,w*.5+aa*.5,x))*mix(.72,on,clamp(1.-fwidth(s)/.0022,0.,1.));return vec2(-g*.00075*fd+t*.00045*fd,t);}
`;

function clothMaterial(kind: 'jacket' | 'pants' | 'belt', color: string, tint: { value: T.Color }) {
  const m = new T.MeshPhysicalMaterial({ color, roughness: kind === 'belt' ? 0.82 : 0.9, side: kind === 'belt' ? T.FrontSide : T.DoubleSide, sheen: 0.35, sheenRoughness: 0.75, sheenColor: new T.Color(0xffffff), envMapIntensity: 1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = tint;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 cuv;attribute vec4 ed;attribute vec4 occ;varying vec2 vC;varying vec4 vE;varying vec2 vO;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvC=cuv*${SCALE};vE=ed*${SCALE};vO=occ.xy;`);
    const rows =
      kind === 'jacket'
        ? `if(e.x<.056){for(int i=0;i<7;i++){vec2 q=stitch(e.x,.0045+float(i)*.0068,e.y+float(i)*.0017,.0007);r+=q;}}
           vec2 q1=stitch(e.z,.0225,e.w,.0007),q2=stitch(e.z,.0265,e.w+.002,.0007),q3=stitch(e.z,.003,e.w,.0007);if(e.x>.05)r+=q1+q2+q3;
           float ax=abs(p.x);if(ax>.29){for(int i=0;i<5;i++){vec2 q=stitch(e.z,.0085+float(i)*.0068,p.y+float(i)*.0017,.0007);r+=q*step(.45,ax);}
           vec2 a1=stitch(ax,.3415,p.y,.0007),a2=stitch(ax,.3475,p.y+.002,.0007);r+=a1+a2;r.x+=-.0006*(1.-smoothstep(0.,.0018,abs(ax-.338)));}
           r.x+=e.x<.0535&&e.x>.0465?-.0010*(1.-abs(e.x-.05)/.0035):0.;`
        : kind === 'pants'
          ? `vec2 q1=stitch(e.z,.030,e.w,.0007),q2=stitch(e.z,.034,e.w+.002,.0007),q3=stitch(e.x,.006,e.y,.0007);r+=q1+q2+q3;
             r.x+=-.0008*(1.-smoothstep(0.,.0035,e.x));`
          : `for(int i=0;i<8;i++){vec2 q=stitch(p.x,-.0162+float(i)*.00463,p.y+float(i)*.0013,.0008);r+=q*vec2(1.5,1.);}`;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vC;varying vec4 vE;varying vec2 vO;uniform vec3 uTint;float gSt;\n${NOISE}
vec2 rowsAt(vec2 p,vec4 e){vec2 r=vec2(0.);${rows}return r;}
float weave(vec2 p){float w=.00105;vec2 q=p/w;float f=max(fwidth(q.x),fwidth(q.y)),k=clamp(1.3-f*1.6,0.,1.);if(k<=0.)return 0.;vec2 c=floor(q),g=fract(q)-.5;float o=mod(c.x+c.y,2.);float a=o>.5?cos(g.x*3.1416)*(.62+.38*cos(g.y*6.283)):cos(g.y*3.1416)*(.62+.38*cos(g.x*6.283));return a*.00019*k*(.8+.4*h21(c));}
float crease(vec2 p){float n=fbm(p*17.),r=1.-abs(2.*fbm(p*vec2(9.,7.)+4.)-1.);return n*.0011+smoothstep(.6,1.,r)*.0005+fbm(p*70.)*.00016;}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
 vec2 st=rowsAt(vC,vE);gSt=clamp(st.y,0.,1.);
 ${kind === 'belt' ? 'diffuseColor.rgb*=uTint;diffuseColor.rgb*=.93+.10*gSt;' : 'diffuseColor.rgb*=.985+.03*fbm(vC*40.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),gSt*.35);diffuseColor.rgb*=1.-clamp(-st.x*620.,0.,.34);'}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 {vec3 sx=dFdx(vViewPosition)*-1.,sy=dFdy(vViewPosition)*-1.;vec2 dx=dFdx(vC),dy=dFdy(vC);vec4 ex=dFdx(vE),ey=dFdy(vE);
 float amt=${kind === 'belt' ? '0.' : 'smoothstep(.045,.06,vE.x)*.85+.15'};
 #define HGT(p,e) (rowsAt(p,e).x+weave(p)*${kind === 'belt' ? '1.6' : '1.'}+crease(p)*amt)
 float h0=HGT(vC,vE),hx=HGT(vC+dx,vE+ex)-h0,hy=HGT(vC+dy,vE+ey)-h0;
 vec3 N_=normal,R1=cross(sy,N_),R2=cross(N_,sx);float det=dot(sx,R1)*faceDirection;vec3 gr=sign(det)*(hx*R1+hy*R2);normal=normalize(abs(det)*N_-gr);}`)
      .replace('#include <aomap_fragment>', `float ao_=gl_FrontFacing?vO.x:vO.y*.8;ao_=pow(clamp(ao_*1.04,0.,1.),1.25);
 reflectedLight.indirectDiffuse*=ao_;reflectedLight.indirectSpecular*=ao_;reflectedLight.directDiffuse*=mix(.55,1.,ao_);`);
  };
  m.customProgramCacheKey = () => 'dogi-' + kind;
  return m;
}
const SCALE = '1.7';

function studio(r: T.WebGLRenderer) {
  const s = new T.Scene();
  s.background = new T.Color(0x0b0b0c);
  const box = (w: number, h: number, p: [number, number, number], c: number, i: number) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide }));
    m.position.set(...p); m.lookAt(0, 0, 0); s.add(m);
  };
  box(5, 5, [-5, 3.4, 4], 0xffffff, 5.2);
  box(2, 6, [6, 1, -1.5], 0xffffff, 7);
  box(2, 6, [-6, 0.5, -3], 0xeef2ff, 5);
  box(6, 2, [0, 6, 0], 0xffffff, 2.4);
  box(3, 2.2, [4.5, -3.2, 2], 0xff2018, 0.08);
  box(12, 12, [0, -6, 0], 0x1a1a1c, 1);
  const g = new T.PMREMGenerator(r), t = g.fromScene(s, 0.03).texture;
  g.dispose();
  return t;
}

export async function createDogi(canvas: HTMLCanvasElement, base = '/dogi/'): Promise<DogiView> {
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.toneMapping = T.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.24;
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 0.1, 20), root = new T.Group();
  scene.add(root);
  scene.environment = studio(r);
  scene.environmentIntensity = 0.30;
  const key = new T.DirectionalLight(0xffffff, 3.3);
  key.position.set(-3.4, 2.9, 1.7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.006; key.shadow.radius = 7;
  Object.assign(key.shadow.camera, { left: -0.9, right: 0.9, top: 1.2, bottom: -1.2, near: 1, far: 9 });
  const rim = new T.DirectionalLight(0xffffff, 2.2); rim.position.set(3, 1.8, -2.6);
  const red = new T.DirectionalLight(0xff2a20, 0.04); red.position.set(3, -1.2, 1.2);
  scene.add(key, key.target, rim, red);
  key.target.position.set(0, 0, 0);

  const tl = new T.TextureLoader();
  const load = (u: string, c = true) => tl.loadAsync(base + u).then((t) => { if (c) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; });
  const [buf, kan, pat] = await Promise.all([
    fetch(base + 'dogi2.bin').then((q) => { if (!q.ok) throw new Error('dogi'); return q.arrayBuffer(); }),
    load('kanji.webp', false), load('patch.webp'),
  ]);
  const hl = new Uint32Array(buf, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))) as { s: number; parts: Part[] }, o0 = 4 + hl;
  const geo = (p: Part) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Int16Array(buf, o0 + p.pos, p.n * 4), 4, true));
    g.setAttribute('normal', new T.BufferAttribute(new Int16Array(buf, o0 + p.nor, p.n * 4), 4, true));
    if (p.uv !== undefined) { const u = new Int16Array(buf, o0 + p.uv, p.n * 2); g.setAttribute('cuv', new T.BufferAttribute(u, 2, true)); }
    if (p.at !== undefined) g.setAttribute('ed', new T.BufferAttribute(new Int16Array(buf, o0 + p.at, p.n * 4), 4, true));
    if (p.ao !== undefined) g.setAttribute('occ', new T.BufferAttribute(new Uint8Array(buf, o0 + p.ao, p.n * 4), 4, true));
    g.setIndex(new T.BufferAttribute(new Uint16Array(buf, o0 + p.ix, p.m), 1));
    return g;
  };
  root.scale.setScalar(head.s);
  root.position.y = -0.8;
  const tint = { value: new T.Color(1, 1, 1) }, one = { value: new T.Color(1, 1, 1) };
  const meshes: Record<string, T.Mesh> = {};
  // вишивка: лежить на тканині, нитки дають легкий блиск
  const nameCv = document.createElement('canvas'); nameCv.width = 2048; nameCv.height = 290;
  const nameTx = new T.CanvasTexture(nameCv); nameTx.anisotropy = 8;
  const emb = (map: T.Texture, thread: string | null) => {
    const m = new T.MeshPhysicalMaterial({ map, color: 0xffffff, roughness: 0.62, sheen: 0.4, sheenRoughness: 0.5, transparent: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false });
    m.onBeforeCompile = (s) => {
      s.uniforms.uTh = { value: new T.Color(thread || '#ffffff') };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cuv;attribute vec4 occ;varying vec2 vC;varying vec2 vO;').replace('#include <uv_vertex>', `vC=cuv*${SCALE};vO=occ.xy;vMapUv=vC;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vC;varying vec2 vO;uniform vec3 uTh;')
        .replace('#include <map_fragment>', thread
          ? 'float a_=texture2D(map,vMapUv).r;if(vC.x<0.||vC.x>1.||vC.y<0.||vC.y>1.)a_=0.;diffuseColor=vec4(uTh,a_);'
          : 'vec4 t_=texture2D(map,vMapUv);if(vC.x<0.||vC.x>1.||vC.y<0.||vC.y>1.)t_.a=0.;diffuseColor=t_;')
        .replace('#include <aomap_fragment>', 'float ao_=pow(vO.x,1.25);reflectedLight.indirectDiffuse*=ao_;reflectedLight.indirectSpecular*=ao_;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 {vec2 q=vC*vec2(${thread ? '150.,330.' : '210.,210.'});float th=sin((q.x+q.y)*3.1416),k=clamp(1.2-max(fwidth(q.x),fwidth(q.y))*1.4,0.,1.);float e_=texture2D(map,vMapUv).${thread ? 'r' : 'a'};vec3 sx=-dFdx(vViewPosition),sy=-dFdy(vViewPosition);float hx=dFdx(th*.00012*k+e_*.0007),hy=dFdy(th*.00012*k+e_*.0007);vec3 R1=cross(sy,normal),R2=cross(normal,sx);float det=dot(sx,R1);normal=normalize(abs(det)*normal-sign(det)*(hx*R1+hy*R2));}`);
    };
    m.customProgramCacheKey = () => 'emb' + (thread || 'c');
    return m;
  };
  for (const p of head.parts) {
    const n = p.name, mat = n === 'jacket' || n === 'pants' ? clothMaterial(n, '#ebe9e3', one) : n === 'belt' ? clothMaterial('belt', '#ffffff', tint) : n === 'd_patch' ? emb(pat, null) : n === 'd_name' ? emb(nameTx, '#0b0b0c') : emb(kan, '#141d55');
    const m = new T.Mesh(geo(p), mat);
    m.castShadow = !n.startsWith('d_'); m.receiveShadow = true; if (n.startsWith('d_')) m.renderOrder = 2;
    root.add(m); meshes[n] = m;
  }

  r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true; // доґі не рухається, тінь рахуємо один раз
  const FULL = 3; let cap = 2, slow = 0, seen = 0, sharp = false; // у русі чіткість за потужністю пристрою, у спокої завжди повна

  // камера: тягнеш і крутиш, коліщатко або щипок наближає
  let az = -0.42, el = 0.05, dist = 4.15, ty = -0.1, tAz = az, tEl = el, tD = dist, tY = -0.1, auto = true, idle = 0, dead = false, dirty = 3, vis = true, held = false;
  const ptr = new Map<number, [number, number]>(); let pinch = 0;
  const far = () => (canvas.clientWidth / Math.max(1, canvas.clientHeight) < 0.72 ? 4.9 : 4.35);
  const down = (e: PointerEvent) => { ptr.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); auto = false; idle = 0; pinch = 0; };
  const move = (e: PointerEvent) => {
    const p = ptr.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) tD = T.MathUtils.clamp(tD * (pinch / d), 1.1, 5); pinch = d; }
    else { tAz -= dx * 0.0085; tEl = T.MathUtils.clamp(tEl + dy * 0.004, -0.5, 0.75); if (tD < 3 && e.pointerType === 'mouse') tY = T.MathUtils.clamp(tY + dy * 0.0006 * tD, -0.7, 0.62); }
    idle = 0; dirty = 3;
  };
  const up = (e: PointerEvent) => { ptr.delete(e.pointerId); pinch = 0; };
  const wheel = (e: WheelEvent) => { if (!e.ctrlKey && Math.abs(e.deltaY) < 1) return; e.preventDefault(); tD = T.MathUtils.clamp(tD * Math.exp(e.deltaY * 0.0012), 1.1, 5); auto = false; idle = 0; };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('wheel', wheel, { passive: false });
  let sized = false;
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; r.setPixelRatio(Math.min(devicePixelRatio || 1, sharp ? FULL : cap)); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (tD > 3.6 && !sized) { tD = far(); sized = true; } dirty = 3; };
  const ro = new ResizeObserver(size); ro.observe(canvas); size(); dist = tD;
  const io = new IntersectionObserver(([x]) => { vis = x.isIntersecting; }); io.observe(canvas);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = performance.now();
  const draw = () => {
    if (dead) return; requestAnimationFrame(draw); const nw = performance.now(), dt = Math.min(0.05, (nw - last) / 1000); last = nw; if (!vis || document.hidden) return;
    if (!auto && !ptr.size && !held) { idle += dt; if (idle > 6 && tD > 3) auto = true; }
    if (auto) tAz += dt * (calm ? 0.18 : 0.5);
    const k = 1 - Math.exp(-dt * 7); az += (tAz - az) * k; el += (tEl - el) * k; dist += (tD - dist) * k; ty += (tY - ty) * k;
    const mv = Math.abs(tAz - az) + Math.abs(tEl - el) + Math.abs(tD - dist) + Math.abs(tY - ty); if (mv > 2e-4) { dirty = 2; if (sharp) { sharp = false; size(); } }
    if (dirty-- <= 0) { dirty = 0; if (sharp) return; sharp = true; size(); dirty = 0; }
    cam.position.set(Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist); cam.lookAt(0, ty, 0);
    r.render(scene, cam);
    if (!sharp && ++seen > 20 && cap > 1.25) { slow = slow * 0.92 + dt * 0.08; if (seen > 60 && slow > 0.029) { cap = cap > 1.5 ? 1.5 : 1.25; seen = 0; slow = 0; size(); } }
  };
  draw();
  const near = (a: number) => tAz + Math.atan2(Math.sin(a - tAz), Math.cos(a - tAz));
  return {
    setName(name) {
      const g = nameCv.getContext('2d')!, w = nameCv.width, h = nameCv.height; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      const t = name.trim().toUpperCase(); if (t) { let f = 176; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; do { g.font = `600 ${f}px Oswald, "Arial Narrow", sans-serif`; f -= 6; } while (g.measureText(t).width > w * 0.95 && f > 60); g.fillText(t, w / 2, h / 2 + 8); }
      nameTx.needsUpdate = true; meshes.d_name.visible = !!t; dirty = 3;
    },
    setPatch(on) { meshes.d_patch.visible = on; dirty = 3; },
    setBelt(c) { if (c) tint.value.set(c); dirty = 3; },
    spin(on) { held = !on; auto = on; if (on && tD < 3) { tD = far(); tY = -0.1; tEl = 0.03; } },
    angle(rad) { held = true; auto = false; az = tAz = rad; el = tEl = 0.05; dist = tD; ty = tY;  cam.position.set(Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist); cam.lookAt(0, ty, 0); r.render(scene, cam); },
    look(v) { auto = false; idle = 0; const z = { front: [0, 0.03, far(), -0.1], chest: [0.12, 0.05, 1.8, 0.4], patch: [-1.72, 0.42, 1.75, 0.31], back: [Math.PI, 0.05, far(), -0.1] }[v]; tAz = near(z[0]); tEl = z[1]; tD = z[2]; tY = z[3]; },
    dispose() { dead = true; ro.disconnect(); io.disconnect(); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); canvas.removeEventListener('wheel', wheel); r.dispose(); },
  };
}
