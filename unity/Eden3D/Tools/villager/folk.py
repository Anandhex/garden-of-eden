"""elves, dwarves, halflings and orcs: the same two bodies, moved a long way"""
from more import *
EAR=np.zeros(len(CV));EAR[np.unique(FQ[FS==29])]=1
def point(o,out,back,up,thin=.65):
    """draw the top of the ear out to a tip"""
    x,y,z=CX.T;t=ss(1.448,1.491,z)*ss(.078,.100,x)*EAR;c=o[(EAR>0)&(CX[:,2]>1.486)];c=np.c_[abs(c[:,0]),c[:,1:]].mean(0);sg=np.where(CV[:,0]<0,-1.,1.)
    q=np.c_[o[:,0]*sg,o[:,1:]];q=q+(c-q)*(thin*t**2)[:,None]*np.array([.55,1,.25])+(t**1.6)[:,None]*np.array([out,back,up]);q[:,0]*=sg;return q
def broad(o,wx,wy,belly=0):
    """wider and deeper below the neck"""
    z=CX[:,2];x=CX[:,0];y=CX[:,1];w=1-ss(1.27,1.34,z);o[:,0]*=1+wx*w;o[:,1]*=1+wy*w;o[:,1]-=belly*np.exp(-((z-.98)/.09)**2)*(y<0)*(x<.15);return o
def feet(o,k):
    z=CX[:,2];w=1-ss(.045,.12,z);sg=np.where(CV[:,0]<0,-1.,1.);m=z<.05;c=np.c_[abs(o[m,0]),o[m,1:]].mean(0);q=np.c_[o[:,0]*sg,o[:,1:]];q[:,:2]+=(q[:,:2]-c[:2])*((k-1)*w)[:,None];q[:,0]*=sg;return q
def elfbody(o):return point(broad(o,-.045,-.03),.034,.034,.040)
def elfwbody(o):return point(broad(o,-.03,-.02),.052,.034,.034)
def tucked(P,round_):
    """a body that also keeps itself with round ears, for the hair"""
    B=make(P);B.round=make(dict(P,after=round_));return B
def hairon(B,fn,*a):
    """hair goes on as if the ears had no points, so that the points stand out of it"""
    k=('a','a1','n1','bvh');o={q:getattr(B,q) for q in k}
    for q in k:setattr(B,q,getattr(B.round,q))
    fn(B,*a)
    for q in k:setattr(B,q,o[q])
def dwarfbody(o):return broad(o,.29,.32,.030)
def dwarfwbody(o):return broad(o,.17,.18,.012)
def halfbody(o):return point(feet(broad(o,.05,.08,.020),1.20),.004,.006,.014,.5)
def halfwbody(o):return point(feet(broad(o,.05,.05,.008),1.18),.004,.006,.014,.5)
def orcbody(o):return point(broad(o,.13,.12),.026,.024,.016)
def orcwbody(o):return point(broad(o,.08,.05),.022,.024,.018)
ELFM=dict(M_,after=elfbody,eye=.99,elh=.84,azw=1.09,tilt=.19,nose=(.62,.84,.96),jaw=-.15,chin=(0,-.005,-.006),bone=.85,cheek=.004,brow=-.004,ear=.86,head=.93,lidtop=.10,smile=.004)
ELFW=dict(W_,after=elfwbody,eye=1.03,elh=.96,azw=1.08,tilt=.24,nose=(.50,.70,.80),jaw=-.19,bone=1.15,cheek=.010,ear=.80,head=.92)
DWM=dict(M_,after=dwarfbody,head=1.22,eye=.86,elh=.80,nose=(1.12,1.02,1.08),noseup=-.001,jaw=.05,cheek=.010,brow=-.015,bone=1.2,ear=.92,lidtop=.14)
DWW=dict({**W_,**MAID},after=dwarfwbody,head=1.14,nose=(.78,.80,.88),jaw=-.03,cheek=.015,eye=1.0,ear=.74,chin=(0,-.006,-.002))
HAM=dict(M_,after=halfbody,head=1.20,eye=1.04,elh=.94,nose=(.84,.78,.86),noseup=.005,jaw=-.07,cheek=.014,brow=-.003,bone=.25,ear=1.0,smile=.0085,chin=(0,.002,.002))
HAW=dict({**W_,**MAID},after=halfwbody,head=1.20,eye=1.05,nose=(.58,.64,.72),noseup=.007,jaw=-.06,cheek=.016,ear=.86,smile=.0088,bone=.45,chin=(0,.0,.002))
ORM=dict(M_,after=orcbody,head=1.03,eye=.84,elh=.72,tilt=.10,nose=(1.18,.76,.92),noseup=.004,jaw=.13,chin=(0,-.016,-.006),cheek=.004,brow=-.020,bone=1.7,mouth=(1.22,1.1,.95),smile=-.002,ear=.86,lidtop=.16,muzzle=-.002,blush='#6d5a34',lidc='#4b4a2c')
ORW=dict(W_,after=orcwbody,head=.98,eye=.95,elh=.86,tilt=.18,nose=(.86,.70,.80),noseup=.004,jaw=-.02,chin=(0,-.012,-.008),cheek=.007,brow=-.008,bone=1.5,mouth=(1.06,1.05,.92),smile=.003,ear=.78,muzzle=.002,blush='#86643f',lidc='#4b4a2c')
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
        for j in range(3):g.grp=('beardplait',s,j);t=T*2*math.pi*3.0+j*2*math.pi/3;g.add(p+np.c_[np.cos(t)*w*.85,-np.sin(2*t)*w*.55,0*t],.0100,.0090,((0,.9),(.8,.9),(1,.3)),np.tile([0,-1.,.1],(50,1)))
        e=p[-6];an=np.linspace(0,2*math.pi,25);ring_.append((e+np.c_[np.cos(an)*.0105,np.sin(an)*.0105,0*an],np.full(25,.0062),np.full(25,.0028),np.c_[np.cos(an),np.sin(an),0*an]))
    g.done('beardplaits',m);tubes('helmring',ring_,mm,8).modifiers.new('s','SUBSURF').render_levels=1
def circlet(B,mm):
    """a thin band across the brow"""
    g=Gr(B);A=np.linspace(-1.95,1.95,60);p=np.array([g.S.at(g.d((math.sin(a)*.098,-math.cos(a)*.112-.006,1.548+.012*abs(a)-.010*math.exp(-(a/.16)**2))),.004 if abs(a)<.8 else .010) for a in A]);p=sm(p,3);v=p-HR.SK
    tubes('helmcirclet',[(p,np.full(60,.0030),np.full(60,.0016),v/np.linalg.norm(v,axis=1)[:,None])],mm,8).modifiers.new('s','SUBSURF').render_levels=1
