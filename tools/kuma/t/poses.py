# малює лист поз Куми для карток: poses.webp, 6x8 по 200 px
async def go(pg):
    import base64,io
    from PIL import Image
    await pg.set_viewport_size({'width':420,'height':1000})
    await pg.add_style_tag(content=".stage{height:420px!important;width:420px!important}.belts{display:none!important}")
    await pg.evaluate("location.hash='gra';document.documentElement.dataset.s='gra';window.__k.setB(0);for(const q of['floorG','pet','room'])window.__k[q].visible=false;window.__k.W.background=null;document.querySelector('#stage').classList.remove('ph');window.__k.star.scale.set(0,0,0);window.__k.star.material.opacity=0;window.__k.star.material.visible=false")
    n=await pg.evaluate("window.__k.PS.length");W=Image.new('RGBA',(1200,1600))
    AZ={'jun':8,'kiba':22,'zenkutsu':58,'kokutsu':58,'maeC':62,'maeJ':62,'kin':58,'hizaG':58,'hizaM':58,'mwC':40,'mwG':40,'yoC':8,'usC':66,'neko':58,'smu':58,'keM':66,'keS':30,'keU':30,'keY':8,'mgb':46,'ttO':55,'rei':62,'push':62,'plank':62,'seiza':42,'mokuso':35,'oiC':52,'gyC':52,'moroteC':46,'ago':50,'tate':50,'shita':52}
    PEAK={'rei':1.25,'osu':.7,'win':.42,'push':.62,'plank':1}
    for i in range(n):
        a=await pg.evaluate("i=>window.__k.PS[i]",i)
        d=await pg.evaluate("""([a,az,pk])=>{const k=window.__k;k.play(a,{loop:true});const s=k.A[a];let t=0;const h=s.findIndex(f=>f[2]);if(pk)t=pk;else if(h>0){for(let j=0;j<=h;j++)t+=s[j][0];t+=.02}else for(let j=0;j<Math.min(3,s.length);j++)t+=s[j][0];for(let q=0;q<60;q++)k.tick(t/60);k.setAz(az*Math.PI/180);const low=['push','plank','seiza','mokuso'].includes(a),kick=/^(mae|mw|yo|us)/.test(a);k.draw();k.cam.clearViewOffset();k.cam.aspect=1;k.cam.zoom=1;k.cam.updateProjectionMatrix();k.draw();const c=document.querySelector('#view'),o=document.createElement('canvas');o.width=o.height=c.height;const g=o.getContext('2d');g.imageSmoothingQuality='high';const off=low?.03:.0;g.drawImage(c,0,0);k.cam.zoom=1;return o.toDataURL()}""",[a,AZ.get(a,24),PEAK.get(a,0)])
        im=Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGBA');x0,y0,x1,y1=im.getchannel('A').point(lambda v:255*(v>40)).getbbox()
        s=max(x1-x0,y1-y0);cx=(x0+x1)/2;s*=1.12;im=im.crop((int(cx-s/2),int(y1+s*.05-s),int(cx+s/2),int(y1+s*.05))).resize((200,200),Image.LANCZOS);W.paste(im,((i%6)*200,(i//6)*200))
    # фото там, де є; решта 3D на тлі залу
    import os
    from PIL import ImageEnhance,ImageFilter
    PS=await pg.evaluate("window.__k.PS");bg=Image.open(R+'/img/hall.webp').convert('RGB').crop((330,60,1080,810)).resize((200,200),Image.LANCZOS);bg=ImageEnhance.Brightness(bg.filter(ImageFilter.GaussianBlur(3))).enhance(.75);O=Image.new('RGB',W.size)
    for i,a in enumerate(PS):
        x,y=(i%6)*200,(i//6)*200;f=f"{R}/img/t-{ {'yoi':'fudo','osu':'fudo','mgb':'gedan'}.get(a,a)}.webp"
        if os.path.exists(f):x0={'keY':70,'keM':20,'maeC':170,'jun':130,'oiC':60,'kokutsu':30,'zenkutsu':10}.get(a,0);im=Image.open(f).convert('RGB').crop((x0,24,x0+736,760)).resize((200,200),Image.LANCZOS)
        else:im=bg.convert('RGBA');im.alpha_composite(W.crop((x,y,x+200,y+200)));im=im.convert('RGB')
        O.paste(im,(x,y))
    O.save(R+'/poses.webp',quality=84,method=6);O.save(R+'/t/poses.jpg')
