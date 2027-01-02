/**
 * Після `vite build`: для кожної публічної сторінки SPA кладе dist/p/<сторінка>.html
 * з власними title, description, canonical, og і schema.org та коротким текстом для тих, хто читає без JavaScript
 * (частина пошукових і ШІ-краулерів). Люди бачать той самий React-застосунок.
 * Адреси прив'язані у vercel.json (rewrites → /p/*.html).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PAGE_SEO, SITE_NAME, SITE_URL, type PageSeo } from '../src/lib/seoPages';
import { clubGraph, shuliavkaGraph } from '../src/lib/structuredData';
import { DOGI_LINES } from '../api/_shared/dogi';
import { GEAR, GEAR_IDS, GEAR_PRICES, GEAR_SECTIONS, gearFrom, gearTo } from '../api/_shared/gear';
import { beltProduct, dogiProduct, GEAR_FAQ, gearProducts, MERCH_FAQ, PROTECTION_IDS } from '../src/merch/merchSeo';
import { COACH_PAGES, coachGraph } from '../src/coach/coachData';
import { SOON, SOON_TEXT } from '../src/merch/soon';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const src = readFileSync('dist/index.html', 'utf8');

const LINKS: [string, string][] = [
  ['/', 'Карате в Києві'], ['/kids-4-7', 'Карате для дітей 4–7 років'], ['/juniors-7-12', 'Карате для дітей 7–12 років'], ['/teens-12-plus', 'Карате для підлітків 12+'],
  ['/women-karate', 'Карате для дівчат і жінок'], ['/karate-dlia-doroslykh', 'Карате для дорослих'], ['/kiokushynkai-karate-kyiv', 'Кіокушинкай карате в Києві'], ['/sektsiia-dlia-dytyny', 'Спортивна секція для дитини в Києві'], ['/personal-training', 'Персональні тренування з карате'], ['/karate-shuliavka', 'Карате на Шулявці'], ['/karate-syrets', 'Карате на Сирці'], ...COACH_PAGES.map((c): [string, string] => [c.path, `${c.headline}: ${c.name}`]),
  ['/merch', 'Кімоно для карате'], ['/zakhyst-dlia-karate', 'Рукавички й щитки для карате'], ['/shin-gi', 'Спаринги SHIN GI'], ['/encyclopedia', 'Кіокушинкай карате'], ['/encyclopedia/z-iakoho-viku', 'З якого віку на карате'], ['/encyclopedia/kuma', 'Карате для дітей з Кумою'], ['/encyclopedia/tekhnika', 'Удари, блоки і стійки кіокушинкай'], ['/encyclopedia/kata', 'Ката кіокушинкай за поясами'], ['/encyclopedia/poiasy', 'Пояси кіокушинкай і кю'], ['/encyclopedia/terminy', 'Терміни карате'], ['/encyclopedia/pravyla-kumite', 'Правила куміте'], ['/gra', 'Гра про карате']
];

const gearCost = (id: (typeof GEAR_IDS)[number]) => { const a = gearFrom(id, GEAR_PRICES), b = gearTo(id, GEAR_PRICES); return a === b ? `${a}` : `${a}–${b}`; };

function text(p: PageSeo) {
  let more = '';
  if (p.path === '/merch') {
    more = Object.values(DOGI_LINES).map((l) => `<h2>${esc(l.title)}</h2><table><tr><th>Розмір</th><th>Груди, см</th><th>Стегна, см</th><th>Ціна, грн</th></tr>${l.sizes.map((s) => `<tr><td>${esc(s.label)}</td><td>${s.chest}</td><td>${s.hips}</td><td>${s.price}</td></tr>`).join('')}</table>`).join('')
      + GEAR_SECTIONS.map((x) => `<h2>${esc(x.title)}</h2><table><tr><th>Товар</th><th>Розміри</th><th>Ціна, грн</th></tr>${GEAR_IDS.filter((id) => GEAR[id].section === x.id).map((id) => `<tr><td>${esc(GEAR[id].title)}</td><td>${esc(GEAR[id].range)}</td><td>${gearCost(id)}</td></tr>`).join('')}</table>`).join('')
      + SOON.map((x) => `<h2>${esc(x.title)}</h2><img src="/gear/${x.main}-600.webp" width="300" height="300" loading="lazy" alt="${esc(x.alt)}"><p>${esc(x.about)} ${SOON_TEXT}.</p>`).join('') + MERCH_FAQ.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('');
  }
  if (p.path === '/zakhyst-dlia-karate') {
    more = PROTECTION_IDS.map((id) => `<h2>${esc(GEAR[id].title)}, ${gearCost(id)} грн</h2><img src="/gear/${GEAR[id].photos[0]}-600.webp" width="300" height="300" loading="lazy" alt="${esc(GEAR[id].alt)}"><p>${esc(GEAR[id].about)}</p><p>Розміри: ${GEAR[id].sizes.map((s) => s.id + (s.note ? ` (${s.note})` : '')).join(', ')}.</p>`).join('')
      + GEAR_FAQ.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('');
  }
  const coach = COACH_PAGES.find((c) => c.path === p.path);
  if (coach) {
    more = `<img src="${coach.photo}" width="${coach.photoSize[0] / 2}" height="${coach.photoSize[1] / 2}" alt="${esc(coach.photoAlt)}"><p>${esc(coach.lead)}</p><h2>${coach.id === 'yeva' ? 'Про тренерку' : 'Про тренера'}</h2>${coach.about.map((t) => `<p>${esc(t)}</p>`).join('')}<ul>${coach.facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`
      + `<h2>Групи і ціна</h2><ul>${coach.groups.map((g) => `<li>${esc(g.name)}: ${esc(g.days)}${g.time ? `, ${g.time}` : ''}</li>`).join('')}</ul><p>${coach.price ? `${coach.price} грн на місяць. ` : ''}${esc(coach.priceNote)}</p>`
      + `<h2>Де тренує</h2><p>${esc(coach.place.title)}, ${esc(coach.place.address)}. ${esc(coach.place.district)}.${coach.place2 ? ` ${esc(coach.place2.title)}, ${esc(coach.place2.address)}. ${esc(coach.place2.district)}.` : ''} ${esc(coach.near)} Телефон ${coach.phone}.</p>` + coach.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('');
  }
  return `<noscript><main style="position:relative;z-index:1;max-width:720px;text-align:left"><h1>${esc(p.title.split(' | ')[0])}</h1><p>${esc(p.description)}</p>${more}`
    + `<p>Шулявка: вул. Сім'ї Бродських, 31/33, метро «Шулявська», 095 475 65 00. Сирець: вул. Віктора Некрасова, 1-3, 095 568 06 04.</p>`
    + `<ul>${LINKS.map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join('')}</ul></main></noscript>`;
}

function build(p: PageSeo) {
  const url = `${SITE_URL}${p.path === '/' ? '/' : p.path}`;
  const coach = COACH_PAGES.find((c) => c.path === p.path);
  const ld = coach ? clubGraph(coachGraph(coach)) : p.path === '/merch' ? clubGraph([dogiProduct(), beltProduct()]) : p.path === '/zakhyst-dlia-karate' ? clubGraph(gearProducts()) : p.path === '/personal-training' ? shuliavkaGraph() : clubGraph();
  const tags: Record<string, string> = {
    'name="description"': p.description, 'property="og:url"': url, 'property="og:title"': p.title, 'property="og:description"': p.description, 'property="og:image"': p.image, 'name="twitter:image"': p.image
  };
  let h = src.replace(/<title[^>]*>[^<]*<\/title>/, `<title data-rh="true">${esc(p.title)}</title>`);
  for (const [k, v] of Object.entries(tags)) {
    const re = new RegExp(`(<meta data-rh="true" ${k} content=")[^"]*`);
    if (!re.test(h)) throw new Error(`index.html: немає ${k}`);
    h = h.replace(re, (_, a) => a + esc(v));
  }
  h = h.replace('</head>', `  <link data-rh="true" rel="canonical" href="${url}" />\n    <script data-rh="true" type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n  </head>`);
  return h.replace('<div id="root"></div>', `<div id="root"></div>${text(p)}`);
}

// Кабінети й службові екрани React отримують app.html (перелік адрес у vercel.json). Невідомі адреси йдуть на public/404.html з кодом 404,
// тож нову сторінку з src/App.tsx треба дописувати у vercel.json.
writeFileSync('dist/app.html', src);
mkdirSync('dist/p', { recursive: true });
for (const p of Object.values(PAGE_SEO)) {
  if (p.path === '/') writeFileSync('dist/index.html', build(p));
  else writeFileSync(`dist/p/${p.path.slice(1)}.html`, build(p));
}
console.log(`SEO: ${Object.keys(PAGE_SEO).length} сторінок ${SITE_NAME} із власними метатегами`);
