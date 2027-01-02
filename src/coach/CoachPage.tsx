import KarateReads from '../KarateReads';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { ChevronDown, ChevronRight, Facebook, Instagram, MapPin, Medal, RotateCcw, Send, CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Navbar } from '../components/Navbar';
import SEO, { SITE_URL } from '../components/SEO';
import { PAGE_SEO } from '../lib/seoPages';
import { clubGraph } from '../lib/structuredData';
import { trackLeadIntent } from '../lib/leadTracking';
import { startEngagementTracking } from '../lib/engagement';
import { Button, CARD, CONTAINER, Divider, EASE, H2, H3, HAIRLINE, Mark, Reveal } from '../components/landing-ui';
import { COACH_PAGES, coachGraph, type CoachGroup, type CoachPageData, type CoachVideo } from './coachData';
import { RouteCard } from '../components/RouteCard';
import { CoachLeadForm } from './CoachLeadForm';

const WEEK = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
/** Відступи блоків лише для цієї сторінки: темні блоки стоять поруч, на телефоні великі поля між ними читались як порожнеча */
const SY = 'py-10 md:py-20 lg:py-24';
const P = 'text-[17px] leading-[1.55] text-zinc-300 md:text-lg md:leading-relaxed';
const LINK = 'rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-500';
const GHOST = 'inline-flex h-14 items-center gap-2.5 rounded-2xl border border-white/15 bg-white/[0.03] px-7 text-base font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:border-white/35 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500';
/** Наймолодші першими: батьки шукають групу за віком. Дорослі без числа в назві йдуть у кінець */
const age = (n: string) => Number(n.match(/\d+/)?.[0] ?? 99);
const byAge = (list: CoachGroup[]) => [...list].sort((a, b) => age(a.name) - age(b.name));
const nice = (s: string) => s.replace(/Група/, 'група').replace(/(\d)\s*[-–]\s*(\d+)\s*років/, '$1–$2 років').replace(/,\s*/g, ', ').replace(/ \((.+)\)/, ', $1');

/** Чорний пояс, що розгортається; золоті смужки зʼявляються по одній, їх стільки, скільки данів */
const Belt = ({ dan, reduce }: { dan: number; reduce: boolean | null }) => (
  <div className="flex items-center gap-4" role="img" aria-label={`Чорний пояс, ${dan} дан`}>
    <motion.div
      className="relative h-6 w-full max-w-[340px] origin-left overflow-hidden rounded-[3px] border-y border-white/25 bg-[repeating-linear-gradient(0deg,#1d1d20_0_2px,#121214_2px_4px)]"
      initial={reduce ? false : { scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: 1.1, delay: 0.25, ease: EASE }}
    >
      {!reduce && (
        <motion.span aria-hidden className="absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/25 to-transparent" initial={{ left: '-30%' }} animate={{ left: '120%' }} transition={{ duration: 1.3, delay: 1.7, ease: 'easeInOut' }} />
      )}
      {Array.from({ length: dan }, (_, i) => (
        <motion.span
          key={i}
          aria-hidden
          className="absolute inset-y-0 w-2 bg-gradient-to-b from-[#f3cf73] to-[#b98a24]"
          style={{ right: 18 + i * 17 }}
          initial={reduce ? false : { y: '-110%' }}
          animate={{ y: 0 }}
          transition={{ duration: 0.45, delay: 1.15 + i * 0.16, ease: EASE }}
        />
      ))}
    </motion.div>
    <span className="shrink-0 text-lg font-black text-[#e9bd55]">{dan} дан</span>
  </div>
);

/** Ролик: грає лише коли його видно, без звуку */
const LoopVideo = ({ v: d, label, reduce }: { v: CoachVideo; label: string; reduce: boolean | null }) => {
  const video = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const v = video.current;
    if (!v || reduce) return;
    v.muted = true; // React не ставить muted у HTML, без нього телефон не дає автозапуск
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.2 });
    io.observe(v);
    return () => io.disconnect();
  }, [reduce]);
  return (
    <video ref={video} poster={d.poster} aria-label={label} muted loop playsInline preload="metadata" disablePictureInPicture
      className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: d.position }}
    ><source src={d.src} type="video/mp4" /></video>
  );
};

/** Портрет: шторка при появі, легкий нахил за мишею, рамка кадру як на головній */
const Portrait = ({ c, reduce }: { c: CoachPageData; reduce: boolean | null }) => {
  const mx = useMotionValue(0), my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [5, -5]), { stiffness: 120, damping: 18 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-7, 7]), { stiffness: 120, damping: 18 });
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduce || e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5); my.set((e.clientY - r.top) / r.height - 0.5);
  };
  return (
    <div className="relative h-full [perspective:1100px]" onPointerMove={move} onPointerLeave={() => { mx.set(0); my.set(0); }}>
      <div className="pointer-events-none absolute -inset-10 rounded-full bg-red-600/20 blur-[90px]" aria-hidden />
      <motion.div style={reduce ? undefined : { rotateX: rx, rotateY: ry }} className="relative h-full">
        <motion.div
          className={`relative aspect-[var(--ratio)] overflow-hidden rounded-[28px] border border-white/10 bg-zinc-950 ${c.video ? 'md:aspect-[16/25]' : 'md:aspect-[4/5]'} lg:aspect-auto lg:h-full`}
          style={{ '--ratio': c.video?.ratioPhone || c.photoPhone.ratio, '--pos': c.photoPosition, '--pos-phone': c.photoPhone.position, '--zoom': c.photoZoom || '100%' } as React.CSSProperties}
          initial={reduce ? false : { clipPath: 'inset(0 0 100% 0 round 28px)' }}
          animate={{ clipPath: 'inset(0 0 0% 0 round 28px)' }}
          transition={{ duration: 1.1, delay: 0.1, ease: EASE }}
        >
          {c.video ? <LoopVideo v={c.video} label={c.photoAlt} reduce={reduce} /> : (
          <motion.img
            src={c.photo} alt={c.photoAlt} width={c.photoSize[0]} height={c.photoSize[1]} fetchPriority="high" decoding="async"
            className="h-full w-full object-cover object-[var(--pos-phone)] md:object-[var(--pos)] lg:absolute lg:inset-x-0 lg:top-0 lg:h-[var(--zoom)]"
            initial={reduce ? false : { scale: 1.14 }} animate={{ scale: 1 }} transition={{ duration: 1.8, ease: EASE }}
          />
          )}
          <span aria-hidden className="absolute left-5 top-5 h-7 w-7 border-l-2 border-t-2 border-red-600" />
          <span aria-hidden className="absolute bottom-5 right-5 h-7 w-7 border-b-2 border-r-2 border-red-600" />
        </motion.div>
      </motion.div>
    </div>
  );
};

/** Тиждень семи клітинок: дні занять спалахують червоним по черзі. На телефоні лишаються тільки дні занять */
const Week = ({ days, reduce }: { days: string; reduce: boolean | null }) => (
  <ul className="flex gap-1.5" aria-label={`Дні: ${days}`}>
    {WEEK.map((d, i) => {
      const on = days.includes(d);
      return (
        <li key={d} aria-hidden={!on} className={`relative h-10 w-10 items-center justify-center overflow-hidden rounded-lg text-sm font-bold ${on ? 'flex text-white' : 'hidden bg-white/[0.04] text-zinc-500 md:flex'}`}>
          {on && <motion.span aria-hidden className="absolute inset-0 bg-red-600" initial={reduce ? false : { scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.45, delay: 0.15 + i * 0.07, ease: EASE }} />}
          <span className="relative">{d}</span>
        </li>
      );
    })}
  </ul>
);

/** Темрява, що сходить з фото зліва направо: світло «вмикається» на людях по черзі. Наприкінці шар прозорий повністю */
const LightSweep = ({ reduce, delay = 0.1 }: { reduce: boolean | null; delay?: number }) => reduce ? null : (
  <motion.div
    aria-hidden
    className="pointer-events-none absolute inset-0 bg-black"
    style={{ maskImage: 'linear-gradient(100deg, transparent 0 38%, #000 60%)', WebkitMaskImage: 'linear-gradient(100deg, transparent 0 38%, #000 60%)', maskSize: '300% 100%', WebkitMaskSize: '300% 100%', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat' }}
    initial={{ maskPosition: '100% 0', WebkitMaskPosition: '100% 0', opacity: 0.8 } as any}
    whileInView={{ maskPosition: '0% 0', WebkitMaskPosition: '0% 0', opacity: [0.8, 0.8, 0] } as any}
    viewport={{ once: true, amount: 0.3 }}
    transition={{ duration: 1.5, delay, ease: 'easeInOut', opacity: { duration: 1.5, delay, times: [0, 0.55, 1], ease: 'linear' } }}
  />
);

/** Удар зі справжніх кадрів: низький, потім високий; червона дуга йде за стопою. Дотик повторює удар */
const Kick = ({ k, reduce }: { k: NonNullable<CoachPageData['kick']>; reduce: boolean | null }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const seen = useInView(ref, { amount: 0.55 });
  const [hit, setHit] = useState(false);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (reduce) { setHit(true); return; }
    if (!seen) { setHit(false); return; }
    setHit(false);
    const t = window.setTimeout(() => setHit(true), 750);
    return () => window.clearTimeout(t);
  }, [seen, run, reduce]);
  const two = k.frames.length > 1;
  return (
    <section className={`overflow-hidden bg-black ${SY}`}>
      <div className={`${CONTAINER} grid items-center gap-6 md:grid-cols-[0.9fr_1.1fr] lg:gap-16`}>
        <Reveal>
          <h2 className={H2}>{k.title}</h2>
          <p className={`mt-4 max-w-md ${P} md:mt-6`}>{k.text}</p>
          <button type="button" onClick={() => setRun((n) => n + 1)} className={`${GHOST} mt-5 md:mt-8`}><RotateCcw size={18} className="text-red-500" aria-hidden />Повторити удар</button>
        </Reveal>
        <div ref={ref} onClick={() => setRun((n) => n + 1)} className="relative mx-auto w-full max-w-[228px] cursor-pointer md:max-w-[400px] lg:max-w-[min(500px,56svh)]" style={{ aspectRatio: `${k.size[0]} / ${k.size[1]}` }}>
          <motion.div aria-hidden className="absolute left-1/2 top-1/3 h-[70%] w-[90%] -translate-x-1/2 -translate-y-1/3 rounded-full bg-red-700 blur-[90px]" animate={{ opacity: hit ? 0.34 : 0.1 }} transition={{ duration: hit ? 0.12 : 0.5 }} />
          <motion.div className="absolute inset-0" animate={hit && !reduce ? { x: [0, -7, 5, -2, 0] } : { x: 0 }} transition={{ duration: 0.34 }}>
            {k.frames.map((f, i) => {
              const on = !two || (i === 0 ? !hit : hit);
              return <img key={f} src={f} alt={i === 0 ? k.alt : ''} width={k.size[0]} height={k.size[1]} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full transition-[opacity,filter] duration-100" style={{ opacity: on ? 1 : 0, filter: two || hit ? 'none' : 'brightness(0.22)' }} />;
            })}
          </motion.div>
          <svg viewBox={`0 0 ${k.size[0]} ${k.size[1]}`} className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {!reduce && hit && <motion.path key={run} d={k.arc} fill="none" stroke="#e10109" strokeWidth={14} strokeLinecap="round" initial={{ pathLength: 0, opacity: 1 }} animate={{ pathLength: 1, opacity: [1, 1, 0] }} transition={{ pathLength: { duration: 0.22, ease: 'easeOut' }, opacity: { duration: 0.95, times: [0, 0.35, 1] } }} />}
          </svg>
        </div>
      </div>
    </section>
  );
};

/** Титул: три справжні фото з турніру. Два менші стоять поруч на одну висоту без обрізання */
const TitleBlock = ({ t, reduce }: { t: NonNullable<CoachPageData['title']>; reduce: boolean | null }) => (
  <section id="tytul" className="overflow-hidden bg-black pb-10 md:pb-20 lg:pb-24">
    <div className={`${CONTAINER} grid gap-5 md:grid-cols-[0.72fr_1fr] md:gap-8 lg:gap-12`}>
      <div className="flex flex-col justify-between gap-6 md:order-2">
        <Reveal><h2 className={H2}>{t.heading}</h2><p className={`mt-4 max-w-lg ${P} md:mt-6`}>{t.text}</p></Reveal>
        <Small t={t} className="hidden md:grid" />
      </div>
      <div className="relative overflow-hidden rounded-[28px] border border-white/10 md:order-1">
        <motion.img src={t.main.src} alt={t.main.alt} width={t.main.size[0]} height={t.main.size[1]} loading="lazy" decoding="async" initial={reduce ? false : { scale: 1.16 }} whileInView={{ scale: 1 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 1.8, ease: EASE }} className="block aspect-square h-auto w-full object-cover object-[50%_25%] md:aspect-auto md:h-full" />
        <LightSweep reduce={reduce} />
      </div>
      <Small t={t} className="grid md:hidden" />
    </div>
  </section>
);
const Small = ({ t, className }: { t: NonNullable<CoachPageData['title']>; className: string }) => (
  <Reveal className={`grid-cols-[0.767fr_1.412fr] items-start gap-3 md:gap-5 ${className}`}>
    <img src={t.flag.src} alt={t.flag.alt} width={t.flag.size[0]} height={t.flag.size[1]} loading="lazy" decoding="async" className="h-auto w-full rounded-2xl border border-white/10" />
    <figure><img src={t.fight.src} alt={t.fight.alt} width={t.fight.size[0]} height={t.fight.size[1]} loading="lazy" decoding="async" className="h-auto w-full rounded-2xl border border-white/10" /><figcaption className="mt-2 text-sm text-zinc-400">{t.fight.credit}</figcaption></figure>
  </Reveal>
);

/** Групове фото цілком: нікого не обрізаємо, чорний фон фото переходить у чорний фон блоку */
const Wide = ({ w, reduce }: { w: NonNullable<CoachPageData['wide']>; reduce: boolean | null }) => {
  const ref = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'center center'] });
  const scale = useTransform(scrollYProgress, [0, 1], [1.14, 1]);
  return (
    <section ref={ref as any} className="overflow-hidden bg-black lg:grid lg:grid-cols-[max(35%,calc((100vw-1216px)/2+370px))_minmax(0,1fr)] lg:items-center">
      <div className="px-6 pb-2 lg:pb-20 lg:pl-[max(3rem,calc((100vw-1216px)/2))] lg:pr-0">
        <Reveal><h2 className={`${H2} lg:text-5xl xl:text-6xl`}>{w.title}</h2><p className={`mt-4 max-w-md ${P} md:mt-5`}>{w.text}</p></Reveal>
      </div>
      <div className="relative overflow-hidden">
        <motion.img src={w.src} alt={w.alt} width={w.size[0]} height={w.size[1]} loading="lazy" decoding="async" style={{ scale: reduce ? 1 : scale }} className="block h-auto w-full origin-bottom" />
        <LightSweep reduce={reduce} />
        <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-black to-transparent to-15% lg:block" aria-hidden />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black to-transparent" aria-hidden />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black to-transparent" aria-hidden />
      </div>
    </section>
  );
};

/** Стрічка портретів їде вбік, поки людина гортає сторінку. Ряд завжди ширший за екран разом із пройденим шляхом, тож країв не видно */
const Reel = ({ items, reduce }: { items: NonNullable<CoachPageData['reel']>; reduce: boolean | null }) => {
  const ref = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const x = useTransform(scrollYProgress, [0, 1], ['-2%', '-34%']);
  return (
    <section ref={ref as any} aria-label="Учні на фото" className={`bg-black pb-10 md:pb-20 lg:pb-24 ${reduce ? 'overflow-x-auto' : 'overflow-hidden'}`}>
      <motion.div style={{ x: reduce ? 0 : x }} className="flex w-max gap-3 md:gap-5">
        {items.map((s) => <img key={s.src} src={s.src} alt={s.alt} width={560} height={747} loading="lazy" decoding="async" className="aspect-[3/4] h-auto w-[32vw] rounded-2xl object-cover sm:w-[26vw] lg:w-[18vw]" />)}
      </motion.div>
    </section>
  );
};

const Faq = ({ items }: { items: CoachPageData['faq'] }) => {
  const [open, setOpen] = useState(0);
  return (
    <div className="border-t border-white/10">
      {items.map((f, i) => (
        <div key={f.q} className="border-b border-white/10">
          <h3>
            <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)} className="flex min-h-14 w-full items-center justify-between gap-6 py-3.5 text-left text-lg font-bold text-white transition-colors hover:text-red-400 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-500">
              {f.q}<ChevronDown size={20} className={`shrink-0 text-red-500 transition-transform duration-300 ${open === i ? 'rotate-180' : ''}`} aria-hidden />
            </button>
          </h3>
          <AnimatePresence initial={false}>
            {open === i && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: EASE }} className="overflow-hidden">
                <p className="max-w-2xl pb-5 text-base leading-relaxed text-zinc-300">{f.a}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  );
};

export default function CoachPage({ id }: { id: CoachPageData['id'] }) {
  const c = COACH_PAGES.find((x) => x.id === id)!;
  const seo = PAGE_SEO[c.path];
  const reduce = useReducedMotion();
  const [init, setInit] = useState<any>(null);
  const [bar, setBar] = useState(false);
  const topForm = useRef<HTMLDivElement | null>(null);
  const bottomForm = useRef<HTMLDivElement | null>(null);
  const intent = useRef(false);
  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.3 });
  const { scrollYProgress: hp } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const heroY = useTransform(hp, [0, 1], ['0%', '18%']);

  useEffect(() => startEngagementTracking(`coach_${id}`), [id]);
  useEffect(() => {
    try { const s = sessionStorage.getItem('site_init_data'); if (s) setInit(JSON.parse(s)); } catch { /* немає кешу */ }
    fetch('/api/init').then((r) => r.json()).then((d) => { if (d && !d.error) setInit(d); }).catch(() => {});
  }, []);
  // Кнопка внизу екрана потрібна тільки між двома формами: біля самих форм і нижче другої вона зайва
  useEffect(() => {
    const check = () => {
      const a = topForm.current?.getBoundingClientRect(), b = bottomForm.current?.getBoundingClientRect();
      if (a && b) setBar(a.bottom < 80 && b.top > window.innerHeight);
    };
    check(); window.addEventListener('scroll', check, { passive: true }); window.addEventListener('resize', check);
    return () => { window.removeEventListener('scroll', check); window.removeEventListener('resize', check); };
  }, []);

  // Розклад і ціна з адмінки; якщо там для тренера порожньо, лишаються запасні
  const { groups, price } = useMemo(() => {
    const rows = (Array.isArray(init?.schedule) ? init.schedule : []).filter((x: any) => c.match.test(x?.coach_name || '')
      && !(c.id === 'ihor' && x.start_time === '17:20')); // цю групу закрито, у розкладі адмінки вона ще є
    if (!rows.length) return { groups: byAge(c.groups), price: c.price };
    const list: CoachGroup[] = rows
      .sort((a: any, b: any) => Number(/Вт/.test(a.day_of_week)) - Number(/Вт/.test(b.day_of_week)) || String(a.start_time).localeCompare(b.start_time))
      .map((x: any) => ({ name: nice(String(x.group_name)), days: x.day_of_week, time: `${x.start_time}–${x.end_time}` }));
    return { groups: byAge(list), price: String(rows[0].price || c.price) };
  }, [init, c]);

  // «Пн, Ср, Пт, 17:30–20:30»: усі дні й години груп одним рядком
  const when = useMemo(() => {
    const t = groups.flatMap((g) => (g.time || '').match(/\d\d:\d\d/g) || []).sort();
    return WEEK.filter((d) => groups.some((g) => g.days.includes(d))).join(', ') + (t.length ? `, ${t[0]}–${t[t.length - 1]}` : '');
  }, [groups]);

  const track = (cta: string) => { intent.current = true; trackLeadIntent(cta, `coach_${c.id}`); };
  /** Веде до ближчої з двох форм і ставить курсор в імʼя. Фокус одразу в кліку, інакше iPhone не відкриє клавіатуру */
  const ask = (cta: string) => {
    track(cta);
    const mid = window.innerHeight / 2;
    const far = (e: HTMLElement) => { const b = e.getBoundingClientRect(); return b.top > mid ? b.top - mid : Math.max(0, mid - b.bottom); };
    const card = [topForm.current, bottomForm.current].filter((e): e is HTMLDivElement => !!e).sort((a, b) => far(a) - far(b))[0];
    if (!card) return;
    card.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true });
    const b = card.getBoundingClientRect(), y = window.scrollY;
    window.scrollTo({ top: b.bottom + y <= window.innerHeight ? 0 : b.top + y - 80, behavior: reduce ? 'auto' : 'smooth' });
  };
  // Намір рахуємо раз: або клік по кнопці, або людина сама почала писати у формі
  const start = (cta: string) => () => { if (!intent.current) track(cta); };
  const others = COACH_PAGES.filter((x) => x.id !== c.id);
  const [first, last] = c.name.split(' ');
  const facts = (
    <ul>
      {c.factsShown.map((f, i) => (
        <motion.li key={f} className="relative flex items-center gap-4 py-3.5 text-lg font-bold leading-snug text-white md:py-4 md:text-xl" initial={reduce ? false : { opacity: 0, x: 40 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, delay: i * 0.09, ease: EASE }}>
          <Medal size={24} className="shrink-0 text-[#e9bd55]" aria-hidden />{f}
          {i < c.factsShown.length - 1 && <motion.span aria-hidden className="absolute inset-x-0 bottom-0 h-px origin-left bg-white/15" initial={reduce ? false : { scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.8, delay: 0.1 + i * 0.09, ease: EASE }} />}
        </motion.li>
      ))}
    </ul>
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-black font-sans text-zinc-100 antialiased selection:bg-red-600 selection:text-white">
      <SEO title={seo.title} description={seo.description} keywords={seo.keywords} image={seo.image} imageAlt={seo.imageAlt} url={`${SITE_URL}${c.path}`} jsonLd={clubGraph(coachGraph(c))} />
      <motion.div aria-hidden style={{ scaleX: progress }} className="fixed left-0 right-0 top-0 z-[60] h-[2px] origin-left bg-gradient-to-r from-red-700 via-red-500 to-red-700" />
      <Navbar />

      <section ref={heroRef as any} className="relative overflow-hidden pb-10 pt-[76px] md:pb-16 md:pt-20 lg:pb-12 lg:pt-[76px]">
        <motion.div style={reduce ? undefined : { y: heroY }} className="absolute inset-0 z-0" aria-hidden>
          <div className="absolute -left-40 top-1/3 h-[520px] w-[520px] rounded-full bg-red-700/20 blur-[160px]" />
          <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'linear-gradient(to right, rgba(255,255,255,.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.6) 1px, transparent 1px)', backgroundSize: '96px 96px', maskImage: 'radial-gradient(ellipse at 30% 40%, black 0%, transparent 70%)', WebkitMaskImage: 'radial-gradient(ellipse at 30% 40%, black 0%, transparent 70%)' }} />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black to-transparent" />
        </motion.div>
        <div className={`${CONTAINER} relative z-10`}>
          <nav aria-label="Шлях" className="text-sm text-zinc-400"><a href="/" className={`${LINK} inline-flex min-h-11 items-center underline decoration-white/25 underline-offset-4 hover:text-white`}>Карате в Києві</a> / <a href="/#coach" className={`${LINK} inline-flex min-h-11 items-center underline decoration-white/25 underline-offset-4 hover:text-white`}>Тренери</a></nav>
          <Reveal immediate y={18} className="relative z-10">
            <h1 className="mb-4 mt-1 md:mb-6">
              <span className="mb-2 block text-lg font-bold leading-snug text-red-500 sm:text-2xl lg:text-xl">{c.headline}</span>
              <span className="block text-[clamp(1.85rem,9vw,4rem)] font-black uppercase leading-[0.98] tracking-tight lg:text-[clamp(3rem,5.4vw,4.9rem)]">{first} <br className="lg:hidden" />{last}</span>
            </h1>
          </Reveal>
          <div className={`grid gap-5 md:grid-cols-2 md:gap-8 lg:gap-6 xl:gap-8 ${c.video ? 'lg:grid-cols-[0.9fr_0.86fr_1.12fr] xl:grid-cols-[0.88fr_0.88fr_1fr]' : 'lg:grid-cols-[1.02fr_0.8fr_1.12fr] xl:grid-cols-[0.98fr_0.82fr_1fr]'}`}>
            <Portrait c={c} reduce={reduce} />
            <div className="flex min-w-0 flex-col">
              <Belt dan={c.dan} reduce={reduce} />
              <p className={`mt-4 text-lg leading-snug text-zinc-200 md:mt-6 md:text-2xl md:font-semibold md:leading-snug md:text-white xl:text-[1.8rem] xl:leading-[1.3]`}>{c.lead.replace(/від 4 /, 'від 4\u00a0')}</p>
              <ul className="mt-4 grid grid-cols-2 gap-x-5 border-t border-white/15 md:mt-auto md:block lg:border-t-0 lg:pt-5">
                <li className={`py-3 lg:border-t lg:border-white/15 lg:py-4 ${price && c.free ? '' : 'col-span-2'}`}>
                  {price
                    ? <><span className="block text-3xl font-black tabular-nums text-white lg:text-4xl xl:text-5xl">{price} грн</span><span className="text-base text-zinc-300">на місяць</span></>
                    : <span className="text-lg font-bold leading-snug text-white lg:text-2xl">Ціну скажемо телефоном</span>}
                </li>
                {c.free && <li className="flex items-center py-3 text-base font-bold leading-snug text-white md:border-t md:border-white/15 lg:py-4 lg:text-lg">Перше дитяче тренування безкоштовне</li>}
                {!c.place2 && <li className="col-span-2 flex items-center gap-2.5 border-t border-white/15 py-3 text-base font-bold leading-snug text-white lg:py-4 lg:text-lg"><CalendarDays size={20} className="shrink-0 text-red-500" aria-hidden />{when}</li>}
                {[{ ...c.place, area: c.area }, ...(c.place2 ? [c.place2] : [])].map((p) => (
                  <li key={p.area} className="col-span-2 flex gap-2.5 border-t border-white/15 py-3 text-base leading-snug text-zinc-200 last:pb-0 lg:py-4 lg:text-lg lg:leading-snug"><MapPin size={20} className="mt-0.5 shrink-0 text-red-500" aria-hidden /><span><b className="text-white">{p.area}</b>, {p.address.replace(/ (?=\d)/g, '\u00a0')}{p.when && <span className="mt-0.5 block font-bold text-white">{p.when}</span>}</span></li>
                ))}
              </ul>
            </div>
            <div className="min-w-0 md:col-span-2 lg:col-span-1">
              <CoachLeadForm c={c} cardRef={topForm} anchor="contact" title={c.leadTitle} text={c.leadText} onStart={start('Hero form')} />
            </div>
          </div>
        </div>
      </section>

      <Divider />
      <section id="hrupy" className={`${SY} scroll-mt-16 overflow-x-clip bg-zinc-950`}>
        <div className={CONTAINER}>
          <div className="mb-6 grid items-end gap-5 md:mb-12 md:grid-cols-[1.2fr_0.8fr] md:gap-8">
            <Reveal><h2 className={H2}>Групи <Mark>і ціна</Mark></h2></Reveal>
            <Reveal delay={0.1}>
              {price
                ? <p className="text-4xl font-black tracking-tight text-white md:text-6xl">{price} <span className="text-xl font-bold tracking-normal text-zinc-300 md:text-2xl">грн на місяць</span></p>
                : <p className="text-3xl font-black tracking-tight text-white">Ціна телефоном</p>}
              <p className="mt-2 max-w-md text-base leading-relaxed text-zinc-300">{c.priceNote}</p>
            </Reveal>
          </div>
          <ul className="space-y-3">
            {groups.map((g, i) => (
              <motion.li key={g.name + g.days + g.time} className="group flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5 rounded-2xl border border-white/10 bg-black/50 px-5 py-4 transition-colors duration-300 hover:border-red-600/60 hover:bg-black md:grid md:grid-cols-[1fr_auto_170px] md:gap-x-8 md:px-8 md:py-5" initial={reduce ? false : { opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-50px' }} transition={{ duration: 0.55, delay: i * 0.07, ease: EASE }}>
                <h3 className="w-full text-lg font-bold text-white md:w-auto md:text-xl">{g.name}</h3>
                <Week days={g.days} reduce={reduce} />
                {(g.time || g.note) && <p className={g.time ? 'text-xl font-black tabular-nums text-white md:text-right md:text-2xl' : 'text-base text-zinc-300 md:text-right'}>{g.time || g.note}</p>}
              </motion.li>
            ))}
          </ul>
          {c.groupsNote && <Reveal><p className="mt-5 text-base leading-relaxed text-zinc-300">{c.groupsNote}</p></Reveal>}
          <Reveal className="mt-8 hidden md:block"><Button onClick={() => ask('Groups CTA')}>{c.cta}</Button></Reveal>
        </div>
      </section>

      <Divider />
      <section id="pro-trenera" className={`${SY} bg-black`}>
        <div className={`${CONTAINER} grid gap-7 md:grid-cols-2 md:gap-12 lg:gap-20`}>
          <div>
            <Reveal><h2 className={H2}>{c.id === 'yeva' ? 'Про тренерку' : 'Про тренера'}</h2></Reveal>
            {c.about.map((t, i) => <Reveal key={t} delay={0.08 + i * 0.08}><p className={`mt-4 max-w-xl ${P} md:mt-6`}>{t}</p></Reveal>)}
            {c.clip && <div className="mt-5 md:mt-8">{facts}</div>}
          </div>
          <div className="self-center">
            {c.clip && (
              <div className="relative mx-auto aspect-[4/5] w-full max-w-[460px] md:mr-0 overflow-hidden rounded-[28px] border border-white/10 bg-zinc-950">
                <LoopVideo v={c.clip} label={c.clip.alt} reduce={reduce} />
              </div>
            )}
            {c.quote && (
              <Reveal delay={0.1}>
                <blockquote className="mb-3 max-w-lg border-l-2 border-red-600 pl-5 text-xl font-semibold leading-snug text-white md:mb-6 md:text-2xl md:leading-snug">{c.quote}</blockquote>
              </Reveal>
            )}
            {!c.clip && facts}
          </div>
        </div>
      </section>

      {c.title && <TitleBlock t={c.title} reduce={reduce} />}
      {c.wide && <Wide w={c.wide} reduce={reduce} />}
      {c.shots && (
        <section id="uchni" className={`${SY} bg-zinc-950`}>
          <div className={CONTAINER}>
            <Reveal><h2 className={`${H2} mb-6 md:mb-12`}>{c.shotsTitle}</h2></Reveal>
            {/* зʼявляється вся стрічка разом: на телефоні край наступної картки видно одразу */}
            <motion.div initial={reduce ? false : { opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.7, ease: EASE }} className={`-mx-6 flex snap-x snap-mandatory scroll-px-6 gap-4 overflow-x-auto px-6 [scrollbar-width:none] md:mx-0 md:grid md:gap-6 md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden ${c.shots.length === 2 ? 'md:grid-cols-[1.333fr_0.793fr]' : 'md:grid-cols-3'}`}>
              {c.shots.map((s) => (
                <figure key={s.src} className="group w-[64vw] max-w-[320px] shrink-0 snap-start md:w-auto md:max-w-none">
                  <div className="aspect-[4/5] overflow-hidden rounded-[28px] border border-white/10 bg-black md:aspect-[var(--ratio)]" style={{ '--ratio': c.shots!.length === 2 ? `${s.size[0]} / ${s.size[1]}` : '4 / 5' } as React.CSSProperties}><img src={s.src} alt={s.alt} width={s.size[0]} height={s.size[1]} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105" style={{ objectPosition: s.position || '50% 50%' }} /></div>
                  <figcaption className="pt-4"><span className="block text-xl font-black text-white">{s.title}</span><span className="mt-1 block text-base leading-relaxed text-zinc-300">{s.text}</span></figcaption>
                </figure>
              ))}
            </motion.div>
          </div>
        </section>
      )}

      {c.kick && <Kick k={c.kick} reduce={reduce} />}
      {c.reel && <Reel items={c.reel} reduce={reduce} />}

      <Divider />
      <section id="de" className={`${SY} relative scroll-mt-16 overflow-hidden bg-zinc-950`}>
        <div className={`${CONTAINER} grid gap-x-12 gap-y-8 md:grid-cols-2 lg:gap-x-20 ${c.place2 ? 'items-start' : 'items-center'}`}>
          {c.place2 && <Reveal className="md:col-span-2"><h2 className={H2}>Де тренує</h2></Reveal>}
          <div>
            {!c.place2 && <Reveal><h2 className={H2}>Де тренує</h2></Reveal>}
            <Reveal delay={0.08}>
              <h3 className={`text-2xl font-black text-white ${c.place2 ? '' : 'mt-5 md:mt-8'}`}>{c.place.title}</h3>
              <p className="mt-1.5 text-xl text-white">{c.place.address}</p>
              <p className="mt-1 text-lg leading-snug text-zinc-400">{c.place.district}</p>
              {[...c.place.lines, c.near].map((l) => <p key={l} className={`mt-3 max-w-xl ${P} md:mt-4`}>{l}</p>)}
            </Reveal>
            <Reveal delay={0.16} className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-2 md:mt-9">
              <a href={c.place.map} target="_blank" rel="noopener noreferrer" className={GHOST}><MapPin size={18} className="text-red-500" aria-hidden />Прокласти маршрут</a>
              {c.place.hall && <a href={c.place.hall.href} className={`${LINK} inline-flex min-h-11 items-center gap-1.5 text-base text-zinc-300 underline decoration-red-600 underline-offset-4 hover:text-white`}>{c.place.hall.text}</a>}
            </Reveal>
          </div>
          {c.place.photo && (
            <Reveal delay={0.1} className="relative">
              <div className="relative overflow-hidden rounded-[28px] border border-white/10 bg-black"><img src={c.place.photo.src} alt={c.place.photo.alt} width={c.place.photo.size[0]} height={c.place.photo.size[1]} loading="lazy" decoding="async" className="block h-auto w-full" /><LightSweep reduce={reduce} /></div>
            </Reveal>
          )}
          {c.place2 && (
            <Reveal delay={0.12} className="border-t border-white/15 pt-8 md:border-l md:border-t-0 md:pl-12 md:pt-0">
              <h3 className="text-2xl font-black text-white">{c.place2.title}</h3>
              <p className="mt-1.5 text-xl text-white">{c.place2.address}</p>
              <p className="mt-1 text-lg leading-snug text-zinc-400">{c.place2.district}</p>
              {c.place2.lines.map((l) => <p key={l} className={`mt-3 max-w-xl ${P} md:mt-4`}>{l}</p>)}
              <a href={c.place2.map} target="_blank" rel="noopener noreferrer" className={`${GHOST} mt-6 md:mt-9`}><MapPin size={18} className="text-red-500" aria-hidden />Прокласти маршрут</a>
            </Reveal>
          )}
          {c.id === 'ihor' && <Reveal delay={0.1}><RouteCard className="md:hidden" /><RouteCard big className="hidden md:block" /></Reveal>}
          {!c.place.photo && !c.place2 && c.id !== 'ihor' && <div className="relative mx-auto aspect-square w-full max-w-[250px] md:max-w-[420px]" aria-hidden>
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="absolute inset-0 m-auto rounded-full border border-red-600/60" style={{ width: '34%', height: '34%' }} initial={{ scale: 1, opacity: 0 }} animate={reduce ? { scale: 1 + i * 0.9, opacity: 0.35 } : { scale: [1, 2.9], opacity: [0.7, 0] }} transition={reduce ? { duration: 0 } : { duration: 3.6, delay: i * 1.2, repeat: Infinity, ease: 'easeOut' }} />
            ))}
            <motion.div className="absolute inset-0 m-auto flex h-[34%] w-[34%] items-center justify-center rounded-full bg-red-600 shadow-[0_0_70px_rgba(225,1,9,0.55)]" initial={reduce ? false : { y: -120, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 170, damping: 13 }}>
              <img src="/kuma/patch.png" alt="" width={96} height={96} loading="lazy" className="h-[68%] w-[68%] rounded-full object-contain" />
            </motion.div>
            <p className="absolute inset-x-0 bottom-[6%] text-center text-2xl font-black text-white md:bottom-[10%]">{c.area}</p>
          </div>}
        </div>
      </section>

      <Divider />
      <section id="pytannia" className={`${SY} bg-black`}>
        <div className={`${CONTAINER} grid gap-6 lg:grid-cols-[0.8fr_1.2fr] lg:grid-rows-[auto_1fr] lg:gap-x-20 lg:gap-y-8`}>
          <Reveal><h2 className={H2}>Питання батьків</h2></Reveal>
          <Reveal delay={0.08} className="lg:col-start-2 lg:row-span-2 lg:row-start-1"><Faq items={c.faq} /></Reveal>
          <Reveal delay={0.1}>
            <h3 className="text-base font-bold text-white">Почитати ще</h3>
            <ul className="mt-1 flex flex-wrap gap-x-4 lg:block">{c.links.map((l) => <li key={l.href}><a href={l.href} className={`${LINK} inline-flex min-h-11 items-center text-[15px] text-zinc-300 underline decoration-white/25 underline-offset-4 hover:text-white`}>{l.text}</a></li>)}</ul>
          </Reveal>
        </div>
      </section>

      <section id="zapys" className="relative overflow-hidden bg-black xl:flex xl:min-h-[78svh] xl:items-center">
        {c.closing.photo && (() => {
          const ph = c.closing.photo;
          const cls = 'block h-[55vw] max-h-[560px] w-full object-cover object-[78%_40%] xl:absolute xl:inset-y-0 xl:left-auto xl:right-0 xl:h-full xl:max-h-none xl:w-[84%] xl:object-[50%_38%] 2xl:w-[74%]';
          return (
            <>
              <div className={ph.fist ? 'relative xl:static' : ''}>
                <img src={ph.src} alt={ph.alt} width={ph.size[0]} height={ph.size[1]} loading="lazy" decoding="async" className={cls} />
                {/* кулак окремим шаром летить до глядача */}
                {ph.fist && !reduce && <motion.img src={ph.fist} alt="" aria-hidden loading="lazy" decoding="async" className={`${cls} absolute inset-0`} style={{ transformOrigin: '51.5% 52%' }} initial={{ scale: 1 }} whileInView={{ scale: [1, 1, 1.2, 1.13] }} viewport={{ amount: 0.6 }} transition={{ duration: 0.75, delay: 0.35, times: [0, 0.35, 0.6, 1], ease: 'easeOut' }} />}
              </div>
              <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-black from-16% via-black/40 via-38% to-transparent to-55% xl:block" aria-hidden />
            </>
          );
        })()}
        <div className={`${CONTAINER} relative pb-10 md:pb-20 ${c.closing.photo ? 'pt-6 xl:py-20' : 'lg:pb-24'}`}>
          <div className={`grid gap-6 md:grid-cols-2 md:items-center md:gap-12 lg:gap-20 ${c.closing.photo ? 'xl:max-w-[430px] xl:grid-cols-1 xl:gap-7' : 'border-t border-white/10 pt-12 md:pt-20'}`}>
            <Reveal>
              <h2 className={`${H2} md:text-[30px] lg:text-[44px]`}>{c.closing.title}</h2>
              <p className="mt-4 max-w-md text-lg leading-relaxed text-zinc-200">{c.closing.text}</p>
            </Reveal>
            <CoachLeadForm c={c} cardRef={bottomForm} anchor="zapys-forma" onStart={start('Closing form')} />
          </div>
        </div>
      </section>

      <Divider />
      <section id="inshi-trenery" className={`${SY} bg-zinc-950`}>
        <div className={CONTAINER}>
          <Reveal><h2 className={`${H2} mb-6 md:mb-12`}>Інші тренери</h2></Reveal>
          <div className="grid gap-3 md:grid-cols-2 md:gap-6">
            {others.map((o, i) => {
              const ph = o.cardPhoto || { src: o.photo, alt: o.photoAlt, position: o.photoPosition };
              return (
                <Reveal key={o.id} delay={i * 0.1} className="h-full">
                  <a href={o.path} className={`${CARD} group flex h-full items-stretch overflow-hidden transition-colors duration-300 hover:border-red-600/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500`}>
                    <span className="relative block min-h-36 w-28 shrink-0 overflow-hidden bg-black sm:w-44 md:min-h-48"><img src={ph.src} alt={ph.alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1200ms] group-hover:scale-105" style={{ objectPosition: ph.position }} /></span>
                    <span className="flex min-w-0 flex-1 flex-col justify-center px-4 py-4 md:p-6">
                      <span className={H3}>{o.name}</span>
                      <span className="mt-1.5 text-base leading-snug text-zinc-300">{o.headline}</span>
                      <span className="mt-2.5 inline-flex items-center gap-1 text-base font-bold text-red-400 md:mt-4">Сторінка {o.id === 'yeva' ? 'тренерки' : 'тренера'}<ChevronRight size={18} className="shrink-0 transition-transform group-hover:translate-x-1" aria-hidden /></span>
                    </span>
                  </a>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      <footer className={`border-t ${HAIRLINE} bg-black py-7 md:py-12`}>
        <KarateReads />
        <div className={`${CONTAINER} flex flex-col items-center justify-between gap-3 md:flex-row`}>
          <Link to="/" className="flex items-center gap-3"><span className="flex h-8 w-8 rotate-3 items-center justify-center bg-red-600"><span className="text-xs font-black italic text-white">B</span></span><span className="text-sm font-black tracking-tight">Black Bear Dojo</span></Link>
          <nav aria-label="Корисні сторінки" className="flex flex-wrap justify-center gap-x-5 text-sm font-medium text-zinc-400">
            {[['/karate-shuliavka', 'Карате на Шулявці'], ['/karate-syrets', 'Карате на Сирці'], ['/kiokushynkai-karate-kyiv', 'Кіокушинкай карате Київ'], ['/merch', 'Кімоно']].map(([h, t]) => <a key={h} href={h} className="flex min-h-11 items-center underline decoration-white/25 underline-offset-4 hover:text-white">{t}</a>)}
          </nav>
          <div className="flex gap-2">
            <a href="https://instagram.com/karate_kyiv" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="flex h-11 w-11 items-center justify-center text-zinc-400 hover:text-white"><Instagram size={19} /></a>
            <a href="https://www.facebook.com/karatee.kyiv/" target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="flex h-11 w-11 items-center justify-center text-zinc-400 hover:text-white"><Facebook size={19} /></a>
          </div>
        </div>
      </footer>

      <div className={`fixed inset-x-4 bottom-4 z-50 md:hidden ${bar ? '' : 'pointer-events-none'}`}>
        <motion.button type="button" initial={false} animate={{ y: bar ? 0 : 120, opacity: bar ? 1 : 0 }} transition={{ duration: reduce ? 0 : 0.35, ease: EASE }} aria-hidden={!bar} tabIndex={bar ? 0 : -1} onClick={() => ask('Sticky CTA')} className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-b from-[#D10000] to-[#A80000] text-base font-bold text-white shadow-[0_16px_40px_-10px_rgba(209,0,0,0.8)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><Send size={17} aria-hidden />{c.cta}</motion.button>
      </div>
    </div>
  );
}
