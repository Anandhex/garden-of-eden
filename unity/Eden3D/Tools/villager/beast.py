"""creatures, sculpted from rounded masses (a field that is below nothing inside and above it outside), then furred.
Lengths are the game's own: x to the side, y up, z the way it faces. For Blender a point is (x,-z,y)."""
from studio import *
from mathutils.bvhtree import BVHTree
import pyopenvdb as vdb
A=np.array
for _o in list(bpy.data.objects):bpy.data.objects.remove(_o)
sc.camera=None
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
def lerpc(a,b,w):w=np.asarray(w)[...,None];return a*(1-w)+b*w
def col(h):return A(lin(h))
def curve(P,n):
    P=np.asarray(P,float);k=len(P)
    if k==2:t=np.linspace(0,1,n)[:,None];return P[0]*(1-t)+P[1]*t
    d=np.r_[0,np.cumsum(np.sqrt(np.linalg.norm(np.diff(P[:,:3],axis=0),axis=1)))];t=np.linspace(0,d[-1],n);M=np.gradient(P,d,axis=0);i=np.clip(np.searchsorted(d,t,'right')-1,0,k-2);h=(d[i+1]-d[i]);u=((t-d[i])/h)[:,None];h=h[:,None]
    return (2*u**3-3*u**2+1)*P[i]+(u**3-2*u**2+u)*h*M[i]+(-2*u**3+3*u**2)*P[i+1]+(u**3-u**2)*h*M[i+1]
class Tube:
    """points of (x,y,z,half width,half height); the height is measured across the run, away from `side`"""
    def __init__(s,P,n=14,side=(1,0,0)):
        s.P=curve(P,n);s.c=s.P[:,:3];s.r=s.P[:,3:5];s.side=A(side,float);m=s.r.max()
        s.lo=s.c.min(0)-m;s.hi=s.c.max(0)+m
    def __call__(s,p):
        bd=np.full(len(p),1e9);bt=np.zeros(len(p));bq=np.zeros((len(p),3));bn=np.zeros((len(p),3))
        for i in range(len(s.c)-1):
            a,b=s.c[i],s.c[i+1];d=b-a;L=d@d;t=np.clip((p-a)@d/L,0,1);q=p-a-t[:,None]*d;D=(q*q).sum(1);m=D<bd;bd[m]=D[m];bt[m]=(i+t)[m];bq[m]=q[m];bn[m]=d/np.sqrt(L)
        i=np.minimum(bt.astype(int),len(s.c)-2);f=(bt-i)[:,None];r=s.r[i]*(1-f)+s.r[i+1]*f;S=s.side-(bn@s.side)[:,None]*bn;S/=np.linalg.norm(S,axis=1)[:,None]+1e-9
        x=(bq*S).sum(1);o=np.sqrt(np.maximum(bd-x*x,0));w,h=r[:,0],r[:,1];k=np.sqrt((x/w)**2+(o/h)**2);g=np.sqrt((x/w**2)**2+(o/h**2)**2)+1e-9
        s.t=bt/(len(s.c)-1);return np.where(k<1e-4,-np.minimum(w,h),k*(k-1)/g)
class Ball:
    def __init__(s,c,r,rot=None):   # rot: turns about x, y, z in degrees
        s.c=A(c,float);s.r=A(r,float)*np.ones(3);s.M=None;m=s.r.max()
        if rot is not None:s.M=A(mathutils.Euler([math.radians(q) for q in rot]).to_matrix())
        s.lo=s.c-m;s.hi=s.c+m
    def __call__(s,p):
        q=p-s.c
        if s.M is not None:q=q@s.M
        k=np.linalg.norm(q/s.r,axis=1);g=np.linalg.norm(q/s.r**2,axis=1)+1e-9;s.t=np.zeros(len(p));return np.where(k<1e-4,-s.r.min(),k*(k-1)/g)
class Shape:
    """another animal of the same family: each way stretched by its own rule. y, z: ((from..),(to..)); x: wider; r: thicker"""
    def __init__(s,y=None,z=None,x=1.,r=1.):s.y=y;s.z=z;s.x=x;s.r=r
    def f(s,v,m,back):
        if m is None:return v
        a,b=(m[1],m[0]) if back else m;a,b=A(a,float),A(b,float);o=np.interp(v,a,b);lo,hi=v<a[0],v>a[-1];k0=(b[1]-b[0])/(a[1]-a[0]);k1=(b[-1]-b[-2])/(a[-1]-a[-2]);return np.where(lo,b[0]+(v-a[0])*k0,np.where(hi,b[-1]+(v-a[-1])*k1,o))
    def to(s,p):p=A(p,float);return np.stack([p[...,0]*s.x,s.f(p[...,1],s.y,0),s.f(p[...,2],s.z,0)],-1)
    def back(s,p):p=A(p,float);return np.stack([p[...,0]/s.x,s.f(p[...,1],s.y,1),s.f(p[...,2],s.z,1)],-1)
class Beast:
    def __init__(s,name,bones,pre=None,hpre=None):
        s.pre=pre or Shape();s.hpre=hpre or Shape();bones=[(a,b,tuple(s.pre.to(p))) for a,b,p in bones];s.name=name;s.bones=bones;s.pr=[];s.cut=[];s.eyes=[];s.at={b[0]:A(b[2],float) for b in bones};s.xf=None
    def add(s,g,bone,k=.03,tag='',both=True):
        """one mass. bone: a name, or [(from this part of its length, name)..]; 'f1*' takes the side it is on"""
        s.pr.append((g,[(0,bone)] if isinstance(bone,str) else bone,k,tag,both));return g
    def X(s,p):
        """places on the head are written where they were first drawn; xf=(middle there, how much bigger, middle here, nod in degrees) puts them where they go"""
        p=A(p,float)
        if s.xf is None:return s.pre.to(p)
        a,z,b,nod=s.xf;q=(s.hpre.to(p)-a)*z;c,t=math.cos(math.radians(nod)),math.sin(math.radians(nod));return np.stack([q[...,0],q[...,1]*c-q[...,2]*t,q[...,1]*t+q[...,2]*c],-1)+b
    def Xi(s,xf,p):
        a,z,b,nod=xf;q=np.asarray(p,float)-b;c,t=math.cos(math.radians(nod)),math.sin(math.radians(nod));return np.stack([q[...,0],q[...,1]*c+q[...,2]*t,-q[...,1]*t+q[...,2]*c],-1)/z+a if 0 else s.hpre.back(np.stack([q[...,0],q[...,1]*c+q[...,2]*t,-q[...,1]*t+q[...,2]*c],-1)/z+a)
    def Z(s):return 1. if s.xf is None else s.xf[1]
    def rr(s):m=s.pre if s.xf is None else s.hpre;return s.Z()*A([m.x*m.r,m.r])
    def T(s,P,n=14,side=(1,0,0)):P=A(P,float);return Tube(np.c_[s.X(P[:,:3]),P[:,3:]*s.rr()],n,side)
    def B_(s,c,r,rot=None):
        if s.xf is not None:rot=(A(rot if rot is not None else (0,0,0),float)+[s.xf[3],0,0])
        w,g=s.rr();return Ball(s.X(c),A(r)*A([w,g,g]),rot)
    def tube(s,P,bone,k=.03,tag='',n=14,side=(1,0,0)):return s.add(s.T(P,n,side),bone,k*s.Z(),tag)
    def ball(s,c,r,bone,k=.03,tag='',rot=None):return s.add(s.B_(c,r,rot),bone,k*s.Z(),tag)
    def carve(s,g,k=.01,tag=''):s.cut.append((g,k,tag))
    def eye(s,c,R,aim,open_=(.62,-.50),wide=.95,slant=.15,lid=1.13,inner=None):
        """a ball in its socket: aim is where it looks, open_ how far the lids stand from the middle"""
        f=A(aim,float);f/=np.linalg.norm(f);u=A([0,1.,0])-f*f[1];u/=np.linalg.norm(u);x=np.cross(u,f);x*=np.sign(x[0]);ca,sa=math.cos(slant),math.sin(slant);x,u=x*ca+u*sa,u*ca-x*sa
        n_=0 if s.xf is None else s.xf[3]
        s.eyes.append(dict(c=s.X(c),R=R*s.Z(),f=f,u=u,x=x,open=open_,wide=wide,lid=lid,inner=inner or wide))
    def lids(s,e,p):
        """how far outside the opening between the lids a point is (below nothing: in the opening), and how far from the ball"""
        q=p-e['c'];r=np.linalg.norm(q,axis=1)+1e-9;x,y,z=q@e['x'],q@e['u'],q@e['f']
        if e.get('round'):return (np.arccos(np.clip(z/r,-1,1))-e['round'])*e['R'],r-e['R']   # a bird's round lids
        az=np.arctan2(x,z);az=np.where(az<0,az*e['wide']/e.get('inner',e['wide']),az);el=np.arcsin(np.clip(y/r,-1,1));t=np.clip(1-(az/e['wide'])**2,0,1)**.62
        return np.where(abs(az)>e['wide'],np.hypot((abs(az)-e['wide']),el)*e['R'],np.maximum(el-e['open'][0]*t*(1+e.get('inup',0)*np.clip(-az/e['wide'],0,1)),e['open'][1]*t-el)*e['R']),r-e['R']
    def cuts(s,q,d,tags):
        for g,k,tag in s.cut:
            if tag not in tags:continue
            m=((q>g.lo-k*1.5-.02)&(q<g.hi+k*1.5+.02)).all(1);ix=np.nonzero(m)[0]
            if not len(ix):continue
            v=-g(q[ix]);a=d[ix];h=np.clip(.5+.5*(v-a)/k,0,1);d[ix]=a+(v-a)*h+k*h*(1-h)
    def field(s,p,want=False):
        p=np.asarray(p,float);q=np.c_[abs(p[:,0]),p[:,1:]];d=np.full(len(p),1.);best=np.full(len(p),1e9);who=np.full(len(p),-1);tt=np.zeros(len(p))
        # what is cut for one part only (a ragged hem) is cut before the rest is laid on
        own={'cloth'};order=[i for i,z in enumerate(s.pr) if z[3] in own]+[None]+[i for i,z in enumerate(s.pr) if z[3] not in own]
        for i in order:
            if i is None:s.cuts(q,d,own);continue
            g,b,k,tag,_=s.pr[i];m=((q>g.lo-k*1.5-.03)&(q<g.hi+k*1.5+.03)).all(1);ix=np.nonzero(m)[0]
            if not len(ix):continue
            v=g(q[ix]);a=d[ix];h=np.clip(.5+.5*(a-v)/k,0,1);d[ix]=a+(v-a)*h-k*h*(1-h)
            if want and tag in own:
                v=v.copy()
                for g2,_k,t2 in s.cut:
                    if t2==tag:v=np.maximum(v,-g2(q[ix]))
            if want:w=v<best[ix];j=ix[w];best[j]=v[w];who[j]=i;tt[j]=g.t[w]
        s.cuts(q,d,{c[2] for c in s.cut}-own)
        for e in s.eyes:
            m=np.linalg.norm(q-e['c'],axis=1)<e['R']*2.2;ix=np.nonzero(m)[0]
            if not len(ix):continue
            o,r=s.lids(e,q[ix]);a=d[ix];R=e['R'];L=r-R*(e['lid']-1);k=R*.35;h=np.clip(.5+.5*(a-L)/k,0,1);a=a+(L-a)*h-k*h*(1-h)
            front=(q[ix]-e['c'])@e['f']>0;c=np.where(front,-np.maximum(np.maximum(o,r-R*1.2),-R*.16-r),-1);k=R*.10;h=np.clip(.5+.5*(c-a)/k,0,1);d[ix]=a+(c-a)*h+k*h*(1-h)
        return (d,who,tt) if want else d
    def grad(s,p,e=.0015):
        g=np.stack([s.field(p+q)-s.field(p-q) for q in np.eye(3)*e],-1);return g/(np.linalg.norm(g,axis=1)[:,None]+1e-9)
    def surface(s,vox,fine=(),steps=2):
        """the skin, with places (middle, reach, how many halvings) made finer and laid back on the field"""
        lo=np.min([g.lo for g,*_ in s.pr],0)-.03;hi=np.max([g.hi for g,*_ in s.pr],0)+.03;lo[0]=-hi[0]
        # coarse first, then only near the skin
        n=np.ceil((hi-lo)/vox).astype(int)+1;ax=[lo[i]+np.arange(n[i])*vox for i in range(3)];c=4;co=[a[::c] for a in ax];G=np.stack(np.meshgrid(*co,indexing='ij'),-1);dc=s.field(G.reshape(-1,3)).reshape(G.shape[:3])
        D=np.repeat(np.repeat(np.repeat(dc,c,0),c,1),c,2)[:n[0],:n[1],:n[2]].copy();near=np.argwhere(abs(D)<vox*c*2.2+.02);D[tuple(near.T)]=s.field(lo+near*vox)
        g=vdb.FloatGrid(background=float(1.));g.copyFromArray(D.astype(np.float32));g.transform=vdb.createLinearTransform(vox);v,q=g.convertToQuads(isovalue=0.);v=np.asarray(v,float)+lo;q=np.asarray(q,int)
        import bmesh
        me=bpy.data.meshes.new('b');me.from_pydata(v.tolist(),[],q.tolist());bm=bmesh.new();bm.from_mesh(me)
        for ce,re,k in fine:
            for i in range(k):
                es=[e for e in bm.edges if (lambda m:np.linalg.norm((np.array([abs(m[0]),m[1],m[2]])-ce)/re)<1-.12*i)((e.verts[0].co+e.verts[1].co)/2)];bmesh.ops.subdivide_edges(bm,edges=es,cuts=1,use_grid_fill=True)
        bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4]);bm.verts.ensure_lookup_table();v=np.array([x.co[:] for x in bm.verts]);f=[[x.index for x in y.verts] for y in bm.faces]
        for _ in range(steps):v=v-(s.grad(v)*np.clip(s.field(v),-vox,vox)[:,None])
        F=np.array([x if len(x)==4 else x+x[-1:] for x in f]);nn=np.cross(v[F[:,2]]-v[F[:,0]],v[F[:,3]]-v[F[:,1]]);
        s.v=v;s.f=F;s.n=s.grad(v);s.flip=(nn*s.n[F].mean(1)).sum(1).mean()<0;bm.free();return s
    def owners(s,soft=30,keep=()):
        """which bone each point of the skin goes with, softened over the joints"""
        _,who,t=s.field(s.v,True);N=[b[0] for b in s.bones];s.tag=np.array([s.pr[i][3] for i in who]);T=np.zeros(len(s.v),int)
        for i in np.unique(who):
            m=who==i
            for a,b in s.pr[i][1]:
                w=m&(t>=a)
                for sd,g in(('L',-1),('R',1)):T[w&(s.v[:,0]*g>=0)]=N.index(b.replace('*',sd))
        W=np.eye(len(N))[T];E=np.unique(np.sort(np.concatenate([s.f[:,[i,(i+1)%4]] for i in range(4)]),1),axis=0);E=E[E[:,0]!=E[:,1]];dg=np.bincount(E.ravel(),minlength=len(T))[:,None]
        for _ in range(soft):
            Z=np.stack([np.bincount(E[:,0],W[E[:,1],j],len(T))+np.bincount(E[:,1],W[E[:,0],j],len(T)) if W[:,j].any() else W[:,j] for j in range(len(N))],1)/np.maximum(dg,1);W=.35*W+.65*Z
        s.W=W/W.sum(1,keepdims=True);return s
    def body(s,m,colour):
        """the bare skin as an object, with its colours"""
        f=[tuple(x[:3]) if x[2]==x[3] else tuple(x) for x in s.f.tolist()]
        # a mirror lies between the two ways of measuring, or not: the normals decide
        o=obj('body',np.c_[s.v[:,0],-s.v[:,2],s.v[:,1]],[x[::-1] for x in f] if s.flip else f,m);c=np.clip(colour,0,1);a=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.c_[c,np.ones(len(c))].astype(np.float32).ravel());s.o=o;return o
    def scatter(s,dens,seed=1):
        """places on the skin, dens to the square unit at each point. plot: the skin they are dealt out by, if it was changed somewhere afterwards, so that a change in one place moves no hair anywhere else"""
        rs=np.random.RandomState(seed);t=np.concatenate([s.f[:,[0,1,2]],s.f[:,[0,2,3]]]);q=getattr(s,'plot',s.v);ar=np.linalg.norm(np.cross(q[t[:,1]]-q[t[:,0]],q[t[:,2]]-q[t[:,0]]),axis=1)/2;w=ar*dens[t].mean(1);n=rs.poisson(w.sum());i=rs.choice(len(t),n,p=w/w.sum());b=rs.dirichlet([1,1,1],n);return (b[...,None]*s.v[t[i]]).sum(1),t[i],b
    def fur(s,name,dens,length,flow,colour,m,rad=.0022,gap=.035,lift=.35,clump=.75,seed=3,n=9,wild=.10,tipl=.35,rootd=.45,alone=.35,sway=.22,curl=0,turns=1.6):
        """locks of hair lying along the flow. dens, length: a number per point of skin; flow: a direction per point; gap: from lock to lock (a number, or one per point)"""
        rs=np.random.RandomState(seed);p,t,b=s.scatter(dens,seed);K=len(p);pick=lambda a:(b[...,None]*a[t]).sum(1) if a.ndim==2 else (b*a[t]).sum(1);nn=pick(s.n);nn/=np.linalg.norm(nn,axis=1)[:,None];L=pick(length);g=pick(np.broadcast_to(np.asarray(gap,float),(len(s.v),)).copy());C=pick(colour);lift=pick(lift) if np.ndim(lift) else lift;clump=pick(clump) if np.ndim(clump) else clump
        def lie(f,q):f=f-(f*q).sum(1)[:,None]*q;return f/(np.linalg.norm(f,axis=1)[:,None]+1e-9)
        fl=lie(pick(flow),nn)
        # the lock each hair belongs to: middles spread evenly, then the nearest, measured longer along the flow
        kd=mathutils.kdtree.KDTree(K)
        for i,q in enumerate(p):kd.insert(V(q),i)
        kd.balance();free=np.ones(K,bool);own=np.zeros(K,int)-1;ob=np.full(K,1e9)
        for i in rs.permutation(K):
            if not free[i]:continue
            for q,j,d in kd.find_range(V(p[i]),g[i]*1.5):
                if nn[j]@nn[i]<.2:continue
                r=p[j]-p[i];a=r@fl[i];d=math.hypot(a*.62,math.sqrt(max(d*d-a*a,0)))
                if d<g[i]*.86:free[j]=False
                if d<ob[j]:ob[j]=d;own[j]=i
        own[own<0]=np.nonzero(own<0)[0];lf=rs.uniform(.35,1.3,K)[own];ll=rs.uniform(.80,1.15,K)[own];swy=rs.normal(0,sway,K)[own];edge=np.clip(ob/(g*1.05),0,1);edge[own==np.arange(K)]=0
        sd=np.cross(nn,fl);fl=lie(fl+sd*swy[:,None]+rs.normal(0,wild,(K,3)),nn);ln=L*ll*(1-.35*edge**2)*rs.uniform(.86,1.0,K);T=np.linspace(0,1,n);up=lift*lf*(1-.55*edge**2)
        P=np.zeros((K,n,3));P[:,0]=p-nn*rad;q=p.copy();dn=fl+nn*(up*1.15)[:,None];dn/=np.linalg.norm(dn,axis=1)[:,None]
        for i in range(1,n):
            q=q+dn*(ln/(n-1))[:,None];h=s.field(q);w=h<rad*(.6+1.6*(1-edge));gg=s.grad(q[w]) if w.any() else None
            if w.any():q[w]+=gg*(rad*(.6+1.6*(1-edge[w]))-h[w])[:,None]
            P[:,i]=q;dn=dn*(1-.0)+A([0,-1.,0])*(.05*ln/.1)[:,None]*.35-nn*(up*.30)[:,None]*T[i];dn/=np.linalg.norm(dn,axis=1)[:,None]
        tip=P[own,-1];sh=ss(.12,1,T)[None,:]*(clump*(.6+.4*edge)*np.where(rs.rand(K)<alone,rs.rand(K)*.45,1))[:,None];ax=P[own];P=P*(1-sh[...,None])+ax*sh[...,None]*.92+P*sh[...,None]*.08
        if curl:   # each lock wound round itself
            ph=rs.uniform(0,6.28,K)[own][:,None]+T[None]*turns*6.28;am=(curl*ss(0,.45,T))[None]*rs.uniform(.7,1.2,K)[own][:,None];P=P+(sd[:,None]*np.cos(ph)[...,None]+nn[:,None]*(np.sin(ph)+.8)[...,None])*am[...,None]
        w=rad*rs.uniform(.75,1.35,K)[:,None]*np.interp(T,[0,.25,.65,1],[.5,1,.85,.06])[None]
        shade=(1-rootd*(1-ss(.0,.45,T)))[None]*(1-.22*edge**2)[:,None]*rs.uniform(.88,1.10,K)[:,None]*rs.uniform(.90,1.10,K)[own][:,None];CC=C[:,None]*shade[...,None];CC=CC+(CC*1.6+.02-CC)*(tipl*ss(.45,1,T)*(1-.6*edge[:,None]))[...,None]
        s.furs=getattr(s,'furs',[]);s.furs.append(P);return strands(name,P,np.repeat(nn[:,None],n,1),w,np.clip(CC,0,1),m)
    def feathers(s,name,ok,length,width,gap,flow,colour,m,lift=.12,seed=3,n=9,edge=.0,edgec=(.02,.015,.012),shape=((0,.35),(.15,.75),(.5,1),(.8,.92),(.93,.60),(1,.12)),wild=.10,rib=.25,root=.45,own_=None):
        """single feathers laid like tiles, each a leaf with a raised rib. length, width, gap: a number per point of skin; edge: how dark the rim is"""
        rs=np.random.RandomState(seed);p,t,b=s.scatter(np.where(ok,3./np.maximum(gap,1e-3)**2,0),seed);K=len(p);pick=lambda a:(b[...,None]*a[t]).sum(1) if a.ndim==2 else (b*a[t]).sum(1);nn=pick(s.n);nn/=np.linalg.norm(nn,axis=1)[:,None];g=pick(gap);kd=mathutils.kdtree.KDTree(K);[kd.insert(V(q),i) for i,q in enumerate(p)];kd.balance();free=np.ones(K,bool);take=[]
        for i in rs.permutation(K):
            if not free[i]:continue
            take.append(i)
            for q,j,d in kd.find_range(V(p[i]),g[i]):
                if nn[j]@nn[i]>.2:free[j]=False
        i=np.array(take);p=p[i];nn=nn[i];t=t[i];b=b[i];K=len(i);L=pick(length)*rs.uniform(.88,1.1,K);w=pick(width)*rs.uniform(.9,1.1,K);C=pick(colour);f=pick(flow)+rs.normal(0,wild,(K,3));f-=(f*nn).sum(1)[:,None]*nn;f/=np.linalg.norm(f,axis=1)[:,None]+1e-9
        T=np.linspace(0,1,n);P=np.zeros((K,n,3));q=p-nn*(w*.05)[:,None];P[:,0]=q;up=lift*rs.uniform(.6,1.4,K);d=f+nn*up[:,None];d/=np.linalg.norm(d,axis=1)[:,None];U=np.repeat(nn[:,None],n,1).copy()
        for k in range(1,n):
            q=q+d*(L/(n-1))[:,None];h=s.field(q);gg=s.grad(q);lo=w*(.10+.16*T[k]);bad=h<lo;q=q+gg*np.where(bad,lo-h,0)[:,None];P[:,k]=q;d=d-nn*(up*.35*T[k])[:,None];d/=np.linalg.norm(d,axis=1)[:,None];U[:,k]=gg
        s.furs=getattr(s,'furs',[]);return leaves(name,P,U,w,C,m,shape,rs,edge,edgec,rib,root)
def leaves(name,P,U,w,C,m,shape,rs,edge=0,edgec=(.02,.015,.012),rib=.25,root=.45,tipc=None,tip=0):
    K,n=P.shape[:2];T=np.linspace(0,1,n);W=w[:,None]*np.interp(T,*zip(*shape))[None];sh=((1-root*(1-ss(0,.5,T)))[None]*rs.uniform(.86,1.12,K)[:,None])[...,None];c=C[:,None]*sh;side=lerpc(c,A(edgec)[None,None],np.full((K,n),edge));side=np.where((T>.9)[None,:,None],lerpc(c,A(edgec)[None,None],np.full((K,n),edge)),side);top=lerpc(c*1.10,A(edgec)[None,None],np.full((K,n),edge)*(ss(.80,.98,T)[None]))
    if tip:a=ss(1-tip,1-tip*.6,T)[None]*np.ones((K,1));side=lerpc(side,A(tipc)[None,None],a);top=lerpc(top,A(tipc)[None,None],a)
    CC=np.stack([side,top,side,c*.6],2);return strands(name,P,U,W,np.clip(CC,0,1),m,4,W*rib*np.interp(T,[0,1],[1,.5])[None])
def toB(p):return np.stack([p[...,0],-p[...,2],p[...,1]],-1)
def strands(name,P,U,W,C,m,ns=4,T=None):
    """T: how thick, if not nearly round; C may give each of the four points round its own colour (side, top, side, under)"""
    T=W*.8 if T is None else T
    P=toB(P);U=toB(U);s,n=P.shape[:2];D=np.gradient(P,axis=1);D/=np.linalg.norm(D,axis=2,keepdims=True)+1e-9;U=U-(U*D).sum(2,keepdims=True)*D;U/=np.linalg.norm(U,axis=2,keepdims=True)+1e-9;S=np.cross(D,U);a=np.arange(ns)/ns*2*math.pi
    X=P[:,:,None]+S[:,:,None]*(np.cos(a)[None,None,:,None]*W[:,:,None,None])+U[:,:,None]*(np.sin(a)[None,None,:,None]*T[:,:,None,None]);I=np.arange(s*n*ns).reshape(s,n,ns);J=np.roll(I,-1,2);F=np.stack([I[:,:-1],J[:,:-1],J[:,1:],I[:,1:]],-1).reshape(-1,4)
    me=bpy.data.meshes.new(name);me.vertices.add(s*n*ns);me.vertices.foreach_set('co',X.astype(np.float32).ravel());me.loops.add(len(F)*4);me.loops.foreach_set('vertex_index',F.ravel().astype(np.int32));me.polygons.add(len(F));me.polygons.foreach_set('loop_start',np.arange(len(F))*4);me.polygons.foreach_set('loop_total',np.full(len(F),4));me.polygons.foreach_set('use_smooth',np.ones(len(F),bool));me.update(calc_edges=True)
    c=(np.repeat(C[:,:,None],ns,2) if C.ndim==3 else C).reshape(-1,3);a=me.color_attributes.new('Col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.c_[c,np.ones(len(c))].astype(np.float32).ravel());me.materials.append(m);o=bpy.data.objects.new(name,me);sc.collection.objects.link(o);return o
def towards(places,p,sharp=2.5):
    """a value for each point, from places that have one: (x,y,z, values..)"""
    Q=A(places,float);q=np.c_[abs(p[:,0]),p[:,1:]];d=np.linalg.norm(q[:,None]-Q[None,:,:3],axis=2)+.004;w=d**-sharp;w/=w.sum(1,keepdims=True);return w@Q[:,3:]
def eyeballs(s,iris,pupil=.42,white='#f4efe6',size=1.,slit=1.):
    m=mat('eye',rough=.06,vc='Col',coat=1,spec=.6);I=col(iris)
    for e in s.eyes:
        for g in(-1,1):
            n,k=40,48;th=np.linspace(0,math.pi*.62,n);ph=np.arange(k)/k*2*math.pi;T,H=np.meshgrid(th,ph,indexing='ij');d=(e['f'][None,None]*np.cos(T)[...,None]+e['x']*(np.sin(T)*np.cos(H))[...,None]+e['u']*(np.sin(T)*np.sin(H))[...,None]);P=e['c']+d*e['R'];P=P.reshape(-1,3)*[g,1,1];t=T.ravel()/size;h=H.ravel()
            c=np.where((t<.72)[:,None],I*(.62+.55*ss(.72,.2,t)+.10*np.sin(h*17)*ss(.3,.5,t)-.5*ss(.60,.71,t)-.25*np.clip(np.sin(h),0,1))[:,None],col(white));c=np.where(((np.hypot(np.sin(t)*np.cos(h)/slit,np.sin(t)*np.sin(h)) if slit<1 else t)<pupil*.72)[:,None],.006,c)
            F=[(i*k+j,i*k+(j+1)%k,(i+1)*k+(j+1)%k,(i+1)*k+j) for i in range(n-1) for j in range(k)];o=obj('eye',toB(P),F,m);a=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.c_[np.clip(c,0,1),np.ones(len(c))].astype(np.float32).ravel())
def save(s,k):
    os.makedirs(OUT+'game',exist_ok=True);np.savez(OUT+'game/b_'+k+'.npz',v=s.v,f=s.f,n=s.n,W=s.W,tag=s.tag,names=[b[0] for b in s.bones],par=[b[1] or '' for b in s.bones],at=A([b[2] for b in s.bones],float),eyes=json_(s),length=s.length,longf=getattr(s,'longf',.026));bpy.ops.wm.save_as_mainfile(filepath=OUT+'game/b_'+k+'.blend',compress=True)
def json_(s):
    import json;return json.dumps([{q:(v.tolist() if hasattr(v,'tolist') else v) for q,v in e.items()} for e in s.eyes])
