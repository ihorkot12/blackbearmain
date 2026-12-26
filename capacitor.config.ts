import type { CapacitorConfig } from '@capacitor/cli';

// Один додаток для всіх ролей: стартує з /app (вибір ролі або одразу свій кабінет).
// Сайт, база і API лишаються одні: оболонка відкриває живий shin-karate.kyiv.ua.
const config: CapacitorConfig = {
  appId: 'ua.kyiv.shinkarate.app',
  appName: 'Black Bear Dojo',
  // у додатку лежить лише екран «Немає зв'язку», а не копія всього сайту
  webDir: 'mobile-shell',
  backgroundColor: '#050505',
  server: {
    url: 'https://shin-karate.kyiv.ua/app',
    cleartext: false,
    errorPath: 'index.html',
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
  },
  plugins: {
    SystemBars: { insetsHandling: 'css', style: 'DARK' },
    LocalNotifications: { smallIcon: 'ic_stat_bbd', iconColor: '#C8102E' },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] }
  }
};

export default config;
