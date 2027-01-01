/**
 * Дані сторінок тренерів. Спільні для React-сторінки, HTML для пошуковиків (scripts/seo-html.ts) і schema.org.
 * Ключі: сторінка залу тримає «карате сирець», сторінка тренера «тренер з карате на Сирці», щоб вони не заважали одна одній.
 * Розклад і ціна на екрані беруться з адмінки, тут запасні значення.
 */
export type CoachVideo = { src: string; poster: string; position: string };
export type CoachGroup = { name: string; days: string; time?: string; note?: string };
export type CoachPageData = {
  id: 'ihor' | 'oleh' | 'yeva';
  path: string;
  /** за чим шукати тренера в розкладі з адмінки */
  match: RegExp;
  name: string;
  role: string;
  /** «Тренер з карате на Сирці» */
  headline: string;
  area: string;
  dan: number;
  lead: string;
  photo: string;
  photoSize: [number, number];
  photoAlt: string;
  photoPosition: string;
  /** кадр першого екрана на телефоні: пропорція і що лишити в кадрі */
  photoPhone: { ratio: string; position: string };
  /** збільшення фото на компʼютері, коли знизу в кадрі зайвий предмет */
  photoZoom?: string;
  /** зациклений ролик на першому екрані: голова зі справжнього фото, рухаються лише руки й пояс */
  video?: CoachVideo & { ratioPhone: string };
  /** Другий ролик, у блоці «Про тренера» */
  clip?: CoachVideo & { alt: string };
  /** інше фото для маленької картки «Інші тренери», якщо на головному обличчя дрібне */
  cardPhoto?: { src: string; alt: string; position: string };
  /** повний список для schema.org і HTML для пошуковиків */
  facts: string[];
  /** що з нього показати на екрані: без того, що вже сказано поруч */
  factsShown: string[];
  /** широкий кадр на всю ширину з підписом */
  wide?: { src: string; alt: string; title: string; text: string; size: [number, number] };
  shots?: { src: string; alt: string; title: string; text: string; position?: string; size: [number, number] }[];
  shotsTitle?: string;
  /** удар, зібраний зі справжніх кадрів: один або два прозорі шари */
  kick?: { frames: string[]; size: [number, number]; arc: string; alt: string; title: string; text: string };
  /** титул із фото з турніру */
  title?: { heading: string; text: string; main: { src: string; alt: string; size: [number, number] }; flag: { src: string; alt: string; size: [number, number] }; fight: { src: string; alt: string; credit: string; size: [number, number] } };
  /** стрічка портретів, їде разом із прокруткою */
  reel?: { src: string; alt: string }[];
  closing: { title: string; text: string; photo?: { src: string; alt: string; size: [number, number]; fist?: string } };
  about: string[];
  quote?: string;
  groups: CoachGroup[];
  groupsNote?: string;
  price: string;
  priceNote: string;
  free: boolean;
  phone: string;
  phoneOwner?: string;
  place: { when?: string; title: string; address: string; district: string; lines: string[]; map: string; hall?: { href: string; text: string }; photo?: { src: string; alt: string; size: [number, number] } };
  /** друга адреса, якщо тренер веде групи у двох місцях */
  place2?: { when: string; area: string; title: string; address: string; district: string; lines: string[]; map: string };
  near: string;
  ages: { value: string; label: string }[];
  cta: string;
  leadTitle: string;
  leadText: string;
  faq: { q: string; a: string }[];
  links: { href: string; text: string }[];
};

const map = (q: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;

export const COACH_PAGES: CoachPageData[] = [
  {
    id: 'ihor',
    path: '/trener-ihor-kotliarevskyi',
    match: /Котляревськ/i,
    name: 'Ігор Котляревський',
    role: 'Засновник клубу',
    headline: 'Тренер з карате на Шулявці',
    area: 'Шулявка',
    dan: 3,
    lead: 'Засновник Black Bear Dojo. Тренує дітей з 4 років, підлітків і дорослих у залі біля метро «Шулявська».',
    photo: '/coach-igor-personal.jpg',
    photoSize: [904, 1280],
    photoAlt: 'Тренер з карате на Шулявці Ігор Котляревський, 3 дан кіокушинкай, з кубками клубу Black Bear Dojo',
    photoPosition: '50% 12%',
    photoPhone: { ratio: '1 / 1', position: '50% 34%' },
    photoZoom: '109%',
    facts: ['3 дан карате кіокушинкай', 'Майстер спорту України', 'Чемпіон України', 'Призер чемпіонатів Європи', '27 років у карате', 'Магістр фізичної культури і спорту'],
    factsShown: ['Майстер спорту України', 'Чемпіон України', 'Призер чемпіонатів Європи', 'Магістр фізичної культури і спорту'],
    wide: { src: '/kids/group-kids.webp', alt: 'Ігор Котляревський з молодшою групою карате на Шулявці', title: 'Молодша група', text: 'Діти 4–7 років з Ігорем. Перше заняття тут у всіх однакове: звикнути до залу.', size: [2000, 1335] },
    about: [
      'Ігор прийшов у карате в 6 років і вже 27 років з нього не виходить. Свій клуб веде з 2015 року.',
      'Серед його вихованців чемпіони України та Європи. Один із них, Олег Крамаренко, тепер сам тренує дітей на Сирці.'
    ],
    quote: 'Моя мета не просто навчити битися, а сформувати характер, який допоможе дитині перемагати в житті.',
    groups: [
      { name: 'Молодша група, 4–7 років, новачки', days: 'Пн, Ср, Пт', time: '17:00–17:40' },
      { name: 'Молодша група, 4–7 років', days: 'Пн, Ср, Пт', time: '17:40–18:20' },
      { name: 'Молодша група, 4–7 років', days: 'Вт, Чт', time: '18:10–18:50' },
      { name: 'Середня група, 7–12 років', days: 'Пн, Ср, Пт', time: '18:30–19:30' },
      { name: 'Старша група, 12+ років', days: 'Пн, Ср, Пт', time: '19:40–21:00' }
    ],
    groupsNote: 'Дорослі новачки: Вт і Чт, 19:00–20:00. Персональні тренування за домовленістю.',
    price: '2500',
    priceNote: 'Абонемент на місяць для дитячої групи. Ціну для дорослих скаже Ігор телефоном.',
    free: true,
    phone: '095 475 65 00',
    place: {
      title: 'Зал на Шулявці',
      address: 'вул. Сімʼї Бродських, 31/33',
      district: 'Солом’янський район, метро «Шулявська»',
      lines: ['Від метро 670 метрів, десять хвилин пішки через сквер.', 'Зал на нижньому рівні, у безпечному приміщенні: під час тривоги тренування не зупиняється.'],
      map: map("вул. Сім'ї Бродських, 31/33, Київ"),
      hall: { href: '/karate-shuliavka', text: 'Карате на Шулявці: зал і відео дороги від метро' }
    },
    near: 'Зручно їхати з Шулявки, КПІ, Солом’янки, Відрадного, Нивок і Берестейської.',
    ages: [{ value: '4-7 років', label: '4–7 років' }, { value: '7-12 років', label: '7–12 років' }, { value: '12+ років', label: '12+ років' }, { value: 'Дорослий', label: 'Дорослий' }],
    cta: 'Записатись до Ігоря',
    leadTitle: 'Запис до Ігоря Котляревського',
    leadText: 'Залиште імʼя і номер. Ігор зателефонує й підкаже групу.',
    closing: { title: 'Приходьте познайомитись', text: 'Перше дитяче тренування безкоштовне. Візьміть спортивний одяг, воду й тапочки.' },
    faq: [
      { q: 'Скільки коштує карате на Шулявці?', a: 'Абонемент 2500 грн на місяць у дитячій групі. Перше тренування для дитини безкоштовне.' },
      { q: 'З якого віку Ігор бере дітей?', a: 'З 4 років. Для новачків 4–7 років є окрема група, заняття там 40 хвилин.' },
      { q: 'Чи тренує Ігор дорослих?', a: 'Так: група новачків у вівторок і четвер о 19:00 та персональні тренування. Досвід не потрібен.' },
      { q: 'Що взяти на перше заняття?', a: 'Спортивний одяг, воду й тапочки. Кімоно купують пізніше, коли дитина вирішить лишитись.' }
    ],
    links: [
      { href: '/kids-4-7', text: 'Карате для дітей 4–7 років' }, { href: '/juniors-7-12', text: 'Карате для дітей 7–12 років' }, { href: '/teens-12-plus', text: 'Карате для підлітків' },
      { href: '/karate-dlia-doroslykh', text: 'Карате для дорослих' }, { href: '/personal-training', text: 'Персональні тренування' }
    ]
  },
  {
    id: 'oleh',
    path: '/trener-oleh-kramarenko',
    match: /Крамаренк/i,
    name: 'Олег Крамаренко',
    role: 'Провідний тренер',
    headline: 'Тренер з карате на Сирці',
    area: 'Сирець',
    dan: 1,
    lead: 'Чемпіон України та Європи. Веде три дитячі групи, від 4 років до підлітків.',
    photo: '/trenery/oleh-kramarenko-chornyi-poias-kiokushynkai.webp',
    photoSize: [1200, 1500],
    photoAlt: 'Тренер з карате на Сирці Олег Крамаренко в кімоно з чорним поясом, Black Bear Dojo',
    photoPosition: '50% 20%',
    photoPhone: { ratio: '1 / 1', position: '50% 4%' },
    cardPhoto: { src: '/trenery/oleh-kramarenko-trener-karate-syrets.webp', alt: 'Олег Крамаренко з учнями й кубком чемпіонату Європи', position: '50% 30%' },
    video: { src: '/video/oleh-kramarenko-trener-karate-syrets.mp4', poster: '/trenery/oleh-kramarenko-video-poster.webp', position: '50% 35%', ratioPhone: '16 / 25' },
    facts: ['1 дан карате кіокушинкай', 'Чемпіон Європи', 'Чемпіон України', 'Майстер спорту', 'Готує дітей до українських і міжнародних турнірів'],
    factsShown: ['Майстер спорту', 'Готує дітей до українських і міжнародних турнірів'],
    wide: { src: '/trenery/oleh-kramarenko-z-uchniamy-karate.webp', alt: 'Олег Крамаренко з учнями на Сирці: четверо хлопців у кімоно бʼють прямий удар', title: 'Учні Олега', text: 'Новачки з білим поясом стоять поруч із призерами. З білого починали всі.', size: [2000, 1487] },
    shotsTitle: 'Чому вчаться діти',
    shots: [
      { src: '/trenery/oleh-kramarenko-naimolodsha-hrupa-karate.webp', alt: 'Олег Крамаренко сміється разом з маленьким учнем, карате для дітей від 4 років на Сирці', title: 'Наймолодші', text: 'Беремо з 4 років. Сміятись на тренуванні можна.', size: [1000, 1245] },
      { src: '/trenery/oleh-kramarenko-vchyt-tekhniky-karate.webp', alt: 'Олег Крамаренко ставить учневі руки у правильну стійку', title: 'Правильна стійка', text: 'Спершу руки й ноги на місці, потім сила.', size: [1000, 1248] },
      { src: '/trenery/oleh-kramarenko-pidlitky-karate-syrets.webp', alt: 'Олег Крамаренко з трьома учнями: синій, помаранчевий і зелений пояси', title: 'Пояс за поясом', text: 'Помаранчевий, синій, зелений. Кожен пояс дають за іспит.', size: [1000, 1252] }
    ],
    kick: {
      frames: ['/trenery/udar-kadr-1.webp', '/trenery/udar-kadr-2.webp'], size: [820, 1274], arc: 'M 40 560 C -20 400, 10 200, 150 95',
      alt: 'Учень карате на Сирці бʼє ногою: спершу на рівні пояса, потім вище голови',
      title: 'Нога йде вище', text: 'Спершу дитина вчиться бити на рівні пояса. Високий удар приходить разом із розтяжкою.'
    },
    title: {
      heading: 'Чемпіон Європи', text: 'Клайпеда, Литва, 2025 рік. Додому Олег привіз золото, а на татамі розгорнув прапор клубу.',
      main: { src: '/trenery/oleh-kramarenko-chempion-yevropy-klaipeda-2025.webp', alt: 'Олег Крамаренко з кубком і золотою медаллю чемпіонату Європи, Клайпеда, 2025', size: [845, 960] },
      flag: { src: '/trenery/oleh-kramarenko-prapor-black-bear-dojo.webp', alt: 'Олег Крамаренко з прапором Black Bear Dojo на чемпіонаті Європи 2025', size: [845, 1101] },
      fight: { src: '/trenery/oleh-kramarenko-bii-fullcontact-karate.webp', alt: 'Олег Крамаренко в бою, на спині напис UKR, фулконтакт карате', credit: 'Фото: Algimantas Barzdzius', size: [1080, 765] }
    },
    reel: [
      { src: '/trenery/uchni/udar-1.webp', alt: 'Карате на Сирці: удар ногою вперед, білий пояс' },
      { src: '/trenery/uchni/portret-1.webp', alt: 'Карате на Сирці: усміхнений учень у стійці' },
      { src: '/trenery/uchni/medali-1.webp', alt: 'Карате на Сирці: медалі турнірів у руках учня' },
      { src: '/trenery/uchni/udar-2.webp', alt: 'Карате на Сирці: удар ногою вбік' },
      { src: '/trenery/uchni/medali-2.webp', alt: 'Карате на Сирці: учень з медалями, білий пояс' },
      { src: '/trenery/uchni/kulak-1.webp', alt: 'Карате на Сирці: прямий удар рукою' },
      { src: '/trenery/uchni/portret-2.webp', alt: 'Карате на Сирці: наймолодший учень у стійці' },
      { src: '/trenery/uchni/medali-3.webp', alt: 'Карате на Сирці: учень з помаранчевим поясом і медалями' },
      { src: '/trenery/uchni/portret-3.webp', alt: 'Карате на Сирці: учень тримає руки в захисті' },
      { src: '/trenery/uchni/kulak-2.webp', alt: 'Карате на Сирці: удар рукою в камеру, медалі на грудях' }
    ],
    closing: { title: 'Приходьте познайомитись', text: 'Перше дитяче тренування безкоштовне. Візьміть спортивний одяг, воду й тапочки.', photo: { src: '/trenery/uchen-karate-syrets-priamyi-udar.webp', alt: 'Усміхнений учень карате на Сирці з медалями бʼє прямий удар', fist: '/trenery/udar-kulak-shar.webp', size: [2000, 1420] } },
    about: [
      'До титулів Олега готував засновник клубу Ігор Котляревський. Тепер Олег сам веде дітей у залі на Сирці.',
      'Він знає змагання зсередини, тому пояснює дитині не тільки удар, а й те, як не розгубитись перед суперником. Їздити на турніри не обовʼязково.'
    ],
    quote: 'Кожне тренування це перемога над собою. Ми вчимо дітей не здаватися перед труднощами.',
    groups: [
      { name: 'Молодша група, 4–6 років', days: 'Пн, Ср, Пт', time: '18:30–19:10' },
      { name: 'Середня група, 7–9 років', days: 'Пн, Ср, Пт', time: '17:30–18:30' },
      { name: 'Старша група, 10+ років', days: 'Пн, Ср, Пт', time: '19:10–20:30' }
    ],
    price: '2300',
    priceNote: 'Абонемент: три тренування на тиждень.',
    free: true,
    phone: '095 568 06 04',
    place: {
      title: 'Зал на Сирці',
      address: 'вул. Віктора Некрасова, 1-3',
      district: 'Подільський район, біля парку «Сирецький гай»',
      lines: ['Як діє зал під час тривоги, Олег розкаже телефоном.'],
      map: map('вул. Віктора Некрасова, 1-3, Київ'),
      hall: { href: '/karate-syrets', text: 'Карате на Сирці: зал, розклад, ціна' },
      photo: { src: '/trenery/oleh-kramarenko-dytiacha-hrupa-karate-syrets.webp', alt: 'Олег Крамаренко з дитячою групою карате на Сирці: вісім хлопців з білими й помаранчевими поясами', size: [1400, 1660] }
    },
    near: 'Зручно їхати із Сирця, Виноградаря, Лукʼянівки й сусідніх кварталів Подільського району.',
    ages: [{ value: '4-6 років', label: '4–6 років' }, { value: '7-9 років', label: '7–9 років' }, { value: '10+ років', label: '10+ років' }],
    cta: 'Записатись до Олега',
    leadTitle: 'Запис до Олега Крамаренка',
    leadText: 'Залиште імʼя і номер. Вам зателефонують і підкажуть групу.',
    faq: [
      { q: 'Скільки коштує карате на Сирці?', a: 'Абонемент 2300 грн на місяць. Перше тренування безкоштовне.' },
      { q: 'З якого віку Олег бере дітей?', a: 'З 4 років. Є окремі групи 4–6, 7–9 і 10+ років.' },
      { q: 'Дитина ніколи не займалась. Це нормально?', a: 'Так, більшість приходить без підготовки. Перші заняття потрібні, щоб звикнути до залу й тренера.' },
      { q: 'Що взяти на перше заняття?', a: 'Спортивний одяг, воду й тапочки. Кімоно на пробне не потрібне.' }
    ],
    links: [
      { href: '/kids-4-7', text: 'Карате для дітей 4–7 років' }, { href: '/juniors-7-12', text: 'Карате для дітей 7–12 років' }, { href: '/teens-12-plus', text: 'Карате для підлітків' },
      { href: '/encyclopedia/z-iakoho-viku', text: 'З якого віку на карате' }, { href: '/merch', text: 'Кімоно: розміри й ціни' }
    ]
  },
  {
    id: 'yeva',
    path: '/trenerka-yeva-breslavets',
    match: /Бреславец/i,
    name: 'Єва Бреславець',
    role: 'Тренерка',
    headline: 'Тренерка з карате на Липках і Виноградарі',
    area: 'Липки',
    dan: 1,
    lead: 'Призерка чемпіонату Європи 2026, чотириразова чемпіонка України. Тренує дітей від 4 років.',
    photo: '/trenery/yeva-breslavets-priamyi-udar.webp',
    photoSize: [1300, 1625],
    photoAlt: 'Єва Бреславець бʼє прямий удар, тренерка з карате на Липках і Виноградарі',
    photoPosition: '26% 30%',
    photoPhone: { ratio: '4 / 5', position: '50% 50%' },
    cardPhoto: { src: '/trenery/yeva-breslavets-trenerka-karate.webp', alt: 'Єва Бреславець, тренерка Black Bear Dojo', position: '50% 12%' },
    video: { src: '/video/yeva-breslavets-trenerka-karate.mp4', poster: '/trenery/yeva-breslavets-video-poster.webp', position: '36% 30%', ratioPhone: '4 / 5' },
    clip: { src: '/video/yeva-breslavets-priamyi-udar.mp4', poster: '/trenery/yeva-breslavets-priamyi-udar-poster.webp', position: '50% 40%', alt: 'Єва Бреславець показує прямий удар' },
    facts: ['1 дан карате кіокушинкай', 'Призерка чемпіонату Європи 2026', 'Чемпіонка України 2021, 2023, 2024, 2025', '3 місце на IPPON CUP 2026, Вільнюс', 'У British International School веде заняття англійською'],
    factsShown: ['Призерка чемпіонату Європи 2026', 'Чемпіонка України 2021, 2023, 2024, 2025', '3 місце на IPPON CUP 2026, Вільнюс'],
    shotsTitle: 'Медалі й команда',
    shots: [
      { src: '/main/coach-yeva-breslavets.webp', alt: 'Єва Бреславець з кубком і медаллю IPPON CUP 2026 у Вільнюсі', title: 'IPPON CUP, Вільнюс', text: 'Третє місце на кубку клубів, грудень 2026.', position: '42% 20%', size: [1200, 900] },
      { src: '/trenery/yeva-breslavets-udar-nohoiu.webp', alt: 'Єва Бреславець бʼє ногою вгору, кіокушинкай карате', title: 'Удар угору', text: 'Такого удару Єва вчить крок за кроком: спершу рівновага, потім висота.', size: [1300, 1625] },
      { src: '/trenery/yeva-breslavets-ihor-kotliarevskyi.webp', alt: 'Єва Бреславець та Ігор Котляревський, тренери Black Bear Dojo', title: 'Поруч з Ігорем', text: 'Ігор заснував клуб. Він відповість на дзвінок і підкаже групу.', size: [1000, 1261] }
    ],
    about: [
      'Єва виступає й зараз: у грудні 2026 року взяла бронзу на кубку клубів у Вільнюсі. Діти бачать тренерку, яка сама виходить на татамі.',
      'У British International School команди й пояснення звучать англійською, а назви технік японською, як у всіх залах кіокушинкай.'
    ],
    groups: [
      { name: 'Виноградар, діти від 4 років', days: 'Вт, Чт' },
      { name: 'Липки, діти 4–7 років', days: 'Пн, Ср' },
      { name: 'Липки, діти 7–12 років', days: 'Пн, Ср' }
    ],
    groupsNote: 'Групи працюють при школі й дитячому центрі, тому точний час і вільні місця скажемо телефоном.',
    price: '',
    priceNote: 'Ціна залежить від групи й адреси. Її скаже Ігор Котляревський, засновник клубу.',
    free: false,
    phone: '095 475 65 00',
    phoneOwner: 'Ігор Котляревський',
    place: {
      when: 'Пн, Ср, діти 4–12 років',
      title: 'British International School Ukraine',
      address: 'вул. Драгомирова, 1',
      district: 'Липки, Печерський район',
      lines: ['Дві групи, у понеділок і середу. Заняття у приміщенні школи, англійською.', 'Якщо дитина не вчиться в цій школі, спершу зателефонуйте: про доступ домовимось окремо.'],
      map: map('вул. Михайла Драгомирова, 1, Київ')
    },
    place2: {
      when: 'Вт, Чт, діти від 4 років',
      area: 'Виноградар',
      title: 'Дитячий центр «Місце знань»',
      address: 'вул. Олександра Олеся, 6а',
      district: 'Виноградар, Подільський район',
      lines: ['Група для дітей від 4 років, у вівторок і четвер.', 'Якщо дитина не ходить у цей центр, спершу зателефонуйте: скажемо, чи є місце.'],
      map: map('Дитячий центр розвитку Місце знань, вулиця Олександра Олеся, 6а, Київ')
    },
    near: 'Найближчі райони: Липки, Печерськ, Звіринець.',
    ages: [{ value: '4-7 років', label: '4–7 років' }, { value: '7-12 років', label: '7–12 років' }],
    cta: 'Дізнатись про місця',
    leadTitle: 'Група Єви Бреславець',
    leadText: 'Зателефонуємо, скажемо ціну, час і чи є місця.',
    closing: { title: 'Дізнайтесь про місця', text: 'Групи працюють у школі на Липках і в дитячому центрі на Виноградарі. Телефоном скажемо ціну, час і чи є місця.' },
    faq: [
      { q: 'Де тренує Єва Бреславець?', a: 'У двох місцях. У понеділок і середу в British International School Ukraine на Липках, вул. Драгомирова, 1. У вівторок і четвер у дитячому центрі «Місце знань» на Виноградарі, вул. Олександра Олеся, 6а.' },
      { q: 'Якою мовою заняття?', a: 'У British International School англійською. Назви технік японською, вони однакові в кіокушинкай у всьому світі.' },
      { q: 'З якого віку беруть дітей?', a: 'З 4 років, в обох місцях.' },
      { q: 'Чи можна прийти, якщо дитина не ходить у цю школу чи центр?', a: 'Спершу зателефонуйте: 095 475 65 00. Відповідь залежить від доступу й вільних місць.' },
      { q: 'Скільки коштує?', a: 'Ціну групи скажемо телефоном. Якщо потрібне карате ближче до метро «Шулявська» чи на Сирці, там абонемент 2500 і 2300 грн на місяць.' }
    ],
    links: [
      { href: '/kids-4-7', text: 'Карате для дітей 4–7 років' }, { href: '/juniors-7-12', text: 'Карате для дітей 7–12 років' }, { href: '/women-karate', text: 'Карате для дівчат і жінок' },
      { href: '/karate-shuliavka', text: 'Карате на Шулявці' }, { href: '/karate-syrets', text: 'Карате на Сирці' }
    ]
  }
];

export const coachPageFor = (name?: string) => COACH_PAGES.find((c) => c.match.test(name || ''));

const SITE = 'https://shin-karate.kyiv.ua';
export const coachGraph = (c: CoachPageData): object[] => [
  {
    '@type': 'ProfilePage', '@id': `${SITE}${c.path}#page`, url: `${SITE}${c.path}`, name: `${c.headline}: ${c.name}`,
    mainEntity: { '@id': `${SITE}${c.path}#person` }
  },
  {
    '@type': 'Person', '@id': `${SITE}${c.path}#person`, name: c.name, jobTitle: c.headline, url: `${SITE}${c.path}`, image: `${SITE}${c.photo}`,
    worksFor: { '@id': `${SITE}/#organization` }, knowsAbout: ['Кіокушинкай карате', 'Карате для дітей'], award: c.facts.filter((f) => /емпіон|ризер|місце/.test(f)),
    ...(c.id === 'yeva' ? { knowsLanguage: ['uk', 'en'] } : {}),
    workLocation: c.id === 'ihor' ? { '@id': `${SITE}/#shuliavka` } : c.id === 'oleh' ? { '@id': `${SITE}/#nekrasova` } : [c.place, ...(c.place2 ? [c.place2] : [])].map((p) => ({ '@type': 'Place', name: p.title, address: { '@type': 'PostalAddress', streetAddress: p.address, addressLocality: 'Київ', addressCountry: 'UA' } }))
  },
  { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Карате в Києві', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: c.name, item: `${SITE}${c.path}` }] },
  { '@type': 'FAQPage', mainEntity: c.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }
];
