import React, { useCallback, useEffect, useState } from 'react';
import { GEAR_PRICE_ROWS, SHOP_CATEGORIES } from '../../api/_shared/gear';
import { Plus, Pencil, Trash2, Package, Phone, X, ImagePlus } from 'lucide-react';
import { ShopProduct, ShopOrder, productImageUrl, formatUah, ORDER_STATUS_LABEL } from './shopApi';

const authHeaders = (json = true): Record<string, string> => {
  const h: Record<string, string> = json ? { 'Content-Type': 'application/json' } : {};
  try {
    const t = localStorage.getItem('admin_token');
    if (t) h.Authorization = `Bearer ${t}`;
  } catch {
    /* ignore */
  }
  return h;
};

// Фото товару зменшуємо в браузері до 1000 px, щоб база не роздувалась.
const resizeImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('image'));
      img.onload = () => {
        const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('canvas'));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

type Draft = {
  id?: number;
  title: string;
  price_uah: string;
  sizes: string;
  description: string;
  sort_order: string;
  is_active: boolean;
  category: string;
  image?: string | null;
  preview?: string;
};

const emptyDraft: Draft = { title: '', price_uah: '', sizes: '', description: '', sort_order: '0', is_active: true, category: 'tshirts' };

const field = 'w-full rounded-xl bg-zinc-900 border border-white/10 px-4 py-3 text-sm outline-none focus:border-red-600';

const ProductForm = ({ draft, onClose, onSaved }: { draft: Draft; onClose: () => void; onSaved: () => void }) => {
  const [d, setD] = useState<Draft>(draft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const pickImage = async (file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await resizeImage(file);
      setD((x) => ({ ...x, image: dataUrl, preview: dataUrl }));
    } catch {
      setError('Не вдалося прочитати фото');
    }
  };

  const save = async () => {
    setSaving(true);
    setError('');
    const body: any = {
      title: d.title,
      price_uah: Number(d.price_uah),
      sizes: d.sizes,
      description: d.description,
      sort_order: Number(d.sort_order) || 0,
      is_active: d.is_active,
      category: d.category,
    };
    if (d.image !== undefined) body.image = d.image;
    try {
      const res = await fetch(d.id ? `/api/admin/shop/products/${d.id}` : '/api/admin/shop/products', {
        method: d.id ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Не вдалося зберегти');
      onSaved();
    } catch (e: any) {
      setError(e.message);
      setSaving(false);
    }
  };

  const preview = d.preview ?? (d.id && d.image !== null ? `/api/shop/products/${d.id}/image?v=${Date.now()}` : '');

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
      <button aria-label="Закрити" onClick={onClose} className="absolute inset-0 bg-black/70" />
      <div className="relative w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-zinc-950 border border-white/10 rounded-t-3xl sm:rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black">{d.id ? 'Редагувати товар' : 'Новий товар'}</h3>
          <button onClick={onClose} aria-label="Закрити" className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center"><X size={18} /></button>
        </div>

        <label className="block aspect-[4/3] rounded-2xl bg-zinc-900 border border-dashed border-white/15 overflow-hidden cursor-pointer relative">
          {preview ? (
            <img src={preview} alt="" className="w-full h-full object-cover" />
          ) : (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-zinc-500 text-sm">
              <ImagePlus size={28} />Додати фото
            </span>
          )}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => pickImage(e.target.files?.[0])} />
        </label>
        {preview && (
          <button type="button" onClick={() => setD((x) => ({ ...x, image: null, preview: '' }))} className="text-xs text-zinc-500 underline">
            Прибрати фото
          </button>
        )}

        <label className="block text-xs text-zinc-500">Розділ на сторінці мерчу
          <select className={`${field} mt-1 text-white`} value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })}>{SHOP_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
        </label>
        <input className={field} placeholder="Назва, напр. Клубна футболка" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <input className={field} placeholder="Ціна, грн" inputMode="numeric" value={d.price_uah} onChange={(e) => setD({ ...d, price_uah: e.target.value.replace(/[^\d]/g, '') })} />
          <input className={field} placeholder="Порядок" inputMode="numeric" value={d.sort_order} onChange={(e) => setD({ ...d, sort_order: e.target.value.replace(/[^\d-]/g, '') })} />
        </div>
        <input className={field} placeholder="Розміри через кому: 110, 120, 130 або S, M, L" value={d.sizes} onChange={(e) => setD({ ...d, sizes: e.target.value })} />
        <textarea className={`${field} resize-none`} rows={3} placeholder="Опис: тканина, посадка, як доглядати" value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} />
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={d.is_active} onChange={(e) => setD({ ...d, is_active: e.target.checked })} className="h-5 w-5 accent-red-600" />
          Показувати в магазині
        </label>

        {error && <p className="text-sm text-red-500">{error}</p>}
        <button onClick={save} disabled={saving} className="w-full py-3.5 rounded-2xl bg-red-600 font-bold disabled:opacity-50">
          {saving ? 'Зберігаємо…' : 'Зберегти товар'}
        </button>
      </div>
    </div>
  );
};

// Шеврон і вишивка імені на доґі: порожнє поле означає «ціну називає тренер». Далі ціни екіпіровки й перемикач, чи продаємо товар.
const EDITABLE = GEAR_PRICE_ROWS.filter((r) => r.key !== 'belt');
const DogiPrices = () => {
  const [v, setV] = useState<Record<string, string> | null>(null);
  const [off, setOff] = useState<string[]>([]);
  const [note, setNote] = useState('');
  useEffect(() => {
    fetch('/api/shop/dogi').then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
      setV({ patch: d.extras?.patch?.toString() ?? '', name: d.extras?.name?.toString() ?? '', ...Object.fromEntries(EDITABLE.map((r) => [r.key, d.gear?.[r.key]?.toString() ?? ''])) });
      setOff(d.gearOff ?? []);
    }).catch(() => setNote('Не вдалося завантажити ціни'));
  }, []);
  const save = async () => {
    if (!v) return;
    setNote('Зберігаємо…');
    const res = await fetch('/api/admin/shop/dogi', { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ patch: v.patch, name: v.name, gear: Object.fromEntries(EDITABLE.map((r) => [r.key, v[r.key]])), off }) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setV((x) => x && { ...x, ...Object.fromEntries(EDITABLE.map((r) => [r.key, String(data.gear[r.key])])) });
    setNote(res.ok ? 'Збережено' : data.error || 'Не вдалося зберегти');
  };
  const price = (k: string, label: string) => (
    <span className="w-28 shrink-0"><input aria-label={label} className={`${field} text-right`} inputMode="numeric" value={v?.[k] ?? ''} disabled={!v} onChange={(e) => { setNote(''); setV((x) => x && { ...x, [k]: e.target.value.replace(/\D/g, '') }); }} /></span>
  );
  return (
    <details className="rounded-2xl border border-white/10 bg-zinc-950 p-4">
      <summary className="min-h-8 cursor-pointer font-bold">Ціни екіпіровки, шеврона й вишивки</summary>
      <p className="mt-1 text-sm text-zinc-500">Доґі й пояс уже з цінами BSW. Порожній шеврон чи вишивка: ціну називає тренер. Порожня екіпіровка: повернеться ціна BSW. Зніми галочку, і товар зникне з сайту.</p>
      <ul className="mt-3 divide-y divide-white/10">
        {([['patch', 'Шеврон'], ['name', 'Вишивка імені']] as const).map(([k, t]) => <li key={k} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{t}</span>{price(k, `${t}, грн`)}</li>)}
        {EDITABLE.map((r) => (
          <li key={r.key} className="flex items-center justify-between gap-3 py-2 text-sm">
            <label className={`flex min-h-11 min-w-0 items-center gap-3 ${off.includes(r.id) ? 'text-zinc-500 line-through' : ''}`}>
              {r.key === r.id ? <input type="checkbox" className="h-5 w-5 shrink-0 accent-red-600" disabled={!v} checked={!off.includes(r.id)} onChange={(e) => { const on = e.target.checked; setNote(''); setOff((l) => (on ? l.filter((x) => x !== r.id) : [...l, r.id])); }} /> : <span className="w-5 shrink-0" />}
              {r.label}
            </label>
            {price(r.key, `${r.label}, грн`)}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <button onClick={save} disabled={!v} className="min-h-11 rounded-xl bg-white px-5 text-sm font-bold text-black disabled:opacity-50">Зберегти</button>
        {note && <p className="text-sm text-zinc-400" role="status">{note}</p>}
      </div>
    </details>
  );
};

export const AdminShop = () => {
  const [tab, setTab] = useState<'orders' | 'products'>('orders');
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, o] = await Promise.all([
        fetch('/api/admin/shop/products', { headers: authHeaders(false) }).then((r) => r.json()),
        fetch('/api/admin/shop/orders', { headers: authHeaders(false) }).then((r) => r.json()),
      ]);
      setProducts(p.products || []);
      setOrders(o.orders || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (id: number, status: string) => {
    setOrders((list) => list.map((o) => (o.id === id ? { ...o, status: status as ShopOrder['status'] } : o)));
    await fetch(`/api/admin/shop/orders/${id}`, { method: 'PATCH', headers: authHeaders(), body: JSON.stringify({ status }) });
  };

  const remove = async (p: ShopProduct) => {
    if (!window.confirm(`Видалити «${p.title}» з магазину? Історія замовлень залишиться.`)) return;
    await fetch(`/api/admin/shop/products/${p.id}`, { method: 'DELETE', headers: authHeaders(false) });
    load();
  };

  const [coach, setCoach] = useState('');
  const coachNames = [...new Set(orders.map((o) => o.coach_name).filter(Boolean))] as string[];
  const shown = coach ? orders.filter((o) => o.coach_name === coach) : orders;

  const openCount = orders.filter((o) => ['new', 'paid', 'ready'].includes(o.status)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black">Магазин</h2>
          <p className="text-sm text-zinc-500">Мерч продається на сайті й у додатку. Оплата карткою через Monobank.</p>
        </div>
        <div className="flex gap-2">
          <a href="/merch" target="_blank" rel="noreferrer" className="px-4 py-2.5 rounded-xl bg-white/5 text-sm font-bold">Відкрити магазин</a>
          <button onClick={() => { setTab('products'); setDraft({ ...emptyDraft }); }} className="px-4 py-2.5 rounded-xl bg-red-600 text-sm font-bold flex items-center gap-2">
            <Plus size={16} />Товар
          </button>
        </div>
      </div>

      <div className="inline-flex p-1 rounded-2xl bg-zinc-900 border border-white/10">
        {[
          { id: 'orders', label: `Замовлення${openCount ? ` (${openCount})` : ''}` },
          { id: 'products', label: `Товари (${products.length})` },
        ].map((t) => (
          <button key={t.id} onClick={() => setTab(t.id as any)} className={`min-h-11 px-4 py-2 rounded-xl text-sm font-bold ${tab === t.id ? 'bg-white text-black' : 'text-zinc-400'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {loading && <div className="h-32 rounded-2xl bg-zinc-900 animate-pulse" />}

      {tab === 'products' && <DogiPrices />}

      {!loading && tab === 'products' && (
        products.length === 0 ? (
          <div className="py-16 text-center rounded-2xl border border-dashed border-white/10">
            <Package size={36} className="mx-auto mb-3 text-zinc-600" />
            <p className="font-bold">Додайте перший товар</p>
            <p className="text-sm text-zinc-500 mt-1">Фото, назва, ціна і розміри — більше нічого не треба.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((p) => (
              <div key={p.id} className={`flex gap-4 p-3 rounded-2xl bg-zinc-950 border border-white/5 ${p.is_active ? '' : 'opacity-50'}`}>
                <div className="w-20 h-20 rounded-xl bg-zinc-900 overflow-hidden shrink-0">
                  {p.has_image ? <img src={productImageUrl(p)} alt="" className="w-full h-full object-cover" /> : <Package className="m-6 text-zinc-700" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold truncate">{p.title}</p>
                  <p className="text-sm text-zinc-400">{formatUah(p.price_uah)}{p.sizes.length ? `, розміри ${p.sizes.join(', ')}` : ''}</p>
                  {!p.is_active && <p className="text-xs text-zinc-500 mt-1">Прихований</p>}
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => setDraft({ id: p.id, title: p.title, price_uah: String(p.price_uah), sizes: p.sizes.join(', '), description: p.description, sort_order: String(p.sort_order ?? 0), is_active: p.is_active !== false, category: p.category || 'other', image: p.has_image ? undefined : null })}
                      className="px-3 py-1.5 rounded-lg bg-white/5 text-xs font-bold flex items-center gap-1"
                    >
                      <Pencil size={12} />Змінити
                    </button>
                    <button onClick={() => remove(p)} className="px-3 py-1.5 rounded-lg bg-white/5 text-xs font-bold text-zinc-400 flex items-center gap-1">
                      <Trash2 size={12} />Видалити
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {!loading && tab === 'orders' && (
        orders.length === 0 ? (
          <p className="py-16 text-center text-zinc-500">Замовлень ще немає.</p>
        ) : (
          <div className="space-y-3">
            {coachNames.length > 0 && (
              <label className="flex flex-wrap items-center gap-3 text-sm text-zinc-300">
                Тренер
                <select value={coach} onChange={(e) => setCoach(e.target.value)} className="min-h-11 rounded-xl bg-zinc-900 border border-white/20 px-3 text-sm font-bold text-white">
                  <option value="">Усі</option>
                  {coachNames.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            )}
            {shown.map((o) => (
              <div key={o.id} className="p-4 rounded-2xl bg-zinc-950 border border-white/5 flex flex-col md:flex-row md:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-bold">№{o.id}. {o.product_title}{o.size ? `, ${o.size}` : ''} × {o.qty}, {formatUah(o.total_uah)}</p>
                  <p className="text-sm text-zinc-400">
                    {o.customer_name},{' '}
                    <a href={`tel:${o.phone}`} className="inline-flex items-center gap-1 text-white underline underline-offset-2"><Phone size={12} />{o.phone}</a>
                  </p>
                  <p className="text-sm text-zinc-500">
                    {o.delivery === 'nova_poshta' ? `Нова пошта: ${o.np_city}, ${o.np_branch}` : 'Самовивіз у клубі'}
                    {o.comment ? `. ${o.comment}` : ''}
                  </p>
                  {o.options && <p className="text-sm text-zinc-300">{o.options}</p>}
                  {o.coach_name && <p className="text-sm font-bold text-white">Тренер: {o.coach_name}</p>}
                  <p className="text-xs text-zinc-600 mt-1">{new Date(o.created_at).toLocaleString('uk-UA')}</p>
                </div>
                <select
                  value={o.status}
                  onChange={(e) => setStatus(o.id, e.target.value)}
                  className="rounded-xl bg-zinc-900 border border-white/10 px-3 py-2.5 text-sm font-bold"
                  aria-label={`Статус замовлення ${o.id}`}
                >
                  {Object.entries(ORDER_STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
            ))}
          </div>
        )
      )}

      {draft && <ProductForm draft={draft} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); load(); }} />}
    </div>
  );
};

export default AdminShop;
