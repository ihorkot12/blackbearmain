import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CreditCard, HandCoins, Minus, Plus } from 'lucide-react';
import { DOGI_BELTS, DOGI_BELT_PRICE, DOGI_LINES, cleanDogiName, dogiQuote, latinName, type DogiExtras, type DogiLine } from '../../api/_shared/dogi';
import { grossUp } from '../../api/_shared/card-fee';
import SEO from '../components/SEO';
import { PAGE_SEO, SITE_URL } from '../lib/seoPages';
import { goBack } from '../lib/appMode';
import { isNative, openPayment } from '../native/bridge';
import { formatUah, type ShopProduct } from '../shop/shopApi';
import { BoySpin, type BoyLook } from './BoySpin';


const field = 'w-full min-h-12 rounded-lg border border-white/15 bg-black px-4 text-base text-white outline-none placeholder:text-zinc-500 focus:border-white';
const legend = 'mb-3 text-base font-semibold text-white';
const chip = (on: boolean) =>
  `min-h-11 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
    on ? 'border-white bg-white text-black' : 'border-white/15 text-zinc-200 hover:border-white/50'
  }`;

export const MerchPage = () => {
  const navigate = useNavigate();
  const [line, setLine] = useState<DogiLine>('child');
  const [size, setSize] = useState('');
  const [belt, setBelt] = useState<string | null>(null);
  const patch = true; // клубний шеврон є на кожному доґі
  const [nameRaw, setNameRaw] = useState('');
  const [qty, setQty] = useState(1);
  const [pay, setPay] = useState<'online' | 'club'>('online');
  const [info, setInfo] = useState<{ extras: DogiExtras; feePercent: number; card: boolean } | null>(null);
  const [look, setLook] = useState<{ id: BoyLook; n: number } | null>(null);
  const [person, setPerson] = useState(() => {
    try { return localStorage.getItem('parent_name') || ''; } catch { return ''; }
  });
  const [phone, setPhone] = useState('');
  const [delivery, setDelivery] = useState<'pickup' | 'nova_poshta'>('pickup');
  const [npCity, setNpCity] = useState('');
  const [npBranch, setNpBranch] = useState('');
  const [comment, setComment] = useState('');
  const [website, setWebsite] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [goods, setGoods] = useState<ShopProduct[]>([]);

  useEffect(() => {
    fetch('/api/shop/dogi').then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setInfo).catch(() => {});
    fetch('/api/shop/products').then((r) => (r.ok ? r.json() : [])).then((d) => setGoods(Array.isArray(d) ? d : d.products ?? [])).catch(() => {});
  }, []);

  const def = DOGI_LINES[line];
  const extras = info?.extras ?? { patch: null, name: null };
  const name = cleanDogiName(nameRaw);
  const quote = useMemo(() => dogiQuote({ line, size, qty, belt, patch, name }, extras), [line, size, qty, belt, patch, name, extras]);
  const online = pay === 'online' && !!info?.card;
  const bill = grossUp(quote.base, online ? info!.feePercent : 0);
  const from = Math.min(...def.sizes.map((s) => s.price));

  const pickLine = (l: DogiLine) => {
    setLine(l);
    if (!DOGI_LINES[l].sizes.some((s) => s.id === size)) setSize('');
  };
  const show = (id: BoyLook) => setLook((x) => ({ id, n: (x?.n ?? 0) + 1 }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!size) {
      setError('Обери розмір');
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
        body: JSON.stringify({ kind: 'dogi', line, size, qty, belt, patch, nameText: name, pay: online ? 'online' : 'club', name: person, phone, delivery, npCity, npBranch, comment, website, app: isNative() }),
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

  const seo = PAGE_SEO['/merch'];
  return (
    <div className="min-h-screen bg-black text-white">
      <SEO title={seo.title} description={seo.description} keywords={seo.keywords} image={seo.image} imageAlt={seo.imageAlt} url={`${SITE_URL}/merch`}
        jsonLd={{ '@context': 'https://schema.org', '@type': 'Product', name: 'Доґі Шінкіокушинкай з шевроном Black Bear Dojo', image: seo.image, description: seo.description, brand: { '@type': 'Brand', name: 'Black Bear Dojo' }, offers: { '@type': 'AggregateOffer', priceCurrency: 'UAH', lowPrice: 1710, highPrice: 2425, offerCount: 2, url: `${SITE_URL}/merch` } }} />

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
          <BoySpin name={name || 'SURNAME NAME'} look={look} />
        </div>

        <form onSubmit={submit} className="space-y-9 px-4 pb-24 pt-8 lg:border-l lg:border-white/10 lg:px-10 lg:pb-16 lg:pt-12">
          <h1 className="font-brand text-5xl font-semibold leading-none sm:text-6xl">Мерч</h1>

          <section aria-labelledby="dogi">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 id="dogi" className="font-brand text-2xl font-semibold sm:text-3xl">Доґі Шінкіокушинкай</h2>
              <p className="font-brand text-2xl font-semibold tabular-nums">від {formatUah(from)}</p>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2">
              {(Object.keys(DOGI_LINES) as DogiLine[]).map((l) => (
                <button key={l} type="button" aria-pressed={line === l} onClick={() => pickLine(l)} className={chip(line === l)}>{DOGI_LINES[l].short}</button>
              ))}
            </div>
            <table className="mt-5 w-full border-collapse text-left text-base tabular-nums">
              <caption className="sr-only">Розміри й ціни, обхвати в сантиметрах</caption>
              <thead className="text-sm text-zinc-400"><tr>{[line === 'child' ? 'Зріст, см' : 'Зріст / розмір', 'Груди', 'Стегна', 'Ціна'].map((h) => <th key={h} scope="col" className="border-b border-white/20 py-2.5 pr-3 font-medium first:pl-3 last:text-right">{h}</th>)}</tr></thead>
              <tbody>
                {def.sizes.map((s) => {
                  const on = size === s.id, td = `border-b py-3 pr-3 first:pl-3 last:text-right ${on ? 'border-white' : 'border-white/10'}`;
                  return (
                    <tr key={s.id} onClick={() => { setSize(s.id); setError(''); }} className={`cursor-pointer ${on ? 'bg-white text-black' : 'hover:bg-white/10'}`}>
                      <td className={td}><button type="button" aria-pressed={on} className="font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current">{s.label}</button></td>
                      <td className={td}>{s.chest}</td><td className={td}>{s.hips}</td><td className={`${td} whitespace-nowrap font-semibold`}>{formatUah(s.price)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-3 text-sm text-zinc-400">Якщо зріст між розмірами, бери більший.</p>
          </section>

          <fieldset>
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

          <div>
            <label htmlFor="napys" className={`${legend} block`}>Прізвище та імʼя на куртці</label>
            <input id="napys" className={`${field} uppercase`} placeholder="SURNAME NAME" value={nameRaw} autoComplete="off" autoCapitalize="characters" spellCheck={false} onFocus={() => show('back')} onChange={(e) => setNameRaw(latinName(e.target.value))} />
            <p className="mt-2 text-sm text-zinc-400">Внизу куртки зліва, чорним. Пиши як звично, літери самі стануть англійськими. Звір із закордонним паспортом.{extras.name === null ? ' Ціну напису назве тренер.' : ` Напис: ${formatUah(extras.name)}.`}</p>
          </div>

          {size && <>
          <div className="flex items-center justify-between">
            <span className="text-base font-semibold">Кількість</span>
            <div className="flex items-center rounded-lg border border-white/15">
              <button type="button" aria-label="Менше" onClick={() => setQty((q) => Math.max(1, q - 1))} className="flex h-12 w-12 items-center justify-center"><Minus size={18} /></button>
              <span className="w-8 text-center text-lg font-semibold tabular-nums">{qty}</span>
              <button type="button" aria-label="Більше" onClick={() => setQty((q) => Math.min(10, q + 1))} className="flex h-12 w-12 items-center justify-center"><Plus size={18} /></button>
            </div>
          </div>

          <fieldset className="space-y-3">
            <legend className={legend}>Кому і куди</legend>
            <input className={field} placeholder="Імʼя і прізвище" aria-label="Імʼя і прізвище" value={person} onChange={(e) => setPerson(e.target.value)} autoComplete="name" required minLength={2} maxLength={80} />
            <input className={field} placeholder="Телефон" aria-label="Телефон" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" required maxLength={25} />
            <input className="hidden" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} aria-hidden="true" />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={delivery === 'pickup'} onClick={() => setDelivery('pickup')} className={chip(delivery === 'pickup')}>Заберу в клубі</button>
              <button type="button" aria-pressed={delivery === 'nova_poshta'} onClick={() => setDelivery('nova_poshta')} className={chip(delivery === 'nova_poshta')}>Нова пошта</button>
            </div>
            {delivery === 'nova_poshta' && (
              <>
                <input className={field} placeholder="Місто" aria-label="Місто" value={npCity} onChange={(e) => setNpCity(e.target.value)} required maxLength={80} />
                <input className={field} placeholder="Відділення або поштомат" aria-label="Відділення або поштомат" value={npBranch} onChange={(e) => setNpBranch(e.target.value)} required maxLength={120} />
                <p className="text-sm text-zinc-400">Доставку оплачуєш на пошті за її тарифом.</p>
              </>
            )}
            <textarea className={`${field} resize-none py-3`} rows={2} placeholder="Коментар, якщо треба" aria-label="Коментар" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} />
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

          <section aria-live="polite" className="border-t border-white/20 pt-6">
            {quote.ok ? (
              <dl className="space-y-2.5 text-base">
                {quote.items.map((i) => (
                  <div key={i.label} className="flex justify-between gap-6">
                    <dt className="text-zinc-300">{i.label}{qty > 1 ? ` × ${qty}` : ''}</dt>
                    <dd className="shrink-0 tabular-nums">{i.sum === null ? 'назве тренер' : formatUah(i.sum * qty)}</dd>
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
          </>}
        </form>
      </main>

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
    </div>
  );
};

export default MerchPage;
