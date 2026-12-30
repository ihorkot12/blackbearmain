# полотна принтів: 3 px/мм, центр по x, верх z=.78, низ z=-.10
from PIL import Image
import numpy as np
from scipy import ndimage as nd
K=3000; W=int(.72*K); H=int(.88*K); Z1=.78
t=Image.open('/tmp/g2/tflat.png').convert('RGB'); m=.72/653
def canvas(): return Image.new('RGBA',(W,H),(0,0,0,0))
def put(c,im,x,z,w=None,h=None):
    k=(w*K/im.width) if w else h*K/im.height; i=im.resize((max(1,int(im.width*k)),max(1,int(im.height*k))),Image.LANCZOS); c.alpha_composite(i,(int(W/2+x*K-i.width/2),int((Z1-z)*K-i.height/2)))
def stripes(c,cx,x0,x1,y0,y1,bottom):
    im=t.crop((x0,y0,x1,y1)); a=np.array(im).astype(float)
    # праворуч за краєм тканини продовжуємо мазок уздовж його нахилу
    E=[]
    for r in range(a.shape[0]):
        g=(a[r].min(1)>150)&((a[r].max(1)-a[r].min(1))<30); i=int(np.argmax(g)) if g.any() else a.shape[1]; E.append(max(4,i-4))
    a0=a.copy(); H0=a.shape[0]
    for r in range(H0):
        for x in range(E[r],a.shape[1]):
            n=x-E[r]; rr=r
            for _ in range(40):
                q=min(H0-1,rr+1); n-=1/1.25; rr=q
                if n<=0 or E[q]>=x-0: break
            rr=min(H0-1,r+int((x-E[r])*1.25)); a[r,x]=a0[rr,min(E[rr]-1,x)]
    im=Image.fromarray(a.astype('uint8')).resize((int((x1-x0)*m*K),int((y1-y0)*m*K)),Image.LANCZOS); a=np.array(im).astype(float)
    bg=(a.min(2)>85)&(np.ptp(a,axis=2)<16); bg=nd.binary_dilation(nd.binary_opening(bg,iterations=6),iterations=9)
    L=a.max(2); s=a[...,0]-np.maximum(a[...,1],a[...,2]); al=np.clip((np.maximum(L-46,s-20))/46,0,1); al=al*al*(3-2*al)
    fx=np.clip(np.arange(a.shape[1])/(a.shape[1]*.12),0,1); fy=np.clip(np.arange(a.shape[0])/(a.shape[0]*.06),0,1); al*=fx[None]*fy[:,None]; al[bg]=0
    red=s>40; a[red]=a[red]*1.08; o=Image.fromarray(np.dstack([np.clip(a,0,255),al*255]).astype('uint8'),'RGBA')
    c.alpha_composite(o,(int(W/2+(x0-cx)*m*K),int((Z1-(bottom-y0)*m)*K)))
f=canvas(); stripes(f,345,430,690,440,742,744)
b=canvas(); stripes(b,899.5,960,1245,455,750,752)
A=lambda n:Image.open(f'art/{n}.png')
def px(c,name,x0,y0,k=4):
    i=A(name); c.alpha_composite(i.resize((int(i.width/k*m*K),int(i.height/k*m*K)),Image.LANCZOS),(int(W/2+(x0-899.5)*m*K),int((Z1-(752-y0)*m)*K)))
px(b,'t_team',780,150); px(b,'t_line',800,325)
kyo=A('t_kyo'); px(b,'t_kyo',870,345)
kn=A('kanji'); a=np.array(kn); a[...,:3]=[214,18,24]; put(b,Image.fromarray(a),(901-899.5)*m,(752-612)*m,h=100*m)
f.save('art/tee_f.png'); b.save('art/tee_b.png')
# рукави: праворуч (x<0) ієрогліф і прапор, ліворуч лого клубу
S=int(.20*K); 
def sl(): return Image.new('RGBA',(S,S),(0,0,0,0))
r=sl(); i=kn.resize((int(300*.105*K/834),int(.105*K)),Image.LANCZOS); r.alpha_composite(i,(S//2-i.width//2,int(.012*K)))
fl=Image.new('RGBA',(int(.045*K),int(.030*K)),(0,87,183,255)); fl.paste((255,213,0,255),(0,fl.height//2,fl.width,fl.height)); r.alpha_composite(fl,(S//2-fl.width//2,int(.127*K))); r.save('art/sl_r.png')
lg=A('logo_dark'); l=sl(); q=lg.resize((int(.092*K),int(.092*K*lg.height/lg.width)),Image.LANCZOS); l.alpha_composite(q,((S-q.width)//2,int(.045*K))); l.save('art/sl_l.png')
z=Image.new('RGB',(W*2//3+700,H//3),(16,16,17)); 
for k,c in enumerate((f,b)): i=c.resize((W//3,H//3)); z.paste(i,(k*W//3,0),i)
i=r.resize((300,300)); z.paste(i,(W*2//3,0),i); i=lg.resize((500,359)); z.paste(i,(W*2//3,320),i); z.save('z.jpg')
