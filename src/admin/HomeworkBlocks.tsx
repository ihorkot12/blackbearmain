import { BookOpenCheck, Check, ClipboardCheck, Clock3, Dumbbell, Sparkles, Target } from 'lucide-react';

export type AgeGroup = { id: string; label: string; min: number; max: number; rule: string; levels: Record<string, string> };

const FOCUS: Record<string, { label: string; icon: any; tone: string }> = {
  technique: { label: 'Техніка', icon: Target, tone: 'bg-red-600/15 text-red-300' },
  kata: { label: 'Ката', icon: BookOpenCheck, tone: 'bg-amber-500/15 text-amber-300' },
  conditioning: { label: 'Сила і витривалість', icon: Dumbbell, tone: 'bg-blue-500/15 text-blue-300' },
  flexibility: { label: 'Гнучкість і рівновага', icon: Sparkles, tone: 'bg-emerald-500/15 text-emerald-300' },
  discipline: { label: 'Дисципліна', icon: ClipboardCheck, tone: 'bg-white/10 text-zinc-300' },
};

export const pupilAge = (p: any): number | null => {
  if (p?.birthday) {
    const born = new Date(p.birthday);
    if (!Number.isNaN(born.getTime())) {
      const now = new Date();
      const before = now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate());
      const years = now.getFullYear() - born.getFullYear() - (before ? 1 : 0);
      if (years >= 2 && years < 100) return years;
    }
  }
  const age = Number(p?.age);
  return Number.isFinite(age) && age >= 2 && age < 100 ? age : null;
};

export const ageGroupOf = (age: number | null, ages: AgeGroup[]) => (age === null ? null : ages.find((a) => age >= a.min && age <= a.max)?.id || null);

/** Вік групи — за віком учнів, а якщо його не вказано, за назвою групи. */
export const guessAgeGroup = (pupils: any[], groupName: string, ages: AgeGroup[]): string | null => {
  const votes: Record<string, number> = {};
  pupils.forEach((p) => { const id = ageGroupOf(pupilAge(p), ages); if (id) votes[id] = (votes[id] || 0) + 1; });
  const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
  if (best) return best[0];
  const name = groupName.toLowerCase();
  if (/дорос|жін|18\+/.test(name)) return '18+';
  const from = Number(name.match(/(\d{1,2})\s*(?:[-–—+]|до|р)/)?.[1]);
  if (from) return ageGroupOf(from, ages);
  if (/підліт|юнак/.test(name)) return '12-17';
  if (/юніор|серед/.test(name)) return '7-12';
  if (/малюк|молодш/.test(name)) return '4-7';
  return null;
};

/** Складність — за поясами, а не за віком. */
export const guessDifficulty = (pupils: any[]): 'easy' | 'medium' | 'hard' => {
  const votes = { easy: 0, medium: 0, hard: 0 };
  pupils.forEach((p) => {
    const belt = String(p.belt || '').toLowerCase();
    if (/зелен|корич|чорн/.test(belt)) votes.hard += 1;
    else if (/син|жовт/.test(belt)) votes.medium += 1;
    else votes.easy += 1;
  });
  return votes.hard > votes.medium && votes.hard > votes.easy ? 'hard' : votes.medium > votes.easy ? 'medium' : 'easy';
};

export const HomeworkBlockCard = ({ block, selected, points, onSelect, children }: { block: any; selected: boolean; points?: number; onSelect: () => void; children?: any; key?: any }) => {
  const focus = FOCUS[block.focus] || FOCUS.technique;
  return (
    <article className={`flex flex-col rounded-3xl border p-5 ${selected ? 'border-red-500 bg-red-600/10' : 'border-white/10 bg-zinc-900/50'}`}>
      <div className="flex items-center justify-between gap-3">
        <span className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-semibold ${focus.tone}`}><focus.icon size={16} />{focus.label}</span>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-sm text-zinc-400"><Clock3 size={15} />{block.estimated_minutes} хв</span>
      </div>
      <h4 className="mt-4 text-xl font-bold leading-snug">{block.title}</h4>
      <p className="mt-1 text-sm leading-relaxed text-zinc-400">{block.goal || block.description}</p>
      {block.min_age > 7 && <p className="mt-2 text-sm font-semibold text-amber-300">Лише від {block.min_age} років</p>}
      {selected ? children : (
      <ol className="mt-4 divide-y divide-white/10 border-y border-white/10">
        {block.exercises.map((e: any, i: number) => (
          <li key={`${e.id}-${i}`} className="py-2.5">
            <span className="block font-medium leading-snug">{e.name}</span>
            <span className="block text-sm text-zinc-400">{Number(e.sets) > 1 ? `${e.sets} × ` : ''}{e.reps}</span>
          </li>
        ))}
      </ol>
      )}
      <button type="button" onClick={onSelect} aria-pressed={selected}
        className={`mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl font-semibold ${selected ? 'bg-red-600 text-white' : 'border border-white/15 bg-white/5 text-white'}`}>
        {selected ? <><Check size={18} />Обрано</> : 'Обрати'}
      </button>
      {points !== undefined && <p className="mt-3 text-center text-sm text-zinc-500">За виконання +{points}</p>}
    </article>
  );
};
