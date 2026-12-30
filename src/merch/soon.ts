import type { ShopCategory } from '../../api/_shared/gear';
import type { Spin } from './SpinView';

/** Наш мерч, який ще їде: без ціни й без замовлення. Щойно в розділі зʼявиться товар з адмінки, ці рядки зникнуть самі. */
export type SoonItem = { id: string; cat: ShopCategory; title: string; short: string; about: string; alt: string; main: string; photos: { src: string; alt: string }[] };
export const SOON_TEXT = 'Товар у дорозі';

export const SOON: SoonItem[] = [
  {
    id: 'kostium', cat: 'form', title: 'Клубний костюм Team Black Bear', short: 'Костюм',
    about: 'Худі на блискавці та джогери. На грудях сліди кігтів і напис Team Black Bear, на спині лого клубу й девіз Масутацу Оями, на рукаві емблема кіокушин.',
    main: 'kostium-khudi',
    alt: 'Чорний клубний костюм Team Black Bear: худі з кігтями на грудях і джогери з червоним кантом',
    photos: [],
  },
  {
    id: 'futbolka', cat: 'tshirts', title: 'Клубна футболка Team Black Bear Dojo', short: 'Футболка',
    about: 'Чорна, притальована. На спині напис Team Black Bear Dojo, на рукавах лого клубу та емблема кіокушин із прапором.',
    main: 'futbolka-spyna',
    alt: 'Чорна клубна футболка Team Black Bear Dojo з написом на спині',
    photos: [{ src: 'futbolka-na-liudyni', alt: 'Чоловік у клубній футболці Black Bear Dojo, спереду' }, { src: 'futbolka-na-liudyni-spyna', alt: 'Чоловік у клубній футболці Team Black Bear Dojo, зі спини' }],
  },
  {
    id: 'pin-klub', cat: 'pins', title: 'Пін із лого клубу', short: 'Лого клубу',
    about: 'Круглий металевий значок на рюкзак або куртку. На звороті гравіювання клубу.',
    main: 'pin-klub', alt: 'Круглий пін із лого Black Bear Dojo', photos: [{ src: 'pin-klub-riukzak', alt: 'Пін Black Bear Dojo на чорному рюкзаку' }],
  },
  {
    id: 'pin-kuma', cat: 'pins', title: 'Пін «Кума»', short: 'Кума',
    about: 'Ведмедик Кума в доґі, металевий значок на рюкзак або куртку. На звороті гравіювання Black Bear Dojo Kyiv.',
    main: 'pin-kuma', alt: 'Пін із ведмедиком Кумою в білому доґі', photos: [{ src: 'pin-kuma-riukzak', alt: 'Пін Кума на чорному рюкзаку' }],
  },
];

/** Оберти: кадри зняті з 3D-моделей, на які накладено справжні нанесення. */
export const SPINS: Record<string, Spin> = {
  futbolka: {
    dir: '/merch3d/futbolka', count: 60, w: 780, h: 850, alt: SOON[1].alt,
    looks: [{ title: 'Спереду', at: 0 }, { title: 'Спина', at: 0.5 }, { title: 'Емблема', at: 12 / 60, x: 0.45, y: 0.24, z: 2.1, still: { src: 'embl', box: [0.1423, -0.0659, 0.6154, 0.6118] } }, { title: 'Лого', at: 47 / 60, x: 0.54, y: 0.27, z: 2.1, still: { src: 'logo', box: [0.2323, -0.0359, 0.6154, 0.6118] } }],
  },
  kostium: {
    dir: '/merch3d/kostium', count: 48, w: 520, h: 1120, alt: SOON[0].alt,
    looks: [{ title: 'Спереду', at: 0 }, { title: 'Спина', at: 0.5 }, { title: 'Кігті', at: 0, x: 0.5, y: 0.265, z: 2.6, still: { src: 'kihti', box: [0, 0.0268, 1, 0.4643] } }, { title: 'Девіз', at: 0.5, x: 0.5, y: 0.335, z: 2.6, still: { src: 'deviz', box: [0, 0.0983, 1, 0.4643] } }],
  },
};
