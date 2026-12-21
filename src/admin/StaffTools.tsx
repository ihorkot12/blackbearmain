import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Users, Award, ChevronDown, ChevronUp, RefreshCw, FileText } from 'lucide-react';

const authHeaders = () => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}`,
});

// Правило «скільки відмічених тренувань потрібно на поясі до наступного».
// Поки правило порожнє, батьки шкалу не бачать.
export const BeltRequirementsCard = () => {
  const [belts, setBelts] = useState<string[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/belt-requirements', { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setBelts(Array.isArray(data.belts) ? data.belts : []);
        const next: Record<string, string> = {};
        Object.entries(data.requirements || {}).forEach(([k, v]) => { next[k] = String(v); });
        setValues(next);
      })
      .catch(() => toast.error('Не вдалося завантажити правила поясів'))
      .finally(() => setLoading(false));
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const requirements: Record<string, number> = {};
      Object.entries(values).forEach(([belt, raw]) => {
        const n = Math.trunc(Number(raw));
        if (Number.isFinite(n) && n > 0) requirements[belt] = n;
      });
      const res = await fetch('/api/belt-requirements', { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ requirements }) });
      if (!res.ok) throw new Error();
      toast.success('Правила поясів збережено');
    } catch {
      toast.error('Не вдалося зберегти');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-[1.5rem] border border-white/10 bg-zinc-950 p-5 lg:p-6">
      <div className="flex items-start gap-3">
        <Award size={20} className="mt-0.5 shrink-0 text-zinc-400" />
        <div>
          <h3 className="text-lg font-bold text-white">Тренувань до наступного поясу</h3>
          <p className="mt-1 text-sm text-zinc-500">
            Скільки відмічених присутностей потрібно на кожному поясі. Батьки бачать шкалу на головній. Порожнє поле — шкала для цього поясу не показується.
          </p>
        </div>
      </div>
      {loading ? (
        <div className="py-8 flex justify-center"><RefreshCw className="animate-spin text-zinc-500" size={20} /></div>
      ) : (
        <>
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            {belts.slice(0, -1).map((belt, i) => (
              <label key={belt} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 px-4 py-2.5">
                <span className="text-sm text-zinc-300">{belt} → {belts[i + 1]}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1000}
                  value={values[belt] || ''}
                  onChange={(e) => setValues((v) => ({ ...v, [belt]: e.target.value }))}
                  placeholder="—"
                  aria-label={`Тренувань на поясі ${belt}`}
                  className="w-20 h-10 rounded-lg bg-black border border-white/10 px-3 text-right text-sm font-semibold text-white outline-none focus:border-red-600"
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="mt-5 h-11 px-5 rounded-xl bg-[#C8102E] hover:bg-[#a50d26] disabled:opacity-60 text-white text-sm font-semibold"
          >
            {saving ? 'Збереження…' : 'Зберегти правила'}
          </button>
        </>
      )}
    </section>
  );
};

type Dup = {
  id: number; name: string; birthday?: string | null; belt?: string | null; parent_name?: string | null;
  parent_phone?: string | null; phone?: string | null; parent_login?: string | null; created_at?: string; group_name?: string | null;
};

const formatDate = (value?: string | null) => (value ? new Date(value).toLocaleDateString('uk-UA') : '—');

// Дублі (мама й тато зареєстрували окремо) і зведення в один сімейний акаунт.
export const DuplicateMergePanel = ({ onMerged }: { onMerged?: () => void }) => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [groups, setGroups] = useState<Dup[][]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [firstId, setFirstId] = useState('');
  const [secondId, setSecondId] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/participants/duplicates', { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      setGroups(Array.isArray(data.duplicates) ? data.duplicates : []);
    } catch {
      toast.error('Не вдалося знайти дублі');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (open) load(); }, [open]);

  const merge = async (primaryId: number, secondaryId: number, mode: 'same_child' | 'siblings', label: string) => {
    const text = mode === 'same_child'
      ? `Об'єднати записи «${label}» в один? Відвідування, оплати, бали й повідомлення другого запису перейдуть у перший, вхід другого з батьків стане ще одним входом до цієї дитини. Другий запис буде видалено.`
      : `Зробити одну сім'ю? Обидва батьки бачитимуть обох дітей у своєму кабінеті.`;
    if (!window.confirm(text)) return;
    const key = `${primaryId}-${secondaryId}-${mode}`;
    setBusy(key);
    try {
      const res = await fetch('/api/admin/participants/merge', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ primary_id: primaryId, secondary_id: secondaryId, mode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Помилка');
      toast.success(mode === 'same_child' ? 'Записи об\'єднано' : 'Сім\'ю об\'єднано');
      await load();
      onMerged?.();
    } catch (e: any) {
      toast.error(e?.message || 'Не вдалося об\'єднати');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rounded-[1.25rem] border border-white/10 bg-zinc-950">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left"
      >
        <span className="flex items-center gap-3">
          <Users size={18} className="text-zinc-400" />
          <span>
            <span className="block text-[15px] font-semibold text-white">Дублі й сім'ї</span>
            <span className="block text-xs text-zinc-500">Мама й тато записали дитину окремо — звести в один запис</span>
          </span>
        </span>
        {open ? <ChevronUp size={18} className="text-zinc-500" /> : <ChevronDown size={18} className="text-zinc-500" />}
      </button>

      {open && (
        <div className="border-t border-white/10 px-5 py-5 space-y-6">
          <div>
            <h4 className="text-sm font-semibold text-white">Схожі записи</h4>
            <p className="mt-1 text-xs text-zinc-500">Діти з однаковим іменем. Перший у групі — найстаріший запис, він лишиться основним.</p>
            {loading ? (
              <div className="py-6 flex justify-center"><RefreshCw className="animate-spin text-zinc-500" size={18} /></div>
            ) : groups.length === 0 ? (
              <p className="mt-3 text-sm text-zinc-400">Дублів не знайдено.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {groups.map((group) => {
                  const primary = group[0];
                  return (
                    <div key={group.map((g) => g.id).join('-')} className="rounded-xl border border-white/10 divide-y divide-white/10">
                      {group.map((p, i) => (
                        <div key={p.id} className="px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-white truncate">
                              #{p.id} {p.name} {i === 0 && <span className="ml-1 text-xs font-normal text-zinc-500">основний</span>}
                            </div>
                            <div className="text-xs text-zinc-500 truncate">
                              {p.parent_name || 'батьки не вказані'} · {p.parent_phone || p.phone || p.parent_login || 'без телефону'} · {p.group_name || 'без групи'} · народж. {formatDate(p.birthday)} · створено {formatDate(p.created_at)}
                            </div>
                          </div>
                          {i > 0 && (
                            <div className="flex gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => merge(primary.id, p.id, 'same_child', p.name)}
                                className="h-9 px-3 rounded-lg bg-white text-black text-xs font-semibold disabled:opacity-50"
                              >
                                Та сама дитина
                              </button>
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => merge(primary.id, p.id, 'siblings', p.name)}
                                className="h-9 px-3 rounded-lg border border-white/15 text-zinc-200 text-xs font-semibold disabled:opacity-50"
                              >
                                Різні діти, одна сім'я
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white">Вручну за номерами записів</h4>
            <p className="mt-1 text-xs text-zinc-500">Номер (#) видно в картці учня. Перший лишиться основним.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input value={firstId} onChange={(e) => setFirstId(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="# основний" aria-label="Основний запис" className="w-32 h-10 rounded-lg bg-black border border-white/10 px-3 text-sm text-white outline-none focus:border-red-600" />
              <input value={secondId} onChange={(e) => setSecondId(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="# другий" aria-label="Другий запис" className="w-32 h-10 rounded-lg bg-black border border-white/10 px-3 text-sm text-white outline-none focus:border-red-600" />
              <button
                type="button"
                disabled={!firstId || !secondId || busy !== null}
                onClick={() => merge(Number(firstId), Number(secondId), 'same_child', `#${firstId} і #${secondId}`)}
                className="h-10 px-3 rounded-lg bg-white text-black text-xs font-semibold disabled:opacity-40"
              >
                Та сама дитина
              </button>
              <button
                type="button"
                disabled={!firstId || !secondId || busy !== null}
                onClick={() => merge(Number(firstId), Number(secondId), 'siblings', `#${firstId} і #${secondId}`)}
                className="h-10 px-3 rounded-lg border border-white/15 text-zinc-200 text-xs font-semibold disabled:opacity-40"
              >
                Одна сім'я
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

const fmt = (v?: string | null) => (v ? new Date(v).toLocaleDateString('uk-UA') : '');
const dLeft = (v?: string | null) => (v ? Math.ceil((new Date(v).getTime() - Date.now()) / 86400000) : -9999);

// Медогляди, страховки і підписані документи по учнях; підтвердження довідок, завантажених батьками.
export const HealthDocsPanel = () => {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'problems' | 'all'>('problems');
  const [addFor, setAddFor] = useState<number | null>(null);
  const [addKind, setAddKind] = useState<'medical' | 'insurance'>('medical');
  const [addDate, setAddDate] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/health', { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      setRows(Array.isArray(data.participants) ? data.participants : []);
    } catch {
      toast.error('Не вдалося завантажити');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { if (open) load(); }, [open]);

  const review = async (id: number, status: 'confirmed' | 'rejected') => {
    const res = await fetch(`/api/admin/health/${id}`, { method: 'PATCH', headers: authHeaders(), body: JSON.stringify({ status }) });
    if (res.ok) { toast.success(status === 'confirmed' ? 'Прийнято' : 'Відхилено, батькам надіслано'); load(); } else toast.error('Не вдалося');
  };
  const add = async (participantId: number) => {
    if (!addDate) { toast.error('Вкажіть дату'); return; }
    const res = await fetch('/api/admin/health', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ participant_id: participantId, kind: addKind, valid_until: addDate }) });
    if (res.ok) { toast.success('Збережено'); setAddFor(null); setAddDate(''); load(); } else toast.error('Не вдалося');
  };
  const openFile = async (id: number) => {
    const res = await fetch(`/api/health-records/${id}/file`, { headers: authHeaders() });
    if (!res.ok) { toast.error('Файл недоступний'); return; }
    const blob = await res.blob();
    window.open(URL.createObjectURL(blob), '_blank');
  };

  const problem = (r: any) => !r.medical || dLeft(r.medical.valid_until) < 14 || r.medical.status === 'pending' || r.insurance?.status === 'pending' || r.documents.some((d: any) => d.required && d.accepted !== true);
  const visible = filter === 'problems' ? rows.filter(problem) : rows;

  return (
    <section className="rounded-[1.25rem] border border-white/10 bg-zinc-950">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left">
        <span>
          <span className="block text-[15px] font-semibold text-white">Медогляди й договори</span>
          <span className="block text-xs text-zinc-500">Хто без довідки, у кого скоро закінчується, хто не підписав</span>
        </span>
        {open ? <ChevronUp size={18} className="text-zinc-500" /> : <ChevronDown size={18} className="text-zinc-500" />}
      </button>
      {open && (
        <div className="border-t border-white/10 px-5 py-4 space-y-3">
          <div className="flex gap-2">
            {(['problems', 'all'] as const).map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={`h-9 px-4 rounded-full text-sm font-semibold ${filter === f ? 'bg-white text-black' : 'border border-white/15 text-zinc-300'}`}>
                {f === 'problems' ? 'Потребують уваги' : 'Усі'}
              </button>
            ))}
          </div>
          {loading ? (
            <div className="py-6 flex justify-center"><RefreshCw className="animate-spin text-zinc-500" size={18} /></div>
          ) : visible.length === 0 ? (
            <p className="text-sm text-zinc-400">{filter === 'problems' ? 'Усе гаразд: довідки чинні, договори підписані.' : 'Учнів немає.'}</p>
          ) : (
            <div className="rounded-xl border border-white/10 divide-y divide-white/10">
              {visible.map((r) => {
                const m = r.medical;
                const medText = !m ? 'Медогляду немає' : dLeft(m.valid_until) < 0 ? `Медогляд закінчився ${fmt(m.valid_until)}` : `Медогляд до ${fmt(m.valid_until)}${m.status === 'pending' ? ' · на перевірці' : ''}`;
                const medBad = !m || dLeft(m.valid_until) < 0;
                const signed = r.documents.filter((d: any) => d.required).every((d: any) => d.accepted === true);
                const media = r.documents.find((d: any) => d.key === 'media_consent')?.accepted;
                return (
                  <div key={r.id} className="px-4 py-3 space-y-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-semibold text-white truncate">{r.name}</span>
                      <span className="text-xs text-zinc-500 shrink-0">{r.group_name || 'без групи'}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className={medBad ? 'text-[#ff4d63]' : m?.status === 'pending' ? 'text-amber-400' : 'text-zinc-400'}>{medText}</span>
                      {r.insurance && <span className={r.insurance.status === 'pending' ? 'text-amber-400' : 'text-zinc-500'}>Страховка до {fmt(r.insurance.valid_until)}{r.insurance.status === 'pending' ? ' · на перевірці' : ''}</span>}
                      <span className={signed ? 'text-zinc-400' : 'text-[#ff4d63]'}>{signed ? 'Договір підписано' : 'Договір не підписано'}</span>
                      {media === false && <span className="text-amber-400">без фото й відео</span>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[m, r.insurance].filter(Boolean).map((rec: any) => {
                        const label = rec.kind === 'insurance' ? 'страховку' : 'медогляд';
                        return (
                          <React.Fragment key={rec.id}>
                            {rec.has_file && <button type="button" onClick={() => openFile(rec.id)} className="h-8 px-3 rounded-lg border border-white/15 text-xs text-zinc-200">Фото: {label}</button>}
                            {rec.status === 'pending' && (
                              <>
                                <button type="button" onClick={() => review(rec.id, 'confirmed')} className="h-8 px-3 rounded-lg bg-white text-black text-xs font-semibold">Прийняти {label}</button>
                                <button type="button" onClick={() => review(rec.id, 'rejected')} className="h-8 px-3 rounded-lg border border-white/15 text-xs text-zinc-200">Відхилити</button>
                              </>
                            )}
                          </React.Fragment>
                        );
                      })}
                      <button type="button" onClick={() => setAddFor(addFor === r.id ? null : r.id)} className="h-8 px-3 rounded-lg border border-white/15 text-xs text-zinc-200">Внести паперову</button>
                    </div>
                    {addFor === r.id && (
                      <div className="flex flex-wrap items-center gap-2">
                        <select value={addKind} onChange={(e) => setAddKind(e.target.value as any)} aria-label="Тип" className="h-9 rounded-lg bg-black border border-white/10 px-2 text-xs text-white">
                          <option value="medical">Медогляд</option>
                          <option value="insurance">Страховка</option>
                        </select>
                        <input type="date" value={addDate} onChange={(e) => setAddDate(e.target.value)} aria-label="Діє до" className="h-9 rounded-lg bg-black border border-white/10 px-2 text-xs text-white" />
                        <button type="button" onClick={() => add(r.id)} className="h-9 px-3 rounded-lg bg-[#C8102E] text-white text-xs font-semibold">Зберегти</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

// Реквізити й тексти договору та згод (адмін). Кожне збереження тексту — нова редакція, батьки підписують її знову.
export const DocumentsEditorCard = () => {
  const [docs, setDocs] = useState<any[]>([]);
  const [legal, setLegal] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ title: string; body: string }>({ title: '', body: '' });

  const load = () => fetch('/api/admin/documents', { headers: authHeaders() }).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d) return;
    setDocs(d.documents || []);
    setLegal(d.legal || {});
  }).catch(() => {});
  useEffect(() => { load(); }, []);

  const saveLegal = async () => {
    const res = await fetch('/api/admin/legal-details', { method: 'PUT', headers: authHeaders(), body: JSON.stringify(legal) });
    if (res.ok) { toast.success('Реквізити збережено'); load(); } else toast.error('Не вдалося');
  };
  const saveDoc = async (key: string) => {
    if (!window.confirm('Зберегти нову редакцію? Батьки побачать прохання підписати документ знову.')) return;
    const res = await fetch(`/api/admin/documents/${key}`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify(draft) });
    if (res.ok) { toast.success('Нову редакцію збережено'); setEditing(null); load(); } else toast.error('Не вдалося');
  };

  const fields: Array<[string, string]> = [
    ['executor', 'Хто надає послуги (назва ГО або ФОП, як у реєстрі)'],
    ['executor_code', 'Код ЄДРПОУ або РНОКПП'],
    ['executor_address', 'Юридична адреса'],
    ['executor_iban', 'IBAN'],
    ['phone', 'Телефон'],
    ['email', 'Пошта'],
    ['hall_address', 'Адреса залу'],
  ];

  return (
    <section className="rounded-[1.5rem] border border-white/10 bg-zinc-950 p-5 lg:p-6 space-y-5">
      <div className="flex items-start gap-3">
        <FileText size={20} className="mt-0.5 shrink-0 text-zinc-400" />
        <div>
          <h3 className="text-lg font-bold text-white">Договір і згоди</h3>
          <p className="mt-1 text-sm text-zinc-500">Реквізити підставляються в договір. Тексти видно на сторінці <a href="/documents" target="_blank" rel="noreferrer" className="underline">/documents</a>.</p>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {fields.map(([k, label]) => (
          <label key={k} className="block">
            <span className="text-xs text-zinc-500">{label}</span>
            <input value={legal[k] || ''} onChange={(e) => setLegal({ ...legal, [k]: e.target.value })} className="mt-1 w-full h-10 rounded-lg bg-black border border-white/10 px-3 text-sm text-white outline-none focus:border-red-600" />
          </label>
        ))}
      </div>
      <button type="button" onClick={saveLegal} className="h-10 px-4 rounded-xl bg-white text-black text-sm font-semibold">Зберегти реквізити</button>
      <div className="rounded-xl border border-white/10 divide-y divide-white/10">
        {docs.map((d) => (
          <div key={d.key} className="px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-white">{d.title} <span className="text-xs text-zinc-500">· редакція {d.version}</span></span>
              <button type="button" onClick={() => { setEditing(editing === d.key ? null : d.key); setDraft({ title: d.title, body: d.body }); }} className="text-xs text-zinc-400 underline">
                {editing === d.key ? 'Закрити' : 'Редагувати'}
              </button>
            </div>
            {editing === d.key && (
              <div className="mt-3 space-y-2">
                <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} aria-label="Назва" className="w-full h-10 rounded-lg bg-black border border-white/10 px-3 text-sm text-white" />
                <textarea value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} rows={14} aria-label="Текст" className="w-full rounded-lg bg-black border border-white/10 p-3 text-[13px] leading-relaxed text-white" />
                <button type="button" onClick={() => saveDoc(d.key)} className="h-10 px-4 rounded-xl bg-[#C8102E] text-white text-sm font-semibold">Зберегти нову редакцію</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};
