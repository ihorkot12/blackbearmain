import sys,asyncio,http.server,threading,functools
from playwright.async_api import async_playwright
import os;R=os.path.abspath(os.path.join(os.path.dirname(__file__),'..'))
P=os.path.abspath(R+'/../../public')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8124),functools.partial(H,directory=P));threading.Thread(target=srv.serve_forever,daemon=True).start()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':1280,'height':860})
        async def rt(r):
            u=r.request.url
            if '/_vercel' in u: await r.fulfill(body='',content_type='text/javascript')
            elif 'three@' in u: await r.fulfill(path=R+'/t/node_modules/three/build/'+u.split('/')[-1],content_type='text/javascript')
            elif '127.0.0.1' in u: await r.continue_()
            elif 'fonts.googleapis' in u: await r.fulfill(body="@font-face{font-family:Rubik;src:url(https://ft.local/rubik-cyrillic-wght-normal.woff2);font-weight:300 900;unicode-range:U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116}@font-face{font-family:Rubik;src:url(https://ft.local/rubik-latin-wght-normal.woff2);font-weight:300 900;unicode-range:U+0000-00FF,U+2000-206F}",content_type='text/css')
            elif 'ft.local' in u: await r.fulfill(path=R+'/t/node_modules/@fontsource-variable/rubik/files/'+u.split('/')[-1],headers={'access-control-allow-origin':'*'},content_type='font/woff2')
            else: await r.abort()
        await pg.route('**/*',rt)
        pg.on('console',lambda m:print('C',m.type,m.text[:300]) if m.type in('error','warning') else None);pg.on('pageerror',lambda e:print('ERR',str(e)[:600]))
        await pg.goto('http://127.0.0.1:8124/kuma/index.html');await pg.wait_for_function('window.__k',timeout=60000);await pg.wait_for_timeout(1500)
        await pg.evaluate('window.__hold=1')
        await (globals()['go'](pg));await b.close()
exec(open(sys.argv[1]).read());asyncio.run(main())
