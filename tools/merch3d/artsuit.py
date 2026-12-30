from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
import glob,numpy as np
for k,n in (('syncopate','latin-700-normal'),('jost','latin-500-normal')):
    f=TTFont(glob.glob(f'fonts/fontsource-{k}*/package/files/{k}-{n}.woff2')[0]); f.flavor=None; f.save(f'fonts/{k}.ttf')
K=2600; X=.80; Z0,Z1=.80,1.56; W,H=int(X*K),int((Z1-Z0)*K)
C=lambda:Image.new('RGBA',(W,H),(0,0,0,0)); A=lambda n:Image.open(f'art/{n}.png').convert('RGBA')
def put(c,im,x,z,w):
    i=im.resize((int(w*K),int(w*K*im.height/im.width)),Image.LANCZOS); c.alpha_composite(i,(int(W/2+x*K-i.width/2),int((Z1-z)*K-i.height/2)))
def spaced(t,font,size,sp,col=(242,242,240,255)):
    f=ImageFont.truetype(f'fonts/{font}.ttf',size); w=sum(f.getlength(c)+sp for c in t)-sp; im=Image.new('RGBA',(int(w)+8,int(size*1.3)),(0,0,0,0)); d=ImageDraw.Draw(im); x=4
    for c in t: d.text((x,0),c,font=f,fill=col); x+=f.getlength(c)+sp
    return im.crop(im.getbbox())
f=C(); put(f,A('claws'),-.121,1.295,.112)
put(f,spaced('TEAM','jost',120,110),.108,1.338,.052); put(f,spaced('BLACK BEAR','syncopate',200,26),.108,1.318,.122)
d=ImageDraw.Draw(f); P=lambda x,z:(W/2+x*K,(Z1-z)*K)
for s in (-1,1):   # кишені: подвійний шов і червона блискавка
    for o in (0,.005): d.line([P(s*(.052+o),1.075),P(s*(.125+o),1.055-o*0),P(s*(.158+o),.95),P(s*(.160+o),.90)],fill=(52,52,56,255),width=3,joint='curve')
    d.line([P(s*.130,1.045),P(s*.156,.962)],fill=(200,20,26,255),width=9)
f.save('art/hd_f.png')
b=C(); put(b,A('back'),0,1.265,.205); put(b,A('motto'),0,1.078,.205); b.save('art/hd_b.png')
S=int(.22*K); s=Image.new('RGBA',(S,S),(0,0,0,0)); k=A('kanji'); h=int(.165*K); k=k.resize((int(300*h/834),h),Image.LANCZOS); s.alpha_composite(k,(S//2-k.width//2,int(.02*K))); s.save('art/hs_r.png')
s=Image.new('RGBA',(S,S),(0,0,0,0)); fl=Image.new('RGBA',(int(.062*K),int(.042*K)),(0,87,183,255)); fl.paste((255,213,0,255),(0,fl.height//2,fl.width,fl.height)); s.alpha_composite(fl,((S-fl.width)//2,int(.075*K))); s.save('art/hs_l.png')
Image.new('RGBA',(16,16),(204,22,28,255)).save('art/red.png')
z=Image.new('RGB',(W,H//2),(16,16,17))
for i,c in enumerate((f,b)): q=c.resize((W//2,H//2)); z.paste(q,(i*W//2,0),q)
z.save('z.jpg')
