import sys,glob,os
from PIL import Image
src,dst=sys.argv[1:3]; box=tuple(map(int,sys.argv[3].split(','))); os.makedirs(dst,exist_ok=True); t=0
for f in sorted(glob.glob(src+'/*.png')):
    i=Image.open(f).crop(box); o=f'{dst}/{int(os.path.basename(f)[:3]):02d}.webp'; i.save(o,quality=80,alpha_quality=85,method=5); t+=os.path.getsize(o)
print(len(os.listdir(dst)),t//1024,'KB')
