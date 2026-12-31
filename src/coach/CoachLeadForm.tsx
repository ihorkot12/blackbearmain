import React, { useEffect, useId, useRef, useState } from 'react';
import { CheckCircle2, Phone } from 'lucide-react';
import { Button } from '../components/landing-ui';
import { submitLead } from '../lib/leadTracking';
import type { CoachPageData } from './coachData';

const LABEL = 'mb-1.5 block text-sm font-bold text-zinc-200';
const FIELD = 'block h-12 w-full rounded-xl border border-zinc-500 bg-black px-4 text-base text-white outline-none transition-colors placeholder:text-zinc-400 hover:border-zinc-300 focus:border-red-500 focus-visible:ring-2 focus-visible:ring-red-500';

const CHIP = 'pointer-events-none flex h-12 items-center justify-center whitespace-nowrap rounded-xl border border-zinc-500 bg-black px-1.5 text-base font-bold text-zinc-200 transition-colors peer-checked:border-red-600 peer-checked:bg-red-700 peer-checked:text-white peer-hover:border-zinc-300 peer-focus-visible:ring-2 peer-focus-visible:ring-red-500 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-black';

/** Форма запису просто на сторінці тренера: одна вгорі, одна внизу. Заявка йде тим самим шляхом, що й із вікна QuickLeadModal */
export const CoachLeadForm = ({ c, cardRef, anchor, title, text, onStart }: {
  c: CoachPageData;
  cardRef: React.RefObject<HTMLDivElement | null>;
  /** id блоку, на який ведуть посилання */
  anchor: string;
  title?: string;
  text?: string;
  onStart?: () => void;
}) => {
  const uid = useId();
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState('');
  const [height, setHeight] = useState<number>();
  const done = useRef<HTMLDivElement | null>(null);
  const started = useRef(false);

  useEffect(() => { if (state === 'done') done.current?.focus({ preventScroll: true }); }, [state]);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (state !== 'idle') return;
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) || '').trim();
    setHeight(cardRef.current?.offsetHeight); // картка не стрибає, коли форма зміниться на відповідь
    setState('sending'); setError('');
    try {
      const r = await submitLead({ name: get('name'), phone: get('phone'), age_group: get('age'), location: c.place2 ? get('place') : `${c.area}, ${c.place.address}`, source: `coach_${c.id}` });
      if (r.ok) { setState('done'); return; }
      setError(r.error || 'Не вдалося надіслати заявку.');
    } catch {
      setError('Немає звʼязку з сервером.');
    }
    setState('idle');
  };

  const call = (
    <a href={`tel:+38${c.phone.replace(/\D/g, '')}`} className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded font-bold text-white underline decoration-red-600 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500">
      <Phone size={16} className="text-red-500" aria-hidden />{c.phone}
    </a>
  );

  return (
    <div ref={cardRef} id={anchor} style={state === 'done' ? { minHeight: height } : undefined} className="flex w-full scroll-mt-20 flex-col rounded-[28px] border border-white/15 bg-zinc-950 p-5 sm:p-6 lg:scroll-mt-80">
      {state === 'done' ? (
        <div ref={done} data-focus tabIndex={-1} role="status" className="my-auto py-8 text-center outline-none">
          <CheckCircle2 size={52} className="mx-auto mb-5 text-red-500" aria-hidden />
          <p className="text-2xl font-black text-white">Заявку прийнято</p>
          <p className="mx-auto mt-3 max-w-xs text-base leading-relaxed text-zinc-300">Зателефонуємо на ваш номер і підкажемо групу.</p>
          <p className="mt-4 text-base text-zinc-300">Або наберіть самі: {call}</p>
        </div>
      ) : (
        <form onSubmit={submit} onInput={() => { if (!started.current) { started.current = true; onStart?.(); } }} aria-label={title ? undefined : c.leadTitle} aria-labelledby={title ? `${uid}t` : undefined} className="my-auto">
          {title && <h2 id={`${uid}t`} className="text-[22px] font-black leading-tight text-white">{title}</h2>}
          {text && <p className="mb-4 mt-1.5 text-base leading-snug text-zinc-300">{text}</p>}
          <div className="space-y-3.5">
            <div>
              <label htmlFor={`${uid}n`} className={LABEL}>Ваше імʼя</label>
              <input id={`${uid}n`} data-focus name="name" type="text" required autoComplete="name" className={FIELD} />
            </div>
            <div>
              <label htmlFor={`${uid}p`} className={LABEL}>Телефон</label>
              <input id={`${uid}p`} name="phone" type="tel" inputMode="tel" required autoComplete="tel" placeholder="0XX XXX XX XX" className={FIELD} />
            </div>
            {c.place2 && (
              <fieldset>
                <legend className={LABEL}>Де зручніше</legend>
                <div className="flex flex-wrap gap-2">
                  {[[c.area, c.place.address], [c.place2.area, c.place2.address]].map(([a, addr]) => (
                    <label key={a} className="relative flex-1 cursor-pointer">
                      <input type="radio" name="place" value={`${a}, ${addr}`} required className="peer absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-xl" />
                      <span className={CHIP}>{a}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <fieldset>
              <legend className={LABEL}>Група за віком</legend>
              <div className="flex flex-wrap gap-2">
                {c.ages.map((a) => (
                  <label key={a.value} className="relative flex-1 cursor-pointer">
                    <input type="radio" name="age" value={a.value} defaultChecked={c.ages.length === 1} className="peer absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-xl" />
                    <span className={CHIP}>{a.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <div role="alert">
            {error && <p className="mt-4 rounded-xl border border-red-500/60 bg-red-950/60 px-4 py-2 text-base leading-snug text-white">{error} Спробуйте ще раз або зателефонуйте: {call}</p>}
          </div>
          <Button type="submit" disabled={state === 'sending'} aria-busy={state === 'sending'} showIcon={state !== 'sending'} className="mt-4 w-full !px-3 sm:whitespace-nowrap disabled:cursor-wait disabled:opacity-70">
            {state === 'sending' ? 'Надсилаємо…' : c.cta}
          </Button>
          <p className="mt-3 text-sm leading-snug text-zinc-400">Натискаючи кнопку, ви погоджуєтесь на обробку персональних даних.</p>
          {!error && <p className="mt-1 text-base leading-snug text-zinc-300">Або дзвоніть: {call}{c.phoneOwner && <span className="block text-sm text-zinc-400">Відповідає {c.phoneOwner}</span>}</p>}
        </form>
      )}
    </div>
  );
};
