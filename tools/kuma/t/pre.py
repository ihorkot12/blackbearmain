async def go(pg):
    import re
    d=await pg.evaluate("Object.fromEntries(['pages','dl','nums','need','nT','nM','kr'].map(i=>[i,document.getElementById(i).innerHTML]))")
    d['pages']=d['pages'].replace(' hidden=""','')
    f=P+'/kuma/index.html';h=open(f).read()
    for k,v in d.items():
        n=len(re.findall(r'(<\w+[^>]*id="%s"[^>]*>)(</)'%k,h));assert n==1,(k,n)
        h=re.sub(r'(<\w+[^>]*id="%s"[^>]*>)(</)'%k,lambda m:m[1]+v+m[2],h)
    open(f,'w').write(h);print('prerendered',len(h))
    # OG: фото Куми в залі, клубні кольори
    await pg.set_viewport_size({'width':1200,'height':630})
    await pg.set_content("""<base href="http://127.0.0.1:8124/kuma/"><style>@font-face{font-family:O;src:url(oswald-cyr.woff2);unicode-range:U+0400-04FF}@font-face{font-family:O;src:url(oswald-lat.woff2);unicode-range:U+0-FF}body{margin:0;width:1200px;height:630px;background:#050505;color:#fff;font:600 74px/1.12 O;position:relative;overflow:hidden}img.k{position:absolute;left:0;top:-20px;width:1200px}i{position:absolute;inset:0;background:linear-gradient(90deg,#05050500 38%,#050505e0 62%)}div{position:absolute;left:660px;top:120px;width:500px}p{font:400 30px/1.35 O;margin:22px 0 0;padding-left:18px;border-left:4px solid #e10109}b img{width:104px;display:block;margin-bottom:28px}</style><img class=k src="img/t-fudo.webp"><i></i><div><b><img src="patch.png"></b>Кіокушин з Кумою<p>Анімована енциклопедія карате для дітей</p></div>""")
    await pg.wait_for_timeout(1200);await pg.evaluate("document.fonts.ready.then(()=>1)")
    await pg.screenshot(path=P+'/og/kuma.jpg',type='jpeg',quality=88)
