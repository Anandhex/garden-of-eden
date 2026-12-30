"""the orc's own skull: low braincase under a heavy brow, broad cheekbones, short wide nose, deep jaw with tusks (after gorilla and boar skulls), on a thick neck with sloping shoulders"""
from folk import *
def orcish(o):
    sg=np.where(CV[:,0]<0,-1.,1.);q=np.c_[o[:,0]*sg,o[:,1:]];X=CX;x,y,z=X.T;notear=1-EAR*ss(.078,.092,x)
    def mv(c,r,d,p=1.):w=np.exp(-((((X-np.array(c))/np.array(r))**2).sum(1))**p);q[:]=q+w[:,None]*np.array(d)*(1 if c[0] else [0,1,1])
    def sc(c,r,k,p=1.):i=np.linalg.norm(X-np.array(c),axis=1).argmin();C=q[i].copy();C[0]=C[0] if c[0] else 0;w=np.exp(-((((X-np.array(c))/np.array(r))**2).sum(1))**p);q[:]=q+w[:,None]*(q-C)*(np.array(k)-1)
    # braincase lower, sloping back from the brow
    w=ss(1.480,1.640,z)*notear;q[:,2]-=.034*w;q[:,1]+=.016*ss(1.505,1.58,z)*ss(-.02,-.10,y);mv((.080,-.010,1.540),(.050,.090,.045),(-.0070,0,-.0040))
    mv((.036,-.138,1.500),(.046,.034,.013),(.002,-.0120,-.0020));mv((0,-.142,1.500),(.020,.030,.013),(0,-.0070,-.0010));mv((.082,-.095,1.492),(.024,.034,.016),(.0060,-.0030,0))   # one bar of bone over both eyes
    # cheekbones broad and forward, hollow under them
    mv((.080,-.082,1.434),(.026,.040,.015),(.0110,-.0060,.0010));mv((.070,-.088,1.396),(.022,.036,.018),(-.0040,.0040,0))
    # the whole mouth part comes forward and is wide
    w=np.exp(-((x/.062)**4+((z-1.376)/.044)**4))*ss(-.06,-.11,y);q[:,1]-=.0150*w;q[:,0]*=1+.14*w
    # nose: short, wide, flat, nostrils turned forward
    nc=(0,-.139,1.421);sc(nc,(.034,.045,.024),(1.28,.70,.90));mv((0,-.156,1.416),(.016,.026,.012),(0,.0040,.0050));mv((.019,-.140,1.413),(.012,.022,.011),(.0040,-.0010,.0015));mv((0,-.148,1.452),(.013,.030,.016),(0,.0030,0))
    # jaw: deep, square, wider than the brow; the under lip pushed out where the tusks stand
    mv((.074,-.040,1.362),(.034,.060,.032),(.0060,-.002,-.0100));mv((.040,-.105,1.340),(.034,.045,.022),(.0080,-.0060,-.0090));mv((0,-.126,1.336),(.036,.040,.022),(0,-.0100,-.0085))
    mv((.024,-.142,1.366),(.012,.022,.012),(.0010,-.0050,.0010));mv((.026,-.140,1.388),(.012,.022,.010),(.0010,-.0030,.0022));mv((0,-.148,1.367),(.022,.024,.009),(0,-.0030,.0010))
    # neck and the slope from it to the shoulders
    t=np.exp(-(((X-[.085,.030,1.255])/[.075,.080,.060])**2).sum(1));q[:,2]+=.030*t;q[:,1]+=.004*t;mv((.070,.030,1.300),(.050,.070,.050),(.016,.004,.004));mv((0,.060,1.300),(.050,.060,.060),(0,.016,0))
    # the head carried forward and low
    h=ss(1.265,1.345,z)*(x<.16)
    q[:,0]*=sg
    F_=np.concatenate([FQ[:,[0,1]],FQ[:,[1,2]],FQ[:,[2,3]],FQ[:,[3,0]]]);dg=np.bincount(F_.ravel(),minlength=len(q)).astype(float);wn=np.exp(-((z-1.285)/.040)**4)*(x<.15)*notear
    for _ in range(10):
        a=np.zeros_like(q);np.add.at(a,F_[:,0],q[F_[:,1]]);np.add.at(a,F_[:,1],q[F_[:,0]]);q+=(.6*wn)[:,None]*(a/np.maximum(dg,1)[:,None]-q)
    return point(q,.012,.020,.012)
def orcbody2(o):return orcish(arms(bull(broad(o,.22,.20,.012),.34),.18))
ORC=dict(M_,after=orcbody2,head=.98,eye=.80,elh=.72,tilt=.02,almond=(.20,-.02),nose=(1.05,.86,.95),noseup=.002,jaw=.05,chin=(0,-.004,-.006),cheek=.003,brow=-.010,bone=1.2,mouth=(1.16,1.05,.95),smile=-.0010,ear=.86,lidtop=.16,uneven=2.2,crooked=1.6)
def tusks(B):
    """two lower tusks, rooted in the jaw. The one on his right broke long ago: a stump, for `cap` to close with iron"""
    L=[]
    for sd,k,n in((-1,.86,9),(1,1.,16)):
        i=np.linalg.norm(B.c1-np.array([sd*.0245,-.1435,1.3745]),axis=1).argmin();p=B.a1[i];P=spline([p+[0,.010,-.012],p+[sd*.0010,-.0015,.002],p+[sd*.0040*k,-.0050,.0155*k],p+[sd*.0050*k,-.0030,.0290*k]],16);t=np.linspace(0,1,16);r=.0062*np.interp(t,[0,.35,.7,1],[1,1,.68,.07]);L.append((P[:n],r[:n],r[:n]*.9,np.tile([0,-1.,0],(n,1))))
    return L
def cap(B,m,name='cap'):
    """iron over the broken tusk: a sleeve with a rolled edge, closed and worn round on top"""
    P,r,_,U=tusks(B)[0];P=P[4:];r=r[4:];q=P[-1]-P[-2];q/=np.linalg.norm(q);P=np.r_[P[:1],P,[P[-1]+q*.0022,P[-1]+q*.0032]];w=np.r_[r[0]*1.34,r*1.17,r[-1]*.86,r[-1]*.30];w[1]=r[0]*1.34;tubes(name,[(P,w,w*.92,np.tile([0,-1.,0],(len(P),1)))],m,18)
def hidecolour(B,o):
    """the orc's skin is never one green: brown and red under it, darker on the skull and shoulders, paler in the folds, with old scars"""
    a=o.data.color_attributes['Col'];n=len(a.data);c=np.zeros(n*4,np.float32);a.data.foreach_get('color',c);c=c.reshape(-1,4);x,y,z=B.z.T;ax=abs(x);rs=np.random.RandomState(6);n_=lambda f,k:sum(np.sin(B.z@(rs.normal(size=3)*f)+rs.uniform(0,6)) for _ in range(k))/k**.5
    big=n_(26,7);mid=n_(85,8);fine=n_(330,9);d=c[:,:3];mx=lambda d,h,w:d+(np.array(lin(h))-d)*np.asarray(w)[:,None]
    d=mx(d,'#5a4128',.34*ss(-.1,1.5,big+.5*mid));d=mx(d,'#7a3f2c',.26*ss(.3,1.8,mid-.4*big)*(z>1.0));d=mx(d,'#3c3d26',.42*ss(1.52,1.60,z)+.20*ss(.0,.10,y)*ss(1.0,1.2,z));d=mx(d,'#2f2a1a',.55*ss(1.25,1.9,fine)*ss(.2,1.2,big))
    d=d*(1+.06*fine+.05*mid)[:,None]
    red=lambda c0,r,w:w*np.exp(-(((np.c_[ax,y,z]-c0)/r)**2).sum(1));d=mx(d,'#8a4a34',red([0,-.150,1.415],[.030,.030,.014],.35)+red([.045,-.12,1.448],[.022,.03,.008],.30)+red([.115,-.01,1.44],[.02,.05,.04],.25))
    for p,q_,w in(((.030,1.525),(.062,1.392),.0019),((-.070,1.405),(-.036,1.352),.0015)):   # scars: over one eye, and on the other side of the jaw
        p,q_=np.array(p),np.array(q_);r=np.c_[x,z]-p;L=q_-p;t=np.clip(r@L/(L@L),0,1);dd=np.linalg.norm(r-t[:,None]*L+np.c_[.0016*np.sin(t*19),0*t],axis=1);d=mx(d,'#a98f74',.75*np.exp(-(dd/w)**2)*(y<-.05)*ss(0,.12,t)*ss(1,.85,t));d=mx(d,'#6b3a2a',.35*np.exp(-((dd-w*1.6)/w)**2)*(y<-.05)*ss(0,.12,t)*ss(1,.85,t))
    c[:,:3]=np.clip(d,0,1);a.data.foreach_set('color',c.ravel())
