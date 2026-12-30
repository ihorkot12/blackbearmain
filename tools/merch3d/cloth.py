import numpy as np, numba as nb
def topo(o):
    """ребра, діагоналі згину, граничні вершини"""
    f=[tuple(p.vertices) for p in o.data.polygons]; E={};B=set()
    for q in f:
        n=len(q)
        for i in range(n):
            a,b=q[i],q[(i+1)%n]; E.setdefault((min(a,b),max(a,b)),[]).append(q)
        if n==4: B.add((min(q[0],q[2]),max(q[0],q[2]),1)); B.add((min(q[1],q[3]),max(q[1],q[3]),1))
    edges=np.array(list(E)); bd=np.array(sorted({v for k,q in E.items() if len(q)==1 for v in k}))
    nb_=[[] for _ in range(len(o.data.vertices))]
    for a,b in edges: nb_[a].append(b); nb_[b].append(a)
    bend=set()
    fs=[set() for _ in nb_]
    for i,q in enumerate(f):
        for v in q: fs[v].add(i)
    for v,n in enumerate(nb_):   # протилежні сусіди через вершину: опір згину
        for i,a in enumerate(n):
            for b in n[i+1:]:
                if not (fs[a]&fs[b]): bend.add((min(a,b),max(a,b)))
    return edges,np.array([x[:2] for x in B]),np.array(list(bend)),bd
@nb.njit(fastmath=True)
def samp(F,o,s,p):
    q=(p-o)/s; n=F.shape
    i=min(max(int(q[0]),0),n[0]-2);j=min(max(int(q[1]),0),n[1]-2);k=min(max(int(q[2]),0),n[2]-2)
    a=min(max(q[0]-i,0.),1.);b=min(max(q[1]-j,0.),1.);c=min(max(q[2]-k,0.),1.)
    c00=F[i,j,k]*(1-a)+F[i+1,j,k]*a;c10=F[i,j+1,k]*(1-a)+F[i+1,j+1,k]*a;c01=F[i,j,k+1]*(1-a)+F[i+1,j,k+1]*a;c11=F[i,j+1,k+1]*(1-a)+F[i+1,j+1,k+1]*a
    return (c00*(1-b)+c10*b)*(1-c)+(c01*(1-b)+c11*b)*c
@nb.njit(fastmath=True)
def solve(X,V,W,C,L,K,mode,F,o,s,iso,steps,it,dt,g,mu,damp,rep):
    n=len(X); m=len(C); P=X.copy(); cell=rep
    for st in range(steps):
        for i in range(n):
            if W[i]>0: V[i,2]-=g*dt; V[i]*=damp; P[i]=X[i]+V[i]*dt
            else: P[i]=X[i]
        for q in range(it):
            for r in range(m):
                c=r if q%2==0 else m-1-r
                a=C[c,0];b=C[c,1]; d=P[a]-P[b]; l=np.sqrt(d[0]*d[0]+d[1]*d[1]+d[2]*d[2])+1e-9; w=W[a]+W[b]
                if w==0: continue
                if mode[c]==1 and l>L[c]: continue      # згин лише штовхає
                k=K[c]*(l-L[c])/l/w
                P[a]-=d*(k*W[a]); P[b]+=d*(k*W[b])
            if q%3==2 or q==it-1:
                for i in range(n):
                    if W[i]==0: continue
                    f=samp(F,o,s,P[i])-iso
                    if f<0:
                        e=s*.5
                        G=np.array([samp(F,o,s,P[i]+np.array([e,0,0]))-samp(F,o,s,P[i]-np.array([e,0,0])),samp(F,o,s,P[i]+np.array([0,e,0]))-samp(F,o,s,P[i]-np.array([0,e,0])),samp(F,o,s,P[i]+np.array([0,0,e]))-samp(F,o,s,P[i]-np.array([0,0,e]))])
                        G/=np.sqrt((G**2).sum())+1e-9; P[i]-=G*f
                        t=P[i]-X[i]; tn=t-G*(t*G).sum(); P[i]-=tn*mu
        # самозіткнення: просторова сітка
        if st%8==0:
            lo=np.array([P[:,0].min(),P[:,1].min(),P[:,2].min()]); dims=((np.array([P[:,0].max(),P[:,1].max(),P[:,2].max()])-lo)/cell).astype(np.int64)+2
            head=np.full(dims[0]*dims[1]*dims[2],-1); nxt=np.full(n,-1); I=np.empty((n,3),np.int64)
            for i in range(n):
                for a in range(3): I[i,a]=int((P[i,a]-lo[a])/cell)
                h=(I[i,0]*dims[1]+I[i,1])*dims[2]+I[i,2]; nxt[i]=head[h]; head[h]=i
            for i in range(n):
                for x in range(max(0,I[i,0]-1),min(dims[0],I[i,0]+2)):
                    for y in range(max(0,I[i,1]-1),min(dims[1],I[i,1]+2)):
                        for z in range(max(0,I[i,2]-1),min(dims[2],I[i,2]+2)):
                            j=head[(x*dims[1]+y)*dims[2]+z]
                            while j>=0:
                                if j>i:
                                    d=P[i]-P[j]; l=np.sqrt((d**2).sum())+1e-9
                                    if l<rep:
                                        w=W[i]+W[j]
                                        if w>0:
                                            k=.5*(rep-l)/l/w; P[i]+=d*(k*W[i]); P[j]-=d*(k*W[j])
                                j=nxt[j]
        V=(P-X)/dt; X=P.copy()
        for i in range(n):
            l=np.sqrt((V[i]**2).sum())
            if l>1.5: V[i]*=1.5/l
    return X
def drape(o,F,ax,s,slack,pins=None,iso=.0,steps=160,it=24,g=9.8,mu=.5,kb=.25,ks=.5,rep=None,seed=1,loose=None):
    n=len(o.data.vertices); X=np.empty(n*3,'f4'); o.data.vertices.foreach_get('co',X); X=X.reshape(-1,3).astype('f8')
    e,q,b,bd=topo(o); sl=np.broadcast_to(np.asarray(slack,'f8'),(n,))
    L=lambda c:np.linalg.norm(X[c[:,0]]-X[c[:,1]],axis=1)*(1+(sl[c[:,0]]+sl[c[:,1]])/2)
    C=np.vstack([e,q,b]); K=np.r_[np.ones(len(e)),np.full(len(q),ks),np.full(len(b),kb)]; mode=np.r_[np.zeros(len(e)+len(q)),np.ones(len(b))].astype(np.int64)
    LL=np.r_[L(e),L(q),L(b)*(.985)]
    p=np.random.default_rng(seed).permutation(len(C)); W=np.ones(n)
    if pins is not None: W[pins]=0
    r=rep or np.median(L(e))*.72
    X=solve(X,np.zeros_like(X),W,C[p],LL[p],K[p],mode[p],F.astype('f8'),np.array([a[0] for a in ax],'f8'),s,iso,steps,it,1/60 if it>9 else 1/480,g,mu,.985 if it>9 else .994,r)
    o.data.vertices.foreach_set('co',X.astype('f4').ravel()); o.data.update(); return X,bd
