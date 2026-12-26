import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, MessageSquare, Phone, Search, Send } from 'lucide-react';
import { toast } from 'sonner';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}` });
const dayOf = (v: any) => new Date(v).toDateString();
const time = (v: any) => new Date(v).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
const day = (v: any) => {
  const d = new Date(v), now = new Date(), y = new Date(); y.setDate(y.getDate() - 1);
  if (dayOf(d) === dayOf(now)) return 'Сьогодні';
  if (dayOf(d) === dayOf(y)) return 'Вчора';
  return d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
};
const when = (v: any) => (dayOf(v) === dayOf(new Date()) ? time(v) : new Date(v).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' }));

/** Чати з батьками: спочатку ті, що чекають відповіді. На телефоні список і розмова на весь екран по черзі. */
export const Chats = ({ role, initialAction, onActionComplete }: { role: string; initialAction?: string | null; onActionComplete?: () => void }) => {
  const [chats, setChats] = useState<any[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [openId, setOpenId] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[] | null>(null);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [sending, setSending] = useState(false);
  const feed = useRef<HTMLDivElement>(null);
  const current = chats.find((c) => c.id === openId) || null;

  const loadChats = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/chats', { headers: headers() });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setChats(Array.isArray(data) ? data : []);
      setState('ready');
    } catch { setState((s) => (s === 'ready' ? s : 'error')); }
  }, []);
  const loadMessages = useCallback(async (id: number) => {
    try {
      const res = await fetch(`/api/messages/${id}`, { headers: headers() });
      const data = res.ok ? await res.json() : null;
      if (Array.isArray(data)) setMessages((old) => (old && old.length === data.length ? old : data));
    } catch { /* наступна спроба за кілька секунд */ }
  }, []);

  useEffect(() => {
    loadChats();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') loadChats(); }, 20000);
    return () => clearInterval(timer);
  }, [loadChats]);
  useEffect(() => {
    setMessages(null);
    if (!openId) return;
    loadMessages(openId);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') loadMessages(openId); }, 5000);
    return () => clearInterval(timer);
  }, [openId, loadMessages]);
  useEffect(() => { if (feed.current) feed.current.scrollTop = feed.current.scrollHeight; }, [messages]);

  useEffect(() => {
    if (state !== 'ready' || !initialAction) return;
    const m = initialAction.match(/^remind_(debt|churn):(\d+)/);
    const chat = m && chats.find((c) => c.id === Number(m[2]));
    if (m && chat) {
      setOpenId(chat.id);
      setText(m[1] === 'debt'
        ? `Доброго дня! Нагадуємо про оплату за навчання для ${chat.name}. Дякуємо!`
        : `Доброго дня! Давно не бачили ${chat.name} на тренуваннях. Все гаразд?`);
    }
    const direct = initialAction.match(/^chat:(\d+)$/);
    if (direct) setOpenId(Number(direct[1]));
    onActionComplete?.();
  }, [state, initialAction, chats]);

  const send = async () => {
    const content = text.trim();
    if (!content || !openId || sending) return;
    setSending(true);
    try {
      const res = await fetch('/api/messages', { method: 'POST', headers: headers(), body: JSON.stringify({ participant_id: openId, content, sender_type: role === 'admin' ? 'admin' : 'coach' }) });
      if (!res.ok) throw new Error();
      setText('');
      await Promise.all([loadMessages(openId), loadChats()]);
    } catch { toast.error('Не надіслано. Перевірте інтернет і спробуйте ще раз'); } finally { setSending(false); }
  };
  const closeChat = async () => {
    if (!openId) return;
    const res = await fetch(`/api/admin/chats/${openId}/done`, { method: 'POST', headers: headers() }).catch(() => null);
    if (!res?.ok) { toast.error('Не вдалося. Спробуйте ще раз'); return; }
    loadChats();
  };
  const clearAll = async () => {
    if (!window.confirm('Видалити всю переписку з усіма вашими учнями? Повернути її не можна.')) return;
    try {
      const res = await fetch('/api/messages', { method: 'DELETE', headers: headers() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error);
      setMessages([]);
      toast.success('Переписку видалено');
      loadChats();
    } catch (e: any) { toast.error(e.message || 'Не вдалося видалити'); }
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats
      .filter((c) => !q || `${c.name} ${c.parent_name || ''} ${c.group_name || ''}`.toLowerCase().includes(q))
      .sort((a, b) => Number(b.waiting) - Number(a.waiting));
  }, [chats, query]);
  const waiting = chats.filter((c) => c.waiting).length;
  const quick = ['Дякую, побачили.', 'Чекаємо на тренуванні.', 'Зателефоную вам сьогодні.'];

  return (
    <div className="grid gap-4 lg:h-[calc(100vh-11rem)] lg:min-h-[480px] lg:grid-cols-[340px_minmax(0,1fr)]">
      <section className={`${openId ? 'hidden lg:flex' : 'flex'} min-h-0 flex-col`}>
        <h2 className="text-3xl font-black tracking-tight">Чати</h2>
        <p className="mb-3 mt-1 text-sm text-zinc-400">{waiting ? `Чекають відповіді: ${waiting}` : 'Усім відповіли'}</p>
        <label className="relative mb-3 block">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Дитина, батьки або група" aria-label="Пошук чату" className="h-12 w-full rounded-2xl border border-white/10 bg-zinc-900 pl-11 pr-4 text-base outline-none focus:border-white/40" />
        </label>
        {state === 'loading' && <p className="p-6 text-center text-zinc-400">Завантажуємо чати</p>}
        {state === 'error' && <button type="button" onClick={loadChats} className="h-12 rounded-2xl bg-white font-bold text-black">Не завантажилось. Ще раз</button>}
        {state === 'ready' && (
          <ul className="min-h-0 flex-1 divide-y divide-white/10 overflow-y-auto rounded-3xl border border-white/10 bg-zinc-900/50">
            {shown.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => { setOpenId(c.id); setText(''); window.scrollTo({ top: 0 }); }} aria-current={c.id === openId ? 'true' : undefined} className={`flex min-h-[72px] w-full items-center gap-3 px-4 py-3 text-left transition-colors ${c.id === openId ? 'bg-white/10' : 'hover:bg-white/[0.04]'}`}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 font-bold">{c.name?.[0]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-semibold">{c.name}</span>
                      {c.last_at && <span className="shrink-0 text-xs text-zinc-500">{when(c.last_at)}</span>}
                    </span>
                    <span className={`block truncate text-sm ${c.waiting ? 'font-semibold text-white' : 'text-zinc-500'}`}>{c.last_text ? `${c.last_from === 'parent' ? '' : 'Ви: '}${c.last_text}` : c.group_name || 'Без групи'}</span>
                  </span>
                  {c.waiting && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#C8102E]" aria-label="Чекає відповіді" />}
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="p-8 text-center text-zinc-400">Нікого не знайдено</li>}
          </ul>
        )}
        {state === 'ready' && chats.some((c) => c.last_at) && <button type="button" onClick={clearAll} className="mt-2 min-h-11 text-sm text-zinc-500 hover:text-red-500">Видалити всю переписку</button>}
      </section>

      <section className={`${openId ? 'flex' : 'hidden lg:flex'} h-[calc(100dvh-13rem)] min-h-0 flex-col overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50 lg:h-auto`}>
        {current ? (
          <>
            <div className="flex items-center gap-3 border-b border-white/10 p-3">
              <button type="button" onClick={() => setOpenId(null)} aria-label="До списку чатів" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10 lg:hidden"><ArrowLeft size={20} /></button>
              <div className="min-w-0 flex-1 lg:pl-3">
                <div className="truncate font-bold">{current.name}</div>
                <div className="truncate text-sm text-zinc-400">{[current.parent_name, current.group_name].filter(Boolean).join(', ')}</div>
              </div>
              {current.phone && <a href={`tel:${String(current.phone).replace(/[^\d+]/g, '')}`} aria-label="Подзвонити батькам" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10 hover:border-white/30"><Phone size={18} /></a>}
            </div>
            <div ref={feed} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
              {messages === null && <p className="pt-10 text-center text-zinc-500">Завантажуємо</p>}
              {messages?.length === 0 && <p className="pt-10 text-center text-zinc-400">Ще не писали. Повідомлення прийде батькам у кабінет і Telegram.</p>}
              {messages?.map((m, i) => {
                const mine = m.sender_type !== 'parent';
                return (
                  <div key={m.id || i}>
                    {(i === 0 || dayOf(messages[i - 1].created_at) !== dayOf(m.created_at)) && <div className="py-3 text-center text-xs text-zinc-500">{day(m.created_at)}</div>}
                    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-[15px] leading-snug ${mine ? 'rounded-br-md bg-[#C8102E] text-white' : 'rounded-bl-md bg-white/10 text-white'}`}>
                        <p className="whitespace-pre-wrap break-words">{m.content}</p>
                        <div className={`mt-1 text-right text-xs ${mine ? 'text-white/70' : 'text-zinc-400'}`}>{time(m.created_at)}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="border-t border-white/10 p-3">
              {!text && current.waiting && (
                <div className="mb-2 flex gap-2 overflow-x-auto">
                  <button type="button" onClick={closeChat} className="min-h-10 shrink-0 rounded-full bg-white px-4 text-sm font-bold text-black">Відповідь не потрібна</button>
                  {quick.map((q) => <button key={q} type="button" onClick={() => setText(q)} className="min-h-10 shrink-0 rounded-full border border-white/15 px-4 text-sm font-medium text-zinc-300 hover:text-white">{q}</button>)}
                </div>
              )}
              <div className="flex items-end gap-2">
                <textarea value={text} rows={text.length > 60 ? 3 : 1} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 1024) { e.preventDefault(); send(); } }} placeholder="Повідомлення батькам" aria-label="Повідомлення батькам" className="min-h-12 min-w-0 flex-1 resize-none rounded-2xl border border-white/10 bg-black px-4 py-3 text-base outline-none focus:border-white/40" />
                <button type="button" onClick={send} disabled={!text.trim() || sending} aria-label="Надіслати" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#C8102E] text-white disabled:opacity-40"><Send size={20} /></button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center text-zinc-400">
            <MessageSquare size={36} strokeWidth={1.5} className="mb-3 text-zinc-600" />
            Оберіть чат зі списку
          </div>
        )}
      </section>
    </div>
  );
};
