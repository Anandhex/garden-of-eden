"""elves, dwarves, halflings and orcs: the same two bodies, moved a long way"""
from more import *
EAR=np.zeros(len(CV));EAR[np.unique(FQ[FS==29])]=1
def point(o,out,back,up,thin=.65,front=None):
    """draw the top of the ear out to a tip"""
    x,y,z=CX.T;t=ss(1.448,1.491,z)*ss(.078,.100,x)*EAR*(1 if front is None else ss(front,front+.026,y));c=o[(EAR>0)&(CX[:,2]>1.486)];c=np.c_[abs(c[:,0]),c[:,1:]].mean(0);sg=np.where(CV[:,0]<0,-1.,1.)
    q=np.c_[o[:,0]*sg,o[:,1:]];q=q+(c-q)*(thin*t**2)[:,None]*np.array([.55,1,.25])+(t**1.6)[:,None]*np.array([out,back,up]);q[:,0]*=sg;return q
def broad(o,wx,wy,belly=0):
    """wider and deeper below the neck"""
    z=CX[:,2];x=CX[:,0];y=CX[:,1];w=1-ss(1.27,1.34,z);o[:,0]*=1+wx*w;o[:,1]*=1+wy*w;o[:,1]-=belly*np.exp(-((z-.98)/.09)**2)*(y<0)*(x<.15);return o
def feet(o,k):
    z=CX[:,2];w=1-ss(.045,.12,z);sg=np.where(CV[:,0]<0,-1.,1.);m=z<.05;c=np.c_[abs(o[m,0]),o[m,1:]].mean(0);q=np.c_[o[:,0]*sg,o[:,1:]];q[:,:2]+=(q[:,:2]-c[:2])*((k-1)*w)[:,None];q[:,0]*=sg;return q
def slim(o,jaw,neck,long):
    """a finer head: narrower below the cheekbones, a slender neck, a little more height"""
    z=CX[:,2];x=CX[:,0];y=CX[:,1];m=x<.13;w=(1-ss(1.375,1.435,z))*ss(1.30,1.345,z)*(1-ss(-.03,.03,y))*m;o[:,0]*=1-jaw*w
    w=np.exp(-((z-1.292)/.036)**4)*(x<.085);c=o[(w>.6)][:,1].mean();o[:,0]*=1-neck*w;o[:,1]=c+(o[:,1]-c)*(1-neck*.8*w)
    o[:,2]-=long*(1-ss(1.345,1.41,z))*ss(1.315,1.345,z)*(1-ss(-.07,-.03,y))*m;return o
def facet(o,man):
    """the elves' own bones: high cheekbones over a hollow, a clean line from ear to chin, a straight fine nose"""
    sg=np.where(CV[:,0]<0,-1.,1.);q=np.c_[o[:,0]*sg,o[:,1:]]
    def mv(c,r,d):
        w=np.exp(-(((CX-np.array(c))/np.array(r))**2).sum(1));q[:]=q+w[:,None]*np.array(d)*(1 if c[0] else [0,1,1])
    f=.85 if man else .52
    mv((.077,-.086,1.434),(.020,.032,.010),(.0052*f,-.0050*f,.0024*f))          # cheekbone
    mv((.068,-.092,1.388),(.024,.036,.026),(-.0062*f,.0046*f,0))                # the hollow under it
    mv((.044,-.114,1.366),(.022,.030,.022),(-.0030*f,.0034*f,0))                # no fullness beside the mouth
    mv((.079,-.040,1.368),(.017,.030,.012),(-.0022 if man else -.0008,0,-.0016*f))   # corner of the jaw
    mv((.054,-.092,1.347),(.026,.030,.009),(-.0010,-.0024*f,-.0012))            # edge of the jaw
    mv((0,-.130,1.338),(.030,.032,.016),(0,-.0024*f,-.0004*f));mv((.021,-.122,1.340),(.016,.028,.014),(.0020 if man else .0034,-.0010,.0008 if man else -.0010))                  # chin
    mv((0,-.138,1.357),(.022,.026,.006),(0,.0030*f,0))                          # dip under the lip
    mv((0,-.152,1.450),(.0075,.030,.018),(0,-(.0030 if man else .0040)*f,0));mv((.016,-.146,1.442),(.008,.030,.018),(-.0022*f,.0014*f,0))   # bridge
    mv((.040,-.138,1.494),(.032,.030,.009),(0,-.0044*f,.0008));mv((.089,-.075,1.490),(.018,.030,.020),(-.0036*f,0,0))    # brow, temple
    z=CX[:,2];y=CX[:,1];w=(1-ss(1.33,1.372,z))*ss(1.30,1.33,z)*(1-ss(-.10,-.06,y))*(CX[:,0]<.10);q[:,0]*=1-(.045 if man else .0)*w   # narrower to the chin
    q[:,0]*=sg;return q
def elfbody(o):return point(slim(facet(broad(o,-.115,-.10),True),.045,.11,.0075),.034,.056,.066)
def elfwbody(o):return point(slim(facet(broad(o,-.055,-.035),False),.04,.07,.0045),.036,.052,.058)
def bull(o,k):
    """a thick neck, running into the shoulders"""
    z=CX[:,2];x=CX[:,0];w=np.exp(-((z-1.292)/.042)**4)*(x<.095);c=o[w>.6][:,1].mean();o[:,0]*=1+k*w;o[:,1]=c+(o[:,1]-c)*(1+k*.8*w);return o
def arms(o,k):
    """heavier forearms: thicker round their own line, from the elbow to the wrist"""
    x=CX[:,0];z=CX[:,2];sg=np.where(CV[:,0]<0,-1.,1.);q=np.c_[o[:,0]*sg,o[:,1:]];m=(x>.19)&(z>.88)&(z<1.20)
    if m.sum()<20:return o
    c=q[m];ce=c.mean(0);d=np.linalg.svd(c-ce,full_matrices=False)[2][0];t=(q-ce)@d;l=np.percentile(abs(t[m]),95);w=m*np.exp(-(t/(l*.8))**4);ax=ce+t[:,None]*d;q=ax+(q-ax)*(1+k*w)[:,None];q[:,0]*=sg;return q
def tucked(P,round_):
    """a body that also keeps itself with round ears, for the hair"""
    B=make(P);B.round=make(dict(P,after=round_));return B
def hairon(B,fn,*a):
    """hair goes on as if the ears had no points, so that the points stand out of it"""
    k=('a','a1','n1','bvh');o={q:getattr(B,q) for q in k}
    for q in k:setattr(B,q,getattr(B.round,q))
    fn(B,*a)
    for q in k:setattr(B,q,o[q])
def dwarfbody(o):return arms(bull(broad(o,.31,.33,.030),.16),.16)
def dwarfwbody(o):return broad(o,.17,.18,.012)
def halfbody(o):return point(feet(broad(o,.05,.08,.020),.97),.004,.006,.014,.5)
def halfwbody(o):return point(feet(broad(o,.05,.05,.008),.95),.004,.006,.014,.5)
def orcbody(o):return point(arms(bull(broad(o,.22,.18),.24),.14),.026,.024,.016)
def orcwbody(o):return point(broad(o,.08,.05),.022,.024,.018)
ELFM=dict(M_,almond=(.12,.10),corner=.0008,after=elfbody,eye=1.03,elh=.90,azw=1.08,tilt=.13,nose=(.52,.66,.90),noseup=.0025,muzzle=.0125,mouth=(.92,.80,.70),jaw=-.165,chin=(0,-.003,-.002),bone=.60,cheek=.002,brow=-.005,ear=.80,head=.965,lidtop=.09,smile=.0040,blush='#e8b89f',lidc='#b58a74',lid=.5)
ELFW=dict(W_,almond=(.16,.14),corner=.0018,after=elfwbody,eye=1.03,elh=1.00,azw=1.06,tilt=.15,nose=(.52,.72,.86),noseup=.003,mouth=(.92,1.05,.98),smile=.0048,jaw=-.145,chin=(0,-.005,-.001),bone=.90,cheek=.003,ear=.74,head=.945,lidtop=.07,blush='#ecb09e',lidc='#a8705f',lid=.6)
DWM=dict(M_,after=dwarfbody,head=1.22,eye=.86,elh=.80,nose=(1.12,1.02,1.08),noseup=-.001,jaw=.05,cheek=.010,brow=-.015,bone=1.2,ear=.92,lidtop=.14,mouth=(.86,1,.66))
DWW=dict({**W_,**MAID},after=dwarfwbody,head=1.14,nose=(.78,.80,.88),jaw=-.03,cheek=.015,eye=1.0,ear=.74,chin=(0,-.006,-.002))
HAM=dict(M_,after=halfbody,head=1.20,eye=1.04,elh=.94,nose=(.86,.82,1.0),noseup=.000,mouthup=.0032,jaw=-.05,cheek=.014,brow=-.003,bone=.35,ear=1.0,smile=.0055,chin=(0,-.002,-.001))
HAW=dict({**W_,**MAID},after=halfwbody,head=1.20,eye=1.05,nose=(.58,.64,.72),noseup=.007,jaw=-.06,cheek=.016,ear=.86,smile=.0088,bone=.45,chin=(0,.0,.002))
ORM=dict(M_,after=orcbody,head=.93,eye=.84,elh=.72,tilt=.10,nose=(1.18,.76,.92),noseup=.004,jaw=.13,chin=(0,-.016,-.006),cheek=.004,brow=-.020,bone=1.7,mouth=(1.22,1.1,.95),smile=-.002,ear=.86,lidtop=.16,muzzle=-.002,blush='#6d5a34',lidc='#4b4a2c')
ORW=dict(W_,after=orcwbody,head=.90,eye=.95,elh=.86,tilt=.18,nose=(.86,.70,.80),noseup=.004,jaw=-.02,chin=(0,-.012,-.008),cheek=.007,brow=-.008,bone=1.5,mouth=(1.06,1.05,.92),smile=.003,ear=.78,muzzle=.002,blush='#86643f',lidc='#4b4a2c')
def shaped(o,*L):
    """bones of its own for a kind that is not human: each a place on the face, how wide, and how far it goes (out, back, up), the same on both sides"""
    sg=np.where(CV[:,0]<0,-1.,1.);q=np.c_[o[:,0]*sg,o[:,1:]]
    for c,r,d in L:w=np.exp(-(((CX-np.array(c))/np.array(r))**2).sum(1));q+=w[:,None]*np.array(d)*(1 if c[0] else [0,1,1])
    q[:,0]*=sg;return q
def gobface(o):return shaped(o,((0,-.158,1.414),(.017,.030,.015),(0,-.017,-.013)),((0,-.148,1.446),(.012,.030,.016),(0,-.011,.002)),((.040,-.135,1.497),(.034,.030,.011),(0,-.009,-.003)),
    ((.070,-.092,1.392),(.024,.036,.022),(-.009,.006,0)),((.078,-.086,1.436),(.020,.032,.011),(.006,-.005,.003)),((0,-.135,1.338),(.022,.034,.018),(0,-.010,-.007)))
def hobface(o):return shaped(o,((0,-.156,1.416),(.030,.030,.016),(0,.007,.003)),((.020,-.140,1.414),(.012,.024,.012),(.006,0,.001)),((.040,-.138,1.496),(.040,.030,.012),(0,-.010,-.002)),((.080,-.084,1.436),(.022,.034,.012),(.007,-.004,.003)),
    ((.072,-.060,1.362),(.024,.040,.022),(.008,0,-.002)),((.066,-.094,1.396),(.022,.034,.018),(-.005,.004,0)))
def ogreface(o):return shaped(o,((.040,-.138,1.498),(.045,.034,.014),(0,-.014,-.004)),((0,-.156,1.416),(.028,.032,.018),(0,-.004,-.002)),((.024,-.138,1.412),(.014,.024,.013),(.007,-.002,0)),((.076,-.062,1.352),(.030,.046,.026),(.013,-.004,-.007)),
    ((0,-.140,1.348),(.042,.038,.018),(0,-.012,-.004)),((.052,-.110,1.400),(.022,.034,.020),(.004,-.004,-.005)))
def gobbody(o):
    """small and stooped: thin arms and legs, a round belly, big hands and feet"""
    o=childbody(gobface(o));o=broad(o,-.05,.04,.040);return point(feet(o,1.30),.150,.050,.030,.45)
GOB=dict(BOY,after=gobbody,head=1.62,neck=.040,eye=1.10,elh=.90,azw=1.06,tilt=.22,lidtop=.10,nose=(.92,1.55,.95),noseup=-.006,mouth=(1.45,1.0,.70),smile=.011,jaw=-.14,chin=(0,-.016,-.012),cheek=.010,brow=-.012,bone=1.2,ear=1.25,lid=.25,blush='#8a7a34',lidc='#50502a')
def hobbody(o):return point(arms(bull(broad(hobface(o),.12,.09),.16),.10),.075,.040,.050,.5)
def ogrebody(o):return point(feet(arms(bull(broad(ogreface(o),.38,.42,.130),.24),.12),1.30),.030,.026,.010)
def trollface(o):return shaped(o,((.040,-.138,1.500),(.046,.034,.015),(0,-.016,-.006)),((0,-.158,1.416),(.021,.034,.018),(0,-.030,-.020)),((0,-.150,1.446),(.015,.030,.018),(0,-.016,-.002)),((.022,-.140,1.412),(.014,.024,.012),(.006,-.004,-.002)),
    ((.074,-.092,1.434),(.022,.034,.012),(.008,-.007,.002)),((.070,-.090,1.392),(.022,.034,.020),(-.009,.006,0)),((.074,-.058,1.354),(.028,.044,.024),(.010,-.004,-.008)),((0,-.138,1.342),(.034,.036,.018),(0,-.016,-.006)))
def reach(o,k,by):
    """longer arms that keep their hands as they are, and a trunk that goes back and up behind the head, so that the head hangs forward"""
    A0=np.array([.135,.01,1.235]);D_=np.array([.325,-.012,.875])-A0;D_/=np.linalg.norm(D_);x,y,z=CX.T;s=(CX-A0)@D_;of=np.linalg.norm(CX-A0-s[:,None]*D_,axis=1);arm=(s>.018)&(of<np.where(s>.30,.13,.085))&(x>.128)&~((z<1.0)&(x<.20))
    sg=np.where(CV[:,0]<0,-1.,1.);q=np.c_[o[:,0]*sg,o[:,1:]];q+=(arm*k*np.clip(s-.018,0,.40))[:,None]*D_;h=np.where(arm,1.225,z)
    q[:,1]+=by*(1-ss(1.06,1.335,h))+.052*np.exp(-((h-1.19)/.095)**2)*ss(-.01,.05,y)*(x<.17)*~arm;q[:,2]+=.030*np.exp(-((h-1.235)/.075)**2);q[:,0]*=sg;return q
def trollbody(o):return point(reach(feet(arms(bull(broad(trollface(o),.16,.12,.055),.22),.16),1.42),.28,.115),.058,.048,-.020,.55)
def hillbody(o):return feet(arms(bull(broad(o,.32,.32,.050),.22),.12),1.26)
def frostbody(o):return feet(arms(bull(broad(o,.29,.24),.20),.12),1.18)
def stonebody(o):return feet(arms(bull(broad(o,.27,.21),.20),.10),1.24)
def ghoulbody(o):return point(feet(broad(o,-.15,-.20,-.024),1.16),.070,.050,.034,.5)
def wightbody(o):return broad(o,-.08,-.08)
def dryadbody(o):return point(broad(o,-.06,-.04),.062,.030,.050)
HOB=dict(ORM,after=hobbody,head=1.05,eye=.90,elh=.74,tilt=.22,nose=(1.22,1.10,.95),jaw=.06,brow=-.018,bone=1.6,mouth=(1.24,1.0,.85),muzzle=0,blush='#7a3a22',lidc='#5a2a1c')
OGR=dict(M_,after=ogrebody,head=.90,neck=.0,eye=.72,elh=.70,nose=(1.45,1.10,1.05),noseup=.003,jaw=.20,chin=(0,-.012,-.010),cheek=.012,brow=-.022,bone=1.2,mouth=(1.40,1.1,1.0),smile=-.004,ear=.80,lidtop=.18,blush='#8a5a3c',lidc='#5c4630')
TRO=dict(M_,after=trollbody,head=1.0,neck=.0,eye=.70,elh=.66,tilt=.04,nose=(1.30,1.30,1.20),noseup=-.008,jaw=.10,chin=(0,-.014,-.008),cheek=.004,brow=-.024,bone=2.0,mouth=(1.55,1.0,.75),smile=-.006,ear=1.15,lidtop=.18,hand=1.32,blush='#6d6a4a',lidc='#454732')
HIL=dict(M_,after=hillbody,head=1.0,eye=.76,elh=.76,nose=(1.38,1.05,1.10),noseup=.001,jaw=.12,cheek=.014,brow=-.018,bone=1.3,mouth=(1.20,1.05,1.0),ear=1.0,lidtop=.16)
FRO=dict(M_,after=frostbody,head=.98,eye=.80,elh=.76,tilt=.08,nose=(1.05,1.0,1.05),jaw=.12,brow=-.018,bone=1.7,ear=.84,lidtop=.16,blush='#6f86a8',lidc='#5c7088')
STO=dict(M_,after=stonebody,head=1.0,eye=.78,elh=.72,nose=(1.25,.95,1.10),jaw=.18,cheek=.004,brow=-.022,bone=2.0,mouth=(1.10,1.0,.9),smile=-.003,ear=.80,lidtop=.18,blush='#7d776e',lidc='#5b5752')
GHO=dict(M_,after=ghoulbody,head=1.12,neck=.012,eye=.86,elh=.84,tilt=.06,nose=(.60,.46,.62),noseup=.010,jaw=-.14,chin=(0,-.012,-.010),cheek=-.026,brow=-.024,bone=2.6,mouth=(1.55,.55,.45),smile=.003,ear=.95,lidtop=.04,blush='#5b5546',lidc='#231c20')
WIG=dict(M_,after=wightbody,head=1.02,eye=.90,elh=.78,tilt=.06,nose=(.80,.86,1.02),jaw=-.02,cheek=-.018,brow=-.018,bone=2.2,mouth=(1.02,.75,.65),smile=-.003,ear=.84,lidtop=.14,blush='#7c8790',lidc='#3d444c')
DRY=dict(ELFW,after=dryadbody,eye=1.08,elh=.98,tilt=.26,blush='#8a7a3a',lidc='#55632f')
def tusks(B,m,s=1.0):
    """two teeth standing up from the lower lip"""
    L=[]
    for sd in(-1,1):
        a=V(B.c2b((sd*.0205,-.150,1.3705)));h=B.bvh.ray_cast(a+V((0,-.05,0)),V((0,1,0)));p=np.array(h[0]) if h[0] else np.array(a);k=B.hs*s
        q=spline([p+np.array([0,.006,-.003])*k,p+np.array([sd*.0010,-.0035,.003])*k,p+np.array([sd*.0030,-.0055,.0115])*k,p+np.array([sd*.0050,-.0045,.0200])*k],14);t=np.linspace(0,1,14);r=.0040*k*np.interp(t,[0,.35,.8,1],[.9,1,.55,.08]);L.append((q,r,r,np.tile([0,-1.,0],(14,1))))
    tubes('helmtusk',L,m,10).modifiers.new('s','SUBSURF').render_levels=1
def braids(B,m,mm,n=(-1,1),ln=.17,seed=8):
    """plaits hanging from the beard, each held by a ring"""
    g=Gr(B,seed);C=B.c2b((0,-.13,1.335));ring_=[]
    for s in n:
        a=C+np.array([s*.026,-.012,-.030]);T=np.linspace(0,1,50);p=g.free([a,a+[s*.004,-.020,-.05],a+[s*.006,-.016,-.05-ln*.5],a+[s*.004,-.006,-.05-ln]],.012,50,3);w=.0115*(1-.35*T)
        for j in range(3):g.grp=('beardplait',s,j);t=T*2*math.pi*3.0+j*2*math.pi/3;g.add(p+np.c_[np.cos(t)*w*.85,-np.sin(2*t)*w*.45,0*t],.0076,.0072,((0,.9),(.8,.9),(1,.3)),np.tile([0,-1.,.1],(50,1)))
        e=p[-6];an=np.linspace(0,2*math.pi,25);ring_.append((e+np.c_[np.cos(an)*.0105,np.sin(an)*.0105,0*an],np.full(25,.0062),np.full(25,.0028),np.c_[np.cos(an),np.sin(an),0*an]))
    g.done('beardplaits',m);tubes('helmring',ring_,mm,8).modifiers.new('s','SUBSURF').render_levels=1
def flowing(B,m,lady=False,seed=9):
    """long smooth hair drawn back from the brow, behind the ears and down the back"""
    g=Gr(B,seed);H0=FL if lady else ML;cap(B.a,B.f,B.z,m,H0);rs=g.rs;fur(B,m,H0,lambda c:np.c_[.0*c[:,0],1.+0*c[:,0],.35-1.0*ss(.0,.06,c[:,1])-.15*(c[:,2]<1.53)],(.040,.060),.0040,N=8500)
    for lay in(0,1):
        g.grp=('back',lay);n=24-lay*3
        for i in range(n):
            x=-1+2*(i+.5*lay)/(n-1);a_=x*1.42;st=np.array([math.sin(a_)*.092,-math.cos(a_)*.108-.008,np.interp(abs(a_),[0,.6,1.0,1.4,1.8],[1.574,1.566,1.530,1.490,1.488])]);dn=.0055*math.exp(-(x/.10)**2) if lady else 0
            A=g.path([g.d(st),g.d((st[0]*1.04,st[1]*.35+.02,np.interp(abs(x),[0,.45,.75,1],[1.625,1.60,1.555,1.525]))),g.d((math.sin(a_)*.092,.075,1.53)),g.d((math.sin(a_)*.090,.082,1.455))],[.001,.012+.011*max(1-abs(x)*1.1,0)+.004*lay-dn,.016,.016],22);w=rs.uniform(-.004,.004);X=math.sin(a_)*.078;e=rs.uniform(-.02,.02)
            p=sm(np.r_[A[:-1],g.free([A[-1],g.rel((X+w,.084,1.39)),g.rel((X*1.12,.090,1.33)),g.rel((X*1.26-w,.106,1.26)),g.rel((X*1.36+w,.108,1.19)),g.rel((X*1.30-w,.100,1.115+e-.03*(1-x*x)))],.012,28,1)],5);g.add(p,.0170*rs.uniform(.9,1.1),.0095,((0,.7),(.2,1),(.8,1.05),(1,.05)))
    for sd in(-1,1):
        g.grp=('ear',sd)
        for i in range(8):
            u=i/7;w=rs.uniform(-.003,.003);A=g.path([g.d((sd*.092,-.054+.012*u,1.542-.050*u)),g.d((sd*.102,.000,1.552-.050*u)),g.d((sd*.094,.050,1.515-.050*u)),g.d((sd*.082,.078,1.450-.03*u))],[.003,.010,.013,.013],20);p=sm(np.r_[A[:-1],g.free([A[-1],g.rel((sd*.080+w,.080,1.385)),g.rel((sd*.090,.088,1.325)),g.rel((sd*.100-w,.100,1.25)),g.rel((sd*.102,.098,1.17+.03*u))],.010,24,1)],4);g.add(p,.0155,.008,((0,.7),(.2,1),(.8,1),(1,.05)))
        if lady:   # over the shoulder, in front
            g.grp=('fore',sd)
            for i in range(5):
                u=i/4;w=rs.uniform(-.004,.004);A=g.path([g.d((sd*.094,.030+.02*u,1.52)),g.d((sd*.100,.052,1.47)),g.d((sd*.092,.050,1.41))],[.012,.016,.016],12);p=sm(np.r_[A[:-1],g.free([A[-1],g.rel((sd*(.100+.010*u),.030,1.350)),g.rel((sd*(.122-.012*u),-.030-.012*u,1.300)),g.rel((sd*(.116-.026*u),-.078-.006*u,1.235)),g.rel((sd*(.108-.026*u)+w,-.092,1.165)),g.rel((sd*(.100-.016*u),-.086,1.095+.03*u))],.012,30,2)],4);g.add(p,.0135,.0085,((0,.5),(.2,1),(.75,1.05),(1,.05)))
    g.grp=None
    # a thin plait from each temple, laid back over the ear
    for sd in(-1,1):
        q=g.path([g.d((sd*.074,-.088,1.545)),g.d((sd*.100,-.030,1.545)),g.d((sd*.100,.030,1.525)),g.d((sd*.066,.084,1.490))],[.012,.017,.022,.024],60);T=np.linspace(0,1,60);nv=q-HR.SK;nv/=np.linalg.norm(nv,axis=1)[:,None];tg=np.gradient(q,axis=0);tg/=np.linalg.norm(tg,axis=1)[:,None];b=np.cross(nv,tg)
        for j in range(3):t=T*2*math.pi*5+j*2*math.pi/3;g.grp=('plait',sd,j);g.add(q+b*(np.cos(t)*.0062)[:,None]+nv*(np.sin(2*t)*.0032)[:,None],.0062,.0052,((0,.6),(.05,1),(.95,1),(1,.5)),nv)
    return g.done('hair_flowing',m)
def parted(B,m,lady=False,seed=4):
    """long hair from a parting in the middle: full over the temples, past the ears, smooth down the back and before the shoulders"""
    g=Gr(B,seed);way=lambda c:np.c_[np.tanh(c[:,0]/.02)*1.0,1.0*(1-ss(-.10,-.03,c[:,1]))+.3,.9*(1-ss(-.115,-.08,c[:,1]))-.5*ss(.03,.08,abs(c[:,0]))];cap(B.a,B.f,B.z,m,FL,flow=way);rs=g.rs;fur(B,m,FL,way,(.045,.065),.0014,sleek=True);ev=np.array
    for sd in(-1,1):
        for lay in(0,1):
            K=13-lay*2;g.grp=('side',sd,lay)
            for i in range(K):
                u=min((i+.5*lay)/(K-1),1);y=-.120+.158*u;w=rs.uniform(-.003,.003);e=rs.uniform(-.012,.012)
                A=g.path([g.d((sd*.002,y,1.578+.047*min(1,u*2.2))),g.d((sd*.080,-.094+.150*u,1.578+.012*u)),g.d((sd*.104,-.034+.108*u**.8,1.505-.005*u))],[.017+.004*lay,.026+.004*lay,.017+.004*lay],16);x=sd*(.104-.056*u);yb=.050+.040*u
                C=[A[-1],g.rel((sd*(.106-.03*u),.022+.054*u,1.435)),g.rel((x*1.05+w,yb+.006,1.365)),g.rel((x*1.10,yb+.022,1.290)),g.rel((x*1.10-w,yb+.034,1.215)),g.rel((x*1.02,yb+.030,1.130+e+.02*u))]
                p=sm(np.r_[A[:-1],g.free(C,.018,28,5)],5);g.add(p,(.0165-.002*lay)*rs.uniform(.92,1.08),.0090,((0,.4),(.12,1),(.8,1.05),(1,.30)))
        # the locks that frame the face and come forward over the collar
        g.grp=('fore',sd);n=8 if lady else 6;ze=1.10 if lady else 1.19
        for i in range(n):
            u=i/(n-1);w=rs.uniform(-.002,.002);A=g.path([g.d((sd*.002,-.112+.035*u,1.590+.020*u)),g.d((sd*.055,-.110+.040*u,1.592+.010*u)),g.d((sd*.090,-.080+.040*u,1.555))],[.015,.022+.004*u,.016+.004*u],14)
            C=[A[-1],g.rel((sd*(.110+.002*u),-.050+.030*u,1.490)),g.rel((sd*(.112+.004*u),-.040+.034*u,1.420)),g.rel((sd*(.108+.008*u),-.046+.030*u,1.350)),g.rel((sd*(.110+.006*u),-.070+.020*u,1.285)),g.rel((sd*(.104+.002*u)+w,-.092+.012*u,1.215)),g.rel((sd*(.094+.004*u),-.092,ze+.05*u))]
            p=sm(np.r_[A[:-1],g.free(C,.010,30,3)],4);g.add(p,.0150,.0090,((0,.4),(.12,1),(.75,1.05),(1,.30)))
    g.grp='back'
    for i in range(15):
        a_=math.radians(-80+160*i/14);A=g.path([g.d((0,.03,1.625)),ev([math.sin(a_)*.8,math.cos(a_)*.8,.45]),ev([math.sin(a_)*.95,math.cos(a_)*.95,-.18])],[.020,.026,.020],18);x=.085*math.sin(a_);w=rs.uniform(-.003,.003)
        p=sm(np.r_[A[:-1],g.free([A[-1],g.rel((x*1.05,.084,1.40)),g.rel((x*1.1+w,.088,1.33)),g.rel((x*1.14,.100,1.25)),g.rel((x*1.12-w,.100,1.17)),g.rel((x*1.05,.094,1.095+rs.uniform(-.012,.012)))],.014,26,5)],5);g.add(p,.0180*rs.uniform(.92,1.08),.010,((0,.4),(.12,1),(.8,1.05),(1,.30)))
    return g.done('hair_parted',m)
def circlet(B,mm):
    """a thin band across the brow"""
    g=Gr(B);A=np.linspace(-1.95,1.95,60);p=np.array([g.S.at(g.d((math.sin(a)*.098,-math.cos(a)*.112-.006,1.548+.012*abs(a)-.010*math.exp(-(a/.16)**2))),.0125 if abs(a)<.8 else .016) for a in A]);p=sm(p,3);v=p-HR.SK
    tubes('helmcirclet',[(p,np.full(60,.0050),np.full(60,.0036),v/np.linalg.norm(v,axis=1)[:,None])],mm,8).modifiers.new('s','SUBSURF').render_levels=1

# how much of what sets a folk apart is kept on the real head, and how large the hands are beside a man's
for P_,am_,ha_ in((ELFM,.75,.90),(ELFW,.70,.86),(DWM,.95,1.10),(DWW,.85,.96),(HAM,.80,.80),(HAW,.80,.78),(ORM,.95,1.04),(ORW,.90,.94),(GOB,.95,1.22),(HOB,.95,1.04),(OGR,.95,1.14),(HIL,.95,1.16),(FRO,.95,1.12),(STO,.95,1.16),(GHO,.8,1.),(WIG,.8,.9),(DRY,.7,.86)):P_['amp']=am_;P_['hand']=ha_
