"""more geometry where a face needs it: the lids, nostrils, lips and ears are rebuilt from the smooth base surface with four to sixteen times as many faces, and joined to the skin round them"""
from folk import *
from head import subd
import collections
_vf=collections.defaultdict(list)
for _i,_q in enumerate(FQ):
    for _k in _q:_vf[_k].append(_i)
_ad=collections.defaultdict(set)
for _q in FQ:
    for _i in range(4):_ad[_q[_i]].add(_q[(_i+1)%4]);_ad[_q[(_i+1)%4]].add(_q[_i])
def straight(a,b):
    """the edge that goes on from a over b, past a four-way crossing"""
    fa=set(_vf[a])&set(_vf[b]);q=[w for w in _ad[b] if w!=a and not any(w in FQ[f] for f in fa)];return q[0] if len(_ad[b])==4 and len(q)==1 else None
LID=(446,337)   # two neighbours on the loop that runs along the edge of the lids
def lidrows(n=4):
    """the loop along the lid edge, and the rows beside it: out[i][k], k from -3 (behind the lid) to n (on the skin)"""
    L=list(LID)
    while (k:=straight(L[-2],L[-1])) not in(None,L[0]):L.append(k)
    c=np.array([.0473,-.0785,1.4633]);R=[]
    for i,w in enumerate(L):
        W=[]
        for b in [q for q in _ad[w] if q not in(L[i-1],L[(i+1)%len(L)])]:
            r=[w,b]
            while len(r)<n+1:r.append(straight(r[-2],r[-1]))
            W.append(r)
        W.sort(key=lambda r:np.linalg.norm(CV[r[-1]]-c));R.append({**{-k:W[0][k] for k in range(4)},**{k:W[1][k] for k in range(n+1)}})
    return R
def pol(q):return np.c_[np.arctan2(q[:,0],-q[:,1]),np.arctan2(q[:,2],np.hypot(q[:,0],q[:,1])),np.linalg.norm(q,axis=1)]
def car(p):return np.c_[p[:,2]*np.cos(p[:,1])*np.sin(p[:,0]),-p[:,2]*np.cos(p[:,1])*np.cos(p[:,0]),p[:,2]*np.sin(p[:,1])]
def lidedge(v,e,R):
    """each lid gets one even edge of its own thickness that meets the ball in a clean line; in the inner corner the lining rises to a small pink mound"""
    from mathutils.kdtree import KDTree
    kt=KDTree(len(CV));[kt.insert(V(p),i) for i,p in enumerate(CV)];kt.balance();mi=lambda i:kt.find(V(CV[i]*[-1,1,1]))[1];rows=lidrows();v=v.copy()
    for sd in(1,-1):
        I={k:np.array([(r[k] if sd>0 else mi(r[k])) for r in rows]) for k in range(-3,5)};q={k:(v[I[k]]*[sd,1,1]-e)/R for k in I};lp=lambda a,n,w=.5:[a:=a+w*((np.roll(a,1,0)+np.roll(a,-1,0))/2-a) for _ in range(n)][-1]
        q[0]=lp(q[0],2);q[1]=lp(q[1],2);P=pol(q[0]);cw=ss(-.72,-1.02,P[:,0])[:,None];lo=ss(.05,-.25,P[:,1])
        P[:,2]=np.maximum(P[:,2],1.085+.03*lo);q[0]=car(P)
        P1=pol(q[1]);P1[:,2]=np.maximum(P1[:,2],P[:,2]+.035);q[1]=car(P1)*(1-cw)+q[1]*cw
        A=P.copy();A[:,1]+=.012*np.sign(P[:,1]-.0);A[:,2]=.985;A2=P.copy();A2[:,1]+=.05*np.sign(P[:,1]);A2[:,2]=.90
        tip=q[0][:,0].argmin();sg=np.where(np.arange(len(P))<tip,-1.,1.);sg[tip]=0;xt=q[0][tip,0];u=np.clip((q[0][:,0]+.86)/(xt+.86),0,1);hh=.185*(1-u)**.55;zc=q[0][tip,2]+(q[0][:,0]-xt)*.12;m=(cw[:,0]>0);z_=np.where(sg>0,np.maximum(q[0][:,2],zc+hh),np.minimum(q[0][:,2],zc-hh));q[0][:,2]+=(np.where(sg==0,zc,z_)-q[0][:,2])*cw[:,0]
        C1=q[0]+[.17,.05,0];C2=q[0]+[.33,.24,0];m=(cw[:,0]>0);z0=q[0][m][:,2].mean();C1[:,2]=z0+(C1[:,2]-z0)*.80;C2[:,2]=z0+(C2[:,2]-z0)*.60
        q[-1]=car(A)*(1-cw)+C1*cw;q[-2]=car(A2)*(1-cw)+C2*cw;q[-3]=q[-3]*(1-cw)+(C2+[.12,.40,0])*cw
        for k in(-3,-2,-1,0,1):v[I[k]]=(e+q[k]*R)*[sd,1,1]
    return v
def lin2(sub,vals,n):
    """values on a net carried evenly to a finer one"""
    o=obj('x',vals,sub);m=o.modifiers.new('s','SUBSURF');m.subdivision_type='SIMPLE';m.levels=m.render_levels=n;dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg).to_mesh();a=np.zeros(len(e.vertices)*3);e.vertices.foreach_get('co',a);q=np.zeros(len(e.polygons)*4,int);e.polygons.foreach_get('vertices',q);bpy.data.objects.remove(o);return a.reshape(-1,3),q.reshape(-1,4)
def rowmark():
    a=np.full((len(CV),3),9.)
    from mathutils.kdtree import KDTree
    kt=KDTree(len(CV));[kt.insert(V(p),i) for i,p in enumerate(CV)];kt.balance()
    for r in lidrows():
        for k in(4,3,2,1,0,-1,-2,-3):
            for i in(r[k],kt.find(V(CV[r[k]]*[-1,1,1]))[1]):a[i]=k
    return a
def dense(B,on,n):
    """the faces named in on are cut n times and rounded; their border keeps the old corners, so nothing opens. B.fs keeps which part of the body every face belongs to"""
    if not hasattr(B,'rw'):B.rw=np.full((len(B.a),3),9.)
    a0=B.a.copy();f=B.f;fs=getattr(B,'fs',None);fs=np.repeat(FS,16) if fs is None else fs
    vm=np.zeros(len(B.a),bool);vm[f[on].ravel()]=1;mg=on.copy()
    for _ in range(2):mg=vm[f].any(1);vm[f[mg].ravel()]=1
    U,iv=np.unique(f[mg],return_inverse=True);g=iv.reshape(-1,4);k=4**n;keep=np.repeat(on[mg],k)
    C,q=subd(B.a[U],g,n);L,q2=lin2(g,B.a[U],n);Z,_=lin2(g,B.z[U],n);W_,_=lin2(g,B.rw[U],n);assert (q==q2).all();q=q[keep];qa=q2;use=np.unique(q)
    o=np.setdiff1d(use,np.unique(q2[~keep]),assume_unique=False);inn=np.zeros(len(C),bool);inn[o]=1;t=inn.astype(float);E=np.r_[q[:,[0,1]],q[:,[1,2]],q[:,[2,3]],q[:,[3,0]]];dg=np.maximum(np.bincount(E.ravel(),minlength=len(C)),1)
    for _ in range(4):s=np.zeros(len(C));np.add.at(s,E[:,0],t[E[:,1]]);np.add.at(s,E[:,1],t[E[:,0]]);t=np.where(inn,s/dg,0)
    P=C
    # the corners that were there before keep their number
    from mathutils.kdtree import KDTree
    new=-np.ones(len(C),int);kt=KDTree(len(use));[kt.insert(V(L[i]),int(i)) for i in use];kt.balance();old=np.unique(f[on]);a=B.a.copy();z=B.z.copy();to={}
    for i in old:
        c,j,d=kt.find(V(B.a[i]))
        if d<5e-6 and new[j]<0:new[j]=i;a[i]=P[j]
    r=use[new[use]<0];new[r]=len(a)+np.arange(len(r));B.a=np.r_[a,P[r]];B.z=np.r_[z,Z[r]];B.rw=np.r_[B.rw,W_[r]]
    # a cut edge beside an uncut face: the new points lie on that edge, so no hair-thin gap opens
    fo=f[~on];eo={tuple(sorted(x)) for i in range(4) for x in fo[:,[i,(i+1)%4]].tolist()};fi=f[on];kt=KDTree(len(use));[kt.insert(V(L[i]),int(i)) for i in use];kt.balance();B.join=getattr(B,'join',[]);done=set()
    for i in range(4):
        for x,y in fi[:,[i,(i+1)%4]].tolist():
            if tuple(sorted((x,y))) not in eo or (x,y) in done:continue
            done.add((x,y));pa,pb=a0[x],a0[y];m1,m2,m3=(new[kt.find(V(pa+(pb-pa)*t_))[1]] for t_ in(.25,.5,.75));B.join.append((x,y,m1,m2,m3));A_,B_=B.a[x].copy(),B.a[y].copy();B.a[m1],B.a[m2],B.a[m3]=(A_+(B_-A_)*t_ for t_ in(.25,.5,.75))
    B.f=np.r_[fo,new[q]];B.fs=np.r_[fs[~on],np.repeat(fs[on],k)];return B
def fsof(B):return getattr(B,'fs',None) if getattr(B,'fs',None) is not None else np.repeat(FS,len(B.f)//len(FS))
def rebuild(B,ears,lipw=.2):
    """lids, nostrils, upper lip and ears taken from the smooth base surface instead of the rough one laid over it, then cut finer"""
    from body import nrm
    e=B.e;v=lidedge(B.v+(e-B.e00),e,B.R);S=type('S',(),{})();S.a,S.f=subd(v,FQ,2);S.a1,S.f1=subd(v,FQ,1);ears(S,even=0);d_=lambda c:np.linalg.norm(np.c_[abs(c[:,0]),c[:,1:]]-[.0420,-.0750,1.4633],axis=1)
    B.dbg=S
    for v_,f_,c_ in(('a','f','z'),('a1','f1','c1')):
        p=getattr(B,v_);f=getattr(B,f_);c=getattr(B,c_);s=getattr(S,v_);x=abs(c[:,0]);y,z=c[:,1],c[:,2];r=np.linalg.norm(np.c_[abs(s[:,0]),s[:,1:]]-e,axis=1)/B.R
        w=(1-ss(1.45,1.95,r))
        w=np.maximum(w,(1-ss(1.418,1.458,z))*ss(1.394,1.404,z)*(1-ss(.020,.046,x))*(y<-.085))
        w=np.maximum(w,lipw*(1-ss(1.398,1.404,z))*ss(1.350,1.362,z)*(1-ss(.034,.046,x))*(y<-.060))
        er=np.zeros(len(p));er[np.unique(f[np.repeat(FS,len(f)//len(FS))==29])]=1;E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];dg=np.maximum(np.bincount(E.ravel(),minlength=len(p)),1);t=er.copy()
        for _ in range(26 if v_=='a' else 9):q=np.zeros(len(p));np.add.at(q,E[:,0],t[E[:,1]]);np.add.at(q,E[:,1],t[E[:,0]]);t=np.maximum(er,q/dg)
        w=np.maximum(w,ss(0,.9,t));setattr(B,v_,p+w[:,None]*(s-p))
    return B
def soften(B,w,n,keep=0):
    """evens the skin where w says so"""
    f=B.f;E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];on=(w[E]>.003).any(1);E=E[on];dg=np.maximum(np.bincount(E.ravel(),minlength=len(w)),1);p=B.a
    for _ in range(n):q=np.zeros_like(p);np.add.at(q,E[:,0],p[E[:,1]]);np.add.at(q,E[:,1],p[E[:,0]]);p=p+((-.63 if keep and _%2 else .6)*np.where(np.bincount(E.ravel(),minlength=len(w))>0,w,0))[:,None]*(q/dg[:,None]-p)
    B.a=p
def lipshape(B):
    """both lips full and round from the line between them to their edge; a fine raised edge along the upper one, a soft one below"""
    from body import nrm
    n=nrm(B.a,B.f);x=abs(B.z[:,0]);z=B.z[:,2];fr=ss(.02,.40,-n[:,1])*(B.z[:,1]<-.105);q=np.clip(x/.0315,0,1);mz=1.3779+.8*x**2;top=1.3762+2.5*x**2+(.0165-.003*np.exp(-(x/.0045)**2))*(1-q**2.4);bot=1.3762+2.5*x**2-.0150*(1-q**2.2)
    soften(B,fr*np.exp(-(((z-bot-.001)/.0075)**2))*(1-ss(.80,1.15,x/.0315)),900);soften(B,np.exp(-(((np.c_[x,z]-[.0335,1.3785])/[.0050,.0040])**2).sum(1))*(B.z[:,1]<-.100),60)
    s=np.clip((z-mz)/np.maximum(top-mz,1e-4),0,1);t=np.clip((mz-z)/np.maximum(mz-bot,1e-4),0,1);e=1-q**4;D=np.where(z>mz,.0010*np.sin(math.pi*s**.8)**.9,.0009*np.sin(math.pi*t**.62))*e;du=z-top
    D-=e*.00012*np.exp(-((du-.0030)/.0024)**2);D-=.0019*np.exp(-(((z-bot-.0012)/.0056)**2))*e
    lp=((s>0)&(s<1))|((t>0)&(t<1));D+=.000028*lp*e*(np.sin(B.z[:,0]*2100+3*np.sin(B.z[:,0]*410)+z*260)*(.6+.5*np.sin(B.z[:,0]*370+1))+.6*np.sin(B.z[:,0]*3500-z*420+2*np.sin(B.z[:,0]*690)))*np.where(z>mz,np.sin(math.pi*s),np.sin(math.pi*t))
    B.a=B.a+np.c_[0*D,-D*fr,0*D]
    # the groove under the nose: wide, shallow and round, running out softly into the bow of the lip
    f_=(B.z[:,1]<-.110);soften(B,f_*np.exp(-(((np.c_[x,z]-[0,1.3935])/[.0095,.0085])**2).sum(1)**2),45);soften(B,f_*.8*np.exp(-((z-top-.0004)/.0026)**2)*(1-ss(.86,1.05,x/.0315)),8)
    B.a[:,1]+=f_*.00060*np.exp(-(x/.0050)**2)*ss(1.3890,1.3975,z)*(1-ss(1.402,1.412,z))
    k=np.exp(-(((z-mz)/.0030)**2))*(B.z[:,1]<-.110)*(1-ss(.85,1.,q));B.a[:,2]-=.00028*k*np.sign(z-mz)
def finer(B):
    soften(B,np.exp(-(((np.c_[abs(B.z[:,0]),B.z[:,1:]]-[0,-.098,1.3330])/[.064,.056,.0220])**2).sum(1)**2)*(1-INN(B)),160,1)
    f=B.f;fs=fsof(B);c=B.z[f].mean(1);x=abs(c[:,0]);p=B.a[f].mean(1);r=np.linalg.norm(np.c_[abs(p[:,0]),p[:,1:]]-B.e,axis=1)/B.R
    B.rw,_=lin2(FQ,rowmark(),2);n_=(B.a-B.e*np.c_[np.where(B.a[:,0]<0,-1.,1.),0*B.a[:,1:]+1])/B.R*np.c_[np.where(B.a[:,0]<0,-1.,1.),0*B.a[:,1:]+1];soften(B,.8*np.exp(-(((n_-[-1.85,-.9,.1])/[.55,1.2,.7])**2).sum(1)**2),40)
    dense(B,(r<2.45)&(p[:,1]<B.e[1]+.4*B.R),2)
    f=B.f;c=B.z[f].mean(1);x=abs(c[:,0]);dense(B,(c[:,2]>1.343)&(c[:,2]<1.434)&(x<.044)&(c[:,1]<-.095),2)
    dense(B,fsof(B)==29,2);lipshape(B);lidfold(B)
    rejoin(B)
    print('>> faces',len(B.f),flush=True);return B
def INN(B):
    e=np.zeros(len(B.a));e[np.unique(B.f[np.isin(fsof(B),(47,48,49))])]=1;return e
def rim(B,sd):
    """the outer edge of the upper and the lower lid as seen from the middle of the eye: (sideways, up, how far) for each"""
    out=[]
    for up in(1,0):
        m=(abs(B.rw[:,0]+(0 if up else .28))<.13)&(B.a[:,0]*sd>0);P=pol((B.a[m]*[sd,1,1]-B.e)/B.R);P=P[P[:,2]>(1.04 if up else 1.0)];i,j=P[:,0].argmin(),P[:,0].argmax();b=np.linspace(P[i,0],P[j,0],42);r=[]
        for a0,a1 in zip(b[:-1],b[1:]):
            k=P[(P[:,0]>=a0)&(P[:,0]<=a1)]
            if len(k):md=(k[:,1].min()+k[:,1].max())/2;k=k[(k[:,1]>=md) if up else (k[:,1]<=md)]
            if len(k):r.append(k.mean(0))
        r=np.array([P[i]]+r+[P[j]]);s=r.copy()
        for _ in range(3):s[1:-1]=(s[:-2]+2*s[1:-1]+s[2:])/4
        out.append(s)
    return out
FOLD=(1.,1.)   # height and depth of the fold, one as on the first woman
def lidfold(B):
    """a soft fold above each upper lid, deepest over the middle and running out towards both corners"""
    from body import nrm
    n=nrm(B.a,B.f)
    for sd in(-1,1):
        up,_=rim(B,sd);P=pol((B.a*[sd,1,1]-B.e)/B.R);a0,a1=up[0,0],up[-1,0];cf=np.polyfit((up[:,0]-a0)/(a1-a0),up[:,1],5)
        if hasattr(B,'lidcurve'):a0,a1,cf=B.lidcurve   # read from the lid's own row of points
        t=(P[:,0]-a0)/(a1-a0);d=P[:,1]-np.polyval(cf,np.clip((P[:,0]-a0)/(a1-a0),0,1));h=(.235+.075*np.sin(np.clip(t,0,1)*math.pi))*FOLD[0];w=ss(.02,.30,t)*(1-ss(.72,1.0,t))*(P[:,2]<2.)*(B.a[:,0]*sd>0)*(P[:,2]>1.0)
        B.a=B.a+n*(w*B.R*FOLD[1]*(-.052*np.exp(-((d-h)/.050)**2)+.018*np.exp(-((d-h-.13)/.09)**2)))[:,None]
def ducts(B,m):
    """a small round pink mound in the inner corner of each eye, with a softer fold of wet skin beside the ball"""
    for sd in(-1,1):
        up,lo=rim(B,sd);tip=(car(up[:1])[0]+car(lo[:1])[0])/2;u,v=np.meshgrid(np.linspace(0,2*math.pi,33)[:-1],np.linspace(0,math.pi,18));S=np.stack([np.sin(v)*np.cos(u),np.sin(v)*np.sin(u),np.cos(v)],-1).reshape(-1,3);F=[(i*32+j,i*32+(j+1)%32,(i+1)*32+(j+1)%32,(i+1)*32+j) for i in range(17) for j in range(32)]
        for c,r in(((.130,.030,-.015),(.125,.125,.120)),((.240,.095,.0),(.120,.130,.160))):
            p=S*r;p[:,2]*=1-.35*np.clip(-p[:,0]/r[0],0,1);p+=.006*np.sin(S*7+1);p=p+tip+c;obj('wet',(B.e+p*B.R)*[sd,1,1],F,m)
def rejoin(B):
    J=np.array(B.join)
    for i,t_ in enumerate((.25,.5,.75)):B.a[J[:,2+i]]=B.a[J[:,0]]*(1-t_)+B.a[J[:,1]]*t_
def tearline(B,high=.026,n=128):
    """the thin line of tears where each lid meets the ball: a narrow, hollow strip from the inner edge of the lid down on to the ball, about a third of a millimetre high, closed round both corners, so that no dark slit is left between the ball and the lid"""
    from wear import mat,lin
    m=mat('wettear',lin('#b79c8f'),.04,spec=.9)
    for sd in(-1,1):
        P=pol((B.a[(B.rw[:,0]<-.42)&(B.rw[:,0]>-2.2)&(B.a[:,0]*sd>0)]*[sd,1,1]-B.e)/B.R);P=P[(abs(P[:,0])<1.5)&(P[:,2]<1.35)];x0,x1=P[:,0].min(),P[:,0].max();c=np.array([(x0+x1)/2,0.]);k=abs(P[:,0]-c[0])<.12;u=P[k,1];c[1]=(u[u>u.mean()].min()+u[u<u.mean()].max())/2;hx,hy=(x1-x0)/2,max(u[u>u.mean()].min()-c[1],.05)
        q=(P[:,:2]-c)/[hx,hy];g=np.arctan2(q[:,1],q[:,0]);d=np.linalg.norm(q,axis=1);L=np.zeros((n,3))
        for i,t in enumerate(np.linspace(-math.pi,math.pi,n,endpoint=False)):
            w=abs((g-t+math.pi)%(2*math.pi)-math.pi);j=np.nonzero(w<max(.06,np.sort(w)[3]))[0];L[i]=P[j[d[j].argmin()]]
        L[:,0]=np.clip(L[:,0],x0+.17,x1-.07)   # not out into the creases past the corners
        for _ in range(3):L=(np.roll(L,1,0)+2*L+np.roll(L,-1,0))/4
        T=np.roll(L,-1,0)[:,:2]-np.roll(L,1,0)[:,:2];N=np.c_[-T[:,1],T[:,0]];N/=np.linalg.norm(N,axis=1)[:,None]+1e-9;r=np.maximum(L[:,2],1.006);R=[]
        for s_ in(-.5,0,.25,.55,1.):   # from under the edge of the lid to the ball, hollow like a drop between two walls
            p=L.copy();p[:,:2]+=N*high*s_;p[:,2]=1.0015+(r-1.0015)*(1-max(s_,0))**2.2;R.append((car(p)*B.R+B.e)*[sd,1,1])
        R=np.concatenate(R);F=[(a*n+j,a*n+(j+1)%n,(a+1)*n+(j+1)%n,(a+1)*n+j) for a in range(4) for j in range(n)];obj('wet',R,F if sd>0 else [f[::-1] for f in F],m)
def wetedge(B,m):
    """the wet pink line along both lids and the mound in the inner corner: the lining of the lids itself, so its edge is as even as theirs"""
    from body import nrm
    f=B.f;r=B.rw[:,0];q=r[f];on=(q.max(1)<8)&(q.mean(1)<-.42)&(q.mean(1)>-2.9);U,iv=np.unique(f[on],return_inverse=True);n=nrm(B.a,B.f);ducts(B,m)
    if getattr(B,'mixed',0) and not getattr(B,'shut',0):tearline(B)
    return obj('wet',B.a[U]+n[U]*.00003,iv.reshape(-1,4),m)
def evennormals(B,o):
    """the light runs over the join between coarse and fine skin without a line"""
    if not getattr(B,'join',None):return
    from body import nrm
    n=nrm(B.a,B.f);J=np.array(B.join);w=np.zeros(len(n));w[J.ravel()]=1;f=B.f;E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]],J[:,[0,2]],J[:,[2,3]],J[:,[3,4]],J[:,[4,1]]];dg=np.bincount(E.ravel(),minlength=len(n))
    for _ in range(2):w=np.maximum(w,.999*(np.bincount(E[:,0],w[E[:,1]],len(n))+np.bincount(E[:,1],w[E[:,0]],len(n))>0))
    for _ in range(5):
        q=np.zeros_like(n);np.add.at(q,E[:,0],n[E[:,1]]);np.add.at(q,E[:,1],n[E[:,0]]);n=n+w[:,None]*.7*(q/np.maximum(dg,1)[:,None]-n)
        for i,t in enumerate((.25,.5,.75)):n[J[:,2+i]]=n[J[:,0]]*(1-t)+n[J[:,1]]*t
        n/=np.maximum(np.linalg.norm(n,axis=1),1e-9)[:,None]
    o.data.normals_split_custom_set_from_vertices(n.tolist())
