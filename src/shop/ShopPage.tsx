import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Minus, Plus, ShoppingBag, X, CheckCircle2, Clock3, XCircle, Package } from 'lucide-react';
import { homePath } from '../lib/appMode';
import { isNative, openPayment } from '../native/bridge';
import { ShopProduct, ShopOrder, productImageUrl, formatUah, ORDER_STATUS_LABEL } from './shopApi';

const backTarget = () => {
  try {
    if (localStorage.getItem('parent_token')) return '/parent';
    if (localStorage.getItem('admin_token')) return '/admin';
  } catch {
    /* ignore */
  }
  return homePath();
};

const Header = ({ title }: { title: string }) => {
  const navigate = useNavigate();
  return (
    <header
      className="sticky top-0 z-30 bg-black/90 backdrop-blur-md border-b border-white/5"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="max-w-3xl mx-auto h-16 px-4 flex items-center gap-3">
        <button
          onClick={() => navigate(backTarget())}
          aria-label="Назад"
          className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-xl font-black uppercase tracking-tight">{title}</h1>
      </div>
    </header>
  );
};

const inputClass =
  'w-full rounded-xl bg-zinc-900 border border-white/10 px-4 py-3.5 text-[15px] outline-none focus:border-red-600 placeholder:text-zinc-600';

const ProductSheet = ({ product, onClose }: { product: ShopProduct; onClose: () => void }) => {
  const [size, setSize] = useState(product.sizes.length === 1 ? product.sizes[0] : '');
  const [qty, setQty] = useState(1);
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem('parent_name') || '';
    } catch {
      return '';
    }
  });
  const [phone, setPhone] = useState('');
  const [delivery, setDelivery] = useState<'pickup' | 'nova_poshta'>('pickup');
  const [npCity, setNpCity] = useState('');
  const [npBranch, setNpBranch] = useState('');
  const [comment, setComment] = useState('');
  const [website, setWebsite] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const total = product.price_uah * qty;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (product.sizes.length && !size) return setError('Оберіть розмір');
    setSending(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      try {
        const token = localStorage.getItem('parent_token');
        if (token) headers.Authorization = `Bearer ${token}`;
      } catch {
        /* ignore */
      }
      const res = await fetch('/api/shop/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({ productId: product.id, size, qty, name, phone, delivery, npCity, npBranch, comment, website, app: isNative() }),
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

  return (
    <motion.div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button aria-label="Закрити" onClick={onClose} className="absolute inset-0 bg-black/70" />
      <motion.form
        onSubmit={submit}
        initial={{ y: 40 }}
        animate={{ y: 0 }}
        exit={{ y: 40 }}
        transition={{ type: 'spring', damping: 30, stiffness: 320 }}
        className="relative w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-zinc-950 border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="relative aspect-[4/3] bg-zinc-900">
          {product.has_image ? (
            <img src={productImageUrl(product)} alt={product.title} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-zinc-700"><Package size={56} /></div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/60 flex items-center justify-center"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div>
            <h2 className="text-2xl font-black leading-tight">{product.title}</h2>
            <p className="mt-1 text-lg font-bold text-red-500">{formatUah(product.price_uah)}</p>
            {product.description && <p className="mt-3 text-sm text-zinc-400 leading-relaxed whitespace-pre-line">{product.description}</p>}
          </div>

          {product.sizes.length > 0 && (
            <fieldset>
              <legend className="text-sm font-bold text-zinc-300 mb-2">Розмір</legend>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((s) => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => setSize(s)}
                    aria-pressed={size === s}
                    className={`min-w-[52px] px-4 py-2.5 rounded-xl font-bold border transition-colors ${
                      size === s ? 'bg-red-600 border-red-600 text-white' : 'bg-zinc-900 border-white/10 text-zinc-300'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-zinc-300">Кількість</span>
            <div className="flex items-center gap-1 bg-zinc-900 rounded-xl border border-white/10">
              <button type="button" aria-label="Менше" onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-11 h-11 flex items-center justify-center"><Minus size={16} /></button>
              <span className="w-8 text-center font-bold tabular-nums">{qty}</span>
              <button type="button" aria-label="Більше" onClick={() => setQty((q) => Math.min(10, q + 1))} className="w-11 h-11 flex items-center justify-center"><Plus size={16} /></button>
            </div>
          </div>

          <div className="space-y-3">
            <input className={inputClass} placeholder="Імʼя і прізвище" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required minLength={2} maxLength={80} />
            <input className={inputClass} placeholder="Телефон" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" required maxLength={25} />
            <input className="hidden" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} aria-hidden="true" />
          </div>

          <div>
            <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-900 rounded-2xl border border-white/10" role="radiogroup" aria-label="Отримання">
              {[
                { id: 'pickup', label: 'У клубі' },
                { id: 'nova_poshta', label: 'Нова пошта' },
              ].map((opt) => (
                <button
                  type="button"
                  key={opt.id}
                  role="radio"
                  aria-checked={delivery === opt.id}
                  onClick={() => setDelivery(opt.id as 'pickup' | 'nova_poshta')}
                  className={`py-3 rounded-xl text-sm font-bold transition-colors ${delivery === opt.id ? 'bg-white text-black' : 'text-zinc-400'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {delivery === 'nova_poshta' && (
              <div className="mt-3 space-y-3">
                <input className={inputClass} placeholder="Місто" value={npCity} onChange={(e) => setNpCity(e.target.value)} required maxLength={80} />
                <input className={inputClass} placeholder="Відділення або поштомат" value={npBranch} onChange={(e) => setNpBranch(e.target.value)} required maxLength={120} />
              </div>
            )}
          </div>

          <textarea className={`${inputClass} resize-none`} rows={2} placeholder="Коментар (необовʼязково)" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} />

          {error && <p className="text-sm text-red-500" role="alert">{error}</p>}

          <button
            type="submit"
            disabled={sending}
            className="w-full py-4 rounded-2xl bg-red-600 font-black text-base flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <ShoppingBag size={18} />
            {sending ? 'Оформлюємо…' : `Замовити за ${formatUah(total)}`}
          </button>
          <p className="text-xs text-zinc-500 text-center leading-relaxed">
            Оплата карткою через Monobank, до суми додається комісія банку. Доставку Новою поштою оплачує отримувач.
          </p>
        </div>
      </motion.form>
    </motion.div>
  );
};

export const ShopPage = () => {
  const [products, setProducts] = useState<ShopProduct[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<ShopProduct | null>(null);

  useEffect(() => {
    fetch('/api/shop/products')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setProducts(d.products || []))
      .catch(() => setFailed(true));
  }, []);

  const content = useMemo(() => {
    if (failed) {
      return <p className="py-20 text-center text-zinc-400">Не вдалося завантажити товари. Перевірте інтернет і оновіть сторінку.</p>;
    }
    if (!products) {
      return (
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[3/4] rounded-2xl bg-zinc-900 animate-pulse" />)}
        </div>
      );
    }
    if (!products.length) {
      return (
        <div className="py-20 text-center">
          <Package size={40} className="mx-auto mb-4 text-zinc-700" />
          <p className="text-zinc-300 font-bold">Товари ще не додані</p>
          <p className="mt-1 text-sm text-zinc-500">Клубна форма і мерч зʼявляться тут.</p>
        </div>
      );
    }
    return (
      <div className="grid grid-cols-2 gap-3">
        {products.map((p) => (
          <button
            key={p.id}
            onClick={() => setOpen(p)}
            className="text-left rounded-2xl bg-zinc-950 border border-white/5 overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <div className="aspect-square bg-zinc-900">
              {p.has_image ? (
                <img src={productImageUrl(p)} alt="" loading="lazy" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-zinc-700"><Package size={36} /></div>
              )}
            </div>
            <div className="p-3">
              <p className="font-bold text-sm leading-snug line-clamp-2 min-h-[2.5em]">{p.title}</p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="font-black text-[15px]">{formatUah(p.price_uah)}</span>
                <span className="px-3 py-1.5 rounded-lg bg-red-600 text-xs font-bold">Купити</span>
              </div>
            </div>
          </button>
        ))}
      </div>
    );
  }, [products, failed]);

  return (
    <div className="min-h-screen bg-black text-white">
      <Header title="Магазин" />
      <main className="max-w-3xl mx-auto px-4 pt-5 pb-28">{content}</main>
      <AnimatePresence>{open && <ProductSheet product={open} onClose={() => setOpen(null)} />}</AnimatePresence>
    </div>
  );
};

export const ShopOrderPage = () => {
  const { reference = '' } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<ShopOrder | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let tries = 0;
    let timer: number | undefined;
    const load = async () => {
      try {
        const res = await fetch(`/api/shop/orders/${encodeURIComponent(reference)}`);
        if (res.status === 404) return setMissing(true);
        const data = await res.json();
        setOrder(data.order);
        if (data.order?.status === 'awaiting_payment' && tries++ < 10) timer = window.setTimeout(load, 3000);
      } catch {
        if (tries++ < 10) timer = window.setTimeout(load, 3000);
      }
    };
    load();
    return () => window.clearTimeout(timer);
  }, [reference]);

  const icon = !order ? null : order.status === 'cancelled'
    ? <XCircle size={48} className="text-zinc-500" />
    : order.status === 'awaiting_payment'
      ? <Clock3 size={48} className="text-amber-400" />
      : <CheckCircle2 size={48} className="text-emerald-500" />;

  const headline = !order ? '' : order.status === 'cancelled'
    ? 'Замовлення скасовано'
    : order.status === 'awaiting_payment'
      ? 'Чекаємо на оплату'
      : 'Замовлення прийнято';

  return (
    <div className="min-h-screen bg-black text-white">
      <Header title="Замовлення" />
      <main className="max-w-md mx-auto px-5 pt-12 pb-16 text-center">
        {missing && <p className="text-zinc-400">Замовлення не знайдено.</p>}
        {!missing && !order && <div className="h-40 rounded-3xl bg-zinc-900 animate-pulse" />}
        {order && (
          <>
            <div className="flex justify-center mb-5">{icon}</div>
            <h2 className="text-2xl font-black">{headline}</h2>
            <p className="mt-2 text-zinc-400 text-sm">Замовлення №{order.id}. {ORDER_STATUS_LABEL[order.status]}</p>
            <div className="mt-8 text-left rounded-2xl bg-zinc-950 border border-white/5 p-5 space-y-2 text-sm">
              <p className="font-bold text-base">{order.product_title}{order.size ? `, ${order.size}` : ''} × {order.qty}</p>
              <p className="text-zinc-400">Сума: <span className="text-white font-bold">{formatUah(order.total_uah)}</span>{order.fee_uah ? ` (з них комісія банку ${formatUah(order.fee_uah)})` : ''}</p>
              <p className="text-zinc-400">{order.delivery === 'nova_poshta' ? 'Доставка Новою поштою' : 'Отримання в клубі у тренера'}</p>
            </div>
            {order.status === 'new' && (
              <p className="mt-6 text-sm text-zinc-400">Тренер звʼяжеться з вами щодо оплати та отримання.</p>
            )}
            {order.status === 'awaiting_payment' && order.page_url && (
              <a href={order.page_url} className="mt-8 block w-full py-4 rounded-2xl bg-red-600 font-black">Перейти до оплати</a>
            )}
            <button onClick={() => navigate('/shop')} className="mt-4 w-full py-4 rounded-2xl bg-white/5 font-bold">До магазину</button>
          </>
        )}
      </main>
    </div>
  );
};

export default ShopPage;
