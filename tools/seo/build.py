#!/usr/bin/env python3
"""Сторінки під пошукові запити: зали, ката, вік. Звичайний HTML, той самий стиль, що в довідниках енциклопедії.
Запуск: python3 tools/seo/build.py. Після перезбирання енциклопедії (seo.py) запустити ще раз: скрипт повертає спільне меню."""
import html, json, os, re
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); S = f'{R}/public/kuma/s'
U = 'https://shin-karate.kyiv.ua'; E = html.escape
MENU = [('/', 'Головна'), ('/encyclopedia/terminy', 'Терміни'), ('/encyclopedia/poiasy', 'Пояси'), ('/encyclopedia/tekhnika', 'Техніка'), ('/encyclopedia/kata', 'Ката'), ('/encyclopedia/pravyla-kumite', 'Правила куміте'), ('/encyclopedia/z-iakoho-viku', 'Батькам')]
CLUB = [('/', 'Головна'), ('/kids-4-7', '4–7 років'), ('/juniors-7-12', '7–12 років'), ('/teens-12-plus', '12+'), ('/karate-dlia-doroslykh', 'Дорослі'), ('/karate-shuliavka', 'Шулявка'), ('/karate-syrets', 'Сирець'), ('/merch', 'Мерч')]
menu = lambda items, cur: ''.join(f'<a href="{h}"{" aria-current=page" if h == cur else ""}>{n}</a>' for h, n in items)
CSS = '.rt{display:grid;grid-template-columns:repeat(2,minmax(0,280px));gap:20px;margin-top:22px}.rt figure{margin:0}.rt video,.rt img{display:block;width:100%;height:auto;aspect-ratio:9/16;border-radius:12px;background:#000}.rt figcaption{color:var(--dim);font-size:15px;margin-top:8px}@media(max-width:480px){.rt{grid-template-columns:minmax(0,280px)}}.ph{margin:28px 0 0}.ph img{display:block;width:100%;height:auto;border-radius:3px}.ph figcaption{color:var(--dim);font-size:15px;margin-top:10px}.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:28px 48px;align-items:start}.go{margin-top:8px}.kt .g{grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))}.kt .g img{aspect-ratio:1;object-position:50%}td.d{white-space:nowrap}td.t{white-space:nowrap;font-weight:600;font-variant-numeric:tabular-nums}main p+p{margin-top:12px}main ul{padding-left:20px;margin:16px 0 0;max-width:68ch}main li{margin-top:8px}'
CTA = '''<section class="cta"><div><h2>Карате в Києві: два зали клубу</h2><p style="margin-top:10px">Black Bear Dojo, кіокушинкай карате. Перше дитяче тренування безкоштовне, форма на нього не потрібна.</p></div>
<div class="hs"><div><h3><a href="/karate-shuliavka">Карате на Шулявці</a></h3><p>Вул. Сімʼї Бродських, 31/33, метро «Шулявська». Групи 4–7, 7–12 і 12+ років, дорослі новачки.</p><a class="b r" href="tel:+380954756500">095 475 65 00</a><a class="b" href="https://t.me/ihorkot" rel="noopener">Telegram</a></div>
<div><h3><a href="/karate-syrets">Карате на Сирці</a></h3><p>Вул. Віктора Некрасова, 1-3, біля парку «Сирецький гай». Групи 4–6, 7–9 і 10+ років.</p><a class="b r" href="tel:+380955680604">095 568 06 04</a></div></div></section>'''
FOOT = '<footer class="w"><a href="/">Black Bear Dojo, карате в Києві</a><a href="/encyclopedia/kuma">Анімована енциклопедія для дітей</a><a href="/kiokushynkai-karate-kyiv">Кіокушинкай карате Київ</a><a href="/karate-dlia-doroslykh">Карате для дорослих</a><a href="/sektsiia-dlia-dytyny">Секція для дитини</a><a href="/encyclopedia">Нормативи й історія</a><a href="/trener-ihor-kotliarevskyi">Тренер Ігор Котляревський</a><a href="/trener-oleh-kramarenko">Тренер Олег Крамаренко</a><a href="/trenerka-yeva-breslavets">Тренерка Єва Бреславець</a><a href="/shin-gi">Спаринги SHIN GI</a><a href="https://instagram.com/karate_kyiv">Instagram @karate_kyiv</a></footer>'
VA = "<script>window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)}</script><script defer src=\"/_vercel/insights/script.js\"></script>"

def page(path, title, desc, h1, body, crumbs, ld, img, items, cta=CTA, js=''):
    assert len(title) <= 62 and len(desc) <= 160, (path, len(title), len(desc))
    u = U + path
    bc = {'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': U + h} for i, (h, n) in enumerate(crumbs)]}
    club = path in ('/karate-shuliavka', '/karate-syrets', '/karate-dlia-doroslykh', '/kiokushynkai-karate-kyiv', '/sektsiia-dlia-dytyny')
    head = ('<a href="/"><img src="/kuma/patch.png" alt="Клуб карате Black Bear Dojo" width="48" height="48">Black Bear Dojo</a>' if club
            else '<a href="/encyclopedia/kuma"><img src="/kuma/patch.png" alt="Клуб карате Black Bear Dojo" width="48" height="48">Кіокушин з Кумою</a>')
    cr = ' / '.join(f'<a href="{h}">{n}</a>' for h, n in crumbs[:-1]) + f' / {crumbs[-1][1]}'
    return f'''<!DOCTYPE html>
<html lang="uk"><head><meta charset="utf-8"><title>{E(title)}</title>
<meta name="description" content="{E(desc)}"><meta name="robots" content="index, follow, max-image-preview:large"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#050505">
<link rel="canonical" href="{u}"><link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/svg+xml" href="/favicon.svg">
<meta property="og:type" content="{'website' if club else 'article'}"><meta property="og:locale" content="uk_UA"><meta property="og:site_name" content="Black Bear Dojo"><meta property="og:url" content="{u}"><meta property="og:title" content="{E(h1)}"><meta property="og:description" content="{E(desc)}"><meta property="og:image" content="{U}{img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/kuma/inter-cyr.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/kuma/oswald-cyr.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/kuma/r.css"><style>{CSS}</style><script type="application/ld+json">{json.dumps({"@context": "https://schema.org", "@graph": [bc] + ld}, ensure_ascii=False)}</script></head>
<body><header class="w">{head}<nav aria-label="Розділи">{menu(items, path)}</nav></header>
<main class="w"><div class="cr">{cr}</div>
<h1>{E(h1)}</h1>{body}{cta}</main>
{FOOT}
{js}{VA}</body></html>'''

def faq(qs, head='Що питають батьки'):
    return (f'<section><h2 id="pytannia">{head}</h2><dl>' + ''.join(f'<div><dt>{E(q)}</dt><dd>{a}</dd></div>' for q, a in qs) + '</dl></section>',
            {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': re.sub('<[^>]+>', '', a)}} for q, a in qs]})

ORG = {'@type': 'SportsOrganization', '@id': U + '/#organization', 'name': 'Black Bear Dojo', 'url': U + '/', 'logo': U + '/icon-512.png', 'sport': 'Kyokushin Karate', 'sameAs': ['https://instagram.com/karate_kyiv', 'https://www.facebook.com/karatee.kyiv/']}
def hall(idx, path, area, street, zip_, tel, price, hours, img, served, extra=None):
    return {'@type': 'SportsActivityLocation', '@id': f'{U}/#{idx}', 'name': f'Black Bear Dojo, карате {area}', 'url': U + path, 'image': U + img, 'telephone': tel, 'sport': 'Kyokushin Karate', 'priceRange': price, 'parentOrganization': {'@id': U + '/#organization'},
            'address': {'@type': 'PostalAddress', 'streetAddress': street, 'addressLocality': 'Київ', 'postalCode': zip_, 'addressCountry': 'UA'}, 'areaServed': served,
            'openingHoursSpecification': [{'@type': 'OpeningHoursSpecification', 'dayOfWeek': d, 'opens': o, 'closes': c} for d, o, c in hours]} | (extra or {})
nb = lambda g: re.sub(r'(\d)–(\d+) років', '\\1\u2060–\u2060\\2\u00a0років', g)  # вік не розривати між рядками
def table(rows):
    return '<table id="rz"><thead><tr><th>Група</th><th>Дні</th><th>Час</th></tr></thead><tbody>' + ''.join(f'<tr><th scope="row">{nb(g)}</th><td class="d">{d}</td><td class="t">{t}</td></tr>' for g, d, t in rows) + '</tbody></table>'
# розклад на сторінці оновлюється з адмінки; таблиця вище лишається для тих, хто читає без скриптів
live = lambda loc: """<script>fetch('/api/init').then(r=>r.json()).then(d=>{const n=s=>String(s||'').replace(/Група/,'група').replace(/(\\d)\\s*[-–]\\s*(\\d+)\\s*років/,'$1\u2060–\u2060$2\u00a0років').replace(/,\\s*/g,', '),o=x=>/Вт/.test(x.day_of_week)?1:0,r=(d.schedule||[]).filter(x=>x.location_id===%d).sort((a,b)=>o(a)-o(b)||String(a.start_time).localeCompare(b.start_time));if(!r.length)return;document.querySelector('#rz tbody').replaceChildren(...r.map(x=>{const t=document.createElement('tr'),h=document.createElement('th'),a=document.createElement('td'),b=document.createElement('td');h.scope='row';h.textContent=n(x.group_name);a.className='d';a.textContent=x.day_of_week;b.className='t';b.textContent=x.start_time+'–'+x.end_time;t.append(h,a,b);return t}))}).catch(()=>{})</script>""" % loc
out = {}

# ---------- Шулявка ----------
q, qld = faq([
    ('Скільки коштує карате на Шулявці?', 'Абонемент 2500 грн на місяць. Перше тренування для дитини безкоштовне.'),
    ('З якого віку берете?', 'З 4 років. Молодша група займається 40 хвилин, більше в цьому віці важко втримати увагу. Докладніше на сторінці <a href="/encyclopedia/z-iakoho-viku">з якого віку на карате</a>.'),
    ('Що взяти на перше заняття?', 'Спортивний одяг, воду й тапочки. Кімоно купують пізніше, коли дитина вирішить лишитись. <a href="/merch">Розміри й ціни на кімоно</a>.'),
    ('Що буде під час повітряної тривоги?', 'Зал у безпечному приміщенні, тренування не зупиняється.'),
    ('Чи можна почати дорослому?', 'Так, група новачків займається у вівторок і четвер о 19:00. Докладніше: <a href="/karate-dlia-doroslykh">карате для дорослих</a>.'),
    ('Чи обовʼязково їздити на змагання?', 'Ні. Хто хоче, їздить на турніри або пробує себе на <a href="/shin-gi">спаринг-дні SHIN GI</a> у цьому самому залі.')])
b = f'''<p class="lead">Зал Black Bear Dojo в Солом’янському районі, на вулиці Сімʼї Бродських, 31/33, біля метро «Шулявська». Тренуємо кіокушинкай: дітей з 4 років, підлітків і дорослих. Перше дитяче тренування безкоштовне.</p>
<p class="go"><a class="b r" href="/#contact">Записатись на пробне</a><a class="b" href="tel:+380954756500">095 475 65 00</a><a class="b" href="https://www.google.com/maps/dir/?api=1&amp;destination=%D0%B2%D1%83%D0%BB.%20%D0%A1%D1%96%D0%BC%27%D1%97%20%D0%91%D1%80%D0%BE%D0%B4%D1%81%D1%8C%D0%BA%D0%B8%D1%85%2C%2031%2F33%2C%20%D0%9A%D0%B8%D1%97%D0%B2" rel="noopener" target="_blank">Прокласти маршрут</a></p>
<figure class="ph"><img src="/kuma/s/img/karate-dlia-ditei-shuliavka.webp" alt="Група карате для дітей 4–7 років із тренером Ігорем Котляревським, клуб Black Bear Dojo, Шулявка" width="1200" height="801" fetchpriority="high"><figcaption>Молодша група клубу з тренером Ігорем Котляревським</figcaption></figure>
<section><h2 id="rozklad">Розклад груп на Шулявці</h2>{table([('Молодша група, 4–7 років, новачки', 'Пн, Ср, Пт', '17:00–17:40'), ('Молодша група, 4–7 років', 'Пн, Ср, Пт', '17:40–18:20'), ('Середня група, 7–12 років', 'Пн, Ср, Пт', '18:30–19:30'), ('Старша група, 12+ років', 'Пн, Ср, Пт', '19:40–21:00'), ('Молодша група, 4–7 років', 'Вт, Чт', '18:10–18:50')])}
<p style="margin-top:14px">Що роблять на заняттях у кожному віці: <a href="/kids-4-7">карате для дітей 4–7 років</a>, <a href="/juniors-7-12">7–12 років</a>, <a href="/teens-12-plus">підлітки 12+</a>, <a href="/women-karate">дівчата й жінки</a>.</p></section>
<section class="two"><div><h2 id="trener">Хто тренує</h2><p style="margin-top:14px">Ігор Котляревський, засновник клубу. 3 дан кіокушинкай, майстер спорту України, чемпіон України, призер чемпіонатів Європи. У карате 27 років, тренує понад десять. <a href="/trener-ihor-kotliarevskyi">Сторінка тренера</a>.</p></div>
<div><h2 id="dorizhka">Як доїхати</h2><p style="margin-top:14px">Станція метро «Шулявська», червона гілка. Сусідні станції «Політехнічний інститут» і «Берестейська», тож до нас зручно з КПІ, Солом’янки, Відрадного й Нивок.</p><p>З Теремків і ВДНГ: синьою гілкою до «Майдану Незалежності», пересадка на «Хрещатик», далі до «Шулявської».</p></div></section>
<section><h2 id="vid-metro">Як пройти від метро до залу</h2><p style="margin-top:14px">Від «Шулявської» 670 метрів, десять хвилин пішки: через підземний перехід, повз McDonald’s і навскоси через сквер. Рожева будівля, вхід сходами, зал на нижньому рівні.</p>
<div class="rt"><figure><video src="/route/vid-metro-do-zalu.mp4" poster="/route/vid-metro-do-zalu.webp" controls playsinline preload="none" width="720" height="1280" aria-label="Відео: дорога від метро «Шулявська» до залу карате"></video><figcaption>Відео, 50 секунд</figcaption></figure>
<figure><img src="/route/yak-spustytys-do-zalu.webp" alt="Як спуститись до залу карате на Шулявці: сходами до дверей, прямо через хол лівіше, униз до ведмедя на стіні" width="1080" height="1920" loading="lazy"><figcaption>Як спуститись до залу</figcaption></figure></div></section>{q}'''
out['/karate-shuliavka'] = page('/karate-shuliavka', 'Карате на Шулявці для дітей і дорослих | Black Bear Dojo', 'Карате на Шулявці, Солом’янський район: вул. Сімʼї Бродських, 31/33, біля метро. Діти з 4 років, дорослі. Ціна 2500 грн, перше тренування безкоштовне.', 'Карате на Шулявці для дітей і дорослих', b,
    [('/', 'Клуб карате'), ('/karate-shuliavka', 'Шулявка')],
    [ORG, hall('shuliavka', '/karate-shuliavka', 'на Шулявці', "вул. Сім'ї Бродських, 31/33", '03057', '+380954756500', '2500 UAH / місяць', [(['Monday', 'Wednesday', 'Friday'], '17:00', '21:00'), (['Tuesday', 'Thursday'], '18:10', '20:00')], '/kuma/s/img/karate-dlia-ditei-shuliavka.webp', ['Шулявка', 'КПІ', 'Солом’янський район', 'Відрадний', 'Нивки'], {'geo': {'@type': 'GeoCoordinates', 'latitude': 50.451051, 'longitude': 30.445565}}), {'@type': 'VideoObject', 'name': 'Від метро «Шулявська» до залу карате Black Bear Dojo', 'description': 'Дорога пішки від метро до залу на вул. Сімʼї Бродських, 31/33: 670 метрів, 10 хвилин.', 'thumbnailUrl': U + '/route/vid-metro-do-zalu.webp', 'contentUrl': U + '/route/vid-metro-do-zalu.mp4', 'uploadDate': '2026-12-29T15:00:00+02:00', 'duration': 'PT50S'}, qld],
    '/og/default.jpg', CLUB, '<section class="cta"><div><h2>Другий зал: Сирець</h2><p style="margin-top:10px">Якщо ближче Сирець, Виноградар чи Лукʼянівка, подивіться зал на вулиці Віктора Некрасова: <a href="/karate-syrets">карате на Сирці</a>.</p></div></section>', live(1))

# ---------- Сирець ----------
q, qld = faq([
    ('Скільки коштує карате на Сирці?', 'Абонемент 2300 грн на місяць. Перше тренування безкоштовне.'),
    ('З якого віку берете?', 'З 4 років, є окрема група 4–6 років. Чого чекати в кожному віці, написали на сторінці <a href="/encyclopedia/z-iakoho-viku">з якого віку на карате</a>.'),
    ('Що взяти на перше заняття?', 'Спортивний одяг, воду й тапочки. Кімоно на пробне не потрібне. <a href="/merch">Розміри й ціни на кімоно</a>.'),
    ('Як займаєтесь під час тривоги?', 'Порядок саме для цього залу розкаже тренер: 095 568 06 04.'),
    ('Дитина соромʼязлива. Чи підійде їй карате?', 'Так. Більшість дітей приходять без підготовки, перші заняття для того, щоб звикнути до залу й тренера.')])
b = f'''<p class="lead">Дитячі групи кіокушинкай карате на вулиці Віктора Некрасова, 1-3, біля парку «Сирецький гай». Беремо з 4 років. Перше тренування безкоштовне.</p>
<p class="go"><a class="b r" href="/#contact">Записатись на пробне</a><a class="b" href="tel:+380955680604">095 568 06 04</a><a class="b" href="https://www.google.com/maps/dir/?api=1&amp;destination=%D0%B2%D1%83%D0%BB.%20%D0%92%D1%96%D0%BA%D1%82%D0%BE%D1%80%D0%B0%20%D0%9D%D0%B5%D0%BA%D1%80%D0%B0%D1%81%D0%BE%D0%B2%D0%B0%2C%201-3%2C%20%D0%9A%D0%B8%D1%97%D0%B2" rel="noopener" target="_blank">Прокласти маршрут</a></p>
<figure class="ph"><img src="/kuma/s/img/karate-dlia-ditei-syrets.webp" alt="Дівчата клубу карате Black Bear Dojo в бойовій стійці: жовтий, помаранчевий і білий пояси" width="1200" height="801" fetchpriority="high"><figcaption>Учениці клубу Black Bear Dojo</figcaption></figure>
<section><h2 id="rozklad">Розклад груп на Сирці</h2>{table([('Середня група, 7–9 років', 'Пн, Ср, Пт', '17:30–18:30'), ('Молодша група, 4–6 років', 'Пн, Ср, Пт', '18:30–19:10'), ('Старша група, 10+ років', 'Пн, Ср, Пт', '19:10–20:30')])}
<p style="margin-top:14px">Що роблять на заняттях у кожному віці: <a href="/kids-4-7">карате для дітей 4–7 років</a>, <a href="/juniors-7-12">7–12 років</a>, <a href="/teens-12-plus">підлітки 12+</a>.</p></section>
<section class="two"><div><h2 id="trener">Хто тренує</h2><p style="margin-top:14px">Олег Крамаренко, 1 дан кіокушинкай, чемпіон України та Європи. Готує дітей до змагань на всеукраїнському й міжнародному рівні. <a href="/trener-oleh-kramarenko">Сторінка тренера з карате на Сирці</a>.</p></div>
<div><h2 id="dorizhka">Звідки зручно їхати</h2><p style="margin-top:14px">Зал у Подільському районі, з боку Сирця. Сюди зручно із Сирця, Виноградаря й Лукʼянівки. Точку на карті відкриває кнопка «Прокласти маршрут».</p></div></section>{q}'''
out['/karate-syrets'] = page('/karate-syrets', 'Карате на Сирці для дітей з 4 років | Black Bear Dojo', 'Карате для дітей на Сирці, вул. Віктора Некрасова, 1-3, Подільський район. Групи 4–6, 7–9 і 10+ років, 2300 грн на місяць. Перше тренування безкоштовне.', 'Карате на Сирці для дітей', b,
    [('/', 'Клуб карате'), ('/karate-syrets', 'Сирець')],
    [ORG, hall('nekrasova', '/karate-syrets', 'на Сирці', 'вул. Віктора Некрасова, 1-3', '04136', '+380955680604', '2300 UAH / місяць', [(['Monday', 'Wednesday', 'Friday'], '17:30', '20:30')], '/kuma/s/img/karate-dlia-ditei-syrets.webp', ['Сирець', 'Виноградар', 'Лук’янівка', 'Подільський район']), qld],
    '/og/default.jpg', CLUB, '<section class="cta"><div><h2>Другий зал: Шулявка</h2><p style="margin-top:10px">Ближче до метро «Шулявська», КПІ чи Відрадного? Там займаються діти, підлітки й дорослі: <a href="/karate-shuliavka">карате на Шулявці</a>.</p></div></section>', live(2))

# ---------- Ката ----------
KATA = [
 ('Тайкіоку', '太極', 'p9', 'Назва означає «велика межа». Три форми по 20 рухів, схема в них одна.', [('Тайкіоку соно ічі', '10 кю', 'Усі удари в корпус.'), ('Тайкіоку соно ні', '9 кю', 'Усі удари в голову.'), ('Тайкіоку соно сан', '8 кю', 'З боків учі-уке в кокуцу-дачі та удар у корпус. Посередині гедан-барай і удари в голову.')]),
 ('Пінан', '平安', 'p10', 'Назва означає «мир і спокій». Пʼять форм, вони йдуть за складністю від 7 до 2 кю.', [('Пінан соно ічі', '7 кю', 'Блок у голову, удар у скроню і шуто маваші-уке по діагоналях.'), ('Пінан соно ні', '6 кю', 'Подвійні блоки, удар ногою вбік і нукіте.'), ('Пінан соно сан', '5 кю', 'Два блоки водночас, лікті та уракен. Кулаки довго тримають на поясі.'), ('Пінан соно йон', '3 кю', 'Відкриті долоні, удари ногою вбік і коліном із захватом голови.'), ('Пінан соно го', '2 кю', 'Стрибок у низьку каке-дачі, хайсю і манджі-уке.')]),
 ('Санчін', '三戦', 'p11', 'Назва означає «три битви».', [('Санчін-но-ката', '4 кю', 'Повільна ката на силу і дихання ібукі. Стопи всередину, все тіло напружене.')]),
 ('Гекісай дай', '撃砕大', 'p12', 'Ката з Годзю-рю. Назва означає «розбити велике».', [('Гекісай дай', '2 кю', 'Санчін-дачі, лікті та подвійні удари.')]),
 ('Янцу', '安三', 'p13', 'Чиста й проста ката.', [('Янцу', '1 кю', 'Мʼякі блоки долонею, тоді різкий удар.')]),
 ('Цукі-но-ката', '突き', 'p14', 'Ката кулаків.', [('Цукі-но-ката', '1 кю', 'Майже вся з прямих ударів, а ногою бʼють лише раз.')])]
b = '''<p class="lead">Ката це послідовність ударів, блоків і поворотів проти уявних суперників. Порядок рухів завжди однаковий, тому за ним видно, наскільки людина володіє технікою. Нижче ката кіокушинкай у тому порядку, в якому їх здають на пояси в клубі Black Bear Dojo.</p>
<nav class="toc" aria-label="Зміст"><a href="#spysok">Список за поясами</a>''' + ''.join(f'<a href="#{i}">{k[0]}</a>' for i, k in ((k[2], k) for k in KATA)) + '''<a href="#sokugi">Сокугі та ура</a><a href="#yak">Як вивчити</a></nav>
<section><h2 id="spysok">Ката на пояси: від 10 до 1 кю</h2><table class="po"><thead><tr><th>Кю</th><th>Ката</th><th>Що в ній</th></tr></thead><tbody>''' + ''.join(f'<tr><th scope="row">{c}</th><td>{E(n)}</td><td>{E(t)}</td></tr>' for c, n, t in sorted(((c, n, t) for k in KATA for n, c, t in k[4]), key=lambda x: -int(x[0].split()[0]))) + '''</tbody></table><p style="margin-top:14px">Програму кожна федерація складає сама, тож у вашому клубі порядок може бути інший. Повні вимоги: <a href="/encyclopedia/poiasy">пояси кіокушинкай</a>.</p></section>
<section class="kt"><h2>Що означають назви</h2><div class="g">''' + ''.join(f'<article id="{im}"><img src="/kuma/img/{im}.webp" alt="Ката {E(n)}: ведмідь Кума в доґі, малюнок" width="440" height="440" loading="lazy"><h3>{E(n)} <span class="jp" lang="ja">{j}</span></h3><p>{E(d)}</p></article>' for n, j, im, d, _ in KATA) + '''</div></section>
<section class="two"><div><h2 id="sokugi">Сокугі та ура</h2><p style="margin-top:14px">Сокугі Тайкіоку мають той самий шлях, що й звичайні Тайкіоку, але працюють ноги. На поворотах кансецу-гері або йоко-гері, на кроках мах чи мае-гері.</p><p>Ура-ката це та сама форма, де кроки вперед роблять із повним обертом. Вона вчить тримати рівновагу.</p></div>
<div><h2 id="bunkai">Навіщо бункай</h2><p style="margin-top:14px">Бункай показує, що означає кожен рух: від чого цей блок і куди цей удар. Після розбору ката запамʼятовується швидше, бо рука знає, навіщо рухається.</p></div></section>
<section><h2 id="yak">Як вивчити ката</h2><ul><li>Спершу пройдіть самі кроки й повороти, без рук. Схема важливіша за силу.</li><li>Додавайте руки частинами, по три-чотири рухи.</li><li>Перед поворотом дивіться туди, куди йдете.</li><li>Кіай ставлять у певних рухах. Без нього на змаганнях знімають бали.</li><li>Наприкінці станьте туди, звідки почали. Якщо не вийшло, десь загубився крок.</li></ul></section>
<p style="margin-top:clamp(40px,5vw,64px)"><a class="b r" style="margin:0" href="/encyclopedia/kuma#rukhy">Дивитись ката рухами з Кумою</a></p>'''
out['/encyclopedia/kata'] = page('/encyclopedia/kata', 'Ката кіокушинкай: список за поясами, назви, значення', 'Ката кіокушинкай карате від 10 до 1 кю: Тайкіоку, Пінан, Санчін, Гекісай, Янцу, Цукі-но-ката. Що означають назви, порядок на пояси, як вивчити.', 'Ката кіокушинкай: список і значення', b,
    [('/', 'Клуб карате'), ('/encyclopedia', 'Енциклопедія'), ('/encyclopedia/kata', 'Ката')],
    [{'@type': 'Article', 'headline': 'Ката кіокушинкай: список і значення', 'image': [f'{U}/kuma/img/{k[2]}.webp' for k in KATA], 'datePublished': '2026-12-28', 'inLanguage': 'uk', 'url': U + '/encyclopedia/kata', 'author': {'@id': U + '/#organization'}, 'publisher': {'@id': U + '/#organization'}}, ORG], '/og/kuma.jpg', MENU)

# ---------- З якого віку ----------
q, qld = faq([
    ('Чи не стане дитина агресивною?', 'На заняттях багато правил: поклін, команда, стоп. Вдарити можна лише за командою і того, хто готовий. Дисципліна в залі обовʼязкова для всіх.'),
    ('Дитина слабка фізично. Може, спершу підкачати?', 'Не треба. Більшість приходить без підготовки, силу й витривалість набирають на тренуваннях.'),
    ('Чи беруть дівчаток?', 'Так, у ті самі вікові групи. Окремо є сторінка про <a href="/women-karate">карате для дівчат</a>.'),
    ('12 років не пізно?', 'Ні. Старша група займається довше й рухається програмою швидше за малюків. <a href="/teens-12-plus">Карате для підлітків</a>.'),
    ('Коли перший пояс?', 'Зазвичай через 4–6 місяців регулярних тренувань. Що здають, розписано на сторінці <a href="/encyclopedia/poiasy">пояси кіокушинкай</a>.'),
    ('Дитина хоче кинути. Що робити?', 'Спитайте, що саме сталось, і скажіть тренеру. Часто причина проста: новий сусід у парі або складна вправа. Домовтесь дійти до найближчого іспиту, а тоді вирішувати.')])
b = f'''<p class="lead">У групу карате беремо з 4 років. У цьому віці це гра з правилами: рівновага, увага, вміння слухати тренера. Справжня техніка й іспити починаються ближче до школи.</p>
<nav class="toc" aria-label="Зміст"><a href="#vik">Що вміє дитина за віком</a><a href="#hotova">Чи готова дитина</a><a href="#pershe">Перше заняття</a><a href="#tsina">Скільки коштує</a><a href="#pytannia">Питання батьків</a></nav>
<div class="two" style="margin-top:28px"><figure class="ph" style="margin:0"><img src="/kuma/s/img/persha-sekciia-karate-dytyna.webp" alt="Тренер пояснює хлопчику з білим поясом, як тримати стійку, карате для дітей" width="900" height="1125" fetchpriority="high"><figcaption>Перші заняття: стійка, рівновага, увага</figcaption></figure>
<section><h2 id="vik" style="margin-top:0">Що дитина робить на карате в 4, 7 і 12 років</h2><table><thead><tr><th>Вік</th><th>Заняття</th><th>Чого вчиться</th></tr></thead><tbody>
<tr><th scope="row"><a href="/kids-4-7">4–7 років</a></th><td class="t">40 хв</td><td>Координація, рівновага, перші стійки й удари в ігровій формі. Звикає до групи й тренера.</td></tr>
<tr><th scope="row"><a href="/juniors-7-12">7–12 років</a></th><td class="t">1 год</td><td>Техніка, ката, робота в парах, іспити на пояси. Змагання для тих, хто хоче.</td></tr>
<tr><th scope="row"><a href="/teens-12-plus">12+ років</a></th><td class="t">1 год 20 хв</td><td>Спаринги за готовністю, самооборона, силова робота, турніри.</td></tr></tbody></table>
<p style="margin-top:14px">Тривалість подана для залу на Шулявці.</p></section></div>
<section><h2 id="hotova">Як зрозуміти, що дитина готова</h2><ul><li>Лишається без вас на 40 хвилин і не плаче весь цей час.</li><li>Може повторити рух за дорослим.</li><li>Чує «стоп», хай не з першого разу.</li><li>Сама ходить у туалет і каже, коли щось болить.</li></ul><p style="margin-top:14px">Якщо чогось бракує, це не вирок. Прийдіть на пробне й подивіться, як дитина поводиться в залі. Буває, що варто повернутись за пів року.</p></section>
<section class="two"><div><h2 id="pershe">Перше заняття</h2><p style="margin-top:14px">Візьміть спортивний одяг, воду й тапочки. Перед початком сходіть у туалет. Кімоно не потрібне, його купують, коли дитина вирішила лишитись.</p><p>Після заняття спитайте, що сподобалось. На питання «будеш ходити?» малюк у перший день відповідає про настрій, а не про карате.</p></div>
<div><h2 id="tsina">Скільки коштує карате для дитини</h2><p style="margin-top:14px">Перше тренування безкоштовне. Далі абонемент: 2500 грн на місяць на <a href="/karate-shuliavka">Шулявці</a>, 2300 грн на <a href="/karate-syrets">Сирці</a>.</p><p>Кімоно від 1710 грн, пояс 260 грн, <a href="/merch">усі розміри й ціни</a>. Для спарингів згодом знадобиться захист.</p></div></section>{q}'''
out['/encyclopedia/z-iakoho-viku'] = page('/encyclopedia/z-iakoho-viku', 'З якого віку віддавати дитину на карате | Black Bear Dojo', 'З якого віку на карате: що дитина вміє в 4, 7 і 12 років, як зрозуміти, що готова, що взяти на перше заняття, скільки коштує секція в Києві.', 'З якого віку віддавати дитину на карате', b,
    [('/', 'Клуб карате'), ('/encyclopedia', 'Енциклопедія'), ('/encyclopedia/z-iakoho-viku', 'Батькам')],
    [{'@type': 'Article', 'headline': 'З якого віку віддавати дитину на карате', 'image': U + '/kuma/s/img/persha-sekciia-karate-dytyna.webp', 'datePublished': '2026-12-28', 'inLanguage': 'uk', 'url': U + '/encyclopedia/z-iakoho-viku', 'author': {'@id': U + '/#organization'}, 'publisher': {'@id': U + '/#organization'}}, qld, ORG], '/og/kids.jpg', MENU)

# ---------- Кіокушинкай Київ ----------
q, qld = faq([
    ('Скільки коштує кіокушинкай карате в Києві?', 'У нас 2500 грн на місяць на Шулявці й 2300 грн на Сирці. Перше дитяче тренування безкоштовне.'),
    ('Кіокушинкай це боляче?', 'Новачки не бʼються в повну силу. Спершу стійки, удари в повітря й по лапах, потім робота в парах. Спаринги починають у захисті й за готовністю.'),
    ('Чим кіокушин відрізняється від шинкіокушинкай?', 'Корінь один, школа Масутацу Оями. Після 1994 року організація розділилась, і шинкіокушинкай це одна з гілок, міжнародна федерація WKO. Наш клуб тренує за її програмою.'),
    ('Чи бувають змагання зараз?', 'Бувають, але рідше. Між турнірами проводимо <a href="/shin-gi">спаринг-дні SHIN GI</a> у залі-сховищі, вони відкриті й для інших клубів.'),
    ('Де подивитись правила й терміни?', '<a href="/encyclopedia/pravyla-kumite">Правила куміте з фото</a>, <a href="/encyclopedia/terminy">словник термінів</a>, <a href="/encyclopedia/poiasy">пояси й нормативи</a>.')], 'Часті питання')
b = f"""<p class="lead">Black Bear Dojo це клуб кіокушинкай карате на правому березі Києва. Працюємо з 2015 року, два зали: Шулявка й Сирець. Тренуємо дітей з 4 років, підлітків і дорослих.</p>
<p class="go"><a class="b r" href="/#contact">Записатись на пробне</a><a class="b" href="tel:+380954756500">095 475 65 00</a></p>
<figure class="ph"><img src="/kuma/s/img/kiokushynkai-karate-kyiv.webp" alt="Клуб кіокушинкай карате Black Bear Dojo, Київ: діти й дорослі в білих доґі, спільне фото" width="1200" height="702" fetchpriority="high"><figcaption>Клуб Black Bear Dojo, діти й дорослі</figcaption></figure>
<section><h2 id="shcho">Що таке кіокушинкай</h2><p style="margin-top:14px">Це повноконтактне карате, його створив Масутацу Ояма. У поєдинку бʼють по-справжньому: руками й ногами в корпус, ногами по стегнах і в голову. Рукою в голову не можна. Тому тут багато працюють над силою, витривалістю й набивкою, а техніку перевіряють у спарингу.</p><p>Кандзі 極真 читають «кіокушин», «межа істини». Докладніше про історію: <a href="/encyclopedia">кіокушинкай карате</a>.</p></section>
<section><h2 id="riznytsia">Чим відрізняється від інших стилів карате</h2><table><thead><tr><th></th><th>Кіокушинкай</th><th>Спортивне карате (WKF)</th></tr></thead><tbody>
<tr><th scope="row">Контакт</th><td>Повний</td><td>Дозований, удар зупиняють</td></tr><tr><th scope="row">Бій</th><td>Безперервний, рішення за шкодою й активністю</td><td>На очки за чисті влучання</td></tr><tr><th scope="row">Рука в голову</th><td>Заборонена</td><td>Дозволена з контролем</td></tr><tr><th scope="row">Захист у дітей</th><td>Шолом, накладки, щитки, протектор</td><td>Накладки, щитки, захист корпуса</td></tr></tbody></table></section>
<section><h2 id="zaly">Зали, групи, ціни</h2><table><thead><tr><th>Зал</th><th>Групи</th><th>Місяць</th></tr></thead><tbody>
<tr><th scope="row"><a href="/karate-shuliavka">Шулявка</a></th><td>4–7, 7–12, 12+ років, дорослі новачки</td><td class="t">2500 грн</td></tr><tr><th scope="row"><a href="/karate-syrets">Сирець</a></th><td>4–6, 7–9, 10+ років</td><td class="t">2300 грн</td></tr></tbody></table>
<p style="margin-top:14px">Дорослим: <a href="/karate-dlia-doroslykh">карате для дорослих</a>. Дівчатам: <a href="/women-karate">карате для дівчат і жінок</a>.</p></section>
<section class="two"><div><h2 id="trenery">Тренери</h2><p style="margin-top:14px"><b><a href="/trener-ihor-kotliarevskyi">Ігор Котляревський</a></b>, 3 дан, майстер спорту України, чемпіон України, призер чемпіонатів Європи. Засновник клубу, 27 років у карате.</p><p><b><a href="/trener-oleh-kramarenko">Олег Крамаренко</a></b>, 1 дан, чемпіон України та Європи. Веде зал на Сирці.</p><p><b><a href="/trenerka-yeva-breslavets">Єва Бреславець</a></b>, 1 дан, призерка чемпіонату Європи 2026, чемпіонка України. Веде заняття у British International School Ukraine.</p></div>
<div><h2 id="poias">Пояси</h2><p style="margin-top:14px">Від білого до чорного десять учнівських сходинок: помаранчевий, синій, жовтий, зелений, коричневий, кожен ще й зі смужкою. Перший іспит зазвичай через 4–6 місяців. <a href="/encyclopedia/poiasy">Що здають на кожен пояс</a>.</p></div></section>{q}"""
out['/kiokushynkai-karate-kyiv'] = page('/kiokushynkai-karate-kyiv', 'Кіокушинкай карате Київ: клуб, зали, ціни | Black Bear Dojo', 'Кіокушинкай карате в Києві, клуб Black Bear Dojo: зали на Шулявці й Сирці, діти з 4 років, дорослі, тренер 3 дан. Чим відрізняється стиль, ціни, розклад.', 'Кіокушинкай карате в Києві', b,
    [('/', 'Клуб карате'), ('/kiokushynkai-karate-kyiv', 'Кіокушинкай')], [ORG, qld], '/og/default.jpg', CLUB)

# ---------- Дорослі ----------
q, qld = faq([
    ('Мені 35. Не пізно?', 'Ні. У групу новачків приходять саме з нуля. Навантаження починають із малого, розтяжку й силу набирають на заняттях.'),
    ('Чи треба бути у формі?', 'Не треба. Якщо є травми чи хвороби, спершу спитайте лікаря й скажіть тренеру до заняття.'),
    ('Чи обовʼязкові спаринги?', 'Ні. Багатьом дорослим досить техніки, лап і фізичної роботи. Спаринги для тих, хто сам хоче, у захисті.'),
    ('Що взяти на перше заняття?', 'Спортивний одяг, воду, тапочки. <a href="/merch">Кімоно</a> згодом.'),
    ('Група чи персонально?', 'Група дешевша й веселіша. Персонально швидше, якщо є ціль, особливий графік або стара травма. <a href="/personal-training">Персональні тренування</a>.')], 'Часті питання')
b = f"""<p class="lead">Карате з нуля для дорослих у залі на Шулявці. Є група новачків і персональні тренування. Стиль кіокушинкай, тренер Ігор Котляревський, 3 дан.</p>
<p class="go"><a class="b r" href="tel:+380954756500">095 475 65 00</a><a class="b" href="https://t.me/ihorkot" rel="noopener">Написати в Telegram</a></p>
<figure class="ph"><img src="/kuma/s/img/karate-dlia-doroslykh-kyiv.webp" alt="Карате для дорослих у Києві: тренер Ігор Котляревський з ученицями, сині, чорні й жовтий пояси" width="1200" height="801" fetchpriority="high"><figcaption>Ігор Котляревський з ученицями клубу</figcaption></figure>
<section><h2 id="grupa">Група для дорослих новачків</h2><table><thead><tr><th>Де</th><th>Дні</th><th>Час</th></tr></thead><tbody><tr><th scope="row">Шулявка, вул. Сімʼї Бродських, 31/33</th><td class="d">Вт, Чт</td><td class="t">19:00–20:00</td></tr></tbody></table><p style="margin-top:14px">Ціну й вільні місця скаже Ігор телефоном. Як доїхати: <a href="/karate-shuliavka">карате на Шулявці</a>.</p></section>
<section><h2 id="zaniattia">Що буде на занятті</h2><ul><li>Розминка й суглоби: плечі, коліна, таз.</li><li>Базова техніка: стійка, прямий удар, блок, удар ногою.</li><li>Лапи або мішок. Тут зазвичай і виходить стрес після роботи.</li><li>Робота в парі без сили, на дистанцію й час.</li><li>Прес, спина, розтяжка.</li></ul></section>
<section class="two"><div><h2 id="navishcho">Навіщо дорослі йдуть на карате</h2><p style="margin-top:14px">Хтось хоче форму без нудного залу, хтось уміти захистити себе. Дехто спершу приводить дитину, а тоді записується й сам. Для пояса чи просто для себе, вирішуєте ви.</p></div>
<div><h2 id="samooborona">Карате і самооборона</h2><p style="margin-top:14px">Кіокушинкай привчає не гальмувати під ударом, бо контакт справжній. Для вулиці цього мало: найкращий захист там дистанція й ноги. Про це теж говоримо на заняттях. Дівчатам і жінкам: <a href="/women-karate">окрема сторінка</a>.</p></div></section>{q}"""
out['/karate-dlia-doroslykh'] = page('/karate-dlia-doroslykh', 'Карате для дорослих Київ: з нуля, Шулявка | Black Bear Dojo', 'Карате для дорослих у Києві з нуля: група новачків Вт і Чт 19:00, персональні тренування. Кіокушинкай, тренер 3 дан, зал біля метро Шулявська.', 'Карате для дорослих у Києві', b,
    [('/', 'Клуб карате'), ('/karate-dlia-doroslykh', 'Дорослі')], [ORG, qld], '/og/personal.jpg', CLUB)

# ---------- Куди віддати дитину ----------
q, qld = faq([
    ('Куди віддати дитину в 4 роки?', 'Туди, де ще граються: басейн, гімнастика, танці, ігрова група карате. Головне, щоб заняття тривало до 45 хвилин і тренер працював саме з малюками.'),
    ('А в 5–6 років?', 'Уже можна секцію з правилами: єдиноборства, футбол, гімнастика. Дитина тримає увагу довше й чує команду.'),
    ('Дитина активна, не всидить. Що їй підійде?', 'Секція, де активність у правилах. На карате бити можна, але за командою і в лапу, тож енергія йде в діло.'),
    ('Дитина тиха, боїться нових людей.', 'Візьміть маленьку групу й спокійного тренера. Перші заняття хай просто дивиться й повторює.'),
    ('Скільки коштує секція для дитини в Києві?', 'Різниться від клубу до клубу. У нас 2500 грн на місяць на Шулявці й 2300 грн на Сирці, перше заняття безкоштовне.'),
    ('Скільки секцій одночасно?', 'До школи досить однієї-двох. Якщо дитина приходить додому зла й сонна, приберіть одну.')])
b = f"""<p class="lead">Коротка підказка для батьків: що підходить дитині в 4, 5–6 і 7–12 років, як перевірити секцію за одне заняття і скільки це коштує. Ми клуб карате, тож у кінці розкажемо й про себе.</p>
<nav class="toc" aria-label="Зміст"><a href="#vik">За віком</a><a href="#harakter">За характером</a><a href="#perevirka">Як перевірити секцію</a><a href="#my">Секція карате</a><a href="#pytannia">Питання</a></nav>
<div class="two" style="margin-top:28px"><figure class="ph" style="margin:0"><img src="/kuma/s/img/sportyvna-sektsiia-dlia-dytyny-kyiv.webp" alt="Хлопчик у білому кімоно сидить на шпагаті, спортивна секція для дітей у Києві" width="1100" height="734" fetchpriority="high"><figcaption>Гнучкість приходить на заняттях, до секції її не треба</figcaption></figure>
<section><h2 id="vik" style="margin-top:0">Куди віддати дитину за віком</h2><table><thead><tr><th>Вік</th><th>Що шукати</th></tr></thead><tbody><tr><th scope="row">4 роки</th><td>Гра, рівновага, увага. Плавання, гімнастика, танці, <a href="/kids-4-7">карате 4–7</a>.</td></tr><tr><th scope="row">5–6 років</th><td>Прості правила, перші команди. Єдиноборства, футбол, гімнастика.</td></tr><tr><th scope="row">7–12 років</th><td>Техніка й результат. <a href="/juniors-7-12">Карате 7–12</a>, плавання, командні ігри.</td></tr><tr><th scope="row">12+ років</th><td>Те, що вибрала сама дитина. <a href="/teens-12-plus">Карате для підлітків</a>, зал, боротьба.</td></tr></tbody></table></section></div>
<section><h2 id="harakter">Яку секцію вибрати за характером</h2><dl><div><dt>Любить бути в команді</dt><dd>Футбол, баскетбол, волейбол.</dd></div><div><dt>Любить робити сама</dt><dd>Плавання, гімнастика, єдиноборства. Суперник тут учорашній ти.</dd></div><div><dt>Багато енергії, часто штовхається</dt><dd>Єдиноборства з чіткими правилами: карате, дзюдо, боротьба.</dd></div><div><dt>Соромиться, не вміє відмовити</dt><dd>Єдиноборства або театральний гурток. Голос і постава змінюються першими.</dd></div></dl></section>
<section><h2 id="perevirka">Як перевірити секцію за одне заняття</h2><ul><li>Чи знає тренер дітей на імʼя.</li><li>Що він робить, коли хтось плаче або заважає.</li><li>Скільки часу діти стоять у черзі, а скільки рухаються.</li><li>Де ховаються під час тривоги і чи триває заняття далі.</li><li>Чи далеко їхати. Секція за годину дороги рідко живе довше сезону.</li><li>Чи можна прийти на пробне, а не платити за місяць наперед.</li></ul></section>
<section><h2 id="my">Секція карате для дітей у Києві</h2><p style="margin-top:14px">Black Bear Dojo приймає дітей з 4 років. Два зали на правому березі: Соломʼянський район, <a href="/karate-shuliavka">Шулявка</a>, і Подільський район, <a href="/karate-syrets">Сирець</a>. Перше тренування безкоштовне, кімоно на нього не потрібне.</p><p>Докладніше про вік і готовність: <a href="/encyclopedia/z-iakoho-viku">з якого віку віддавати дитину на карате</a>.</p><p class="go"><a class="b r" href="/#contact">Записати дитину на пробне</a><a class="b" href="tel:+380954756500">095 475 65 00</a></p></section>{q}"""
out['/sektsiia-dlia-dytyny'] = page('/sektsiia-dlia-dytyny', 'Спортивна секція для дитини в Києві: куди віддати', 'Куди віддати дитину в 4, 5–6 і 7–12 років: спортивні секції в Києві за віком і характером, як перевірити секцію, ціни. Соломʼянський район, Сирець.', 'Куди віддати дитину: спортивна секція в Києві', b,
    [('/', 'Клуб карате'), ('/sektsiia-dlia-dytyny', 'Секція для дитини')], [{'@type': 'Article', 'headline': 'Куди віддати дитину: спортивна секція в Києві', 'image': U + '/kuma/s/img/sportyvna-sektsiia-dlia-dytyny-kyiv.webp', 'datePublished': '2026-12-28', 'inLanguage': 'uk', 'url': U + '/sektsiia-dlia-dytyny', 'author': {'@id': U + '/#organization'}, 'publisher': {'@id': U + '/#organization'}}, qld, ORG], '/og/kids.jpg', CLUB)

for p, h in out.items():
    open(f"{S}/{p.split('/')[-1]}.html", 'w').write(h); print(p, len(h))
# спільне меню й посилання на зали у старих довідниках
for n in ('terminy', 'poiasy', 'tekhnika', 'pravyla-kumite'):
    f = f'{S}/{n}.html'; s = open(f).read()
    s = re.sub(r'(<nav aria-label="Розділи">).*?(</nav>)', lambda m: m[1] + menu(MENU, '/encyclopedia/' + n) + m[2], s, 1)
    s = re.sub(r'<section class="cta">.*?</section>', lambda m: CTA.replace('</div></section>', '</div>\n<p>Відповіді для батьків: <a href="/encyclopedia/z-iakoho-viku">з якого віку на карате</a>, <a href="/kids-4-7">карате 4–7 років</a>, <a href="/juniors-7-12">карате 7–12 років</a>, <a href="/teens-12-plus">карате для підлітків</a>.</p></section>'), s, 1, re.S)
    s = re.sub(r'<footer class="w">.*?</footer>', lambda m: FOOT, s, 1, re.S)
    open(f, 'w').write(s)
