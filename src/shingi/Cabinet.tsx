import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BELT_CODES, BELT_LABELS, beltCategory, type BeltCode } from '../../api/_shingi/belts';
import { feeInfo } from '../../api/_shingi/fee';
import { blockRule, groupKeyOf, groupLabel, plausibilityWarnings, resolveBlock } from '../../api/_shingi/rules';
import { ApiError, ageOnDate, errorText, fmtDate, fmtMoney, kyivToday, sg } from './api';
import { Badge, BeltDot, Card, H2, Label, Shell, Spinner, Stepper, btnCls, display, inputCls, usePageSetup, useSession } from './ui';

const beltLabel = (belt?: string | null) => (belt && belt in BELT_LABELS ? BELT_LABELS[belt as BeltCode] : belt || '—');


const capitalize = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);

const PAY_STATUS_LABEL: Record<string, string> = {
  created: 'очікує оплати',
  processing: 'в обробці',
  success: 'сплачено',
  failure: 'не пройшла',
  expired: 'прострочено',
  reversed: 'повернуто',
};

const ENTRY_LABEL: Record<string, string> = {
  draft: 'Чернетка',
  submitted: 'Очікує оплати',
  paid: 'Оплачено',
  withdrawn: 'Знято',
  no_show: 'Не було на події',
  fought: 'Участь узято',
};
const ENTRY_TONE: Record<string, 'gold' | 'red' | 'green' | 'grey'> = {
  draft: 'grey',
  submitted: 'gold',
  paid: 'green',
  withdrawn: 'red',
  no_show: 'red',
  fought: 'green',
};

type Notice = { kind: 'ok' | 'err'; text: string } | null;

/** Повідомлення про результат дії: завжди перед очима, хоч де людина зараз на сторінці. */
const Toast = ({ notice, onClose }: { notice: Notice; onClose: () => void }) => {
  useEffect(() => {
    if (notice?.kind !== 'ok') return;
    const t = setTimeout(onClose, 7000);
    return () => clearTimeout(t);
  }, [notice, onClose]);
  if (!notice) return null;
  return (
    <div className="fixed inset-x-3 top-3 z-50 mx-auto max-w-xl" style={{ marginTop: 'env(safe-area-inset-top)' }} role={notice.kind === 'ok' ? 'status' : 'alert'}>
      <div className={`flex items-start gap-3 border-2 bg-[#0f0f0e] p-4 text-[16px] leading-snug ${notice.kind === 'ok' ? 'border-emerald-500' : 'border-[#e0343f]'}`}>
        <p className="flex-1">{notice.text}</p>
        <button type="button" onClick={onClose} aria-label="Закрити" className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center text-[22px] leading-none">×</button>
      </div>
    </div>
  );
};

const plural = (n: number, one: string, few: string, many: string) => {
  const d = n % 10, h = n % 100;
  return `${n} ${d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`;
};
const fightersWord = (n: number) => plural(n, 'боєць', 'бійці', 'бійців');
const daysWord = (n: number) => plural(n, 'день', 'дні', 'днів');

/** Куди потрапить боєць і чому, щоб розподіл був прозорий. */
const GroupLine = ({ age, sex, weight, belt, override = false, rule = false }: { age: number | null; sex: 'm' | 'f'; weight: number | null; belt: string; override?: boolean; rule?: boolean }) => {
  if (age === null || Number.isNaN(age)) return null;
  const block = resolveBlock(age, override);
  const key = groupKeyOf({ block, sex, age, weight_kg: weight && Number.isFinite(weight) ? weight : null, belt });
  return (
    <p className="mt-1 text-[14px] text-[#cfcfca]">
      Група: {groupLabel(key)}{rule && <span className="text-[#a3a39d]"> ({blockRule(age, override)})</span>}
    </p>
  );
};

const WarnLine = ({ warnings }: { warnings: string[] }) =>
  warnings.length > 0 ? <p className="mt-1 text-[14px] text-[#e7c14a]">{capitalize(warnings.join('; '))}</p> : null;

const RulesInfo = () => (
  <details className="border-t border-[#3a3a37] pt-4 text-[15px] leading-relaxed text-[#cfcfca]">
    <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-[#e7c14a]">Як формуються групи</summary>
    <ul className="mt-2 list-disc space-y-1.5 pl-5">
      <li>До 14 років боєць у блоці Kids, з 18 в Open. З 14 до 17 обираєте самі.</li>
      <li>Хлопці й дівчата окремо. У Kids рахуємо повні роки на день події.</li>
      <li>Вагу беремо ту, що ви вказали. Крок 5 кг у Kids і 10 кг в Open.</li>
      <li>Пояси: A від білого до 9 кю, B від 8 до 5 кю, C від 4 кю і дани.</li>
      <li>Якщо в групі один боєць, організатор підбере йому найближчу пару.</li>
    </ul>
  </details>
);

/* ───────────── форма одного бійця: і нового, і наявного ───────────── */

const EMPTY = { full_name: '', sex: 'm', age: '', birth_date: '', weight: '', belt: 'white', guardian_name: '', guardian_phone: '' };
type Form = typeof EMPTY;

const toForm = (f: any): Form => ({
  full_name: f.full_name || '', sex: f.sex || 'm', age: f.age_years === null || f.age_years === undefined ? '' : String(f.age_years), birth_date: f.birth_date || '',
  weight: f.weight_kg === null || f.weight_kg === undefined ? '' : String(f.weight_kg), belt: f.belt || 'white', guardian_name: f.guardian_name || '', guardian_phone: f.guardian_phone || '',
});
const toBody = (r: Form) => ({
  full_name: r.full_name, sex: r.sex, birth_date: r.birth_date || null, age_years: r.birth_date || r.age === '' ? null : Number(r.age),
  weight_kg: Number(String(r.weight).replace(',', '.')), belt: r.belt, guardian_name: r.guardian_name || null, guardian_phone: r.guardian_phone || null,
});

const FighterFields = ({ r, set, eventDate, locked = false }: { r: Form; set: (key: keyof Form, value: string) => void; eventDate: string; locked?: boolean }) => {
  const age = r.birth_date ? ageOnDate(r.birth_date, eventDate) : r.age === '' ? null : Number(r.age);
  const weight = r.weight === '' ? null : Number(String(r.weight).replace(',', '.'));
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
      <div className="col-span-2 sm:col-span-4">
        <Label text="Прізвище та ім’я"><input className={inputCls} value={r.full_name} onChange={(e) => set('full_name', e.target.value)} autoComplete="off" /></Label>
      </div>
      <Label text="Стать">
        <select className={inputCls} value={r.sex} disabled={locked} onChange={(e) => set('sex', e.target.value)}><option value="m">Чоловіча</option><option value="f">Жіноча</option></select>
      </Label>
      {r.birth_date ? (
        <Label text="Дата народження"><input className={inputCls} type="date" value={r.birth_date} disabled={locked} onChange={(e) => set('birth_date', e.target.value)} /></Label>
      ) : (
        <Label text="Повних років"><input className={inputCls} type="number" inputMode="numeric" min={4} max={60} value={r.age} disabled={locked} onChange={(e) => set('age', e.target.value)} /></Label>
      )}
      <Label text="Вага, кг"><input className={inputCls} inputMode="decimal" value={r.weight} disabled={locked} onChange={(e) => set('weight', e.target.value.replace(/[^\d.,]/g, ''))} /></Label>
      <Label text="Пояс">
        <select className={inputCls} value={r.belt} disabled={locked} onChange={(e) => set('belt', e.target.value)}>{BELT_CODES.map((b) => <option key={b} value={b}>{BELT_LABELS[b]}</option>)}</select>
      </Label>
      {age !== null && age >= 4 && age < 18 && (
        <>
          <div className="col-span-2"><Label text="Хто з батьків, необов’язково"><input className={inputCls} value={r.guardian_name} onChange={(e) => set('guardian_name', e.target.value)} autoComplete="off" /></Label></div>
          <div className="col-span-2"><Label text="Телефон батьків, необов’язково"><input className={inputCls} type="tel" inputMode="tel" value={r.guardian_phone} onChange={(e) => set('guardian_phone', e.target.value)} autoComplete="off" /></Label></div>
        </>
      )}
      {age !== null && age >= 4 && (
        <div className="col-span-full">
          <GroupLine age={age} sex={r.sex as 'm' | 'f'} weight={weight} belt={r.belt} rule />
          <WarnLine warnings={plausibilityWarnings({ age, weight_kg: weight, belt: r.belt })} />
        </div>
      )}
    </div>
  );
};

/* ───────────── додати бійців ───────────── */

const AddFighters = ({ event, solo, open: canSubmit, onSaved, onError }: {
  event: any; solo: boolean; open: boolean; onSaved: (text: string, ids: number[], submitNow: boolean) => void; onError: (text: string) => void;
}) => {
  const [tab, setTab] = useState<'one' | 'paste'>(solo ? 'one' : 'paste');
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ parsed: any[]; errors: any[] } | null>(null);
  const [form, setForm] = useState<Form>({ ...EMPTY });
  const [busy, setBusy] = useState(false);
  const eventDate = event?.event_date && !event.past ? event.event_date : kyivToday();
  const ageOf = (f: any) => (f.birth_date ? ageOnDate(f.birth_date, eventDate) : f.age_years);

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      onError(errorText(e));
    }
    setBusy(false);
  };

  const parse = () => guard(async () => setResult(await sg('fighters/parse', { method: 'POST', body: { text, event_id: event?.id } })));

  const saveParsed = () =>
    guard(async () => {
      if (!result) return;
      const fresh = result.parsed.filter((f) => !f.existing_id);
      const known = result.parsed.filter((f) => f.existing_id).map((f) => f.existing_id as number);
      let ids: number[] = [];
      if (fresh.length > 0) {
        const res = await sg<{ created: any[] }>('fighters/bulk', {
          method: 'POST',
          body: { fighters: fresh.map((f) => ({ full_name: f.full_name, sex: f.sex, birth_date: f.birth_date, age_years: f.age_years, weight_kg: f.weight_kg, belt: f.belt })) },
        });
        ids = res.created.map((c) => c.id);
      }
      setText('');
      setResult(null);
      onSaved(`Додано: ${fightersWord(ids.length)}${known.length ? `, ще ${known.length} вже у списку` : ''}.${canSubmit ? ' Ми їх відмітили, лишилось подати заявку.' : ''}`, [...ids, ...known], false);
    });

  const saveOne = () =>
    guard(async () => {
      const res = await sg<{ fighter: any }>('fighters', { method: 'POST', body: toBody(form) });
      setForm({ ...EMPTY });
      onSaved(`${res.fighter.full_name}: додано до списку.${canSubmit && !solo ? ' Лишилось подати заявку.' : ''}`, [res.fighter.id], solo && canSubmit);
    });

  return (
    <div className="space-y-4">
      {!solo && (
        <div className="grid grid-cols-2 gap-2">
          {[{ id: 'paste', label: 'Списком' }, { id: 'one', label: 'По одному' }].map((t) => (
            <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id as 'one' | 'paste')}
              className={`min-h-12 border text-[16px] font-semibold ${tab === t.id ? 'border-[#F2F2F0] bg-[#F2F2F0] text-black' : 'border-[#55554f] text-[#F2F2F0]'}`}>
              {t.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'one' && (
        <form onSubmit={(e) => { e.preventDefault(); saveOne(); }} className="space-y-5">
          <FighterFields r={form} set={(k, v) => setForm((f) => ({ ...f, [k]: v }))} eventDate={eventDate} />
          <button type="submit" className={`${btnCls()} w-full sm:w-auto`} disabled={busy || !form.full_name.trim() || (!form.age && !form.birth_date) || !form.weight}>
            {solo && canSubmit ? 'Зберегти й подати заявку' : 'Додати бійця'}
          </button>
        </form>
      )}

      {tab === 'paste' && (
        <div className="space-y-4">
          <Label text="Один боєць на рядок: прізвище, ім’я, вік, вага, пояс" hint="Порядок будь-який. Замість віку можна рік народження. Якщо ім’я не підкаже стать, допишіть ч або ж.">
            <textarea rows={6} className={inputCls} value={text} onChange={(e) => { setText(e.target.value); setResult(null); }}
              placeholder={'Іваненко Максим 12 38 8кю\nКоваль Софія, 10 років, 31 кг, жовтий\nПетренко Артем 2010, 62 кг, 4 кю'} />
          </Label>
          {!result && <button type="button" className={`${btnCls()} w-full sm:w-auto`} onClick={parse} disabled={busy || !text.trim()}>Перевірити список</button>}

          {result && (
            <div className="space-y-4">
              {result.errors.length > 0 && (
                <div className="space-y-1.5 border border-[#e0343f] p-3 text-[15px]" role="alert">
                  {result.errors.map((er) => <p key={er.line}><b>Рядок {er.line}:</b> {er.reason}. <span className="text-[#a3a39d]">{er.raw}</span></p>)}
                  <p className="text-[#cfcfca]">Виправте ці рядки вище й перевірте ще раз, інакше вони не додадуться.</p>
                </div>
              )}
              {result.parsed.length > 0 && (
                <>
                  <ul className="divide-y divide-[#3a3a37] border-y border-[#3a3a37]">
                    {result.parsed.map((f) => (
                      <li key={f.line} className="py-3">
                        <p className="text-[16px] font-semibold">{f.full_name}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[15px] text-[#cfcfca]">
                          <BeltDot belt={f.belt} label={beltLabel(f.belt)} />{f.sex === 'm' ? 'ч' : 'ж'}, {ageOf(f)} р., {f.weight_kg} кг, {beltLabel(f.belt)}
                        </p>
                        <GroupLine age={ageOf(f)} sex={f.sex} weight={f.weight_kg} belt={f.belt} />
                        <WarnLine warnings={f.warnings || []} />
                      </li>
                    ))}
                  </ul>
                  <button type="button" className={`${btnCls()} w-full sm:w-auto`} onClick={saveParsed} disabled={busy}>Додати: {fightersWord(result.parsed.length)}</button>
                </>
              )}
            </div>
          )}
        </div>
      )}
      <RulesInfo />
    </div>
  );
};

/* ───────────── рядок бійця ───────────── */

const ACTIVE = ['submitted', 'paid', 'fought'];

const FighterRow = ({ f, entry, age, eventDate, canPick, picked, openBlock, free, busy, onPick, onOpenBlock, onSave, onWithdraw, onRemove }: {
  f: any; entry: any; age: number | null; eventDate: string; canPick: boolean; picked: boolean; openBlock: boolean; free: boolean; busy: boolean;
  onPick: (on: boolean) => void; onOpenBlock: (on: boolean) => void; onSave: (body: Record<string, unknown>) => Promise<boolean>; onWithdraw: () => void; onRemove: () => void;
}) => {
  const [form, setForm] = useState<Form | null>(null);
  const active = ACTIVE.includes(entry?.status);
  const locked = active && entry.status !== 'submitted';
  const id = `f-${f.id}`;
  return (
    <li className={`py-4 ${picked ? 'bg-[#C9A227]/10' : ''}`}>
      <div className="flex items-start gap-1">
        {canPick && (
          <label htmlFor={id} className="-ml-2 -mt-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
            <input id={id} type="checkbox" className="h-6 w-6 accent-[#C9A227]" checked={picked} onChange={(e) => onPick(e.target.checked)} aria-label={`У заявку: ${f.full_name}`} />
          </label>
        )}
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-[17px] font-semibold">{f.full_name}</span>
            {entry && <Badge tone={free && entry.status === 'submitted' ? 'green' : ENTRY_TONE[entry.status]}>{free && entry.status === 'submitted' ? 'У заявці' : ENTRY_LABEL[entry.status]}</Badge>}
          </p>
          <p className="mt-1 text-[15px] text-[#cfcfca]">
            <BeltDot belt={f.belt} label={beltLabel(f.belt)} /> <span className="ml-1">{age ?? '?'} р., {f.weight_kg ?? '?'} кг, {beltLabel(f.belt)}</span>
          </p>
          {!entry?.group_key && <GroupLine age={age} sex={f.sex} weight={f.weight_kg} belt={f.belt} override={Boolean(entry?.block_override) || openBlock} />}
          {entry?.group_key && <p className="mt-1 text-[14px] text-[#cfcfca]">Група: {groupLabel(entry.group_key)}</p>}
          <WarnLine warnings={plausibilityWarnings({ age, weight_kg: f.weight_kg, belt: f.belt })} />
          {canPick && picked && age !== null && age >= 14 && age <= 17 && (
            <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
              <input type="checkbox" className="h-5 w-5 accent-[#C9A227]" checked={openBlock} onChange={(e) => onOpenBlock(e.target.checked)} />
              Заявити в дорослий блок Open
            </label>
          )}
        </div>
        <button type="button" aria-expanded={Boolean(form)} onClick={() => setForm(form ? null : toForm(f))} className="-mt-2 min-h-11 shrink-0 px-2 text-[15px] font-semibold text-[#e7c14a] underline-offset-4 hover:underline">
          {form ? 'Згорнути' : 'Змінити'}
        </button>
      </div>
      {form && (
        <form className="mt-4 space-y-5 border border-[#55554f] p-4" onSubmit={async (e) => { e.preventDefault(); if (await onSave(toBody(form))) setForm(null); }}>
          {locked && <p className="text-[15px] text-[#e7c14a]">Заявку вже оплачено. Вік, вагу й пояс змінить організатор, напишіть йому нижче.</p>}
          <FighterFields r={form} set={(k, v) => setForm((x) => x && { ...x, [k]: v })} eventDate={eventDate} locked={locked} />
          <div className="flex flex-wrap gap-3">
            <button type="submit" className={btnCls()} disabled={busy}>Зберегти</button>
            {['draft', 'submitted'].includes(entry?.status) && <button type="button" className={btnCls('ghost')} disabled={busy} onClick={onWithdraw}>Зняти із заявки</button>}
            {!active && <button type="button" className={btnCls('ghost')} disabled={busy} onClick={onRemove}>Видалити зі списку</button>}
          </div>
        </form>
      )}
    </li>
  );
};

/* ───────────── сторінка ───────────── */

export default function CabinetPage() {
  usePageSetup('Кабінет');
  const navigate = useNavigate();
  const { me, logout, inTelegram } = useSession();
  const [cab, setCab] = useState<any | null>(null);
  const [loadError, setLoadError] = useState('');
  const [fighters, setFighters] = useState<any[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [openIds, setOpenIds] = useState<Set<number>>(new Set());
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<boolean | null>(null);
  const [question, setQuestion] = useState('');
  const [repeatFrom, setRepeatFrom] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fQuery, setFQuery] = useState('');
  const [acceptOffer, setAcceptOffer] = useState(false);
  const closeNotice = useCallback(() => setNotice(null), []);

  useEffect(() => {
    if (!me) return;
    if (!me.authenticated || me.needs_profile) navigate('/shin-gi/register', { replace: true });
  }, [me, navigate]);

  const load = useCallback(async () => {
    try {
      const [c, f] = await Promise.all([sg('cabinet'), sg('fighters')]);
      setCab(c);
      setFighters(f.fighters);
      setLoadError('');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.code === 'profile_incomplete')) navigate('/shin-gi/register', { replace: true });
      else setLoadError(errorText(e));
    }
  }, [navigate]);

  useEffect(() => {
    if (me?.authenticated && !me.needs_profile) load();
  }, [me, load]);

  // повернення з банку: ?pay=<reference>. Одразу питаємо статус, не чекаючи вебхука
  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get('pay');
    if (!reference || !me?.authenticated || me.needs_profile) return;
    sg<{ status: string }>(`pay/status?reference=${encodeURIComponent(reference)}`)
      .then(async (r) => {
        await load();
        setNotice(
          r.status === 'success'
            ? { kind: 'ok', text: 'Оплату отримано, дякуємо! Бійців позначено як оплачених.' }
            : r.status === 'processing' || r.status === 'created'
              ? { kind: 'ok', text: 'Оплата ще обробляється. Оновіть сторінку за хвилину.' }
              : { kind: 'err', text: 'Оплата не пройшла. Спробуйте ще раз або сплатіть готівкою організатору.' },
        );
        window.history.replaceState(null, '', window.location.pathname);
      })
      .catch(() => undefined);
  }, [me, load]);

  const event = cab?.event;
  const fee = event ? feeInfo(event) : null;
  const free = Boolean(fee?.free);
  const solo = cab?.profile?.role === 'solo';
  const past = Boolean(event && (event.past || event.status === 'done' || event.status === 'cancelled'));
  const entryOf = useMemo(() => new Map<number, any>((cab?.entries || []).map((e: any) => [e.fighter_id, e])), [cab]);
  const registrationOpen = Boolean(event && !past && event.status === 'registration' && (!event.deadline_apps || kyivToday() <= event.deadline_apps));
  const eventDate = event && !past ? event.event_date : kyivToday();

  const ageOf = (f: any): number | null => (f.birth_date ? ageOnDate(f.birth_date, eventDate) : f.age_years);
  const isActive = (f: any) => ACTIVE.includes(entryOf.get(f.id)?.status);
  const visible = fighters.filter((f) => (!fStatus || (fStatus === 'active' ? isActive(f) : !isActive(f))) && (!fQuery || String(f.full_name).toLowerCase().includes(fQuery.toLowerCase())));
  const pending = fighters.filter((f) => !isActive(f));
  const pick = (set: Set<number>, id: number, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(id); else next.delete(id);
    return next;
  };

  const run = async (fn: () => Promise<unknown>, okText?: string): Promise<boolean> => {
    setBusy(true);
    setNotice(null);
    let ok = false;
    try {
      await fn();
      await load();
      ok = true;
      if (okText) setNotice({ kind: 'ok', text: okText });
    } catch (e) {
      setNotice({ kind: 'err', text: errorText(e) });
    }
    setBusy(false);
    return ok;
  };

  const submitIds = async (ids: number[]) => {
    if (!event || ids.length === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await sg<{ sum_due_uah: number }>('entries', { method: 'POST', body: { event_id: event.id, fighter_ids: ids, block_override_ids: ids.filter((id) => openIds.has(id)) } });
      setSelected(new Set());
      setAdding(null);
      setNotice({ kind: 'ok', text: free ? `Заявку прийнято: ${fightersWord(ids.length)}. Платити нічого не треба.` : `Заявку прийнято: ${fightersWord(ids.length)}. До ${fmtDate(event.deadline_pay)} сплатіть ${fmtMoney(res.sum_due_uah)}.` });
    } catch (e) {
      setNotice({ kind: 'err', text: errorText(e) });
    }
    await load();
    setBusy(false);
  };

  const payByCard = async () => {
    if (!event) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await sg<{ page_url: string }>('pay/invoice', { method: 'POST', body: { event_id: event.id, accept_offer: true } });
      const tg = window.Telegram?.WebApp;
      if (tg?.openLink) tg.openLink(res.page_url);
      else window.location.href = res.page_url;
    } catch (e) {
      setNotice({ kind: 'err', text: errorText(e) });
    }
    setBusy(false);
  };

  if (!me || !cab) {
    return (
      <Shell>
        {loadError ? (
          <Card>
            <p className="text-[17px]">Кабінет не завантажився. {loadError}</p>
            <button className={`${btnCls()} mt-4`} onClick={load}>Спробувати ще раз</button>
          </Card>
        ) : <Spinner />}
      </Shell>
    );
  }

  const profile = cab.profile;
  const totals = cab.totals;
  const activeCount = fighters.filter(isActive).length;
  const groups = (cab.entries || []).filter((e: any) => e.group_key && ACTIVE.includes(e.status));
  const time = (block: 'kids' | 'open') => event?.schedule_json?.[block] || '';
  const step = fighters.length === 0 ? 2 : activeCount === 0 ? 3 : 4;
  const daysToApps = cab.counters?.days_to?.apps;
  const free_ = cab.counters?.free;
  const showAdd = adding ?? fighters.length === 0;

  const status = !event ? null
    : event.status === 'cancelled' ? { tone: 'red' as const, text: 'Скасовано' }
    : past ? { tone: 'grey' as const, text: 'Подія пройшла' }
    : event.status === 'groups_published' ? { tone: 'gold' as const, text: 'Групи готові' }
    : registrationOpen ? { tone: 'green' as const, text: 'Реєстрація відкрита' }
    : event.status === 'announced' ? { tone: 'gold' as const, text: 'Реєстрація ще не відкрита' }
    : { tone: 'grey' as const, text: 'Заявки закрито' };

  // одне речення про те, що робити далі
  const next = !event || past ? (solo ? 'Дату наступного спаринг-дня бот надішле вам у Telegram.' : 'Дату наступного спаринг-дня бот надішле вам у Telegram. Список бійців можна оновити вже зараз.')
    : event.status === 'groups_published' ? (activeCount ? 'Групи готові, дивіться нижче. Чекаємо на вас у залі.' : 'Групи вже сформовано, заявки закрито.')
    : event.status === 'announced' ? 'Реєстрацію скоро відкриємо. Підготуйте дані бійців, щоб подати заявку за хвилину.'
    : !registrationOpen ? (activeCount ? 'Заявки закрито. Групи опублікуємо тут, бот напише.' : 'Прийом заявок закінчився. Напишіть організатору, якщо дуже треба.')
    : fighters.length === 0 ? (solo ? 'Заповніть дані бійця нижче, і заявка готова.' : 'Додайте бійців нижче.')
    : activeCount === 0 ? 'Відмітьте бійців і подайте заявку.'
    : !free && totals.unpaid > 0 ? `У заявці ${fightersWord(activeCount)}. Лишилось сплатити ${fmtMoney(totals.sum_due_uah)}.`
    : `Готово: у заявці ${fightersWord(activeCount)}. Групи опублікуємо ${fmtDate(event.groups_publish_date)}.`;

  return (
    <Shell
      right={inTelegram
        ? <button className={btnCls('ghost')} onClick={() => window.Telegram?.WebApp?.close?.()}>Закрити</button>
        : <button className={btnCls('ghost')} onClick={logout}>Вийти</button>}
    >
      <Toast notice={notice} onClose={closeNotice} />

      <Card className="!p-5 sm:!p-8">
        {event && !past && <div className="mb-7"><Stepper steps={['Вхід', 'Анкета', 'Бійці', 'Заявка']} current={step} /></div>}
        {event && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              {status && <Badge tone={status.tone}>{status.text}</Badge>}
              {registrationOpen && typeof daysToApps === 'number' && <span className="text-[15px] text-[#cfcfca]">{daysToApps === 0 ? 'Сьогодні останній день' : `Ще ${daysWord(daysToApps)}`}</span>}
            </div>
            <h1 className={`${display} mt-3 text-[40px] font-bold leading-none sm:text-[60px]`}>{fmtDate(event.event_date)}</h1>
            <p className="mt-2 text-[16px] text-[#cfcfca]">{event.title}</p>
          </>
        )}
        <p className={`text-[18px] font-semibold leading-snug ${event ? 'mt-5' : ''}`}>{next}</p>
        {event && !past && (
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[#3a3a37] pt-5 text-[16px]">
            <div><dt className="text-[14px] text-[#a3a39d]">Початок</dt><dd>{[time('kids') && `Kids о ${time('kids')}`, time('open') && `Open о ${time('open')}`].filter(Boolean).join(', ') || 'уточнимо'}</dd></div>
            <div><dt className="text-[14px] text-[#a3a39d]">Участь</dt><dd>{free ? 'Безкоштовно' : `${fee?.strong} за бійця`}</dd></div>
            <div><dt className="text-[14px] text-[#a3a39d]">Заявки до</dt><dd>{fmtDate(event.deadline_apps)}</dd></div>
            {!free && <div><dt className="text-[14px] text-[#a3a39d]">Оплата до</dt><dd>{fmtDate(event.deadline_pay)}</dd></div>}
            {registrationOpen && free_ && (free_.kids !== null || free_.open !== null) && (
              <div><dt className="text-[14px] text-[#a3a39d]">Вільних місць</dt><dd>{[free_.kids !== null && `Kids ${free_.kids}`, free_.open !== null && `Open ${free_.open}`].filter(Boolean).join(', ')}</dd></div>
            )}
            <div className="col-span-2">
              <dt className="text-[14px] text-[#a3a39d]">Де</dt>
              <dd><a className="underline underline-offset-4 hover:text-[#e7c14a]" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.address || '')}`}>{event.address}</a></dd>
            </div>
          </dl>
        )}
      </Card>

      {groups.length > 0 && (
        <Card>
          <H2>{solo ? 'Ваша група' : 'Ваші групи'}</H2>
          <ul className="divide-y divide-[#3a3a37] border-y border-[#3a3a37]">
            {groups.map((e: any) => (
              <li key={e.id} className="py-3">
                <p className="text-[17px] font-semibold">{e.full_name}</p>
                <p className="text-[15px] text-[#cfcfca]">{groupLabel(e.group_key)}. {!past && Number(e.group_size) === 1 ? 'Пари в групі поки немає, організатор підбирає' : `У групі ${fightersWord(e.group_size)}`}{!past && time(e.block) ? `, початок о ${time(e.block)}` : ''}{past && e.fights_count ? `, боїв проведено: ${e.fights_count}` : ''}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className={`${display} text-[22px] font-semibold`}>{fighters.length === 0 ? (solo ? 'Дані бійця' : 'Додайте бійців') : solo ? (fighters.length > 1 ? 'Ваші бійці' : 'Боєць') : `Команда, ${fightersWord(fighters.length)}`}</h2>
          {fighters.length > 0 && <button type="button" className={btnCls('ghost')} aria-expanded={showAdd} onClick={() => setAdding(!showAdd)}>{showAdd ? 'Згорнути' : solo ? 'Додати ще' : 'Додати бійців'}</button>}
        </div>

        {showAdd && (
          <div className={fighters.length > 0 ? 'mb-6 border-b border-[#3a3a37] pb-6' : ''}>
            <AddFighters event={event} solo={solo} open={registrationOpen} onError={(text) => setNotice({ kind: 'err', text })}
              onSaved={async (text, ids, submitNow) => {
                setAdding(null);
                if (submitNow) return submitIds(ids);
                await load();
                if (registrationOpen) setSelected((cur) => new Set([...cur, ...ids.filter((id) => !ACTIVE.includes(entryOf.get(id)?.status))]));
                setNotice({ kind: 'ok', text });
              }} />
          </div>
        )}

        {fighters.length > 8 && (
          <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_auto]">
            <input className={inputCls} value={fQuery} onChange={(e) => setFQuery(e.target.value)} placeholder="Знайти за прізвищем" aria-label="Знайти за прізвищем" />
            <select className={`${inputCls} sm:!w-52`} value={fStatus} onChange={(e) => setFStatus(e.target.value)} aria-label="Показати"><option value="">Усі</option><option value="active">У заявці</option><option value="pending">Не подані</option></select>
          </div>
        )}
        {registrationOpen && pending.length > 1 && selected.size < pending.length && (
          <button type="button" className="mb-2 min-h-11 text-[16px] font-semibold text-[#e7c14a] underline underline-offset-4" onClick={() => setSelected(new Set(pending.map((f) => f.id)))}>Відмітити всіх, кого ще не подано ({pending.length})</button>
        )}
        {fighters.length > 0 && (
          <ul className="divide-y divide-[#3a3a37] border-y border-[#3a3a37]">
            {visible.map((f) => {
              const entry = entryOf.get(f.id);
              return (
                <FighterRow key={f.id} f={f} entry={past ? undefined : entry} age={ageOf(f)} eventDate={eventDate} free={free} busy={busy}
                  canPick={registrationOpen && !isActive(f)} picked={selected.has(f.id)} openBlock={openIds.has(f.id)}
                  onPick={(on) => setSelected((x) => pick(x, f.id, on))} onOpenBlock={(on) => setOpenIds((x) => pick(x, f.id, on))}
                  onSave={(body) => run(() => sg(`fighters/${f.id}`, { method: 'PUT', body }), 'Зміни збережено')}
                  onWithdraw={() => run(() => sg(`entries/${entry.id}`, { method: 'DELETE' }), `${f.full_name}: знято із заявки`)}
                  onRemove={() => { if (window.confirm(`Видалити ${f.full_name} зі списку?`)) run(() => sg(`fighters/${f.id}`, { method: 'DELETE' }), 'Бійця видалено'); }} />
              );
            })}
            {visible.length === 0 && <li className="py-4 text-[16px] text-[#cfcfca]">Нікого не знайшли. Змініть пошук.</li>}
          </ul>
        )}

        {!solo && cab.history?.length > 0 && registrationOpen && pending.length > 0 && (
          <div className="mt-5 flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1 basis-64">
              <Label text="Взяти склад минулої події">
                <select className={inputCls} value={repeatFrom} onChange={(e) => setRepeatFrom(e.target.value)}>
                  <option value="">Оберіть подію</option>
                  {cab.history.map((h: any) => <option key={h.event_id} value={h.event_id}>{fmtDate(h.event_date)}, {fightersWord(h.fighters)}</option>)}
                </select>
              </Label>
            </div>
            <button className={btnCls('ghost')} disabled={!repeatFrom || busy} onClick={async () => {
              if (await run(() => sg('entries/repeat', { method: 'POST', body: { event_id: event.id, from_event_id: Number(repeatFrom) } }))) {
                const c = await sg('cabinet').catch(() => null);
                const ids = (c?.entries || []).filter((e: any) => e.status === 'draft').map((e: any) => e.fighter_id);
                setSelected(new Set(ids));
                setNotice(ids.length ? { kind: 'ok', text: `Відмічено: ${fightersWord(ids.length)}. Перевірте вагу й подайте заявку.` } : { kind: 'ok', text: 'Усі з того складу вже в заявці.' });
              }
            }}>Взяти</button>
          </div>
        )}
      </Card>

      {event && !free && ((!past && totals.fighters > 0) || cab.payments?.length > 0) && (
        <Card>
          <H2>{capitalize(fee?.noun || 'внесок')}</H2>
          {!past && totals.unpaid > 0 && (
            <div className="space-y-4">
              <dl className="space-y-2 text-[16px]">
                <div className="flex justify-between gap-4"><dt>{fightersWord(totals.unpaid)} × {fmtMoney(event.fee_uah)}</dt><dd className="shrink-0 tabular-nums">{fmtMoney(totals.sum_due_uah)}</dd></div>
                {cab.payments_open && totals.card_fee_uah > 0 && <div className="flex justify-between gap-4 text-[#cfcfca]"><dt>Комісія банку {String(totals.card_fee_percent).replace('.', ',')} %</dt><dd className="shrink-0 tabular-nums">{fmtMoney(totals.card_fee_uah)}</dd></div>}
                <div className="flex justify-between gap-4 border-t border-[#3a3a37] pt-2 text-[18px] font-semibold"><dt>{cab.payments_open ? 'Карткою' : 'До сплати'}</dt><dd className="shrink-0 tabular-nums">{fmtMoney(cab.payments_open ? totals.card_total_uah : totals.sum_due_uah)}</dd></div>
              </dl>
              {cab.payments_open ? (
                <>
                  <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-relaxed text-[#cfcfca]">
                    <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#C9A227]" checked={acceptOffer} onChange={(e) => setAcceptOffer(e.target.checked)} />
                    <span>Погоджуюсь із <a className="text-[#e7c14a] underline" href={`/shin-gi/offer?event=${event.id}`} target="_blank" rel="noopener">публічною офертою</a>, зокрема з тим, що комісію банку сплачує платник. Оплата є акцептом договору.</span>
                  </label>
                  <button className={`${btnCls()} w-full sm:w-auto`} disabled={busy || !acceptOffer} onClick={payByCard}>Сплатити {fmtMoney(totals.card_total_uah)}</button>
                  <p className="text-[15px] text-[#cfcfca]">Або готівкою організатору, {fmtMoney(totals.sum_due_uah)} без комісії.</p>
                </>
              ) : <p className="text-[16px]">Карткою зараз сплатити не можна. Передайте готівкою організатору {fmtMoney(totals.sum_due_uah)}, він відмітить оплату.</p>}
            </div>
          )}
          {!past && totals.unpaid === 0 && totals.fighters > 0 && <p className="text-[17px]">Усе сплачено: {fightersWord(totals.paid)}.</p>}
          {cab.payments?.some((p: any) => p.status !== 'created' && p.status !== 'expired') && (
            <ul className="mt-5 divide-y divide-[#3a3a37] border-t border-[#3a3a37] text-[15px]">
              {cab.payments.filter((p: any) => p.status !== 'created' && p.status !== 'expired').map((p: any) => (
                <li key={p.id} className="flex justify-between gap-4 py-2.5"><span>{p.provider === 'cash' ? 'Готівка' : 'Картка'}, {PAY_STATUS_LABEL[p.status] || p.status}</span><span className="tabular-nums">{fmtMoney(p.amount_uah)}</span></li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card>
        <H2>Питання організатору</H2>
        <Label text="Відповідь прийде в Telegram і з’явиться тут">
          <textarea className={inputCls} rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={2000} />
        </Label>
        <button className={`${btnCls('ghost')} mt-3`} disabled={!question.trim() || busy} onClick={async () => { if (await run(() => sg('question', { method: 'POST', body: { text: question } }), 'Питання надіслано')) setQuestion(''); }}>Надіслати</button>
        {cab.messages?.length > 0 && (
          <ul className="mt-5 space-y-3">
            {cab.messages.map((m: any) => (
              <li key={m.id} className={`border p-3 text-[16px] ${m.direction === 'in' ? 'border-[#3a3a37]' : 'border-[#C9A227]'}`}>
                <p className="mb-1 text-[14px] text-[#a3a39d]">{m.direction === 'in' ? 'Ви' : 'Організатор'}, {new Date(m.created_at).toLocaleString('uk-UA', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>
                <p className="whitespace-pre-wrap">{m.text}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <H2>{solo ? 'Анкета' : 'Клуб'}</H2>
        <dl className="grid gap-x-8 gap-y-4 text-[16px] sm:grid-cols-2">
          <div><dt className="text-[14px] text-[#a3a39d]">Клуб</dt><dd>{[profile.club, profile.city].filter(Boolean).join(', ')}</dd></div>
          <div><dt className="text-[14px] text-[#a3a39d]">Тренер</dt><dd>{profile.coach_full_name}</dd></div>
          <div><dt className="text-[14px] text-[#a3a39d]">Федерація</dt><dd>{profile.federation || 'не вказано'}</dd></div>
          <div><dt className="text-[14px] text-[#a3a39d]">Телефон</dt><dd>{profile.phone || 'не вказано'}</dd></div>
        </dl>
        <Link to="/shin-gi/register?edit=1" className={`${btnCls('ghost')} mt-5`}>Змінити анкету</Link>
        {cab.history?.length > 0 && (
          <div className="mt-6 border-t border-[#3a3a37] pt-4 text-[16px]">
            <p className="mb-2 text-[14px] text-[#a3a39d]">Минулі спаринг-дні</p>
            {cab.history.map((h: any) => <p key={h.event_id}>{fmtDate(h.event_date)}: {fightersWord(h.fighters)}</p>)}
          </div>
        )}
      </Card>

      {selected.size > 0 && registrationOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-[#C9A227] bg-[#0A0A0A] px-4 pt-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
            <p className="text-[16px] leading-tight"><b>{fightersWord(selected.size)}</b>{!free && <span className="block text-[14px] text-[#cfcfca]">{fmtMoney(selected.size * event.fee_uah)}</span>}</p>
            <div className="flex items-center gap-1">
              <button className="min-h-12 px-3 text-[15px] text-[#cfcfca] underline-offset-4 hover:underline" onClick={() => setSelected(new Set())}>Зняти</button>
              <button className={btnCls()} disabled={busy} onClick={() => submitIds([...selected])}>Подати заявку</button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
