import React, { useEffect, useRef, useState } from 'react';
import { Play, X } from 'lucide-react';

type Tab = 'video' | 'stairs';
const TABS: [Tab, string][] = [['video', 'Від метро'], ['stairs', 'Як спуститись']];
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

/** Дорога до залу на Шулявці: маленька картка, відео й схема відкриваються віконцем завбільшки з телефон. */
export const RouteCard = ({ className = '', big = false }: { className?: string; big?: boolean }) => {
  const [tab, setTab] = useState<Tab | null>(null);
  if (big) return (
    <div className={`mx-auto w-full max-w-[290px] ${className}`}>
      <button type="button" onClick={() => setTab('video')} aria-label="Дивитись відео: від метро «Шулявська» до залу" className={`group relative block w-full overflow-hidden rounded-[28px] border border-white/15 ${focus}`}>
        <img src="/route/vid-metro-do-zalu.webp" alt="Маршрут від метро «Шулявська» до залу карате Black Bear Dojo" width={720} height={1280} loading="lazy" className="block h-auto w-full" />
        <span aria-hidden="true" className="absolute bottom-5 right-5 flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white shadow-[0_0_40px_rgba(225,1,9,.6)] transition-transform group-hover:scale-110"><Play size={26} fill="currentColor" className="ml-1" /></span>
      </button>
      {tab && <RouteDialog tab={tab} setTab={setTab} />}
    </div>
  );
  return (
    <div className={`flex max-w-[460px] items-center gap-4 rounded-2xl border border-white/15 bg-zinc-950 p-3 ${className}`}>
      <button type="button" onClick={() => setTab('video')} aria-label="Дивитись відео: від метро «Шулявська» до залу" className={`group relative w-[84px] shrink-0 overflow-hidden rounded-lg ${focus}`}>
        <img src="/route/vid-metro-mini.webp" alt="Маршрут від метро «Шулявська» до залу карате Black Bear Dojo" width={240} height={427} loading="lazy" className="block w-full" />
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-black/25"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-600 transition-transform group-hover:scale-110"><Play size={18} fill="currentColor" className="ml-0.5" /></span></span>
      </button>
      <div className="min-w-0">
        <h3 className="text-lg font-bold leading-snug">Як дійти до залу на Шулявці</h3>
        <p className="mt-1 text-base text-zinc-300">10 хвилин від метро, вул. Сімʼї Бродських, 31/33</p>
        <p className="mt-1 flex flex-wrap gap-x-4">
          <button type="button" onClick={() => setTab('video')} className={`min-h-11 text-base font-semibold underline decoration-white/40 underline-offset-4 hover:text-red-500 ${focus}`}>Відео, 50 с</button>
          <button type="button" onClick={() => setTab('stairs')} className={`min-h-11 text-base font-semibold underline decoration-white/40 underline-offset-4 hover:text-red-500 ${focus}`}>Вхід у зал</button>
        </p>
      </div>
      {tab && <RouteDialog tab={tab} setTab={setTab} />}
    </div>
  );
};

const RouteDialog = ({ tab, setTab }: { tab: Tab; setTab: (t: Tab | null) => void }) => {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = box.current!, html = document.documentElement, was = html.style.overflow;
    if (!d.open) d.showModal();
    html.style.overflow = 'hidden';
    return () => { html.style.overflow = was; };
  }, []);
  return (
    <dialog ref={box} aria-label="Як дійти до залу на Шулявці" onCancel={(e) => { e.preventDefault(); setTab(null); }} onClick={(e) => { if (e.target === box.current) setTab(null); }}
      className="fixed inset-0 m-auto h-fit w-[min(86vw,360px,calc((100svh-7rem)*0.5625))] overflow-hidden rounded-2xl border border-white/20 bg-zinc-950 p-0 text-white backdrop:bg-black/75">
      <div className="flex items-center gap-1.5 p-2">
        {TABS.map(([id, t]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`min-h-11 flex-1 whitespace-nowrap rounded-lg px-2 text-sm font-semibold ${focus} ${tab === id ? 'bg-white text-black' : 'text-zinc-200 hover:bg-white/10'}`}>{t}</button>
        ))}
        <button type="button" aria-label="Закрити" onClick={() => setTab(null)} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/10 ${focus}`}><X size={20} /></button>
      </div>
      {tab === 'video'
        ? <video src="/route/vid-metro-do-zalu.mp4" poster="/route/vid-metro-do-zalu.webp" controls autoPlay playsInline width={720} height={1280} className="block aspect-[9/16] w-full bg-black" />
        : <img src="/route/yak-spustytys-do-zalu.webp" alt="Як спуститись до залу: сходами до дверей, прямо через хол лівіше, униз до ведмедя на стіні" width={1080} height={1920} className="block aspect-[9/16] w-full" />}
    </dialog>
  );
};
