import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import {
  Award,
  Archive,
  BookOpenCheck,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  Dumbbell,
  FileSpreadsheet,
  Info,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Send,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';

import { ageGroupOf, guessAgeGroup, guessDifficulty, HomeworkBlockCard, pupilAge, type AgeGroup } from './admin/HomeworkBlocks';

type HomeworkExercise = {
  id?: string;
  name: string;
  target: string;
  sets?: number;
  reps?: string;
  rest?: string;
  note?: string;
  level?: string;
  equipment?: string;
  explanation?: string;
  cues?: string[];
  mistakes?: string[];
  safety?: string;
  progression?: string;
  diary_prompt?: string;
};

type HomeworkSuggestion = {
  title: string;
  description: string;
  focus: string;
  difficulty: string;
  estimated_minutes: number;
  exercises: HomeworkExercise[];
  coach_note?: string;
  recommended_for?: string;
  goal?: string;
  age?: string;
  min_age?: number;
};

type HomeworkItem = {
  id?: number;
  assignment_participant_id?: number;
  assignment_id?: number;
  title: string;
  description?: string;
  focus?: string;
  difficulty?: string;
  estimated_minutes?: number;
  due_date?: string;
  exercises?: HomeworkExercise[];
  status?: string;
  diary_entries?: any[];
  total_minutes?: number;
  parent_comment?: string;
  coach_feedback?: string;
  points_awarded?: number;
  participant_name?: string;
  group_name?: string;
  submitted_at?: string;
  reviewed_at?: string;
  recipients_count?: number;
  assigned_count?: number;
  in_progress_count?: number;
  submitted_count?: number;
  approved_count?: number;
  needs_work_count?: number;
};

type HomeworkLibrarySummary = {
  count?: number;
  focuses?: Array<{ id: string; label: string; count: number }>;
  focusCounts?: Record<string, number>;
  source?: string;
  sheetUrl?: string;
} | null;

type HomeworkDraft = {
  diary_entries: any[];
  parent_comment: string;
  total_minutes: number;
};

const focusOptions = [
  { id: 'technique', label: 'Техніка', icon: Target },
  { id: 'kata', label: 'Ката', icon: BookOpenCheck },
  { id: 'conditioning', label: 'Фізика', icon: Dumbbell },
  { id: 'flexibility', label: 'Гнучкість', icon: Sparkles },
  { id: 'discipline', label: 'Дисципліна', icon: ClipboardCheck },
];

const difficultyOptions = [
  { id: 'easy', label: 'Легко' },
  { id: 'medium', label: 'Норма' },
  { id: 'hard', label: 'Сильно' },
];

const statusLabel = (status?: string) => {
  if (status === 'approved') return 'Перевірено';
  if (status === 'needs_work') return 'Є правки';
  if (status === 'submitted') return 'На перевірці';
  if (status === 'in_progress') return 'В роботі';
  return 'Нове';
};

const statusClasses = (status?: string) => {
  if (status === 'approved') return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/20';
  if (status === 'needs_work') return 'bg-amber-500/15 text-amber-300 border-amber-500/20';
  if (status === 'submitted') return 'bg-blue-500/15 text-blue-300 border-blue-500/20';
  if (status === 'in_progress') return 'bg-zinc-400/10 text-zinc-300 border-zinc-400/20';
  return 'bg-red-500/15 text-red-300 border-red-500/20';
};

const difficultyLabel = (value?: string) => {
  if (value === 'easy') return 'легко';
  if (value === 'hard') return 'сильно';
  return 'норма';
};

const formatDate = (value?: string) => {
  if (!value) return 'без дедлайну';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });
};

const nextDate = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};

const normalizeExercises = (value: unknown): HomeworkExercise[] => {
  if (Array.isArray(value)) return value as HomeworkExercise[];
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

const adminRequest = async (url: string, options: RequestInit = {}) =>
  fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}`,
      ...(options.headers || {}),
    },
  });

const parentRequest = async (url: string, options: RequestInit = {}) =>
  fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      Authorization: `Bearer ${localStorage.getItem('parent_token') || ''}`,
      ...(options.headers || {}),
    },
  });

const levelLabel = (level?: string) => {
  if (level === 'beginner') return 'база';
  if (level === 'intermediate') return 'середній';
  if (level === 'advanced') return 'досвідчені';
  return '';
};

const ExerciseDetailsList = ({ exercises }: { exercises: HomeworkExercise[] }) => {
  const [openExerciseKey, setOpenExerciseKey] = useState<string | null>(null);

  return (
    <div className="grid gap-3">
      {exercises.map((exercise, index) => {
        const key = `${exercise.id || exercise.name}-${index}`;
        const isOpen = openExerciseKey === key;
        const hasDetails = Boolean(
          exercise.explanation ||
          exercise.cues?.length ||
          exercise.mistakes?.length ||
          exercise.safety ||
          exercise.progression ||
          exercise.diary_prompt ||
          exercise.equipment ||
          exercise.level
        );

        return (
          <div key={key} className="overflow-hidden rounded-2xl border border-white/5 bg-black/25">
            <button
              type="button"
              onClick={() => hasDetails && setOpenExerciseKey(isOpen ? null : key)}
              className="w-full p-4 text-left transition-colors hover:bg-white/[0.03]"
            >
              <div className="mb-2 flex items-start justify-between gap-3">
                <div>
                  <p className="font-black text-white">{exercise.name}</p>
                  <p className="mt-1 text-sm text-zinc-400">{exercise.target}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <div className="rounded-xl bg-red-600/15 px-3 py-1 text-xs font-black text-red-300">
                    {exercise.sets || 1} {(exercise.sets || 1) === 1 ? 'підхід' : (exercise.sets || 1) < 5 ? 'підходи' : 'підходів'}
                  </div>
                  {hasDetails && <ChevronDown className={`text-zinc-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} size={18} />}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-bold text-zinc-500">
                {exercise.reps && <span className="rounded-lg bg-white/5 px-3 py-1">{exercise.reps}</span>}
                {exercise.rest && <span className="rounded-lg bg-white/5 px-3 py-1">{exercise.rest.startsWith('без') ? exercise.rest : `пауза ${exercise.rest}`}</span>}
                {exercise.equipment && <span className="rounded-lg bg-white/5 px-3 py-1">{exercise.equipment}</span>}
                {levelLabel(exercise.level) && <span className="rounded-lg bg-red-500/10 px-3 py-1 text-red-200/80">{levelLabel(exercise.level)}</span>}
              </div>
              {exercise.note && <p className="mt-3 text-xs leading-relaxed text-zinc-500">{exercise.note}</p>}
              {hasDetails && (
                <div className="mt-3 inline-flex items-center gap-2 text-xs font-black uppercase text-red-300">
                  <Info size={14} />
                  {isOpen ? 'згорнути пояснення' : 'відкрити пояснення'}
                </div>
              )}
            </button>

            <AnimatePresence initial={false}>
              {isOpen && hasDetails && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="border-t border-white/5 px-4 pb-4 pt-3">
                    {exercise.explanation && (
                      <p className="rounded-xl bg-white/[0.03] p-3 text-sm leading-relaxed text-zinc-300">
                        {exercise.explanation}
                      </p>
                    )}
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      {exercise.cues?.length ? (
                        <div className="rounded-xl border border-emerald-500/10 bg-emerald-500/5 p-3">
                          <p className="mb-2 text-xs font-black uppercase text-emerald-300">Ключі техніки</p>
                          <ul className="space-y-1 text-xs leading-relaxed text-zinc-300">
                            {exercise.cues.map((cue, cueIndex) => <li key={cueIndex}>• {cue}</li>)}
                          </ul>
                        </div>
                      ) : null}
                      {exercise.mistakes?.length ? (
                        <div className="rounded-xl border border-amber-500/10 bg-amber-500/5 p-3">
                          <p className="mb-2 text-xs font-black uppercase text-amber-300">Типові помилки</p>
                          <ul className="space-y-1 text-xs leading-relaxed text-zinc-300">
                            {exercise.mistakes.map((mistake, mistakeIndex) => <li key={mistakeIndex}>• {mistake}</li>)}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                    <div className="mt-3 grid gap-3 md:grid-cols-3">
                      {exercise.safety && (
                        <p className="rounded-xl bg-red-500/10 p-3 text-xs leading-relaxed text-red-100/80">
                          <span className="mb-1 block font-black uppercase text-red-300">Безпека</span>
                          {exercise.safety}
                        </p>
                      )}
                      {exercise.progression && (
                        <p className="rounded-xl bg-blue-500/10 p-3 text-xs leading-relaxed text-blue-100/80">
                          <span className="mb-1 block font-black uppercase text-blue-300">Ускладнення</span>
                          {exercise.progression}
                        </p>
                      )}
                      {exercise.diary_prompt && (
                        <p className="rounded-xl bg-white/[0.04] p-3 text-xs leading-relaxed text-zinc-300">
                          <span className="mb-1 block font-black uppercase text-zinc-100">Щоденник</span>
                          {exercise.diary_prompt}
                        </p>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
};

export const HomeworkCoachModule = ({ role }: { role: string; coachId: number | null }) => {
  const [groups, setGroups] = useState<any[]>([]);
  const [participants, setParticipants] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<HomeworkItem[]>([]);
  const [submissions, setSubmissions] = useState<HomeworkItem[]>([]);
  const [suggestions, setSuggestions] = useState<HomeworkSuggestion[]>([]);
  const [selectedSuggestion, setSelectedSuggestion] = useState<HomeworkSuggestion | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<number[]>([]);
  const [focus, setFocus] = useState('technique');
  const [difficulty, setDifficulty] = useState('easy');
  const [catalog, setCatalog] = useState<{ ages: AgeGroup[]; blocks: HomeworkSuggestion[]; points: Record<string, number>; max_points: number } | null>(null);
  const [ageId, setAgeId] = useState('7-12');
  const [onlyMatchingAge, setOnlyMatchingAge] = useState(true);
  const [moreOpen, setMoreOpen] = useState(false);
  const [dueDate, setDueDate] = useState(nextDate(7));
  const [librarySummary, setLibrarySummary] = useState<HomeworkLibrarySummary>(null);
  const [sheetUrl, setSheetUrl] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSyncingLibrary, setIsSyncingLibrary] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [archivingId, setArchivingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [reviewDrafts, setReviewDrafts] = useState<Record<number, { coach_feedback: string; points_awarded: number }>>({});

  const ages = catalog?.ages || [];
  const age = ages.find(item => item.id === ageId);
  const pointsFor = (level?: string) => catalog?.points?.[level || 'medium'] ?? 5;
  const maxPoints = catalog?.max_points ?? 10;

  const groupPupils = useMemo(
    () => participants.filter(item => selectedGroupId && String(item.group_id || '') === selectedGroupId && item.status !== 'archived'),
    [participants, selectedGroupId]
  );
  const chosen = useMemo(
    () => (selectedGroupId ? groupPupils : participants.filter(item => selectedParticipantIds.includes(item.id))),
    [groupPupils, participants, selectedGroupId, selectedParticipantIds]
  );
  // Дитина іншого віку в групі отримає невідповідне навантаження, тому показуємо її окремо.
  const misfits = useMemo(
    () => chosen.filter(item => { const years = pupilAge(item); return years !== null && ages.length > 0 && ageGroupOf(years, ages) !== ageId; }),
    [chosen, ages, ageId]
  );
  const excluding = misfits.length > 0 && onlyMatchingAge;
  const recipients = excluding ? chosen.filter(item => !misfits.includes(item)) : chosen;
  const youngest = recipients.reduce((min: number, item) => Math.min(min, pupilAge(item) ?? 99), age?.min ?? 99);

  const applyAudience = (pupils: any[], groupName = '') => {
    const nextAge = guessAgeGroup(pupils, groupName, ages);
    if (nextAge) setAgeId(nextAge);
    if (pupils.length > 0) setDifficulty(guessDifficulty(pupils));
    setSelectedSuggestion(null);
    setSuggestions([]);
  };

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [groupsRes, participantsRes, assignmentsRes, submissionsRes, libraryRes, blocksRes] = await Promise.all([
        adminRequest('/api/groups'),
        adminRequest('/api/participants'),
        adminRequest('/api/homework'),
        adminRequest('/api/homework/submissions'),
        adminRequest('/api/homework/library'),
        adminRequest('/api/homework/blocks'),
      ]);
      if (blocksRes.ok) setCatalog(await blocksRes.json());
      setGroups(groupsRes.ok ? await groupsRes.json() : []);
      setParticipants(participantsRes.ok ? await participantsRes.json() : []);
      setAssignments(assignmentsRes.ok ? await assignmentsRes.json() : []);
      setSubmissions(submissionsRes.ok ? await submissionsRes.json() : []);
      const libraryData = libraryRes.ok ? await libraryRes.json() : null;
      setLibrarySummary(libraryData);
      if (libraryData?.sheetUrl) setSheetUrl(libraryData.sheetUrl);
    } catch {
      toast.error('Не вдалося завантажити домашні завдання');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      const selectedGroup = groups.find(group => String(group.id) === selectedGroupId);
      const res = await adminRequest('/api/homework/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          focus,
          difficulty,
          count: 24,
          group_name: selectedGroup?.name || '',
          youngest_age: youngest,
          seed: Date.now(),
        }),
      });
      const data = await res.json();
      const nextSuggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
      setSuggestions(nextSuggestions);
      if (nextSuggestions.length === 0) toast.info('Для цього віку на обрану тему комплексів немає. Візьміть готовий блок вище.');
      if (data.library) {
        setLibrarySummary(data.library);
        if (data.library.sheetUrl) setSheetUrl(data.library.sheetUrl);
      }
    } catch {
      toast.error('Не вдалося завантажити комплекси');
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadHomeworkLibrary = async () => {
    try {
      const res = await adminRequest('/api/homework/library');
      const data = await res.json();
      const exercises = Array.isArray(data.exercises) ? data.exercises : [];
      if (exercises.length === 0) {
        toast.error('Бібліотека вправ порожня');
        return;
      }
      const headers = ['focus', 'level', 'name', 'target', 'sets', 'reps', 'rest', 'equipment', 'note', 'explanation', 'safety', 'progression', 'diary_prompt'];
      const escapeCsv = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""').replace(/\r?\n/g, ' ')}"`;
      const csv = [
        headers.join(';'),
        ...exercises.map((exercise: any) => headers.map(header => escapeCsv(exercise[header])).join(';')),
      ].join('\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'black-bear-homework-library.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Не вдалося завантажити таблицю вправ');
    }
  };

  const syncHomeworkLibrary = async () => {
    const cleanUrl = sheetUrl.trim();
    if (!cleanUrl) {
      toast.error('Встав посилання на Google Sheets з базою вправ');
      return;
    }

    setIsSyncingLibrary(true);
    try {
      const res = await adminRequest('/api/homework/library/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sheetUrl: cleanUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Не вдалося синхронізувати Google Sheets');
        return;
      }
      setLibrarySummary({
        ...(data.library || {}),
        source: data.source,
        sheetUrl: data.sheetUrl,
      });
      setSheetUrl(data.sheetUrl || cleanUrl);
      toast.success(`База оновлена: ${data.active || data.imported || 0} активних вправ`);
    } catch {
      toast.error('Помилка синхронізації Google Sheets');
    } finally {
      setIsSyncingLibrary(false);
    }
  };

  const toggleParticipant = (id: number) => {
    setSelectedParticipantIds(current =>
      current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    );
  };

  const handleSend = async () => {
    if (!selectedSuggestion) {
      toast.error('Оберіть блок завдань');
      return;
    }
    if (recipients.length === 0) {
      toast.error(excluding ? 'Нікому з обраних цей блок не підходить за віком' : selectedGroupId ? 'У групі ще немає учнів' : 'Оберіть групу або окремих учнів');
      return;
    }

    setIsSending(true);
    try {
      const res = await adminRequest('/api/homework', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...selectedSuggestion,
          due_date: dueDate || null,
          group_id: selectedGroupId && !excluding ? selectedGroupId : null,
          participant_ids: selectedGroupId && !excluding ? [] : recipients.map(item => item.id),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Не вдалося розіслати ДЗ');
        return;
      }
      toast.success(`Надіслано в кабінети: ${data.count}`);
      setSuggestions([]);
      setSelectedSuggestion(null);
      setSelectedParticipantIds([]);
      fetchData();
    } catch {
      toast.error('Помилка розсилки');
    } finally {
      setIsSending(false);
    }
  };

  const archiveAssignment = async (item: HomeworkItem) => {
    if (!item.id || !window.confirm('Архівувати це домашнє завдання? Воно зникне з активних списків, але історія залишиться.')) return;
    setArchivingId(item.id);
    try {
      const res = await adminRequest(`/api/homework/${item.id}/archive`, { method: 'PATCH' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Не вдалося архівувати ДЗ');
        return;
      }
      toast.success('ДЗ перенесено в архів');
      fetchData();
    } catch {
      toast.error('Помилка архівації');
    } finally {
      setArchivingId(null);
    }
  };

  const deleteAssignment = async (item: HomeworkItem) => {
    if (!item.id || !window.confirm('Видалити помилкове ДЗ? Це можна робити тільки якщо учні ще не почали виконання.')) return;
    setDeletingId(item.id);
    try {
      const res = await adminRequest(`/api/homework/${item.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(res.status === 409 ? 'Учні вже почали виконання. Краще архівувати.' : data.error || 'Не вдалося видалити ДЗ');
        return;
      }
      toast.success('Помилкове ДЗ видалено');
      fetchData();
    } catch {
      toast.error('Помилка видалення');
    } finally {
      setDeletingId(null);
    }
  };

  const reviewSubmission = async (submission: HomeworkItem, status: 'approved' | 'needs_work') => {
    if (!submission.id) return;
    const draft = reviewDrafts[submission.id] || { coach_feedback: '', points_awarded: pointsFor(submission.difficulty) };
    setReviewingId(submission.id);
    try {
      const res = await adminRequest(`/api/homework/submissions/${submission.id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, status }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || 'Не вдалося перевірити');
        return;
      }
      toast.success(status === 'approved' ? 'ДЗ зараховано' : 'Відправлено на доопрацювання');
      setSubmissions(current => current.filter(item => item.id !== submission.id));
      setReviewDrafts(current => {
        const next = { ...current };
        delete next[submission.id || 0];
        return next;
      });
      fetchData();
    } catch {
      toast.error('Помилка перевірки');
    } finally {
      setReviewingId(null);
    }
  };

  const submitted = submissions.filter(item => item.status === 'submitted');

  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-3xl font-bold">Домашні завдання</h2>
        <p className="mt-1 text-zinc-400">Оберіть, кому, і готовий блок. Активних завдань: {assignments.length}, чекають перевірки: {submitted.length}.</p>
      </header>

      <section className="space-y-6">
        <div className="grid gap-4 lg:grid-cols-2">
          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-zinc-300">Кому</span>
            <select
              value={selectedGroupId}
              onChange={event => {
                const id = event.target.value;
                setSelectedGroupId(id);
                setSelectedParticipantIds([]);
                applyAudience(id ? participants.filter(item => String(item.group_id || '') === id) : [], groups.find(group => String(group.id) === id)?.name);
              }}
              className="h-13 min-h-12 w-full rounded-2xl border border-white/10 bg-zinc-900 px-4 text-white"
            >
              <option value="">Окремим учням</option>
              {groups.map(group => <option key={group.id} value={String(group.id)}>{group.name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-zinc-300">Виконати до</span>
            <input type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} className="h-13 min-h-12 w-full rounded-2xl border border-white/10 bg-zinc-900 px-4 text-white" />
          </label>
        </div>

        {!selectedGroupId && (
          <div className="max-h-64 divide-y divide-white/10 overflow-y-auto rounded-3xl border border-white/10 bg-zinc-900/40">
            {participants.length === 0 && <p className="p-5 text-sm text-zinc-400">{isLoading ? 'Завантажуємо учнів…' : 'Учнів ще немає.'}</p>}
            {participants.map(item => (
              <label key={item.id} className="flex min-h-12 items-center gap-3 px-4 py-2">
                <input type="checkbox" checked={selectedParticipantIds.includes(item.id)} onChange={() => {
                  toggleParticipant(item.id);
                  const next = selectedParticipantIds.includes(item.id) ? selectedParticipantIds.filter(id => id !== item.id) : [...selectedParticipantIds, item.id];
                  applyAudience(participants.filter(pupil => next.includes(pupil.id)));
                }} className="h-5 w-5 accent-red-600" />
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <span className="shrink-0 text-sm text-zinc-500">{item.group_name || 'без групи'}</span>
              </label>
            ))}
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-sm font-semibold text-zinc-300">Вік</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Вік">
              {ages.map(item => (
                <button key={item.id} type="button" aria-pressed={ageId === item.id} onClick={() => { setAgeId(item.id); setOnlyMatchingAge(true); setSelectedSuggestion(null); setSuggestions([]); }}
                  className={`min-h-12 rounded-2xl border text-sm font-semibold ${ageId === item.id ? 'border-red-500 bg-red-600/15 text-white' : 'border-white/10 bg-zinc-900/50 text-zinc-400'}`}>{item.label}</button>
              ))}
            </div>
            {age && <p className="mt-2 text-sm text-zinc-400">{age.rule}</p>}
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold text-zinc-300">Складність</p>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Складність">
              {difficultyOptions.map(item => (
                <button key={item.id} type="button" aria-pressed={difficulty === item.id} onClick={() => { setDifficulty(item.id); setSelectedSuggestion(null); setSuggestions([]); }}
                  className={`min-h-12 rounded-2xl border text-sm font-semibold ${difficulty === item.id ? 'border-red-500 bg-red-600/15 text-white' : 'border-white/10 bg-zinc-900/50 text-zinc-400'}`}>{item.label}</button>
              ))}
            </div>
            {age && <p className="mt-2 text-sm text-zinc-400">Для кого: {age.levels[difficulty]}</p>}
          </div>
        </div>

        {misfits.length > 0 && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
            <p className="text-amber-100">Інший вік: {misfits.map(item => `${item.name} (${pupilAge(item)})`).join(', ')}. Для них краще окремий блок.</p>
            <label className="mt-2 flex min-h-11 items-center gap-3">
              <input type="checkbox" checked={onlyMatchingAge} onChange={event => setOnlyMatchingAge(event.target.checked)} className="h-5 w-5 accent-red-600" />
              Не надсилати їм цей блок
            </label>
          </div>
        )}

        <div className="grid items-start gap-4 lg:grid-cols-3">
          {(catalog?.blocks || []).filter(item => item.age === ageId && item.difficulty === difficulty).map(block => (
            <HomeworkBlockCard key={block.title} block={block} points={pointsFor(block.difficulty)} selected={selectedSuggestion?.title === block.title}
              onSelect={() => setSelectedSuggestion(selectedSuggestion?.title === block.title ? null : block)}>
              <div className="mt-4"><p className="mb-3 text-sm text-zinc-300">{block.description.slice(block.goal?.length || 0).trim()}</p><ExerciseDetailsList exercises={block.exercises} /></div>
            </HomeworkBlockCard>
          ))}
          {!catalog && <p className="rounded-3xl border border-white/10 p-8 text-center text-zinc-400 lg:col-span-3">{isLoading ? 'Завантажуємо блоки…' : 'Блоки не завантажилися. Оновіть сторінку.'}</p>}
        </div>

        {selectedSuggestion && createPortal(
          <div className="bb-calm fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex flex-col gap-3 text-white rounded-3xl border border-white/15 bg-zinc-900 p-4 shadow-2xl sm:flex-row sm:items-center lg:bottom-24 lg:left-auto lg:right-12 lg:w-[34rem]">
            <p className="min-w-0 flex-1 text-sm text-zinc-300"><span className="block font-semibold text-white">{selectedSuggestion.title}</span>{recipients.length > 0 ? `Отримають: ${recipients.length}` : excluding ? 'Нікому з обраних цей блок не підходить за віком' : 'Оберіть групу або учнів угорі'}</p>
            <button type="button" onClick={handleSend} disabled={isSending || recipients.length === 0} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-red-600 px-6 font-semibold text-white disabled:opacity-40">
              {isSending ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}Надіслати в кабінети
            </button>
          </div>,
          document.body
        )}
        {selectedSuggestion && <div className="h-32" aria-hidden />}

        {ageId !== '4-7' && (
          <div className="rounded-3xl border border-white/10 bg-zinc-900/30">
            <button type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)} className="flex min-h-14 w-full items-center justify-between gap-3 px-5 text-left font-semibold">
              Комплекси до атестації за темою
              <ChevronDown size={20} className={`shrink-0 text-zinc-500 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            </button>
            {moreOpen && (
              <div className="space-y-4 px-5 pb-5">
                <div className="flex flex-wrap gap-2">
                  {focusOptions.map(item => (
                    <button key={item.id} type="button" aria-pressed={focus === item.id} onClick={() => setFocus(item.id)} className={`flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold ${focus === item.id ? 'border-red-500 bg-red-600/15 text-white' : 'border-white/10 text-zinc-400'}`}><item.icon size={16} />{item.label}</button>
                  ))}
                  <button type="button" onClick={handleGenerate} disabled={isGenerating} className="flex min-h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-black disabled:opacity-50">{isGenerating && <Loader2 className="animate-spin" size={16} />}Показати</button>
                </div>
                {suggestions.length > 0 && (
                  <div className="grid items-start gap-4 lg:grid-cols-3">
                    {suggestions.map(item => (
                      <HomeworkBlockCard key={item.title} block={item} points={pointsFor(item.difficulty)} selected={selectedSuggestion?.title === item.title} onSelect={() => setSelectedSuggestion(selectedSuggestion?.title === item.title ? null : item)}>
                        <div className="mt-4"><ExerciseDetailsList exercises={item.exercises} /></div>
                      </HomeworkBlockCard>
                    ))}
                  </div>
                )}
                {librarySummary && (
                  <button type="button" onClick={downloadHomeworkLibrary} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-zinc-400"><FileSpreadsheet size={16} />Завантажити всі вправи таблицею ({librarySummary.count || 0})</button>
                )}
                  {role === 'admin' && (
                    <div className="mt-4 rounded-2xl border border-white/10 bg-black/25 p-4">
                      <div className="mb-3 flex items-center gap-2 text-xs font-black uppercase text-zinc-400">
                        <FileSpreadsheet size={15} className="text-emerald-400" />
                        Google Sheets база вправ
                      </div>
                      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                        <input
                          value={sheetUrl}
                          onChange={event => setSheetUrl(event.target.value)}
                          placeholder="https://docs.google.com/spreadsheets/d/..."
                          className="h-11 min-w-0 rounded-xl border border-white/10 bg-black px-4 text-sm text-white outline-none placeholder:text-zinc-600"
                        />
                        <button
                          type="button"
                          onClick={syncHomeworkLibrary}
                          disabled={isSyncingLibrary}
                          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-black uppercase text-black transition-colors hover:bg-emerald-400 disabled:opacity-50"
                        >
                          {isSyncingLibrary ? <Loader2 className="animate-spin" size={15} /> : <RefreshCw size={15} />}
                          синхронізувати
                        </button>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                        Редагуй вправи в Google Sheets, потім натисни синхронізацію. Вимкнути вправу можна через active = FALSE.
                      </p>
                    </div>
                  )}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-[2rem] border border-white/10 bg-zinc-950 p-6">
          <h3 className="mb-5 text-2xl font-black uppercase text-white">Активні розсилки</h3>
          <div className="space-y-3">
            {assignments.map(item => (
              <div key={item.id} className="rounded-2xl border border-white/5 bg-white/[0.03] p-4">
                <div className="mb-3 flex items-start justify-between gap-4">
                  <div>
                    <p className="font-black text-white">{item.title}</p>
                    <p className="text-sm text-zinc-500">{item.group_name || 'окремі учні'} · дедлайн {formatDate(item.due_date)}</p>
                  </div>
                  <span className="rounded-xl bg-white/5 px-3 py-1 text-xs font-black text-zinc-300">{item.recipients_count || 0}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center text-xs font-bold sm:grid-cols-5">
                  <div className="rounded-xl bg-white/5 p-2 text-zinc-300">нові {item.assigned_count || 0}</div>
                  <div className="rounded-xl bg-zinc-500/10 p-2 text-zinc-300">в роботі {item.in_progress_count || 0}</div>
                  <div className="rounded-xl bg-blue-500/10 p-2 text-blue-300">на перевірці {item.submitted_count || 0}</div>
                  <div className="rounded-xl bg-emerald-500/10 p-2 text-emerald-300">готово {item.approved_count || 0}</div>
                  <div className="rounded-xl bg-amber-500/10 p-2 text-amber-300">правки {item.needs_work_count || 0}</div>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => archiveAssignment(item)}
                    disabled={archivingId === item.id}
                    className="flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 text-xs font-black uppercase text-zinc-200 transition-colors hover:bg-white/10 disabled:opacity-50"
                  >
                    {archivingId === item.id ? <Loader2 className="animate-spin" size={14} /> : <Archive size={14} />}
                    Архів
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteAssignment(item)}
                    disabled={deletingId === item.id}
                    className="flex h-10 items-center justify-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 text-xs font-black uppercase text-red-200 transition-colors hover:bg-red-500/15 disabled:opacity-50"
                  >
                    {deletingId === item.id ? <Loader2 className="animate-spin" size={14} /> : <Trash2 size={14} />}
                    Видалити помилкове
                  </button>
                </div>
              </div>
            ))}
            {!isLoading && assignments.length === 0 && <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-sm text-zinc-500">Розсилок ще немає</div>}
          </div>
        </div>

        <div className="rounded-[2rem] border border-white/10 bg-zinc-950 p-6">
          <h3 className="mb-5 text-2xl font-black uppercase text-white">Перевірка щоденників</h3>
          <div className="space-y-4">
            {submitted.slice(0, 12).map(item => {
              const exercises = normalizeExercises(item.exercises);
              const draft = reviewDrafts[item.id || 0] || { coach_feedback: item.coach_feedback || '', points_awarded: pointsFor(item.difficulty) };
              const isReviewing = reviewingId === item.id;
              return (
                <div key={item.id} className="rounded-2xl border border-white/5 bg-white/[0.03] p-5">
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className={`rounded-full border px-3 py-1 text-xs font-black ${statusClasses(item.status)}`}>{statusLabel(item.status)}</span>
                        <span className="text-xs font-bold text-zinc-500">{item.group_name || 'без групи'}</span>
                      </div>
                      <p className="font-black text-white">{item.participant_name}</p>
                      <p className="text-sm text-zinc-400">{item.title}</p>
                    </div>
                    <div className="text-sm font-bold text-zinc-500">{item.total_minutes || 0} хв</div>
                  </div>

                  <div className="mb-4 grid gap-2">
                    {(item.diary_entries || []).map((entry: any, index: number) => (
                      <div key={index} className="rounded-xl bg-black/25 p-3 text-sm text-zinc-300">
                        <span className="font-bold text-white">{entry.exercise_name || exercises[index]?.name || 'Вправа'}:</span> {Number(entry.sets_done || 0) > 0 ? `зроблено, ${Number(entry.sets_done) > 1 ? `${entry.sets_done} × ` : ''}${entry.reps_done || ''}` : 'не зроблено'}
                        {entry.note && <p className="mt-1 text-xs text-zinc-500">{entry.note}</p>}
                      </div>
                    ))}
                    {item.parent_comment && <p className="rounded-xl bg-blue-500/10 p-3 text-sm text-blue-100/80">Коментар: {item.parent_comment}</p>}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
                    <input
                      value={draft.coach_feedback}
                      onChange={event => setReviewDrafts(current => ({ ...current, [item.id || 0]: { ...draft, coach_feedback: event.target.value } }))}
                      placeholder="Коментар тренера..."
                      className="h-12 rounded-xl border border-white/10 bg-black px-4 text-sm text-white outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      max={maxPoints}
                      aria-label={`Бали, від 0 до ${maxPoints}`}
                      value={draft.points_awarded}
                      onChange={event => setReviewDrafts(current => ({ ...current, [item.id || 0]: { ...draft, points_awarded: Math.max(0, Math.min(maxPoints, Math.trunc(Number(event.target.value)) || 0)) } }))}
                      className="h-12 rounded-xl border border-white/10 bg-black px-4 text-sm text-white outline-none"
                    />
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <button type="button" onClick={() => reviewSubmission(item, 'approved')} disabled={isReviewing} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-black uppercase text-black disabled:opacity-50">
                      {isReviewing ? <Loader2 className="animate-spin" size={16} /> : <Award size={16} />}
                      Зарахувати
                    </button>
                    <button type="button" onClick={() => reviewSubmission(item, 'needs_work')} disabled={isReviewing} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-amber-400 text-sm font-black uppercase text-black disabled:opacity-50">
                      {isReviewing ? <Loader2 className="animate-spin" size={16} /> : <MessageSquareText size={16} />}
                      На правки
                    </button>
                  </div>
                </div>
              );
            })}
            {!isLoading && submitted.length === 0 && <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-sm text-zinc-500">Щоденників на перевірку немає</div>}
          </div>
        </div>
      </section>
    </div>
  );
};

type HomeworkFocusTarget = {
  id?: number | null;
  title?: string;
  nonce?: number;
} | null;

export const HomeworkParentDiary = ({
  participantId,
  focusTarget,
  audience = 'family',
}: {
  participantId?: number | null;
  focusTarget?: HomeworkFocusTarget;
  audience?: 'family' | 'adult';
}) => {
  const [items, setItems] = useState<HomeworkItem[]>([]);
  const [drafts, setDrafts] = useState<Record<number, HomeworkDraft>>({});
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);

  const buildDraft = (item: HomeworkItem): HomeworkDraft => {
    const exercises = normalizeExercises(item.exercises);
    const currentEntries = Array.isArray(item.diary_entries) && item.diary_entries.length > 0
      ? item.diary_entries
      : exercises.map((exercise, index) => ({
          exercise_id: exercise.id || `exercise_${index + 1}`,
          exercise_name: exercise.name,
          sets_done: 0,
          reps_done: '',
          minutes: 0,
          note: '',
        }));

    return {
      diary_entries: currentEntries,
      parent_comment: item.parent_comment || '',
      total_minutes: Number(item.total_minutes || currentEntries.reduce((sum: number, entry: any) => sum + Number(entry.minutes || 0), 0)),
    };
  };

  const resolveFocusedHomeworkId = (list: HomeworkItem[]) => {
    const targetId = Number(focusTarget?.id || 0);
    if (Number.isFinite(targetId) && targetId > 0) {
      const byParticipantAssignment = list.find(item => Number(item.assignment_participant_id) === targetId);
      if (byParticipantAssignment?.assignment_participant_id) return byParticipantAssignment.assignment_participant_id;

      const byAssignment = list.find(item => Number(item.assignment_id) === targetId);
      if (byAssignment?.assignment_participant_id) return byAssignment.assignment_participant_id;
    }

    const targetTitle = String(focusTarget?.title || '').trim().toLowerCase();
    if (targetTitle) {
      const byTitle = list.find(item => {
        const itemTitle = String(item.title || '').toLowerCase();
        return itemTitle.includes(targetTitle) || targetTitle.includes(itemTitle);
      });
      if (byTitle?.assignment_participant_id) return byTitle.assignment_participant_id;
    }

    return null;
  };

  const fetchHomework = async () => {
    setIsLoading(true);
    try {
      const res = await parentRequest('/api/parent/homework');
      const data = res.ok ? await res.json() : [];
      const nextItems = Array.isArray(data) ? data : [];
      setItems(nextItems);
      const nextDrafts: Record<number, HomeworkDraft> = {};
      nextItems.forEach((item: HomeworkItem) => {
        if (item.assignment_participant_id) nextDrafts[item.assignment_participant_id] = buildDraft(item);
      });
      setDrafts(nextDrafts);
      const focusedId = resolveFocusedHomeworkId(nextItems);
      if (focusedId) setExpandedId(focusedId);
      else if (!expandedId && nextItems[0]?.assignment_participant_id) setExpandedId(nextItems[0].assignment_participant_id);
    } catch {
      toast.error('Не вдалося завантажити домашні завдання');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchHomework();
  }, [participantId]);

  useEffect(() => {
    const focusedId = resolveFocusedHomeworkId(items);
    if (!focusedId) return;
    setExpandedId(focusedId);
    window.setTimeout(() => {
      document.getElementById(`homework-item-${focusedId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [focusTarget?.nonce]);

  const updateEntry = (itemId: number, entryIndex: number, field: string, value: any) => {
    setDrafts(current => {
      const draft = current[itemId];
      if (!draft) return current;
      const diary_entries = draft.diary_entries.map((entry, index) =>
        index === entryIndex ? { ...entry, [field]: value } : entry
      );
      return { ...current, [itemId]: { ...draft, diary_entries } };
    });
  };

  // Позначка «зроблено» записує план вправи: підходи й повтори окремо вводити не треба.
  const toggleDone = (itemId: number, entryIndex: number, exercise?: HomeworkExercise) => {
    setDrafts(current => {
      const draft = current[itemId];
      if (!draft) return current;
      const diary_entries = draft.diary_entries.map((entry, index) => {
        if (index !== entryIndex) return entry;
        const done = Number(entry.sets_done || 0) > 0;
        return { ...entry, sets_done: done ? 0 : Number(exercise?.sets || 1), reps_done: done ? '' : exercise?.reps || '' };
      });
      return { ...current, [itemId]: { ...draft, diary_entries } };
    });
  };

  const saveDiary = async (item: HomeworkItem, status: 'in_progress' | 'submitted') => {
    const id = item.assignment_participant_id;
    if (!id || !drafts[id]) return;
    setSavingId(id);
    try {
      const res = await parentRequest(`/api/parent/homework/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...drafts[id], status }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || 'Не вдалося зберегти щоденник');
        return;
      }
      toast.success(status === 'submitted' ? 'Відправлено тренеру' : 'Щоденник збережено');
      fetchHomework();
    } catch {
      toast.error('Помилка збереження');
    } finally {
      setSavingId(null);
    }
  };

  const activeCount = items.filter(item => !['approved'].includes(item.status || '')).length;
  const introText = audience === 'adult'
    ? 'Тут ви відмічаєте домашню роботу: які вправи зроблено, скільки це зайняло і що було складно.'
    : 'Тут дитина або батьки відмічають, що зроблено вдома: які вправи зроблено, скільки це зайняло і що було складно.';

  return (
    <div className="space-y-8">
      <header className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="mb-3 text-xs font-black uppercase text-red-500">Домашній щоденник</p>
          <h2 className="text-4xl font-black uppercase text-white lg:text-5xl">Домашні завдання</h2>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-400">
            {introText}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:w-72">
          <div className="rounded-2xl border border-white/5 bg-zinc-900/60 p-4">
            <Clock3 className="mb-3 text-red-500" size={18} />
            <div className="text-2xl font-black text-white">{activeCount}</div>
            <div className="text-xs font-bold uppercase text-zinc-500">активні</div>
          </div>
          <button type="button" onClick={fetchHomework} className="rounded-2xl border border-white/5 bg-zinc-900/60 p-4 text-left transition-colors hover:bg-zinc-900">
            <RefreshCw className="mb-3 text-red-500" size={18} />
            <div className="text-sm font-black uppercase text-white">Оновити</div>
            <div className="text-xs font-bold uppercase text-zinc-500">список</div>
          </button>
        </div>
      </header>

      {isLoading ? (
        <div className="flex justify-center p-20">
          <Loader2 className="animate-spin text-red-600" size={42} />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[2rem] border border-dashed border-white/10 bg-zinc-900/30 p-16 text-center">
          <ClipboardCheck className="mx-auto mb-4 text-zinc-700" size={52} />
          <p className="font-bold text-zinc-500">Домашніх завдань поки немає</p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map(item => {
            const id = item.assignment_participant_id || 0;
            const draft = drafts[id] || buildDraft(item);
            const exercises = normalizeExercises(item.exercises);
            const expanded = expandedId === id;
            return (
              <div id={`homework-item-${id}`} key={id} className="overflow-hidden rounded-[2rem] border border-white/10 bg-zinc-950">
                <button type="button" onClick={() => setExpandedId(expanded ? null : id)} className="flex w-full flex-col gap-4 p-5 text-left md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <span className={`rounded-full border px-3 py-1 text-xs font-black ${statusClasses(item.status)}`}>{statusLabel(item.status)}</span>
                      <span className="rounded-full bg-white/5 px-3 py-1 text-xs font-bold text-zinc-500">до {formatDate(item.due_date)}</span>
                      <span className="rounded-full bg-white/5 px-3 py-1 text-xs font-bold text-zinc-500">{difficultyLabel(item.difficulty)}</span>
                    </div>
                    <h3 className="text-2xl font-black uppercase text-white">{item.title}</h3>
                    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">{item.description}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-red-600/10 px-4 py-3 text-center">
                      <div className="text-xl font-black text-red-300">{item.estimated_minutes || 15}</div>
                      <div className="text-xs font-bold uppercase text-red-200/60">хв</div>
                    </div>
                    <ChevronDown className={`text-zinc-500 transition-transform ${expanded ? 'rotate-180' : ''}`} size={22} />
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-white/5 p-5">
                        <ExerciseDetailsList exercises={exercises} />

                        <div className="mt-6 space-y-3">
                          <h4 className="font-black uppercase text-white">Щоденник виконання</h4>
                          {draft.diary_entries.map((entry, index) => (
                            <div key={`${entry.exercise_id}-${index}`} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                              <label className="flex min-h-11 items-center gap-3">
                                <input type="checkbox" checked={Number(entry.sets_done || 0) > 0} disabled={item.status === 'approved'} onChange={() => toggleDone(id, index, exercises[index])} className="h-6 w-6 shrink-0 accent-red-600" />
                                <span className="min-w-0">
                                  <span className="block font-semibold text-white">{entry.exercise_name || exercises[index]?.name || `Вправа ${index + 1}`}</span>
                                  <span className="block text-sm text-zinc-400">{Number(exercises[index]?.sets) > 1 ? `${exercises[index].sets} × ` : ''}{exercises[index]?.reps}</span>
                                </span>
                              </label>
                              <input
                                value={entry.note || ''}
                                disabled={item.status === 'approved'}
                                onChange={event => updateEntry(id, index, 'note', event.target.value)}
                                aria-label="Нотатка до вправи"
                                placeholder={exercises[index]?.diary_prompt || 'Що було складно?'}
                                className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-black px-3 text-white outline-none placeholder:text-sm placeholder:text-zinc-500"
                              />
                            </div>
                          ))}
                        </div>

                        <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_13rem]">
                          <textarea
                            value={draft.parent_comment}
                            onChange={event => setDrafts(current => ({ ...current, [id]: { ...draft, parent_comment: event.target.value } }))}
                            placeholder="Коментар від батьків або дитини..."
                            className="min-h-24 rounded-2xl border border-white/10 bg-black p-4 text-sm text-white outline-none"
                          />
                          <div className="rounded-2xl border border-white/5 bg-black/30 p-4">
                            <p className="text-xs font-bold uppercase text-zinc-500">Разом часу</p>
                            <label className="mt-2 flex items-center gap-2 text-white">
                              <input type="number" inputMode="numeric" min={0} max={240} aria-label="Скільки хвилин займалися" disabled={item.status === 'approved'} value={draft.total_minutes || ''} placeholder="0" onChange={event => setDrafts(current => ({ ...current, [id]: { ...draft, total_minutes: Math.max(0, Math.min(240, Math.trunc(Number(event.target.value)) || 0)) } }))} className="h-11 w-24 rounded-xl border border-white/10 bg-black px-3 text-lg font-bold outline-none" />
                              хв
                            </label>
                            {item.coach_feedback && (
                              <p className="mt-4 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-100/80">{item.coach_feedback}</p>
                            )}
                            {Number(item.points_awarded || 0) > 0 && (
                              <p className="mt-3 rounded-xl bg-emerald-500/10 p-3 text-sm font-black text-emerald-300">+{item.points_awarded} балів</p>
                            )}
                          </div>
                        </div>

                        {item.status !== 'approved' && (
                        <div className="mt-5 grid gap-3 sm:grid-cols-2">
                          <button type="button" onClick={() => saveDiary(item, 'in_progress')} disabled={savingId === id} className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 text-sm font-black uppercase text-white transition-colors hover:bg-white/10 disabled:opacity-50">
                            {savingId === id ? <Loader2 className="animate-spin" size={18} /> : <ClipboardCheck size={18} />}
                            Зберегти
                          </button>
                          <button type="button" onClick={() => saveDiary(item, 'submitted')} disabled={savingId === id} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-red-600 text-sm font-black uppercase text-white transition-colors hover:bg-red-700 disabled:opacity-50">
                            {savingId === id ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
                            Відправити тренеру
                          </button>
                        </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
