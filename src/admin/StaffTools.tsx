import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Users, Award, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';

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
