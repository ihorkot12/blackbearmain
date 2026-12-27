import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CreditCard, HandCoins, Minus, Pause, Play, Plus, Rotate3d } from 'lucide-react';
import { DOGI_BELTS, DOGI_BELT_PRICE, DOGI_LINES, cleanDogiName, dogiQuote, type DogiExtras, type DogiLine } from '../../api/_shared/dogi';
import { grossUp } from '../../api/_shared/card-fee';
import SEO from '../components/SEO';
import { PAGE_SEO, SITE_URL } from '../lib/seoPages';
import { homePath } from '../lib/appMode';
import { isNative, openPayment } from '../native/bridge';
import { formatUah } from '../shop/shopApi';
import type { DogiView } from './dogi3d';

type Look = 'front' | 'chest' | 'patch' | 'back';
const LOOKS: { id: Look; label: string }[] = [
  { id: 'front', label: 'Спереду' },
  { id: 'chest', label: 'Груди' },
  { id: 'patch', label: 'Шеврон' },
  { id: 'back', label: 'Спина' },
];

const field = 'w-full min-h-12 rounded-lg border border-white/15 bg-black px-4 text-base text-white outline-none placeholder:text-zinc-500 focus:border-white';
const legend = 'mb-3 text-base font-semibold text-white';
const chip = (on: boolean) =>
  `min-h-11 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
    on ? 'border-white bg-white text-black' : 'border-white/15 text-zinc-200 hover:border-white/50'
  }`;

/** Сцена з доґі. Поки 3D вантажиться або якщо його немає, видно готовий кадр тієї самої моделі. */
const Stage = ({ name, patch, belt, look, onLook }: { name: string; patch: boolean; belt: string; look: { id: Look; n: number } | null; onLook: (l: Look) => void }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<DogiView | null>(null);
  const [state, setState] = useState<'load' | 'ready' | 'fail'>('load');
  const [spin, setSpin] = useState(true);
  useEffect(() => {
    let gone = false;
    if (!canvas.current) return;
    import('./dogi3d')
      .then((m) => m.createDogi(canvas.current!))
      .then((v) => {
        if (gone) return v.dispose();
        view.current = v;
        setState('ready');
      })
      .catch(() => !gone && setState('fail'));
    return () => {
      gone = true;
      view.current?.dispose();
      view.current = null;
    };
  }, []);
  useEffect(() => {
    if (state !== 'ready') return;
    const put = () => view.current?.setName(name);
    put();
    document.fonts?.load('600 40px Oswald').then(put).catch(() => {});
  }, [name, state]);
  useEffect(() => view.current?.setPatch(patch), [patch, state]);
  useEffect(() => view.current?.setBelt(belt), [belt, state]);
  useEffect(() => {
    if (look) view.current?.look(look.id);
  }, [look]);

  return (
    <div className="relative h-[64svh] min-h-[420px] overflow-hidden bg-[radial-gradient(ellipse_at_50%_42%,#2a2a2d_0%,#111112_46%,#000_78%)] lg:h-[calc(100svh-4rem)]">
      <img src="/dogi/dogi2.webp" alt="Біле доґі Шінкіокушинкай з клубним шевроном" width={1240} height={1720} className={`absolute inset-0 h-full w-full object-contain ${state === 'ready' ? 'opacity-0' : 'opacity-100'}`} />
      {state === 'fail' && <video src="/dogi/spin.mp4" poster="/dogi/dogi2.webp" autoPlay muted loop playsInline aria-label="Доґі обертається" className="absolute inset-0 h-full w-full bg-black object-contain" />}
      <canvas ref={canvas} aria-label="Доґі у 3D. Тягни, щоб покрутити" role="img" className={`absolute inset-0 h-full w-full cursor-grab touch-pan-y active:cursor-grabbing ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 bg-gradient-to-t from-black via-black/80 to-transparent px-4 pb-4 pt-12">
        <p className="flex items-center gap-2 text-sm text-zinc-200">
          <Rotate3d size={18} aria-hidden="true" />
          {state === 'load' ? 'Завантажуємо 3D' : state === 'fail' ? 'Модель у відео: твій браузер не показує 3D' : 'Тягни, щоб покрутити'}
        </p>
        {state === 'ready' && (
          <div className="pointer-events-auto flex gap-1">
            <button type="button" aria-label={spin ? 'Зупинити' : 'Крутити'} onClick={() => { view.current?.spin(!spin); setSpin(!spin); }} className="flex h-11 w-11 items-center justify-center rounded-lg bg-white text-black hover:bg-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {spin ? <Pause size={20} fill="currentColor" aria-hidden="true" /> : <Play size={20} fill="currentColor" aria-hidden="true" />}
            </button>
            {LOOKS.map((l) => (
              <button key={l.id} type="button" onClick={() => onLook(l.id)} className="min-h-11 rounded-lg px-2.5 text-sm font-semibold text-zinc-200 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white sm:px-4">
                {l.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const MerchPage = () => {
  const navigate = useNavigate();
  const [line, setLine] = useState<DogiLine>('child');
  const [size, setSize] = useState('');
  const [belt, setBelt] = useState<string | null>(null);
  const [patch, setPatch] = useState(true);
  const [withName, setWithName] = useState(true);
  const [nameRaw, setNameRaw] = useState('');
  const [qty, setQty] = useState(1);
  const [pay, setPay] = useState<'online' | 'club'>('online');
  const [info, setInfo] = useState<{ extras: DogiExtras; feePercent: number; card: boolean } | null>(null);
  const [look, setLook] = useState<{ id: Look; n: number } | null>(null);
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
  const sizeRef = useRef<HTMLFieldSetElement>(null);

  useEffect(() => {
    fetch('/api/shop/dogi').then((r) => (r.ok ? r.json() : Promise.reject())).then(setInfo).catch(() => {});
  }, []);

  const def = DOGI_LINES[line];
  const extras = info?.extras ?? { patch: null, name: null };
  const name = withName ? cleanDogiName(nameRaw) : '';
  const quote = useMemo(() => dogiQuote({ line, size, qty, belt, patch, name }, extras), [line, size, qty, belt, patch, name, extras]);
  const online = pay === 'online' && !!info?.card && !def.confirm;
  const bill = grossUp(quote.base, online ? info!.feePercent : 0);
  const from = Math.min(...def.sizes.map((s) => s.price));

  const pickLine = (l: DogiLine) => {
    setLine(l);
    if (!DOGI_LINES[l].sizes.some((s) => s.id === size)) setSize('');
  };
  const show = (id: Look) => setLook((x) => ({ id, n: (x?.n ?? 0) + 1 }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!size) {
      setError('Обери розмір');
      sizeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
        jsonLd={{ '@context': 'https://schema.org', '@type': 'Product', name: 'Доґі Шінкіокушинкай з шевроном Black Bear Dojo', image: seo.image, description: seo.description, brand: { '@type': 'Brand', name: 'Black Bear Dojo' }, offers: { '@type': 'AggregateOffer', priceCurrency: 'UAH', lowPrice: 1710, highPrice: 3200, offerCount: 3, url: `${SITE_URL}/merch` } }} />

      <header className="sticky top-0 z-30 border-b border-white/10 bg-black" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-3 px-4 lg:px-8">
          <button onClick={() => navigate(homePath())} aria-label="На головну" className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><ArrowLeft size={22} /></button>
          <img src="/bbd-emblem.svg" alt="" width={40} height={40} />
          <span className="font-brand text-xl font-semibold">Black Bear Dojo</span>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(420px,.85fr)]">
        <div className="lg:sticky lg:top-16 lg:self-start">
          <Stage name={withName ? name || 'ТВОЄ ІМʼЯ' : ''} patch={patch} belt={DOGI_BELTS.find((b) => b.id === belt)?.color ?? '#ffffff'} look={look} onLook={show} />
        </div>

        <form onSubmit={submit} className="space-y-9 px-4 pb-32 pt-8 lg:border-l lg:border-white/10 lg:px-10 lg:pb-16 lg:pt-12">
          <div>
            <h1 className="font-brand text-4xl font-semibold leading-[1.05] sm:text-5xl">Доґі твого клубу</h1>
            <p className="mt-4 max-w-[46ch] text-base leading-relaxed text-zinc-300">Кімоно Шінкіокушинкай з шевроном Black Bear Dojo і твоїм імʼям на комірі. Обери розмір, решту зробимо ми.</p>
            <p className="mt-5 font-brand text-3xl font-semibold">{size ? formatUah(def.sizes.find((s) => s.id === size)!.price) : `від ${formatUah(from)}`}</p>
          </div>

          <fieldset>
            <legend className={legend}>Модель</legend>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(DOGI_LINES) as DogiLine[]).map((l) => (
                <button key={l} type="button" aria-pressed={line === l} onClick={() => pickLine(l)} className={chip(line === l)}>{DOGI_LINES[l].short}</button>
              ))}
            </div>
            <p className="mt-3 text-sm text-zinc-400">{def.about}</p>
          </fieldset>

          <fieldset ref={sizeRef}>
            <legend className={legend}>{line === 'child' ? 'Зріст дитини, см' : 'Зріст, см / розмір'}</legend>
            <div className="flex flex-wrap gap-2">
              {def.sizes.map((s) => (
                <button key={s.id} type="button" aria-pressed={size === s.id} onClick={() => { setSize(s.id); setError(''); }} className={chip(size === s.id)}>{s.label}</button>
              ))}
            </div>
            <p className="mt-3 text-sm text-zinc-400">Якщо зріст між розмірами, бери більший. <a href="#rozmiry" className="text-white underline underline-offset-4">Таблиця розмірів</a></p>
          </fieldset>

          <fieldset>
            <legend className={legend}>Імʼя і шеврон</legend>
            <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 border-b border-white/10 py-2">
              <span>Клубний шеврон на правий рукав<span className="block text-sm text-zinc-400">{extras.patch === null ? 'Ціну назве тренер' : formatUah(extras.patch)}</span></span>
              <input type="checkbox" checked={patch} onChange={(e) => { setPatch(e.target.checked); if (e.target.checked) show('patch'); }} className="h-6 w-6 accent-red-600" />
            </label>
            <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 py-2">
              <span>Прізвище та імʼя чорним на комірі<span className="block text-sm text-zinc-400">{extras.name === null ? 'Ціну назве тренер' : formatUah(extras.name)}</span></span>
              <input type="checkbox" checked={withName} onChange={(e) => setWithName(e.target.checked)} className="h-6 w-6 accent-red-600" />
            </label>
            {withName && (
              <input className={`${field} mt-2`} placeholder="Прізвище Імʼя" aria-label="Прізвище та імʼя для вишивки" value={nameRaw} maxLength={28} autoComplete="off" onFocus={() => show('chest')} onChange={(e) => setNameRaw(e.target.value)} />
            )}
          </fieldset>

          <fieldset>
            <legend className={legend}>Пояс, {formatUah(DOGI_BELT_PRICE)}</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={!belt} onClick={() => setBelt(null)} className={chip(!belt)}>Не треба</button>
              {DOGI_BELTS.map((b) => (
                <button key={b.id} type="button" aria-pressed={belt === b.id} onClick={() => setBelt(b.id)} className={`${chip(belt === b.id)} flex items-center gap-2`}>
                  <span aria-hidden="true" className="h-3 w-6 rounded-[2px] border border-black/20" style={{ background: b.color }} />{b.title}
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm text-zinc-400">{belt ? 'Довжину підберемо за зростом.' : 'Доґі продається без пояса. На моделі він для вигляду.'}</p>
          </fieldset>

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
            {def.confirm ? (
              <p className="text-base text-zinc-300">Спершу тренер підтвердить, що твій розмір є. Потім оплатиш карткою або в клубі.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {info?.card !== false && (
                  <button type="button" aria-pressed={pay === 'online'} onClick={() => setPay('online')} className={`${chip(pay === 'online')} flex min-h-14 items-center gap-3 text-left`}><CreditCard size={20} aria-hidden="true" />Карткою зараз</button>
                )}
                <button type="button" aria-pressed={pay === 'club' || info?.card === false} onClick={() => setPay('club')} className={`${chip(pay === 'club' || info?.card === false)} flex min-h-14 items-center gap-3 text-left`}><HandCoins size={20} aria-hidden="true" />У клубі, без комісії</button>
              </div>
            )}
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
            ) : (
              <p className="text-base text-zinc-300">Обери розмір, і тут зʼявиться сума.</p>
            )}
            {quote.ok && quote.open && <p className="mt-3 text-sm text-zinc-400">У суму ще не входить те, що назве тренер. Він зателефонує до початку роботи.</p>}
            {error && <p className="mt-4 text-base text-red-400" role="alert">{error}</p>}
            <button type="submit" disabled={sending} className="mt-6 flex min-h-14 w-full items-center justify-center rounded-lg bg-red-600 px-6 text-lg font-bold text-white transition-colors hover:bg-red-700 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {sending ? 'Оформлюємо' : online ? 'Замовити й оплатити' : 'Замовити'}
            </button>
          </section>
        </form>
      </main>

      <section className="border-t border-white/10">
        <div className="mx-auto grid max-w-[1500px] lg:grid-cols-2">
          <img src="/dogi/lapel.webp" alt="Комір доґі зблизька: щільна канва і паралельні строчки" loading="lazy" width={1536} height={1024} className="h-full max-h-[620px] w-full object-cover" />
          <div className="flex flex-col justify-center px-4 py-12 lg:px-16">
            <h2 className="font-brand text-3xl font-semibold sm:text-4xl">Щільна бавовна, прошитий комір</h2>
            <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-zinc-300">Канва тримає форму, комір і пояс прошиті рядами строчок. На грудях ієрогліфи Шінкіокушинкай, на правому рукаві наш ведмідь.</p>
            <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-zinc-300">Перше прання роби в холодній воді й суши без машинки: бавовна сідає.</p>
          </div>
        </div>
      </section>

      <section id="rozmiry" className="scroll-mt-20 border-t border-white/10 px-4 py-16 lg:px-8">
        <div className="mx-auto max-w-[1000px]">
          <h2 className="font-brand text-3xl font-semibold sm:text-4xl">Розміри й ціни</h2>
          <p className="mt-3 max-w-[60ch] text-base text-zinc-300">Обхвати в сантиметрах. Якщо зріст між розмірами, бери більший. Нестандартний розмір шиють за домовленістю.</p>
          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-left text-base tabular-nums">
              <thead className="text-sm text-zinc-400"><tr>{['Зріст', 'Груди', 'Стегна', 'Ціна'].map((h) => <th key={h} className="border-b border-white/20 py-3 pr-4 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {[...DOGI_LINES.child.sizes, ...DOGI_LINES.adult.sizes].map((s) => (
                  <tr key={s.id} className={size === s.id ? 'bg-white text-black' : ''}>
                    <td className="border-b border-white/10 py-3 pl-2 pr-4 font-semibold">{s.label}</td><td className="border-b border-white/10 py-3 pr-4">{s.chest}</td><td className="border-b border-white/10 py-3 pr-4">{s.hips}</td><td className="whitespace-nowrap border-b border-white/10 py-3 pr-2">{formatUah(s.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="border-t border-white/10 px-4 py-16 lg:px-8">
        <div className="mx-auto max-w-[1500px]">
          <h2 className="font-brand text-3xl font-semibold sm:text-4xl">Наші в доґі</h2>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {[['/kids/hero-boy-smile.webp', 'Учень Black Bear Dojo в доґі'], ['/personal/igor-student.webp', 'Ігор Котляревський тренує учня'], ['/women/women-five.webp', 'Спортсменки клубу в доґі']].map(([src, alt]) => (
              <img key={src} src={src} alt={alt} loading="lazy" className="aspect-[4/5] w-full rounded-lg object-cover" />
            ))}
          </div>
          <p className="mt-8 text-base text-zinc-300">Захист, футболки й інше дивись у <Link to="/shop" className="text-white underline underline-offset-4">магазині клубу</Link>.</p>
        </div>
      </section>
    </div>
  );
};

export default MerchPage;
