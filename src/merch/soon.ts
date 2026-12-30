import type { ShopCategory } from '../../api/_shared/gear';

/** Наш мерч, який ще їде: без ціни й без замовлення. Щойно в розділі зʼявиться товар з адмінки, ці рядки зникнуть самі. */
export type SoonItem = { id: string; cat: ShopCategory; title: string; about: string; photos: { src: string; alt: string }[] };
export const SOON_TEXT = 'Товар у дорозі';

export const SOON: SoonItem[] = [
  {
    id: 'kostium', cat: 'form', title: 'Клубний костюм Team Black Bear',
    about: 'Худі на блискавці та джогери. На грудях сліди кігтів і напис Team Black Bear, на спині лого клубу й девіз Масутацу Оями, на рукаві емблема кіокушин.',
    photos: [
      { src: 'kostium-khudi', alt: 'Чорне худі клубного костюма Team Black Bear, вигляд спереду' },
      { src: 'kostium-spyna', alt: 'Худі клубного костюма Black Bear Dojo, лого й девіз на спині' },
      { src: 'kostium-shtany', alt: 'Чорні джогери клубного костюма з червоною смужкою' },
    ],
  },
  {
    id: 'futbolka', cat: 'tshirts', title: 'Клубна футболка Team Black Bear Dojo',
    about: 'Чорна, притальована. На спині напис Team Black Bear Dojo, на рукавах лого клубу та емблема кіокушин із прапором.',
    photos: [
      { src: 'futbolka-spyna', alt: 'Клубна футболка Team Black Bear Dojo, напис на спині' },
      { src: 'futbolka-pered', alt: 'Клубна футболка Black Bear Dojo, вигляд спереду' },
      { src: 'futbolka-na-liudyni', alt: 'Чоловік у клубній футболці Black Bear Dojo, спереду' },
      { src: 'futbolka-na-liudyni-spyna', alt: 'Чоловік у клубній футболці Team Black Bear Dojo, зі спини' },
    ],
  },
  {
    id: 'pin-klub', cat: 'pins', title: 'Пін із лого клубу',
    about: 'Круглий металевий значок на рюкзак або куртку. На звороті гравіювання клубу.',
    photos: [{ src: 'pin-klub', alt: 'Круглий пін із лого Black Bear Dojo' }, { src: 'pin-klub-riukzak', alt: 'Пін Black Bear Dojo на чорному рюкзаку' }],
  },
  {
    id: 'pin-kuma', cat: 'pins', title: 'Пін «Кума»',
    about: 'Ведмедик Кума в доґі, металевий значок на рюкзак або куртку. На звороті гравіювання Black Bear Dojo Kyiv.',
    photos: [{ src: 'pin-kuma', alt: 'Пін із ведмедиком Кумою в білому доґі' }, { src: 'pin-kuma-riukzak', alt: 'Пін Кума на чорному рюкзаку' }],
  },
];
