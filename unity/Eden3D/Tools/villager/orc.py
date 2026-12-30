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
    mv((.074,-.040,1.362),(.034,.060,.032),(.0105,-.002,-.0110));mv((.040,-.105,1.340),(.034,.045,.022),(.0080,-.0060,-.0090));mv((0,-.126,1.336),(.036,.040,.022),(0,-.0100,-.0085))
    mv((.024,-.142,1.366),(.012,.022,.012),(.0010,-.0050,.0010));mv((.026,-.140,1.388),(.012,.022,.010),(.0010,-.0030,.0022));mv((0,-.148,1.367),(.022,.024,.009),(0,-.0030,.0010))
    # neck and the slope from it to the shoulders
    t=np.exp(-(((X-[.085,.030,1.255])/[.075,.080,.060])**2).sum(1));q[:,2]+=.030*t;q[:,1]+=.004*t;mv((.070,.030,1.300),(.050,.070,.050),(.016,.004,.004));mv((0,.060,1.300),(.050,.060,.060),(0,.016,0))
    # the head carried forward and low
    h=ss(1.265,1.345,z)*(x<.16)
    q[:,0]*=sg
    F_=np.concatenate([FQ[:,[0,1]],FQ[:,[1,2]],FQ[:,[2,3]],FQ[:,[3,0]]]);dg=np.bincount(F_.ravel(),minlength=len(q)).astype(float);wn=np.exp(-((z-1.285)/.040)**4)*(x<.15)*notear
    for _ in range(10):
        a=np.zeros_like(q);np.add.at(a,F_[:,0],q[F_[:,1]]);np.add.at(a,F_[:,1],q[F_[:,0]]);q+=(.6*wn)[:,None]*(a/np.maximum(dg,1)[:,None]-q)
    return point(q,.022,.026,.010)
def orcbody2(o):return orcish(arms(bull(broad(o,.22,.20,.012),.34),.18))
ORC=dict(M_,after=orcbody2,head=.98,eye=.80,elh=.72,tilt=.02,almond=(.20,-.02),nose=(1.05,.86,.95),noseup=.002,jaw=.05,chin=(0,-.004,-.006),cheek=.003,brow=-.010,bone=1.2,mouth=(1.16,1.05,.95),smile=-.0010,ear=.86,lidtop=.16,uneven=2.2,crooked=1.6)
def tusks(B):
    """two lower tusks, a little unlike: rooted in the jaw, curving up and out over the upper lip"""
    L=[]
    for sd,k in((-1,.86),(1,1.)):
        i=np.linalg.norm(B.c1-np.array([sd*.0245,-.1435,1.3745]),axis=1).argmin();p=B.a1[i];P=spline([p+[0,.010,-.012],p+[sd*.0010,-.0015,.002],p+[sd*.0040*k,-.0050,.0155*k],p+[sd*.0050*k,-.0030,.0290*k]],16);t=np.linspace(0,1,16);r=.0062*np.interp(t,[0,.35,.7,1],[1,1,.68,.07]);L.append((P,r,r*.9,np.tile([0,-1.,0],(16,1))))
    return L
