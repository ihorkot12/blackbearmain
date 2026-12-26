import { useEffect, useRef } from 'react';

/** Вкладка живе в адресі (?tab=...): оновлення сторінки її не губить, а «Назад» на телефоні повертає на попередній екран. */
export const useTabHistory = (tab: string, setTab: (tab: string) => void, allowed: Set<string>, home: string, onBack?: () => void) => {
  const first = useRef(true);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    const url = new URL(window.location.href);
    const current = url.searchParams.get('tab') || home;
    if (current !== tab) {
      if (tab === home) url.searchParams.delete('tab'); else url.searchParams.set('tab', tab);
      url.searchParams.delete('action');
      const next = url.pathname + url.search + url.hash;
      if (first.current) window.history.replaceState(window.history.state, '', next);
      else window.history.pushState(window.history.state, '', next);
    }
    first.current = false;
  }, [tab, home]);

  useEffect(() => {
    const onPop = () => {
      const next = new URLSearchParams(window.location.search).get('tab') || home;
      setTab(allowed.has(next) ? next : home);
      onBackRef.current?.();
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
};
