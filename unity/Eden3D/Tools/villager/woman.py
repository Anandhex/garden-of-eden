"""the village woman's own skull and features: three faces to choose from"""
from folk import *
def smooth_(a,b,x):return ss(a,b,x)
def womanly(o,V):
    """from the common head to a woman's: narrow jaw, light chin, slender upright neck, short nose, lips with a bow. V: what makes this one herself"""
    g=lambda k,d=0.:V.get(k,d);sg=np.where(CV[:,0]<0,-1.,1.);q=np.c_[o[:,0]*sg,o[:,1:]];X=CX;x,y,z=X.T;q0=q.copy()
    def mv(c,r,d,p=1.):w=np.exp(-((((X-np.array(c))/np.array(r))**2).sum(1))**p);q[:]=q+w[:,None]*np.array(d)*(1 if c[0] else [0,1,1])
    def at_(c):return q[np.linalg.norm(X-np.array(c),axis=1).argmin()].copy()
    def sc(c,r,k,p=1.):C=at_(c);C[0]=C[0] if c[0] else 0;w=np.exp(-((((X-np.array(c))/np.array(r))**2).sum(1))**p);q[:]=q+w[:,None]*(q-C)*(np.array(k)-1)
    head=ss(1.315,1.345,z)*(x<.13);notear=1-EAR*ss(.078,.092,x)
    # neck: slender, and standing more upright under the head
    w=np.exp(-((z-1.290)/.044)**4)*(x<.10);c=q[w>.6][:,1].mean();q[:,0]*=1-g('neck',.27)*w;q[:,1]=c+(q[:,1]-c)*(1-.16*w)
    q[:,1]-=g('upright',.017)*(1-ss(1.235,1.330,z))
    # the lower face draws in from the cheekbones to a small chin
    t=(1-ss(1.330,1.432,z))*head*(1-ss(-.03,.012,y));q[:,0]*=1-g('taper',.115)*t*ss(.012,.05,x)
    mv((.079,-.036,1.362),(.026,.040,.020),(-.0050,-.001,.0060))     # corner of the jaw: higher and softer
    mv((.045,-.070,1.330),(.050,.045,.020),(0,.0010,.0065));mv((0,-.085,1.322),(.030,.035,.018),(0,.0020,.0050))   # no weight under the jaw
    mv((.052,-.088,1.346),(.026,.036,.014),(-.0030,.0020,.0030))
    sc((0,-.128,1.338),(.034,.036,.022),(g('chinw',.86),1,g('chinh',.94)));mv((0,-.130,1.340),(.018,.030,.013),(0,g('chinf',-.0016),0))
    mv((0,-.138,1.357),(.022,.024,.0080),(0,-.0004,0))                # dip under the lip
    # cheeks: a soft fullness high up, then falling away
    mv((.062,-.105,1.418),(.024,.034,.017),(.0010,-.0030*g('apple',1.),.0012));mv((.077,-.084,1.434),(.020,.032,.012),(.0018*g('bone',1.),-.0016*g('bone',1.),.0008))
    mv((.066,-.090,1.388),(.024,.038,.022),(-.0024*g('hollow',.6),.0018*g('hollow',.6),0))
    # brow and forehead: no ridge, a rounder forehead
    mv((.040,-.138,1.496),(.036,.028,.011),(0,.0020,.0010));mv((0,-.140,1.545),(.060,.050,.028),(0,-.0032,0));mv((.088,-.070,1.500),(.022,.040,.030),(-.0018,0,0))
    # nose
    nc=(0,-.139,1.421);sc(nc,(.030,.045,.022),(g('nosew',.88),g('nosed',.94),1));sc((0,-.152,1.414),(.020,.026,.011),(g('ball',.80),1,.96));mv((0,-.158,1.416),(.013,.024,.012),(0,g('tipf',0.),g('tip',.0016)));mv((0,-.147,1.449),(.009,.030,.017),(0,g('bridge',0.),0));mv((.015,-.144,1.444),(.008,.028,.016),(-.0010,.0006,0))
    q[:,2]-=g('long',0.)*(1-ss(1.402,1.452,z))*ss(1.30,1.345,z)*(1-ss(-.06,-.01,y))*(x<.12)
    # lips: both fuller, a bow above, the lower one rolled out, corners soft
    l=lambda *a,**k:mv(*a,**k)
    sc((0,-.146,1.3768),(.036,.030,.0200),(g('mouthw',.96),1,g('lips',1.26)))
    p_=g('pout',1.)
    l((0,-.151,1.3850),(.0200,.022,.0075),(0,-.0019*p_,.0003));l((0,-.150,1.3675),(.0185,.022,.0080),(0,-.0031*p_,0))              # upper lip, lower lip
    l((.0090,-.150,1.3915),(.0080,.020,.0045),(0,-.0009,.0011));l((0,-.151,1.3920),(.0042,.020,.0045),(0,.0006,-.0006))        # the bow, and the groove above it
    l((0,-.150,1.3765),(.0060,.020,.0050),(0,-.0005,-.0007));l((.0150,-.145,1.3772),(.0070,.020,.0050),(0,0,.0005))            # the line between them waves
    l((.0315,-.128,1.3775),(.0075,.020,.0065),(0,.0012,g('corner',.0014)+.0012));l((.034,-.122,1.374),(.008,.018,.012),(0,.0014,0))
    # eyes: the upper lid rests on the iris, a soft fold above, no hollow under the brow
    mv((.044,-.134,1.483),(.026,.026,.010),(0,-.0020*g('fold',1.),-.0012))
    # the head a little smaller behind
    q[:,1]-=.006*ss(.02,.09,y)*ss(1.36,1.42,z)*(x<.14)*notear
    for c_,r_,d_ in V.get('own',[]):mv(c_,r_,d_)
    # even out the neck and the edge of the jaw, where several moves meet
    F_=np.concatenate([FQ[:,[0,1]],FQ[:,[1,2]],FQ[:,[2,3]],FQ[:,[3,0]]]);dg=np.bincount(F_.ravel(),minlength=len(q)).astype(float);wn=np.maximum(np.exp(-((z-1.285)/.036)**4)*(x<.13),.8*np.exp(-(((X-[.060,-.060,1.345])/[.040,.065,.026])**2).sum(1)**2))*(y>-.118)*notear;q[:,0]*=sg
    for _ in range(14):
        a=np.zeros_like(q);np.add.at(a,F_[:,0],q[F_[:,1]]);np.add.at(a,F_[:,1],q[F_[:,0]]);q+=(.6*wn)[:,None]*(a/np.maximum(dg,1)[:,None]-q)
    return q
VAR=dict(
 a=dict(taper=.100,apple=2.4,hollow=-.6,bone=.2,nosew=.88,nosed=.94,tip=.0026,tipf=.0004,bridge=.0008,long=-.0050,lips=1.30,pout=1.15,chinw=.82,chinh=.90,corner=.0022,own=[((.074,-.070,1.400),(.030,.050,.034),(.0050,0,0)),((.044,-.136,1.500),(.050,.030,.014),(0,.0006,.0024))]),   # round and open: full cheeks, short turned-up nose
 b=dict(taper=.055,apple=.2,hollow=2.2,bone=3.4,nosew=.98,nosed=1.06,tip=-.0004,tipf=-.0010,bridge=-.0040,lips=1.20,mouthw=1.09,chinw=1.06,chinf=-.0042,neck=.21,corner=.0004,own=[((.076,-.040,1.362),(.026,.044,.022),(.0050,0,-.0010)),((.040,-.138,1.496),(.036,.028,.010),(0,-.0022,-.0022))]),   # strong: broad cheekbones, a nose with a ridge, square chin
 c=dict(taper=.150,apple=-.2,hollow=2.4,bone=1.2,nosew=.80,nosed=1.0,tip=-.0014,bridge=-.0002,long=.0100,lips=1.14,mouthw=.92,chinw=.80,neck=.28,corner=.0008,own=[((.080,-.060,1.440),(.030,.060,.050),(-.0040,0,0)),((.040,-.122,1.434),(.022,.030,.009),(0,.0016,0))]))      # long and fine: narrow, a long straight nose, heavier lids
EY=dict(a=(.12,.02),b=(.20,.09),c=(.26,-.03))
def person_(k):
    f=lambda o:womanly(o,VAR[k]);return dict(W_,ear=.40,eye=dict(a=1.05,b=.92,c=.93)[k],almond=EY[k],uneven=1.1,after=f)
