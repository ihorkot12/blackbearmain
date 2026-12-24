from fontTools.ttLib import TTFont
from fontTools import subset
t=open('index.html').read()+open('build_site.py').read()
d='t/node_modules/@fontsource/dela-gothic-one/files/dela-gothic-one-%s-400-normal.woff2'
need={ord(c) for c in t if ord(c)>126}|set(range(0x20,0x7f))|set(range(0x410,0x450))|{ord(c) for c in 'іїєґІЇЄҐʼ’«»–押忍'}
for s in('cyrillic','latin','japanese'):
    o=subset.Options();o.flavor='woff2';o.layout_features=['*'];f=subset.load_font(d%s,o);S=subset.Subsetter(o)
    S.populate(unicodes=need&set(f.getBestCmap()));S.subset(f);subset.save_font(f,f'dela-{s}.woff2',o)

o=subset.Options();o.flavor='woff2';p='t/node_modules/@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-700-normal.woff2';f=subset.load_font(p,o);S=subset.Subsetter(o)
u={c for c in need if c>=0x3000}&set(f.getBestCmap());print('kj',len(u),'missing',[chr(c) for c in need if c>=0x3000 and c not in u]);S.populate(unicodes=u);S.subset(f);subset.save_font(f,'kj.woff2',o)
