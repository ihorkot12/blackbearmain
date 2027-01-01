import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import App from './App.tsx';
import { inject } from '@vercel/analytics';
import './index.css';

import { isNative, startNative } from './native/bridge';
import { startTelegram } from './lib/telegram';

startTelegram();

if (isNative()) startNative();
else inject();

// Після оновлення сайту відкритий додаток шукає старі файли, яких уже немає: один раз перезавантажуємо сторінку.
window.addEventListener('vite:preloadError', (event) => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('bb_reloaded') || 0) < 30_000) return;
    sessionStorage.setItem('bb_reloaded', String(Date.now()));
  } catch { return; }
  event.preventDefault();
  window.location.reload();
});

// Service worker: офлайн-екран для додатка (PWA і iOS-оболонка). Лише на https, щоб не заважати локальній розробці.
if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </BrowserRouter>
    </HelmetProvider>
  </StrictMode>,
);
