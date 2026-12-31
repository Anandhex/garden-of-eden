"""the old orc's face when it moves: his lids close over the ball, and his smile pulls at the corners outside the tusks. The approved face is the starting point and is never changed itself"""
from wear import *
import womanlive as W
def edges(B,sd):
    """the opening of one eye, seen from the ball: for steps across it, how high (as an angle round the ball) the skin begins above and below"""
    q=(B.a*[sd,1,1]-B.e)/B.R;k=(np.linalg.norm(q,axis=1)<3.2)&(q[:,1]<.9);f=B.f[k[B.f].all(1)];U_,iv=np.unique(f,return_inverse=True);bv=BVHTree.FromPolygons([tuple(p) for p in q[U_]],[tuple(map(int,h)) for h in iv.reshape(-1,4)])
    X=np.linspace(-1.6,1.6,81);T=np.linspace(-1.1,1.1,221);O=np.zeros((len(X),len(T)),bool)
    for i,x in enumerate(X):
        for j,t in enumerate(T):
            d=V((0,math.cos(t),-math.sin(t)));o=V((x,0,0))-d*3.1;s=math.sqrt(max(1-x*x,0));O[i,j]=bv.ray_cast(o,d,3.1-max(s,.25))[0] is None
    j0=int(np.argmin(abs(T-T[O[40]].mean())));lo,hi=np.full(len(X),np.nan),np.full(len(X),np.nan);jm=j0
    for r in(range(40,81),range(39,-1,-1)):
        jm=j0;wl=np.nan
        for i in r:
            c=np.nonzero(O[i])[0]
            if not len(c):break
            c=c[np.argmin(abs(c-jm))];
            if abs(c-jm)>25:break
            a=b=c
            while a>0 and O[i,a-1]:a-=1
            while b<len(T)-1 and O[i,b+1]:b+=1
            if i!=40 and not np.isnan(wl) and T[b]-T[a]>wl+.12 or abs(X[i])>1.36:break
            lo[i],hi[i]=T[a],T[b];jm=(a+b)//2;wl=T[b]-T[a]
    ok=~np.isnan(lo);X=X[ok];U=hi[ok]+.03;L=lo[ok]-.03;print('>> opening',sd,'from',X[0].round(2),'to',X[-1].round(2),'widest',(U-L).max().round(2));X=np.r_[X[0]-.06,X,X[-1]+.06];U=np.r_[(U[0]+L[0])/2,U,(U[-1]+L[-1])/2];L=np.r_[U[0],L,U[-1]]
    for _ in range(2):U[1:-1]=(U[:-2]+2*U[1:-1]+U[2:])/4;L[1:-1]=(L[:-2]+2*L[1:-1]+L[2:])/4
    return X,U,L
def even(B,w,n):
    """draws the skin smooth where w says so, along the skin itself; the points between the corners of a coarser face stay on their line"""
    z=w>0
    for _ in range(4):z[np.unique(B.f[z[B.f].any(1)])]=True
    f=B.f[z[B.f].any(1)];E=np.unique(np.sort(np.concatenate([f[:,[i,(i+1)%4]] for i in range(4)]),1),axis=0);u,iv=np.unique(E,return_inverse=True);iv=iv.reshape(-1,2);P=B.a[u];k=w[u][:,None];dg=np.bincount(iv.ravel(),minlength=len(u))[:,None];ix=np.full(len(B.a),-1);ix[u]=np.arange(len(u));J=ix[np.asarray(B.join)];J=J[(J>=0).all(1)]
    for _ in range(n):
        M=np.stack([np.bincount(iv[:,0],P[iv[:,1],i],len(u))+np.bincount(iv[:,1],P[iv[:,0],i],len(u)) for i in range(3)],1)/dg;P=P+(M-P)*k
        for i,t in enumerate((.25,.5,.75)):P[J[:,2+i]]=P[J[:,0]]*(1-t)+P[J[:,1]]*t
    B.a=B.a.copy();B.a[u]=P
def shut(B,D,close,A0,A1):
    """an old, heavy lid: what hung over the eye is drawn out over the ball and leaves only a soft crease"""
    e,R=B.e,B.R;w=np.zeros(len(B.a))
    for sd in(-1,1):
        X,U,L=D[sd];q=(B.a*[sd,1,1]-e)/R;q0=(A0*[sd,1,1]-e)/R;x=q[:,0];t=np.arctan2(q[:,2],-q[:,1]);t0=np.arctan2(q0[:,2],-q0[:,1]);r=np.linalg.norm(q,axis=1);C=np.interp(x,X,L+W.LINE(X)*(U-L));m=(B.a[:,0]*sd>.002)&(q[:,1]<.35)&(r<2.6)&(r>1.0)&(t0>np.interp(x,X,(U+L)/2))
        w=np.maximum(w,m*ss(.05,.16,t-C)*(1-ss(.55,.95,t-C))*ss(X[0]-.35,X[0]+.1,x)*(1-ss(X[-1]+.05,X[-1]+.35,x))*(1-ss(1.9,2.5,r)))
    w2=np.zeros(len(B.a))
    for sd in(-1,1):X,U,L=D[sd];q=(B.a*[sd,1,1]-e)/R;x=q[:,0];t=np.arctan2(q[:,2],-q[:,1]);C=np.interp(x,X,L+W.LINE(X)*(U-L));w2=np.maximum(w2,(B.a[:,0]*sd>.002)*(q[:,1]<.4)*(np.linalg.norm(q,axis=1)<2.6)*np.exp(-((x-1.02)/.26)**2-((t-C)/.24)**2))
    even(B,w*.85,220);even(B,w2*.8,60)
    for sd in(-1,1):
        q=(B.a*[sd,1,1]-e)/R;r=np.linalg.norm(q,axis=1);k=(w>0)&(B.a[:,0]*sd>0)&(r<1.05);B.a[k]=(q[k]/r[k][:,None]*1.05*R+e)*[sd,1,1]
def left(B,sd,X0,C):
    """what is still open once the lids have come down"""
    q=(B.a*[sd,1,1]-B.e)/B.R;k=(np.linalg.norm(q,axis=1)<3.2)&(q[:,1]<.9);f=B.f[k[B.f].all(1)];U_,iv=np.unique(f,return_inverse=True);bv=BVHTree.FromPolygons([tuple(p) for p in q[U_]],[tuple(map(int,h)) for h in iv.reshape(-1,4)]);X=np.linspace(X0[0],X0[-1],70);U=[];L=[]
    for x in X:
        c=np.interp(x,X0,C);T=c+np.linspace(-.30,.45,76);s=max(math.sqrt(max(1-x*x,0)),.25);o=[bv.ray_cast(V((x,0,0))-V((0,math.cos(t),-math.sin(t)))*3.1,V((0,math.cos(t),-math.sin(t))),3.1-s)[0] is None for t in T];o=np.nonzero(o)[0];o=o[abs(o-o[np.argmin(abs(T[o]-c))])<=12] if len(o) else o;o=T[o] if len(o) and abs(T[o]-c).min()<.16 else [];o=np.array(o);U.append(o.max()+.04 if len(o) else c+.002);L.append(o.min()-.04 if len(o) else c-.002)
    U,L=np.array(U),np.array(L);print('>> still open',sd,(U-L).max().round(3));U=np.convolve(np.pad(U,2,'edge'),[.1,.2,.4,.2,.1],'valid');L=np.convolve(np.pad(L,2,'edge'),[.1,.2,.4,.2,.1],'valid');return X,U,L
W.LINE=lambda x:.14+.36*ss(.35,1.15,x)
def blink(B):
    A0,A1=B.a.copy(),B.a1.copy();D={sd:edges(B,sd) for sd in(-1,1)};C={sd:D[sd][2]+W.LINE(D[sd][0])*(D[sd][1]-D[sd][2]) for sd in D};W.unfold=lambda *a:None;W.edges=lambda B_,sd:D[sd];W.lids(B,1.)
    shut(B,D,1.,A0,A1)
    for turn in range(2):   # what is still open is closed by drawing both edges to the line where they meet
        for sd in D:
            X,U,L=left(B,sd,D[sd][0],C[sd]);q=(B.a*[sd,1,1]-B.e)/B.R;x=q[:,0];t=np.arctan2(q[:,2],-q[:,1]);rho=np.hypot(q[:,1],q[:,2]);c=np.interp(x,D[sd][0],C[sd]);u=np.maximum(np.interp(x,X,U,left=-9,right=-9)-c,0);l=np.maximum(c-np.interp(x,X,L,left=9,right=9),0);g=(B.a[:,0]*sd>.002)*(q[:,1]<.4)*(1-ss(2.0,2.6,np.linalg.norm(q,axis=1)))
            up=t>c;n=t+g*np.where(up,-np.minimum(u,t-c+.02)*(1-ss(.0,.55,t-c-u)),np.minimum(l,c-t+.0)*(1-ss(.0,.40,c-t-l)));k=abs(n-t)>1e-4;B.a[k]=(np.c_[x,-rho*np.cos(n),rho*np.sin(n)][k]*B.R+B.e)*[sd,1,1]
    # the skin below the corner lies smooth, and two faint creases show how often the lid has folded
    w=np.zeros(len(B.a));e,R=B.e,B.R
    for sd in D:
        q=(B.a*[sd,1,1]-e)/R;x=q[:,0];t=np.arctan2(q[:,2],-q[:,1])-np.interp(q[:,0],D[sd][0],C[sd]);w=np.maximum(w,(B.a[:,0]*sd>.002)*(q[:,1]<.5)*(np.linalg.norm(q,axis=1)<2.6)*ss(.45,.75,x)*(1-ss(1.35,1.6,x))*ss(-.75,-.5,t)*(1-ss(-.10,-.04,t)))
    even(B,w*.7,50)
    for sd in D:
        q=(B.a*[sd,1,1]-e)/R;x=q[:,0];r=np.linalg.norm(q,axis=1);t=np.arctan2(q[:,2],-q[:,1])-np.interp(x,D[sd][0],C[sd]);d=((np.exp(-((t-.30-.05*x)/.030)**2)*.020+np.exp(-((t-.47+.04*x)/.035)**2)*.014)*ss(-.95,-.45,x)*(1-ss(.75,1.15,x)))*(B.a[:,0]*sd>.002)*(r<1.7)*(r>1.0)*(q[:,1]<0);B.a-=(q/r[:,None]*d[:,None]*R)*[sd,1,1]
def live(B,how):
    from body import nrm
    a=B.a.copy()
    if how=='blink':blink(B);B.shut=1
    if how=='smile':smile(B,1.)
    n0,n1=(np.cross(q[B.f[:,2]]-q[B.f[:,0]],q[B.f[:,3]]-q[B.f[:,1]]) for q in(a,B.a));print('>>',how,'moves the skin by up to',round(float(np.linalg.norm(B.a-a,axis=1).max())*1000,1),'mm; faces turned over',int(((n0*n1).sum(1)<0).sum()));B.n1=nrm(B.a1,B.f1);B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1])
def smile(B,t):
    """a slow, crooked, closed smile: the corners go out and up past the tusks, the cheeks rise and push the lower lids, and a deep line runs from the nose round the mouth. The tusks stand in the jaw and stay where they are"""
    for v_ in('a','a1'):
        p=getattr(B,v_).copy();x=abs(p[:,0]);sg=np.sign(p[:,0]);y,z=p[:,1],p[:,2];s=t*np.where(p[:,0]>0,1.,.86);fr=1-ss(-.075,-.035,y);g=lambda cx,cz,sx,sz:np.exp(-((x-cx)/sx)**2-((z-cz)/sz)**2)*fr;q=p.copy()
        c=g(.0455,MZ,.0170,.0165);l=np.exp(-((z-MZ)/.0125)**2)*(1-ss(.036,.056,x))*fr;q[:,0]+=sg*s*(.0050*c+.0016*l*np.clip(x/.034,0,1));q[:,2]+=s*(.0090*c-.0008*l*(1-ss(0,.022,x)));q[:,1]+=s*(.0030*c+.0012*l)
        ch=g(.0560,CZ,.0215,.0190);q[:,2]+=s*.0068*ch;q[:,1]-=s*.0054*ch;q[:,0]+=sg*s*.0020*ch
        lx=np.interp(z,[MZ-.022,MZ-.006,MZ+.012,MZ+.030,MZ+.046],[.0585,.0600,.0570,.0480,.0360]);d=x-lx;run=ss(MZ-.020,MZ-.004,z)*(1-ss(MZ+.032,MZ+.046,z))*fr;q[:,1]+=s*(.0036*np.exp(-(d/.0032)**2)-.0014*np.exp(-((d-.0075)/.0050)**2))*run   # the line round the mouth, and the cheek that swells beside it
        setattr(B,v_,q)
    W.edges=edges;W.unfold=lambda *a:None;W.lids(B,0,.15*t)
MZ,CZ=1.547,1.585
def follow(B,A0,obs):
    """lashes, the wet edge of the lids and the brows go with the skin they grow from"""
    m=np.nonzero((A0[:,1]<-.03)&(A0[:,2]>1.50))[0];kd=mathutils.kdtree.KDTree(len(m));[kd.insert(V(A0[i]),int(i)) for i in m];kd.balance();D=B.a-A0
    for o in obs:
        if o.type!='MESH':print('>> not a mesh',o.name);continue
        M=np.array(o.matrix_world);P=np.array([list(o.matrix_world@v.co) for v in o.data.vertices]);h=[kd.find_n(V(p),90 if o.name.startswith('wet') else 6) for p in P];near=np.array([q[0][2] for q in h]);d=np.array([np.average([D[a[1]] for a in q],0,[1/(a[2]+1e-4) for a in q]) for q in h])
        E=np.array([e.vertices[:] for e in o.data.edges]);lb=np.arange(len(P))   # each hair goes as one piece, by its root, and turns round the ball with the lid
        while o.name.startswith(('lash','brow')):
            l=lb.copy();np.minimum.at(lb,E[:,0],l[E[:,1]]);np.minimum.at(lb,E[:,1],l[E[:,0]]);lb=lb[lb]
            if (lb==l).all():break
        if o.name.startswith(('lash','brow')):
            for a in np.unique(lb):
                k=np.nonzero(lb==a)[0];r=k[near[k].argsort()[:max(3,len(k)//6)]];p0=P[r].mean(0);dd=d[r].mean(0);sd=1 if p0[0]>0 else -1;e=B.e*[sd,1,1]
                if o.name.startswith('lash'):
                    an=lambda q:math.atan2(q[2]-e[2],-(q[1]-e[1]));w=an(p0+dd)-an(p0);w=max(w*3.2,-1.75) if w<-.12 else w;c,s=math.cos(w),math.sin(w);Q=P[k]-p0;P[k]=p0+dd+np.c_[Q[:,0],Q[:,1]*c+Q[:,2]*s,-Q[:,1]*s+Q[:,2]*c]
                else:P[k]+=dd
        else:
            P+=d
            if getattr(B,'shut',0):x=(abs(P[:,0])-B.e[0])/B.R;P[:,1]+=.0030*(1-ss(-1.0,-.70,x));P[:,2]-=.0004*(1-ss(-1.0,-.70,x))   # the little mound in the inner corner goes in behind the lids
        o.data.vertices.foreach_set('co',((P-M[:3,3])@np.linalg.inv(M[:3,:3]).T).ravel());o.data.update()
