import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CreditCard, HandCoins } from 'lucide-react';
import { DOGI_BELTS, DOGI_BELT_PRICE, DOGI_LINES, cleanDogiName, type DogiExtras, type DogiLine } from '../../api/_shared/dogi';
import { GEAR, GEAR_IDS, GEAR_PRICES, gearPick, goodsItems, merchQuote, SHOP_CATEGORIES, type GearId, type GearLine, type GearPrices, type GoodsLine, type ShopCategory } from '../../api/_shared/gear';
import { grossUp } from '../../api/_shared/card-fee';
import SEO from '../components/SEO';
import { PAGE_SEO, SITE_URL } from '../lib/seoPages';
import { clubGraph, faqPage } from '../lib/structuredData';
import { beltProduct, dogiProduct, GEAR_FAQ, gearProducts, MERCH_FAQ } from './merchSeo';
import { catalog, CategoryTable, CategoryTabs, SoonSection } from './Catalog';
import { FighterMap, type Spot } from './FighterMap';
import { DogiSheet, EXAMPLE, GearSheet, GoodsSheet, type DogiPick } from './Sheets';
import { SOON, SPINS } from './soon';
import { SpinView } from './SpinView';
import { PinView } from './PinView';
import type { PinId } from './pin3d';
import { goBack } from '../lib/appMode';
import { isNative, openPayment } from '../native/bridge';
import { formatUah, type ShopProduct } from '../shop/shopApi';
import { BoySpin, type BoyLook } from './BoySpin';


const field = 'w-full min-h-12 rounded-lg border border-white/35 bg-black px-4 text-base text-white outline-none placeholder:text-zinc-400 focus:border-white';
const legend = 'mb-3 text-base font-semibold text-white';
const cap = 'mb-1.5 block text-sm font-medium text-zinc-300';
const chip = (on: boolean) =>
  `min-h-11 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
    on ? 'border-white bg-white text-black' : 'border-white/35 text-zinc-100 hover:border-white'
  }`;

/** Сцена на телефоні вантажиться, коли до неї доскролили. */
const Near = ({ children, className }: { children: React.ReactNode; className: string }) => {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); o.disconnect(); } }, { rootMargin: '500px' });
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  return <div ref={box} className={`${className} min-h-[64svh]`}>{on && children}</div>;
};

/** gearFirst: сторінка захисту, той самий магазин, але рукавички й щитки стоять першими. */
export const MerchPage = ({ gearFirst = false }: { gearFirst?: boolean }) => {
  const navigate = useNavigate();
  const [dogi, setDogi] = useState<DogiPick | null>(null);
  const [draftName, setDraftName] = useState('');
  const [pay, setPay] = useState<'online' | 'club'>('online');
  const [gear, setGear] = useState<GearLine[]>([]);
  const [open, setOpen] = useState<GearId | null>(null);
  const [openDogi, setOpenDogi] = useState<DogiLine | null>(null);
  const [info, setInfo] = useState<{ gear?: GearPrices; gearOff?: string[]; extras: DogiExtras; feePercent: number; card: boolean; coaches?: { id: number; name: string }[] } | null>(null);
  const [look, setLook] = useState<{ id: BoyLook; n: number } | null>(null);
  const [person, setPerson] = useState(() => {
    try { return localStorage.getItem('parent_name') || ''; } catch { return ''; }
  });
  const [phone, setPhone] = useState('');
  const [delivery, setDelivery] = useState<'pickup' | 'nova_poshta'>('pickup');
  const [npCity, setNpCity] = useState('');
  const [npBranch, setNpBranch] = useState('');
  const [comment, setComment] = useState('');
  const [coach, setCoach] = useState<number | null>(null); // 0: ще не займається або не знає
  const [website, setWebsite] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [goods, setGoods] = useState<ShopProduct[]>([]);
  const [cart, setCart] = useState<GoodsLine[]>([]);
  const [openGoods, setOpenGoods] = useState<ShopProduct | null>(null);
  const [pin, setPin] = useState<PinId>('pin-kuma');
  // розділ, який зараз на екрані: від нього залежить сцена ліворуч
  const [cat, setCat] = useState<ShopCategory>(gearFirst ? 'kit' : 'dogi');
  const [wide, setWide] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)'), on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    fetch('/api/shop/dogi').then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setInfo).catch(() => {});
    fetch('/api/shop/products').then((r) => (r.ok ? r.json() : [])).then((d) => setGoods(Array.isArray(d) ? d : d.products ?? [])).catch(() => {});
  }, []);

  const coaches = info?.coaches ?? [], off = info?.gearOff ?? [];
  const extras = info?.extras ?? { patch: null, name: null };
  const name = cleanDogiName(dogi?.nameRaw);
  const prices = info?.gear ?? GEAR_PRICES;
  // шеврон клубу є на кожному доґі
  const quote = useMemo(() => merchQuote(dogi && { ...dogi, patch: true, name }, gear, extras, prices, goodsItems(cart, goods) ?? []), [dogi, name, extras, gear, prices, cart, goods]);
  const ready = !!dogi || gear.length > 0 || cart.length > 0;
  const online = pay === 'online' && !!info?.card;
  const bill = grossUp(quote.base, online ? info!.feePercent : 0);
  const show = (id: BoyLook) => setLook((x) => ({ id, n: (x?.n ?? 0) + 1 }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!ready) {
      setError('Обери товар');
      return;
    }
    if (coaches.length && coach === null) {
      setError('Обери тренера');
      coachBox.current?.scrollIntoView({ block: 'center' });
      return;
    }
    setSending(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      try {
        const token = localStorage.getItem('parent_token');
        if (token) headers.Authorization = `Bearer ${token}`;
      } catch { /* гість */ }
      const res = await fetch('/api/shop/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({ kind: 'dogi', line: dogi?.line, size: dogi?.size, qty: dogi?.qty, belt: dogi?.belt, patch: true, nameText: name, gear, goods: cart, pay: online ? 'online' : 'club', name: person, phone, delivery, npCity, npBranch, comment, coachId: coach || undefined, website, app: isNative() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Не вдалося оформити замовлення');
      if (data.pageUrl) {
        await openPayment(data.pageUrl);
        if (!isNative()) return;
      }
      navigate(`/shop/order/${encodeURIComponent(data.reference)}`);
    } catch (err: any) {
      setError(err.message || 'Не вдалося оформити замовлення');
      setSending(false);
    }
  };

  // нижня панель на телефоні: ціна й наступний крок завжди під рукою, біля самої кнопки замовлення ховається
  const order = useRef<HTMLDivElement>(null), total = useRef<HTMLElement>(null);
  const coachBox = useRef<HTMLFieldSetElement>(null);
  const [atTotal, setAtTotal] = useState(false);
  useEffect(() => {
    setAtTotal(false);
    if (!total.current) return;
    const o = new IntersectionObserver(([x]) => setAtTotal(x.isIntersecting || x.boundingClientRect.top < 0));
    o.observe(total.current);
    return () => o.disconnect();
  }, [ready]);
  const go = (to: React.RefObject<HTMLElement | null>) => to.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  const showDogi = (l: DogiLine) => { setDraftName(cleanDogiName(dogi?.nameRaw)); setOpenDogi(l); };
  const onSpot = (id: Spot) => (id === 'dogi' ? showDogi(dogi?.line ?? 'child') : setOpen(id));
  const toOrder = (now: boolean) => { setError(''); if (now) setTimeout(() => go(order), 80); };
  const saveGear = (item: GearLine, now: boolean) => {
    setGear((list) => [...list.filter((x) => x.id !== item.id), item].sort((a, b) => GEAR_IDS.indexOf(a.id) - GEAR_IDS.indexOf(b.id)));
    setOpen(null); toOrder(now);
  };
  const closeDogi = () => { setOpenDogi(null); setLook(null); };
  const line = (id: GearId) => gear.find((x) => x.id === id);
  const gearNote = (id: GearId) => { const g = line(id); return g ? `${gearPick(g)}${g.qty > 1 ? ` × ${g.qty}` : ''}, додано` : formatUah(prices[id]); };
  const belt = dogi?.belt ? DOGI_BELTS.find((b) => b.id === dogi.belt)!.title.toLowerCase() : null;
  const from = Math.min(...DOGI_LINES.child.sizes.map((s) => s.price));
  const saveGoods = (item: GoodsLine, now: boolean) => { setCart((l) => [...l.filter((x) => x.id !== item.id), item]); setOpenGoods(null); toOrder(now); };
  const cats = catalog({ dogi, gear, cart, prices, off, goods, onDogi: showDogi, onGear: setOpen, onGoods: setOpenGoods });
  if (gearFirst) cats.sort((a, b) => Number(b.id === 'kit') - Number(a.id === 'kit'));
  const ids = cats.map((c) => c.id).join();
  const toCat = (id: ShopCategory, smooth = true) => {
    document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto', block: 'start' });
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#${id}`);
  };
  useEffect(() => {
    const spy = () => {
      const line = window.innerHeight * 0.42;
      let now = ids.split(',')[0] as ShopCategory;
      for (const id of ids.split(',') as ShopCategory[]) { const e = document.getElementById(`sec-${id}`); if (e && e.getBoundingClientRect().top < line) now = id; }
      setCat(now);
    };
    spy();
    window.addEventListener('scroll', spy, { passive: true });
    return () => window.removeEventListener('scroll', spy);
  }, [ids]);
  // посилання /merch#kit відкриває одразу потрібний розділ
  useEffect(() => {
    const id = SHOP_CATEGORIES.find((c) => window.location.hash === `#${c.id}`)?.id;
    if (id) setTimeout(() => toCat(id, false), 60);
  }, []);

  const pins = SOON.filter((x) => x.cat === 'pins');
  /** Сцена розділу: доґі, костюм і футболка крутяться, піни живі 3D, екіпіровка на бійці. */
  const stage = (id: ShopCategory) => {
    if (id === 'dogi') return <BoySpin name={(openDogi ? draftName : name) || EXAMPLE} look={look} />;
    if (id === 'pins') { const p = pins.find((x) => x.id === pin)!; return <PinView id={pin} alt={p.alt} pins={pins.map((x) => ({ id: x.id as PinId, short: x.short }))} onPick={setPin} />; }
    if (id === 'form' || id === 'tshirts') return <SpinView s={SPINS[id === 'form' ? 'kostium' : 'futbolka']} />;
    if (id !== 'kit') return null;
    return (
      <FighterMap near={open} onPick={onSpot} hide={off} picked={{ dogi: !!dogi, belt: !!belt || !!line('belt'), gloves: !!line('gloves'), shins: !!line('shins') }}
        notes={{ dogi: dogi ? `розмір ${dogi.size}` : `від ${formatUah(from)}`, belt: belt ?? (line('belt') ? gearNote('belt') : formatUah(DOGI_BELT_PRICE)), gloves: gearNote('gloves'), shins: gearNote('shins') }} />
    );
  };
  const big: ShopCategory = openDogi ? 'dogi' : open ? 'kit' : cat;

  const path = gearFirst ? '/zakhyst-dlia-karate' : '/merch';
  const seo = PAGE_SEO[path], faq = gearFirst ? GEAR_FAQ : MERCH_FAQ;
  return (
    <div className="min-h-screen bg-black text-white">
      <SEO title={seo.title} description={seo.description} keywords={seo.keywords} image={seo.image} imageAlt={seo.imageAlt} url={`${SITE_URL}${path}`}
        jsonLd={clubGraph([...(gearFirst ? gearProducts() : [dogiProduct(), beltProduct()]), faqPage(faq)])} />

      <header className="sticky top-0 z-30 border-b border-white/10 bg-black" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-3 px-4 lg:px-8">
          <button onClick={() => goBack(navigate)} aria-label="Назад" className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><ArrowLeft size={22} /></button>
          <Link to="/" aria-label="Black Bear Dojo, на головну" className="flex min-h-11 items-center gap-3 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
            <img src="/bbd-emblem.svg" alt="" width={40} height={40} />
            <span className="font-brand text-xl font-semibold">Black Bear Dojo</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(460px,1fr)]">
        {wide && <div className="lg:sticky lg:top-16 lg:self-start"><div key={stage(big) ? big : 'kit'} className="transition-opacity duration-500 starting:opacity-0">{stage(big) ?? stage('kit')}</div></div>}

        <form onSubmit={submit} className="flex flex-col gap-6 px-4 pb-32 lg:gap-9 lg:border-l lg:border-white/10 lg:px-10 lg:pb-16">
          <div className="pt-6 lg:pt-10">
            <h1 className={`font-brand font-semibold leading-none ${gearFirst ? 'text-4xl sm:text-5xl' : 'text-5xl sm:text-6xl'}`}>{gearFirst ? 'Захист для карате дитячий' : 'Мерч'}</h1>
            <p className="mt-3 text-lg leading-snug text-zinc-300">{gearFirst ? 'Рукавички, щитки, шоломи й нагрудники для кіокушинкай' : 'Кімоно для карате, клубна форма, футболки, піни й екіпіровка'}</p>
          </div>
          <CategoryTabs list={cats} active={cat} onPick={toCat} />
          <div className="flex flex-col gap-14">
            {cats.map((c) => {
              const view = !wide && <Near className="-mx-4 mt-3">{stage(c.id)}</Near>;
              return c.soon.length ? <SoonSection key={c.id} c={c} active={pin} onPick={(id) => { setPin(id as PinId); if (!wide) toCat('pins'); }}>{view}</SoonSection> : <CategoryTable key={c.id} c={c}>{c.id !== 'other' && view}</CategoryTable>;
            })}
          </div>

          {ready && <div ref={order} className="flex scroll-mt-36 lg:scroll-mt-56 flex-col gap-9 border-t border-white/20 pt-8">
          <h2 className="font-brand text-3xl font-semibold leading-tight">Замовлення</h2>

          {coaches.length > 0 && (
            <fieldset ref={coachBox} aria-invalid={error === 'Обери тренера'}>
              <legend className={legend}>Тренер</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {[...coaches, { id: 0, name: 'Ще не займаюсь у клубі' }].map((c) => (
                  <button key={c.id} type="button" aria-pressed={coach === c.id} onClick={() => { setCoach(c.id); setError(''); }} className={`${chip(coach === c.id)} py-2 text-left`}>{c.name}</button>
                ))}
              </div>
              <p className={`mt-2 text-sm ${error === 'Обери тренера' ? 'text-red-400' : 'text-zinc-400'}`}>{error === 'Обери тренера' ? 'Обери, у кого займається той, для кого замовлення.' : 'У кого займається той, для кого замовлення.'}</p>
            </fieldset>
          )}

          <fieldset className="space-y-3">
            <legend className={legend}>Кому і куди</legend>
            <label className="block"><span className={cap}>Хто замовляє, імʼя і прізвище</span><input className={field} value={person} onChange={(e) => setPerson(e.target.value)} autoComplete="name" required minLength={2} maxLength={80} /></label>
            <label className="block"><span className={cap}>Телефон</span><input className={field} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" required maxLength={25} /></label>
            <input className="hidden" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} aria-hidden="true" />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={delivery === 'pickup'} onClick={() => setDelivery('pickup')} className={chip(delivery === 'pickup')}>Заберу в клубі</button>
              <button type="button" aria-pressed={delivery === 'nova_poshta'} onClick={() => setDelivery('nova_poshta')} className={chip(delivery === 'nova_poshta')}>Нова пошта</button>
            </div>
            {delivery === 'nova_poshta' && (
              <>
                <label className="block"><span className={cap}>Місто</span><input className={field} value={npCity} onChange={(e) => setNpCity(e.target.value)} required maxLength={80} /></label>
                <label className="block"><span className={cap}>Відділення або поштомат</span><input className={field} value={npBranch} onChange={(e) => setNpBranch(e.target.value)} required maxLength={120} /></label>
                <p className="text-sm text-zinc-400">Доставку оплачуєш на пошті за її тарифом.</p>
              </>
            )}
            <label className="block"><span className={cap}>Коментар, якщо треба</span><textarea className={`${field} resize-none py-3`} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} /></label>
          </fieldset>

          <fieldset>
            <legend className={legend}>Оплата</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {info?.card !== false && (
                  <button type="button" aria-pressed={pay === 'online'} onClick={() => setPay('online')} className={`${chip(pay === 'online')} flex min-h-14 items-center gap-3 text-left`}><CreditCard size={20} aria-hidden="true" />Карткою зараз</button>
                )}
                <button type="button" aria-pressed={pay === 'club' || info?.card === false} onClick={() => setPay('club')} className={`${chip(pay === 'club' || info?.card === false)} flex min-h-14 items-center gap-3 text-left`}><HandCoins size={20} aria-hidden="true" />У клубі, без комісії</button>
              </div>
          </fieldset>

          <section ref={total} aria-live="polite" className="border-t border-white/20 pt-6">
            {quote.ok ? (
              <dl className="space-y-2.5 text-base">
                {quote.items.map((i) => (
                  <div key={i.label} className="flex justify-between gap-6">
                    <dt className="text-zinc-300">{i.label}</dt>
                    <dd className="shrink-0 tabular-nums">{i.sum === null ? 'назве тренер' : formatUah(i.sum)}</dd>
                  </div>
                ))}
                {bill.fee_uah > 0 && (
                  <div className="flex justify-between gap-6">
                    <dt className="text-zinc-300">Комісія банку {String(bill.percent).replace('.', ',')} %</dt>
                    <dd className="shrink-0 tabular-nums">{formatUah(bill.fee_uah)}</dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-6 border-t border-white/20 pt-4">
                  <dt className="text-lg font-semibold">{online ? 'До оплати зараз' : 'Разом'}</dt>
                  <dd className="font-brand text-3xl font-semibold tabular-nums">{formatUah(bill.total_uah)}</dd>
                </div>
              </dl>
            ) : null}
            {quote.ok && quote.open && <p className="mt-3 text-sm text-zinc-400">У суму ще не входить те, що назве тренер. Він зателефонує до початку роботи.</p>}
            {error && <p className="mt-4 text-base text-red-400" role="alert">{error}</p>}
            <button type="submit" disabled={sending} className="mt-6 flex min-h-14 w-full items-center justify-center rounded-lg bg-red-600 px-6 text-lg font-bold text-white transition-colors hover:bg-red-700 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {sending ? 'Оформлюємо' : online ? 'Замовити й оплатити' : 'Замовити'}
            </button>
          </section>
          </div>}
        </form>
      </main>

      {ready && !atTotal && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/20 bg-black px-4 pt-3 lg:hidden" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
          <div className="flex items-center justify-between gap-4">
            <p className="min-w-0 leading-tight">
              <span className="block truncate text-sm text-zinc-300">{[dogi && `Доґі ${dogi.size}`, ...gear.map((g) => GEAR[g.id].short), ...cart.map((x) => goods.find((g) => g.id === x.id)?.title)].filter(Boolean).join(', ')}</span>
              <span className="font-brand text-2xl font-semibold tabular-nums">{formatUah(quote.base)}</span>
            </p>
            <button type="button" onClick={() => go(order)} className="flex min-h-12 shrink-0 items-center justify-center rounded-lg bg-red-600 px-6 text-base font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Оформити</button>
          </div>
        </div>
      )}

      {open && <GearSheet key={open} id={open} line={gear.find((g) => g.id === open)} prices={prices} onSave={saveGear} onRemove={() => { setGear((l) => l.filter((g) => g.id !== open)); setOpen(null); }} onClose={() => setOpen(null)} />}

      {openGoods && <GoodsSheet key={openGoods.id} g={openGoods} line={cart.find((x) => x.id === openGoods.id)} onSave={saveGoods} onRemove={() => { setCart((l) => l.filter((x) => x.id !== openGoods.id)); setOpenGoods(null); }} onClose={() => setOpenGoods(null)} />}

      {openDogi && <DogiSheet key={openDogi} start={dogi ? { ...dogi, line: openDogi, size: dogi.line === openDogi ? dogi.size : '' } : { line: openDogi, size: '', belt: null, nameRaw: '', qty: 1 }} picked={dogi?.line === openDogi} extras={extras}
        onName={(n) => { setDraftName(n); if (look?.id !== 'name') show('name'); }} onSave={(d, now) => { setDogi(d); closeDogi(); toOrder(now); }} onRemove={() => { setDogi(null); closeDogi(); }} onClose={closeDogi} />}

      <section aria-labelledby="merch-faq" className="border-t border-white/10 px-4 pb-32 pt-14 lg:px-10 lg:pb-20">
        <div className="mx-auto max-w-[1000px]">
          <h2 id="merch-faq" className="font-brand text-3xl font-semibold">{gearFirst ? 'Як вибрати захист для карате' : 'Як вибрати кімоно для карате'}</h2>
          <dl className="mt-6">
            {faq.map((f) => (
              <div key={f.q} className="grid gap-x-10 gap-y-1 border-t border-white/15 py-4 sm:grid-cols-[2fr_3fr]">
                <dt className="font-semibold">{f.q}</dt>
                <dd className="text-zinc-300">{f.a}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 flex flex-wrap gap-x-6 text-base">
            {gearFirst ? <a className="flex min-h-11 items-center underline decoration-white/35 underline-offset-4 hover:text-red-400" href="/merch">Кімоно для карате</a>
              : <a className="flex min-h-11 items-center underline decoration-white/35 underline-offset-4 hover:text-red-400" href="/zakhyst-dlia-karate">Рукавички й щитки для карате</a>}
            <a className="flex min-h-11 items-center underline decoration-white/35 underline-offset-4 hover:text-red-400" href="/encyclopedia/poiasy">Порядок і кольори поясів</a>
            <a className="flex min-h-11 items-center underline decoration-white/35 underline-offset-4 hover:text-red-400" href="/encyclopedia/kata">Ката за поясами</a>
            <a className="flex min-h-11 items-center underline decoration-white/35 underline-offset-4 hover:text-red-400" href="/encyclopedia/tekhnika">Удари, блоки і стійки</a>
            <a className="flex min-h-11 items-center underline decoration-white/35 underline-offset-4 hover:text-red-400" href="/encyclopedia/pravyla-kumite">Правила куміте</a>
            <a className="flex min-h-11 items-center underline decoration-white/35 underline-offset-4 hover:text-red-400" href="/karate-shuliavka">Зал на Шулявці</a>
            <a className="flex min-h-11 items-center underline decoration-white/35 underline-offset-4 hover:text-red-400" href="/karate-syrets">Зал на Сирці</a>
          </p>
        </div>
      </section>
    </div>
  );
};

export default MerchPage;
