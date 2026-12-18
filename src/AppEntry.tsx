import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Portal } from './Portal';
import { markAppMode } from './lib/appMode';

// Стартовий екран додатка для всіх ролей.
// Є збережений вхід — одразу відкриваємо свій кабінет, немає — показуємо вибір ролі.
export const AppEntry = () => {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    markAppMode();
    let target = '';
    try {
      if (localStorage.getItem('parent_token')) target = '/parent';
      else if (localStorage.getItem('admin_token')) target = '/admin';
    } catch {
      /* ignore */
    }
    if (target) navigate(target, { replace: true });
    else setReady(true);
  }, [navigate]);

  if (!ready) return <div className="min-h-screen bg-black" />;
  return <Portal appMode />;
};

export default AppEntry;
