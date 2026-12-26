import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

// Відмітка без звʼязку: у залі-сховищі інтернет зникає. У телефоні лишаються тільки номер учня, день і статус, без імен.
const KEY = 'bb_pending_marks';
type Mark = { participant_id: number; date: string; status: string };

const read = (): Mark[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (marks: Mark[]) => {
  try { if (marks.length) localStorage.setItem(KEY, JSON.stringify(marks)); else localStorage.removeItem(KEY); } catch { /* приватний режим */ }
  window.dispatchEvent(new Event('bb-pending-marks'));
};
const same = (a: Mark, b: Mark) => a.participant_id === b.participant_id && a.date === b.date;

export const keepMarks = (marks: Mark[]) => write([...read().filter((old) => !marks.some((m) => same(m, old))), ...marks]);
export const dropMarks = (marks: Array<Pick<Mark, 'participant_id' | 'date'>>) => { const left = read().filter((old) => !marks.some((m) => same(m as Mark, old))); if (left.length !== read().length) write(left); };
export const pendingFor = (date: string) => Object.fromEntries(read().filter((m) => m.date === date).map((m) => [m.participant_id, m.status]));
export const clearMarks = () => write([]);

let sending = false;
/** Надсилає все, що чекає. Повертає true, якщо щось надіслано. */
export const sendMarks = async (): Promise<boolean> => {
  const marks = read();
  if (sending || !marks.length || !localStorage.getItem('admin_token')) return false;
  sending = true;
  try {
    const res = await fetch('/api/coach/attendance/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('admin_token')}` },
      body: JSON.stringify({ attendance_records: marks }),
    });
    if (res.ok) {
      // Поки надсилали, тренер міг змінити відмітку: такі лишаються в черзі.
      write(read().filter((now) => !marks.some((m) => same(m, now) && m.status === now.status)));
      toast.success(`Звʼязок є. Відмітки надіслано: ${marks.length}`);
      return true;
    }
    if (res.status === 403 || res.status === 400) { write([]); toast.error('Частину відміток не прийнято. Перевірте групу ще раз'); }
    return false;
  } catch { return false; } finally { sending = false; }
};

export const usePendingMarks = (onSent: () => void) => {
  const [count, setCount] = useState(read().length);
  const flush = useCallback(async () => { if (await sendMarks()) onSent(); }, [onSent]);
  useEffect(() => {
    const refresh = () => setCount(read().length);
    const wake = () => { if (document.visibilityState === 'visible') flush(); };
    window.addEventListener('bb-pending-marks', refresh);
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', wake);
    const timer = window.setInterval(() => { if (read().length) flush(); }, 20000);
    flush();
    return () => { window.removeEventListener('bb-pending-marks', refresh); window.removeEventListener('online', flush); document.removeEventListener('visibilitychange', wake); window.clearInterval(timer); };
  }, [flush]);
  return { count, flush };
};
