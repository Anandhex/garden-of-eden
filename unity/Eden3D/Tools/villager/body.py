import sys,os
from cloth import *
import head as H, hair as HR
CV=V0; CX=np.c_[abs(CV[:,0]),CV[:,1:]]
EDG=np.unique(np.sort(np.concatenate([FQ[:,[i,(i+1)%4]] for i in range(4)]),1),axis=0);DEG=np.bincount(EDG.ravel(),minlength=len(CV))
def nb(o,E=EDG,dg=DEG):
    a=np.zeros_like(o);np.add.at(a,E[:,0],o[E[:,1]]);np.add.at(a,E[:,1],o[E[:,0]]);return a/dg[:,None]
class Sc:
    """brushes placed in the woman's rest shape, applied to any body with the same mesh"""
    def __init__(s,v):s.p=v.copy();s.sg=np.where(CV[:,0]<0,-1.,1.);s.p[:,0]*=s.sg;s.base=s.p.copy()
    def C(s,c):c=np.array(c,float);i=np.linalg.norm(CX-c,axis=1).argmin();return s.base[i]+c-CX[i]
    def g(s,c,r):return np.exp(-(((CX-np.array(c))/np.array(r))**2).sum(1)*1.5)
    def mv(s,c,r,d):s.p+=s.g(c,r)[:,None]*np.array(d);return s
    def sc(s,c,r,k):s.p+=s.g(c,r)[:,None]*(s.p-s.C(c))*(np.array(k)-1);return s
    def out(s):s.p[abs(CV[:,0])<1e-5,0]=0;o=s.p.copy();o[:,0]*=s.sg;return o
W_=dict(sex='f',bone=1.0,eyein=.0045,eye=1.02,elh=1.00,azw=1.03,tilt=.17,nose=(.54,.70,.78),noseup=.004,muzzle=.008,mouth=(.86,1,.86),smile=.0062,jaw=-.17,chin=(0,-.011,-.010),cheek=.008,brow=.001,ear=.62,head=.93,lidtop=.09)
MAID=dict(bone=.75,eye=1.07,elh=1.05,lidtop=.06,tilt=.12,cheek=.010,nose=(.52,.66,.74),noseup=.0055,smile=.0075,jaw=-.14)
M_=dict(sex='m',bone=1.0,eye=.94,elh=.84,azw=1.04,tilt=.08,nose=(.76,.80,.92),noseup=.002,muzzle=.007,mouth=(1.0,1,.84),smile=.003,jaw=-.075,chin=(0,-.004,-.006),cheek=.003,brow=-.010,ear=.72,head=.95,lidtop=.10)
REAL=dict(shape=[],age=0)
def snap(p,n,Tv,Tt,near=.0028,low=.235):
    """the finer net is laid on the real skin itself, so lips, lids and ears keep their edges"""
    bv=BVHTree.FromPolygons([V(q) for q in Tv],[tuple(map(int,q)) for q in Tt]);o=p.copy()
    for i in np.nonzero(p[:,2]>p[:,2].max()-low)[0]:
        h,hn,_,d=bv.find_nearest(V(p[i]),near)
        if h is not None and hn@V(n[i])>.45:o[i]+=(np.array(h)-p[i])*(1-(d/near)**2)
    return o
def nrm(v,f):
    n=np.zeros_like(v)
    for a,b,c in((0,1,2),(0,2,3)):
        q=np.cross(v[f[:,b]]-v[f[:,a]],v[f[:,c]]-v[f[:,a]])
        for i in(a,b,c):np.add.at(n,f[:,i],q)
    return n/np.maximum(np.linalg.norm(n,axis=1),1e-12)[:,None]
# what a face can be told apart by. Each: a place, how wide, and which way one millimetre of it goes (out, back, up)
BONES=dict(cheekbone=((.078,-.084,1.436),(.021,.032,.011),(.8,-.7,.3)),hollow=((.066,-.090,1.394),(.028,.042,.024),(-.9,.7,0)),ridge=((.040,-.138,1.496),(.038,.030,.011),(0,-1,-.3)),
 jaw=((.074,-.045,1.366),(.034,.056,.034),(1,0,-.25)),chin=((0,-.130,1.338),(.026,.034,.020),(0,-1,-.4)),chinwide=((.022,-.120,1.340),(.020,.032,.020),(1,0,0)),hump=((0,-.150,1.446),(.009,.030,.013),(0,-1,.1)),
 tip=((0,-.158,1.416),(.015,.024,.013),(0,-1,0)),droop=((0,-.157,1.414),(.015,.030,.013),(0,0,-1)),wings=((.017,-.140,1.411),(.010,.022,.011),(1,0,0)),under=((.040,-.120,1.432),(.022,.030,.009),(0,1,0)),
 fold=((.048,-.118,1.394),(.018,.032,.026),(.2,-1,0)),lips=((0,-.148,1.376),(.030,.030,.013),(0,-1,0)),temple=((.089,-.070,1.495),(.026,.044,.034),(-1,0,0)),browup=((.045,-.137,1.497),(.045,.030,.014),(0,0,1)),
 brow=((0,-.135,1.540),(.060,.050,.030),(0,-1,0)),jowl=((.052,-.092,1.350),(.022,.034,.016),(.6,-.5,-.8)))
def individual(P,s,e,R,x,y,z):
    """makes one person of the common head: by what sets them apart from the drawn man or woman (P), and a little of their own by their name"""
    m=P['sex']=='m';O=M_ if m else W_;rs=np.random.RandomState(sum(ord(c)*(i*7+3) for i,c in enumerate(sys.argv[-1].split(',')[0])));own=lambda k:float(np.clip(rs.normal(0,1),-1.6,1.6))*k
    f=P.get('amp',.62);A_=P.get('amp',.55);r=lambda k,i:(P[k][i]/O[k][i]) if k in P else 1.;d=lambda k:P.get(k,0)-O.get(k,0);kid=getattr(P.get('after'),'__name__','')=='childbody'
    nc=(0,-.139,1.421);nose=np.array([1+(r('nose',i)-1)*f*1.1 for i in range(3)])*(1+np.array([own(.07),own(.05),own(.05)]));w=s.g(nc,(.034,.045,.026));s.p+=w[:,None]*(s.p-s.C(nc))*(nose-1)
    s.mv((0,-.155,1.419),(.014,.02,.014),(0,-.002*own(.5),d('noseup')+own(.0010)));s.mv((0,-.141,1.445),(.010,.03,.020),(0,own(.0012)-(.0008 if m else 0),0))
    jw=(1-ss(1.345,1.425,z))*ss(1.30,1.335,z)*(1-ss(-.06,-.02,y));s.p[:,0]*=1+((P['jaw']*.55-.035 if kid else d('jaw')*A_)+own(.018 if kid else .028))*jw
    c=np.array(P.get('chin',(0,0,0)))-np.array(O['chin']);s.mv((0,-.128,1.338),(.028,.035,.022),tuple(c*f+[0,own(.0016),own(.0018)]))
    k=d('cheek')*f+own(.0014);s.mv((.066,-.100,1.418),(.030,.04,.022),(k*.5,-k,k*.6));k=d('brow')*f*.7+own(.0012);s.mv((.045,-.135,1.500),(.045,.03,.014),(0,k,k*.5))
    s.sc((0,-.14,1.377),(.042,.035,.018),(1+(r('mouth',0)-1)*f+own(.04),1,1+(r('mouth',2)-1)*f+own(.05)));s.mv((.030,-.13,1.378),(.010,.02,.012),(0,0,d('smile')*.5+own(.0006)))
    if P.get('mouthup'):s.mv((0,-.14,1.377),(.044,.035,.021),(0,0,P['mouthup']))
    bo=(P.get('bone',1)-O['bone'])*(.5 if 'amp' not in P else .8*A_);s.mv((.078,-.082,1.434),(.022,.034,.011),(.0040*bo,-.0030*bo,0));s.mv((.064,-.100,1.398),(.022,.030,.016),(-.0034*bo,.0030*bo,0))
    ear=np.zeros(len(x));ear[np.unique(FQ[FS==29])]=1;k=1+(P.get('ear',1)/O['ear']-1)*.4+own(.03);a=s.C((.092,-.012,1.44));w=ear*ss(.078,.100,x);s.p+=w[:,None]*(s.p-a)*(k-1)
    # the eyes: nearer or wider apart, larger or smaller, with all that lies round them
    ek=1+(P.get('eye',1)/O['eye']-1)*.35+(.13 if kid else 0);ek*=P.get('ek',1);dx=own(.0009)+P.get('eyedx',0);dy=P.get('eyedy',0);q=np.linalg.norm(s.p-e,axis=1);w=np.exp(-(q/(R*2.1))**4 if 'azwide' not in P else -(q/(R*2.45))**6)*(y<-.03);s.p=e+(s.p-e)*(1+(ek-1)*w)[:,None];s.p[:,0]+=dx*w;s.p[:,1]+=dy*w;e=e+[dx,dy,0];R=R*ek
    if P.get('almond'):   # narrower eyes with the outer corner higher: the lids turn round the eyeball, so they stay on it
        lo_,ti_=P['almond'];q=s.p-e;r_=np.linalg.norm(q,axis=1);az=np.arctan2(q[:,0],-q[:,1]);el=np.arctan2(q[:,2],np.hypot(q[:,0],q[:,1]));w=np.exp(-(r_/(R*1.75))**4)*(q[:,1]<0)
        el=el+w*(-lo_*ss(.02,.30,el)*(1-ss(.75,1.2,el))+lo_*.35*ss(.02,.25,-el)*(1-ss(.6,1.,-el))+ti_*np.clip(az,-.7,.9));az=az*(1+P.get('azwide',0)*w);s.p=np.where((w>1e-3)[:,None],e+np.c_[r_*np.cos(el)*np.sin(az),-r_*np.cos(el)*np.cos(az),r_*np.sin(el)],s.p)
    if P.get('corner'):s.mv((.030,-.13,1.378),(.012,.02,.012),(0,.0004,P['corner']))
    if not m and not kid:   # softer than the common head: a lighter jaw, a smaller chin, fuller lips
        s.p[:,0]*=1-.045*jw;s.sc((0,-.14,1.377),(.036,.035,.016),(.97,1,1.16));s.mv((0,-.14,1.377),(.024,.03,.012),(0,-.0012,0));s.sc((0,-.128,1.338),(.030,.035,.018),(.90,1,.95));s.mv((.045,-.137,1.493),(.045,.03,.014),(0,.0012,.0010));s.mv((.066,-.100,1.418),(.026,.035,.018),(.0006,-.0012,.0008))
    if kid:   # a child's face is short and round below the eyes, with a small nose and hardly any bridge to it
        w=(1-ss(1.40,1.47,z))*ss(1.29,1.335,z)*(1-ss(-.05,-.005,y))*(x<.12);zt=e[2]-R*1.1;s.p[:,2]+=w*np.maximum(zt-s.p[:,2],0)*.08
        s.p+=(s.g(nc,(.030,.045,.026))[:,None])*(s.p-s.C(nc))*(np.array([.92,.74,.84])-1);s.mv((0,-.141,1.450),(.012,.03,.022),(0,.0040,0));s.mv((.062,-.100,1.405),(.032,.045,.026),(.0016,-.0014,.0));s.mv((.079,-.050,1.366),(.026,.040,.020),(-.0040,0,.0010));s.sc((0,-.14,1.377),(.042,.035,.018),(.92,1,1.16));s.mv((.030,-.13,1.378),(.014,.02,.012),(0,.0010,.0034));s.mv((.045,-.105,1.352),(.024,.03,.014),(-.0030,.0040,.0010))
        s.mv((.045,-.137,1.493),(.045,.03,.014),(0,.0022,0));s.mv((0,-.140,1.540),(.060,.05,.030),(0,-.0050,0))
        w=np.exp(-((z-1.292)/.040)**4)*(x<.085);c=s.p[w>.6][:,1].mean();s.p[:,0]*=1-.13*w;s.p[:,1]=c+(s.p[:,1]-c)*(1-.12*w)
    fc=P.get('face',{})
    if fc:
        w=ss(1.30,1.35,z)*(x<.17);s.p[:,0]*=1+fc.get('wide',0)*w*(1-ss(1.50,1.56,z))
        zt=e[2]-R*1.2;w=ss(1.29,1.33,z)*(1-ss(-.06,-.01,y))*(x<.12);s.p[:,2]-=w*np.maximum(zt-s.p[:,2],0)*fc.get('long',0)
        for q_,v_ in fc.items():
            if q_ in BONES:c_,r_,d_=BONES[q_];s.mv(c_,r_,tuple(np.array(d_)*v_*.0016))
    h=1+(P.get('head',O['head'])/O['head']-1)*(.66 if P.get('head',1)>1 else 1);P_=np.array([0,-.005,s.p[(abs(z-1.352)<.012)&(x<.06),2].mean()]);fr_=1-ss(-.105,-.055,y);w=ss(1.325-.040*fr_,1.375-.045*fr_,z)*(x<.17);s.p=P_+(s.p-P_)*(1+(h-1)*w)[:,None];e=P_+(e-P_)*h;R=R*h
    if kid:   # a small round chin under the lip, and a soft line from it to the throat
        u,v_=P.get('jut',(.024,.006));s.mv((0,-.128,1.336),(.034,.046,.024),(0,-u,-v_));s.mv((.034,-.100,1.336),(.030,.040,.022),(0,-u*.45,-v_*.5))
    nk=P.get('neck',0)*.6;s.p[:,2]-=nk*ss(1.270,1.335,z)*(x<.17);e=e-[0,0,nk];return dict(e=e,R=R,h=h) if not s.__dict__.update(headk=h) else None
def make_real(P):
    """a person with a real head (reg.py) on the drawn body. P['shape']: what makes them themselves, brushes given on the woman's rest shape"""
    m=P['sex']=='m';D=np.load(OUT+'base_real_%s.npz'%P['sex']);z=CX[:,2];x=CX[:,0];y=CX[:,1];T=D['T'].copy();s=Sc(D['v'].astype(float))
    # hands a little smaller, arms and legs a little slimmer than drawn
    e0=D['e'].copy();R=float(D['R']);o=s.out()
    if P.get('hand',.88)!=1:
        k=P.get('hand',.88);W0=s.C((.318,-.013,.873));w=ss(.300,.335,x)*(z<1.0)*(z>.6);s.p+=(w*(k-1))[:,None]*(s.p-W0);o=s.out()
    o0=o.copy();s.p=np.c_[abs(o[:,0]),o[:,1:]];h=individual(P,s,e0,R,x,y,z);e0,R=h['e'],h['R'];o=s.out()
    if P.get('after'):o=P['after'](o)
    # no face is the same on both sides: a brow a little higher, the nose and the mouth a little to one side
    ra=np.random.RandomState(len(sys.argv[-1])*7+ord(sys.argv[-1][0]));sg=ra.choice([-1,1]);g_=lambda c_,r_:np.exp(-1.5*(((CX-np.array(c_))/np.array(r_))**2).sum(1))[:,None];am=ra.uniform(.7,1.2)*(.6 if P['sex']!='m' else 1)*P.get('uneven',1.5)
    o=o+g_((sg*.050,-.137,1.500),(.040,.03,.016))*[0,0,.0013*am]+g_((0,-.145,1.418),(.030,.035,.024))*[sg*.0011*am,0,0]+g_((0,-.14,1.374),(.040,.035,.022))*[-sg*.0009*am,0,0]+g_((sg*.030,-.13,1.378),(.014,.02,.012))*[0,0,.0009*am]+g_((-sg*.085,-.05,1.36),(.03,.05,.03))*[-sg*.0013*am,0,0]
    cr=P.get('crooked',0)*.0016;o=o+g_((0,-.150,1.432),(.014,.035,.016))*[sg*cr,0,0]+g_((0,-.156,1.414),(.016,.030,.013))*[-sg*cr*.5,0,0]   # a nose once broken
    # what the net does, the finer skin it is laid on does too
    mv=o-o0;hd=z>1.27
    from mathutils.kdtree import KDTree
    kt=KDTree(int(hd.sum()))
    for i in np.nonzero(hd)[0]:kt.insert(V(o0[i]),int(i))
    kt.balance()
    for i in np.nonzero(T[:,2]>T[:,2].max()-.27)[0]:
        g=kt.find_n(V(T[i]),12);w=np.array([math.exp(-(q[2]/max(g[4][2],1e-4))**2) for q in g]);T[i]+=(w[:,None]*mv[[q[1] for q in g]]).sum(0)/w.sum()
    # the drawn ears stood out further: where they were, in front of the ear, the net lies in small folds
    er=np.zeros(len(o),bool);er[np.unique(FQ[FS==29])]=True;ix=np.nonzero(~er&(x>.055)&(y<.0)&(y>-.095)&(z>1.375)&(z<1.50))[0];pe=o[er];de=np.array([np.linalg.norm(pe-o[i],axis=1).min() for i in ix]);wf=np.zeros(len(o));wf[ix]=1-ss(.022,.040,de)
    for _ in range(25):o=o+(.6*wf)[:,None]*(nb(o)-o)
    B=type('B',(),{})();B.P=P;B.m=m;B.v=o;B.e=e0;B.R=R;B.real=1;tt=D['tt'].reshape(-1,3)
    B.a,B.f=subd(o,FQ,2);B.z,_=subd(CV,FQ,2);B.a1,B.f1=subd(o,FQ,1);B.c1,_=subd(CV,FQ,1);B.fs1=np.repeat(FS,4)
    def lay(p,f,c):
        d=np.linalg.norm(np.c_[abs(p[:,0]),p[:,1:]]-e0,axis=1);q=snap(p,nrm(p,f),T,tt);k=((d>R*1.02)&(c[:,2]>1.33)).astype(float)
        if getattr(P.get('after'),'__name__','') in('elfbody','elfwbody','orcbody','orcwbody','gobbody','trollbody'):k*=1-ss(1.440,1.460,c[:,2])*ss(.080,.090,abs(c[:,0]))*ss(-.052,-.032,c[:,1])   # not on the drawn-out ear, and no hard line before it
        d_=(q-p)*k[:,None];i_=np.r_[f[:,0],f[:,1],f[:,2],f[:,3]];j_=np.r_[f[:,1],f[:,2],f[:,3],f[:,0]];n_=np.zeros(len(p));np.add.at(n_,i_,1);np.add.at(n_,j_,1)
        for _ in range(2):   # a point that found no skin, or the wrong side of a fold, goes where its neighbours went (else: small pits)
            av=np.zeros_like(p);np.add.at(av,i_,d_[j_]);np.add.at(av,j_,d_[i_]);av/=np.maximum(n_,1)[:,None];o_=(np.linalg.norm(d_-av,axis=1)>.00035)&(d>R*1.25);d_[o_]=av[o_]
        return p+d_
    B.a=lay(B.a,B.f,B.z);B.a1=lay(B.a1,B.f1,B.c1)
    if P.get('neck',0)>0:   # a short neck pinches the skin where the underside of the chin turns into the throat
        def even_(p,f,c,n):
            w=.6*np.exp(-(((np.c_[abs(c[:,0]),c[:,1:]]-[0,-.095,1.334])/[.040,.032,.016])**2).sum(1)**2);on=np.nonzero((w[f]>.01).any(1))[0];g=f[on];i_=np.r_[g[:,0],g[:,1],g[:,2],g[:,3]];j_=np.r_[g[:,1],g[:,2],g[:,3],g[:,0]];n_=np.zeros(len(p));np.add.at(n_,i_,1);np.add.at(n_,j_,1);w=np.where(n_>0,w*(w>.01),0);p=p.copy()
            for _ in range(n):
                q=np.zeros_like(p);np.add.at(q,i_,p[j_]);np.add.at(q,j_,p[i_]);p+=w[:,None]*(q/np.maximum(n_,1)[:,None]-p)
            return p
        B.a=even_(B.a,B.f,B.z,160);B.a1=even_(B.a1,B.f1,B.c1,40)
    t=(x<.125)&(z>.80)&(z<1.33)&(abs(y)<.13);i=np.argsort(z[t]);zz=z[t][i];aa=o[t][i,2];bz=np.linspace(.80,1.32,40);B.zt=(bz,np.array([aa[abs(zz-q)<.012].mean() for q in bz]));B.zm=lambda q:np.interp(q,B.zt[0],B.zt[1])+np.minimum(np.asarray(q)-B.zt[0][0],0)
    B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);B.hs=.79*s.headk;B.c2b=lambda q:(lambda i:B.a1[i]+(np.array(q,float)-B.c1[i]))(np.linalg.norm(B.c1-np.array(q,float),axis=1).argmin());B.sk=np.array([0,-.008,e0[2]+.030])
    B.n1=nrm(B.a1,B.f1);return B
def make(P):
    if P.get('real',int(os.environ.get('REAL','0'))):
        from men import FACES,framed
        k=sys.argv[-1].split(',')[0];return make_real(P if os.environ.get('PLAIN') else framed(dict(P,**FACES.get(k,{})),k))
    m=P['sex']=='m';v=np.load(OUT+'base_m.npz')['v'].astype(float) if m else CV.copy();e0=np.array([.0407,-.0828,1.63]) if m else np.array([.0473,-.0785,1.4633])
    s=Sc(v);z=CX[:,2];x=CX[:,0];y=CX[:,1]
    ear=np.zeros(len(v));ear[np.unique(FQ[FS==29])]=1;a=s.C((.092,-.012,1.44));w=ear*ss(.078,.100,x);k=P['ear'];s.p+=w[:,None]*((s.p-a)*(np.array([k*.85,k,k])-1)+np.array([0,.004,-.004]))
    s.sc((0,0,1.52),(.16,.17,.10),(1.04,1.02,1.02));s.mv((0,0,1.60),(.12,.14,.06),(0,0,.006))
    jaw=(1-ss(1.345,1.425,z))*ss(1.30,1.335,z)*(1-ss(-.06,-.02,y));s.p[:,0]*=1+P['jaw']*jaw
    if not m:s.mv((.066,-.055,1.368),(.022,.03,.018),(.004,.0,-.001));s.mv((.055,-.105,1.375),(.02,.03,.018),(-.004,.003,0))
    s.mv((.066,-.100,1.418),(.030,.04,.022),(P['cheek']*.5,-P['cheek'],P['cheek']*.6));s.mv((0,-.128,1.338),(.028,.035,.022),P['chin'])
    nc=(0,-.139,1.421);C=s.C(nc);w=s.g(nc,(.040,.045,.026));s.p+=w[:,None]*(s.p-C)*(np.array(P['nose'])-1);s.mv((0,-.155,1.419),(.014,.02,.014),(0,-.004,P['noseup']));s.mv((0,-.141,1.445),(.012,.03,.026),(0,-.0035,0))
    s.mv((0,-.146,1.378),(.034,.03,.026),(0,P['muzzle'],0));s.sc((0,-.14,1.377),(.05,.04,.022),P['mouth']);s.mv((.030,-.13,1.378),(.012,.02,.014),(.003,.001,P['smile']))
    s.mv((.045,-.135,1.505),(.045,.03,.018),(0,P['brow'],P['brow']*.6));s.mv((0,-.14,1.545),(.07,.05,.04),(0,-.003,0))
    if m:s.mv((.072,-.055,1.362),(.028,.045,.028),(.009,-.002,-.005));s.mv((.022,-.125,1.338),(.02,.03,.02),(.006,-.002,0));s.sc((0,-.02,1.33),(.10,.10,.05),(1.03,1.0,1))
    q=s.p-e0;r=np.linalg.norm(q,axis=1);az=np.arctan2(q[:,0],-q[:,1]);el=np.arcsin(np.clip(q[:,2]/np.maximum(r,1e-6),-1,1));w=np.exp(-((az/1.25)**4+(el/1.0)**4))*(1-ss(R0*1.35,R0*2.1,r))*(q[:,1]<.01)*(z>1.36)
    e=P['elh'];el2=el*(1+(np.where(el>0,e,1+(e-1)*.75)-1)*w)+P['tilt']*w*np.clip(az,-1,1)-P['lidtop']*w*ss(.05,.5,el)*(1-ss(.8,1.2,el));az2=az*(1+(P['azw']-1)*w)
    s.p=e0+np.c_[r*np.cos(el2)*np.sin(az2),-r*np.cos(el2)*np.cos(az2),r*np.sin(el2)];k=P['eye'];d=np.linalg.norm(s.p-e0,axis=1);w=(1-ss(R0*1.15,R0*2.3,d))*(z>1.34);s.p=e0+(s.p-e0)*(1+(k-1)*w)[:,None]
    ei=P.get('eyein',0);w=np.exp(-((np.linalg.norm(s.p-e0,axis=1)/(R0*1.9))**4))*(z>1.36);s.p[:,0]-=ei*w;e0=e0-np.array([ei,0,0])
    o=s.out();X=np.c_[abs(o[:,0]),o[:,1:]];dl=np.linalg.norm(X-e0,axis=1);c=CX
    w=(z>1.32)*(1-ss(-.085,-.045,y))*ss(R0*k*1.18,R0*k*1.42,dl)*(1-np.exp(-(((c-[0,-.15,1.377])/[.045,.05,.026])**2).sum(1)**2))*(1-.95*np.exp(-(((c-[0,-.158,1.418])/[.019,.04,.018])**2).sum(1)**2))
    for _ in range(6 if m else 9):o=o+(.5*w)[:,None]*(nb(o)-o)
    # facial bones, after the smoothing so they stay readable; the eyes are left alone
    bo=P.get('bone',0)
    if bo:
        s.p=np.c_[abs(o[:,0]),o[:,1:]];p0=s.p.copy()
        if m:
            s.mv((.078,-.082,1.434),(.022,.034,.011),(.0042,-.0034,.0012));s.mv((.064,-.100,1.398),(.022,.030,.016),(-.0050,.0046,0))   # cheekbone, hollow under it
            s.mv((.040,-.138,1.493),(.034,.030,.010),(0,-.0050,-.0010));s.mv((0,-.140,1.478),(.014,.030,.010),(0,.0022,0));s.mv((.088,-.075,1.490),(.018,.030,.020),(-.0030,0,0))   # brow ridge, root of the nose, temple
            s.sc((0,-.150,1.440),(.020,.040,.020),(.74,1,1));s.mv((0,-.152,1.447),(.009,.030,.014),(0,-.0032,0));s.mv((.015,-.150,1.412),(.007,.020,.007),(.0010,-.0006,0))   # bridge, wings
            s.mv((.080,-.040,1.366),(.018,.030,.014),(.0022,0,-.0020));s.mv((.052,-.095,1.348),(.026,.030,.010),(.0020,-.0020,-.0020));s.mv((.012,-.132,1.340),(.014,.026,.013),(.0015,-.0045,-.0010));s.mv((0,-.138,1.356),(.022,.026,.006),(0,.0030,0))   # jaw corner, jaw line, chin, dip under the lip
        else:
            s.mv((.076,-.084,1.436),(.021,.032,.011),(.0030,-.0030,.0012));s.mv((.064,-.098,1.398),(.022,.030,.016),(-.0052,.0042,0))
            s.mv((.042,-.136,1.494),(.032,.030,.010),(0,-.0022,0));s.mv((0,-.140,1.478),(.012,.030,.010),(0,.0014,0))
            s.sc((0,-.150,1.440),(.018,.040,.020),(.76,1,1));s.mv((0,-.152,1.447),(.008,.030,.014),(0,-.0022,0));s.mv((.013,-.150,1.412),(.006,.020,.006),(.0008,-.0005,0))
            s.mv((.074,-.040,1.366),(.018,.030,.014),(.0002,0,-.0008));s.mv((.050,-.095,1.350),(.024,.030,.012),(-.0024,0,.0006));s.mv((0,-.134,1.340),(.014,.026,.013),(0,-.0030,-.0006));s.mv((0,-.138,1.356),(.020,.026,.006),(0,.0022,0))
        s.p=p0+(s.p-p0)*(bo*ss(R0*k*1.22,R0*k*1.65,dl))[:,None];o=s.out()
        for _ in range(1):o=o+(.35*w)[:,None]*(nb(o)-o)
    # body shape
    X=np.c_[abs(o[:,0]),o[:,1:]]
    if not m:
        leg=(1-ss(.72,.84,z));hz=np.exp(-((z-.80)/.13)**2)*(x<.19);o[:,0]*=1-.05*hz
    if P.get('after'):o=P['after'](o)
    hc=np.array([0,-.005,np.interp(1.352,[1.288,1.364],[1.432,1.524]) if m else 1.352]);w=ss(1.325,1.375,z)*np.where(x<.17,1,0);h=P['head'];o=hc+(o-hc)*(1+(h-1)*w)[:,None];nk=P.get('neck',0);o[:,2]-=nk*ss(1.270,1.335,z)*(x<.17)
    B=type('B',(),{})();B.P=P;B.m=m;B.v=o;B.e=hc+(e0-hc)*h-[0,0,nk];B.R=R0*k*h;B.a,B.f=subd(o,FQ,2);B.z,_=subd(CV,FQ,2);B.a1,B.f1=subd(o,FQ,1);B.c1,_=subd(CV,FQ,1);B.fs1=np.repeat(FS,4)
    t=(x<.125)&(z>.80)&(z<1.33)&(abs(y)<.13);i=np.argsort(z[t]);zz=z[t][i];aa=o[t][i,2];bz=np.linspace(.80,1.32,40);B.zt=(bz,np.array([aa[abs(zz-q)<.012].mean() for q in bz]));B.zm=lambda q:np.interp(q,B.zt[0],B.zt[1])+np.minimum(np.asarray(q)-B.zt[0][0],0)
    B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);B.hs=h;B.c2b=lambda q:(lambda i:B.a1[i]+(np.array(q,float)-B.c1[i]))(np.linalg.norm(B.c1-np.array(q,float),axis=1).argmin());B.sk=hc+((np.array([0,-.012,1.678]) if m else np.array([0,-.012,1.50]))-hc)*h-[0,0,nk]
    tmp=obj('tmp',B.a1,B.f1);n=np.zeros(len(B.a1)*3);tmp.data.vertices.foreach_get('normal',n);B.n1=n.reshape(-1,3);bpy.data.objects.remove(tmp);return B
def skinmat():
    m=mat('skin',vc='Col',rough=.55,sss=.14,spec=.35);return m
def ao(m,dist=.03,col='#3a1c18',amt=.55):
    """darken the creases, as a painter would"""
    n=m.node_tree.nodes;l=m.node_tree.links;B=n['Principled BSDF'];i=B.inputs['Base Color'];a=n.new('ShaderNodeAmbientOcclusion');a.inputs['Distance'].default_value=dist;a.samples=6;mr=n.new('ShaderNodeMapRange');mr.inputs[1].default_value=.35;mr.inputs[2].default_value=.95;mr.inputs[3].default_value=amt;mr.inputs[4].default_value=0;l.new(a.outputs['AO'],mr.inputs[0]);x=n.new('ShaderNodeMix');x.data_type='RGBA';x.blend_type='MULTIPLY'
    l.new(mr.outputs[0],x.inputs['Factor'])
    if i.links:l.new(i.links[0].from_socket,x.inputs[6])
    else:x.inputs[6].default_value=i.default_value
    x.inputs[7].default_value=(*lin(col),1);l.new(x.outputs[2],i);return m
def lidpaint(B,c):
    e=B.e;p=np.c_[abs(B.a[:,0]),B.a[:,1:]];d=np.linalg.norm(p-e,axis=1)/B.R;up=ss(-.1,.5,(p[:,2]-e[2])/B.R);return mix(c,lin(B.P.get('lidc','#8a4a3e' if not B.m else '#80513f')),B.P.get('lid',1)*(.55 if not B.m else .3)*up*(1-ss(1.05,1.55,d))*(p[:,1]<e[1]))
def plain(c,sat,val,cap=1):
    import colorsys
    c=c.lstrip('#');r,g,b_=(int(c[i:i+2],16)/255 for i in(0,2,4));h,s_,v=colorsys.rgb_to_hsv(r,g,b_);r,g,b_=colorsys.hsv_to_rgb(h,s_*sat,min(v*val,cap));return '#%02x%02x%02x'%tuple(int(round(q*255)) for q in(r,g,b_))
def person(B,skin_='#e3a988',lip=None,iris=None,hairc='#2a130b',browt=1.0,browh=.86,lash=1,freck=.0,stub=0,look=(0,0),browtilt=.0):
    if getattr(B,'real',0):dk_=int(skin_[1:3],16)<190;skin_=plain(skin_,.74 if dk_ else .86,.84 if dk_ else .90);iris=tuple(plain(q,.62,.66) for q in(iris or('#10160d','#33502f','#86a35a')));hairc=plain(hairc,.8,.8);kid_=getattr(B.P.get('after'),'__name__','')=='childbody';browt=(.55+(browt-1.)*.2) if kid_ else 1+(browt-1.4)*.45 if B.m else .50+(browt-.9)*.3;lip=plain(lip or('#b5524e' if not B.m else '#b06a55'),.8 if B.m else .72,.92)
    o=obj('body',B.a,B.f,ao(skinmat(),.02,'#8a3a2a',.45));lip=lip or('#b5524e' if not B.m else '#b06a55');c,m=skin(B.z,skin_,'#e2857a' if not B.m else '#c9674c',lip,freck,.45 if getattr(B,'real',0) else 1);
    if B.m or B.P.get('blush'):c0,_=skin(B.z,skin_,B.P.get('blush','#c97a5c'),lip,freck,.35 if getattr(B,'real',0) else 1);c=c0
    c=lidpaint(B,c)
    if getattr(B,'join',None):from fine import evennormals;evennormals(B,o)
    if getattr(B,'real',0):
        c=browpaint(B,c,hairc,browt,browtilt);rs=np.random.RandomState(4);n_=lambda f,s_:sum(np.sin(B.z@(rs.normal(size=3)*f)+rs.uniform(0,6)) for _ in range(s_))/s_**.5
        c=c*(1+.022*n_(110,6)[:,None]*np.array([.6,1,1])+.018*n_(420,8)[:,None])   # skin is never one colour
    if stub:
        x,y,z=abs(B.z[:,0]),B.z[:,1],B.z[:,2];w=beardmask(B.z);c=mix(c,lin('#5b4034'),stub*w)
    vcol(o,c);H.E0=B.e.copy();H.R0=B.R/1.0
    ey=[eyeball(s,B.R,look,iris or('#10160d','#33502f','#86a35a')) for s in(-1,1)]
    feat(B,hairc,browt,browh,lash,browtilt);return o
def feat_real(B,hair,bt,lash,btilt):
    """lashes as fine hairs, brows as some hundreds of short ones that lie along the bone"""
    R=B.R;e=B.e;bvh=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);dk=mat('lash',(.030,.016,.010),.6,spec=.2);br=mat('brow',[min(1,q*2.6+.012) for q in lin(hair)],.7,spec=.15);rs=np.random.RandomState(5)
    for sd in(-1,1):
        up,lo=lids(bvh,sd,R);S=np.array([sd,1,1]);L=[];Q=[]
        lk=max(1.,float(lash))
        for ed,sg,n,ln in((up,1,int(64*lk**2),(.0068 if lash else .0052)*B.P.get('lashln',lk)),(lo,-1,int(34*lk),.0035*B.P.get('lashln',lk))):
            a=ed[:,0];ee=sm(ed[:,1])
            for i in range(n):
                u=(i+rs.rand())/n;aa=a[0]+(a[-1]-a[0])*(.04+.95*u);el=np.interp(aa,a,ee);t=np.linspace(0,1,6);l=ln*rs.uniform(.7,1.1)*(.55+.45*math.sin(math.pi*min(1,u*.8+.15)))
                q=onball(sd,aa+(u-.45)*.35*t*l/R*1.2,el+sg*(.03+(.10*t+.55*t*t)*l/R),R*1.05+l*.80*np.sin(t*1.5));w=(.00011 if sg>0 else .00007)*lk*(1-t)**.7+1e-5;L.append((q,w,w,q-e*S))
        if B.P.get('fine'):   # fine, curved, tapered lashes of uneven length, some leaning together; short and sparse under the eye
            L=[];rm=None
            if hasattr(B,'rw'):from fine import rim;rm=rim(B,sd)   # rooted on the outer edge of the lids themselves
            for ed,sg,n,ln in((up,1,86,.0058),(lo,-1,44,.0029)):
                a=ed[:,0];ee=sm(ed[:,1])
                if rm:k_=rm[0 if sg>0 else 1];a,ee,rr=k_.T
                cl=rs.uniform(0,1,17 if sg>0 else 11)
                for i in range(n):
                    u=float(np.clip((i+rs.uniform(-.4,1.4))/n,0,1));u0=u;c_=cl[abs(cl-u).argmin()];tip=u+(c_-u)*rs.uniform(.1,.75)*(abs(c_-u)<.06);aa=a[0]+(a[-1]-a[0])*((.17 if rm else .10)+(.82 if rm else .89)*u);el=np.interp(aa,a,ee);t=np.linspace(0,1,9);l=ln*rs.uniform(.50,1.08)*np.interp(u0,[0,.12,.55,.85,1],[.35,.62,.92,1,.72])
                    az=aa+((tip-u)*(a[-1]-a[0])+(u-.40)*.42*l/R+rs.normal(0,.035))*t;r0_=np.interp(aa,a,rr)*R-.00006 if rm else R*1.045;dip=-(.03 if rm else .10)*np.sin(np.minimum(t*2.2,1)*math.pi)*(sg>0);q=onball(sd,az,el+sg*(((.004 if sg>0 else -.014) if rm else .050)+rs.uniform(-.008,.010))+(sg if sg<0 or not getattr(B,'shut',0) else -1.15)*(.04*t+.62*t**2.2)*l/R*rs.uniform(.75,1.2)+dip*l/R,r0_+l*.86*np.sin(t*1.35));w=(.000062 if sg>0 else .000042)*rs.uniform(.75,1.2)*(1-t**1.6)+4e-6;L.append((q,w,w,q-e*S))
        tubes('lash',L,dk,4)
        def surf(x,z):
            h=bvh.ray_cast(V((sd*x,-1,z)),V((0,1,0)));return np.array(h[0]),np.array(h[1])
        K=R/.01236;x0,x1=.0095*K,.0520*K
        T=np.linspace(0,1,24);X=x0+(x1-x0)*T;Zc=e[2]+K*(.0165+B.P.get('browz',0)+.0052*B.P.get('browarch',1)*np.sin(np.minimum(T,1)*math.pi*.78)-.0035*T+btilt*.02*(T-.3));hw=K*.0043*bt**.7*ss(-.18,.22,T)*(1-.82*ss(.45,1.03,T))
        for i in range(380):
            t0=.86*rs.beta(1.35+.55*B.P.get('browsoft',0),1.15);k=np.linspace(0,1,5);o=float(np.clip(rs.normal(0,.62),-1.7,1.7));l=rs.uniform(.08,.17)*(1-.3*t0);t=np.clip(t0+l*k,0,1.02);up_=(1-ss(.05,.35,t0))
            zz=np.interp(t,T,Zc)+o*np.interp(t0,T,hw)*(1-.45*k)+up_*.0035*k-o*.0012*k*(1-up_);xx=x0+(x1-x0)*(t-.55*l*k*up_);sf=[surf(a_,b_) for a_,b_ in zip(xx,zz)]
            q=np.array([s_[0]+s_[1]*(.0002+B.P.get('browlift',.0010)*math.sin(kk*2.6)) for s_,kk in zip(sf,k)]);w=rs.uniform(.00006,.00010)*bt**.4*(1-k**2)*(1-.55*B.P.get('browsoft',0)*(1-ss(.0,.30,t0)))+2e-5;Q.append((q,w,w,np.array([s_[1] for s_ in sf])))
        tubes('brow',Q,br,4)
def browpaint(B,c,hair,bt,btilt):
    x,y,z=abs(B.a[:,0])-getattr(B,'apart',0.),B.a[:,1],B.a[:,2];K=B.R/.01236;T=(x-.0095*K)/(.0455*K);Zc=B.e[2]+K*(.0165+B.P.get('browz',0)+.0052*B.P.get('browarch',1)*np.sin(np.clip(T,0,1)*math.pi*.78)-.0035*T+btilt*.02*(T-.3));hw=K*.0043*bt**.7*ss(-.18,.22,T)*(1-.82*ss(.45,1.03,T))
    return mix(c,lin(hair),.20*np.exp(-1.2*((z-Zc)/np.maximum(hw,1e-4))**2)*ss(-.12,.22,T)*(T<1.05)*(y<B.e[1]+.012))
def feat(B,hair,bt,bh,lash,btilt):
    if getattr(B,'real',0):return feat_real(B,hair,bt,lash,btilt)
    R=B.R;e=B.e;bvh=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);dk=mat('lash',(.012,.006,.005),.6,spec=.2);br=mat('brow',lin(hair),.6,spec=.2)
    for sd in(-1,1):
        up,lo=lids(bvh,sd,R);ue=sm(up[:,1]);a=up[:,0];n=len(a);u=(a-a[0])/(a[-1]-a[0]);S=np.array([sd,1,1]);L=[]
        rim=[]
        for aa_,ee_ in zip(a,ue):
            dd=V((sd*math.cos(ee_+.05)*math.sin(aa_),-math.cos(ee_+.05)*math.cos(aa_),math.sin(ee_+.05)));hh=bvh.ray_cast(V(e*S)+dd*R*2.2,-dd);rim.append((hh[0]-V(e*S)).length if hh[0] else R*1.05)
        rim=sm(np.clip(np.array(rim),R*1.02,R*1.30),6)+R*.012
        p=onball(sd,a,ue+.012,rim);w=R*((.016+.040*B.P.get('wing',1)*ss(.1,.85,u)) if lash else np.full(n,.022))*np.clip((1-u)*12,.3,1)*np.clip(u*7,.12,1);L.append((p,w,w*.7,p-e*S))
        if lash and B.P.get('wing',1):   # one swept wing and three soft clumps, drawn as shapes rather than single hairs
            for i0,ln,dr in((n-1,.24,.42),(int(.91*n),.18,.62),(int(.80*n),.12,.85)):
                t=np.linspace(0,1,8);aa=a[i0]-.03+ln*t*.9;ee=ue[i0]+.02+ln*dr*t**1.6;q=onball(sd,aa,ee,rim[i0]+R*.20*np.sin(t*1.5));ww=R*.036*(1-t)**.8+1e-5;L.append((q,ww,ww*.5,q-e*S))
        tubes('lash',L,dk);rs=np.random.RandomState(3);Q=[]
        def surf(x,z):
            h=bvh.ray_cast(V((sd*x,-1,z)),V((0,1,0)));return np.array(h[0]),np.array(h[1])
        T=np.linspace(0,1,22);x=e[0]+R*(-.62+1.62*T);z=e[2]+R*(bh+btilt*(T-.3)+.30*np.sin(np.minimum(T,1)*math.pi*.80)-.10*T);S_=[surf(i,j) for i,j in zip(x,z)];p=np.array([s[0]+s[1]*.0006 for s in S_]);nn=np.array([s[1] for s in S_]);w=R*.115*bt*ss(-.05,.38,T)**.8*(1-ss(.50,1.03,T)*.94);Q.append((p,np.full(22,1)*w*.95,w*.42,nn))
        for i in range(16):
            t0=rs.uniform(0,.8);k=np.linspace(0,1,6);t=np.clip(t0+.2*k,0,1);o=rs.uniform(-.8,.8)*np.interp(t0,T,w);xx=np.interp(t,T,x);zz=np.interp(t,T,z)+o*(1-.6*k)+(R*.05*(1-t0)*k if t0<.2 else 0);sf=[surf(i_,j_) for i_,j_ in zip(xx,zz)];q=np.array([s[0]+s[1]*(.0012+R*.03*bt*np.sin(kk*3)) for s,kk in zip(sf,k)]);ww=R*.026*bt*(1-k**2)+1e-5;Q.append((q,ww,ww,np.array([s[1] for s in sf])))
        tubes('brow',Q,br,8).modifiers.new('s','SUBSURF').render_levels=1
def beardmask(z):
    x,y,Z=abs(z[:,0]),z[:,1],z[:,2];w=(1-ss(1.385,1.402,Z+.0*x-.30*np.clip(x-.03,0,.04)-.45*np.maximum(x-.07,0)))*ss(1.318,1.335,Z)*(1-ss(-.02,-.008,y));w=np.maximum(w,np.exp(-((Z-1.4015)/.006)**4)*(1-ss(.030,.040,x))*(y<-.11));side=np.exp(-((y+.034)/.012)**4)*ss(1.36,1.38,Z)*(1-ss(1.46,1.47,Z))*(x>.07);w=np.maximum(w,side);lipz=np.exp(-((x/.034)**2+((Z-1.3755)/.0165)**2)**3);return np.clip(w*(1-lipz),0,1)
def beardfield(z,wide=0):
    """how far inside the beard a point of the skin is, in metres, below zero outside: (whole, moustache)"""
    x,y,Z=abs(z[:,0]),z[:,1],z[:,2]
    top=np.interp(y,[-.140,-.125,-.112,-.095,-.075,-.055,-.042,-.030],[1.356,1.366,1.3835,1.387,1.392,1.405,1.436,1.478])+wide
    b=np.minimum(top-Z,np.minimum((Z-np.interp(y,[-.12,-.06,-.02],[1.318,1.322,1.345]))*1.0,-.018-y));b=np.where(Z>1.40,np.minimum(b,.0135-abs(y+.034)),b)
    mo=1-np.sqrt((x/.0385)**2+((Z-1.3745)/np.where(Z>1.3745,.0125,.0160))**2);b=np.minimum(b,-mo*.022)
    c=np.interp(x,[0,.012,.028,.042,.052],[1.3942,1.3935,1.3880,1.3740,1.3560]);hw=np.interp(x,[0,.004,.015,.035,.052],[.0050,.0060,.0075,.0078,.006]);u=np.minimum(hw-abs(Z-c),(.054-x));u=np.where(y<-.085,u,-1)
    return np.maximum(b,u),u

