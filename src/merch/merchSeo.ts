import { DOGI_BELT_PRICE, DOGI_LINES } from '../../api/_shared/dogi';
import { PAGE_SEO, SITE_NAME, SITE_URL } from '../lib/seoPages';

/** Питання про кімоно: видно на сторінці мерчу і в HTML для пошуку. */
export const MERCH_FAQ: { q: string; a: string }[] = [
  { q: 'Який розмір кімоно взяти дитині?', a: 'За зростом: розмір дитячого доґі це зріст у сантиметрах. Якщо зріст між двома розмірами, бери більший.' },
  { q: 'З чого пошите?', a: 'Дитяче з бавовни 100 %, 280 г/м², штани на резинці. У дорослого штани на завʼязках.' },
  { q: 'Чи входить пояс?', a: `Ні, пояс окремо, ${DOGI_BELT_PRICE} грн. Починають із білого, інші кольори дають після іспиту.` },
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
