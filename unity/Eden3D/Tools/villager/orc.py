"""the orc's own skull: low braincase under a heavy brow, broad cheekbones, short wide nose, deep jaw with tusks (after gorilla and boar skulls), on a thick neck with sloping shoulders"""
from folk import *
def orcish(o):
    sg=np.where(CV[:,0]<0,-1.,1.);q=np.c_[o[:,0]*sg,o[:,1:]];X=CX;x,y,z=X.T;notear=1-EAR*ss(.078,.092,x)
    def mv(c,r,d,p=1.):w=np.exp(-((((X-np.array(c))/np.array(r))**2).sum(1))**p);q[:]=q+w[:,None]*np.array(d)*(1 if c[0] else [0,1,1])
    def sc(c,r,k,p=1.):i=np.linalg.norm(X-np.array(c),axis=1).argmin();C=q[i].copy();C[0]=C[0] if c[0] else 0;w=np.exp(-((((X-np.array(c))/np.array(r))**2).sum(1))**p);q[:]=q+w[:,None]*(q-C)*(np.array(k)-1)
    # braincase lower, sloping back from the brow
    w=ss(1.480,1.640,z)*notear;q[:,2]-=.034*w;q[:,1]+=.016*ss(1.505,1.58,z)*ss(-.02,-.10,y);mv((.080,-.010,1.540),(.050,.090,.045),(-.0070,0,-.0040))
    mv((.036,-.136,1.497),(.050,.036,.024),(.002,-.0085,-.0015));mv((0,-.142,1.492),(.026,.034,.030),(0,-.0095,-.0020));mv((0,-.148,1.462),(.016,.034,.024),(0,-.0070,0));mv((.017,-.138,1.474),(.014,.028,.018),(0,-.0055,0));mv((.080,-.095,1.488),(.030,.040,.024),(.0050,-.0020,0))   # one thick rounded ridge over both eyes, running down into the nose without a step
    # cheekbones broad and forward, hollow under them
    mv((.080,-.082,1.434),(.026,.040,.015),(.0110,-.0060,.0010));mv((.070,-.088,1.396),(.022,.036,.018),(-.0040,.0040,0))
    # the whole mouth part comes forward and is wide
    w=np.exp(-((x/.062)**4+((z-1.376)/.044)**4))*ss(-.06,-.11,y);q[:,1]-=.0260*w;q[:,0]*=1+.14*w
    # nose: short, wide, flat, nostrils turned forward
    nc=(0,-.139,1.421);sc(nc,(.034,.045,.024),(1.28,.70,.90));mv((0,-.156,1.416),(.016,.026,.012),(0,.0040,.0050));mv((.019,-.140,1.413),(.012,.022,.011),(.0040,-.0010,.0015));mv((0,-.148,1.444),(.013,.030,.012),(0,-.0010,0))
    # jaw: deep, square, wider than the brow; the under lip pushed out where the tusks stand
    mv((.074,-.040,1.362),(.034,.060,.032),(.0060,-.002,-.0080));mv((.040,-.105,1.340),(.034,.045,.022),(.0080,-.0060,-.0060));mv((0,-.126,1.336),(.036,.040,.022),(0,-.0220,-.0035));mv((.050,-.090,1.342),(.030,.044,.024),(.0010,-.0120,-.0010))
    mv((.024,-.142,1.366),(.012,.022,.012),(.0010,-.0050,.0010));mv((.026,-.140,1.388),(.012,.022,.010),(.0010,-.0030,.0022));mv((0,-.148,1.367),(.022,.024,.009),(0,-.0030,.0010))
    # both lower tusks stand up out of the jaw: the under lip is pushed out round their roots, the upper lip is lifted over them
    mv((.0245,-.146,1.3650),(.0155,.026,.0120),(.0008,-.0135,.0030));mv((.0245,-.142,1.3880),(.0110,.022,.0085),(0,.0030,.0046));mv((.0245,-.135,1.350),(.012,.024,.012),(0,-.0040,0))
    # age: what was firm hangs. Bags under the eyes, a hooded brow, cheeks that slide into jowls, a loose throat, hollow temples, long ear lobes
    mv((.042,-.128,1.441),(.019,.024,.0065),(0,-.0042,-.0016));mv((.060,-.122,1.482),(.020,.028,.011),(.001,-.0008,-.0012));mv((.060,-.098,1.394),(.026,.036,.018),(.0020,-.0050,-.0070));mv((.056,-.086,1.336),(.026,.040,.018),(.0070,-.0020,-.0110))
    mv((0,-.080,1.306),(.026,.044,.022),(0,-.0070,-.0110));mv((.020,-.085,1.300),(.012,.040,.026),(.0010,-.0050,-.0040));mv((.086,-.075,1.500),(.022,.040,.022),(-.0055,.0020,0));mv((.100,-.010,1.412),(.016,.024,.014),(.0020,0,-.0060));mv((0,-.157,1.412),(.018,.024,.012),(0,-.0020,-.0034))
    # neck and the slope from it to the shoulders
    t=np.exp(-(((X-[.085,.030,1.255])/[.075,.080,.060])**2).sum(1));q[:,2]+=.030*t;q[:,1]+=.004*t;mv((.070,.030,1.300),(.050,.070,.050),(.016,.004,.004));mv((0,.060,1.300),(.050,.060,.060),(0,.016,0))
    # the head carried forward and low
    h=ss(1.265,1.345,z)*(x<.16)
    q[:,0]*=sg
    F_=np.concatenate([FQ[:,[0,1]],FQ[:,[1,2]],FQ[:,[2,3]],FQ[:,[3,0]]]);dg=np.bincount(F_.ravel(),minlength=len(q)).astype(float);wn=np.exp(-((z-1.285)/.040)**4)*(x<.15)*notear
    for _ in range(10):
        a=np.zeros_like(q);np.add.at(a,F_[:,0],q[F_[:,1]]);np.add.at(a,F_[:,1],q[F_[:,0]]);q+=(.6*wn)[:,None]*(a/np.maximum(dg,1)[:,None]-q)
    # one slope of muscle from the back of the skull over the neck to the shoulders and the upper back
    w=np.exp(-(((np.c_[x,y,z]-[0,.075,1.300])/[.075,.050,.070])**2).sum(1));q[:,1]+=.014*w;q[:,2]+=.006*w;wt=np.exp(-(((X-[.030,.075,1.285])/[.150,.085,.095])**2).sum(1)**2)*ss(-.015,.020,y)*notear
    for _ in range(170):
        a=np.zeros_like(q);np.add.at(a,F_[:,0],q[F_[:,1]]);np.add.at(a,F_[:,1],q[F_[:,0]]);q+=(.6*wt)[:,None]*(a/np.maximum(dg,1)[:,None]-q)
    return point(q,.012,.020,.012,front=-.022)
def thick(o):
    """heavy limbs: calves, ankles, wrists, hands and fingers all grow outwards from their own skin, and the waist with them"""
    from body import nrm,nb
    n=nrm(o,FQ);x,y,z=CX.T;G=lambda v,c,r:np.exp(-((v-c)/r)**2);s=arm_s(CV);arm=(x>.19)&(z<1.25)&(z>.60);leg=(z<.62)&~arm
    k=leg*(.015*G(z,.35,.11)*(1+.5*np.clip(n[:,1],0,1))+.0125*G(z,.105,.060)+.004*(z<.06))+arm*(.0045*ss(.24,.32,s)+.0080*G(s,.380,.040)+.0016*ss(.40,.44,s))+(~arm&~leg)*.016*G(z,1.02,.10)*(x<.19)
    for _ in range(4):k=.5*k+.5*nb(k[:,None])[:,0]
    return o+n*k[:,None]
def orcbody2(o):return orcish(thick(arms(bull(broad(o,.22,.20,.018),.52),.18)))
ORC=dict(M_,after=orcbody2,head=.98,eye=.80,elh=.86,tilt=.02,almond=(.06,-.05),nose=(1.05,.86,.95),noseup=.002,jaw=.05,chin=(0,-.004,-.006),cheek=.003,brow=-.010,bone=1.2,mouth=(1.16,1.05,.95),smile=-.0010,ear=.86,lidtop=.16,uneven=2.2,crooked=1.6,ek=.92,eyedx=-.0008,azwide=.06,hand=.86)
def tusks(B):
    """two lower tusks, rooted in the jaw. The one on his right is the thicker, and broke off long ago"""
    L=[]
    for sd,k,n,w_ in((-1,.80,14,.86),(1,1.,18,1.)):
        m=np.linalg.norm(B.c1-np.array([sd*.0245,-.146,1.3690]),axis=1).argsort()[:6];p=B.a1[m].mean(0)+([.0030,.0025,0] if sd<0 else 0);P=spline([p+[0,.0150+.004*(sd<0),-.0140],p+[0,.0100+.003*(sd<0),-.002],p+[sd*.0010,.0066,.0080],p+[sd*.0032*k,.0026,.0210*k],p+[sd*.0050*k,.0052,.0370*k]],18);t=np.linspace(0,1,18);r=.0106*w_*np.interp(t,[0,.25,.5,.75,1],[1.08 if sd>0 else .8,1,.80 if sd>0 else .86,.52 if sd>0 else .68,.05]);L.append((P[:n],r[:n],r[:n]*.92,np.tile([0,-1.,0],(n,1))))
    return L
def rings(name,rows,m,n=40,flat=()):
    """a closed skin over rings of points; at the rings named in flat the edge stays hard"""
    Vv=[];F=[];b=None
    for i,r in enumerate(rows):
        Vv.append(r);a=(len(Vv)-1)*n
        if b is not None:F+=[(b+j,b+(j+1)%n,a+(j+1)%n,a+j) for j in range(n)]
        if i in flat:Vv.append(r);a+=n
        b=a
    F.append(tuple(b+j for j in range(n)));return obj(name,np.concatenate(Vv),F,m)
def tuskset(B,ivory,iron):
    """the whole tusk; and the broken one, thick, its end snapped off in splinters with a hollow inside, held together by a band of iron hammered round it"""
    T=tusks(B);tubes('tusk',T[1:],ivory,18);P,r,_,_=T[0];n=40;a=np.arange(n)/n*2*math.pi;d=np.gradient(P,axis=0);d/=np.linalg.norm(d,axis=1)[:,None];rs=np.random.RandomState(3)
    def ring(i,k,up=0.):
        f=float(i);c=np.array([np.interp(f,np.arange(len(P)),P[:,j]) for j in range(3)]);t=np.array([np.interp(f,np.arange(len(P)),d[:,j]) for j in range(3)]);t/=np.linalg.norm(t);s_=np.cross(t,[0,-1,0]);s_/=np.linalg.norm(s_);u=np.cross(s_,t);q=np.interp(f,np.arange(len(P)),r)*k
        q=q*(1+.018*np.sin(3*a+1)+.012*np.sin(7*a));return c+np.cos(a)[:,None]*s_*np.asarray(q)[:,None]+np.sin(a)[:,None]*u*np.asarray(q)[:,None]*.95+np.asarray(up)[...,None]*t if np.ndim(up) else c+np.cos(a)[:,None]*s_*q[:,None]+np.sin(a)[:,None]*u*q[:,None]*.95
    E=len(P)-1;j=.0030*np.sin(a+2.4)+.0030*np.abs(np.sin(a*2.5+1))-.0012+rs.uniform(-.0007,.0007,n);j=np.maximum(j,-.0026);rows=[ring(i,1) for i in np.linspace(0,E,16)]+[ring(E,1,.0010+j),ring(E,.80,.0006+j*.75),ring(E,.52,-.0016+j*.4),ring(E,.25,-.0036+0*j)]
    rings('tusk_broken',rows,ivory,n,(16,17));b0,b1=E-2.9,E-1.0;w=1.0;R_=lambda i,k:ring(i,k)
    rings('tuskcap',[R_(b0,1.0),R_(b0,1.15),R_(b0+.12,1.19),R_(b1-.12,1.20),R_(b1,1.16),R_(b1,1.0)],iron,n,(1,2,3,4))
    c=ring((b0+b1)/2,1.21);t=c-c.mean(0)
    for g_ in(.62,.88):   # two small rivets where its ends overlap
        k=int(g_*n)%n;o=c[k];q=t[k]/np.linalg.norm(t[k]);tubes('tuskcap_r',[(np.array([o-q*.0008,o+q*.0007,o+q*.0012]),np.array([.0013,.0013,.0006]),np.array([.0013,.0013,.0006]),np.tile([0,0,1.],(3,1)))],iron,10)
FINGERS=((359,285,284),(278,283,282),(277,279,272),(280,274,275),(281,286,276))   # thumb to little finger: root, middle, end
def handwork(B):
    """knuckles, tapered fingers and creases over the joints; B.nails: where a nail lies on each"""
    B.nails=[]
    for v_,f_,rep in(('a1','f1',4),('a','f',16)):
        p=getattr(B,v_).copy();f=getattr(B,f_);fs=np.repeat(FS,rep)
        for sd in(-1,1):
            side=p[f][:,:,0].mean(1)*sd>0
            for fi,(r0,r1,r2) in enumerate(FINGERS):
                S_=[np.unique(f[(fs==q)&side]) for q in(r0,r1,r2)];pal=np.unique(f[(fs==273)&side]);cen=lambda a,b:p[np.intersect1d(a,b)].mean(0)
                j1=cen(S_[0],pal);j2=cen(S_[0],S_[1]);j3=cen(S_[1],S_[2]);d=j3-j2;d/=np.linalg.norm(d);e=p[S_[2]];tip=j3+d*((e-j3)@d).max();ax=np.array([j1,j2,j3,tip]);L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(ax,axis=0),axis=1))]
                near=np.nonzero((np.linalg.norm(p-j1,axis=1)<.055))[0];ix=np.unique(np.r_[S_[0],S_[1],S_[2]]);own=np.zeros(len(p));own[ix]=1;ix=np.unique(np.r_[ix,near]);q=p[ix]
                A=ax[:-1];E=np.diff(ax,axis=0);X=q[:,None]-A[None];u=(X*E).sum(2)/(E**2).sum(1);u=np.c_[u[:,0],np.clip(u[:,1],0,1),np.maximum(u[:,2],0)];u[:,0]=np.minimum(u[:,0],1);u[:,2]=np.minimum(u[:,2],1);dd=np.linalg.norm(X-u[...,None]*E,axis=2);k=dd.argmin(1);n_=np.arange(len(q));t=L[k]+u[n_,k]*(L[k+1]-L[k]);c=A[k]+u[n_,k][:,None]*E[k];rv=q-c;r=np.linalg.norm(rv,axis=1)+1e-9;o=own[ix]
                bk=np.array([sd*1.,0,0]) if fi else np.array([sd*.70,-.70,0]);D=bk-(bk@d)*d;D/=np.linalg.norm(D)
                if not fi:C_=e-e.mean(0);C_=C_-(C_@d)[:,None]*d;vv=np.linalg.svd(C_,full_matrices=False)[2][1];D=vv*np.sign(vv@D)   # the thumb is flat: its nail lies on the broad side
                up=np.clip((rv@D)/r,-1,1);w=ss(-.1,.75,up);T_=t/L[3];h=1. if fi else 1.1;R_=float(np.median(r[(o>0)&(abs(t-L[1])<.010)]))
                g=lambda at,wd:np.exp(-((t-at)/wd)**2);G=np.zeros(len(q));z_=o*(1-.24*ss(.12,1.0,T_)-.05*(g((L[1]+L[2])/2,.010)+g(L[1]*.55,.012)))+(1-o);nr=q-c+(z_-1)[:,None]*rv
                G+=o*(.0022*g(L[1],.0085)+.0015*g(L[2],.007))*(.45+.55*w)*h                                    # the joints stand out all round, most on the back
                if fi:lat=np.linalg.norm(rv-(rv@D)[:,None]*D,axis=1);G+=.0078*g(0,.0125)*np.exp(-(lat/(.85*R_))**2)*ss(.1,.6,up)+.0016*ss(-.050,-.008,t-0*L[0])*0
                for a_ in(-.0042,0,.0042):G-=o*.0008*(g(L[1]+a_,.0011))*w                                        # creases over the middle joint
                for a_ in(-.0024,.0024):G-=o*.0006*g(L[2]+a_,.0010)*w
                G-=o*(.0014*g(L[1],.0018)+.0012*g(L[2],.0016)+.0012*g(L[1]*.35,.002))*ss(.2,.8,-up)
                p[ix]=c+nr*(1+G/r)[:,None] if 0 else c+nr+rv/r[:,None]*G[:,None]
                if v_=='a':
                    m=ix[(o>0)&(t>L[2])];B.nails.append((sd,fi,j3,tip,d,D,m))
        setattr(B,v_,p)
    from body import nrm;B.n1=nrm(B.a1,B.f1);return B
def nails(B,m):
    """thick, ridged old nails, set into the ends of the fingers"""
    bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);rs=np.random.RandomState(2)
    for sd,fi,j3,tip,d,D,ix in B.nails:
        S_=np.cross(D,d);l=np.linalg.norm(tip-j3);e=B.a[ix];wd=np.ptp((e-j3)@S_)*.36;a0=j3+d*l*.36;ln=l*(.50 if fi else .40);wd*=1 if fi else .85;nu,nv=9,9;P=np.zeros((nu,nv,3))
        for i,u in enumerate(np.linspace(0,1,nu)):
            for j,v in enumerate(np.linspace(-1,1,nv)):
                w_=wd*(1-.10*u)*(1-.30*(1-u)**3*abs(v)**2);uu=u-.10*(1-u)*(1-v*v)+.06*(1-v*v)*u;o=a0+d*ln*uu+S_*v*w_;h=bv.ray_cast(V(o+D*.05),V(-D),.10);q=np.array(h[0]) if h[0] is not None else o
                P[i,j]=q
        # an even plate a little proud of the skin, sunk at its root and sides
        for _ in range(4):P[1:-1]=(P[:-2]+2*P[1:-1]+P[2:])/4
        u=np.linspace(0,1,nu)[:,None];v=np.linspace(-1,1,nv)[None];H_=.0011*ss(0,.25,u)*np.ones_like(v)-.0010*(1-ss(0,.12,u))-.0009*abs(v)**5+.00012*np.sin(v*23+rs.uniform(0,6));P=P+D*H_[...,None];bt=P-D*.0016
        idx=lambda i,j:i*nv+j;F=[(idx(i,j),idx(i+1,j),idx(i+1,j+1),idx(i,j+1)) for i in range(nu-1) for j in range(nv-1)];N=nu*nv;F+=[tuple(N+q for q in f[::-1]) for f in F];rim=[(0,j) for j in range(nv)]+[(i,nv-1) for i in range(1,nu)]+[(nu-1,j) for j in range(nv-2,-1,-1)]+[(i,0) for i in range(nu-2,0,-1)];R_=[idx(*q) for q in rim];F+=[(R_[k],R_[(k+1)%len(R_)],N+R_[(k+1)%len(R_)],N+R_[k]) for k in range(len(R_))]
        obj('nail',np.r_[P.reshape(-1,3),bt.reshape(-1,3)],F,m)
def slack(P,sd=5):
    """old trousers: the waist sags unevenly, and the cloth lies in folds of different length and direction instead of even pleats"""
    c=P.c;p=P.p;E=np.unique(np.sort(np.concatenate([P.F[:,[i,(i+1)%4]] for i in range(4)]),1),axis=0);n=np.bincount(E.ravel(),minlength=len(p));z=c[:,2];w=ss(.50,.58,z)*(1-ss(.93,.96,z))
    for _ in range(14):q=np.zeros_like(p);np.add.at(q,E[:,0],p[E[:,1]]);np.add.at(q,E[:,1],p[E[:,0]]);p=p+(.55*w)[:,None]*(q/n[:,None]-p)
    x,y=c[:,0],c[:,1];th=np.arctan2(x,-y);g=ss(.78,.955,z);p[:,2]-=g*(.016+.013*np.cos(th-.35)+.007*np.sin(2*th+.8)+.004*np.sin(5*th)+.011*np.sin(th+.3))
    leg=np.where(abs(x)>.02,np.sign(x),0);cx=np.where(z<.80,leg*np.interp(z,[.45,.80],[.10,.085]),0)*(1-ss(.76,.84,z));r=np.c_[x-cx,y,0*x];r/=np.linalg.norm(r,axis=1)[:,None]+1e-9;a=np.arctan2(r[:,0],-r[:,1]);rs=np.random.RandomState(sd);D=np.zeros(len(p))
    for i in range(48):   # each fold: a ridge with a valley beside it, starting at the waist, the crotch or the knee
        s_=rs.choice([-1,1]);k=i%3;a0=rs.uniform(-3.1,3.1);z0=[rs.uniform(.84,.95),rs.uniform(.70,.82),rs.uniform(.48,.58)][k];L=[rs.uniform(.08,.20),rs.uniform(.08,.18),rs.uniform(.04,.09)][k];sl=[rs.normal(0,3),rs.normal(0,5),rs.normal(0,14)][k];wd=[.13,.15,.17][k]*rs.uniform(.8,1.3);u=(z0-z)/L;da=np.angle(np.exp(1j*(a-a0-sl*(z0-z))));f=np.where((u>-.2)&(u<1.1),np.sin(np.clip((u+.2)/1.3,0,1)*math.pi)**1.2,0)*((x*s_>-.01)|(z>.82))
        D+=f*rs.uniform(.0060,.0115)*(np.exp(-(da/wd)**2)-.6*np.exp(-((da-1.7*wd)/wd)**2))
    D=np.maximum(D,-.0030);p=p+r*D[:,None]*(ss(.45,.50,z))[:,None];P.p=p;return P
def hidecolour(B,o):
    """the orc's skin is never one green: brown and red under it, darker on the skull and shoulders, paler in the folds, with old scars"""
    a=o.data.color_attributes['Col'];n=len(a.data);c=np.zeros(n*4,np.float32);a.data.foreach_get('color',c);c=c.reshape(-1,4);x,y,z=B.z.T;ax=abs(x);rs=np.random.RandomState(6);n_=lambda f,k:sum(np.sin(B.z@(rs.normal(size=3)*f)+rs.uniform(0,6)) for _ in range(k))/k**.5
    big=n_(26,7);mid=n_(85,8);fine=n_(330,9);d=c[:,:3];mx=lambda d,h,w:d+(np.array(lin(h))-d)*np.asarray(w)[:,None]
    d=mx(d,'#5a4128',.34*ss(-.1,1.5,big+.5*mid));d=mx(d,'#7a3f2c',.26*ss(.3,1.8,mid-.4*big)*(z>1.0));d=mx(d,'#3c3d26',.42*ss(1.52,1.60,z)+.20*ss(.0,.10,y)*ss(1.0,1.2,z));d=mx(d,'#2f2a1a',.55*ss(1.25,1.9,fine)*ss(.2,1.2,big))
    d=d*(1+.06*fine+.05*mid)[:,None]
    red=lambda c0,r,w:w*np.exp(-(((np.c_[ax,y,z]-c0)/r)**2).sum(1));d=mx(d,'#8a4a34',red([0,-.150,1.415],[.030,.030,.014],.35)+red([.045,-.12,1.448],[.022,.03,.008],.30)+red([.115,-.01,1.44],[.02,.05,.04],.25))
    for p,q_,w in(((.030,1.525),(.056,1.412),.0019),):   # one scar, over the eye
        p,q_=np.array(p),np.array(q_);r=np.c_[x,z]-p;L=q_-p;t=np.clip(r@L/(L@L),0,1);dd=np.linalg.norm(r-t[:,None]*L+np.c_[.0016*np.sin(t*19),0*t],axis=1);d=mx(d,'#a98f74',.75*np.exp(-(dd/w)**2)*(y<-.05)*ss(0,.12,t)*ss(1,.85,t));d=mx(d,'#6b3a2a',.35*np.exp(-((dd-w*1.6)/w)**2)*(y<-.05)*ss(0,.12,t)*ss(1,.85,t))
    c[:,:3]=np.clip(d,0,1);a.data.foreach_set('color',c.ravel())
SCARS=(((.030,1.525),(.056,1.412),.0021,.0022),)
def finish(B):
    """an old hide: folds that run where the face has moved for sixty winters, each a groove with soft swellings beside it, and scars with real depth and raised edges"""
    from woman import eased
    eased(B,[((.070,-.080,1.404),(.026,.040,.026),.7,180),((.072,-.088,1.455),(.018,.040,.020),.6,50),((.094,-.050,1.484),(.034,.044,.034),.7,320)]);rs=np.random.RandomState(8);L=[];z=B.z
    def ln(P,w,a,both=True):
        for sg in((-1,1) if both else (1,)):
            q=np.array(P,float)*[sg,1];n=14;t=np.linspace(0,1,len(q));u=np.linspace(0,1,n);r=np.c_[[np.interp(u,t,q[:,i]) for i in(0,1)]].T
            for _ in range(3):r[1:-1]=(r[:-2]+2*r[1:-1]+r[2:])/4
            r+=np.cumsum(rs.normal(0,.00022,(n,2)),0);L.append((r,w*rs.uniform(.85,1.15),a*rs.uniform(.8,1.2)))
    for i,h in enumerate((1.513,1.526,1.539,1.553)):ln([(-.058+.004*i,h-.004),(-.030,h+.003),(0,h-.002),(.030,h+.003),(.058-.004*i,h-.004)],.0017,.0013-.0002*i,False)
    ln([(.007,1.474),(.0085,1.492),(.0065,1.508)],.0016,.0017);ln([(0,1.462),(.014,1.465)],.0015,.0012)
    for e_ in((.088,1.486),(.092,1.470),(.089,1.452),(.082,1.438)):ln([(.063,1.460),((.063+e_[0])/2,(1.460+e_[1])/2+.001),e_],.0013,.0010)
    for d_ in(0,.0065,.0125):ln([(.021,1.448-d_),(.036,1.4405-d_*1.15),(.054,1.445-d_*1.1)],.0013,.0011)
    # the cheek hangs: one fold from the wing of the nose round the mouth, one under the pad of the cheek, one where the jowl lies on the jaw
    ln([(.021,1.424),(.035,1.410),(.046,1.392),(.050,1.370),(.044,1.350)],.0032,.0020);ln([(.052,1.402),(.058,1.383),(.069,1.375),(.080,1.382),(.086,1.396)],.0040,.0011);ln([(.037,1.352),(.045,1.336),(.058,1.331),(.072,1.339)],.0034,.0020)
    for i in range(46):   # and finer wrinkles between them, broken and never two alike, lying the way the skin sags
        x_=rs.uniform(.050,.088);h=rs.uniform(1.345,1.432);skip=abs(x_-.070)<.016 and abs(h-1.404)<.020;l=rs.uniform(.004,.011);sl=np.interp(x_,[.050,.066,.088],[-1.1,-.1,.8])+rs.normal(0,.25);u=np.array([1,sl])/math.hypot(1,sl)*l;b=rs.normal(0,.0010);ln([(x_-u[0]/2,h-u[1]/2),(x_,h-abs(b)),(x_+u[0]/2,h+u[1]/2)],.0010,.00050*(1-.8*skip),False) if rs.rand()<.5 else ln([(-x_-u[0]/2,h+u[1]/2),(-x_,h-abs(b)),(-x_+u[0]/2,h-u[1]/2)],.0010,.00050*(1-.8*skip),False)
    for a in(.004,.011,.034):ln([(a,1.396),(a*1.05,1.388)],.0010,.0008)
    ln([(0,1.352),(.012,1.3505),(.022,1.346)],.0016,.0013)
    for h,a,b in((1.316,-.052,.040),(1.297,-.030,.058),(1.272,-.050,.022)):ln([(a,h+.010),((a+b)/2-.012,h-.003),((a+b)/2+.012,h-.004),(b,h+.009)],.0024,.0015,False)
    ln([(.016,1.322),(.019,1.300),(.013,1.272)],.0034,.0022)
    nv=np.zeros(len(z)*3);t=obj('t',B.a,B.f);t.data.vertices.foreach_get('normal',nv);bpy.data.objects.remove(t);nv=nv.reshape(-1,3);front=ss(-.030,-.055,z[:,1]);D=np.zeros(len(z));eye=ss(1.25,1.5,np.linalg.norm(np.c_[abs(B.a[:,0]),B.a[:,1:]]-B.e,axis=1)/B.R);G=np.zeros(len(z))
    def near(r):
        q=np.nonzero((front>0)&(z[:,2]>r[:,1].min()-.02)&(z[:,2]<r[:,1].max()+.02))[0];A=r[:-1];E=r[1:]-A;X=z[q][:,[0,2]][:,None]-A[None];u=np.clip((X*E).sum(2)/((E**2).sum(1)+1e-12),0,1);dd=np.linalg.norm(X-u[...,None]*E,axis=2);j=dd.argmin(1);return q,dd.min(1),(j+u[np.arange(len(q)),j])/len(A)
    for r,w,a in L:q,m,al=near(r);f=np.sin(np.clip(al,.03,.97)*math.pi)**.6;G[q]=np.maximum(G[q],a*f*np.exp(-(m/w)**2));D[q]+=.40*a*f*np.exp(-((m-2.3*w)/(1.5*w))**2)
    D=np.minimum(D,.0011)-G
    for p,e_,w,a in SCARS:
        t_=np.linspace(0,1,24)[:,None];r=np.array(p)+(np.array(e_)-p)*t_;r[:,0]+=.0016*np.sin(t_[:,0]*19);q,m,al=near(r);f=ss(0,.10,al)*ss(1,.88,al)*(.8+.2*np.sin(al*31));D[q]=D[q]*(1-f*np.exp(-(m/(2.4*w))**2))-a*f*np.exp(-(m/w)**2)+.45*a*f*np.exp(-((m-1.9*w)/(.8*w))**2)
    B.fold=G;B.a=B.a+nv*(D*front*eye)[:,None];handwork(B)
    # the under lip stands up round the root of each tusk like a collar, and is pushed out by it
    for P,r,_,_ in tusks(B):
        q=np.nonzero((z[:,2]<1.3768)&(z[:,2]>1.352)&(z[:,1]<-.115)&(z[:,0]*P[0,0]>0))[0];p=B.a[q];top=P[6,2];d=p-np.c_[np.interp(p[:,2],P[:,2],P[:,0]),np.interp(p[:,2],P[:,2],P[:,1]),p[:,2]];h=np.hypot(d[:,0],d[:,1])+1e-6;R_=r[2] if P[0,0]>0 else r[:7].max()*1.06;up=.0062 if P[0,0]>0 else .0080
        p[:,2]+=up*np.exp(-(h/(1.9*R_))**4)*ss(1.352,1.366,z[q,2])*(d[:,1]<(.004 if P[0,0]>0 else .010));k=np.maximum(0,1.13*R_-h)*(d[:,1]<(.002 if P[0,0]>0 else .009))*ss(top+.005,top-.001,p[:,2]);p[:,:2]+=(d[:,:2]/h[:,None])*k[:,None];B.a[q]=p
    from woman import eased as e_;from wear import AS,AD;el=lambda s_,o:tuple(np.array(AS)+np.array(AD)*s_+o);return e_(B,[(el(.215,[0,.02,0]),(.060,.060,.060),.75,420),(el(.408,[0,0,0]),(.040,.050,.026),.7,160),((.0245,-.146,1.366),(.019,.030,.0105),.30,3)])
