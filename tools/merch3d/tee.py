import sys; sys.path.insert(0,'/tmp/w3'); from lib import *
bpy.ops.wm.read_factory_settings(use_empty=True)
S=.005; ax,P=grid((-.40,-.2,-.08),(.40,.2,.82),S)
Pa=[np.abs(P[0]),P[1],P[2]]
R=smooth_rows([(-.05,.172,.112,.0),(.08,.165,.108,.0),(.2,.160,.104,-.002),(.34,.172,.112,-.004),(.46,.183,.118,-.002),(.55,.17,.105,.004),(.62,.13,.08,.012),(.66,.08,.06,.016)])
t=tube(P,R,2.25)
sh=cone(Pa,(.075,.012,.655),(.178,.008,.598),.045,.062)
arm=cone(Pa,(.178,.008,.598),(.300,.004,.41),.066,.060)
neck=cone(Pa,(0,.014,.58),(0,.004,.70),.050,.026)
F=smin(smin(t,sh,.05),arm,.03); 
np.save('teeF.npy',F)
v,f=mc(ax,F,.006,S); o=mesh('tee',v,f); remesh(o,20000)
d=np.array([.300-.178,0,.41-.598]); d/=np.linalg.norm(d); e=np.array([.178,.008,.598])+d*.195
cut(o,(0,0,0),(0,0,-1))
for sx in (1,-1): cut(o,(sx*e[0],e[1],e[2]),(sx*d[0],0,d[2]),lambda c:c.x*sx>.19 and c.z>.3)
from scipy.interpolate import RegularGridInterpolator as RG
Fi=RG(ax,F,bounds_error=False,fill_value=1); A_=.086
top=max(z for z in np.arange(.5,.78,.001) if Fi((A_,.006,z))<.006); zf,zb=.628,.650; print('top',top)
zc=lambda x,y:(zf+(top-zf)*min(1,abs(x)/A_)**2.5) if y<.006 else (zb+(top-zb)*min(1,abs(x)/A_)**3)
bm=bmesh.new(); bm.from_mesh(o.data)
bmesh.ops.delete(bm,geom=[v for v in bm.verts if abs(v.co.x)<A_ and v.co.z>zc(v.co.x,v.co.y)],context='VERTS')
for _ in range(3): bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.is_boundary and v.co.z>.55 and abs(v.co.x)<.13 and len(v.link_faces)<=1],context='VERTS')
B=[v for v in bm.verts if v.is_boundary and v.co.z>.55 and abs(v.co.x)<.13]
for v in B:
    x,y,z=v.co; x=max(-A_,min(A_,x)); z=zc(x,y); s=-1 if y<.006 else 1; ys=.006+s*np.arange(0,.16,.0005)
    k=np.nonzero(Fi(np.column_stack([np.full(len(ys),x),ys,np.full(len(ys),z)]))>.006)[0]; v.co=Vector((x,ys[k[0]] if len(k) else y,z))
near=set(B)
for k in range(4):
    ring=set(e.other_vert(v) for v in near for e in v.link_edges)-near; near|=ring
    for _ in range(4): bmesh.ops.smooth_vert(bm,verts=[v for v in ring if not v.is_boundary],factor=.4,use_axis_x=True,use_axis_y=True,use_axis_z=True)
bm.to_mesh(o.data); bm.free(); o.data.update()
biggest(o); print('quads',sum(len(p.vertices)==4 for p in o.data.polygons),len(o.data.polygons)); P0=arr(o).copy(); N0=nrm(o).copy(); attr(o,'P0',P0); attr(o,'N0',N0); print('verts',len(P0))
from cloth import *
e_,q_,b_,bd=topo(o); pins=[i for i in bd if P0[i,2]>.55 and abs(P0[i,0])<.13]
import time; T=time.time()
sl=np.full(len(P0),.028); sl+=.022*np.clip((.42-P0[:,2])/.2,0,1)
sl*=np.clip((np.hypot(P0[:,0],P0[:,1])*0+np.linalg.norm(P0-np.array([0,0,.66]),axis=1)-.10)/.08,0,1)
Q,_=drape(o,F,ax,S,sl,pins=pins,iso=.002,steps=1400,it=3,kb=.15,g=3.5); print('sim',time.time()-T)

lp=sorted([l for l in loops(o)],key=lambda l:-Q[l][:,2].mean()); print([ (len(l),Q[l].mean(0).round(3).tolist()) for l in lp])
nk=[]
for th in np.linspace(0,2*math.pi,240,endpoint=False):
    x=A_*math.cos(th); s=-1 if math.sin(th)>=0 else 1; z=zc(x,-1 if s<0 else 1); ys=.006+s*np.arange(0,.16,.0005)
    k=np.nonzero(Fi(np.column_stack([np.full(len(ys),x),ys,np.full(len(ys),z)]))>.006)[0]; nk.append((x,ys[k[0]] if len(k) else .006,z))
nk=np.array(nk); c=nk.mean(0)
col=band('collar',nk,lambda q:np.column_stack([-(q[:,0]-c[0])*2.2,-(q[:,1]-c[1])*2.2,np.full(len(q),.16)]),.019,th=.0022)
print('move',np.abs(Q-P0).max(0))
bpy.ops.wm.save_as_mainfile(filepath='/tmp/w3/tee.blend')
