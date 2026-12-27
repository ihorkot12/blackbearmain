import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Minus, Plus, Printer, RefreshCw, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { BELT_CODES, BELT_LABELS, beltCategory, type BeltCode } from '../../api/_shingi/belts';
import { MERGE_LIMITS } from '../../api/_shingi/rules';
import { printCertificates, printGroups } from './print';
import { FEE_KINDS, FEE_KIND_LABELS, feeInfo } from '../../api/_shingi/fee';

/* ───────────── API ───────────── */

async function api<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = localStorage.getItem('admin_token') || '';
  const res = await fetch(`/api/shingi/${path}`, {
    method: init.method || 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Помилка ${res.status}`);
  return data as T;
}

async function downloadFile(path: string, fallbackName: string) {
  const token = localStorage.getItem('admin_token') || '';
  const res = await fetch(`/api/shingi/${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Помилка ${res.status}`);
  }
  const disposition = res.headers.get('Content-Disposition') || '';
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] || fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* ───────────── довідники та формат ───────────── */

const EVENT_STATUS_LABELS: Record<string, string> = {
  draft: 'Чернетка',
  announced: 'Анонс',
  registration: 'Реєстрація відкрита',
  groups_published: 'Групи опубліковані',
  done: 'Завершено',
  cancelled: 'Скасовано',
};

const ENTRY_STATUS_LABELS: Record<string, string> = {
  draft: 'Чернетка',
  submitted: 'Очікує оплати',
  paid: 'Оплачено',
  withdrawn: 'Знято',
  no_show: 'Не з’явився',
  fought: 'Бився',
};

const ENTRY_STATUS_TONE: Record<string, string> = {
  draft: 'bg-zinc-700/40 text-zinc-300',
  submitted: 'bg-amber-500/15 text-amber-300',
  paid: 'bg-emerald-500/15 text-emerald-300',
  withdrawn: 'bg-red-500/15 text-red-300',
  no_show: 'bg-red-500/15 text-red-300',
  fought: 'bg-sky-500/15 text-sky-300',
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  created: 'Створено',
  processing: 'В обробці',
  success: 'Оплачено',
  failure: 'Помилка',
  expired: 'Прострочено',
  reversed: 'Повернено',
};

const PAYMENT_STATUS_TONE: Record<string, string> = {
  created: 'bg-amber-500/15 text-amber-300',
  processing: 'bg-amber-500/15 text-amber-300',
  success: 'bg-emerald-500/15 text-emerald-300',
  failure: 'bg-red-500/15 text-red-300',
  expired: 'bg-zinc-700/40 text-zinc-300',
  reversed: 'bg-red-500/15 text-red-300',
};

const fmtDate = (iso?: string | null) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('uk-UA', { weekday: 'short', day: 'numeric', month: 'long' }) : '—';

const kyivToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Kyiv' });

const fmtMoney = (n?: number | null) => `${(n ?? 0).toLocaleString('uk-UA')} грн`;

const beltLabel = (belt?: string | null) => (belt && belt in BELT_LABELS ? BELT_LABELS[belt as BeltCode] : belt || '—');

const groupLabel = (key: string) => {
  const [block, sex, age, weight, cat] = key.split('|');
  const ageText = age === '18+' || age === '14-17' ? age : `${age} р.`;
  const weightText = weight === '?' ? 'вага ?' : `${weight.replace('-', '–')} кг`;
  return `${block === 'kids' ? 'Kids' : 'Open'} · ${sex === 'm' ? 'Ч' : 'Ж'} · ${ageText} · ${weightText} · ${cat}`;
};

const ageOnDate = (birth: string, on: string) => {
  const [by, bm, bd] = birth.split('-').map(Number);
  const [ey, em, ed] = on.split('-').map(Number);
  return ey - by - (em < bm || (em === bm && ed < bd) ? 1 : 0);
};

/* ───────────── UI-примітиви ───────────── */

const card = 'bg-zinc-900/30 border border-white/5 rounded-3xl p-4 sm:p-6';
const input =
  'w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-red-600 outline-none disabled:opacity-50';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 text-white text-[11px] font-black uppercase tracking-widest hover:bg-red-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const btnSecondary =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-200 text-[11px] font-black uppercase tracking-widest hover:bg-zinc-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

const Badge = ({ tone, children }: { tone: string; children: React.ReactNode }) => (
  <span className={`inline-block rounded-lg px-2 py-1 text-[10px] font-black uppercase tracking-wider whitespace-nowrap ${tone}`}>{children}</span>
);

const Field = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
  <label className="block">
    <span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-zinc-500">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-[11px] text-zinc-600">{hint}</span>}
  </label>
);

const Loading = () => (
  <div className="flex h-40 items-center justify-center">
    <RefreshCw className="animate-spin text-red-600" size={28} />
  </div>
);

const Stat = ({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) => (
  <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-4">
    <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500">{label}</p>
    <p className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">{value}</p>
    {sub && <p className="mt-1 text-[11px] text-zinc-500">{sub}</p>}
  </div>
);

const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Щось пішло не так');

/* ───────────── типи ───────────── */

type EventRow = {
  id: number;
  slug: string;
  title: string;
  event_date: string;
  status: string;
  fee_uah: number;
  fee_kind?: string | null;
  fee_label?: string | null;
  limit_kids: number | null;
  limit_open: number | null;
  deadline_apps: string | null;
  deadline_pay: string | null;
  groups_publish_date: string | null;
  address: string | null;
  schedule_json: { kids?: string; open?: string } | null;
  notes: string | null;
  counters?: any;
};

/* ───────────── Подія ───────────── */

/** Налаштування бота однією кнопкою: вебхук + /start + кнопка меню «Кабінет». */
const BotCard = () => {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const onPreview = /\.vercel\.app$/.test(window.location.hostname);

  const setup = async () => {
    setBusy(true);
    setResult(null);
    try {
      setResult(await api('admin/bot/setup', { method: 'POST', body: { base: window.location.origin } }));
      toast.success('Бота налаштовано');
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  return (
    <div className={card}>
      <h4 className="mb-2 text-[11px] font-black uppercase tracking-widest text-zinc-500">Бот @shingii_bot</h4>
      <p className="text-sm text-zinc-400">
        Кнопка підключає вебхук і меню «Кабінет». Після цього тренер пише боту /start, натискає «Відкрити кабінет» і заходить без номера й паролів.
      </p>
      {onPreview && (
        <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[13px] text-amber-200">
          Ви на тестовому домені Vercel. Telegram не відкриє його всередині застосунку (там потрібен вхід у Vercel), тому запускайте це з головного домену сайту.
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className={btnPrimary} onClick={setup} disabled={busy}>
          {busy ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Налаштувати бота
        </button>
        {result && (
          <span className="text-[13px] text-emerald-300">
            Вебхук: {result.webhook_url} {result.last_error ? `· помилка Telegram: ${result.last_error}` : '· без помилок'}
          </span>
        )}
      </div>
    </div>
  );
};

const eventToForm = (e: EventRow) => ({
  title: e.title || '',
  event_date: e.event_date || '',
  status: e.status,
  fee_uah: String(e.fee_uah ?? 400),
  fee_kind: (e.fee_kind || 'fee') as string,
  fee_label: e.fee_label || '',
  limit_kids: e.limit_kids === null ? '' : String(e.limit_kids),
  limit_open: e.limit_open === null ? '' : String(e.limit_open),
  deadline_apps: e.deadline_apps || '',
  deadline_pay: e.deadline_pay || '',
  groups_publish_date: e.groups_publish_date || '',
  address: e.address || '',
  kids_time: e.schedule_json?.kids || '10:00',
  open_time: e.schedule_json?.open || '13:00',
  notes: e.notes || '',
});

const EventTab = ({ event, onSaved, onCreated, onDeleted }: { event: EventRow; onSaved: () => void; onCreated: (id: number) => void; onDeleted: () => void }) => {
  const [form, setForm] = useState(() => eventToForm(event));
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ title: 'SHIN GI · Kyokushin Open', event_date: '' });
  const [delOpen, setDelOpen] = useState(false);
  const [delSlug, setDelSlug] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setForm(eventToForm(event));
  }, [event]);
  useEffect(() => {
    setDelOpen(false);
    setDelSlug('');
  }, [event.id]);

  const remove = async () => {
    setDeleting(true);
    try {
      const res = await api<{ deleted_entries: number }>(`admin/events/${event.id}?confirm_slug=${encodeURIComponent(delSlug)}`, { method: 'DELETE' });
      toast.success(`Подію видалено${res.deleted_entries ? `, разом із заявками: ${res.deleted_entries}` : ''}`);
      onDeleted();
    } catch (e) {
      fail(e);
    }
    setDeleting(false);
  };
  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const c = event.counters;

  const save = async () => {
    setSaving(true);
    try {
      await api(`admin/events/${event.id}`, {
        method: 'PUT',
        body: {
          title: form.title,
          event_date: form.event_date,
          status: form.status,
          fee_uah: form.fee_uah,
          fee_kind: form.fee_kind,
          fee_label: form.fee_label,
          limit_kids: form.limit_kids,
          limit_open: form.limit_open,
          deadline_apps: form.deadline_apps,
          deadline_pay: form.deadline_pay,
          groups_publish_date: form.groups_publish_date,
          address: form.address,
          schedule_json: { kids: form.kids_time, open: form.open_time },
          notes: form.notes,
        },
      });
      toast.success('Подію збережено');
      onSaved();
    } catch (e) {
      fail(e);
    }
    setSaving(false);
  };

  const create = async () => {
    try {
      // умови беремо з цієї події, щоб не вводити їх щоразу; дедлайни сервер порахує від нової дати
      const res = await api<{ event: EventRow }>('admin/events', {
        method: 'POST',
        body: {
          ...draft, fee_uah: event.fee_uah, fee_kind: event.fee_kind, fee_label: event.fee_label,
          limit_kids: event.limit_kids, limit_open: event.limit_open, address: event.address, schedule_json: event.schedule_json,
        },
      });
      toast.success('Подію створено як чернетку. Перевірте умови й відкрийте реєстрацію.');
      setCreating(false);
      onCreated(res.event.id);
    } catch (e) {
      fail(e);
    }
  };

  const past = event.event_date < kyivToday();
  const finish = async () => {
    try {
      await api(`admin/events/${event.id}`, { method: 'PUT', body: { status: 'done' } });
      toast.success('Подію завершено');
      onSaved();
    } catch (e) {
      fail(e);
    }
  };

  return (
    <div className="space-y-4">
      {past && !['done', 'cancelled'].includes(event.status) && (
        <div className="rounded-3xl border border-amber-500/40 bg-amber-500/10 p-4 sm:p-6">
          <p className="font-bold text-amber-200">Ця подія вже минула ({fmtDate(event.event_date)})</p>
          <p className="mt-1 text-sm text-zinc-300">На сайті її більше не видно, заявки закриті. Завершіть її та створіть наступну.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button className={btnPrimary} onClick={() => setCreating(true)}><Plus size={14} /> Нова подія</button>
            <button className={btnSecondary} onClick={finish}>Завершити цю</button>
          </div>
        </div>
      )}
      {creating && (
        <div className={card}>
          <p className="mb-4 text-sm text-zinc-300">Внесок, ліміти, час і адреса перейдуть із події, яку ви зараз дивитесь.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Назва">
              <input className={input} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label="Дата" hint="Заявки закриються за 10 днів, внесок за 7, групи за 5. Потім можна змінити">
              <input type="date" className={input} value={draft.event_date} onChange={(e) => setDraft({ ...draft, event_date: e.target.value })} />
            </Field>
          </div>
          <div className="mt-4 flex gap-3">
            <button className={btnPrimary} onClick={create} disabled={!draft.event_date || !draft.title}>Створити</button>
            <button className={btnSecondary} onClick={() => setCreating(false)}>Скасувати</button>
          </div>
        </div>
      )}

      {c && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Клубів" value={c.clubs} />
          <Stat label="Бійців" value={c.fighters.total} sub={`Kids ${c.fighters.kids} · Open ${c.fighters.open}`} />
          <Stat
            label="Вільних місць"
            value={c.free.kids === null && c.free.open === null ? '∞' : `${c.free.kids ?? '∞'} / ${c.free.open ?? '∞'}`}
            sub="Kids / Open"
          />
          <Stat label="До події" value={c.days_to.event === null ? '—' : c.days_to.event < 0 ? 'минула' : c.days_to.event === 0 ? 'сьогодні' : `${c.days_to.event} дн.`} sub={fmtDate(event.event_date)} />
        </div>
      )}

      <div className={card}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Назва">
            <input className={input} value={form.title} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Статус" hint="Реєстрація відкрита — тренери подають заявки. Анонс — лише лічильники.">
            <select className={input} value={form.status} onChange={(e) => set('status', e.target.value)}>
              {Object.entries(EVENT_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </Field>
          <Field label="Дата події">
            <input type="date" className={input} value={form.event_date} onChange={(e) => set('event_date', e.target.value)} />
          </Field>
          <Field label="Внесок, грн за бійця" hint="0 — участь безкоштовна: на сайті, в боті й оферті все зміниться саме">
            <input type="number" min={0} className={input} value={form.fee_uah} onChange={(e) => set('fee_uah', e.target.value)} />
          </Field>
          <Field label="Вид внеску" hint="Благодійний або власна назва показується скрізь замість «внесок»">
            <select className={input} value={form.fee_kind} onChange={(e) => set('fee_kind', e.target.value)}>
              {FEE_KINDS.map((k) => (
                <option key={k} value={k}>{FEE_KIND_LABELS[k]}</option>
              ))}
            </select>
          </Field>
          {form.fee_kind === 'custom' && (
            <Field label="Власна назва" hint="Напр.: підтримка залу, збір на нагороди">
              <input className={input} value={form.fee_label} maxLength={80} onChange={(e) => set('fee_label', e.target.value)} />
            </Field>
          )}
          <p className="self-end rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-zinc-300 sm:col-span-2">
            На сайті буде: <b>{feeInfo({ fee_uah: Number(form.fee_uah), fee_kind: form.fee_kind, fee_label: form.fee_label }).sentence}</b>
          </p>
          <Field label="Дедлайн заявок" hint="Зазвичай за 10 днів до події">
            <input type="date" className={input} value={form.deadline_apps} onChange={(e) => set('deadline_apps', e.target.value)} />
          </Field>
          <Field label="Дедлайн внеску" hint="Зазвичай за 7 днів">
            <input type="date" className={input} value={form.deadline_pay} onChange={(e) => set('deadline_pay', e.target.value)} />
          </Field>
          <Field label="Публікація груп" hint="Зазвичай за 5 днів">
            <input type="date" className={input} value={form.groups_publish_date} onChange={(e) => set('groups_publish_date', e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ліміт Kids" hint="Порожньо — без ліміту">
              <input type="number" min={1} className={input} value={form.limit_kids} onChange={(e) => set('limit_kids', e.target.value)} />
            </Field>
            <Field label="Ліміт Open">
              <input type="number" min={1} className={input} value={form.limit_open} onChange={(e) => set('limit_open', e.target.value)} />
            </Field>
          </div>
          <Field label="Початок блоку Kids">
            <input type="time" className={input} value={form.kids_time} onChange={(e) => set('kids_time', e.target.value)} />
          </Field>
          <Field label="Початок блоку Open">
            <input type="time" className={input} value={form.open_time} onChange={(e) => set('open_time', e.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Адреса">
              <input className={input} value={form.address} onChange={(e) => set('address', e.target.value)} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Нотатки (бачать лише адміни)">
              <textarea rows={3} className={input} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
            </Field>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <button className={btnPrimary} onClick={save} disabled={saving}>
            {saving ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Зберегти
          </button>
          <button className={btnSecondary} onClick={() => setCreating((v) => !v)}>
            <Plus size={14} /> Нова подія
          </button>
        </div>
      </div>

      <div className="rounded-3xl border border-red-500/20 bg-red-500/5 p-4 sm:p-6">
        <h4 className="mb-2 text-[11px] font-black uppercase tracking-widest text-red-300">Видалення події</h4>
        <p className="text-sm text-zinc-400">
          Подія видаляється разом із її заявками{c ? ` (${c.fighters.total} бійців)` : ''}. Профілі тренерів і списки бійців у клубах лишаються.
          Якщо в події вже є оплати, видалити її не вийде, щоб не втратити облік грошей: поставте статус «Скасовано».
        </p>
        {!delOpen ? (
          <div className="mt-4">
            <button className={btnSecondary} onClick={() => setDelOpen(true)}>Видалити подію…</button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <Field label={`Щоб підтвердити, введіть код події: ${event.slug}`}>
              <input className={input} value={delSlug} onChange={(e) => setDelSlug(e.target.value)} placeholder={event.slug} autoComplete="off" />
            </Field>
            <div className="flex flex-wrap gap-3">
              <button
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-2.5 text-[11px] font-black uppercase tracking-widest text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={deleting || delSlug !== event.slug}
                onClick={remove}
              >
                {deleting ? <RefreshCw size={14} className="animate-spin" /> : <X size={14} />} Видалити назавжди
              </button>
              <button className={btnSecondary} disabled={deleting} onClick={() => { setDelOpen(false); setDelSlug(''); }}>Скасувати</button>
            </div>
          </div>
        )}
      </div>

      <BotCard />
    </div>
  );
};

/* ───────────── Заявки ───────────── */

const AddTeamModal = ({ event, onClose, onDone }: { event: EventRow; onClose: () => void; onDone: () => void }) => {
  const [team, setTeam] = useState({ club: '', coach_full_name: '', federation: '', city: 'Київ', phone: '' });
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<any[] | null>(null);
  const [errors, setErrors] = useState<any[]>([]);
  const [overrides, setOverrides] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  const parse = async () => {
    setBusy(true);
    try {
      const res = await api<{ parsed: any[]; errors: any[] }>('admin/fighters/parse', { method: 'POST', body: { event_id: event.id, text } });
      setParsed(res.parsed);
      setErrors(res.errors);
      setOverrides(new Set());
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const ageOf = (f: any): number | null => (f.birth_date ? ageOnDate(f.birth_date, event.event_date) : f.age_years);

  const save = async () => {
    if (!parsed?.length) return;
    setBusy(true);
    try {
      await api('admin/entries', {
        method: 'POST',
        body: {
          event_id: event.id,
          profile: team,
          fighters: parsed.map((f, i) => ({
            full_name: f.full_name,
            sex: f.sex,
            birth_date: f.birth_date,
            age_years: f.age_years,
            weight_kg: f.weight_kg,
            belt: f.belt,
            block_override: overrides.has(i),
          })),
        },
      });
      toast.success(`Команду додано: ${parsed.length} бійців`);
      onDone();
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl border border-white/10 bg-zinc-950 p-4 sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-black uppercase tracking-tight">Додати команду вручну</h3>
          <button onClick={onClose} className="rounded-xl p-2 text-zinc-400 hover:bg-white/5" aria-label="Закрити"><X size={18} /></button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Клуб *"><input className={input} value={team.club} onChange={(e) => setTeam({ ...team, club: e.target.value })} /></Field>
          <Field label="ПІБ тренера *"><input className={input} value={team.coach_full_name} onChange={(e) => setTeam({ ...team, coach_full_name: e.target.value })} /></Field>
          <Field label="Федерація"><input className={input} value={team.federation} placeholder="WKO Shinkyokushinkai, IKO, IFK…" onChange={(e) => setTeam({ ...team, federation: e.target.value })} /></Field>
          <Field label="Місто"><input className={input} value={team.city} onChange={(e) => setTeam({ ...team, city: e.target.value })} /></Field>
          <div className="sm:col-span-2">
            <Field label="Телефон"><input className={input} value={team.phone} inputMode="tel" onChange={(e) => setTeam({ ...team, phone: e.target.value })} /></Field>
          </div>
        </div>
        <div className="mt-4">
          <Field label="Список бійців" hint="Один боєць на рядок: Іваненко Максим ч 12 38 8кю">
            <textarea rows={6} className={input} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Іваненко Максим ч 12 38 8кю\nКоваль Софія, ж, 10, 31, 10 кю'} />
          </Field>
          <button className={`${btnSecondary} mt-3`} onClick={parse} disabled={busy || !text.trim()}>Розібрати список</button>
        </div>

        {errors.length > 0 && (
          <div className="mt-4 space-y-1 rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
            {errors.map((er) => (
              <p key={er.line}><b>Рядок {er.line}:</b> {er.reason} <span className="text-red-300/60">— {er.raw}</span></p>
            ))}
            <p className="pt-1 text-[11px] text-red-300/70">Виправте ці рядки в тексті й розберіть ще раз — інакше їх не буде додано.</p>
          </div>
        )}

        {parsed && parsed.length > 0 && (
          <div className="mt-4 space-y-2">
            {parsed.map((f, i) => {
              const age = ageOf(f);
              return (
                <div key={i} className="rounded-2xl border border-white/5 bg-white/[0.03] p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b>{f.full_name}</b>
                    <span className="text-zinc-400">
                      {f.sex === 'm' ? 'Ч' : 'Ж'} · {age} р. · {f.weight_kg} кг · {beltLabel(f.belt)} ({beltCategory(f.belt)})
                    </span>
                  </div>
                  {f.warnings?.length > 0 && <p className="mt-1 text-[11px] text-amber-300">⚠ {f.warnings.join('; ')}</p>}
                  {age !== null && age >= 14 && age <= 17 && (
                    <label className="mt-2 flex items-center gap-2 text-[12px] text-zinc-300">
                      <input
                        type="checkbox"
                        checked={overrides.has(i)}
                        onChange={(e) =>
                          setOverrides((s) => {
                            const next = new Set(s);
                            if (e.target.checked) next.add(i); else next.delete(i);
                            return next;
                          })
                        }
                      />
                      Заявити в Open (14–17)
                    </label>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-3">
          <button className={btnPrimary} onClick={save} disabled={busy || !parsed?.length || !team.club.trim() || !team.coach_full_name.trim()}>
            Зберегти команду{parsed?.length ? ` (${parsed.length})` : ''}
          </button>
          <button className={btnSecondary} onClick={onClose}>Закрити</button>
        </div>
      </div>
    </div>
  );
};

type Patch = (id: number, body: Record<string, unknown>) => void;

/** Поля рядка заявки — окремі компоненти верхнього рівня, щоб поля не перемонтовувались і не губили фокус. */
const StatusSelect = ({ r, patch }: { r: any; patch: Patch }) => (
  <select className={input} value={r.status} onChange={(e) => patch(r.id, { status: e.target.value })} aria-label="Статус">
    {Object.entries(ENTRY_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
  </select>
);

const BlockSelect = ({ r, patch }: { r: any; patch: Patch }) => (
  <select className={input} value={r.block} onChange={(e) => patch(r.id, { block: e.target.value })} aria-label="Блок">
    <option value="kids">Kids</option>
    <option value="open">Open</option>
  </select>
);

const WeightInput = ({ r, patch }: { r: any; patch: Patch }) => (
  <input
    key={`${r.id}-${r.weight_kg}`}
    type="number"
    step="0.1"
    min={15}
    max={150}
    defaultValue={r.weight_kg ?? ''}
    className={input}
    aria-label="Вага, кг"
    onBlur={(e) => {
      const v = Number(e.target.value);
      if (v && v !== r.weight_kg) patch(r.id, { weight_kg: v });
    }}
  />
);

const BeltSelect = ({ r, patch }: { r: any; patch: Patch }) => (
  <select className={input} value={r.belt || ''} onChange={(e) => patch(r.id, { belt: e.target.value })} aria-label="Пояс">
    {BELT_CODES.map((b) => <option key={b} value={b}>{BELT_LABELS[b]}</option>)}
  </select>
);

const EntriesTab = ({ event }: { event: EventRow }) => {
  const [rows, setRows] = useState<any[] | null>(null);
  const [block, setBlock] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<{ entries: any[] }>(`admin/entries?event_id=${event.id}`);
      setRows(res.entries);
    } catch (e) {
      fail(e);
      setRows([]);
    }
  }, [event.id]);
  useEffect(() => {
    setRows(null);
    load();
  }, [load]);

  const patch: Patch = async (id, body) => {
    try {
      const res = await api<{ entry: any; cash_payment_created?: boolean }>(`admin/entries/${id}`, { method: 'PUT', body });
      if (res.cash_payment_created) toast.success('Статус «Оплачено»: створено готівковий платіж');
      setRows((list) =>
        (list || []).map((r) =>
          r.id === id ? { ...r, ...res.entry, belt_cat: res.entry.belt in BELT_LABELS ? beltCategory(res.entry.belt) : r.belt_cat } : r,
        ),
      );
    } catch (e) {
      fail(e);
      load();
    }
  };

  const remove = async (r: any) => {
    if (!window.confirm(`Видалити заявку «${r.full_name}» (${r.club})? Сам боєць у списку клубу лишиться.`)) return;
    try {
      await api(`admin/entries/${r.id}`, { method: 'DELETE' });
      setRows((list) => (list || []).filter((x) => x.id !== r.id));
      toast.success('Заявку видалено');
    } catch (e) {
      fail(e);
    }
  };

  const shown = useMemo(
    () =>
      (rows || []).filter(
        (r) =>
          (!block || r.block === block) &&
          (!status || r.status === status) &&
          (!query || `${r.club} ${r.coach_full_name} ${r.full_name}`.toLowerCase().includes(query.toLowerCase())),
      ),
    [rows, block, status, query],
  );

  if (!rows) return <Loading />;

  const counts = rows.reduce((acc: Record<string, number>, r) => ({ ...acc, [r.status]: (acc[r.status] || 0) + 1 }), {});

  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between`}>
        <div className="grid flex-1 gap-3 sm:grid-cols-3">
          <Field label="Блок">
            <select className={input} value={block} onChange={(e) => setBlock(e.target.value)}>
              <option value="">Усі</option><option value="kids">Kids</option><option value="open">Open</option>
            </select>
          </Field>
          <Field label="Статус">
            <select className={input} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Усі</option>
              {Object.entries(ENTRY_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Клуб, тренер або боєць">
            <input className={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Пошук…" />
          </Field>
        </div>
        <div className="flex gap-3">
          <button className={btnSecondary} onClick={load}><RefreshCw size={14} /> Оновити</button>
          <button className={btnPrimary} onClick={() => setAdding(true)}><Plus size={14} /> Додати команду</button>
        </div>
      </div>

      <p className="px-1 text-[12px] text-zinc-500">
        Показано {shown.length} з {rows.length}
        {Object.entries(counts).map(([s, n]) => ` · ${event.fee_uah === 0 && s === 'submitted' ? 'Прийнято' : ENTRY_STATUS_LABELS[s]}: ${n}`)}
      </p>

      {shown.length === 0 && <div className={`${card} text-center text-zinc-500`}>Заявок поки немає</div>}

      {/* мобільні картки */}
      <div className="space-y-3 md:hidden">
        {shown.map((r) => (
          <div key={r.id} className={card}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-black">{r.full_name}</p>
                <p className="truncate text-[12px] text-zinc-400">{r.club} · {r.coach_full_name}</p>
                <p className="text-[12px] text-zinc-500">{r.sex === 'm' ? 'Ч' : 'Ж'} · {r.age ?? '?'} р. · кат. {r.belt_cat ?? '?'}</p>
              </div>
              <Badge tone={ENTRY_STATUS_TONE[r.status]}>{event.fee_uah === 0 && r.status === 'submitted' ? 'Прийнято' : ENTRY_STATUS_LABELS[r.status]}</Badge>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <StatusSelect r={r} patch={patch} />
              <BlockSelect r={r} patch={patch} />
              <WeightInput r={r} patch={patch} />
              <BeltSelect r={r} patch={patch} />
            </div>
            {r.group_key && <p className="mt-2 text-[11px] text-zinc-500">Група: {groupLabel(r.group_key)}</p>}
            <div className="mt-3"><button className={btnSecondary} onClick={() => remove(r)}>Видалити заявку</button></div>
          </div>
        ))}
      </div>

      {/* таблиця */}
      <div className={`${card} hidden overflow-x-auto md:block`}>
        <table className="w-full min-w-[1100px] text-left text-sm">
          <thead>
            <tr className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
              <th className="pb-3 pr-3">Клуб / тренер</th><th className="pb-3 pr-3">Боєць</th><th className="pb-3 pr-3">Ст.</th>
              <th className="pb-3 pr-3">Вік</th><th className="pb-3 pr-3">Кат.</th><th className="pb-3 pr-3">Статус</th>
              <th className="pb-3 pr-3">Блок</th><th className="pb-3 pr-3">Вага</th><th className="pb-3 pr-3">Пояс</th><th className="pb-3 pr-3">Група</th><th className="pb-3"></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className="border-t border-white/5 align-top hover:bg-white/[0.02]">
                <td className="py-2 pr-3"><p className="font-bold">{r.club}</p><p className="text-[12px] text-zinc-500">{r.coach_full_name}</p></td>
                <td className="py-2 pr-3 font-bold">{r.full_name}</td>
                <td className="py-2 pr-3">{r.sex === 'm' ? 'Ч' : 'Ж'}</td>
                <td className="py-2 pr-3">{r.age ?? '?'}</td>
                <td className="py-2 pr-3">{r.belt_cat ?? '?'}</td>
                <td className="py-2 pr-3"><StatusSelect r={r} patch={patch} /></td>
                <td className="py-2 pr-3"><BlockSelect r={r} patch={patch} /></td>
                <td className="py-2 pr-3"><WeightInput r={r} patch={patch} /></td>
                <td className="py-2 pr-3"><BeltSelect r={r} patch={patch} /></td>
                <td className="py-2 pr-3 text-[12px] text-zinc-500">{r.group_key ? groupLabel(r.group_key) : '—'}</td>
                <td className="py-2"><button className={btnSecondary} onClick={() => remove(r)}>Видалити</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {adding && (
        <AddTeamModal
          event={event}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            load();
          }}
        />
      )}
    </div>
  );
};

/* ───────────── Групи ───────────── */

const GroupsTab = ({ event, onChanged }: { event: EventRow; onChanged: () => void }) => {
  const [data, setData] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api(`admin/groups?event_id=${event.id}`));
    } catch (e) {
      fail(e);
      setData({ groups: [], skipped: [], unassigned: 0, event_status: event.status });
    }
  }, [event.id, event.status]);
  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  const build = async (reset: boolean) => {
    setBusy(true);
    try {
      const res = await api<any>(`admin/groups/build?event_id=${event.id}${reset ? '&reset_manual=1' : ''}`, { method: 'POST' });
      toast.success(`Сформовано груп: ${res.stats.groups}, одиночних: ${res.stats.singles}`);
      await load();
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const publish = async () => {
    setBusy(true);
    try {
      await api(`admin/groups/publish?event_id=${event.id}`, { method: 'POST' });
      toast.success('Групи опубліковано');
      setConfirmPublish(false);
      onChanged();
      await load();
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const move = async (entryId: number, key: string) => {
    try {
      await api(`admin/entries/${entryId}`, { method: 'PUT', body: { group_key: key } });
      await load();
    } catch (e) {
      fail(e);
    }
  };

  const print = async () => {
    try {
      const res = await api<{ entries: any[] }>(`admin/entries?event_id=${event.id}`);
      printGroups(event, res.entries);
    } catch (e) {
      fail(e);
    }
  };

  if (!data) return <Loading />;
  const groups: any[] = data.groups;
  const singles = groups.filter((g) => g.single).length;

  return (
    <div className="space-y-4">
      <div className={`${card} space-y-3`}>
        <div className="flex flex-wrap gap-3">
          <button className={btnPrimary} onClick={() => build(false)} disabled={busy}>
            {busy ? <RefreshCw size={14} className="animate-spin" /> : <Users size={14} />} Сформувати групи
          </button>
          <button className={btnSecondary} onClick={() => build(true)} disabled={busy}>Скинути ручні та сформувати</button>
          <button className={btnSecondary} onClick={print} disabled={groups.length === 0 || data.unassigned > 0}><Printer size={14} /> Друк списків</button>
          {!confirmPublish ? (
            <button className={btnSecondary} onClick={() => setConfirmPublish(true)} disabled={busy || groups.length === 0 || data.unassigned > 0}>
              Опублікувати…
            </button>
          ) : (
            <>
              <button className={btnPrimary} onClick={publish} disabled={busy}>Так, опублікувати</button>
              <button className={btnSecondary} onClick={() => setConfirmPublish(false)}>Скасувати</button>
            </>
          )}
        </div>
        <p className="text-[12px] text-zinc-500">
          Статус події: <b className="text-zinc-300">{EVENT_STATUS_LABELS[data.event_status] || data.event_status}</b> · груп: {groups.length}
          {singles > 0 && <> · <span className="text-amber-300">одиночних: {singles}</span></>}
        </p>
        {data.unassigned > 0 && (
          <p className="flex items-center gap-2 text-[12px] text-amber-300">
            <AlertTriangle size={14} /> У {data.unassigned} заявок ще немає групи — натисніть «Сформувати групи».
          </p>
        )}
        {data.skipped?.length > 0 && (
          <p className="text-[12px] text-red-300">Не потрапили в групи (немає віку чи поясу): {data.skipped.map((s: any) => s.full_name).join(', ')}</p>
        )}
      </div>

      {groups.length === 0 && <div className={`${card} text-center text-zinc-500`}>Немає заявок для групування</div>}

      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((g) => (
          <div key={g.key} className={`${card} ${g.single ? '!border-amber-500/40' : ''}`}>
            <div className="mb-3 flex items-start justify-between gap-2">
              <h4 className="font-black tracking-tight">{groupLabel(g.key)}</h4>
              <Badge tone={g.single ? 'bg-amber-500/15 text-amber-300' : 'bg-zinc-700/40 text-zinc-300'}>{g.size}</Badge>
            </div>
            {g.single && (g.hints?.length > 0 ? (
              <div className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                <p className="text-sm font-bold text-amber-200">Немає пари. Можна поставити сюди:</p>
                <div className="mt-2 flex flex-col gap-2">
                  {g.hints.map((h: any) => (
                    <button key={h.key} className="min-h-11 rounded-xl bg-zinc-800 px-3 py-2 text-left text-sm hover:bg-zinc-700" onClick={() => move(g.members[0].entry_id, h.key)}>
                      <b>{groupLabel(h.key)}</b>
                      <span className="block text-[13px] text-zinc-300">різниця до {h.weightDiff} кг{h.ageDiff && g.block === 'kids' ? `, ${h.ageDiff} р. за віком` : ''}{h.catDiff ? ', сусідня категорія пояса' : ', пояси тієї ж категорії'}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mb-3 text-sm text-amber-200">
                Безпечної пари немає: різниця понад {g.block === 'kids' ? `${MERGE_LIMITS.kids.weight} кг або ${MERGE_LIMITS.kids.age} р.` : `${MERGE_LIMITS.open.weight} кг`} чи далека категорія. Попередьте тренера або переведіть вручну.
              </p>
            ))}
            <div className="space-y-2">
              {g.members.map((m: any) => (
                <div key={m.entry_id} className="rounded-xl border border-white/5 bg-white/[0.03] p-3 text-sm">
                  <p className="truncate font-bold">{m.full_name}{m.manual && <span className="ml-2 text-[10px] text-sky-300">вручну</span>}</p>
                  <p className="truncate text-[12px] text-zinc-500">{m.club} · {m.coach}</p>
                  <p className="text-[12px] text-zinc-500">{m.age} р. · {m.weight_kg ?? '?'} кг · {beltLabel(m.belt)}</p>
                  <select
                    className={`${input} mt-2`}
                    value=""
                    onChange={(e) => e.target.value && move(m.entry_id, e.target.value)}
                    aria-label="Перемістити в іншу групу"
                  >
                    <option value="">Перемістити в…</option>
                    {groups.filter((o) => o.key !== g.key).map((o) => (
                      <option key={o.key} value={o.key}>{groupLabel(o.key)} ({o.size})</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ───────────── День події ───────────── */

/** Хто прийшов, хто ні, скільки боїв провів. Кнопки великі: відмічають з телефона біля татамі. */
const DayTab = ({ event, onChanged }: { event: EventRow; onChanged: () => void }) => {
  const [rows, setRows] = useState<any[] | null>(null);
  const [block, setBlock] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<Set<number>>(new Set());
  const [closing, setClosing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<{ entries: any[] }>(`admin/entries?event_id=${event.id}`);
      setRows(res.entries.filter((r) => ['submitted', 'paid', 'fought', 'no_show'].includes(r.status)));
    } catch (e) {
      fail(e);
      setRows([]);
    }
  }, [event.id]);
  useEffect(() => {
    setRows(null);
    load();
  }, [load]);

  const put = async (r: any, bodies: Array<Record<string, unknown>>) => {
    if (busy.has(r.id)) return;
    setBusy((b) => new Set(b).add(r.id));
    try {
      for (const body of bodies) {
        const res = await api<{ entry: any; cash_payment_created?: boolean }>(`admin/entries/${r.id}`, { method: 'PUT', body });
        if (res.cash_payment_created) toast.success(`${r.full_name}: готівку записано`);
        setRows((list) => (list || []).map((x) => (x.id === r.id ? { ...x, status: res.entry.status, fights_count: res.entry.fights_count, payment_status: res.cash_payment_created ? 'success' : x.payment_status } : x)));
      }
    } catch (e) {
      fail(e);
      load();
    }
    setBusy((b) => {
      const next = new Set(b);
      next.delete(r.id);
      return next;
    });
  };

  const paidFor = (r: any) => event.fee_uah === 0 || r.payment_status === 'success' || r.status === 'paid';
  const waiting = (r: any) => (event.fee_uah > 0 && r.payment_status === 'success' ? 'paid' : 'submitted');
  const mark = (r: any, status: 'fought' | 'no_show') =>
    put(r, [r.status === status ? { status: waiting(r), fights_count: 0 } : status === 'no_show' ? { status, fights_count: 0 } : { status }]);
  const cash = (r: any) => put(r, r.status === 'fought' ? [{ status: 'paid' }, { status: 'fought' }] : [{ status: 'paid' }]);

  const close = async () => {
    try {
      await api(`admin/events/${event.id}`, { method: 'PUT', body: { status: 'done' } });
      toast.success('Подію завершено. Грамоти лежать у вкладці «Друк і файли».');
      setClosing(false);
      onChanged();
    } catch (e) {
      fail(e);
    }
  };

  if (!rows) return <Loading />;
  const came = rows.filter((r) => r.status === 'fought').length;
  const absent = rows.filter((r) => r.status === 'no_show').length;
  const shown = rows.filter((r) => (!block || r.block === block) && (!query || `${r.full_name} ${r.club}`.toLowerCase().includes(query.toLowerCase())));
  const groups = new Map<string, any[]>();
  shown.forEach((r) => groups.set(r.group_key || '', [...(groups.get(r.group_key || '') ?? []), r]));
  const sorted = [...groups].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'uk', { numeric: true })));
  const act = 'min-h-11 rounded-xl px-4 text-sm font-bold transition-colors disabled:opacity-50';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Прийшли" value={`${came} з ${rows.length}`} />
        <Stat label="Не прийшли" value={absent} />
        <Stat label="Ще не відмічені" value={rows.length - came - absent} />
        <Stat label="Боїв проведено" value={Math.round(rows.reduce((n, r) => n + (r.fights_count || 0), 0) / 2)} sub="Рахуємо по двоє бійців на бій" />
      </div>

      <div className={`${card} flex flex-col gap-3 sm:flex-row sm:items-end`}>
        <div className="flex gap-2">
          {[['', 'Усі'], ['kids', 'Kids'], ['open', 'Open']].map(([v, l]) => (
            <button key={v} aria-pressed={block === v} onClick={() => setBlock(v)} className={`${act} ${block === v ? 'bg-white text-black' : 'bg-zinc-800 text-zinc-200'}`}>{l}</button>
          ))}
        </div>
        <input className={`${input} min-h-11 flex-1`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Знайти бійця або клуб" aria-label="Знайти бійця або клуб" />
        <button className={btnSecondary} onClick={load}><RefreshCw size={14} /> Оновити</button>
      </div>

      {rows.length === 0 && <div className={`${card} text-center text-zinc-400`}>На цю подію ще немає заявок</div>}

      {sorted.map(([key, list]) => (
        <section key={key || 'none'} className={card}>
          <h4 className="mb-3 text-base font-bold">{key ? groupLabel(key) : 'Без групи'}</h4>
          <ul className="divide-y divide-white/10">
            {list.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <p className="font-bold">{r.full_name}</p>
                  <p className="text-sm text-zinc-400">{r.club}, {r.age ?? '?'} р., {r.weight_kg ?? '?'} кг</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!paidFor(r) && <button className={`${act} bg-amber-500/20 text-amber-200 hover:bg-amber-500/30`} disabled={busy.has(r.id)} onClick={() => cash(r)}>Готівка {fmtMoney(event.fee_uah)}</button>}
                  <button aria-pressed={r.status === 'fought'} disabled={busy.has(r.id)} onClick={() => mark(r, 'fought')} className={`${act} ${r.status === 'fought' ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'}`}>Прийшов</button>
                  <button aria-pressed={r.status === 'no_show'} disabled={busy.has(r.id)} onClick={() => mark(r, 'no_show')} className={`${act} ${r.status === 'no_show' ? 'bg-red-600 text-white' : 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'}`}>Не прийшов</button>
                  {r.status === 'fought' && (
                    <div className="flex items-center rounded-xl bg-zinc-800" role="group" aria-label={`Бої: ${r.full_name}`}>
                      <button aria-label="Менше боїв" className="flex h-11 w-11 items-center justify-center disabled:opacity-40" disabled={busy.has(r.id) || !r.fights_count} onClick={() => put(r, [{ fights_count: r.fights_count - 1 }])}><Minus size={16} /></button>
                      <span className="min-w-14 text-center text-sm font-bold tabular-nums">{r.fights_count || 0} боїв</span>
                      <button aria-label="Додати бій" className="flex h-11 w-11 items-center justify-center disabled:opacity-40" disabled={busy.has(r.id) || r.fights_count >= 50} onClick={() => put(r, [{ fights_count: (r.fights_count || 0) + 1 }])}><Plus size={16} /></button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {rows.length > 0 && event.status !== 'done' && (
        <div className={`${card} flex flex-wrap items-center gap-3`}>
          {!closing ? (
            <button className={btnSecondary} onClick={() => setClosing(true)}>Завершити подію</button>
          ) : (
            <>
              <p className="w-full text-sm text-zinc-300">{rows.length - came - absent > 0 ? `Ще не відмічено: ${rows.length - came - absent}. ` : ''}Після завершення подія піде в історію тренерів.</p>
              <button className={btnPrimary} onClick={close}>Так, завершити</button>
              <button className={btnSecondary} onClick={() => setClosing(false)}>Скасувати</button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

/* ───────────── Оплати ───────────── */

const METHOD_LABELS: Record<string, string> = { monobank: 'Картка', cash: 'Готівка' };

/** Адмін відмічає, що бійці сплатили готівкою: створюється платіж, заявки стають «Оплачено». */
const CashModal = ({
  event,
  club,
  fighters,
  onClose,
  onDone,
}: {
  event: EventRow;
  club: string;
  fighters: Array<{ id: number; full_name: string; block: string }>;
  onClose: () => void;
  onDone: () => void;
}) => {
  const [picked, setPicked] = useState<Set<number>>(() => new Set(fighters.map((f) => f.id)));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const sum = picked.size * event.fee_uah;

  const toggle = (id: number) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = async () => {
    setBusy(true);
    try {
      await api('admin/payments/cash', { method: 'POST', body: { event_id: event.id, entry_ids: [...picked], note } });
      toast.success(`Готівку відмічено: ${picked.size} · ${fmtMoney(sum)}`);
      onDone();
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className={`${card} max-h-[90vh] w-full max-w-lg overflow-y-auto`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h4 className="text-lg font-black">Готівка · {club}</h4>
            <p className="text-[12px] text-zinc-500">Внесок {fmtMoney(event.fee_uah)} за бійця, комісії немає</p>
          </div>
          <button className="text-zinc-500 hover:text-white" onClick={onClose} aria-label="Закрити"><X size={18} /></button>
        </div>
        <div className="space-y-2">
          {fighters.map((f) => (
            <label key={f.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-3 text-sm">
              <input type="checkbox" checked={picked.has(f.id)} onChange={() => toggle(f.id)} />
              <span className="flex-1 font-bold">{f.full_name}</span>
              <span className="text-[11px] uppercase text-zinc-500">{f.block === 'kids' ? 'Kids' : 'Open'}</span>
            </label>
          ))}
        </div>
        <Field label="Примітка (необов'язково)">
          <input className={input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Хто передав, коли" maxLength={300} />
        </Field>
        <div className="mt-4 flex items-center justify-between gap-3">
          <b>{picked.size} бійц. · {fmtMoney(sum)}</b>
          <button className={btnPrimary} disabled={busy || picked.size === 0} onClick={submit}>
            <CheckCircle2 size={14} /> Підтвердити готівку
          </button>
        </div>
      </div>
    </div>
  );
};

const PaymentsTab = ({ event }: { event: EventRow }) => {
  const [payments, setPayments] = useState<any[] | null>(null);
  const [entries, setEntries] = useState<any[]>([]);
  const [cash, setCash] = useState<{ club: string; fighters: any[] } | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, e] = await Promise.all([api<any>(`admin/payments?event_id=${event.id}`), api<any>(`admin/entries?event_id=${event.id}`)]);
      setPayments(p.payments);
      setEntries(e.entries);
    } catch (e) {
      fail(e);
      setPayments([]);
    }
  }, [event.id]);

  useEffect(() => {
    setPayments(null);
    load();
  }, [load]);

  const reverse = async (p: any) => {
    const reason = window.prompt(`Скасувати готівку ${fmtMoney(p.amount_uah)} (${p.club})? Вкажіть причину:`, '');
    if (reason === null) return;
    try {
      await api(`admin/payments/${p.id}/reverse`, { method: 'POST', body: { reason } });
      toast.success('Готівку скасовано, бійці знову чекають оплати');
      load();
    } catch (e) {
      fail(e);
    }
  };

  const [editPay, setEditPay] = useState<any | null>(null);
  const [payBusy, setPayBusy] = useState(false);

  const payAction = async (p: any, body: Record<string, unknown>, okText: string) => {
    try {
      await api(`admin/payments/${p.id}`, { method: 'PUT', body });
      toast.success(okText);
      load();
    } catch (e) {
      fail(e);
    }
  };

  const savePay = async () => {
    if (!editPay) return;
    setPayBusy(true);
    try {
      await api(`admin/payments/${editPay.id}`, { method: 'PUT', body: { action: 'edit', amount_uah: editPay.amount, note: editPay.noteText } });
      toast.success('Платіж змінено');
      setEditPay(null);
      load();
    } catch (e) {
      fail(e);
    }
    setPayBusy(false);
  };

  const removePay = async (p: any) => {
    if (!window.confirm(`Видалити запис платежу «${p.club}» (${PAYMENT_STATUS_LABELS[p.status] || p.status})? Заявки не зміняться.`)) return;
    try {
      await api(`admin/payments/${p.id}`, { method: 'DELETE' });
      toast.success('Запис видалено');
      load();
    } catch (e) {
      fail(e);
    }
  };

  const byClub = useMemo(() => {
    const map = new Map<number, { club: string; coach: string; paid: number; pending: number; pendingFighters: any[] }>();
    for (const r of entries) {
      if (r.status !== 'paid' && r.status !== 'submitted' && r.status !== 'fought') continue;
      const row = map.get(r.profile_id) || { club: r.club, coach: r.coach_full_name, paid: 0, pending: 0, pendingFighters: [] };
      if (r.status === 'submitted') {
        row.pending += 1;
        row.pendingFighters.push({ id: r.id, full_name: r.full_name, block: r.block });
      } else row.paid += 1;
      map.set(r.profile_id, row);
    }
    return [...map.values()].sort((a, b) => b.pending - a.pending);
  }, [entries]);

  if (!payments) return <Loading />;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-zinc-300">
        Картка: тренер платить у кабінеті через Monobank, комісію банку сплачує платник, статус «Оплачено» ставиться сам.
        Готівка: натисніть «Готівка» біля клубу — створиться платіж, і гроші потраплять у статистику. Помилково відмічену готівку можна змінити,
        скасувати або відновити; непрооплачений картковий рахунок — перетворити на готівку. Статус «Оплачено» в «Заявках» теж створює готівковий платіж.
      </div>

      <div className={card}>
        <h4 className="mb-3 text-[11px] font-black uppercase tracking-widest text-zinc-500">Внески за клубами · {fmtMoney(event.fee_uah)} за бійця</h4>
        {byClub.length === 0 && <p className="text-zinc-500">Ще немає заявок</p>}
        <div className="space-y-2">
          {byClub.map((c) => (
            <div key={c.club + c.coach} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.03] p-3 text-sm">
              <div className="min-w-0"><p className="truncate font-bold">{c.club}</p><p className="truncate text-[12px] text-zinc-500">{c.coach}</p></div>
              <div className="flex flex-wrap items-center gap-2">
                {c.pending > 0 && <Badge tone={ENTRY_STATUS_TONE.submitted}>Очікує: {c.pending} · {fmtMoney(c.pending * event.fee_uah)}</Badge>}
                {c.paid > 0 && <Badge tone={ENTRY_STATUS_TONE.paid}>Оплачено: {c.paid}</Badge>}
                {c.pending > 0 && event.fee_uah > 0 && (
                  <button className={btnSecondary} onClick={() => setCash({ club: c.club, fighters: c.pendingFighters })}>
                    Готівка
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className={card}>
        <h4 className="mb-3 text-[11px] font-black uppercase tracking-widest text-zinc-500">Платежі · картка і готівка</h4>
        {payments.length === 0 && <p className="text-zinc-500">Платежів ще немає</p>}
        <div className="space-y-2">
          {payments.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.03] p-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-bold">{p.club} <span className="text-[11px] font-normal text-zinc-500">· {METHOD_LABELS[p.provider] || p.provider}</span></p>
                <p className="truncate text-[12px] text-zinc-500">{p.fighters || '—'}</p>
                <p className="truncate text-[11px] text-zinc-600">
                  {p.reference}{p.marked_by ? ` · відмітив ${p.marked_by}` : ''}{p.note ? ` · ${p.note}` : ''}
                  {p.offer_accepted_at ? ` · згода з офертою ${p.offer_version} від ${new Date(p.offer_accepted_at).toLocaleString('uk-UA')}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-right">
                  <b>{fmtMoney(p.amount_uah)}</b>
                  {p.fee_uah > 0 && <p className="text-[11px] text-zinc-500">внесок {fmtMoney(p.base_uah)} + комісія {fmtMoney(p.fee_uah)}</p>}
                </div>
                <Badge tone={PAYMENT_STATUS_TONE[p.status]}>{PAYMENT_STATUS_LABELS[p.status]}</Badge>
                {p.provider === 'cash' && p.status === 'success' && (
                  <>
                    <button className={btnSecondary} onClick={() => setEditPay({ ...p, amount: String(p.amount_uah), noteText: p.note || '' })}>Змінити</button>
                    <button className={btnSecondary} onClick={() => reverse(p)}>Скасувати</button>
                  </>
                )}
                {p.provider === 'cash' && p.status === 'reversed' && (
                  <button className={btnSecondary} onClick={() => payAction(p, { action: 'restore' }, 'Платіж відновлено')}>Відновити</button>
                )}
                {p.provider === 'monobank' && ['created', 'failure', 'expired'].includes(p.status) && (
                  <button
                    className={btnSecondary}
                    onClick={() => window.confirm(`Позначити платіж «${p.club}» як сплачений готівкою? Заявки стануть «Оплачено».`) && payAction(p, { action: 'to_cash' }, 'Платіж змінено на готівку')}
                  >
                    На готівку
                  </button>
                )}
                {p.status !== 'success' && p.status !== 'processing' && (
                  <button className={btnSecondary} onClick={() => removePay(p)}>Видалити</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {editPay && (
        <Modal title={`Платіж · ${editPay.club}`} onClose={() => setEditPay(null)}>
          <div className="space-y-3">
            <Field label="Сума, грн" hint="Готівка без комісії; внесок і сума збігаються">
              <input type="number" min={0} className={input} value={editPay.amount} onChange={(e) => setEditPay({ ...editPay, amount: e.target.value })} />
            </Field>
            <Field label="Примітка">
              <input className={input} value={editPay.noteText} maxLength={300} onChange={(e) => setEditPay({ ...editPay, noteText: e.target.value })} />
            </Field>
            <div className="flex gap-3">
              <button className={btnPrimary} disabled={payBusy} onClick={savePay}><CheckCircle2 size={14} /> Зберегти</button>
              <button className={btnSecondary} onClick={() => setEditPay(null)}>Скасувати</button>
            </div>
          </div>
        </Modal>
      )}

      {cash && (
        <CashModal
          event={event}
          club={cash.club}
          fighters={cash.fighters}
          onClose={() => setCash(null)}
          onDone={() => {
            setCash(null);
            load();
          }}
        />
      )}
    </div>
  );
};

/* ───────────── Статистика ───────────── */

const Bars = ({ data, order }: { data: Record<string, number>; order?: string[] }) => {
  const keys = order || Object.keys(data).sort((a, b) => data[b] - data[a]);
  const max = Math.max(1, ...keys.map((k) => data[k] || 0));
  return (
    <div className="space-y-2">
      {keys.map((k) => (
        <div key={k} className="flex items-center gap-3 text-sm">
          <span className="w-28 shrink-0 truncate text-zinc-400">{k}</span>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/5">
            <div className="h-full rounded-full bg-red-600" style={{ width: `${((data[k] || 0) / max) * 100}%` }} />
          </div>
          <b className="w-8 text-right">{data[k] || 0}</b>
        </div>
      ))}
    </div>
  );
};

const BLOCK_ROWS: Array<{ key: 'kids' | 'open' | 'total'; label: string }> = [
  { key: 'kids', label: 'Kids · діти' },
  { key: 'open', label: 'Open · дорослі' },
  { key: 'total', label: 'Разом' },
];

/** Платежі й заробіток події: Kids і Open окремо, картка й готівка окремо, комісія банку окремим рядком. */
const RevenuePanel = ({ revenue, unaccounted }: { revenue: any; unaccounted: number }) => (
  <div className={`${card} overflow-x-auto`}>
    <h4 className="mb-3 text-[11px] font-black uppercase tracking-widest text-zinc-500">Платежі й заробіток · ця подія</h4>
    <table className="w-full min-w-[620px] text-left text-sm">
      <thead>
        <tr className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
          <th className="pb-2">Блок</th><th className="pb-2">Оплатили</th><th className="pb-2">Внесок</th><th className="pb-2">Карткою</th>
          <th className="pb-2">Готівкою</th><th className="pb-2">Комісія платників</th><th className="pb-2">Очікує</th>
        </tr>
      </thead>
      <tbody>
        {BLOCK_ROWS.map(({ key, label }) => {
          const b = revenue[key];
          return (
            <tr key={key} className={`border-t border-white/5 ${key === 'total' ? 'font-black text-white' : 'text-zinc-300'}`}>
              <td className="py-2">{label}</td>
              <td className="py-2">{b.fighters_paid}</td>
              <td className="py-2">{fmtMoney(b.paid_uah)}</td>
              <td className="py-2">{fmtMoney(b.by_method.monobank.paid_uah)}</td>
              <td className="py-2">{fmtMoney(b.by_method.cash.paid_uah)}</td>
              <td className="py-2">{fmtMoney(b.fee_uah)}</td>
              <td className="py-2">{b.fighters_pending} · {fmtMoney(b.pending_uah)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
    <p className="mt-3 text-[12px] text-zinc-500">
      «Внесок» — гроші організатора без комісії. Комісію банку платник сплачує понад внесок, вона лише покриває еквайринг.
    </p>
    {unaccounted > 0 && (
      <p className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[12px] text-amber-200">
        {unaccounted} бійц. мають статус «Оплачено» без платежу, тому в заробітку не враховані. Поверніть їм «Очікує оплати» і відмітьте оплату у вкладці «Оплати».
      </p>
    )}
  </div>
);

const StatsTab = ({ event }: { event: EventRow }) => {
  const [stats, setStats] = useState<any | null>(null);
  useEffect(() => {
    setStats(null);
    api(`admin/stats?event_id=${event.id}`)
      .then(setStats)
      .catch((e) => {
        fail(e);
        setStats({ error: true });
      });
  }, [event.id]);

  if (!stats) return <Loading />;
  if (stats.error) return <div className={`${card} text-zinc-500`}>Не вдалося завантажити статистику</div>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Клубів" value={stats.clubs} />
        <Stat label="Бійців" value={stats.fighters} sub={`Kids ${stats.by_block.kids || 0} · Open ${stats.by_block.open || 0}`} />
        <Stat label="Оплачено" value={fmtMoney(stats.money.paid_uah)} sub={stats.money.fee_collected_uah ? `+ комісія ${fmtMoney(stats.money.fee_collected_uah)}` : undefined} />
        <Stat label="Очікується" value={fmtMoney(stats.money.pending_uah)} />
      </div>
      <RevenuePanel revenue={stats.revenue} unaccounted={stats.unaccounted_paid || 0} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={card}><h4 className="mb-3 text-[11px] font-black uppercase tracking-widest text-zinc-500">Категорії поясів</h4><Bars data={stats.by_category} order={['A', 'B', 'C']} /></div>
        <div className={card}><h4 className="mb-3 text-[11px] font-black uppercase tracking-widest text-zinc-500">Федерації</h4><Bars data={stats.by_federation} /></div>
      </div>
      <div className={`${card} overflow-x-auto`}>
        <h4 className="mb-3 text-[11px] font-black uppercase tracking-widest text-zinc-500">Порівняння подій</h4>
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
              <th className="pb-2">Подія</th><th className="pb-2">Дата</th><th className="pb-2">Клубів</th><th className="pb-2">Бійців</th>
              <th className="pb-2">Kids</th><th className="pb-2">Open</th><th className="pb-2">Разом</th><th className="pb-2">Комісія</th><th className="pb-2">Очікує</th>
            </tr>
          </thead>
          <tbody>
            {stats.events.map((e: any) => (
              <tr key={e.event_id} className={`border-t border-white/5 ${e.event_id === event.id ? 'text-white' : 'text-zinc-400'}`}>
                <td className="py-2">{e.title}</td><td className="py-2">{fmtDate(e.event_date)}</td><td className="py-2">{e.clubs}</td><td className="py-2">{e.fighters}</td>
                <td className="py-2">{fmtMoney(e.revenue?.kids.paid_uah)}</td>
                <td className="py-2">{fmtMoney(e.revenue?.open.paid_uah)}</td>
                <td className="py-2 font-bold">{fmtMoney(e.revenue?.total.paid_uah)}</td>
                <td className="py-2">{fmtMoney(e.revenue?.total.fee_uah)}</td>
                <td className="py-2">{fmtMoney(e.revenue?.total.pending_uah)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-zinc-600">Kids, Open і Разом — оплачений внесок без комісії банку.</p>
      </div>
    </div>
  );
};

/* ───────────── Експорт ───────────── */

const ExportTab = ({ event }: { event: EventRow }) => {
  const [busy, setBusy] = useState('');
  const run = async (format: 'xlsx' | 'csv') => {
    setBusy(format);
    try {
      await downloadFile(`admin/export?event_id=${event.id}&format=${format}`, `shingi-${event.slug}.${format}`);
    } catch (e) {
      fail(e);
    }
    setBusy('');
  };
  const print = async (what: 'groups' | 'cert' | 'certFought') => {
    try {
      const { entries } = await api<{ entries: any[] }>(`admin/entries?event_id=${event.id}`);
      if (what === 'groups') printGroups(event, entries);
      else printCertificates(event, entries, what === 'certFought');
    } catch (e) {
      fail(e);
    }
  };
  return (
    <div className="space-y-4">
    <div className={`${card} space-y-4`}>
      <h4 className="text-lg font-bold">Друк</h4>
      <p className="text-sm text-zinc-300">Списки груп із порожньою графою для боїв і грамоти, по одній на аркуш А4. Відкриється вікно, звідти можна зберегти PDF.</p>
      <div className="flex flex-wrap gap-3">
        <button className={btnPrimary} onClick={() => print('groups')}><Printer size={14} /> Списки груп</button>
        <button className={btnSecondary} onClick={() => print('cert')}><Printer size={14} /> Грамоти всім заявленим</button>
        <button className={btnSecondary} onClick={() => print('certFought')}><Printer size={14} /> Грамоти тим, хто прийшов</button>
      </div>
    </div>
    <div className={`${card} space-y-4`}>
      <h4 className="text-lg font-bold">Файл</h4>
      <p className="text-sm text-zinc-400">
        У файлі: усі заявки (крім чернеток і знятих) з клубом, тренером, віком, вагою, поясом і групою. В Excel додатково — аркуш «Групи» (склад кожної групи) і аркуш «Оплати».
      </p>
      <div className="flex flex-wrap gap-3">
        <button className={btnPrimary} onClick={() => run('xlsx')} disabled={!!busy}>
          {busy === 'xlsx' ? <RefreshCw size={14} className="animate-spin" /> : <Download size={14} />} Excel (.xlsx)
        </button>
        <button className={btnSecondary} onClick={() => run('csv')} disabled={!!busy}>
          {busy === 'csv' ? <RefreshCw size={14} className="animate-spin" /> : <Download size={14} />} CSV (лише заявки)
        </button>
      </div>
    </div>
    </div>
  );
};

/* ───────────── Клуби й бійці ───────────── */

const Modal = ({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) => (
  <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onClick={onClose}>
    <div className={`${card} max-h-[90vh] w-full max-w-lg overflow-y-auto`} onClick={(e) => e.stopPropagation()}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <h4 className="text-lg font-black">{title}</h4>
        <button className="text-zinc-500 hover:text-white" onClick={onClose} aria-label="Закрити"><X size={18} /></button>
      </div>
      {children}
    </div>
  </div>
);

const lower = (v: unknown) => String(v ?? '').toLowerCase();
const uniq = (list: Array<string | null | undefined>) => [...new Set(list.filter((v): v is string => Boolean(v && v.trim())))].sort((a, b) => a.localeCompare(b, 'uk'));
const DANGER_BTN =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-2.5 text-[11px] font-black uppercase tracking-widest text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-40';

const ClubsTab = ({ event }: { event: EventRow }) => {
  const [clubs, setClubs] = useState<any[] | null>(null);
  const [fighters, setFighters] = useState<any[]>([]);
  const [view, setView] = useState<'clubs' | 'fighters'>('clubs');
  const [q, setQ] = useState('');
  const [fClub, setFClub] = useState('');
  const [fFed, setFFed] = useState('');
  const [fCity, setFCity] = useState('');
  const [fBranch, setFBranch] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [editClub, setEditClub] = useState<any | null>(null);
  const [editFighter, setEditFighter] = useState<any | null>(null);
  const [delClub, setDelClub] = useState<{ club: any; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [c, f] = await Promise.all([
        api<{ clubs: any[] }>(`admin/clubs?event_id=${event.id}`),
        api<{ fighters: any[] }>(`admin/fighters?event_id=${event.id}`),
      ]);
      setClubs(c.clubs);
      setFighters(f.fighters);
    } catch (e) {
      fail(e);
      setClubs([]);
      setFighters([]);
    }
  }, [event.id]);
  useEffect(() => {
    setClubs(null);
    load();
  }, [load]);

  const facets = useMemo(() => {
    const src = clubs || [];
    return {
      clubs: uniq(src.map((c) => c.club)),
      feds: uniq(src.map((c) => c.federation)),
      cities: uniq(src.map((c) => c.city)),
      branches: uniq(src.map((c) => c.branch)),
    };
  }, [clubs]);

  const tokens = lower(q).split(/\s+/).filter(Boolean);
  const matchesSearch = (haystack: string) => tokens.every((t) => haystack.includes(t));
  const matchesFacets = (r: any) =>
    (!fClub || r.club === fClub) && (!fFed || r.federation === fFed) && (!fCity || r.city === fCity) && (!fBranch || r.branch === fBranch);

  const shownClubs = useMemo(
    () => (clubs || []).filter((c) => matchesFacets(c) && matchesSearch(lower([c.club, c.branch, c.coach_full_name, c.federation, c.city, c.phone, c.tg_username].join(' ')))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clubs, q, fClub, fFed, fCity, fBranch],
  );
  const shownFighters = useMemo(
    () =>
      fighters.filter((f) => {
        if (!matchesFacets(f)) return false;
        const st = f.entry_status;
        if (fStatus === 'entered' && !['submitted', 'paid', 'fought'].includes(st)) return false;
        if (fStatus === 'unpaid' && st !== 'submitted') return false;
        if (fStatus === 'paid' && st !== 'paid') return false;
        if (fStatus === 'none' && ['submitted', 'paid', 'fought'].includes(st)) return false;
        return matchesSearch(lower([f.full_name, f.club, f.branch, f.coach_full_name, f.federation, f.city, beltLabel(f.belt)].join(' ')));
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fighters, q, fClub, fFed, fCity, fBranch, fStatus],
  );

  const saveClub = async () => {
    if (!editClub) return;
    setBusy(true);
    try {
      const { id, club, branch, coach_full_name, federation, city, phone, role } = editClub;
      await api(`admin/clubs/${id}`, { method: 'PUT', body: { club, branch, coach_full_name, federation, city, phone, role } });
      toast.success('Клуб збережено');
      setEditClub(null);
      load();
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const removeClub = async () => {
    if (!delClub) return;
    setBusy(true);
    try {
      const res = await api<{ deleted_fighters: number; deleted_entries: number }>(
        `admin/clubs/${delClub.club.id}?confirm_club=${encodeURIComponent(delClub.text)}`,
        { method: 'DELETE' },
      );
      toast.success(`Клуб видалено (бійців: ${res.deleted_fighters}, заявок: ${res.deleted_entries})`);
      setDelClub(null);
      load();
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const saveFighter = async () => {
    if (!editFighter) return;
    setBusy(true);
    try {
      const f = editFighter;
      await api(`admin/fighters/${f.id}`, {
        method: 'PUT',
        body: {
          full_name: f.full_name,
          sex: f.sex,
          birth_date: f.birth_date ? String(f.birth_date).slice(0, 10) : null,
          age_years: f.age_years === '' || f.age_years === null ? null : Number(f.age_years),
          weight_kg: Number(f.weight_kg),
          belt: f.belt,
          guardian_name: f.guardian_name || null,
          guardian_phone: f.guardian_phone || null,
          notes: f.notes || null,
        },
      });
      toast.success('Бійця збережено');
      setEditFighter(null);
      load();
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const removeFighter = async (f: any) => {
    if (!window.confirm(`Видалити бійця «${f.full_name}» (${f.club || 'клуб'}) разом із його заявками?`)) return;
    try {
      await api(`admin/fighters/${f.id}`, { method: 'DELETE' });
      toast.success('Бійця видалено');
      load();
    } catch (e) {
      fail(e);
    }
  };

  if (!clubs) return <Loading />;

  const reset = () => {
    setQ('');
    setFClub('');
    setFFed('');
    setFCity('');
    setFBranch('');
    setFStatus('');
  };
  const filtersOn = Boolean(q || fClub || fFed || fCity || fBranch || fStatus);

  return (
    <div className="space-y-4">
      <div className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center gap-2">
          {(['clubs', 'fighters'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`rounded-xl px-4 py-2 text-[11px] font-black uppercase tracking-widest ${view === v ? 'bg-red-600 text-white' : 'bg-zinc-900/50 text-zinc-400 hover:text-white'}`}
            >
              {v === 'clubs' ? `Клуби (${clubs.length})` : `Бійці (${fighters.length})`}
            </button>
          ))}
          <button className={`${btnSecondary} ml-auto`} onClick={load}><RefreshCw size={14} /> Оновити</button>
        </div>
        <input
          className={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={view === 'clubs' ? 'Пошук: клуб, бранч, тренер, федерація, місто, телефон, @telegram' : 'Пошук бійця: прізвище, клуб, бранч, тренер, федерація, місто, пояс'}
        />
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <select className={input} value={fClub} onChange={(e) => setFClub(e.target.value)} aria-label="Клуб">
            <option value="">Усі клуби</option>
            {facets.clubs.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <select className={input} value={fBranch} onChange={(e) => setFBranch(e.target.value)} aria-label="Бранч">
            <option value="">Усі бранчі</option>
            {facets.branches.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <select className={input} value={fFed} onChange={(e) => setFFed(e.target.value)} aria-label="Федерація">
            <option value="">Усі федерації</option>
            {facets.feds.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <select className={input} value={fCity} onChange={(e) => setFCity(e.target.value)} aria-label="Місто">
            <option value="">Усі міста</option>
            {facets.cities.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          {view === 'fighters' && (
            <select className={input} value={fStatus} onChange={(e) => setFStatus(e.target.value)} aria-label="Стан у заході">
              <option value="">Будь-який стан</option>
              <option value="entered">У заявці на захід</option>
              <option value="unpaid">Очікує оплати</option>
              <option value="paid">Оплачено</option>
              <option value="none">Не подані на захід</option>
            </select>
          )}
        </div>
        <p className="text-[12px] text-zinc-500">
          Показано {view === 'clubs' ? `${shownClubs.length} з ${clubs.length}` : `${shownFighters.length} з ${fighters.length}`}
          {filtersOn && <button className="ml-3 underline hover:text-white" onClick={reset}>Скинути фільтри</button>}
        </p>
      </div>

      {view === 'clubs' ? (
        <div className="space-y-3">
          {shownClubs.length === 0 && <div className={`${card} text-center text-zinc-500`}>Нічого не знайдено</div>}
          {shownClubs.map((c) => (
            <div key={c.id} className={card}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-black">{c.club || '—'}{c.branch ? <span className="font-normal text-zinc-400"> · {c.branch}</span> : null}</p>
                  <p className="truncate text-[12px] text-zinc-400">{c.coach_full_name || '—'}{c.tg_username ? ` · @${c.tg_username}` : ''}{c.phone ? ` · ${c.phone}` : ''}</p>
                  <p className="text-[12px] text-zinc-500">{[c.federation, c.city, c.role === 'solo' ? 'одиночний боєць' : 'тренер'].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                  <Badge tone={ENTRY_STATUS_TONE.draft}>Бійців: {c.fighters}</Badge>
                  <Badge tone={ENTRY_STATUS_TONE.submitted}>У заявці: {c.entries}</Badge>
                  {c.paid_uah > 0 && <Badge tone={ENTRY_STATUS_TONE.paid}>Сплачено: {fmtMoney(c.paid_uah)}</Badge>}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className={btnSecondary} onClick={() => { setView('fighters'); reset(); setFClub(c.club || ''); }}>Бійці клубу</button>
                <button className={btnSecondary} onClick={() => setEditClub({ ...c })}>Редагувати</button>
                {!c.is_admin && <button className={btnSecondary} onClick={() => setDelClub({ club: c, text: '' })}>Видалити…</button>}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {shownFighters.length === 0 && <div className={`${card} text-center text-zinc-500`}>Нічого не знайдено</div>}
          <div className="space-y-2">
            {shownFighters.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/5 bg-zinc-900/30 p-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-bold">{f.full_name} <span className="font-normal text-zinc-500">· {f.sex === 'm' ? 'Ч' : 'Ж'} · {f.birth_date ? String(f.birth_date).slice(0, 4) + ' р.н.' : `${f.age_years} р.`} · {f.weight_kg} кг · {beltLabel(f.belt)}</span></p>
                  <p className="truncate text-[12px] text-zinc-400">{f.club || '—'}{f.branch ? ` · ${f.branch}` : ''}{f.federation ? ` · ${f.federation}` : ''} · {f.coach_full_name || '—'}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {f.entry_status ? (
                    <Badge tone={ENTRY_STATUS_TONE[f.entry_status]}>{event.fee_uah === 0 && f.entry_status === 'submitted' ? 'Прийнято' : ENTRY_STATUS_LABELS[f.entry_status]}{f.block ? ` · ${f.block === 'kids' ? 'Kids' : 'Open'}` : ''}</Badge>
                  ) : (
                    <span className="text-[11px] uppercase tracking-widest text-zinc-600">не подано</span>
                  )}
                  <button className={btnSecondary} onClick={() => setEditFighter({ ...f, birth_date: f.birth_date ? String(f.birth_date).slice(0, 10) : '', age_years: f.age_years ?? '' })}>Редагувати</button>
                  <button className={btnSecondary} onClick={() => removeFighter(f)}>Видалити</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {editClub && (
        <Modal title="Редагувати клуб" onClose={() => setEditClub(null)}>
          <div className="space-y-3">
            <Field label="Клуб"><input className={input} value={editClub.club || ''} onChange={(e) => setEditClub({ ...editClub, club: e.target.value })} /></Field>
            <Field label="Бранч / філія" hint="Для пошуку й фільтрів"><input className={input} value={editClub.branch || ''} onChange={(e) => setEditClub({ ...editClub, branch: e.target.value })} /></Field>
            <Field label="Тренер"><input className={input} value={editClub.coach_full_name || ''} onChange={(e) => setEditClub({ ...editClub, coach_full_name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Федерація"><input className={input} value={editClub.federation || ''} onChange={(e) => setEditClub({ ...editClub, federation: e.target.value })} /></Field>
              <Field label="Місто"><input className={input} value={editClub.city || ''} onChange={(e) => setEditClub({ ...editClub, city: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Телефон"><input className={input} value={editClub.phone || ''} onChange={(e) => setEditClub({ ...editClub, phone: e.target.value })} /></Field>
              <Field label="Роль">
                <select className={input} value={editClub.role || 'coach'} onChange={(e) => setEditClub({ ...editClub, role: e.target.value })}>
                  <option value="coach">Тренер</option>
                  <option value="solo">Одиночний боєць</option>
                </select>
              </Field>
            </div>
            <div className="flex gap-3">
              <button className={btnPrimary} disabled={busy} onClick={saveClub}><CheckCircle2 size={14} /> Зберегти</button>
              <button className={btnSecondary} onClick={() => setEditClub(null)}>Скасувати</button>
            </div>
          </div>
        </Modal>
      )}

      {editFighter && (
        <Modal title="Редагувати бійця" onClose={() => setEditFighter(null)}>
          <div className="space-y-3">
            <Field label="Прізвище та ім'я"><input className={input} value={editFighter.full_name || ''} onChange={(e) => setEditFighter({ ...editFighter, full_name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Стать">
                <select className={input} value={editFighter.sex} onChange={(e) => setEditFighter({ ...editFighter, sex: e.target.value })}>
                  <option value="m">Чоловіча</option>
                  <option value="f">Жіноча</option>
                </select>
              </Field>
              <Field label="Вага, кг"><input type="number" step="0.1" className={input} value={editFighter.weight_kg ?? ''} onChange={(e) => setEditFighter({ ...editFighter, weight_kg: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Дата народження"><input type="date" className={input} value={editFighter.birth_date || ''} onChange={(e) => setEditFighter({ ...editFighter, birth_date: e.target.value })} /></Field>
              <Field label="Вік (якщо немає дати)"><input type="number" className={input} value={editFighter.age_years ?? ''} onChange={(e) => setEditFighter({ ...editFighter, age_years: e.target.value })} /></Field>
            </div>
            <Field label="Пояс">
              <select className={input} value={editFighter.belt} onChange={(e) => setEditFighter({ ...editFighter, belt: e.target.value })}>
                {BELT_CODES.map((b) => <option key={b} value={b}>{BELT_LABELS[b as BeltCode]}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Опікун"><input className={input} value={editFighter.guardian_name || ''} onChange={(e) => setEditFighter({ ...editFighter, guardian_name: e.target.value })} /></Field>
              <Field label="Телефон опікуна"><input className={input} value={editFighter.guardian_phone || ''} onChange={(e) => setEditFighter({ ...editFighter, guardian_phone: e.target.value })} /></Field>
            </div>
            <Field label="Нотатки"><input className={input} value={editFighter.notes || ''} onChange={(e) => setEditFighter({ ...editFighter, notes: e.target.value })} /></Field>
            <p className="text-[12px] text-zinc-500">Вага, пояс і блок оновляться в неоплачених заявках; в оплачених лишаються як були.</p>
            <div className="flex gap-3">
              <button className={btnPrimary} disabled={busy} onClick={saveFighter}><CheckCircle2 size={14} /> Зберегти</button>
              <button className={btnSecondary} onClick={() => setEditFighter(null)}>Скасувати</button>
            </div>
          </div>
        </Modal>
      )}

      {delClub && (
        <Modal title="Видалити клуб" onClose={() => setDelClub(null)}>
          <div className="space-y-3">
            <p className="text-sm text-zinc-400">
              Буде видалено клуб <b className="text-white">{delClub.club.club || delClub.club.coach_full_name}</b> разом із його бійцями ({delClub.club.fighters}) і заявками.
              Якщо в клубу є оплати, видалити не вийде, щоб не втратити облік грошей.
            </p>
            <Field label={`Для підтвердження введіть назву: ${delClub.club.club || delClub.club.coach_full_name}`}>
              <input className={input} value={delClub.text} onChange={(e) => setDelClub({ ...delClub, text: e.target.value })} autoComplete="off" />
            </Field>
            <div className="flex gap-3">
              <button
                className={DANGER_BTN}
                disabled={busy || lower(delClub.text).trim() !== lower(delClub.club.club || delClub.club.coach_full_name).trim()}
                onClick={removeClub}
              >
                <X size={14} /> Видалити назавжди
              </button>
              <button className={btnSecondary} onClick={() => setDelClub(null)}>Скасувати</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

/* ───────────── Питання тренерів ───────────── */

const fmtDateTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

const QuestionsTab = () => {
  const [rows, setRows] = useState<any[] | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await api<{ messages: any[] }>('admin/questions')).messages);
    } catch (e) {
      fail(e);
      setRows([]);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const threads = useMemo(() => {
    const map = new Map<number, { profile_id: number; club: string; coach: string; tg: string | null; msgs: any[]; open: number; last: number }>();
    for (const m of [...(rows || [])].reverse()) {
      const t = map.get(m.profile_id) || { profile_id: m.profile_id, club: m.club, coach: m.coach_full_name, tg: m.tg_username, msgs: [], open: 0, last: 0 };
      t.msgs.push(m);
      t.last = m.id;
      if (m.direction === 'in' && !m.answered) t.open += 1;
      map.set(m.profile_id, t);
    }
    return [...map.values()].sort((a, b) => b.open - a.open || b.last - a.last);
  }, [rows]);

  const answer = async (id: number) => {
    const text = (drafts[id] || '').trim();
    if (!text) return;
    setBusy(id);
    try {
      await api(`admin/questions/${id}/answer`, { method: 'POST', body: { text } });
      toast.success('Відповідь надіслано тренеру в Telegram');
      setDrafts((d) => ({ ...d, [id]: '' }));
      await load();
    } catch (e) {
      fail(e);
    }
    setBusy(null);
  };

  if (!rows) return <Loading />;
  if (threads.length === 0) return <div className={`${card} text-center text-zinc-500`}>Питань від тренерів ще немає</div>;

  return (
    <div className="space-y-4">
      <p className="px-1 text-[12px] text-zinc-500">
        Нові питання приходять у Telegram тим, хто вказаний у SHINGI_ADMIN_TG_IDS. Відповісти можна реплаєм на повідомлення бота або тут.
      </p>
      {threads.map((t) => (
        <div key={t.profile_id} className={card}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-black">{t.club || '—'}</p>
              <p className="truncate text-[12px] text-zinc-500">{t.coach}{t.tg ? ` · @${t.tg}` : ''}</p>
            </div>
            {t.open > 0 ? <Badge tone={ENTRY_STATUS_TONE.submitted}>Без відповіді: {t.open}</Badge> : <Badge tone={ENTRY_STATUS_TONE.paid}>Усе відповідено</Badge>}
          </div>
          <div className="space-y-2">
            {t.msgs.map((m) => (
              <div key={m.id} className={`rounded-xl border p-3 text-sm ${m.direction === 'in' ? 'border-white/5 bg-white/[0.03]' : 'border-emerald-500/20 bg-emerald-500/5'}`}>
                <p className="mb-1 text-[11px] uppercase tracking-widest text-zinc-500">
                  {m.direction === 'in' ? 'Тренер' : 'Організатори'} · {fmtDateTime(m.created_at)}
                </p>
                <p className="whitespace-pre-wrap">{m.text}</p>
                {m.direction === 'in' && !m.answered && (
                  <div className="mt-3 space-y-2">
                    <textarea
                      rows={2}
                      className={input}
                      value={drafts[m.id] || ''}
                      maxLength={2000}
                      onChange={(e) => setDrafts((d) => ({ ...d, [m.id]: e.target.value }))}
                      placeholder="Відповідь піде тренеру в Telegram"
                    />
                    <button className={btnPrimary} disabled={busy === m.id || !(drafts[m.id] || '').trim()} onClick={() => answer(m.id)}>
                      {busy === m.id ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Відповісти
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

/* ───────────── Розсилки і нагадування ───────────── */

const AUDIENCE_LABELS: Record<string, string> = {
  event: 'Усі з заявкою на цей захід',
  unpaid: 'Ті, хто ще не сплатив внесок',
  paid: 'Ті, хто сплатив',
  all: 'Усі в системі (є Telegram)',
};

const REMINDER_LABELS = (key: string) => {
  const [kind, d] = key.split(':d');
  const when = d === '0' ? 'у останній день' : d === '1' ? 'за 1 день' : `за ${d} дні`;
  return `${kind === 'pay' ? 'Внесок' : 'Заявки'} · ${when}`;
};

const BroadcastsTab = ({ event }: { event: EventRow }) => {
  const [audience, setAudience] = useState('event');
  const [text, setText] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<any[] | null>(null);
  const [reminders, setReminders] = useState<{ due: Array<{ key: string; recipients: number; sent: number; failed: number; skipped?: string }> } | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      setHistory((await api<{ broadcasts: any[] }>(`admin/broadcasts?event_id=${event.id}`)).broadcasts);
    } catch (e) {
      fail(e);
      setHistory([]);
    }
  }, [event.id]);
  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    setCount(null);
    setConfirm(false);
    api<{ recipients: number }>(`admin/broadcast/preview?event_id=${event.id}&audience=${audience}`)
      .then((r) => setCount(r.recipients))
      .catch(() => setCount(null));
  }, [event.id, audience]);

  const send = async () => {
    setBusy(true);
    try {
      const r = await api<{ recipients: number; sent: number; failed: number }>('admin/broadcast', {
        method: 'POST',
        body: { event_id: event.id, audience, text, urgent },
      });
      toast.success(`Надіслано: ${r.sent} з ${r.recipients}${r.failed ? `, не доставлено: ${r.failed}` : ''}`);
      setText('');
      setConfirm(false);
      loadHistory();
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const checkReminders = async (dry: boolean) => {
    try {
      const res = await api<any>('admin/reminders/run', { method: 'POST', body: { event_id: event.id, dry_run: dry } });
      setReminders(res);
      if (!dry) {
        toast.success('Нагадування надіслано');
        loadHistory();
      }
    } catch (e) {
      fail(e);
    }
  };

  return (
    <div className="space-y-4">
      <div className={`${card} space-y-4`}>
        <h4 className="text-[11px] font-black uppercase tracking-widest text-zinc-500">Розсилка тренерам у Telegram</h4>
        <Field label="Кому">
          <select className={input} value={audience} onChange={(e) => setAudience(e.target.value)}>
            {Object.entries(AUDIENCE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Текст" hint="Текст надсилається як є, переноси рядків зберігаються">
          <textarea rows={5} className={input} value={text} maxLength={3000} onChange={(e) => { setText(e.target.value); setConfirm(false); }} />
        </Field>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
          <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} /> Терміново (з позначкою ❗)
        </label>
        <div className="flex flex-wrap items-center gap-3">
          {!confirm ? (
            <button className={btnPrimary} disabled={!text.trim() || !count} onClick={() => setConfirm(true)}>Надіслати</button>
          ) : (
            <>
              <button className={btnPrimary} disabled={busy} onClick={send}>
                {busy ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Так, надіслати {count}
              </button>
              <button className={btnSecondary} disabled={busy} onClick={() => setConfirm(false)}>Скасувати</button>
            </>
          )}
          <span className="text-sm text-zinc-500">{count === null ? 'Рахуємо отримувачів…' : `Отримувачів: ${count}`}</span>
        </div>
      </div>

      <div className={`${card} space-y-3`}>
        <h4 className="text-[11px] font-black uppercase tracking-widest text-zinc-500">Нагадування за дедлайнами</h4>
        <p className="text-sm text-zinc-400">
          За 3 дні, за 1 день і в останній день: про заявки (дедлайн {fmtDate(event.deadline_apps)}) та про внесок (дедлайн {fmtDate(event.deadline_pay)}, лише неоплаченим).
          Кожне нагадування по події надсилається один раз. Автоматично його запускає зовнішній планувальник через /api/shingi/cron/reminders з CRON_SECRET.
        </p>
        <div className="flex flex-wrap gap-3">
          <button className={btnSecondary} onClick={() => checkReminders(true)}>Що піде сьогодні</button>
          <button className={btnPrimary} onClick={() => checkReminders(false)}>Надіслати зараз</button>
        </div>
        {reminders && (
          <div className="space-y-2 text-sm">
            {reminders.due.length === 0 && <p className="text-zinc-500">Сьогодні нагадувань немає: дні не збігаються з дедлайнами або реєстрація не відкрита.</p>}
            {reminders.due.map((r) => (
              <p key={r.key} className="rounded-xl border border-white/5 bg-white/[0.03] p-3">
                {REMINDER_LABELS(r.key)} · отримувачів: {r.recipients}
                {r.skipped ? ' · уже надсилали' : r.sent || r.failed ? ` · надіслано ${r.sent}, помилок ${r.failed}` : ''}
              </p>
            ))}
          </div>
        )}
      </div>

      <div className={card}>
        <h4 className="mb-3 text-[11px] font-black uppercase tracking-widest text-zinc-500">Історія</h4>
        {!history && <Loading />}
        {history && history.length === 0 && <p className="text-zinc-500">Розсилок ще не було</p>}
        <div className="space-y-2">
          {(history || []).map((h) => (
            <div key={h.id} className="rounded-xl border border-white/5 bg-white/[0.03] p-3 text-sm">
              <p className="mb-1 text-[11px] uppercase tracking-widest text-zinc-500">
                {fmtDateTime(h.created_at)} · {String(h.audience).startsWith('auto:') ? `авто ${h.audience.slice(5)}` : AUDIENCE_LABELS[h.audience] || h.audience} · {h.sent_count} надіслано{h.failed_count ? `, ${h.failed_count} помилок` : ''}
              </p>
              <p className="whitespace-pre-wrap">{h.urgent ? '❗ ' : ''}{h.text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ───────────── Оболонка ───────────── */

const SUBTABS: Array<{ id: string; label: string; disabled?: string }> = [
  { id: 'event', label: 'Подія' },
  { id: 'entries', label: 'Заявки' },
  { id: 'groups', label: 'Групи' },
  { id: 'day', label: 'День події' },
  { id: 'payments', label: 'Оплати' },
  { id: 'clubs', label: 'Клуби й бійці' },
  { id: 'questions', label: 'Питання' },
  { id: 'broadcasts', label: 'Розсилки' },
  { id: 'export', label: 'Друк і файли' },
  { id: 'stats', label: 'Статистика' },
];

export const AdminShinGi = () => {
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [eventId, setEventId] = useState<number | null>(null);
  const [tab, setTab] = useState<string>('event');
  const [error, setError] = useState('');

  const load = useCallback(async (select?: number) => {
    try {
      const res = await api<{ events: EventRow[] }>('admin/events');
      setEvents(res.events);
      // відкриваємо найближчу подію, а не найдальшу за датою
      const today = kyivToday();
      const next = res.events.filter((e) => !['cancelled', 'done'].includes(e.status) && e.event_date >= today).pop();
      setEventId((current) => select ?? current ?? next?.id ?? res.events.find((e) => e.status !== 'cancelled')?.id ?? res.events[0]?.id ?? null);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Помилка завантаження');
      setEvents([]);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (!events) return <Loading />;
  const event = events.find((e) => e.id === eventId) || null;

  return (
    <div className="space-y-4 pb-20">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-3xl font-black uppercase tracking-tighter sm:text-5xl">SHIN GI</h2>
          <p className="text-sm text-zinc-500">Kyokushin Open · реєстрація, групи, оплати</p>
        </div>
        {events.length > 0 && (
          <select className={`${input} sm:max-w-xs`} value={eventId ?? ''} onChange={(e) => setEventId(Number(e.target.value))} aria-label="Подія">
            {events.map((e) => (
              <option key={e.id} value={e.id}>{e.title} · {fmtDate(e.event_date)}</option>
            ))}
          </select>
        )}
      </div>

      {error && <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>}

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {SUBTABS.map((t) => (
          <button
            key={t.id}
            disabled={!!t.disabled}
            title={t.disabled}
            onClick={() => setTab(t.id)}
            className={`min-h-11 shrink-0 rounded-xl px-4 py-2.5 text-[11px] font-black uppercase tracking-widest transition-all ${
              tab === t.id ? 'bg-red-600 text-white shadow-lg shadow-red-600/20' : 'bg-zinc-900/50 text-zinc-400 hover:text-white'
            } ${t.disabled ? 'cursor-not-allowed opacity-40 hover:text-zinc-400' : ''}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {!event ? (
        <div className={`${card} text-center text-zinc-500`}>Подій ще немає</div>
      ) : (
        <>
          {tab === 'event' && (
            <EventTab
              event={event}
              onSaved={() => load()}
              onCreated={(id) => load(id)}
              onDeleted={() => {
                setEventId(null);
                load();
              }}
            />
          )}
          {tab === 'entries' && <EntriesTab event={event} />}
          {tab === 'clubs' && <ClubsTab event={event} />}
          {tab === 'groups' && <GroupsTab event={event} onChanged={() => load()} />}
          {tab === 'day' && <DayTab event={event} onChanged={() => load()} />}
          {tab === 'payments' && <PaymentsTab event={event} />}
          {tab === 'stats' && <StatsTab event={event} />}
          {tab === 'export' && <ExportTab event={event} />}
          {tab === 'questions' && <QuestionsTab />}
          {tab === 'broadcasts' && <BroadcastsTab event={event} />}
        </>
      )}
    </div>
  );
};

export default AdminShinGi;
