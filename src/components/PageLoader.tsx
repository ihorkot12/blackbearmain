import React from 'react';

// Екран між сторінками: той самий логотип, що й при першому завантаженні, на тому ж місці.
// full займає весь екран, інакше це блок усередині сторінки.
export const PageLoader = ({ full = true }: { full?: boolean }) => (
  <div role="status" aria-label="Завантаження" className={`flex flex-col items-center justify-center gap-5 ${full ? 'min-h-screen bg-[#050505]' : 'min-h-[40vh]'}`}>
    <span className={`bb-loader relative block ${full ? 'h-32 w-32' : 'h-20 w-20'}`}>
      <img src="/bbd-logo.svg" alt="" width={128} height={128} draggable={false} className="h-full w-full select-none" />
    </span>
    {full && <span className="text-[15px] font-black tracking-[0.14em] text-white" aria-hidden>BLACK BEAR <span className="text-[#e11d2e]">DOJO</span></span>}
  </div>
);

export default PageLoader;
