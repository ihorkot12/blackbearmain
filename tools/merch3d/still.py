import sys,runpy,bpy,json
which=sys.argv[1]; sys.argv=[which]
g=runpy.run_path(which,run_name='x'); from look import *
J={'rtee.py':dict(res=(780,1040),st=dict(h=.80,cz=.33),lens=None,box=(0,100,780,950),L=[('embl',12*6,.45,.24,2.1),('logo',47*6,.54,.27,2.1)],out='futbolka'),
   'rsuit.py':dict(res=(660,1155),st=dict(h=1.70,cz=.855),lens=106,box=(70,10,590,1130),L=[('kihti',0,.5,.2589,2.6),('deviz',180,.5,.3304,2.6)],out='kostium')}[which]
objs=g['objs'] if 'objs' in g else [g['o'],g['col']]
sc=stage(J['res'],16,**J['st'])
if J['lens']: sc.camera.data.lens=J['lens']
W,H=J['res']; x0,y0,x1,y1=J['box']; w,h=x1-x0,y1-y0; K=2.3
sc.render.resolution_x,sc.render.resolution_y=int(W*K),int(H*K); sc.render.use_border=True; sc.render.use_crop_to_border=True
if which=='rsuit.py':
    l=bpy.data.lights.new('in','POINT'); l.energy=1.1; l.shadow_soft_size=.05; q=bpy.data.objects.new('in',l); bpy.context.collection.objects.link(q); q.location=(0,-.01,1.60); objs.append(q)
R={}
for n,a,cx,cy,z in J['L']:
    rw,rh=(480,520) if which=='rtee.py' else (520,520); X0=max(0,x0+cx*w-rw/2); X1=min(W,X0+rw); Y0=max(0,y0+cy*h-rh/2); Y1=min(H,Y0+rh)
    sc.render.border_min_x,sc.render.border_max_x=X0/W,X1/W; sc.render.border_min_y,sc.render.border_max_y=1-Y1/H,1-Y0/H
    shot(sc,objs,a,f'/tmp/w3/still_{J["out"]}_{n}.png'); R[n]=[round(v,4) for v in ((X0-x0)/w,(Y0-y0)/h,(X1-X0)/w,(Y1-Y0)/h)]
print('REG',json.dumps(R))
