import numpy as np, bpy, bmesh, math
from skimage import measure
from mathutils import Vector
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def grid(lo,hi,s):
    ax=[np.arange(l,h+s,s,dtype='f4') for l,h in zip(lo,hi)]
    return ax,np.meshgrid(*ax,indexing='ij')
def cone(P,a,b,ra,rb,sq=None):
    """капсула зі змінним радіусом; sq=(вісь стиску, коеф.)"""
    a,b=np.array(a),np.array(b); d=b-a; L=d@d
    t=np.clip(sum((P[i]-a[i])*d[i] for i in range(3))/L,0,1)
    q=[P[i]-a[i]-t*d[i] for i in range(3)]
    if sq: q[1]=q[1]/sq
    return np.sqrt(q[0]**2+q[1]**2+q[2]**2)-(ra+(rb-ra)*t)
def tube(P,rows,p=2.0,cx=0,cy=None):
    """тулуб: rows=[(z,a,b,cy)]"""
    r=np.array(rows); z=P[2]; f=lambda c:np.interp(z,r[:,0],r[:,c])
    # згладжування рядів
    a,b=f(1),f(2); y0=f(3)
    q=((np.abs((P[0]-cx)/a))**p+(np.abs((P[1]-y0)/b))**p)**(1/p)
    d=(q-1)*np.minimum(a,b); return np.maximum(d,np.maximum(z-r[-1,0],r[0,0]-z))
def smooth_rows(rows,n=60):
    from scipy.interpolate import PchipInterpolator as C
    r=np.array(rows); z=np.linspace(r[0,0],r[-1,0],n)
    return np.column_stack([z]+[C(r[:,0],r[:,i])(z) for i in range(1,r.shape[1])])
def mc(ax,F,iso,s):
    v,f,_,_=measure.marching_cubes(F,iso,spacing=(s,s,s)); v+=[a[0] for a in ax]; return v,f[:,::-1]
def mesh(name,v,f,smooth=True):
    m=bpy.data.meshes.new(name); m.from_pydata(v.tolist(),[],f.tolist()); m.update()
    o=bpy.data.objects.new(name,m); bpy.context.collection.objects.link(o)
    if smooth: m.shade_smooth()
    return o
def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
def remesh(o,faces):
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=2e-4); bmesh.ops.dissolve_degenerate(bm,edges=bm.edges,dist=1e-5); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    print('nonmanifold',sum(not e.is_manifold for e in bm.edges)); bm.to_mesh(o.data); bm.free(); o.data.update()
    active(o)
    for k in range(5):
        try: r=bpy.ops.object.quadriflow_remesh(target_faces=int(faces*(1+.07*k)),use_mesh_symmetry=False,use_preserve_sharp=False,seed=k)
        except RuntimeError as e: r=str(e)
        q=sum(len(p.vertices)==4 for p in o.data.polygons); print('remesh',k,r,q,len(o.data.polygons))
        if q>.9*len(o.data.polygons): break
        bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-3*(k+1)); bmesh.ops.smooth_vert(bm,verts=bm.verts,factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True); bmesh.ops.triangulate(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.data.update()
def cut(o,co,no,mask=None):
    bm=bmesh.new(); bm.from_mesh(o.data)
    F=[f for f in bm.faces if mask is None or mask(f.calc_center_median())]; g=set(F)
    for f in F: g.update(f.verts); g.update(f.edges)
    bmesh.ops.bisect_plane(bm,geom=list(g),plane_co=co,plane_no=no,clear_outer=True)
    bm.to_mesh(o.data); bm.free(); o.data.update()
def biggest(o):
    bm=bmesh.new(); bm.from_mesh(o.data); seen=set(); best=[]
    for _ in range(4):
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if len(v.link_faces)==0 or (v.is_boundary and len(v.link_faces)==1 and len(v.link_edges)==2 and False)],context='VERTS'); bmesh.ops.delete(bm,geom=[e for e in bm.edges if not e.link_faces],context='EDGES')
    for v in bm.verts:
        if v in seen: continue
        st=[v]; seen.add(v); c=[]
        while st:
            x=st.pop(); c.append(x)
            for e in x.link_edges:
                if len(e.link_faces)<2 and len(x.link_faces)>=1 and not any(True for f in e.link_faces): continue
                y=e.other_vert(x)
                if y not in seen: seen.add(y); st.append(y)
        if len(c)>len(best): best=c
    b=set(best); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in b],context='VERTS'); bm.to_mesh(o.data); bm.free(); o.data.update()
def arr(o):
    a=np.empty(len(o.data.vertices)*3,'f4'); o.data.vertices.foreach_get('co',a); return a.reshape(-1,3)
def nrm(o):
    a=np.empty(len(o.data.vertices)*3,'f4'); o.data.vertices.foreach_get('normal',a); return a.reshape(-1,3)
def attr(o,name,v):
    a=o.data.attributes.new(name,'FLOAT_VECTOR','POINT'); a.data.foreach_set('vector',np.asarray(v,'f4').ravel())
def simulate(o,body,frames=60,slack=.03,pin=None,mass=.25,bend=.4,ten=25,grav=1,shrink_vg=None,selfc=True):
    active(body); c=body.modifiers.new('c','COLLISION'); body.collision.thickness_outer=.003; body.collision.cloth_friction=6; body.collision.damping=.5
    active(o); m=o.modifiers.new('cl','CLOTH'); s=m.settings
    s.quality=8; s.mass=mass; s.tension_stiffness=ten; s.compression_stiffness=ten; s.shear_stiffness=5; s.bending_stiffness=bend
    s.tension_damping=8; s.compression_damping=8; s.air_damping=2; s.shrink_min=-slack; s.shrink_max=.06
    if shrink_vg: s.vertex_group_shrink=shrink_vg
    if pin: s.vertex_group_mass=pin; s.pin_stiffness=.6
    s.effector_weights.gravity=grav
    m.collision_settings.distance_min=.003; m.collision_settings.collision_quality=3
    m.collision_settings.use_self_collision=selfc; m.collision_settings.self_distance_min=.003
    sc=bpy.context.scene; sc.frame_start=1; sc.frame_end=frames; m.point_cache.frame_end=frames
    for f in range(1,frames+1): sc.frame_set(f)
    dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg).to_mesh(); a=np.empty(len(e.vertices)*3,'f4'); e.vertices.foreach_get('co',a)
    o.modifiers.remove(m); o.data.vertices.foreach_set('co',a); o.data.update(); return a.reshape(-1,3)
def carve(o,g,contour,region):
    """прибрати вершини, де g<0 у region, край посадити на контур"""
    bm=bmesh.new(); bm.from_mesh(o.data)
    D=[v for v in bm.verts if region(v.co) and g(v.co)<0]; bmesh.ops.delete(bm,geom=D,context='VERTS')
    for _ in range(3):  # зубці з одним ребром
        L=[v for v in bm.verts if v.is_boundary and region(v.co) and len(v.link_faces)==1]; bmesh.ops.delete(bm,geom=L,context='VERTS')
    B=[v for v in bm.verts if v.is_boundary and region(v.co) and abs(g(v.co))<.6]
    for v in B: v.co=Vector(contour(v.co))
    near=set(B)
    for k in range(3):
        ring=set(e.other_vert(v) for v in near for e in v.link_edges)-near; near|=ring
        for _ in range(3): bmesh.ops.smooth_vert(bm,verts=[v for v in ring if not v.is_boundary],factor=.4,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bm.to_mesh(o.data); bm.free(); o.data.update()
def loops(o):
    bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); E={}
    for e in bm.edges:
        if e.is_boundary: a,b=e.verts[0].index,e.verts[1].index; E.setdefault(a,[]).append(b); E.setdefault(b,[]).append(a)
    bm.free(); out=[]; S=set()
    for s in E:
        if s in S: continue
        l=[s]; S.add(s); c=s
        while True:
            n=[x for x in E[c] if x not in S]
            if not n: break
            c=n[0]; S.add(c); l.append(c)
        out.append(l)
    return out
def band(name,pts,axis,h,th=.0035,out=0.,n=160,rings=5,scale=1.,round_=.5):
    """резинка вздовж краю: pts петля, axis куди тягнеться"""
    from scipy.ndimage import gaussian_filter1d as gf
    p=np.asarray(pts,float); w=np.linalg.norm(np.diff(np.vstack([p,p[:1]]),axis=0),axis=1); k=w<4*np.median(w); 
    if not k.all(): print('band gap',np.nonzero(~k)[0],len(p))
    p=np.vstack([p,p[:1]]); s=np.r_[0,np.cumsum(w)]; u=np.linspace(0,s[-1],1200,endpoint=False); q=np.column_stack([np.interp(u,s,p[:,i]) for i in range(3)])
    q=gf(q,12,axis=0,mode='wrap')[::1200//n]; n=len(q); u=np.linspace(0,1,n,endpoint=False)
    c=q.mean(0); A=np.array(axis(q) if callable(axis) else np.tile(axis,(n,1)),float); A/=np.linalg.norm(A,axis=1)[:,None]
    r=q-c; r-=A*(r*A).sum(1)[:,None]; r/=np.linalg.norm(r,axis=1)[:,None]
    V=[];uv=[]
    prof=[]
    for i in range(rings+1): a=i/rings; prof.append((a*h,th*(1+round_*math.sin(math.pi*a))))
    prof+= [(h*(1+.02),0)]
    for i in range(rings,-1,-1): a=i/rings; prof.append((a*h,-th))
    for y,z in prof:
        s=1+(scale-1)*y/h
        V.append(c+(q-c)*s+A*y+r*(z+out)); uv.append(np.column_stack([u*np.linalg.norm(np.diff(np.vstack([q,q[:1]]),axis=0),axis=1).sum(),np.full(n,y),np.zeros(n)]))
    m=len(prof); F=[(j*n+i,j*n+(i+1)%n,((j+1)%m)*n+(i+1)%n,((j+1)%m)*n+i) for j in range(m) for i in range(n)]
    V=np.vstack(V); o=mesh(name,V,np.array(F)); attr(o,'uvb',np.vstack(uv))
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
