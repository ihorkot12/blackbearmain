import { useCallback, useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` });

/** Кошик: видалені учні й заявки лежать 30 днів разом з оплатами та відвідуванням. */
export const Trash = () => {
  const [items, setItems] = useState<any[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(0);
  const load = useCallback(() => {
    setFailed(false);
    fetch('/api/admin/trash', { headers: headers() }).then((r) => (r.ok ? r.json() : Promise.reject())).then(setItems).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const restore = async (item: any) => {
    setBusy(item.id);
    const res = await fetch(`/api/admin/trash/${item.id}/restore`, { method: 'POST', headers: headers() }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    if (res?.ok) toast.success(`Повернуто: ${data.title}`); else toast.error(data?.error || 'Немає звʼязку. Спробуйте ще раз');
    setBusy(0);
    load();
  };
  const left = (iso: string) => Math.max(0, 30 - Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));

  return (
    <div className="space-y-6">
      <header><h2 className="text-3xl font-black tracking-tight lg:text-4xl">Кошик</h2><p className="mt-1 text-zinc-400">Видалені учні й заявки лежать тут 30 днів. Учень повертається разом з оплатами, відвідуванням і балами.</p></header>
      {failed && <div className="rounded-3xl border border-white/10 p-6 text-center"><p>Не вдалося відкрити кошик</p><button type="button" onClick={load} className="mt-4 h-12 rounded-2xl bg-white px-6 font-bold text-black">Спробувати ще раз</button></div>}
      {items && items.length === 0 && <p className="rounded-3xl border border-white/10 px-5 py-8 text-center text-zinc-400">Кошик порожній</p>}
      {items && items.length > 0 && (
        <ul className="divide-y divide-white/10 overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50">
          {items.map((item) => (
            <li key={item.id} className="flex min-h-16 items-center gap-4 px-5 py-3">
              <div className="min-w-0 flex-1"><p className="truncate font-bold">{item.title}</p><p className="text-sm text-zinc-400">{[new Date(item.created_at).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' }), item.deleted_by, `ще ${left(item.created_at)} дн.`].filter(Boolean).join(', ')}</p></div>
              <button type="button" disabled={busy === item.id} onClick={() => restore(item)} className="flex min-h-12 shrink-0 items-center gap-2 rounded-2xl bg-white px-5 font-bold text-black disabled:opacity-50"><RotateCcw size={17} />Повернути</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
