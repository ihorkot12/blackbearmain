async def go(pg):
    import re
    d=await pg.evaluate("Object.fromEntries(['pages','dl','nums','need','nT','nM','sub','kr'].map(i=>[i,document.getElementById(i).innerHTML]))")
    d['pages']=d['pages'].replace(' hidden=""','')
    f=P+'/kuma/index.html';h=open(f).read()
    for k,v in d.items():
        n=len(re.findall(r'(<\w+[^>]*id="%s"[^>]*>)(</)'%k,h));assert n==1,(k,n)
        h=re.sub(r'(<\w+[^>]*id="%s"[^>]*>)(</)'%k,lambda m:m[1]+v+m[2],h)
    open(f,'w').write(h);print('prerendered',len(h))
    # OG
    await pg.set_viewport_size({'width':1200,'height':630})
    await pg.add_style_tag(content=".top,.belts,.panel,.tools,.say,.word,.kyiv,.foot,#up{display:none!important}.stage{height:630px!important}#og{position:fixed;z-index:30;left:64px;top:62px;width:560px;color:#fff;font:400 66px/1.08 Dela,sans-serif}#og p{font:400 30px/1.35 Rubik;margin-top:22px}#og img{width:112px;display:block;margin-bottom:26px}")
    await pg.evaluate("""()=>{const o=document.createElement('div');o.id='og';o.innerHTML='<img src="/kuma/patch.png">Кіокушин з Кумою<p>Анімована енциклопедія карате для дітей</p>';document.body.append(o);const k=window.__k;k.setB(1);k.play('maeJ',{loop:true});k.setAz(1.1);const s=k.A.maeJ;let t=s[0][0]+s[1][0]+s[2][0]+.21;for(let q=0;q<70;q++)k.tick(t/70);k.draw()}""")
    await pg.evaluate("document.querySelector('#stage').style.cssText+=';left:290px;overflow:visible';document.querySelector('#play').style.background='linear-gradient(var(--s1),var(--s2) 34%,var(--s3) 64%,#4a3a52 64%)'")
    await pg.wait_for_timeout(1500);await pg.evaluate("window.__k.draw()");await pg.wait_for_timeout(200)
    await pg.screenshot(path=P+'/og/kuma.jpg',type='jpeg',quality=88)
