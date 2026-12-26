import re,subprocess,os,shutil
G=os.path.dirname(os.path.abspath(__file__));S=os.path.join(G,'..','..','public','kuma');os.makedirs(S,exist_ok=True)
s=open(G+'/index.html').read()
i=s.index('<script type="module">');j=s.index('</script>',i);js=s[i+len('<script type="module">'):j].strip()
js=js.replace("try{T=await import('https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js')}catch(e)","try{T=await import('/kuma/three.min.js')}catch(e)").replace('`v/','`/kuma/v/').replace("tex('patch.png')","tex('/kuma/patch.png')").replace("tex('kanji.png')","tex('/kuma/kanji.png')").replace("KAN='kanji.png'","KAN='/kuma/kanji.png'").replace('`img/','`/kuma/img/').replace('url(img/l-','url(/kuma/img/l-').replace("'img/room","'/kuma/img/room")
js=js.replace("'img/","'/kuma/img/").replace("im('patch.png')","im('/kuma/patch.png')")
assert not re.search(r"['\"`(](img/|v/|patch\.png|kanji\.png)",js),'відносний шлях'
js='/* Кіокушин з Кумою: анімована енциклопедія. Дані поясів: масив B, техніки: X, пози: S і A, словник: D. */\n'+js
used=sorted(set(re.findall(r'\bT\.([A-Z]\w+)',js)))
open(G+'/t/v.js','w').write('export {'+','.join(used)+"} from 'three';")
subprocess.check_call(['npx','--yes','esbuild','v.js','--bundle','--minify','--format=esm','--legal-comments=inline','--outfile='+S+'/three.min.js'],cwd=G+'/t')
open(S+'/app.js','w').write(js+'\n')
for f in('patch.png','kanji.png','oswald-cyr.woff2','oswald-lat.woff2','inter-cyr.woff2','inter-lat.woff2','kj.woff2','poses.webp'):shutil.copy(G+'/'+f,S)
shutil.rmtree(S+'/v',ignore_errors=True);os.makedirs(S+'/v');[shutil.copy(G+f'/g{i}.mp3',S+'/v') for i in range(3)]
shutil.rmtree(S+'/img',ignore_errors=True);shutil.copytree(G+'/img',S+'/img',dirs_exist_ok=True)
T='Енциклопедія карате для дітей: рухи, ката, пояси, Київ'
D='Кума вчить карате: стійки, удари, понад 170 термінів, пояси, правила куміте, завдання щодня. Клуб кіокушинкай у Києві: Шулявка, Сирець, правий берег.'
U='https://shin-karate.kyiv.ua/encyclopedia/kuma'
head=f'''<title>{T}</title>
<meta name="description" content="{D}">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#050505">
<link rel="canonical" href="{U}">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/svg+xml" href="/favicon.svg">
<meta property="og:type" content="website"><meta property="og:locale" content="uk_UA"><meta property="og:site_name" content="Black Bear Dojo">
<meta property="og:url" content="{U}"><meta property="og:title" content="Кіокушин з Кумою"><meta property="og:description" content="{D}">
<meta property="og:image" content="https://shin-karate.kyiv.ua/og/kuma.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/kuma/inter-cyr.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/kuma/oswald-cyr.woff2" as="font" type="font/woff2" crossorigin>
'''
a=s.index('<title>');b=s.index('<style>',a)
kyiv='''
<style>
.kyiv{scroll-margin-top:84px;border-top:1px solid var(--line);padding-block:clamp(48px,7vw,104px);display:grid;gap:clamp(40px,5vw,72px)}.kyiv .lead{color:var(--dim)}
.ages{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid var(--line)}
.ages a{display:grid;gap:10px;align-content:start;color:inherit;text-decoration:none;padding:26px 24px 30px;border-left:1px solid var(--line);position:relative;font-size:15px;line-height:1.55}.ages a:first-child{padding-left:0;border:0}.ages span{color:var(--dim)}.ages svg{width:60px;height:32px;margin-bottom:8px}.ages h3{font-size:23px;transition:color .18s}.ages a::before{content:"";position:absolute;left:0;right:0;top:-1px;height:3px;background:var(--red);transform:scaleX(0);transform-origin:left;transition:transform .4s var(--e)}.ages a:hover::before{transform:none}
.halls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.halls div{background:#111;border:1px solid var(--line);border-radius:var(--r);padding:clamp(22px,3vw,40px);display:grid;gap:8px;justify-items:start;align-content:start}.halls h3{font-size:clamp(26px,2.6vw,36px)}.halls p{color:var(--dim)}.halls .btn{display:inline-flex;align-items:center;text-decoration:none;font-size:16px;min-height:52px;padding-inline:22px}.ct{display:flex!important;flex-wrap:wrap;gap:10px!important;margin-top:16px;background:none!important;border:0!important;padding:0!important}
.kyiv dl{display:grid;gap:0 44px;margin:0;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))}.kyiv dl div{border-top:1px solid var(--line);padding:16px 0 20px}.kyiv dt{font-weight:600;font-size:17px}.kyiv dd{margin:4px 0 0;color:var(--dim)}
.foot{border-top:1px solid var(--line);color:var(--dim);padding-block:22px;display:flex;flex-wrap:wrap;gap:4px 32px;font-size:15px}.foot a{color:inherit;text-decoration:none;display:inline-flex;align-items:center;min-height:46px}.foot a:hover{color:#fff}
.rd{border-top:1px solid var(--line);padding-block:clamp(40px,5vw,72px)}.rd h2{font-size:clamp(26px,3vw,38px);margin-bottom:20px}.rd div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:0 36px}.rd a{display:grid;gap:4px;padding:16px 0 20px;border-top:1px solid var(--line);color:inherit;text-decoration:none}.rd b{font:500 21px/1.3 Oswald,sans-serif;transition:color .18s}.rd a:hover b{color:var(--mark)}.rd span{color:var(--dim);font-size:15px}
@media(max-width:900px){.ages{grid-template-columns:1fr 1fr}.ages a:nth-child(odd){padding-left:0;border-left:0}.ages a:nth-child(n+3){border-top:1px solid var(--line)}}
@media(max-width:560px){.ages{grid-template-columns:1fr}.ages a,.ages a:first-child{padding:20px 0;border:0;border-top:1px solid var(--line);grid-template-columns:60px 1fr;gap:4px 18px}.ages a:first-child{border-top:0}.ages svg{grid-row:1/3;margin-top:4px}.halls{grid-template-columns:1fr}}
</style>
<section class="band kyiv" id="kyiv"><div><h2>Карате для дітей у Києві, правий берег</h2>
<p class="lead" style="margin-top:10px">Усе, що показує Кума, вчимо в залі. Перше дитяче тренування безкоштовне, форма на нього не потрібна.</p></div>
<div class="halls"><div><h3>Карате на Шулявці</h3><p>Вул. Сімʼї Бродських, 31/33, метро «Шулявська», Соломʼянський район.</p><p>Групи 4–7, 7–12 і 12+ років, дорослі новачки. Тренер Ігор Котляревський, 3 дан.</p><div class="ct"><a class="btn dark" href="tel:+380954756500">Подзвонити 095 475 65 00</a><a class="btn" href="https://t.me/ihorkot" rel="noopener">Написати в Telegram</a></div></div>
<div><h3>Карате на Сирці</h3><p>Вул. Віктора Некрасова, 1-3, Подільський район, біля парку «Сирецький гай».</p><p>Дитячі групи. Тренер Олег Крамаренко, 1 дан.</p><div class="ct"><a class="btn dark" href="tel:+380955680604">Подзвонити 095 568 06 04</a></div></div></div>
<div class="ages">
<a href="/kids-4-7"><svg viewBox="0 0 88 46" aria-hidden="true"><path d="M41 17 25.500 40.500l8.500 4.500L46 20zM47 17l15.500 23.500-8.500 4.500L42 20z" fill="#ff8a1f"/><path d="M40.500 21 29 42M47.500 21 59 42" stroke="#8a4205" stroke-width=".7" opacity=".7"/><path d="M.500 9.500C18 12.500 70 12.500 87.500 9.500v9C70 21.500 18 21.500.500 18.500z" fill="#ff8a1f"/><path d="M.500 12.500c17.500 3 69.500 3 87 0M.500 15.500c17.500 3 69.500 3 87 0" fill="none" stroke="#8a4205" stroke-width=".7" opacity=".6"/><path d="M37 9.500l13.500-2.500 2.500 13-13.500 3z" fill="#ff8a1f" stroke="#8a4205" stroke-width=".8" stroke-linejoin="round"/></svg><h3>Карате для дітей 4–7 років</h3><span>Ігрові тренування: рівновага, увага, перші стійки й удари.</span></a>
<a href="/juniors-7-12"><svg viewBox="0 0 88 46" aria-hidden="true"><path d="M41 17 25.500 40.500l8.500 4.500L46 20zM47 17l15.500 23.500-8.500 4.500L42 20z" fill="#2f74e6"/><path d="M40.500 21 29 42M47.500 21 59 42" stroke="#12356f" stroke-width=".7" opacity=".7"/><path d="M.500 9.500C18 12.500 70 12.500 87.500 9.500v9C70 21.500 18 21.500.500 18.500z" fill="#2f74e6"/><path d="M.500 12.500c17.500 3 69.500 3 87 0M.500 15.500c17.500 3 69.500 3 87 0" fill="none" stroke="#12356f" stroke-width=".7" opacity=".6"/><path d="M37 9.500l13.500-2.500 2.500 13-13.500 3z" fill="#2f74e6" stroke="#12356f" stroke-width=".8" stroke-linejoin="round"/></svg><h3>Карате для дітей 7–12 років</h3><span>Техніка, ката, робота в парах і підготовка до пояса.</span></a>
<a href="/teens-12-plus"><svg viewBox="0 0 88 46" aria-hidden="true"><path d="M41 17 25.500 40.500l8.500 4.500L46 20zM47 17l15.500 23.500-8.500 4.500L42 20z" fill="#1f9a4b"/><path d="M40.500 21 29 42M47.500 21 59 42" stroke="#0b4a22" stroke-width=".7" opacity=".7"/><path d="M.500 9.500C18 12.500 70 12.500 87.500 9.500v9C70 21.500 18 21.500.500 18.500z" fill="#1f9a4b"/><path d="M.500 12.500c17.500 3 69.500 3 87 0M.500 15.500c17.500 3 69.500 3 87 0" fill="none" stroke="#0b4a22" stroke-width=".7" opacity=".6"/><path d="M37 9.500l13.500-2.500 2.500 13-13.500 3z" fill="#1f9a4b" stroke="#0b4a22" stroke-width=".8" stroke-linejoin="round"/></svg><h3>Карате для підлітків 12+</h3><span>Атестації, спаринги, змагання для тих, хто готовий.</span></a>
<a href="/personal-training"><svg viewBox="0 0 88 46" aria-hidden="true"><path d="M41 17 25.500 40.500l8.500 4.500L46 20zM47 17l15.500 23.500-8.500 4.500L42 20z" fill="#2b2b2b"/><path d="M40.500 21 29 42M47.500 21 59 42" stroke="#8a8a8a" stroke-width=".7" opacity=".7"/><path d="M.500 9.500C18 12.500 70 12.500 87.500 9.500v9C70 21.500 18 21.500.500 18.500z" fill="#2b2b2b"/><path d="M.500 12.500c17.500 3 69.500 3 87 0M.500 15.500c17.500 3 69.500 3 87 0" fill="none" stroke="#8a8a8a" stroke-width=".7" opacity=".6"/><path d="M37 9.500l13.500-2.500 2.500 13-13.500 3z" fill="#2b2b2b" stroke="#8a8a8a" stroke-width=".8" stroke-linejoin="round"/></svg><h3>Карате для дорослих</h3><span>Починаємо з нуля, також є персональні тренування.</span></a>
</div>
<div><h3 style="margin-bottom:12px">Звідки зручно їхати</h3>
<dl><div><dt>КПІ</dt><dd>«Політехнічний інститут» і «Шулявська» це сусідні станції.</dd></div>
<div><dt>Лукʼянівка, Виноградар</dt><dd>Подивіться спершу на зал на Некрасова, він з боку Сирця.</dd></div>
<div><dt>ВДНГ, Теремки</dt><dd>Синьою гілкою до «Майдану Незалежності», пересадка на «Хрещатик», далі червоною до «Шулявської».</dd></div></dl></div></section>
<nav class="band rd" aria-label="Читати про карате"><h2>Почитати й роздрукувати</h2><div><a href="/encyclopedia/terminy"><b>Терміни карате</b><span>Словник з перекладом: команди, стійки, удари, рахунок</span></a><a href="/encyclopedia/poiasy"><b>Пояси кіокушинкай</b><span>Кольори, порядок і що здають від 10 до 1 кю</span></a><a href="/encyclopedia/tekhnika"><b>Удари, блоки, стійки</b><span>Техніка з фото й типовими помилками</span></a><a href="/encyclopedia/pravyla-kumite"><b>Правила куміте</b><span>Оцінки, порушення і жести суддів</span></a></div></nav>
<footer class="band foot"><a href="/">Клуб Black Bear Dojo</a><a href="/encyclopedia">Нормативи й історія для дорослих</a><a href="https://instagram.com/karate_kyiv">Instagram @karate_kyiv</a></footer>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Black Bear Dojo","item":"https://shin-karate.kyiv.ua/"},{"@type":"ListItem","position":2,"name":"Енциклопедія","item":"https://shin-karate.kyiv.ua/encyclopedia"},{"@type":"ListItem","position":3,"name":"Кіокушин з Кумою"}]},{"@type":"LearningResource","name":"Кіокушин з Кумою","inLanguage":"uk","learningResourceType":"Енциклопедія","about":"Карате кіокушинкай","isAccessibleForFree":true,"url":"@U@","provider":{"@type":"SportsOrganization","@id":"https://shin-karate.kyiv.ua/#organization","name":"Black Bear Dojo"}}]}</script>
<script>window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)}</script><script defer src="/_vercel/insights/script.js"></script>
'''.replace('@U@',U)
h=s[:a]+head+s[b:i]+kyiv+'<script type="module" src="/kuma/app.js"></script>'+s[j+9:]
h=h.replace('src="patch.png"','src="/kuma/patch.png"').replace('url(oswald-','url(/kuma/oswald-').replace('url(inter-','url(/kuma/inter-').replace('url(kj.','url(/kuma/kj.').replace('url(poses','url(/kuma/poses').replace('url(img/','url(/kuma/img/').replace('src="img/','src="/kuma/img/')
open(S+'/index.html','w').write(h)
# окрема сторінка гри: /gra
GT='Гра «Шлях Куми»: карате-раннер для дітей, безкоштовно';GD='Біжи з ведмедем Кумою нічним Кіото, стрибай, ковзай і бий босів прийомами карате. 10 рівнів, скейти, розбивання дощок. Грати в браузері без встановлення.';GU_='https://shin-karate.kyiv.ua/gra'
g=h.replace('<html lang="uk">','<html lang="uk" data-app="g">',1).replace(T,GT).replace(D,GD).replace(U+'"',GU_+'"').replace('content="Кіокушин з Кумою"','content="Гра «Шлях Куми»"')
assert 'data-app="g"' in g
g=re.sub(r'<h1>.*?</h1>','<h1>Шлях Куми<span id="sub">Біжи, стрибай, бий босів</span></h1>',g,count=1,flags=re.S)
n0=g.index('<nav class="scr"');n1=g.index('</nav>',n0)+6
jp=lambda j:f'<span class="jp" lang="ja" aria-hidden="true">{j}</span>' if j else ''
I=lambda p:f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{p}</svg>'
g=g[:n0]+'<nav class="scr" id="scr" aria-label="Гра">'+''.join(f'<a href="{u}">{I(p)}{jp(j)}<b>{t}</b></a>' for u,p,j,t in(('#run','<circle cx="12" cy="12" r="9.5"/><path d="M10 8l6 4-6 4z"/>','走','Грати'),('#edu','<circle cx="12" cy="12" r="9.5"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.4-1 .8-1 1.700M12 16.500v.2"/>','学','Як грати'),('#tam','<path d="M3 9.500h18v5H3zM12 9.500l-1.500 2.500 2.500.500-1.500 2M6 14.500V20M18 14.500V20"/>','割','Дошки'),('/encyclopedia/kuma','<path d="M12 6.500C10 5 7 4.500 3.500 4.500v13.500c3.500 0 6.500.500 8.500 2 2-1.500 5-2 8.500-2V4.500C17 4.500 14 5 12 6.500zM12 6.500V20"/>','','Навчання')))+'</nav>'+g[n1:]
k0=g.index('<section class="band kyiv"');k1=g.index('</section>',k0)+10;g=g[:k0]+g[k1:]
k0=g.index('<nav class="band rd"');k1=g.index('</nav>',k0)+6;g=g[:k0]+g[k1:]
l0=g.index('<script type="application/ld+json">');l1=g.index('</script>',l0)+9
g=g[:l0]+'<script type="application/ld+json">{"@context":"https://schema.org","@type":"VideoGame","name":"Шлях Куми","url":"'+GU_+'","inLanguage":"uk","description":"'+GD+'","genre":"Раннер","gamePlatform":"Веббраузер","applicationCategory":"Game","operatingSystem":"Any","isAccessibleForFree":true,"publisher":{"@id":"https://shin-karate.kyiv.ua/#organization"}}</script>'+g[l1:]
open(S+'/gra.html','w').write(g);print('gra',len(GT),len(GD))
print(len(T),len(D),{f:os.path.getsize(S+'/'+f) for f in os.listdir(S)})
