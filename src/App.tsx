/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, Suspense, lazy, useEffect } from 'react';
import { PageLoader } from './components/PageLoader';
import { Routes, Route, useLocation } from 'react-router-dom';

const AdminPage = lazy(() => import('./Admin').then(m => ({ default: m.AdminPage })));
const LoginPage = lazy(() => import('./Admin').then(m => ({ default: m.LoginPage })));
const ParentPanel = lazy(() => import('./ParentPanel'));
const ParentProfile = lazy(() => import('./CRM').then(m => ({ default: m.ParentProfile })));
const KidsLanding = lazy(() => import('./KidsLanding').then(m => ({ default: m.KidsLanding })));
const JuniorLanding = lazy(() => import('./JuniorLanding').then(m => ({ default: m.JuniorLanding })));
const TeenLanding = lazy(() => import('./TeenLanding').then(m => ({ default: m.TeenLanding })));
const PersonalLanding = lazy(() => import('./PersonalLanding').then(m => ({ default: m.PersonalLanding })));
const WomenLanding = lazy(() => import('./WomenLanding').then(m => ({ default: m.WomenLanding })));
const RegisterMember = lazy(() => import('./RegisterMember').then(m => ({ default: m.RegisterMember })));
const Encyclopedia = lazy(() => import('./Encyclopedia'));
const Portal = lazy(() => import('./Portal').then(m => ({ default: m.Portal })));
const ShinGiRegister = lazy(() => import('./shingi/Register'));
const ShinGiCabinet = lazy(() => import('./shingi/Cabinet'));
const ShinGiOffer = lazy(() => import('./shingi/Offer'));
const AppEntry = lazy(() => import('./AppEntry'));
const TelegramEntry = lazy(() => import('./TelegramEntry'));
const AccountDelete = lazy(() => import('./AccountDelete'));
const DocumentsPage = lazy(() => import('./club/ClubDocs').then(m => ({ default: m.DocumentsPage })));
const ShopPage = lazy(() => import('./shop/ShopPage'));
const CoachPage = lazy(() => import('./coach/CoachPage'));
const MerchPage = lazy(() => import('./merch/MerchPage'));
const ShopOrderPage = lazy(() => import('./shop/ShopPage').then((m) => ({ default: m.ShopOrderPage })));

import { MainLanding } from './MainLanding';
import { isNative } from './native/bridge';
import { AppLock } from './native/AppLock';


declare global {
  interface Window {
    fbq: any;
  }
}

// --- Components ---

const ScrollToTop = () => {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    // Force scroll to top on refresh or path change
    if (window.history.scrollRestoration) {
      window.history.scrollRestoration = 'manual';
    }
    
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [pathname, hash]);

  return null;
};

const PixelManager = ({ content }: { content: any }) => {
  useEffect(() => {
    if (!content) return;

    const injectScript = (code: string | undefined, id: string) => {
      if (!code || typeof code !== 'string' || code.trim().length === 0) return [];
      
      const elements: HTMLElement[] = [];
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = code;
      
      const scripts = tempDiv.querySelectorAll('script');
      if (scripts.length > 0) {
        scripts.forEach((s, idx) => {
          const scriptId = `${id}-script-${idx}`;
          if (document.getElementById(scriptId)) return;
          const newScript = document.createElement('script');
          newScript.id = scriptId;
          newScript.dataset.bbPixelManager = id;
          if (s.src) {
            newScript.src = s.src;
            newScript.async = s.async;
          } else {
            newScript.innerHTML = s.innerHTML;
          }
          document.head.appendChild(newScript);
          elements.push(newScript);
        });
      } else if (code.trim().length > 0) {
        if (tempDiv.children.length === 0) {
          const script = document.createElement('script');
          script.id = id;
          script.innerHTML = code;
          document.head.appendChild(script);
          elements.push(script);
        }
      }
      
      const noscripts = tempDiv.querySelectorAll('noscript');
      noscripts.forEach((ns, idx) => {
        const noscriptId = `${id}-noscript-${idx}`;
        if (document.getElementById(noscriptId)) return;
        const newNoScript = document.createElement('noscript');
        newNoScript.id = noscriptId;
        newNoScript.dataset.bbPixelManager = id;
        newNoScript.innerHTML = ns.innerHTML;
        document.body.appendChild(newNoScript);
        elements.push(newNoScript);
      });

      return elements;
    };

    const googleElements = injectScript(content?.google_pixel_code, 'google-pixel');
    const metaElements = injectScript(content?.meta_pixel_code, 'meta-pixel');

    return () => {
      [...googleElements, ...metaElements].forEach(el => {
        if (el.parentNode) el.parentNode.removeChild(el);
      });
    };
  }, [content?.google_pixel_code, content?.meta_pixel_code]);

  return null;
};

// --- Main App ---

export default function App() {
  const [content, setContent] = useState<any>(() => {
    const cached = sessionStorage.getItem('site_init_data');
    if (cached) {
      try {
        return JSON.parse(cached).content || null;
      } catch (e) {
        return null;
      }
    }
    return null;
  });
  const location = useLocation();

  useEffect(() => {
    fetch(`/api/init?t=${Date.now()}`)
      .then(res => res.json())
      .then(data => {
        if (data && !data.error) {
          setContent(data.content || null);
          // Save to session storage for other components
          sessionStorage.setItem('site_init_data', JSON.stringify(data));
        }
      })
      .catch(() => {});
  }, []);

  // енциклопедія окрема від цього застосунку: за цим записом її «Назад» знає, звідки прийшли
  useEffect(() => {
    try { sessionStorage.setItem('bbLast', location.pathname + location.search); } catch { /* приватний режим */ }
  }, [location.pathname, location.search]);

  const isAdminPage = location.pathname.startsWith('/admin') || 
                      location.pathname.startsWith('/dashboard') || 
                      location.pathname.startsWith('/login');

  return (
    <>
      <ScrollToTop />
      {/* у додатку реклами й стеження немає: так заявлено в App Store і Google Play */}
      {!isNative() && <PixelManager content={content} />}
      {isNative() && <AppLock />}
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<MainLanding initialContent={content} />} />
          <Route path="/app" element={<AppEntry />} />
          <Route path="/tg" element={<TelegramEntry />} />
          <Route path="/account/delete" element={<AccountDelete />} />
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/documents/:key" element={<DocumentsPage />} />
          <Route path="/merch" element={<MerchPage key="merch" />} />
          <Route path="/zakhyst-dlia-karate" element={<MerchPage key="gear" gearFirst />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/shop/order/:reference" element={<ShopOrderPage />} />
          <Route path="/login" element={<Portal />} />
          <Route path="/portal" element={<Portal />} />
          <Route path="/auth" element={<LoginPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/parent" element={<ParentPanel />} />
          <Route path="/dashboard" element={<AdminPage />} />
          <Route path="/profile" element={<ParentProfile />} />
          <Route path="/kids-4-7" element={<KidsLanding />} />
          <Route path="/juniors-7-12" element={<JuniorLanding />} />
          <Route path="/teens-12-plus" element={<TeenLanding />} />
          <Route path="/personal-training" element={<PersonalLanding />} />
          <Route path="/trener-ihor-kotliarevskyi" element={<CoachPage key="ihor" id="ihor" />} />
          <Route path="/trener-oleh-kramarenko" element={<CoachPage key="oleh" id="oleh" />} />
          <Route path="/trenerka-yeva-breslavets" element={<CoachPage key="yeva" id="yeva" />} />
          <Route path="/women-karate" element={<WomenLanding />} />
          <Route path="/register-member" element={<RegisterMember />} />
          <Route path="/encyclopedia" element={<Encyclopedia />} />
          <Route path="/shin-gi/register" element={<ShinGiRegister />} />
          <Route path="/shin-gi/cabinet" element={<ShinGiCabinet />} />
          <Route path="/shin-gi/offer" element={<ShinGiOffer />} />
        </Routes>
      </Suspense>
    </>
  );
}
