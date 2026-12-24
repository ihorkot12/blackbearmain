import os
from fontTools import subset
t=open('index.html').read()+open('build_site.py').read()
need={ord(c) for c in t if ord(c)>126}|set(range(0x20,0x7f))|set(range(0x410,0x450))|{ord(c) for c in 'іїєґІЇЄҐʼ’«»–押忍'}
N=os.environ.get('FONTS','t/node_modules')
def cut(src,out,u):
    o=subset.Options();o.flavor='woff2';o.layout_features=['kern','liga','mark','mkmk','ccmp','locl'];f=subset.load_font(src,o);S=subset.Subsetter(o)
    have=u&set(f.getBestCmap());S.populate(unicodes=have);S.subset(f);subset.save_font(f,out,o);print(out,len(have),os.path.getsize(out));return have
for n in('oswald','inter'):
    for s,k in(('cyrillic','cyr'),('latin','lat')):cut(f'{N}/@fontsource-variable/{n}/files/{n}-{s}-wght-normal.woff2',f'{n}-{k}.woff2',need)
u={c for c in need if c>=0x3000}
have=cut(f'{N}/@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-700-normal.woff2','kj.woff2',u);print('kj missing',[chr(c) for c in u-have])
