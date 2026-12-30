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
    mv((.074,-.040,1.362),(.034,.060,.032),(.0060,-.002,-.0100));mv((.040,-.105,1.340),(.034,.045,.022),(.0080,-.0060,-.0090));mv((0,-.126,1.336),(.036,.040,.022),(0,-.0230,-.0085));mv((.050,-.090,1.342),(.030,.044,.024),(.0010,-.0120,-.0010))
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
    return point(q,.012,.020,.012,front=-.022)
def thick(o):
    """heavy limbs: calves, ankles, wrists, hands and fingers all grow outwards from their own skin, and the waist with them"""
    from body import nrm,nb
    n=nrm(o,FQ);x,y,z=CX.T;G=lambda v,c,r:np.exp(-((v-c)/r)**2);s=arm_s(CV);arm=(x>.19)&(z<1.25)&(z>.60);leg=(z<.62)&~arm
    k=leg*(.015*G(z,.35,.11)*(1+.5*np.clip(n[:,1],0,1))+.0125*G(z,.105,.060)+.004*(z<.06))+arm*(.0045*ss(.24,.32,s)+.0085*G(s,.385,.045)+.0042*ss(.40,.44,s))+(~arm&~leg)*.016*G(z,1.02,.10)*(x<.19)
    for _ in range(4):k=.5*k+.5*nb(k[:,None])[:,0]
    return o+n*k[:,None]
def orcbody2(o):return orcish(thick(arms(bull(broad(o,.22,.20,.018),.52),.18)))
ORC=dict(M_,after=orcbody2,head=.98,eye=.80,elh=.86,tilt=.02,almond=(.06,-.05),nose=(1.05,.86,.95),noseup=.002,jaw=.05,chin=(0,-.004,-.006),cheek=.003,brow=-.010,bone=1.2,mouth=(1.16,1.05,.95),smile=-.0010,ear=.86,lidtop=.16,uneven=2.2,crooked=1.6,ek=.92,eyedx=-.0008,azwide=.06,hand=1.08)
def tusks(B):
    """two lower tusks, rooted in the jaw. The one on his right broke long ago: a stump, for `cap` to close with iron"""
    L=[]
    for sd,k,n in((-1,.86,13),(1,1.,18)):
        m=np.linalg.norm(B.c1-np.array([sd*.0245,-.146,1.3690]),axis=1).argsort()[:6];p=B.a1[m].mean(0);P=spline([p+[0,.0150,-.0140],p+[0,.0100,-.002],p+[sd*.0010,.0066,.0080],p+[sd*.0032*k,.0026,.0210*k],p+[sd*.0050*k,.0052,.0370*k]],18);t=np.linspace(0,1,18);r=.0106*np.interp(t,[0,.25,.5,.75,1],[1.08,1,.80,.52,.05]);L.append((P[:n],r[:n],r[:n]*.92,np.tile([0,-1.,0],(n,1))))
    return L
def cap(B,m,name='cap'):
    """iron over the broken tusk: a sleeve with a rolled edge, closed and worn round on top"""
    P,r,_,U=tusks(B)[0];P=P[8:];r=r[8:];q=P[-1]-P[-2];q/=np.linalg.norm(q);P=np.r_[P[:1],P,[P[-1]+q*.0022,P[-1]+q*.0032]];w=np.r_[r[0]*1.24,r*1.17,r[-1]*.86,r[-1]*.30];w[1]=r[0]*1.24;tubes(name,[(P,w,w*.92,np.tile([0,-1.,0],(len(P),1)))],m,18)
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
SCARS=(((.030,1.525),(.062,1.392),.0021,.0021),((-.070,1.405),(-.036,1.352),.0017,.0017),((.012,1.580),(-.030,1.560),.0013,.0012))
def finish(B):
    """an old hide: folds that run where the face has moved for sixty winters, each a groove with soft swellings beside it, and scars with real depth and raised edges"""
    from woman import eased
    eased(B,[((.072,-.088,1.455),(.018,.040,.020),.6,50),((.094,-.050,1.484),(.034,.044,.034),.7,320)]);rs=np.random.RandomState(8);L=[];z=B.z
    def ln(P,w,a,both=True):
        for sg in((-1,1) if both else (1,)):
            q=np.array(P,float)*[sg,1];n=14;t=np.linspace(0,1,len(q));u=np.linspace(0,1,n);r=np.c_[[np.interp(u,t,q[:,i]) for i in(0,1)]].T
            for _ in range(3):r[1:-1]=(r[:-2]+2*r[1:-1]+r[2:])/4
            r+=np.cumsum(rs.normal(0,.00022,(n,2)),0);L.append((r,w*rs.uniform(.85,1.15),a*rs.uniform(.8,1.2)))
    for i,h in enumerate((1.513,1.526,1.539,1.553)):ln([(-.058+.004*i,h-.004),(-.030,h+.003),(0,h-.002),(.030,h+.003),(.058-.004*i,h-.004)],.0017,.0013-.0002*i,False)
    ln([(.007,1.474),(.0085,1.492),(.0065,1.508)],.0016,.0017);ln([(0,1.462),(.014,1.465)],.0015,.0012)
    for e_ in((.088,1.486),(.092,1.470),(.089,1.452),(.082,1.438)):ln([(.063,1.460),((.063+e_[0])/2,(1.460+e_[1])/2+.001),e_],.0013,.0010)
    for d_ in(0,.0065,.0125):ln([(.021,1.448-d_),(.036,1.4405-d_*1.15),(.054,1.445-d_*1.1)],.0013,.0011)
    ln([(.022,1.424),(.036,1.402),(.045,1.378),(.047,1.352)],.0023,.0027);ln([(.038,1.372),(.040,1.354),(.036,1.334)],.0018,.0019)
    ln([(.060,1.420),(.064,1.394),(.057,1.360)],.0017,.0011);ln([(.074,1.404),(.074,1.380),(.066,1.352)],.0018,.0009)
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
    B.fold=G;B.a=B.a+nv*(D*front*eye)[:,None]
    # the under lip stands up round the root of each tusk like a collar, and is pushed out by it
    for P,r,_,_ in tusks(B):
        q=np.nonzero((z[:,2]<1.3768)&(z[:,2]>1.352)&(z[:,1]<-.115)&(z[:,0]*P[0,0]>0))[0];p=B.a[q];top=P[6,2];d=p-np.c_[np.interp(p[:,2],P[:,2],P[:,0]),np.interp(p[:,2],P[:,2],P[:,1]),p[:,2]];h=np.hypot(d[:,0],d[:,1])+1e-6;R_=r[2]
        p[:,2]+=.0062*np.exp(-(h/(1.9*R_))**4)*ss(1.352,1.366,z[q,2])*(d[:,1]<.004);k=np.maximum(0,1.13*R_-h)*(d[:,1]<.002)*ss(top+.004,top-.002,p[:,2]);p[:,:2]+=(d[:,:2]/h[:,None])*k[:,None];B.a[q]=p
    from woman import eased as e_;return e_(B,[((.0245,-.146,1.366),(.019,.030,.0105),.30,3)])
