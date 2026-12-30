import React from 'react';

/** Сцена для товару: темна студія з плямою світла, кнопки внизу. */
export const StageShell = ({ children, controls, hint, label, raised, ...rest }: { children: React.ReactNode; controls?: React.ReactNode; hint?: string; label: string; raised?: boolean } & React.HTMLAttributes<HTMLDivElement>) => (
  <div {...rest} role="group" aria-label={label} className={`relative h-[64svh] min-h-[430px] select-none overflow-hidden bg-black lg:h-[calc(100svh-4rem)] ${raised ? 'bg-[radial-gradient(ellipse_78%_78%_at_50%_40%,#565b66_0%,#30333a_45%,#121317_78%,#000_100%)]' : 'bg-[radial-gradient(ellipse_75%_62%_at_50%_42%,#4a4e57_0%,#26282d_42%,#0b0b0d_74%,#000_100%)]'}`}>
    {children}
    {hint && <p className={`pointer-events-none absolute inset-x-0 text-center text-sm text-zinc-300 ${raised ? 'bottom-[4.25rem] lg:bottom-20' : 'top-3 lg:top-5'}`}>{hint}</p>}
    {controls && <div className="absolute inset-x-0 bottom-3 flex flex-wrap justify-center gap-2 px-3 lg:bottom-6">{controls}</div>}
  </div>
);

export const StageButton = ({ on, className = '', ...p }: { on?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" aria-pressed={on} {...p} className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg px-3.5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${on ? 'bg-white text-black' : 'border border-white/30 bg-black/60 text-white hover:border-white'} ${className}`} />
);
