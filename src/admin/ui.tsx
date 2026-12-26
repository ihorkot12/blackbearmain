import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';

/** Спільне для нових екранів адмінки: запити, стани завантаження, поля. */
export const adminHeaders = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` });
export const field = 'mt-1.5 h-12 w-full min-w-0 rounded-2xl border border-white/15 bg-black px-4 text-base text-white outline-none focus:border-white/50 [color-scheme:dark]';
export const label = 'block min-w-0 text-sm font-semibold text-zinc-300';
export const box = 'rounded-3xl border border-white/10 bg-zinc-900/50';
export const red = 'flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#C8102E] px-6 font-bold disabled:opacity-50';
export const ghost = 'flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-white/15 px-5 font-semibold disabled:opacity-50';
export const chip = (on: boolean) => `min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${on ? 'bg-white text-black' : 'border border-white/15 text-zinc-200'}`;
export const dayText = (iso: string, weekday = false) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('uk-UA', { ...(weekday ? { weekday: 'long' } : {}), day: 'numeric', month: 'long' });

export function useAdmin<T = any>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    const res = await fetch(url, { headers: adminHeaders() }).catch(() => null);
    const out = res?.ok ? await res.json().catch(() => null) : null;
    if (out) setData(out); else setFailed(true);
  }, [url]);
  useEffect(() => { load(); }, [load]);
  return { data, setData, failed, load };
}
/** Запит на зміну: показує помилку сервера словами, повертає відповідь або null. */
export async function sendAdmin(method: string, url: string, body?: any): Promise<any | null> {
  const res = await fetch(url, { method, headers: adminHeaders(), body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => null);
  const out = await res?.json().catch(() => ({}));
  if (!res?.ok) { toast.error(out?.error || 'Немає звʼязку. Не збережено'); return null; }
  return out || {};
}
export const Loading = ({ failed, load, text = 'Не завантажилось' }: { failed: boolean; load: () => void; text?: string }) => failed
  ? <div className={`${box} p-8 text-center`}><p className="font-semibold">{text}</p><button type="button" onClick={load} className="mt-4 h-12 rounded-2xl bg-white px-6 font-bold text-black">Спробувати ще раз</button></div>
  : <div className="flex h-60 items-center justify-center"><RefreshCw className="animate-spin text-red-600" size={34} /></div>;
export const Title = ({ children, text }: { children: ReactNode; text?: string }) => <header><h2 className="text-3xl font-black tracking-tight lg:text-4xl">{children}</h2>{text && <p className="mt-1 max-w-2xl text-zinc-400">{text}</p>}</header>;
export const Empty = ({ children }: { children: ReactNode }) => <p className={`${box} px-5 py-5 text-zinc-400`}>{children}</p>;
export const Sheet = ({ title, text, onClose, children }: { title: string; text?: string; onClose: () => void; children: ReactNode }) => {
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, [onClose]);
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/85 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-white/10 bg-zinc-950 p-5 pb-8 text-white sm:rounded-3xl sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="text-2xl font-black leading-tight">{title}</h3>{text && <p className="mt-1 text-zinc-400">{text}</p>}</div><button type="button" onClick={onClose} aria-label="Закрити" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10"><X size={18} /></button></div>
        {children}
      </div>
    </div>
  );
};
