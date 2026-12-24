async def go(pg):
    await pg.set_viewport_size({'width':390,'height':780})
    print(await pg.evaluate("""async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],k=window.__k,W=ms=>new Promise(r=>setTimeout(r,ms)),out={};const run=n=>{for(let i=0;i<n;i++)k.tick(.05)};
    const nav=async s=>{$(`#scr a[href='#${s}']`).click();await W(450)};
    // усі техніки
    let miss=[],n=0;for(const b of[0,1,2]){k.setB(b);k.setM('tech');for(const i of $$('#deck button').keys()){$$('#deck button')[i].click();n++;if(!k.A[$('#stage').dataset.anim])miss.push(i);const L=$$('#body .three button');for(const j of L.keys()){$$('#body .three button')[j].click();if(!k.A[$('#stage').dataset.anim])miss.push([b,i,j])}}}out.tech=[n,miss.length];
    $('#slow').click();out.slow=$('#slow').getAttribute('aria-pressed');$('#slow').click();$('#oops').click();run(60);
    // рахуй
    $$('#tabs button')[3].click();for(const w of['Ічі','Ні','Сан','Ші','Го','Року','Шічі','Хачі','Ку','Джю'])$$('.five button').find(b=>b.textContent===w).click();out.count=$('.name').textContent;
    // іспит 10 кю
    k.setB(0);$$('#tabs button')[4].click();$('#body .dark').click();const names={};
    for(let q=0;q<8;q++){const a=$('#stage').dataset.anim;const bs=$$('#body .big button');bs[0].click();const g=$('#body .good');names[a]=g?.firstChild.textContent;await W(2950)}out.exam=$('#body .lit').textContent;
    // куміте: усі сцени
    await nav('kumite');let c=0,err=[];for(let t=0;t<5;t++){$$('#tabs button')[t].click();const d=$$('#deck button').length;for(let i=0;i<Math.max(1,d);i++){if(d)$$('#deck button')[i].click();run(170);c++;const v=$('#view');}}out.kumite=c;$$('.sw')[3].click();out.sw=$$('.sw')[3].getAttribute('aria-checked');out.hash1=location.hash;
    // книга
    await nav('knyha');const T=()=>$('#pages article:not([hidden]) h3').textContent;out.book=[T()];$('#bn').click();await W(1100);out.book.push(T());$$('#ch button')[4].click();await W(1100);out.book.push(T());$('#bp').click();await W(1100);out.book.push(T());$('#pages article:not([hidden]) button.card')?.click();await W(500);out.demo=[location.hash,$('#body').innerText.replace(/\\n/g,'|').slice(-60)];
    $$('#body button').find(b=>/Назад/.test(b.textContent))?.click();await W(500);out.back=location.hash;
    // словник
    await nav('slovnyk');$('#q').value='маваши гери';$('#q').dispatchEvent(new Event('input'));out.dict=$$('#dl button:not([hidden]) b').map(b=>b.textContent);history.back();await W(500);out.pop=location.hash;
    await nav('poias');$('.row').click();out.stamp=$('#nP').textContent;window.scrollTo(0,900);await W(300);out.up=$('#up').className;$('#up').click();await W(900);out.y=scrollY;await nav('gra');out.kuma=k.A?1:0;return JSON.stringify(out)}"""))
