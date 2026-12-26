# Black Bear Dojo: мобільний додаток

Один додаток для батьків, тренерів, менеджера й адміна. Оболонка Capacitor відкриває живий сайт
`https://shin-karate.kyiv.ua/app`, тому зміни сайту потрапляють у додаток одразу, без нової збірки.
Нова збірка потрібна лише після змін в `ios/`, `android/`, `mobile-shell/`, `capacitor.config.ts` або плагінах.

- Bundle ID / applicationId: `ua.kyiv.shinkarate.app`
- Схема посилань: `blackbeardojo://open?to=/parent` (лише екрани зі списку в `safePath`, `src/native/bridge.ts`)
- Видалення акаунта: `/account/delete`
- Політика: `/privacy`

## Що є в додатку понад сайт

| Функція | Код |
| --- | --- |
| Вхід за Face ID, відбитком або кодом телефона | `src/native/AppLock.tsx` |
| Сповіщення від клубу (APNs, FCM) | `api/_shared/native-push.ts`, `/api/push/native` |
| Нагадування за 2 години до тренування, без інтернету | `planReminders` у `src/native/bridge.ts` |
| Оплата monobank поверх кабінету і повернення | `openPayment`, `public/app-return.html` |
| Екран «Немає зв'язку» | `mobile-shell/index.html` |
| Рекламні пікселі вимкнені | `src/App.tsx` |

## Збірки в GitHub Actions

- **Android Build**: тестовий APK, запуск на емуляторі зі знімками (`android-screens`). З секретами `ANDROID_KEYSTORE_BASE64`,
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` ще й підписаний AAB для Google Play.
- **iOS Cloud Build**: `simulator-check` збирає і відкриває додаток у симуляторі (`iphone-screens`);
  `testflight-api-key` підписує і відправляє в TestFlight. Секрети: `APPLE_TEAM_ID`, `APP_STORE_CONNECT_KEY_ID`,
  `APP_STORE_CONNECT_ISSUER_ID`, `APP_STORE_CONNECT_PRIVATE_KEY` (ключ з роллю Admin). Застосунок з нашим Bundle ID має вже
  існувати в App Store Connect.

## Ключі сповіщень (Vercel, Environment Variables)

Без ключів перемикач «Сповіщення від клубу» в додатку не показується.

- iPhone: `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY` (вміст .p8 з увімкненою службою APNs).
- Android: `FCM_SERVICE_ACCOUNT` (JSON сервісного акаунта Firebase) і файл `android/app/google-services.json`.
  Обидва додавати разом: якщо сервер готовий, а файлу в збірці немає, реєстрація на телефоні впаде.

Ключі, паролі й тестові акаунти в репозиторій не записувати.
