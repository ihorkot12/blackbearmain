import re,subprocess,os,shutil
G=os.path.dirname(os.path.abspath(__file__));S=os.path.join(G,'..','..','public','kuma');os.makedirs(S,exist_ok=True)
s=open(G+'/index.html').read()
i=s.index('<script type="module">');j=s.index('</script>',i);js=s[i+len('<script type="module">'):j].strip()
js=js.replace("try{T=await import('https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js')}catch(e)","try{T=await import('/kuma/three.min.js')}catch(e)").replace("tex('patch.png')","tex('/kuma/patch.png')").replace("tex('kanji.png')","tex('/kuma/kanji.png')").replace("KAN='kanji.png'","KAN='/kuma/kanji.png'").replace('`img/c','`/kuma/img/c').replace('`img/p','`/kuma/img/p')
js='/* Кіокушин з Кумою: анімована енциклопедія. Дані поясів: масив B, техніки: X, пози: S і A, словник: D. */\n'+js
used=sorted(set(re.findall(r'\bT\.([A-Z]\w+)',js)))
open(G+'/t/v.js','w').write('export {'+','.join(used)+"} from 'three';")
subprocess.check_call(['npx','--yes','esbuild','v.js','--bundle','--minify','--format=esm','--legal-comments=inline','--outfile='+S+'/three.min.js'],cwd=G+'/t')
open(S+'/app.js','w').write(js+'\n')
for f in('patch.png','kanji.png','dela-cyrillic.woff2','dela-latin.woff2','dela-japanese.woff2','kj.woff2','poses.webp'):shutil.copy(G+'/'+f,S)
shutil.copytree(G+'/img',S+'/img',dirs_exist_ok=True)
T='Карате для дітей: енциклопедія з Кумою, Київ | BBD';T='Енциклопедія карате для дітей, Київ | Black Bear Dojo'
D='Анімована енциклопедія кіокушинкай: Кума показує стійки, удари, правила куміте, нормативи на пояси. Клуб карате у Києві: Шулявка, Сирець.'
U='https://shin-karate.kyiv.ua/encyclopedia/kuma'
head=f'''<title>{T}</title>
<meta name="description" content="{D}">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#1a1e46">
<link rel="canonical" href="{U}">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/svg+xml" href="/favicon.svg">
<meta property="og:type" content="website"><meta property="og:locale" content="uk_UA"><meta property="og:site_name" content="Black Bear Dojo">
<meta property="og:url" content="{U}"><meta property="og:title" content="Кіокушин з Кумою"><meta property="og:description" content="{D}">
<meta property="og:image" content="https://shin-karate.kyiv.ua/og/kuma.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preload" href="/kuma/dela-cyrillic.woff2" as="font" type="font/woff2" crossorigin>
'''
a=s.index('<title>');b=s.index('<link href="https://fonts.googleapis.com')
kyiv='''
<style>
.kyiv{scroll-margin-top:70px;background:#fff;padding-block:clamp(30px,5vw,68px);display:grid;gap:26px}
.ages{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:18px 14px}
.ages svg{width:96px;height:50px;margin-bottom:4px}.ages a{display:grid;gap:8px;align-content:start;text-decoration:none;font-weight:400;line-height:1.4;padding:20px 18px 22px}.ages h3{font-size:22px}
.halls{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:26px 40px}.halls div{border-top:1px solid var(--edge);padding-top:18px;display:grid;gap:8px;justify-items:start;align-content:start}.halls h3{font-size:28px}.halls .btn{display:inline-flex;align-items:center;text-decoration:none;font-size:18px;margin-top:4px}
.kyiv dl{display:grid;gap:14px 40px;margin:0;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))}.kyiv dt{font-weight:700;font-size:18px}.kyiv dd{margin:0}
.foot{background:var(--ink);color:#fff;padding-block:20px;display:flex;flex-wrap:wrap;gap:4px 28px}.foot a{color:inherit;display:inline-flex;align-items:center;min-height:46px}
</style>
<section class="band kyiv" id="kyiv"><div><h2>Карате в Києві на правому березі</h2>
<p class="lead" style="margin-top:10px">Усе, що показує Кума, вчимо в залі. Перше дитяче тренування безкоштовне.</p></div>
<div class="ages">
<a class="btn" href="/kids-4-7"><svg viewBox="0 0 88 46" aria-hidden="true"><path d="M40 16 26 41l11 4 11-22zM48 16l14 25-11 4-11-22z" fill="#ff8a1f" stroke="#141a3566" stroke-width="1.2" stroke-linejoin="round"/><rect x="1" y="7" width="86" height="13" rx="2.500" fill="#ff8a1f"/><path d="M2 10.300h84M2 13.500h84M2 16.700h84" stroke="#141a35" stroke-width=".8" opacity=".35"/><rect x="34" y="3" width="20" height="20" rx="5.500" fill="#ff8a1f" stroke="#141a3566" stroke-width="1.2"/></svg><h3>Карате для дітей 4–7 років</h3><span>Ігрові тренування: рівновага, увага, перші стійки й удари.</span></a>
<a class="btn" href="/juniors-7-12"><svg viewBox="0 0 88 46" aria-hidden="true"><path d="M40 16 26 41l11 4 11-22zM48 16l14 25-11 4-11-22z" fill="#2f74e6" stroke="#141a3566" stroke-width="1.2" stroke-linejoin="round"/><rect x="1" y="7" width="86" height="13" rx="2.500" fill="#2f74e6"/><path d="M2 10.300h84M2 13.500h84M2 16.700h84" stroke="#141a35" stroke-width=".8" opacity=".35"/><rect x="34" y="3" width="20" height="20" rx="5.500" fill="#2f74e6" stroke="#141a3566" stroke-width="1.2"/></svg><h3>Карате для дітей 7–12 років</h3><span>Техніка, ката, робота в парах і підготовка до пояса.</span></a>
<a class="btn" href="/teens-12-plus"><svg viewBox="0 0 88 46" aria-hidden="true"><path d="M40 16 26 41l11 4 11-22zM48 16l14 25-11 4-11-22z" fill="#1f9a4b" stroke="#141a3566" stroke-width="1.2" stroke-linejoin="round"/><rect x="1" y="7" width="86" height="13" rx="2.500" fill="#1f9a4b"/><path d="M2 10.300h84M2 13.500h84M2 16.700h84" stroke="#141a35" stroke-width=".8" opacity=".35"/><rect x="34" y="3" width="20" height="20" rx="5.500" fill="#1f9a4b" stroke="#141a3566" stroke-width="1.2"/></svg><h3>Карате для підлітків 12+</h3><span>Атестації, спаринги, змагання для тих, хто готовий.</span></a>
<a class="btn" href="/personal-training"><svg viewBox="0 0 88 46" aria-hidden="true"><path d="M40 16 26 41l11 4 11-22zM48 16l14 25-11 4-11-22z" fill="#20242f" stroke="#141a3566" stroke-width="1.2" stroke-linejoin="round"/><rect x="1" y="7" width="86" height="13" rx="2.500" fill="#20242f"/><path d="M2 10.300h84M2 13.500h84M2 16.700h84" stroke="#141a35" stroke-width=".8" opacity=".35"/><rect x="34" y="3" width="20" height="20" rx="5.500" fill="#20242f" stroke="#141a3566" stroke-width="1.2"/></svg><h3>Карате для дорослих</h3><span>Починаємо з нуля, також є персональні тренування.</span></a>
</div>
<div class="halls"><div><h3>Зал на Шулявці</h3><p>Вул. Сімʼї Бродських, 31/33, метро «Шулявська».</p><a class="btn dark" href="tel:+380954756500">Подзвонити 095 475 65 00</a></div>
<div><h3>Зал на Сирці й Відрадному</h3><p>Вул. Віктора Некрасова, 1-3.</p><a class="btn dark" href="tel:+380955680604">Подзвонити 095 568 06 04</a></div></div>
<div><h3 style="margin-bottom:12px">Звідки зручно їхати</h3>
<dl><div><dt>КПІ</dt><dd>«Політехнічний інститут» і «Шулявська» це сусідні станції.</dd></div>
<div><dt>Лукʼянівка, Виноградар</dt><dd>Подивіться спершу на зал на Некрасова, він з боку Сирця.</dd></div>
<div><dt>ВДНГ, Теремки</dt><dd>Синьою гілкою до «Майдану Незалежності», пересадка на «Хрещатик», далі червоною до «Шулявської».</dd></div></dl></div></section>
<footer class="band foot"><a href="/">Клуб Black Bear Dojo</a><a href="/encyclopedia">Нормативи й історія для дорослих</a><a href="https://instagram.com/karate_kyiv">Instagram @karate_kyiv</a></footer>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"LearningResource","name":"Кіокушин з Кумою","inLanguage":"uk","learningResourceType":"Енциклопедія-гра","about":"Карате кіокушинкай","isAccessibleForFree":true,"url":"@U@","provider":{"@type":"SportsOrganization","@id":"https://shin-karate.kyiv.ua/#organization","name":"Black Bear Dojo"}}</script>
<script>window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)}</script><script defer src="/_vercel/insights/script.js"></script>
'''.replace('@U@',U)
h=s[:a]+head+s[b:i]+kyiv+'<script type="module" src="/kuma/app.js"></script>'+s[j+9:]
h=h.replace('src="patch.png"','src="/kuma/patch.png"').replace('url(dela-','url(/kuma/dela-').replace('url(kj.','url(/kuma/kj.').replace('url(poses','url(/kuma/poses')
open(S+'/index.html','w').write(h)
print(len(T),len(D),{f:os.path.getsize(S+'/'+f) for f in os.listdir(S)})
