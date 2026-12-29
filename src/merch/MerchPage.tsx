import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CreditCard, HandCoins, Minus, Plus } from 'lucide-react';
import { DOGI_BELTS, DOGI_BELT_PRICE, DOGI_LINES, cleanDogiName, latinName, type DogiExtras, type DogiLine } from '../../api/_shared/dogi';
import { GEAR, GEAR_IDS, GEAR_PRICES, merchQuote, type GearId, type GearLine, type GearPrices } from '../../api/_shared/gear';
import { grossUp } from '../../api/_shared/card-fee';
import SEO from '../components/SEO';
import { PAGE_SEO, SITE_URL } from '../lib/seoPages';
import { clubGraph, faqPage } from '../lib/structuredData';
import { dogiProduct, GEAR_FAQ, gearProducts, MERCH_FAQ } from './merchSeo';
import { FighterMap, GearSheet, type Spot } from './FighterMap';
import { goBack } from '../lib/appMode';
import { isNative, openPayment } from '../native/bridge';
import { formatUah, type ShopProduct } from '../shop/shopApi';
import { BoySpin, NamePreview, type BoyLook } from './BoySpin';


const field = 'w-full min-h-12 rounded-lg border border-white/35 bg-black px-4 text-base text-white outline-none placeholder:text-zinc-400 focus:border-white';
const legend = 'mb-3 text-base font-semibold text-white';
const cap = 'mb-1.5 block text-sm font-medium text-zinc-300';
const EXAMPLE = 'NAZARENKO TARAS';
const chip = (on: boolean) =>
  `min-h-11 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
    on ? 'border-white bg-white text-black' : 'border-white/35 text-zinc-100 hover:border-white'
  }`;

/** gearFirst: сторінка захисту, той самий магазин, але рукавички й щитки стоять першими. */
export const MerchPage = ({ gearFirst = false }: { gearFirst?: boolean }) => {
  const navigate = useNavigate();
  const [line, setLine] = useState<DogiLine>('child');
  const [size, setSize] = useState('');
  const [belt, setBelt] = useState<string | null>(null);
  const patch = true; // клубний шеврон є на кожному доґі
  const [nameRaw, setNameRaw] = useState('');
  const [qty, setQty] = useState(1);
  const [pay, setPay] = useState<'online' | 'club'>('online');
  const [gear, setGear] = useState<GearLine[]>([]);
  const [open, setOpen] = useState<GearId | null>(null);
  const [spin, setSpin] = useState(false); // ліворуч: боєць із точками чи оберт доґі
  const [info, setInfo] = useState<{ gear?: GearPrices; extras: DogiExtras; feePercent: number; card: boolean; coaches?: { id: number; name: string }[] } | null>(null);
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

  useEffect(() => {
    fetch('/api/shop/dogi').then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setInfo).catch(() => {});
    fetch('/api/shop/products').then((r) => (r.ok ? r.json() : [])).then((d) => setGoods(Array.isArray(d) ? d : d.products ?? [])).catch(() => {});
  }, []);

  const def = DOGI_LINES[line], coaches = info?.coaches ?? [];
  const extras = info?.extras ?? { patch: null, name: null };
  const name = cleanDogiName(nameRaw);
  const prices = info?.gear ?? GEAR_PRICES;
  const quote = useMemo(() => merchQuote(size ? { line, size, qty, belt, patch, name } : null, gear, extras, prices), [line, size, qty, belt, patch, name, extras, gear, prices]);
  const ready = !!size || gear.length > 0;
  const online = pay === 'online' && !!info?.card;
  const bill = grossUp(quote.base, online ? info!.feePercent : 0);
  const from = Math.min(...def.sizes.map((s) => s.price));

  const pickLine = (l: DogiLine) => {
    setLine(l);
    if (!DOGI_LINES[l].sizes.some((s) => s.id === size)) setSize('');
  };
  const show = (id: BoyLook) => { setSpin(true); setLook((x) => ({ id, n: (x?.n ?? 0) + 1 })); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!ready) {
      setError('Обери розмір');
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
        body: JSON.stringify({ kind: 'dogi', line, size, qty, belt, patch, nameText: name, gear, pay: online ? 'online' : 'club', name: person, phone, delivery, npCity, npBranch, comment, coachId: coach || undefined, website, app: isNative() }),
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
  const pick = useRef<HTMLElement>(null), order = useRef<HTMLDivElement>(null), total = useRef<HTMLElement>(null), beltBox = useRef<HTMLFieldSetElement>(null), nameBox = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false); // дійшли до напису на куртці
  const coachBox = useRef<HTMLFieldSetElement>(null);
  const [atTotal, setAtTotal] = useState(false);
  useEffect(() => {
    setAtTotal(false);
    if (!total.current) return;
    const o = new IntersectionObserver(([x]) => setAtTotal(x.isIntersecting || x.boundingClientRect.top < 0));
    o.observe(total.current);
    return () => o.disconnect();
  }, [ready]);
  useEffect(() => {
    if (!nameBox.current) return;
    const o = new IntersectionObserver(([x]) => { if (x.isIntersecting) { setSeen(true); o.disconnect(); } }, { rootMargin: '0px 0px -120px 0px' });
    o.observe(nameBox.current);
    return () => o.disconnect();
  }, []);
  const go = (to: React.RefObject<HTMLElement | null>) => to.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  const gearBox = useRef<HTMLElement>(null);
  const next = () => go(!ready ? (gearFirst ? gearBox : pick) : seen || !size ? order : beltBox);
  const onSpot = (id: Spot) => { if (id === 'dogi') go(pick); else if (id === 'belt') go(beltBox); else setOpen(id); };
  const saveGear = (item: GearLine, toOrder: boolean) => {
    setGear((list) => [...list.filter((x) => x.id !== item.id), item].sort((a, b) => GEAR_IDS.indexOf(a.id) - GEAR_IDS.indexOf(b.id)));
    setOpen(null); setError('');
    if (toOrder) setTimeout(() => go(order), 80);
  };
  const gearNote = (id: GearId) => { const g = gear.find((x) => x.id === id); return g ? `${g.size}${g.qty > 1 ? ` × ${g.qty}` : ''}, додано` : formatUah(prices[id]); };

  const path = gearFirst ? '/zakhyst-dlia-karate' : '/merch';
  const seo = PAGE_SEO[path], faq = gearFirst ? GEAR_FAQ : MERCH_FAQ;
  return (
    <div className="min-h-screen bg-black text-white">
      <SEO title={seo.title} description={seo.description} keywords={seo.keywords} image={seo.image} imageAlt={seo.imageAlt} url={`${SITE_URL}${path}`}
        jsonLd={clubGraph([...(gearFirst ? gearProducts() : [dogiProduct()]), faqPage(faq)])} />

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
        <div className="lg:sticky lg:top-16 lg:self-start">
          <div className="relative">
            {spin ? <BoySpin name={name || EXAMPLE} look={look} /> : (
              <FighterMap near={open} onPick={onSpot} picked={{ dogi: !!size, belt: !!belt, gloves: gear.some((g) => g.id === 'gloves'), shins: gear.some((g) => g.id === 'shins') }}
                notes={{ dogi: size ? `розмір ${size}` : `від ${formatUah(from)}`, belt: belt ? DOGI_BELTS.find((b) => b.id === belt)!.title.toLowerCase() : formatUah(DOGI_BELT_PRICE), gloves: gearNote('gloves'), shins: gearNote('shins') }} />
            )}
            <div className="absolute left-3 top-3 z-10 grid grid-cols-1 gap-1.5 lg:left-6 lg:top-6">
              {([[false, 'Уся форма'], [true, 'Доґі 360°']] as const).map(([v, t]) => (
                <button key={t} type="button" aria-pressed={spin === v} onClick={() => { setSpin(v); if (!v) setLook(null); }} className={`min-h-11 rounded-lg border px-3 text-left text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${spin === v ? 'border-white bg-white text-black' : 'border-white/40 bg-black/70 text-white hover:border-white'}`}>{t}</button>
              ))}
            </div>
          </div>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-9 px-4 pb-32 pt-8 lg:border-l lg:border-white/10 lg:px-10 lg:pb-16 lg:pt-12">
          <h1 className="font-brand text-5xl font-semibold leading-none sm:text-6xl">{gearFirst ? <span className="block text-4xl sm:text-5xl">Захист для карате дитячий</span> : 'Мерч'}<span className="mt-3 block font-sans text-lg font-medium leading-snug text-zinc-300">{gearFirst ? 'Рукавички й щитки для кіокушинкай, білі, на зріст від 110 см' : 'Кімоно для карате кіокушинкай, рукавички й щитки'}</span></h1>

          <section ref={gearBox} aria-labelledby="zakhyst" className={`scroll-mt-20 ${gearFirst ? '' : 'order-1'}`}>
            <h2 id="zakhyst" className="font-brand text-2xl font-semibold sm:text-3xl">{gearFirst ? 'Рукавички й щитки' : 'Захист для карате, дитячий'}</h2>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {GEAR_IDS.map((id) => {
                const on = gear.some((g) => g.id === id);
                return (
                  <button key={id} type="button" onClick={() => setOpen(id)} className={`group overflow-hidden rounded-lg border text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${on ? 'border-white' : 'border-white/25 hover:border-white'}`}>
                    <img src={`/gear/${GEAR[id].photos[0]}-600.webp`} alt={GEAR[id].alt} width={600} height={600} loading={gearFirst ? 'eager' : 'lazy'} className="aspect-square w-full bg-white object-contain" />
                    <span className="block p-3">
                      <span className="block text-base font-semibold leading-snug">{GEAR[id].title}</span>
                      <span className="mt-1 block font-brand text-xl font-semibold tabular-nums">{formatUah(prices[id])}</span>
                      <span className={`mt-1 block text-sm ${on ? 'font-semibold text-white' : 'text-zinc-300 underline decoration-white/35 underline-offset-4 group-hover:text-white'}`}>{on ? gearNote(id) : 'Обрати розмір'}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section ref={pick} aria-labelledby="dogi" className="scroll-mt-20">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 id="dogi" className="font-brand text-2xl font-semibold sm:text-3xl">Доґі Шінкіокушинкай</h2>
              <p className="font-brand text-2xl font-semibold tabular-nums">від {formatUah(from)}</p>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2">
              {(Object.keys(DOGI_LINES) as DogiLine[]).map((l) => (
                <button key={l} type="button" aria-pressed={line === l} onClick={() => pickLine(l)} className={chip(line === l)}>{DOGI_LINES[l].short}</button>
              ))}
            </div>
            <table className="mt-5 w-full border-separate border-spacing-0 text-left text-base tabular-nums">
              <caption className="sr-only">Розміри й ціни, обхвати в сантиметрах</caption>
              <thead className="text-sm text-zinc-400"><tr>{[line === 'child' ? 'Зріст, см' : 'Зріст / розмір', 'Груди', 'Стегна', 'Ціна'].map((h) => <th key={h} scope="col" className="border-b border-white/20 py-2.5 pr-3 font-medium first:pl-3 last:text-right">{h}</th>)}</tr></thead>
              <tbody>
                {def.sizes.map((s) => {
                  const on = size === s.id, td = `border-b py-3 pr-3 first:pl-3 last:text-right ${on ? 'border-white' : 'border-white/10'}`;
                  return (
                    <tr key={s.id} onClick={() => { setSize(on ? '' : s.id); setError(''); }} className={`cursor-pointer ${on ? 'bg-white text-black' : 'hover:bg-white/10'}`}>
                      <td className={td}><button type="button" aria-pressed={on} className="font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current">{s.label}</button></td>
                      <td className={td}>{s.chest}</td><td className={td}>{s.hips}</td><td className={`${td} whitespace-nowrap font-semibold`}>{formatUah(s.price)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-3 text-sm text-zinc-400">Якщо зріст між розмірами, бери більший.</p>
          </section>

          <fieldset ref={beltBox} className="scroll-mt-20">
            <legend className={legend}>Пояс</legend>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={!belt} onClick={() => setBelt(null)} className={chip(!belt)}>Без пояса</button>
              <button type="button" aria-pressed={!!belt} onClick={() => setBelt(belt ?? 'white')} className={chip(!!belt)}>З поясом, +{formatUah(DOGI_BELT_PRICE)}</button>
            </div>
            {belt && (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {DOGI_BELTS.map((b) => (
                  <button key={b.id} type="button" aria-pressed={belt === b.id} onClick={() => setBelt(b.id)} className={`${chip(belt === b.id)} flex items-center gap-2.5 text-left`}>
                    <span aria-hidden="true" className="h-3.5 w-7 shrink-0 rounded-[2px] border border-black/25" style={{ background: b.color }} />
                    <span>{b.title}{b.note && <span className="block text-xs font-medium opacity-70">{b.note}</span>}</span>
                  </button>
                ))}
              </div>
            )}
          </fieldset>

          <div ref={nameBox}>
            <label htmlFor="napys" className={`${legend} block`}>Прізвище та імʼя на куртці</label>
            <input id="napys" className={`${field} uppercase`} placeholder={EXAMPLE} aria-describedby="napys-note" value={nameRaw} autoComplete="off" autoCapitalize="characters" spellCheck={false} onFocus={() => show('name')} onChange={(e) => setNameRaw(latinName(e.target.value))} />
            <div className="lg:hidden"><NamePreview name={name || EXAMPLE} /></div>
            <p id="napys-note" className="mt-2 text-sm text-zinc-400">Чорним, унизу куртки зліва. Пиши українською, літери самі стануть англійськими. Звір із закордонним паспортом.{extras.name === null ? ' Ціну напису назве тренер.' : ` Напис: ${formatUah(extras.name)}.`}</p>
          </div>

          {!ready && (
            <button type="button" onClick={next} className="order-2 hidden min-h-14 w-full items-center justify-center rounded-lg bg-red-600 px-6 text-lg font-bold text-white transition-colors hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:flex">Обрати розмір</button>
          )}
          {ready && <div ref={order} className="order-2 flex scroll-mt-20 flex-col gap-9">
          {size && <div className="flex items-center justify-between">
            <span className="text-base font-semibold">Скільки доґі</span>
            <div className="flex items-center rounded-lg border border-white/35">
              <button type="button" aria-label="Менше" onClick={() => setQty((q) => Math.max(1, q - 1))} className="flex h-12 w-12 items-center justify-center"><Minus size={18} /></button>
              <span className="w-8 text-center text-lg font-semibold tabular-nums">{qty}</span>
              <button type="button" aria-label="Більше" onClick={() => setQty((q) => Math.min(10, q + 1))} className="flex h-12 w-12 items-center justify-center"><Plus size={18} /></button>
            </div>
          </div>}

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

      {!atTotal && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/20 bg-black px-4 pt-3 lg:hidden" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
          <div className="flex items-center justify-between gap-4">
            <p className="min-w-0 leading-tight">
              <span className="block truncate text-sm text-zinc-300">{ready ? [size && `Доґі ${size}`, ...gear.map((g) => GEAR[g.id].short)].filter(Boolean).join(', ') : gearFirst ? 'Рукавички й щитки' : 'Доґі'}</span>
              <span className="font-brand text-2xl font-semibold tabular-nums">{ready ? formatUah(quote.base) : `від ${formatUah(gearFirst ? Math.min(...GEAR_IDS.map((id) => prices[id])) : from)}`}</span>
            </p>
            <button type="button" onClick={next} className="flex min-h-12 shrink-0 items-center justify-center rounded-lg bg-red-600 px-6 text-base font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">{!ready ? 'Обрати розмір' : seen || !size ? 'Оформити' : 'Далі'}</button>
          </div>
        </div>
      )}

      {open && <GearSheet key={open} id={open} line={gear.find((g) => g.id === open)} prices={prices} onSave={saveGear} onRemove={() => { setGear((l) => l.filter((g) => g.id !== open)); setOpen(null); }} onClose={() => setOpen(null)} />}

      {goods.length > 0 && (
        <section className="border-t border-white/10 px-4 py-14 lg:px-10">
          <div className="mx-auto max-w-[1000px]">
            <h2 className="font-brand text-3xl font-semibold">Інший мерч</h2>
            <ul className="mt-6">
              {goods.map((g) => (
                <li key={g.id} className="border-b border-white/10">
                  <Link to="/shop" className="flex min-h-14 items-center justify-between gap-6 py-3 text-base hover:text-red-400">
                    <span><span className="font-semibold">{g.title}</span>{g.sizes.length > 0 && <span className="block text-sm text-zinc-400">{g.sizes.join(', ')}</span>}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatUah(g.price_uah)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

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
            <a className="flex min-h-11 items-center underline decoration-white/35 underline-offset-4 hover:text-red-400" href="/karate-shuliavka">Зал на Шулявці</a>
            <a className="flex min-h-11 items-center underline decoration-white/35 underline-offset-4 hover:text-red-400" href="/karate-syrets">Зал на Сирці</a>
          </p>
        </div>
      </section>
    </div>
  );
};

export default MerchPage;
