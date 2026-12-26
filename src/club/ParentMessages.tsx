import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronRight, ClipboardCheck, CreditCard, Megaphone, MessageSquare, Phone, Send, Trophy } from 'lucide-react';
import { toast } from 'sonner';

export type CoachContact = { name?: string; phone?: string; telegram?: string };
const dayOf = (v: any) => new Date(v).toDateString();
const time = (v: any) => new Date(v).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
const day = (v: any) => (dayOf(v) === dayOf(new Date()) ? 'Сьогодні' : new Date(v).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' }));

/** Подзвонити або написати тренеру: однакові кнопки в розкладі й чаті. */
export const CoachLine = ({ coach, onChat }: { coach: CoachContact; onChat?: () => void }) => {
  const round = 'flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-white/15 px-3 text-sm font-semibold text-white hover:border-white/40';
  if (!coach.name && !coach.phone && !coach.telegram && !onChat) return null;
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <div className="text-sm text-zinc-400">Тренер</div>
        <div className="truncate font-bold">{coach.name || 'Black Bear Dojo'}</div>
      </div>
      {coach.phone && <a href={`tel:${coach.phone.replace(/[^\d+]/g, '')}`} aria-label="Подзвонити тренеру" className={round}><Phone size={18} /></a>}
      {coach.telegram && <a href={`https://t.me/${coach.telegram}`} target="_blank" rel="noopener noreferrer" className={round}>Telegram</a>}
      {onChat && <button type="button" onClick={onChat} aria-label="Написати тренеру" className={round}><MessageSquare size={18} /></button>}
    </div>
  );
};

const KINDS: Record<string, { icon: any; tab?: string }> = {
  payment: { icon: CreditCard, tab: 'payments' }, attendance: { icon: Calendar, tab: 'attendance' }, absence: { icon: Calendar, tab: 'attendance' },
  achievement: { icon: Trophy, tab: 'progress' }, homework: { icon: ClipboardCheck, tab: 'homework' }, homework_review: { icon: ClipboardCheck, tab: 'homework' }, message: { icon: MessageSquare, tab: 'chat' }, health: { icon: ClipboardCheck, tab: 'overview' },
};

type Props = {
  view: 'chat' | 'club';
  onView: (view: 'chat' | 'club') => void;
  messages: any[];
  onSend: (text: string) => Promise<boolean>;
  notifications: any[];
  announcements: any[];
  unread: number;
  coach: CoachContact;
  onOpen: (notification: any, tab?: string) => void;
};

/** Два окремі списки: розмова з тренером і новини клубу. */
export const ParentMessages = ({ view, onView, messages, onSend, notifications, announcements, unread, coach, onOpen }: Props) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [all, setAll] = useState(false);
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => { if (view === 'chat' && feed.current) feed.current.scrollTop = feed.current.scrollHeight; }, [messages.length, view]);

  const send = async () => {
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    const ok = await onSend(content);
    setSending(false);
    if (ok) setText(''); else toast.error('Не надіслано. Перевірте інтернет і спробуйте ще раз');
  };
  const shown = all ? notifications : notifications.slice(0, 8);

  return (
    <div className="space-y-4">
      <h2 className="text-3xl font-black tracking-tight">Повідомлення</h2>
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-white/[0.06] p-1 lg:max-w-md" role="tablist">
        {([['chat', 'Чат з тренером', 0], ['club', 'Від клубу', unread]] as const).map(([key, label, count]) => (
          <button key={key} type="button" role="tab" aria-selected={view === key} onClick={() => onView(key)} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl text-[15px] font-semibold ${view === key ? 'bg-white text-black' : 'text-zinc-300'}`}>
            {label}
            {count > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C8102E] px-1.5 text-xs font-bold text-white">{count}</span>}
          </button>
        ))}
      </div>

      {view === 'chat' ? (
        <section className="flex h-[calc(100dvh-20rem)] min-h-[340px] flex-col overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50 lg:h-[calc(100vh-20rem)]">
          <div className="border-b border-white/10 px-4 py-3"><CoachLine coach={coach} /></div>
          <div ref={feed} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
            {messages.length === 0 && <p className="pt-8 text-center text-zinc-400">Напишіть тренеру: питання, прохання чи причину пропуску.</p>}
            {messages.map((m, i) => {
              const mine = m.sender_type === 'parent';
              return (
                <div key={m.id || i}>
                  {(i === 0 || dayOf(messages[i - 1].created_at) !== dayOf(m.created_at)) && <div className="py-3 text-center text-xs text-zinc-500">{day(m.created_at)}</div>}
                  <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-[15px] leading-snug text-white ${mine ? 'rounded-br-md bg-[#C8102E]' : 'rounded-bl-md bg-white/10'}`}>
                      <p className="whitespace-pre-wrap break-words">{m.content}</p>
                      <div className={`mt-1 text-right text-xs ${mine ? 'text-white/70' : 'text-zinc-400'}`}>{time(m.created_at)}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-end gap-2 border-t border-white/10 p-3">
            <textarea value={text} rows={text.length > 50 ? 3 : 1} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 1024) { e.preventDefault(); send(); } }} placeholder="Напишіть тренеру" aria-label="Повідомлення тренеру" className="min-h-12 min-w-0 flex-1 resize-none rounded-2xl border border-white/10 bg-black px-4 py-3 text-base outline-none focus:border-white/40" />
            <button type="button" onClick={send} disabled={!text.trim() || sending} aria-label="Надіслати" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#C8102E] text-white disabled:opacity-40"><Send size={20} /></button>
          </div>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section>
            {notifications.length === 0 ? <p className="rounded-3xl border border-white/10 bg-zinc-900/50 px-5 py-6 text-zinc-400">Сповіщень ще немає.</p> : (
              <ul className="divide-y divide-white/10 overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50">
                {shown.map((n, i) => {
                  const kind = KINDS[n.type] || { icon: Megaphone };
                  const body = (
                    <>
                      <kind.icon size={20} strokeWidth={1.8} className="mt-0.5 shrink-0 text-zinc-400" />
                      <span className="min-w-0 flex-1">
                        <span className={`block text-[15px] leading-snug ${n.fresh ? 'font-semibold text-white' : 'text-zinc-300'}`}>{n.message}</span>
                        <span className="mt-1 block text-sm text-zinc-500">{day(n.created_at)}, {time(n.created_at)}</span>
                      </span>
                      {n.fresh && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#C8102E]" aria-label="Нове" />}
                      {kind.tab && <ChevronRight size={18} className="mt-0.5 shrink-0 text-zinc-600" />}
                    </>
                  );
                  return (
                    <li key={n.id || i}>
                      {kind.tab ? <button type="button" onClick={() => onOpen(n, kind.tab)} className="flex w-full items-start gap-3 px-5 py-4 text-left hover:bg-white/[0.04]">{body}</button> : <div className="flex items-start gap-3 px-5 py-4">{body}</div>}
                    </li>
                  );
                })}
              </ul>
            )}
            {notifications.length > 8 && !all && <button type="button" onClick={() => setAll(true)} className="mt-2 min-h-11 w-full text-sm font-semibold text-zinc-400">Показати всі ({notifications.length})</button>}
          </section>
          <section>
            <h3 className="mb-2 px-1 text-lg font-bold">Оголошення</h3>
            {announcements.length === 0 ? <p className="rounded-3xl border border-white/10 bg-zinc-900/50 px-5 py-6 text-zinc-400">Оголошень немає.</p> : (
              <ul className="space-y-3">
                {announcements.slice(0, 10).map((a) => (
                  <li key={a.id} className="rounded-3xl border border-white/10 bg-zinc-900/50 p-5">
                    <div className="font-bold">{a.title}</div>
                    <div className="text-sm text-zinc-500">{day(a.created_at)}</div>
                    <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-zinc-300">{a.content}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
