import { DOGI_BELT_PRICE, DOGI_LINES } from '../../api/_shared/dogi';
import { GEAR, GEAR_IDS, GEAR_PRICES, gearFrom, gearTo, type GearId } from '../../api/_shared/gear';
import { PAGE_SEO, SITE_NAME, SITE_URL } from '../lib/seoPages';

/** Питання про кімоно: видно на сторінці мерчу і в HTML для пошуку. */
export const MERCH_FAQ: { q: string; a: string }[] = [
  { q: 'Який розмір кімоно взяти дитині?', a: 'За зростом: розмір дитячого доґі це зріст у сантиметрах. Якщо зріст між двома розмірами, бери більший.' },
  { q: 'Чи є кімоно для дівчинки?', a: 'Так, модель одна для хлопців і дівчат. Розмір бери за зростом.' },
  { q: 'З чого пошите?', a: 'Дитяче з бавовни 100 %, 280 г/м², штани на резинці. У дорослого штани на завʼязках.' },
  { q: 'Чи входить пояс?', a: `Ні, пояс окремо, ${DOGI_BELT_PRICE} грн. Його можна замовити й без кімоно. Починають із білого, інші кольори дають після іспиту.` },
  { q: 'Чи можна написати імʼя?', a: 'Так. Прізвище та імʼя англійськими літерами, чорним, унизу куртки зліва.' },
  { q: 'Як забрати?', a: 'У клубі на Шулявці чи Сирці або Новою поштою по Україні.' },
  { q: 'Чи потрібне кімоно на перше тренування?', a: 'Ні. На пробне досить спортивного одягу, а кімоно замовиш, коли вирішиш лишитись.' }
];

export const dogiProduct = () => {
  const seo = PAGE_SEO['/merch'];
  const sizes = Object.values(DOGI_LINES).flatMap((l) => l.sizes);
  const prices = sizes.map((s) => s.price);
  return {
    '@type': 'Product',
    name: 'Кімоно (доґі) для карате Шінкіокушинкай з шевроном Black Bear Dojo',
    image: [seo.image, `${SITE_URL}/dogi/full-1560.webp`],
    description: seo.description,
    category: 'Кімоно для карате',
    material: 'Бавовна',
    color: 'Білий',
    brand: { '@type': 'Brand', name: SITE_NAME },
    offers: { '@type': 'AggregateOffer', priceCurrency: 'UAH', lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: sizes.length, availability: 'https://schema.org/MadeToOrder', seller: { '@id': `${SITE_URL}/#organization` }, url: `${SITE_URL}/merch` }
  };
};


/** Питання про захист: рукавички й щитки. */
export const GEAR_FAQ: { q: string; a: string }[] = [
  { q: 'Який розмір щитків для карате взяти дитині?', a: `За зростом: ${GEAR.shins.sizes.map((s) => `${s.id} на ${s.note}`).join(', ')}.` },
  { q: 'Рукавички й накладки для карате це одне й те саме?', a: 'Так. Це мʼяка панчоха на кисть із поролоном на кулаці. Пальці лишаються відкритими.' },
  { q: 'Що закривають щитки-панчоха?', a: 'Гомілку і стопу зверху. Пʼята й пальці відкриті.' },
  { q: 'Чим відрізняються щитки-панчоха і посилені?', a: 'Панчоха мʼяка, біла, натягується на ногу. Посилені щільніші, чорні, тримаються на липучках.' },
  { q: 'Який розмір шолома взяти?', a: `Поміряй обхват голови: ${GEAR.helmet.sizes.map((x) => `${x.id} ${x.note}`).join(', ')}.` },
  { q: 'Коли дитині потрібен захист?', a: 'Коли починаються вправи в парах і спаринги. На пробне тренування не треба, скаже тренер.' },
  { q: 'Чи підійде для кіокушинкай на змагання?', a: 'Вимоги до захисту свої в кожного турніру. Перед змаганнями звір із тренером і положенням.' },
  { q: 'Скільки коштує?', a: `Рукавички від ${GEAR.gloves.price} грн, щитки від ${GEAR.shins.price} грн, нагрудник від ${GEAR.chest.price} грн, шолом від ${GEAR.helmet.price} грн, захист паху від ${GEAR.groin.price} грн.` },
  { q: 'Як забрати?', a: 'У клубі на Шулявці чи Сирці або Новою поштою по Україні.' }
];

const gearProduct = (id: GearId, path: string) => {
  const g = GEAR[id], low = gearFrom(id, GEAR_PRICES), high = gearTo(id, GEAR_PRICES);
  const common = { priceCurrency: 'UAH', availability: 'https://schema.org/MadeToOrder', seller: { '@id': `${SITE_URL}/#organization` }, url: `${SITE_URL}${path}` };
  return {
    '@type': 'Product',
    name: id === 'gloves' || id === 'shins' ? `${g.title}, білі, дитячі` : id === 'belt' ? 'Пояс для карате Шінкіокушинкай' : `${g.title} для карате`,
    image: g.photos.map((p) => `${SITE_URL}/gear/${p}-${g.big}.webp`),
    description: g.about,
    category: id === 'belt' ? 'Пояси для карате' : 'Захист для карате',
    offers: low === high ? { '@type': 'Offer', price: low, ...common } : { '@type': 'AggregateOffer', lowPrice: low, highPrice: high, offerCount: g.sizes.length, ...common }
  };
};
export const PROTECTION_IDS = GEAR_IDS.filter((id) => id !== 'belt');
export const gearProducts = () => PROTECTION_IDS.map((id) => gearProduct(id, '/zakhyst-dlia-karate'));
export const beltProduct = () => gearProduct('belt', '/merch');
