import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { ChevronDown, ChevronRight, Facebook, Instagram, MapPin, Medal, Phone, Quote, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Navbar } from '../components/Navbar';
import SEO, { SITE_URL } from '../components/SEO';
import { PAGE_SEO } from '../lib/seoPages';
import { clubGraph } from '../lib/structuredData';
import { QuickLeadModal } from '../components/QuickLeadModal';
import { trackLeadIntent } from '../lib/leadTracking';
import { startEngagementTracking } from '../lib/engagement';
import { Button, CARD, CONTAINER, Divider, EASE, H2, H3, HAIRLINE, Mark, Reveal, SECTION_Y } from '../components/landing-ui';
import { COACH_PAGES, coachGraph, type CoachGroup, type CoachPageData } from './coachData';

const WEEK = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
const tel = (p: string) => `tel:+38${p.replace(/\D/g, '')}`;
const nice = (s: string) => s.replace(/Група/, 'група').replace(/(\d)\s*[-–]\s*(\d+)\s*років/, '$1–$2 років').replace(/,\s*/g, ', ').replace(/ \((.+)\)/, ', $1');

/** Чорний пояс, що розгортається; золоті смужки зʼявляються по одній, їх стільки, скільки данів */
const Belt = ({ dan, reduce }: { dan: number; reduce: boolean | null }) => (
  <div className="mb-9 flex items-center gap-4" role="img" aria-label={`Чорний пояс, ${dan} дан`}>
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
    <div className="relative [perspective:1100px]" onPointerMove={move} onPointerLeave={() => { mx.set(0); my.set(0); }}>
      <div className="pointer-events-none absolute -inset-10 rounded-full bg-red-600/20 blur-[90px]" aria-hidden />
      <motion.div style={reduce ? undefined : { rotateX: rx, rotateY: ry }} className="relative">
        <motion.div
          className="relative aspect-[4/5] overflow-hidden rounded-[32px] border border-white/10 bg-zinc-950 sm:aspect-[5/5] lg:aspect-[4/5]"
          initial={reduce ? false : { clipPath: 'inset(0 0 100% 0 round 32px)' }}
          animate={{ clipPath: 'inset(0 0 0% 0 round 32px)' }}
          transition={{ duration: 1.1, delay: 0.1, ease: EASE }}
        >
          <motion.img
            src={c.photo} alt={c.photoAlt} width={c.photoSize[0]} height={c.photoSize[1]} fetchPriority="high" decoding="async"
            className="h-full w-full object-cover" style={{ objectPosition: c.photoPosition }}
            initial={reduce ? false : { scale: 1.14 }} animate={{ scale: 1 }} transition={{ duration: 1.8, ease: EASE }}
          />
          <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/85 to-transparent" aria-hidden />
          <span aria-hidden className="absolute left-5 top-5 h-7 w-7 border-l-2 border-t-2 border-red-600" />
          <span aria-hidden className="absolute bottom-5 right-5 h-7 w-7 border-b-2 border-r-2 border-red-600" />
          <p className="absolute bottom-6 left-6 flex items-center gap-2 text-base font-bold text-white"><MapPin size={18} className="text-red-500" aria-hidden />{c.area}</p>
        </motion.div>
      </motion.div>
    </div>
  );
};

/** Тиждень семи клітинок: дні занять спалахують червоним по черзі */
const Week = ({ days, reduce }: { days: string; reduce: boolean | null }) => (
  <ul className="flex gap-1.5" aria-label={`Дні: ${days}`}>
    {WEEK.map((d, i) => {
      const on = days.includes(d);
      return (
        <li key={d} aria-hidden={!on} className={`relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg text-sm font-bold ${on ? 'text-white' : 'bg-white/[0.04] text-zinc-600'}`}>
          {on && <motion.span aria-hidden className="absolute inset-0 bg-red-600" initial={reduce ? false : { scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.45, delay: 0.15 + i * 0.07, ease: EASE }} />}
          <span className="relative">{d}</span>
        </li>
      );
    })}
  </ul>
);

/** Групове фото цілком: нікого не обрізаємо, чорний фон фото переходить у чорний фон блоку */
const Wide = ({ w, reduce }: { w: NonNullable<CoachPageData['wide']>; reduce: boolean | null }) => {
  const ref = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'center center'] });
  const scale = useTransform(scrollYProgress, [0, 1], [1.14, 1]);
  return (
    <section ref={ref as any} className="overflow-hidden bg-black lg:grid lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.7fr)] lg:items-center">
      <div className="px-6 pb-8 pt-20 lg:pb-20 lg:pl-[max(3rem,calc((100vw-1216px)/2))] lg:pr-0">
        <Reveal><h2 className={H2}>{w.title}</h2><p className="mt-5 max-w-md text-lg leading-relaxed text-zinc-300">{w.text}</p></Reveal>
      </div>
      <div className="relative overflow-hidden">
        <motion.img src={w.src} alt={w.alt} width={w.size[0]} height={w.size[1]} loading="lazy" decoding="async" style={{ scale: reduce ? 1 : scale }} className="block h-auto w-full origin-bottom" />
        <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-black to-transparent to-15% lg:block" aria-hidden />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black to-transparent" aria-hidden />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black to-transparent" aria-hidden />
      </div>
    </section>
  );
};

/** Два ряди портретів їдуть назустріч, поки людина гортає сторінку */
const Reel = ({ items, reduce }: { items: NonNullable<CoachPageData['reel']>; reduce: boolean | null }) => {
  const ref = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const a = useTransform(scrollYProgress, [0, 1], ['0%', '-34%']);
  const b = useTransform(scrollYProgress, [0, 1], ['-34%', '0%']);
  const half = Math.ceil(items.length / 2);
  return (
    <section ref={ref as any} aria-label="Учні на фото" className="overflow-hidden bg-zinc-950 pb-24 md:pb-32">
      {[items.slice(0, half), items.slice(half)].map((row, i) => (
        <motion.div key={i} style={{ x: reduce ? 0 : i ? b : a }} className="mb-4 flex w-max gap-4 px-4 md:mb-5 md:gap-5">
          {row.map((s) => <img key={s.src} src={s.src} alt={s.alt} width={560} height={747} loading="lazy" decoding="async" className="aspect-[3/4] h-auto w-[44vw] rounded-2xl object-cover sm:w-[30vw] lg:w-[22vw]" />)}
        </motion.div>
      ))}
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
            <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)} className="flex min-h-16 w-full items-center justify-between gap-6 py-4 text-left text-lg font-bold text-white transition-colors hover:text-red-400 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-500">
              {f.q}<ChevronDown size={20} className={`shrink-0 text-red-500 transition-transform duration-300 ${open === i ? 'rotate-180' : ''}`} aria-hidden />
            </button>
          </h3>
          <AnimatePresence initial={false}>
            {open === i && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: EASE }} className="overflow-hidden">
                <p className="max-w-2xl pb-6 text-base leading-relaxed text-zinc-300">{f.a}</p>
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
  const [lead, setLead] = useState(false);
  const [pastHero, setPastHero] = useState(false);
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
  useEffect(() => {
    const check = () => { const e = heroRef.current; if (e) setPastHero(e.getBoundingClientRect().bottom < window.innerHeight * 0.6); };
    check(); window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, []);

  // Розклад і ціна з адмінки; якщо там для тренера порожньо, лишаються запасні
  const { groups, price } = useMemo(() => {
    const rows = (Array.isArray(init?.schedule) ? init.schedule : []).filter((x: any) => c.match.test(x?.coach_name || '')
      && !(c.id === 'ihor' && x.start_time === '17:20')); // цю групу закрито, у розкладі адмінки вона ще є
    if (!rows.length) return { groups: c.groups, price: c.price };
    const list: CoachGroup[] = rows
      .sort((a: any, b: any) => Number(/Вт/.test(a.day_of_week)) - Number(/Вт/.test(b.day_of_week)) || String(a.start_time).localeCompare(b.start_time))
      .map((x: any) => ({ name: nice(String(x.group_name)), days: x.day_of_week, time: `${x.start_time}–${x.end_time}` }));
    return { groups: list, price: String(rows[0].price || c.price) };
  }, [init, c]);

  const ask = (cta: string) => { trackLeadIntent(cta, `coach_${c.id}`); setLead(true); };
  const others = COACH_PAGES.filter((x) => x.id !== c.id);
  const [first, last] = c.name.split(' ');

  return (
    <div className="min-h-screen overflow-x-clip bg-black font-sans text-zinc-100 antialiased selection:bg-red-600 selection:text-white">
      <SEO title={seo.title} description={seo.description} keywords={seo.keywords} image={seo.image} imageAlt={seo.imageAlt} url={`${SITE_URL}${c.path}`} jsonLd={clubGraph(coachGraph(c))} />
      <motion.div aria-hidden style={{ scaleX: progress }} className="fixed left-0 right-0 top-0 z-[60] h-[2px] origin-left bg-gradient-to-r from-red-700 via-red-500 to-red-700" />
      <Navbar />

      <section ref={heroRef as any} className="relative overflow-hidden pb-20 pt-28 md:pt-32 lg:flex lg:min-h-[100svh] lg:items-center">
        <motion.div style={reduce ? undefined : { y: heroY }} className="absolute inset-0 z-0" aria-hidden>
          <div className="absolute -left-40 top-1/3 h-[520px] w-[520px] rounded-full bg-red-700/20 blur-[160px]" />
          <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'linear-gradient(to right, rgba(255,255,255,.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.6) 1px, transparent 1px)', backgroundSize: '96px 96px', maskImage: 'radial-gradient(ellipse at 30% 40%, black 0%, transparent 70%)', WebkitMaskImage: 'radial-gradient(ellipse at 30% 40%, black 0%, transparent 70%)' }} />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black to-transparent" />
        </motion.div>
        <div className={`${CONTAINER} relative z-10`}>
          <nav aria-label="Шлях" className="mb-6 text-sm text-zinc-400"><a href="/" className="inline-flex min-h-11 items-center underline decoration-white/25 underline-offset-4 hover:text-white">Карате в Києві</a> / <a href="/#coach" className="inline-flex min-h-11 items-center underline decoration-white/25 underline-offset-4 hover:text-white">Тренери</a></nav>
          <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
            <div className="min-w-0">
              <Reveal immediate y={18}>
                <h1 className="mb-6">
                  <span className="mb-4 block text-xl font-bold leading-snug text-red-500 sm:text-2xl">{c.headline}</span>
                  <span className="block text-[clamp(1.85rem,9vw,4rem)] lg:text-[clamp(3rem,4.7vw,4.3rem)] font-black uppercase leading-[0.98] tracking-tight">{first}<br />{last}</span>
                </h1>
              </Reveal>
              <Belt dan={c.dan} reduce={reduce} />
              <Reveal immediate delay={0.12}><p className="mb-9 max-w-xl text-lg leading-relaxed text-zinc-300 md:text-xl">{c.lead}</p></Reveal>
              <Reveal immediate delay={0.2}>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button onClick={() => ask('Hero CTA')}>{c.cta}</Button>
                  <a href={tel(c.phone)} className="inline-flex h-14 items-center justify-center gap-2.5 rounded-2xl border border-white/15 bg-white/[0.03] px-7 text-base font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:border-white/35 hover:bg-white/[0.08]"><Phone size={18} className="text-red-500" aria-hidden />{c.phone}</a>
                </div>
                {c.phoneOwner && <p className="mt-3 text-sm text-zinc-400">Відповідає {c.phoneOwner}</p>}
              </Reveal>
            </div>
            <Portrait c={c} reduce={reduce} />
          </div>
        </div>
      </section>

      <Divider />
      <section id="pro-trenera" className={`${SECTION_Y} bg-zinc-950`}>
        <div className={`${CONTAINER} grid gap-14 lg:grid-cols-2 lg:gap-20`}>
          <div>
            <Reveal><h2 className={H2}>{c.id === 'yeva' ? 'Про тренерку' : 'Про тренера'}</h2></Reveal>
            {c.about.map((t, i) => <Reveal key={t} delay={0.08 + i * 0.08}><p className="mt-6 max-w-xl text-lg leading-relaxed text-zinc-300">{t}</p></Reveal>)}
            {c.quote && (
              <Reveal delay={0.2}>
                <figure className="mt-10 border-l-2 border-red-600 pl-6">
                  <Quote size={22} className="mb-3 text-red-600" aria-hidden />
                  <blockquote className="max-w-lg text-xl font-semibold leading-snug text-white">{c.quote}</blockquote>
                </figure>
              </Reveal>
            )}
          </div>
          <ul className="self-center">
            {c.facts.map((f, i) => (
              <motion.li key={f} className="relative flex items-center gap-5 py-5 text-lg font-bold text-white md:text-xl" initial={reduce ? false : { opacity: 0, x: 40 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, delay: i * 0.09, ease: EASE }}>
                <Medal size={24} className="shrink-0 text-[#e9bd55]" aria-hidden />{f}
                <motion.span aria-hidden className="absolute inset-x-0 bottom-0 h-px origin-left bg-white/15" initial={reduce ? false : { scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.8, delay: 0.1 + i * 0.09, ease: EASE }} />
              </motion.li>
            ))}
          </ul>
        </div>
      </section>

      {c.wide && <Wide w={c.wide} reduce={reduce} />}
      {c.shots && (
        <section id="uchni" className={`${SECTION_Y} bg-zinc-950`}>
          <div className={CONTAINER}>
            <Reveal><h2 className={`${H2} mb-12`}>{c.shotsTitle}</h2></Reveal>
            <div className="-mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-4 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden">
              {c.shots.map((s, i) => (
                <Reveal key={s.src} delay={i * 0.12} className="w-[78vw] max-w-[340px] shrink-0 snap-center md:w-auto md:max-w-none">
                  <figure className="group">
                    <div className="aspect-[4/5] overflow-hidden rounded-[28px] border border-white/10 bg-black"><img src={s.src} alt={s.alt} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105" style={{ objectPosition: s.position || '50% 50%' }} /></div>
                    <figcaption className="pt-5"><span className="block text-xl font-black text-white">{s.title}</span><span className="mt-1 block text-base leading-relaxed text-zinc-300">{s.text}</span></figcaption>
                  </figure>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {c.reel && <Reel items={c.reel} reduce={reduce} />}

      <Divider />
      <section id="hrupy" className={`${SECTION_Y} overflow-x-clip bg-black`}>
        <div className={CONTAINER}>
          <div className="mb-12 grid items-end gap-8 md:mb-16 lg:grid-cols-[1.2fr_0.8fr]">
            <Reveal><h2 className={H2}>Групи <Mark>і ціна</Mark></h2></Reveal>
            <Reveal delay={0.1}>
              {price
                ? <p className="text-5xl font-black tracking-tight text-white md:text-6xl">{price} <span className="text-2xl text-zinc-400">грн на місяць</span></p>
                : <p className="text-3xl font-black tracking-tight text-white">Ціна телефоном</p>}
              <p className="mt-3 max-w-md text-base leading-relaxed text-zinc-300">{c.priceNote}{c.free && <> <b className="text-white">Перше дитяче тренування безкоштовне.</b></>}</p>
            </Reveal>
          </div>
          <ul className="space-y-3">
            {groups.map((g, i) => (
              <motion.li key={g.name + g.days + g.time} className="group grid items-center gap-x-8 gap-y-4 rounded-2xl border border-white/10 bg-zinc-900/40 p-5 transition-colors duration-300 hover:border-red-600/60 hover:bg-zinc-900 md:grid-cols-[1fr_auto_170px] md:px-8 md:py-6" initial={reduce ? false : { opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-50px' }} transition={{ duration: 0.55, delay: i * 0.07, ease: EASE }}>
                <h3 className="text-lg font-bold text-white md:text-xl">{g.name}</h3>
                <Week days={g.days} reduce={reduce} />
                <p className={g.time ? 'text-2xl font-black tabular-nums text-white md:text-right' : 'text-base text-zinc-300 md:text-right'}>{g.time || g.note}</p>
              </motion.li>
            ))}
          </ul>
          {c.groupsNote && <Reveal><p className="mt-6 text-base text-zinc-300">{c.groupsNote}</p></Reveal>}
          <Reveal className="mt-10"><Button onClick={() => ask('Groups CTA')}>{c.cta}</Button></Reveal>
        </div>
      </section>

      <Divider />
      <section id="de" className={`${SECTION_Y} relative overflow-hidden bg-zinc-950`}>
        <div className={`${CONTAINER} grid items-center gap-14 lg:grid-cols-2 lg:gap-20`}>
          <div>
            <Reveal><h2 className={H2}>Де тренує</h2></Reveal>
            <Reveal delay={0.08}>
              <h3 className="mt-8 text-2xl font-black text-white">{c.place.title}</h3>
              <p className="mt-2 text-xl text-white">{c.place.address}</p>
              <p className="mt-1 text-lg text-zinc-400">{c.place.district}</p>
              {c.place.lines.map((l) => <p key={l} className="mt-4 max-w-xl text-lg leading-relaxed text-zinc-300">{l}</p>)}
              <p className="mt-4 max-w-xl text-lg leading-relaxed text-zinc-300">{c.near}</p>
            </Reveal>
            <Reveal delay={0.16} className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-3">
              <a href={c.place.map} target="_blank" rel="noopener noreferrer" className="inline-flex h-14 items-center gap-2.5 rounded-2xl border border-white/15 bg-white/[0.03] px-7 text-base font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:border-white/35 hover:bg-white/[0.08]"><MapPin size={18} className="text-red-500" aria-hidden />Прокласти маршрут</a>
              {c.place.hall && <a href={c.place.hall.href} className="inline-flex min-h-11 items-center gap-1.5 text-base text-zinc-300 underline decoration-red-600 underline-offset-4 hover:text-white">{c.place.hall.text}</a>}
            </Reveal>
          </div>
          {c.place.photo && (
            <Reveal delay={0.1} className="relative">
              <div className="overflow-hidden rounded-[28px] border border-white/10 bg-black"><img src={c.place.photo.src} alt={c.place.photo.alt} width={c.place.photo.size[0]} height={c.place.photo.size[1]} loading="lazy" decoding="async" className="block h-auto w-full" /></div>
              <p className="absolute bottom-5 left-5 inline-flex items-center gap-2 rounded-full bg-black/75 px-4 py-2 text-base font-bold text-white backdrop-blur"><MapPin size={18} className="text-red-500" aria-hidden />{c.area}</p>
            </Reveal>
          )}
          {!c.place.photo && <div className="relative mx-auto aspect-square w-full max-w-[420px]" aria-hidden>
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="absolute inset-0 m-auto rounded-full border border-red-600/60" style={{ width: '34%', height: '34%' }} initial={{ scale: 1, opacity: 0 }} animate={reduce ? { scale: 1 + i * 0.9, opacity: 0.35 } : { scale: [1, 2.9], opacity: [0.7, 0] }} transition={reduce ? { duration: 0 } : { duration: 3.6, delay: i * 1.2, repeat: Infinity, ease: 'easeOut' }} />
            ))}
            <motion.div className="absolute inset-0 m-auto flex h-[34%] w-[34%] items-center justify-center rounded-full bg-red-600 shadow-[0_0_70px_rgba(225,1,9,0.55)]" initial={reduce ? false : { y: -120, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 170, damping: 13 }}>
              <img src="/kuma/patch.png" alt="" width={96} height={96} loading="lazy" className="h-[68%] w-[68%] rounded-full object-contain" />
            </motion.div>
            <p className="absolute inset-x-0 bottom-[10%] text-center text-2xl font-black text-white">{c.area}</p>
          </div>}
        </div>
      </section>

      <Divider />
      <section id="pytannia" className={`${SECTION_Y} bg-black`}>
        <div className={`${CONTAINER} grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20`}>
          <div>
            <Reveal><h2 className={H2}>Питання батьків</h2></Reveal>
            <Reveal delay={0.1}>
              <p className="mt-8 text-base font-bold text-white">Почитати ще</p>
              <ul className="mt-2">{c.links.map((l) => <li key={l.href}><a href={l.href} className="inline-flex min-h-11 items-center text-base text-zinc-300 underline decoration-white/25 underline-offset-4 hover:text-white">{l.text}</a></li>)}</ul>
            </Reveal>
          </div>
          <Reveal delay={0.08}><Faq items={c.faq} /></Reveal>
        </div>
      </section>

      {c.closing && (
        <section className="relative overflow-hidden bg-black lg:flex lg:min-h-[78svh] lg:items-center">
          <motion.img src={c.closing.src} alt={c.closing.alt} width={c.closing.size[0]} height={c.closing.size[1]} loading="lazy" decoding="async" initial={reduce ? false : { scale: 1.12 }} whileInView={{ scale: 1 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 1.6, ease: EASE }} className="block h-[62vw] max-h-[560px] w-full object-cover object-[78%_40%] lg:absolute lg:inset-y-0 lg:left-auto lg:right-0 lg:h-full lg:max-h-none lg:w-[84%] lg:object-[50%_38%]" />
          <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-black from-16% via-black/40 via-38% to-transparent to-55% lg:block" aria-hidden />
          <div className={`${CONTAINER} relative pb-20 pt-10 lg:py-28`}>
            <Reveal>
              <h2 className={H2}>Приходьте<br />познайомитись</h2>
              <p className="mb-9 mt-6 max-w-sm text-lg leading-relaxed text-zinc-200">{c.closing.text}</p>
              <Button onClick={() => ask('Closing CTA')}>{c.cta}</Button>
            </Reveal>
          </div>
        </section>
      )}

      <Divider />
      <section id="inshi-trenery" className={`${SECTION_Y} bg-zinc-950`}>
        <div className={CONTAINER}>
          <Reveal><h2 className={`${H2} mb-12`}>Інші тренери клубу</h2></Reveal>
          <div className="grid gap-6 md:grid-cols-2">
            {others.map((o, i) => (
              <Reveal key={o.id} delay={i * 0.1} className="h-full">
                <a href={o.path} className={`${CARD} group flex h-full items-stretch overflow-hidden transition-colors duration-300 hover:border-red-600/60`}>
                  <span className="relative block min-h-48 w-32 shrink-0 overflow-hidden bg-black sm:w-44"><img src={o.photo} alt={o.photoAlt} width={o.photoSize[0]} height={o.photoSize[1]} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1200ms] group-hover:scale-105" style={{ objectPosition: o.photoPosition }} /></span>
                  <span className="flex flex-1 flex-col justify-center p-6">
                    <span className={H3}>{o.name}</span>
                    <span className="mt-2 text-base text-zinc-300">{o.headline}</span>
                    <span className="mt-4 inline-flex items-center gap-1 text-base font-bold text-red-500">Сторінка {o.id === 'yeva' ? 'тренерки' : 'тренера'}<ChevronRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden /></span>
                  </span>
                </a>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <footer className={`border-t ${HAIRLINE} bg-black pb-28 pt-12 md:pb-12`}>
        <div className={`${CONTAINER} flex flex-col items-center justify-between gap-7 md:flex-row`}>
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

      <div className="fixed inset-x-4 bottom-4 z-50 md:hidden">
        <motion.button type="button" initial={false} animate={{ y: pastHero ? 0 : 120, opacity: pastHero ? 1 : 0 }} transition={{ duration: 0.45, ease: EASE }} aria-hidden={!pastHero} tabIndex={pastHero ? 0 : -1} onClick={() => ask('Sticky CTA')} className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-b from-[#D10000] to-[#A80000] text-base font-bold text-white shadow-[0_16px_40px_-10px_rgba(209,0,0,0.8)]"><Send size={17} aria-hidden />{c.cta}</motion.button>
      </div>

      <QuickLeadModal open={lead} onClose={() => setLead(false)} source={`coach_${c.id}`} locations={[{ id: c.id, name: `${c.area}, ${c.place.address}`, address: c.place.address }]} ageGroups={c.ages} title={c.leadTitle} subtitle={c.leadText} />
    </div>
  );
}
