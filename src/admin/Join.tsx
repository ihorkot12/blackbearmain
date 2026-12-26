import { useMemo, useState } from 'react';
import { Check, Copy, Download, Send, Trash2 } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { toast } from 'sonner';
import { Empty, Loading, Title, box, field, ghost, label, red, sendAdmin, useAdmin } from './ui';

const LINK = 'https://shin-karate.kyiv.ua/register-member';
const TEXT = `Кабінет Black Bear Dojo: розклад, відвідування, оплата, події. Зареєструйте дитину, це дві хвилини: ${LINK}`;
const makeQr = () => { const q = qrcode(0, 'M'); q.addData(LINK); q.make(); return q; };

/** Один QR на всіх і звірка: хто з клубу вже в системі, а кого ще чекаємо. */
export const Join = () => {
  const { data, failed, load } = useAdmin('/api/admin/roster');
  const [names, setNames] = useState('');
  const [group, setGroup] = useState('');
  const [busy, setBusy] = useState(false);
  const qr = useMemo(makeQr, []);
  const size = qr.getModuleCount();
  const path = useMemo(() => { let d = ''; for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return d; }, [qr, size]);
  const copy = async () => { try { await navigator.clipboard.writeText(TEXT); toast.success('Текст із посиланням скопійовано'); } catch { toast.error('Не скопіювалось'); } };
  const share = async () => { if (navigator.share) { try { await navigator.share({ text: TEXT }); } catch { /* закрили вікно */ } } else copy(); };
  const poster = async () => {
    const c = document.createElement('canvas'); c.width = 1240; c.height = 1754;
    const g = c.getContext('2d')!;
    await document.fonts?.ready;
    g.fillStyle = '#000'; g.fillRect(0, 0, 1240, 1754); g.fillStyle = '#C8102E'; g.fillRect(0, 0, 1240, 26);
    const font = getComputedStyle(document.body).fontFamily;
    const put = (t: string, y: number, px: number, weight = 900, color = '#fff') => { g.fillStyle = color; g.font = `${weight} ${px}px ${font}`; g.textAlign = 'center'; g.fillText(t, 620, y); };
    const logo = new Image();
    logo.src = '/bbd-emblem.svg';
    await logo.decode().catch(() => {});
    if (logo.naturalWidth) g.drawImage(logo, 520, 70, 200, 200);
    put('BLACK BEAR DOJO', 350, 56, 900, '#ff4d63'); put('Кабінет клубу', 466, 104);
    put('Наведіть камеру телефона', 546, 46, 500, '#d4d4d8');
    const cell = Math.floor(720 / size), box0 = cell * size, x0 = Math.floor((1240 - box0) / 2), y0 = 650;
    g.fillStyle = '#fff'; g.fillRect(x0 - 50, y0 - 50, box0 + 100, box0 + 100); g.fillStyle = '#000';
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (qr.isDark(y, x)) g.fillRect(x0 + x * cell, y0 + y * cell, cell, cell);
    const y1 = y0 + box0 + 140;
    put('Розклад, відвідування, оплата, події', y1, 48, 700); put('Реєстрація займає дві хвилини', y1 + 70, 42, 500, '#d4d4d8'); put('shin-karate.kyiv.ua/register-member', y1 + 142, 38, 600, '#d4d4d8');
    const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'plakat-reiestratsiia.png'; a.click();
  };
  const add = async (e: any) => { e.preventDefault(); setBusy(true); const out = await sendAdmin('POST', '/api/admin/roster', { names, group_id: group }); setBusy(false); if (out) { toast.success(`Додано: ${out.added}${out.skipped ? `, уже були: ${out.skipped}` : ''}`); setNames(''); load(); } };
  const missing = (data?.rows || []).filter((r: any) => !r.found);
  const found = (data?.rows || []).filter((r: any) => r.found);
  const copyMissing = async () => { try { await navigator.clipboard.writeText(missing.map((r: any) => r.name).join('\n')); toast.success('Список скопійовано'); } catch { toast.error('Не скопіювалось'); } };
  return (
    <div className="max-w-4xl space-y-6 pb-10">
      <Title text="Один QR для батьків і список тих, хто ще не зареєструвався.">Реєстрація клубу</Title>
      <section className={`${box} grid items-center gap-6 p-5 sm:grid-cols-[220px_minmax(0,1fr)] sm:p-6`}>
        <svg viewBox={`-3 -3 ${size + 6} ${size + 6}`} role="img" aria-label="QR-код реєстрації" className="mx-auto w-full max-w-[220px] rounded-2xl bg-white" shapeRendering="crispEdges"><path d={path} fill="#000" /></svg>
        <div className="space-y-2">
          <p className="mb-3 text-zinc-300">Повісьте плакат у залі або надішліть посилання в групу батьків. Нові анкети приходять у «Реєстрації», там ви їх приймаєте.</p>
          <button type="button" onClick={share} className={`${red} w-full`}><Send size={18} />Надіслати посилання</button>
          <div className="grid grid-cols-2 gap-2"><button type="button" onClick={copy} className={ghost}><Copy size={17} />Копіювати</button><button type="button" onClick={poster} className={ghost}><Download size={17} />Плакат</button></div>
        </div>
      </section>
      {!data ? <Loading failed={failed} load={load} /> : (
        <>
          <section className={`${box} p-5`}>
            <h3 className="text-lg font-bold">Звірка списку</h3>
            <p className="mt-1 text-zinc-400">Вставте імена всіх, хто займається: кожен з нового рядка. Система сама знайде зареєстрованих.</p>
            <form onSubmit={add} className="mt-4 space-y-4">
              <label className={label}>Імена і прізвища<textarea required rows={6} value={names} onChange={(e) => setNames(e.target.value)} placeholder={'Шевченко Марія\nБондар Артем'} className={`${field} h-auto py-3`} /></label>
              <label className={label}>Група<select value={group} onChange={(e) => setGroup(e.target.value)} className={field}><option value="">Без групи</option>{data.groups.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
              <button disabled={busy} className={`${red} w-full sm:w-auto`}>Додати до звірки</button>
            </form>
          </section>
          {data.rows.length === 0 ? <Empty>У системі зараз {data.registered}. Додайте список, щоб побачити, кого бракує.</Empty> : (
            <>
              <section>
                <div className="mb-2 flex items-center justify-between px-1"><h3 className="text-lg font-bold">Ще не зареєструвались: {missing.length}</h3>{missing.length > 0 && <button type="button" onClick={copyMissing} className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-zinc-300"><Copy size={16} />Копіювати</button>}</div>
                <div className="mb-3 h-2.5 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`Зареєстровано ${found.length} з ${data.rows.length}`}><div className="h-full bg-emerald-500" style={{ width: `${(found.length / data.rows.length) * 100}%` }} /></div>
                {missing.length === 0 ? <Empty>Усі зі списку вже в системі.</Empty> : <ul className={`${box} divide-y divide-white/10`}>{missing.map((r: any) => <li key={r.id} className="flex items-center justify-between gap-3 py-2 pl-5 pr-2"><span className="min-w-0"><span className="block truncate font-bold">{r.name}</span>{r.group_name && <span className="block text-sm text-zinc-400">{r.group_name}</span>}</span><button type="button" aria-label={`Прибрати зі звірки: ${r.name}`} onClick={async () => { if (await sendAdmin('DELETE', `/api/admin/roster/${r.id}`)) load(); }} className="flex h-11 w-11 items-center justify-center text-zinc-500"><Trash2 size={17} /></button></li>)}</ul>}
              </section>
              {found.length > 0 && <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-zinc-300">Уже в системі: {found.length}</summary><ul className={`${box} mt-2 divide-y divide-white/10`}>{found.map((r: any) => <li key={r.id} className="flex items-center gap-3 px-5 py-3"><Check size={17} className="shrink-0 text-emerald-400" /><span>{r.name}{r.found.waiting && <span className="text-amber-300">, анкета чекає на прийняття</span>}</span></li>)}</ul></details>}
              {data.extra.length > 0 && <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-zinc-300">Є в системі, але немає у списку: {data.extra.length}</summary><p className="mt-1 text-zinc-300">{data.extra.map((p: any) => p.name).join(', ')}</p></details>}
            </>
          )}
        </>
      )}
    </div>
  );
};
