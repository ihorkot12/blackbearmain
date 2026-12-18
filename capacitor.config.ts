import type { CapacitorConfig } from '@capacitor/cli';

// Один додаток для всіх ролей: стартує з /app (вибір ролі або одразу свій кабінет).
// Сайт, база і API лишаються одні: оболонка відкриває живий shin-karate.kyiv.ua.
const config: CapacitorConfig = {
  appId: 'ua.kyiv.shinkarate.app',
  appName: 'Black Bear Dojo',
  webDir: 'dist',
  backgroundColor: '#050505',
  server: {
    url: 'https://shin-karate.kyiv.ua/app',
    cleartext: false,
    allowNavigation: ['shin-karate.kyiv.ua']
  },
  android: {
    backgroundColor: '#050505'
  },
  ios: {
    backgroundColor: '#050505',
    contentInset: 'never',
    // App-Bound Domains: у WKWebView працює service worker, тож без мережі показується офлайн-екран клубу.
    limitsNavigationsToAppBoundDomains: true
  }
};

export default config;
