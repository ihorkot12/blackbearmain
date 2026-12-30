import sys; sys.path.insert(0,'/tmp/w3'); from lib import *; from cloth import *; from mathutils.bvhtree import BVHTree; import time
from scipy.interpolate import RegularGridInterpolator as RG
bpy.ops.wm.read_factory_settings(use_empty=True)
def root(Fi,x,z,s,y0=.0,iso=.006):
    ys=y0+s*np.arange(0,.2,.0005); k=np.nonzero(Fi(np.column_stack([np.full(len(ys),x),ys,np.full(len(ys),z)]))>iso)[0]; return ys[k[0]] if len(k) else None
def carve2(o,Fi,inside,snap,reg):
    bm=bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if reg(v.co) and inside(v.co)],context='VERTS')
    for _ in range(3): bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.is_boundary and reg(v.co) and len(v.link_faces)<=1],context='VERTS')
    B=[v for v in bm.verts if v.is_boundary and reg(v.co)]
    for v in B:
        p=snap(v.co)
        if p is not None: v.co=Vector(p)
    near=set(B)
    for k in range(4):
        ring=set(e.other_vert(v) for v in near for e in v.link_edges)-near; near|=ring
        for _ in range(4): bmesh.ops.smooth_vert(bm,verts=[v for v in ring if not v.is_boundary],factor=.4,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bm.to_mesh(o.data); bm.free(); o.data.update()
# ---------- худі
S=.006; ax,P=grid((-.46,-.24,.78),(.46,.24,1.86),S); Pa=[np.abs(P[0]),P[1],P[2]]
R=smooth_rows([(.80,.176,.132,.0),(.90,.178,.133,.0),(1.02,.172,.126,-.002),(1.16,.182,.130,-.004),(1.29,.198,.136,-.002),(1.39,.188,.124,.004),(1.46,.14,.095,.012),(1.51,.10,.08,.018)])
t=tube(P,R,2.3)
SH=(.192,.010,1.425); EL=(.262,.024,1.155); WR=(.292,-.034,.885)
sh=cone(Pa,(.085,.014,1.485),SH,.050,.066); a1=cone(Pa,SH,EL,.070,.056); a2=cone(Pa,EL,WR,.056,.042)
F=smin(smin(t,sh,.06),smin(a1,a2,.03),.035)
hood=np.sqrt((P[0]/.120)**2+((P[1]-.028)/.142)**2+((P[2]-1.592)/.128)**2); hood=(hood-1)*.12
tail=np.sqrt((P[0]/.105)**2+((P[1]-.105)/.085)**2+((P[2]-1.49)/.12)**2); tail=(tail-1)*.09
neck=cone(P,(0,.012,1.46),(0,.018,1.56),.096,.106)
F=smin(F,smin(smin(hood,neck,.05),tail,.05),.035)
Fi=RG(ax,F,bounds_error=False,fill_value=1)
v,f=mc(ax,F,.006,S); o=mesh('hoodie',v,f); remesh(o,24000)
cut(o,(0,0,.872),(0,0,-1),lambda c:abs(c.x)<.25 and c.z<1.05)
d=np.array(WR)-np.array(EL); d/=np.linalg.norm(d); e=np.array(WR)-d*.028
for sx in (1,-1): cut(o,(sx*e[0],e[1],e[2]),(sx*d[0],d[1],d[2]),lambda c:c.x*sx>.205 and c.z<.99)
# отвір капюшона: крапля, гострий низ біля блискавки
zt,zb_=1.688,1.490
def half(z):
    u=np.clip((z-zb_)/(zt-zb_),0,1); return .094*np.sin(np.pi*u**.62)**.62 if 0<u<1 else 0
def ins(c): return c.y<.03 and zb_<c.z<zt and abs(c.x)<half(c.z)
def snp(c):
    zz=np.linspace(zb_+.001,zt-.001,300); hh=np.array([half(q) for q in zz]); sg=1 if c.x>=0 else -1
    i=np.argmin((abs(c.x)-hh)**2+(c.z-zz)**2); y=root(Fi,sg*hh[i],zz[i],-1,.03); return None if y is None else (sg*hh[i],y,zz[i])
carve2(o,Fi,ins,snp,lambda c:c.y<.05 and 1.46<c.z<1.74 and abs(c.x)<.13)
biggest(o); P0=arr(o).copy(); N0=nrm(o).copy(); attr(o,'P0',P0); attr(o,'N0',N0); print('hood verts',len(P0))
_,_,_,bd=topo(o); pins=list(bd); near=np.abs(P0[:,0])
sl=np.full(len(P0),.022); arm=near>.24
sl+=.07*np.clip((1.22-P0[:,2])/.25,0,1)*arm; sl+=.02*np.clip((1.05-P0[:,2])/.15,0,1)*(~arm); sl*=np.where(P0[:,2]>1.47,.35,1)
T=time.time(); Q,_=drape(o,F,ax,S,sl,pins=pins,iso=.002,steps=1000,it=3,g=3.5,mu=.35,kb=.18); print('sim',time.time()-T,np.abs(Q-P0).max(0))
lp=loops(o); info=[(len(l),Q[l].mean(0).round(3).tolist()) for l in lp]; print(info)
def L(fn): return [Q[l] for l in lp if fn(Q[l].mean(0)) and len(l)>20]
hem=L(lambda c:abs(c[0])<.05 and c[2]<1)[0]; band('rib_hem',hem,(0,0,-1),.055,th=.004,scale=.95,round_=.8)
for i,q in enumerate(L(lambda c:abs(c[0])>.2)):
    s=np.sign(q[:,0].mean()); band(f'rib_cuff{i}',q,(s*d[0],d[1],d[2]),.060,th=.0035,scale=.80,round_=.8)
face=L(lambda c:c[2]>1.5)[0]; c=face.mean(0); band('hood_edge',face,lambda q:np.column_stack([-(q[:,0]-c[0])*.6,np.full(len(q),.10),-(q[:,2]-c[2])*.35]),.020,th=.0045,round_=.7)
dg=bpy.context.evaluated_depsgraph_get(); 
def tris(x): x.data.calc_loop_triangles(); return arr(x),np.array([q.vertices for q in x.data.loop_triangles])
va,fa=tris(o); vb,fb=tris(bpy.data.objects['rib_hem']); bvh=BVHTree.FromPolygons(np.vstack([va,vb]).tolist(),np.vstack([fa,fb+len(va)]).tolist())
def srf(x,z,off):
    h=bvh.ray_cast(Vector((x,-.6,z)),Vector((0,1,0))); return (h[0]+Vector((0,-off,0))) if h[0] else None
def ribbon(name,x0,x1,za,zb,off,n=260):
    V=[];Fc=[];U=[]
    for i in range(n+1):
        z=za+(zb-za)*i/n
        p=[srf(x,z,o_) for x,o_ in ((x0,-.002),(x0,off),(x1,off),(x1,-.002))]
        if any(q is None for q in p): p=[q or V[-4+j] for j,q in enumerate(p)]
        y=min(p[1].y,p[2].y); p[1].y=p[2].y=y; V+=p; U+=[(x0,z,0),(x0,z,0),(x1,z,0),(x1,z,0)]
        if i:
            for j in range(3): a=(i-1)*4+j; Fc.append((a,a+1,a+5,a+4))
    m=mesh(name,np.array([tuple(q) for q in V]),np.array(Fc)); attr(m,'uvb',np.array(U)); return m
ribbon('zip_tape',-.011,.011,.822,1.487,.0015); ribbon('zip_teeth',-.0032,.0032,.822,1.483,.0036)
def cord(name,pts,r):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=4; s=c.splines.new('NURBS'); s.points.add(len(pts)-1); s.use_endpoint_u=True; s.order_u=4
    for q,p in zip(s.points,pts): q.co=(*p,1)
    ob=bpy.data.objects.new(name,c); bpy.context.collection.objects.link(ob); return ob
for s,zl in ((-1,1.265),(1,1.285)):
    zz=np.linspace(1.492,zl,26); pts=[srf(s*(.042+.006*np.sin(i*.28)),z,.0045) for i,z in enumerate(zz)]; pts=[p for p in pts if p]; cord(f'cord{s}',pts,.0032); cord(f'tip{s}',[pts[-1]+Vector((0,-.0005,.002)),pts[-1]+Vector((0,-.0005,-.009)),pts[-1]+Vector((0,-.0005,-.020))],.0040)
p=srf(0,1.468,.006); cord('pull',[p,p+Vector((0,-.002,-.012)),p+Vector((0,-.002,-.032))],.0042)
# ---------- джогери
ax2,P=grid((-.30,-.24,-.04),(.30,.24,1.06),S); Pa=[np.abs(P[0]),P[1],P[2]]
R=smooth_rows([(.76,.158,.118,.006),(.84,.166,.124,.008),(.92,.160,.116,.004),(1.02,.155,.110,.0)])
hp=tube(P,R,2.3)
HJ=(.090,.006,.80); KN=(.112,-.012,.47); AN=(.120,.014,.09)
F2=smin(smin(cone(Pa,HJ,KN,.088,.068),cone(Pa,KN,AN,.068,.047),.03),hp,.035)
v,f=mc(ax2,F2,.006,S); q=mesh('pants',v,f); remesh(q,20000)
cut(q,(0,0,.98),(0,0,1)); 
for sx in (1,-1): cut(q,(sx*.12,.0,.088),(0,0,-1),lambda c:c.x*sx>0 and c.z<.3)
biggest(q); P1=arr(q).copy(); attr(q,'P0',P1); attr(q,'N0',nrm(q).copy()); _,_,_,bd=topo(q)
sl=.022+.075*np.clip((.36-P1[:,2])/.25,0,1)+.02*np.exp(-((P1[:,2]-.47)/.07)**2)
T=time.time(); Q,_=drape(q,F2,ax2,S,sl,pins=list(bd),iso=.002,steps=1000,it=3,g=3.5,mu=.35,kb=.18); print('sim2',time.time()-T,np.abs(Q-P1).max(0))
for i,l in enumerate([l for l in loops(q) if Q[l][:,2].mean()<.3 and len(l)>20]): band(f'rib_ank{i}',Q[l],(0,0,-1),.075,th=.0035,scale=.80,round_=.8)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/w3/suit.blend')
