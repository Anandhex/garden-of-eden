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
    w=np.exp(-((z-1.290)/.044)**4)*(x<.10);c=q[w>.6][:,1].mean();q[:,0]*=1-g('neck',.27)*w;q[:,1]=c+(q[:,1]-c)*(1-g('neckd',.16)*w)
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
    if g('noses',1.)!=1:sc((0,-.139,1.425),(.034,.050,.040),(g('noses'),)*3)
    for c_,r_,d_ in V.get('own',[]):mv(c_,r_,d_)
    if V.get('skull'):   # a broader braincase behind the face, and ears a little larger and higher
        q[:,0]*=1+V['skull']*ss(1.415,1.500,z)*ss(-.118,-.060,y);w=EAR*ss(.078,.100,x);a=q[(EAR>0)&(x>.09)].mean(0);q+=w[:,None]*((q-a)*np.array([.04,.09,.09])+[0,0,.0050])
    if V.get('set'):   # seen from the side the chin comes to rest just behind the lower lip
        for _ in range(3):d=at_((0,-.150,1.3675))[1]+.0030-q[(x<.012)&(z>1.325)&(z<1.350)&(y<-.10)][:,1].min();mv((0,-.128,1.339),(.034,.044,.022),(0,d,0));mv((.026,-.112,1.340),(.022,.036,.014),(0,d*.35,0))
    # even out the neck and the edge of the jaw, where several moves meet
    F_=np.concatenate([FQ[:,[0,1]],FQ[:,[1,2]],FQ[:,[2,3]],FQ[:,[3,0]]]);dg=np.bincount(F_.ravel(),minlength=len(q)).astype(float);wn=np.maximum(np.exp(-((z-1.285)/.036)**4)*(x<.13),.8*np.exp(-(((X-[.060,-.060,1.345])/[.040,.065,.026])**2).sum(1)**2))*(y>-.118)*notear;q[:,0]*=sg
    for _ in range(14):
        a=np.zeros_like(q);np.add.at(a,F_[:,0],q[F_[:,1]]);np.add.at(a,F_[:,1],q[F_[:,0]]);q+=(.6*wn)[:,None]*(a/np.maximum(dg,1)[:,None]-q)
    return q
VAR=dict(
 a=dict(taper=.100,apple=2.4,hollow=-.6,bone=.2,nosew=.88,nosed=.94,tip=.0026,tipf=.0004,bridge=.0008,long=-.0050,lips=1.30,pout=1.15,chinw=.82,chinh=.90,corner=.0022,own=[((.074,-.070,1.400),(.030,.050,.034),(.0050,0,0)),((.044,-.136,1.500),(.050,.030,.014),(0,.0006,.0024))]),   # round and open: full cheeks, short turned-up nose
 b=dict(taper=.075,apple=.6,hollow=1.8,bone=2.8,nosew=.80,nosed=1.00,tip=.0010,tipf=-.0006,bridge=-.0022,lips=1.10,pout=.42,mouthw=.93,chinw=1.00,chinf=-.0050,neck=.23,corner=.0016,own=[((.040,-.138,1.496),(.036,.028,.010),(0,-.0014,-.0012)),
  ((0,-.146,1.377),(.036,.030,.019),(0,.0050,0)),((0,-.150,1.3965),(.0055,.022,.0060),(0,.0011,0)),((.012,-.150,1.3955),(.0060,.022,.0070),(0,-.0007,0)),((.0165,-.143,1.4125),(.0070,.020,.0080),(-.0016,.0008,0)),((.024,-.128,1.436),(.012,.026,.014),(.0005,-.0016,0)),((0,-.128,1.339),(.036,.040,.022),(0,-.0086,-.0006)),((.030,-.112,1.341),(.022,.036,.014),(.0010,-.0040,-.0010)),   # the mouth further back, the chin further forward
  ((.066,-.066,1.350),(.024,.044,.013),(.0036,-.0010,-.0016)),((.040,-.055,1.322),(.050,.050,.017),(-.0020,.0040,.0080)),((0,-.085,1.318),(.034,.036,.016),(0,.0060,.0060))]),   # a clear edge to the jaw, nothing slack under it
 c=dict(taper=.150,apple=-.2,hollow=2.4,bone=1.2,nosew=.80,nosed=1.0,tip=-.0014,bridge=-.0002,long=.0100,lips=1.14,mouthw=.92,chinw=.80,neck=.28,corner=.0008,own=[((.080,-.060,1.440),(.030,.060,.050),(-.0040,0,0)),((.040,-.122,1.434),(.022,.030,.009),(0,.0016,0))]))      # long and fine: narrow, a long straight nose, heavier lids
# C's face with B's nose, a tenth smaller; the lips drawn back and the chin brought up to them. Three women who differ in eyes, brows and lips
_C=dict(taper=.150,apple=-.2,hollow=2.0,bone=1.4,nosew=.98,nosed=1.06,tip=-.0004,tipf=-.0010,bridge=-.0036,noses=.90,long=.0090,chinw=.84,neck=.27,set=1,own=[((.080,-.060,1.440),(.030,.060,.050),(-.0036,0,0)),
  ((0,-.146,1.377),(.036,.030,.019),(0,.0058,0)),((0,-.150,1.3965),(.0055,.022,.0060),(0,.0010,0)),((.0110,-.150,1.3955),(.0055,.022,.0070),(0,-.0006,0)),
  ((.064,-.066,1.350),(.026,.046,.012),(.0030,-.0010,-.0014)),((.036,-.050,1.318),(.050,.046,.019),(-.0020,.0050,.0120)),((0,-.078,1.314),(.034,.040,.018),(0,.0050,.0110))])
VAR['d']=dict(_C,lips=1.14,pout=.50,mouthw=.94,corner=.0014,fold=.8)
VAR['e']=dict(_C,lips=1.34,pout=.75,mouthw=.86,corner=.0004,fold=.1,own=_C['own']+[((0,-.150,1.3665),(.016,.022,.0075),(0,-.0014,-.0010))])
VAR['f']=dict(_C,lips=.88,pout=.15,mouthw=1.08,corner=.0028,fold=2.0,own=_C['own']+[((.050,-.132,1.482),(.022,.026,.009),(0,-.0012,-.0022))])
# the one he chose: the first face with the second's lower lip and a softer copy of its brows; a shorter, finer nose, a wider mouth with a clear bow, calmer lids, a slimmer neck
VAR['g']=dict(_C,lips=1.16,pout=.62,mouthw=1.08,corner=.0014,fold=.9,neck=.362,neckd=.262,skull=.035,ball=.68,long=.0072,own=_C['own']+[
  ((0,-.150,1.4140),(.021,.030,.0150),(0,.0010,.0052)),((.0125,-.146,1.4120),(.0070,.020,.0090),(-.0014,.0004,0)),   # nose
  ((0,-.150,1.3650),(.0175,.022,.0070),(0,-.0015,-.0011)),((.0085,-.150,1.3905),(.0050,.018,.0032),(0,-.0008,.0011)),((0,-.151,1.3905),(.0030,.018,.0034),(0,.0006,-.0009)),((.0345,-.124,1.3765),(.0060,.016,.0070),(0,.0014,0)),   # lower lip, bow, corners
  ((.044,-.136,1.494),(.036,.026,.0090),(0,-.0016,0))])
LOOK=dict(g=dict(browt=.35,browtilt=.10),d=dict(browt=1.15,browtilt=.17),e=dict(browt=.75,browtilt=.05),f=dict(browt=1.9,browtilt=.28))
MORE=dict(g=dict(fine=1,browarch=1.15,browz=.0010,browsoft=1),d=dict(browarch=.7,browz=.0004),e=dict(browarch=1.7,browz=.0018,lidtop=.03),f=dict(browarch=.35,browz=-.0024,lidtop=.13))
EY=dict(g=(.21,.05),d=(.14,.05),e=(.05,-.02),f=(.27,.17),a=(.12,.02),b=(.17,.10),c=(.26,-.03))
def person_(k):
    f=lambda o:womanly(o,VAR[k]);return dict(W_,ear=.40,eye=dict(a=1.05,b=1.0).get(k,.93),almond=EY[k],uneven=.8,after=f,**(dict(ek=1.17,eyedx=-.0026) if k=='b' else dict(ek=1.15,azwide=.15,eyedx=EYEDX+.0012*(k=='g'),eyedy=.0034,browlift=.0002,lashln=.62,**MORE[k]) if k in 'defg' else {}))
EYEDX=-.0054
def eased(B,spots):
    """the finer skin made even in some places: (place, how wide, how much, how often). Nothing nearer the eyes than the lids is touched"""
    for v_,f_,c_ in(('a','f','z'),('a1','f1','c1')):
        p=getattr(B,v_).copy();f=getattr(B,f_);c=getattr(B,c_);X=np.c_[abs(c[:,0]),c[:,1:]];d=np.linalg.norm(np.c_[abs(p[:,0]),p[:,1:]]-B.e,axis=1)/B.R;far=ss(1.45,1.9,d);far[np.unique(f[np.repeat(B.fs1,4 if v_=='a' else 1)==29])]=0   # nor the ear
        for at,r,k,n in spots:
            w=k*np.exp(-(((X-np.array(at))/np.array(r))**2).sum(1)**2)*far;on=np.nonzero((w[f]>.004).any(1))[0];g=f[on];i_=np.r_[g[:,0],g[:,1],g[:,2],g[:,3]];j_=np.r_[g[:,1],g[:,2],g[:,3],g[:,0]];n_=np.zeros(len(p));np.add.at(n_,i_,1);np.add.at(n_,j_,1);w=np.where(n_>0,w,0)
            for _ in range(n if v_=='a' else n//4+1):q=np.zeros_like(p);np.add.at(q,i_,p[j_]);np.add.at(q,j_,p[i_]);p+=w[:,None]*(q/np.maximum(n_,1)[:,None]-p)
        setattr(B,v_,p)
    from body import nrm;B.n1=nrm(B.a1,B.f1);B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);return B
def lipline(B):
    """the line where the lips meet runs in one even curve: the skin there is smoothed along the line, never across it"""
    for v_,f_,c_ in(('a','f','z'),('a1','f1','c1')):
        p=getattr(B,v_).copy();f=getattr(B,f_);c=getattr(B,c_);w=np.exp(-((c[:,2]-1.3768-2.2*c[:,0]**2)/.0062)**4)*(1-ss(.028,.038,abs(c[:,0])))*(c[:,1]<-.100);on=(w[f]>.02).all(1);g=f[on];e=np.r_[g[:,[0,1]],g[:,[1,2]],g[:,[2,3]],g[:,[3,0]]];e=np.unique(np.sort(e,1),axis=0);d=abs(c[e[:,0]]-c[e[:,1]]);e=e[d[:,0]>1.6*np.hypot(d[:,1]*.4,d[:,2])]
        n=np.bincount(e.ravel(),minlength=len(p));w=np.where(n>1,w,0)
        for _ in range(16 if v_=='a' else 5):q=np.zeros_like(p);np.add.at(q,e[:,0],p[e[:,1]]);np.add.at(q,e[:,1],p[e[:,0]]);p[:,1:]+=(.6*w)[:,None]*(q/np.maximum(n,1)[:,None]-p)[:,1:]
        setattr(B,v_,p)
    return B
def finish(B):
    """no crease beside the eye to catch the light, and lips whose edge melts into the skin"""
    lipline(B)
    B=eased(B,[((.0085,-.148,1.4400),(.0085,.030,.022),.5,24),((.070,-.088,1.455),(.020,.040,.024),.6,60),((0,-.150,1.3940),(.026,.030,.0055),.45,10),((0,-.150,1.3605),(.026,.030,.0055),.45,10),((.030,-.130,1.377),(.012,.030,.012),.4,8),((.084,-.045,1.425),(.022,.028,.055),.6,140),((.0,-.058,1.316),(.070,.060,.020),.6,200)])
    return ears(eased(refine(neckwork(B)),[((.084,-.070,1.460),(.032,.050,.060),.75,420),((.090,-.040,1.415),(.016,.024,.050),.75,260),((.066,-.088,1.395),(.030,.045,.028),.6,160),((.014,-.140,1.446),(.012,.030,.022),.5,20),((.0,-.150,1.3985),(.020,.030,.0065),.6,14)]))
def refine(B):
    """what the first shape left hard: a bridge with steep sides, sharp nostrils, a straight open line between the lips, hollow cheeks, and a corner where the neck meets the shoulders"""
    for v_,c_ in(('a','z'),('a1','c1')):
        p=getattr(B,v_);c=getattr(B,c_);X=np.c_[abs(c[:,0]),c[:,1:]];sg=np.where(c[:,0]<0,-1.,1.)
        def mv(at,rad,d):w=np.exp(-(((X-np.array(at))/np.array(rad))**2).sum(1));p[:,0]+=w*d[0]*sg;p[:,1]+=w*d[1];p[:,2]+=w*d[2]
        # the sides of the nose run out into the cheeks
        mv((.0125,-.140,1.450),(.0070,.030,.019),(.0016,-.0044,0));mv((.0190,-.133,1.438),(.0085,.030,.016),(.0004,-.0040,0));mv((.0270,-.128,1.425),(.0110,.030,.014),(0,-.0024,0))
        # tip and wings one rounded form, nostrils smaller
        mv((.0095,-.152,1.4185),(.0070,.020,.0065),(.0004,-.0010,-.0004));mv((.0095,-.150,1.4128),(.0075,.018,.0042),(-.0002,-.0006,-.0012));mv((0,-.154,1.4170),(.0062,.022,.0085),(0,-.0030,-.0008));mv((.0165,-.142,1.4130),(.0050,.018,.0070),(-.0008,-.0012,-.0004));mv((0,-.150,1.4060),(.0040,.016,.0060),(0,-.0002,.0004))
        mv((0,-.156,1.4120),(.0080,.020,.0060),(0,-.0002,-.0004));mv((.0175,-.138,1.4060),(.0055,.018,.0055),(-.0006,0,.0030))
        # its under side level, so that it is not seen from ahead, with two small oval nostrils in it
        mv((.0085,-.153,1.4140),(.0100,.013,.0060),(0,0,-.0036));mv((.0140,-.148,1.4150),(.0060,.013,.0065),(.0006,-.0006,-.0040));mv((.0110,-.139,1.4070),(.0100,.010,.0060),(0,-.0006,.0062))
        from body import nrm;n=nrm(p,B.f if v_=='a' else B.f1);q=np.c_[abs(p[:,0]),p[:,1:]];on=(n[:,2]<-.25)&(X[:,2]<1.420)&(X[:,2]>1.400)&(X[:,1]<-.130)
        c0=q[on&(X[:,0]<.013)&(X[:,0]>.003)].mean(0);d=((q[:,0]-.0074)/.0033)**2+((q[:,1]-c0[1]+.0004)/.0046)**2;p[:,2]+=.0052*np.exp(-d**1.6)*on
        # lips: full above as below, meeting in a soft curved line
        mv((0,-.150,1.3850),(.0225,.022,.0058),(0,-.0050,0));mv((0,-.150,1.3950),(.0200,.022,.0036),(0,.0016,0));mv((.0075,-.150,1.3925),(.0060,.020,.0040),(0,-.0005,.0005));mv((.0170,-.145,1.3825),(.0090,.022,.0045),(0,-.0012,0));mv((0,-.150,1.3700),(.0200,.022,.0050),(0,-.0014,0))
        m=np.exp(-((X[:,2]-1.3768-2.2*X[:,0]**2)/.0060)**4)*(X[:,1]<-.095);t=np.clip(X[:,0]/.031,0,1.3);p[:,2]+=m*(-.0006*np.exp(-(t/.30)**2)+.0006*np.exp(-((t-.55)/.28)**2)-.0004*np.exp(-((t-1.)/.2)**2));up=np.tanh((X[:,2]-1.3768-2.2*X[:,0]**2)/.0006);k=np.exp(-((X[:,2]-1.3768-2.2*X[:,0]**2)/.0030)**2)*(X[:,1]<-.095)*(1-ss(.9,1.1,t));p[:,2]-=.00055*up*k
        # cheeks without a hollow, and flesh before the ear
        mv((.060,-.098,1.396),(.026,.040,.022),(.0036,-.0034,0));mv((.072,-.070,1.385),(.022,.045,.026),(.0036,0,0));mv((.084,-.050,1.400),(.014,.026,.030),(.0014,-.0006,0))
        # one slope from the neck to the shoulder
        mv((.060,.004,1.302),(.024,.045,.022),(.0050,0,.0150));mv((.094,.006,1.285),(.034,.050,.026),(0,0,.0060))
    from body import nrm
    g=B.f;E=np.r_[g[:,[0,1]],g[:,[1,2]],g[:,[2,3]],g[:,[3,0]]]
    for v_,f_,c_ in(('a','f','z'),('a1','f1','c1')):
        p=getattr(B,v_);f=getattr(B,f_);c=getattr(B,c_);E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];inn=INNER(p,f);x_=abs(c[:,0]);w=np.exp(-(((np.c_[x_,c[:,1:]]-[.066,.010,1.292])/[.050,.070,.036])**2).sum(1)**2)*(1-inn);n_=np.maximum(np.bincount(E.ravel(),minlength=len(p)),1)
        on=np.nonzero(w[E].max(1)>.01)[0];e=E[on];dg=np.maximum(np.bincount(e.ravel(),minlength=len(p)),1);w=np.where(dg==n_,w,0)
        for _ in range(160 if v_=='a' else 40):q=np.zeros_like(p);np.add.at(q,e[:,0],p[e[:,1]]);np.add.at(q,e[:,1],p[e[:,0]]);p=p+(.6*w)[:,None]*(q/dg[:,None]-p)
        setattr(B,v_,p)
    # the skin beside the outer corner of the eye lies even
    p=B.a;f=B.f;X=np.c_[abs(B.z[:,0]),B.z[:,1:]];E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];w=np.exp(-(((X-[.0625,-.112,1.470])/[.0055,.030,.012])**2).sum(1)**2)+np.exp(-(((X-[.040,-.128,1.4800])/[.022,.030,.0022])**2).sum(1)**2)*.5
    on=np.nonzero(w[E].max(1)>.01)[0];e=E[on];dg=np.maximum(np.bincount(e.ravel(),minlength=len(p)),1);w=np.where(dg==np.bincount(E.ravel(),minlength=len(p)),np.minimum(w,1),0)
    for _ in range(14):q=np.zeros_like(p);np.add.at(q,e[:,0],p[e[:,1]]);np.add.at(q,e[:,1],p[e[:,0]]);p=p+(.5*w)[:,None]*(q/dg[:,None]-p)
    B.a=p;B.n1=nrm(B.a1,B.f1);return B
def ears(B,k=.82,near=.72):
    """a tenth smaller, closer to the head, the rim and the fold inside it even and the top round"""
    for v_,f_ in(('a','f'),('a1','f1')):
        p=getattr(B,v_).copy();f=getattr(B,f_);m=np.zeros(len(p),bool);m[np.unique(f[np.repeat(FS,len(f)//len(FS))==29])]=1;E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];rim=np.zeros(len(p),bool);o=~m;b=E[m[E[:,0]]!=m[E[:,1]]].ravel();rim[b[m[b]]]=1
        w=m.astype(float);w[rim]=.0;e=E[m[E].any(1)]
        def lap(x):q=np.zeros_like(x);np.add.at(q,e[:,0],x[e[:,1]]);np.add.at(q,e[:,1],x[e[:,0]]);d=np.maximum(np.bincount(e.ravel(),minlength=len(x)),1);return q/(d[:,None] if x.ndim>1 else d)-x
        for _ in range(6):w=np.where(m&~rim,w+.5*lap(w),0)
        w=np.where(m,np.clip(w,0,1),0);w=ss(0,.9,w)
        for i in range(70 if v_=='a' else 18):p+=(.50*w)[:,None]*lap(p);p-=(.515*w)[:,None]*lap(p)
        for sd in(-1,1):
            s_=m&(p[:,0]*sd>0);r_=rim&(p[:,0]*sd>0);c=p[r_].mean(0);q=p[s_];h=p[s_][:,0]*sd;base=np.percentile(p[r_][:,0]*sd,50)
            d=q-c;d=d*[1,k,k];out=np.maximum(0,h-base);ww=ss(0,.010,out);n_=c+d;n_[:,0]=sd*(h-out*(1-near));z0=n_[:,2];p[s_]=q+(n_-q)*np.maximum(ww,.95*np.minimum(1,1.6*w[s_]))[:,None]
        for i in range(6):p+=(.5*np.where(rim,.6,w*.3))[:,None]*lap(p)*m[:,None]
        setattr(B,v_,p)
    from body import nrm;B.n1=nrm(B.a1,B.f1);B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);return B
def line_(p,L):
    """how far each point lies from a line through space, and how far along it"""
    L=np.array(L,float);A=L[:-1];E=np.diff(L,axis=0);X=p[:,None]-A[None];u=np.clip((X*E).sum(2)/(E**2).sum(1),0,1);d=np.linalg.norm(X-u[...,None]*E,axis=2);k=d.argmin(1);n=np.arange(len(p));return d[n,k],(k+u[n,k])/len(A)
FWD,LOW=.013,.037   # how far the head goes forward, and down
def EARS(c,f):
    e=np.zeros(len(c));e[np.unique(f[np.repeat(FS,len(f)//len(FS))==29])]=1
    for _ in range(3):m=e[f].max(1);e[f[m>0].ravel()]=1
    return e
def INNER(p,f):
    """1 on the inside of the mouth and throat, which lies within the neck and must stay there"""
    k=np.repeat(FS,len(f)//len(FS));e=np.zeros(len(p));e[np.unique(f[k==49])]=1;q=np.zeros(len(p));q[np.unique(f[(k==47)|(k==48)])]=1;return np.maximum(e,q*(p[:,1]>-.112))
def neckwork(B):
    """her neck built anew, after photos of women's necks from ahead, from the side and between: it leans forward from the shoulders to the skull, its sides are nearly straight inside the corner of the jaw, and under the skin lie a soft muscle from behind each ear to the collarbone, the throat, the hollow at its foot and the collarbones. The face is only carried forward, not changed"""
    from body import nrm,subd
    F=lambda h:-.069-.34*(h-1.245);K=lambda h:.041-.33*(h-1.255);jc,nw=B.P.get('jawc',1.),B.P.get('neckw',1.);WD=lambda h:nw*np.interp(h,[1.225,1.24,1.262,1.28,1.30,1.34,1.40],[.092,.076,.0620,.0490,.0400,.0362,.0370])
    for v_,f_,c_ in(('a','f','z'),('a1','f1','c1')):
        p=getattr(B,v_).copy();f=getattr(B,f_);c=getattr(B,c_);cx=abs(c[:,0]);g=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];deg=np.bincount(g.ravel(),minlength=len(p));near=cx<.17;inn=INNER(p,f);fade=1-ss(.05,.15,cx)*(1-ss(1.29,1.33,p[:,2]))
        def even(p,w,n):
            on=np.nonzero((w[g]>.003).any(1))[0];e=g[on]
            for _ in range(n if v_=='a' else n//4+1):q=np.zeros_like(p);np.add.at(q,e[:,0],p[e[:,1]]);np.add.at(q,e[:,1],p[e[:,0]]);d=np.bincount(e.ravel(),minlength=len(p));p=p+(.6*np.where(d==deg,w,0))[:,None]*(q/np.maximum(d,1)[:,None]-p)
            return p
        # the head goes forward as it is; the pit of the neck and the top of the chest go back
        t=np.clip((p[:,2]-1.238)/.085,0,1);t=np.maximum(t,ss(-.070,-.085,p[:,1])*ss(1.300,1.322,p[:,2]));p[:,1]-=FWD*t*fade
        w=ss(1.150,1.236,p[:,2])*(1-ss(1.25,1.31,p[:,2]))*(1-ss(.05,.165,cx))*ss(-.02,-.055,p[:,1]);p[:,1]+=.024*w
        # the rings of the neck
        x,y,h=p.T.copy();y0=(F(h)+K(h))/2;D=(K(h)-F(h))/2;W=WD(h);a_=abs(x)/W;b_=abs(y-y0)/D;r=(a_**2.2+b_**2.2)**(1/2.2)+1e-6;fr=ss(.25,.9,(y0-y)/D/r)
        J=np.where(y<-.068,1.372-.034*(-.068-y)/.079,1.372+np.maximum(y+.068,0)*1.6);J=np.minimum(J,1.400);bk=ss(-.066,-.040,y);w=(fr*ss(1.228,1.252,h)+(1-fr)*ss(1.272,1.306,h))*(1-ss(J-.012,J-.001,h)*(1-bk)-ss(1.352,1.408,h)*bk)*near*(p[:,2]<1.415)
        out=(r>1)&(h>1.315)&(y<-.055);w=np.where(out|(inn>0),0,w);p[:,0]=x+(x/r-x)*w;p[:,1]=y+(y0+(y-y0)/r-y)*w
        sh=1-ss(.075,.155,cx);nk=np.exp(-((p[:,2]-1.300)/.062)**4)*sh*(1-ss(J-.004,J+.006,p[:,2])*(1-bk));nk=np.maximum(nk,bk*np.exp(-((p[:,2]-1.385)/.030)**4)*near*(1-EARS(c,f)));p=even(p,nk*.9*(1-inn),240)
        # the corner of the jaw, clear below each ear, and its edge towards the chin
        q=np.c_[abs(p[:,0]),p[:,1:]];sg=np.sign(p[:,0]);w=np.exp(-(((q-[.050,-.072,1.376])/[.022,.021,.015])**2).sum(1));p[:,0]+=sg*.0014*jc*w;p[:,2]-=.0010*jc*w
        # what lies under the skin
        n=nrm(p,f);q=np.c_[abs(p[:,0]),p[:,1:]];side=np.linalg.norm;H=np.zeros(len(p));on=near&(inn<1)&(p[:,2]>1.19)&(p[:,2]<1.43)
        d,u=line_(q,[(.050,-.036,1.408),(.046,-.050,1.360),(.036,-.068,1.310),(.022,-.070,1.274),(.0145,-.068,1.254)]);H+=.0034*np.exp(-(d/.0105)**2)*ss(0,.18,u)*(1-.5*ss(.72,1.,u));d2,_=line_(q,[(.034,-.076,1.345),(.022,-.086,1.310),(.011,-.079,1.268)]);H-=.0016*np.exp(-(d2/.009)**2)
        d,u=line_(q,[(.036,-.066,1.310),(.040,-.060,1.280),(.046,-.058,1.258)]);H+=.0010*np.exp(-(d/.009)**2)
        gs=lambda at,r_:np.exp(-(((q-np.array(at))/np.array(r_))**2).sum(1))
        H+=.0008*gs((0,F(1.312),1.312),(.010,.02,.012))+.0004*gs((0,F(1.285),1.285),(.010,.02,.022));H-=.0024*gs((0,-.069,1.252),(.0125,.026,.0120));d,u=line_(q,[(.052,-.050,1.404),(.049,-.056,1.375),(.045,-.072,1.361),(.036,-.100,1.349)]);H-=.0010*np.exp(-(d/.0085)**2)*ss(0,.12,u)*(1-ss(.8,1.,u))
        bv=BVHTree.FromPolygons([V(k) for k in p],[tuple(map(int,k)) for k in f]);on_=lambda x_,z_:(x_,(lambda h_:h_[0][1] if h_[0] is not None else -.05)(bv.ray_cast(V((x_,-.6,z_)),V((0,1,0)))),z_)
        L=[on_(*k) for k in((.013,1.246),(.030,1.2465),(.052,1.249),(.075,1.2535),(.098,1.259),(.118,1.264))];d,u=line_(q,L);cl=np.where(p[:,1]<.0,1,0)*(1-ss(.62,1.,u));H+=.0044*np.exp(-(d/.0085)**2)*cl
        H-=.0056*gs(on_(.054,1.271),(.026,.030,.0120));H-=.0022*gs(on_(.055,1.230),(.036,.030,.0085))
        p=p+n*(H*on)[:,None];p=even(p,np.exp(-((p[:,2]-1.300)/.10)**4)*sh*(p[:,2]<J-.003)*(1-inn)*.5,8);p[:,2]-=LOW*ss(1.252,1.335,p[:,2])*(1-ss(.05,.13,cx)*(1-ss(1.29,1.33,p[:,2])));setattr(B,v_,p)
    s_=np.array([0,-FWD,-LOW]);B.e=B.e+s_;B.sk=B.sk+s_;B.n1=nrm(B.a1,B.f1);B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);return B
def combed(B,m,n=10500,seed=5):
    """one plain way of wearing it: parted in the middle, combed back over the tops of the ears, and knotted low at the neck. Every hair is drawn; at the hairline they are fewer, finer and shorter"""
    from groom import Gr,FL
    from strands import LOCKS
    g=Gr(B,seed);rs=g.rs;z=B.z;ax=abs(z[:,0]);hl=FL(z[:,1],ax);up=z[:,2]-hl;ok=(up>-.0035)&(z[:,2]>1.37)&(ax<.115)
    ok[np.unique(B.f[np.repeat(FS,16)==29])]=False
    # the scalp under it is stained as dark as the hair, fading out over a finger's breadth at the hairline
    N=bpy.data.objects['body'];nv=np.zeros(len(B.a)*3);N.data.vertices.foreach_get('normal',nv);nv=nv.reshape(-1,3);er=np.zeros(len(B.a));er[np.unique(B.f[np.repeat(FS,16)==29])]=1;w=ss(-.002,.012,up+.0016*np.sin(z[:,0]*410)+.0012*np.sin(z[:,1]*530+z[:,0]*170))*(z[:,2]>1.37)*(1-er);at=N.data.attributes['Col'];c_=np.zeros(len(at.data)*4,np.float32);at.data.foreach_get('color',c_);c_=c_.reshape(-1,4);c_[:,:3]+=(np.array(lin('#2f1e13'))-c_[:,:3])*(.93*w)[:,None];at.data.foreach_set('color',c_.ravel())
    ix=np.nonzero(ok)[0];pr=.45+.55*ss(-.0035,.010,up[ix]);ix=rs.choice(ix,n,p=pr/pr.sum());t_=g.rel((0,.088,1.432));bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);h_=bv.ray_cast(V((0,.6,t_[2])),V((0,-1,0)));c=np.array(h_[0])+[0,-.006,0];C=[];kd=c-HR.SK
    for i in ix:
        q=B.a[i];x,y,h=z[i];sd=1 if x>rs.normal(0,.0012) else -1;e_=ss(-.0035,.012,np.array([up[i]]))[0];hi=float(np.clip((h-1.50)/.09,0,1));fr=float(np.clip((.05-y)/.17,0,1));d0=q-HR.SK
        md=g.d((sd*(.094-.010*hi),.012+.030*(1-fr)+.016*hi,1.482+.050*hi));D=[d0,md*(.65*fr+.35)+d0*(.65*(1-fr)),kd+np.array([sd*.012,0,.010*(hi-.4)])]
        cl=np.sin(h*190+y*120)*.5+np.sin(y*260-h*90+x*60)*.5;H=[.0002,.0050+.0022*cl+.0040*hi+rs.uniform(-.001,.0016),.0070+.0020*cl+rs.uniform(-.001,.0016),.004+.004*rs.rand()]
        pt=g.path(D,H,20);t=np.linspace(0,1,20);pt[0]=q;
        if pt[:,2].min()<min(q[2],c[2])-.012:continue   # its way over the skull missed and met the shoulder
        j=1 if e_>.55 or rs.rand()<e_ else rs.uniform(.25,.6);wd=.00040*(.45+.55*e_)*rs.uniform(.75,1.2)
        if j<1:m_=max(6,int(20*j));pt=pt[:m_]+np.linspace(0,1,m_)[:,None]**2*nv[i]*rs.uniform(0,.004);f=(1-np.linspace(0,1,m_)**2)
        else:f=np.interp(t,[0,.12,1],[.5,1,1])
        wv=(pt-HR.SK);C.append((pt,wd*f+1e-5,wd*f+1e-5,wv))
    # the knot: hanks wound round one another
    R_=.0235*g.k/.79
    for i in range(1300):
        a0=rs.uniform(0,6.28);b=rs.uniform(0,6.28);T=np.linspace(0,1,26)*rs.uniform(3.2,5.2);hk=int(rs.randint(5));rr=.0085+.0022*np.sin(T*1.5+hk*1.26);a=a0+T;bb=b+T*.9;dx=(R_*.62+rr*np.cos(bb));P=c+np.c_[np.cos(a)*dx,.016+np.sin(bb)*rr*1.15,np.sin(a)*dx*.94];f=np.interp(np.linspace(0,1,26),[0,.1,.9,1],[.3,1,1,.3])*.00036;C.append((P,f,f,P-c))
    o=tubes('hair_combed',C,m,4);v=np.concatenate([np.repeat(P,4,0) for P,*_ in C]);v=np.concatenate([np.c_[np.full(len(P)*4,i*7.3),np.full(len(P)*4,i%13),np.repeat(np.linspace(0,2,len(P)),4)] for i,(P,*_) in enumerate(C)]);o.data.attributes.new('hv','FLOAT_VECTOR','POINT').data.foreach_set('vector',v.astype(np.float32).ravel());return o
