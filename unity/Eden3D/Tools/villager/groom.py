from body import *
from strands import *
from strands import cap,hairmat,fur
class Gr:
    def __init__(g,B,seed=2):
        g.B=B;g.S=Skull(B.a,B.f);g.q=.74 if getattr(B,'real',0) else 1;at_=g.S.at;g.S.at=lambda d,h=0:at_(d,h*g.q);HR.SK[:]=B.sk;g.k=B.hs*(1.03 if B.m else 1);g.L=[];g.G=[];g.grp=None;g.rs=np.random.RandomState(seed)
    def rel(g,p):"""a place given on the woman's head (rest shape), on this head""";return HR.SK+(np.array(p,float)-[0,-.012,1.50])*g.k
    def d(g,p):return g.rel(p)-HR.SK
    def path(g,dirs,hs,n=26):
        D=spline([np.array(d)/np.linalg.norm(d) for d in dirs],n);h=sm(np.interp(np.linspace(0,1,n),np.linspace(0,1,len(hs)),hs),4);return np.array([g.S.at(d,q) for d,q in zip(D,h)])
    def free(g,p,r=.006,n=34,s=2):p=spline(p,n);p=np.array([g.S.off(q,r) for q in p]);return sm(p,s)
    def add(g,p,w,th,prof=((0,.5),(.12,1),(.6,1),(1,.06)),up=None):
        t=np.linspace(0,1,len(p));f=np.interp(t,*zip(*prof));w=w*(.5+.5*g.q);th=th*(.4+.6*g.q);g.L.append((p,w*f,th*np.maximum(f,.15*0+f),(p-HR.SK) if up is None else up));g.G.append(g.grp)
    def root(g,mask,n,mind):
        i=np.nonzero(mask)[0];g.rs.shuffle(i);K=[]
        for j in i:
            q=g.B.a1[j]
            if all(np.linalg.norm(q-g.B.a1[k])>mind for k in K):K.append(j)
            if len(K)>=n:break
        return K
    def tuft(g,j,flow,ln,lift,w,th,curl=0,n=12,sink=.004):
        p0=g.B.a1[j]-g.B.n1[j]*sink;nv=g.B.n1[j];fl=np.array(flow,float);fl-=fl@nv*nv*.85;fl/=np.linalg.norm(fl);t=np.linspace(0,1,n)[:,None];p=p0+fl*ln*t+nv*(lift*np.sin(t*2.2)+sink)+np.cross(nv,fl)*curl*t*t;p=np.array([g.S.off(q,th*.5+.001) if i>1 else q for i,q in enumerate(p)]);g.add(p,w,th,((0,.55),(.25,1),(.6,.9),(1,.04)),np.tile(nv,(n,1)))
    def done(g,name,m,strands=9,**k):return groom(name,g.L,g.G,m,HR.SK,**k)
def _front(y):return 1-ss(-.085,-.055,y)
def _wob(x,y):return .0016*np.sin(x*310+1)+.0012*np.sin(x*570+y*200)
FL0=lambda y:np.interp(y,[-.15,-.11,-.085,-.06,-.042,-.02,.012,.03,.045,.1],[1.564,1.559,1.545,1.516,1.482,1.488,1.487,1.455,1.395,1.385])
ML0=lambda y:np.interp(y,[-.15,-.11,-.085,-.06,-.050,-.034,-.02,.012,.03,.045,.1],[1.572,1.566,1.552,1.530,1.50,1.455,1.487,1.487,1.455,1.390,1.375])
# the line dips a little in the middle and climbs at the temples, as real hairlines do
FL=lambda y,x:FL0(y)+_front(y)*(-.0045*np.exp(-(x/.016)**2)+.0055*np.exp(-((x-.045)/.020)**2))+_wob(x,y)
ML=lambda y,x:ML0(y)+_front(y)*(-.0050*np.exp(-(x/.017)**2)+.0110*np.exp(-((x-.050)/.018)**2))+_wob(x,y)
def face(g,part,sides,h0,h1):
    """locks that frame the face: thin sheets whose roots are buried in the hair along the parting"""
    for sd,s,xo,ze in sides:
        g.grp=('face',sd);xo=xo if g.q==1 else xo-.012;h1=h1 if g.q==1 else h1*.55
        for j in range(6):
            u=j/5;y0=-.098+.050*u;o=.004*(u-.5)
            p=g.free([g.S.at(g.d((part+sd*.001,y0,1.600+.012*u)),h0-.008*(1-u)),g.S.at(g.d((part+sd*.030,y0-.006,1.602+.010*u)),h1-.004*(1-u)),g.S.at(g.d((sd*.072,-.108+.030*u,1.575+.012*u)),h1+.002),g.rel((sd*(xo-.004),-.094+.016*u,1.515+.008*u)),g.rel((sd*xo,-.092+.010*u,1.455)),g.rel((sd*(xo-.007),-.096+.006*u+o,ze+.045+.020*u)),g.rel((sd*(xo+.001),-.099+.004*u,ze+.045*u))],.008,32,3);g.add(p,.0085*s,.0042,((0,.6),(.3,1),(.7,1),(1,.05)))
def loose(B,m,seed=4,part=-.03):
    """thick side-swept hair that falls behind the shoulders"""
    g=Gr(B,seed);cap(B.a,B.f,B.z,m,FL);rs=g.rs;fur(B,m,FL,lambda c:np.c_[np.tanh((c[:,0]-part)/.02)*1.0,1.1*(1-ss(-.10,-.03,c[:,1]))+.3,.9*(1-ss(-.115,-.08,c[:,1]))-.5*ss(.03,.08,abs(c[:,0]))],(.04,.06),.004)
    for sd in(-1,1):
        for lay in(0,1):
            K=11-lay*2;g.grp=('side',sd,lay)
            for i in range(K):
                u=(i+.5*lay)/(K-1);u=min(u,1);y=-.122+.16*u;big=1.35 if sd>0 else 1
                st=(part-sd*.004,y,1.575+.05*min(1,u*2.2));A=g.path([g.d(st),g.d((sd*.085,-.092+.150*u,1.575+.01*u)),g.d((sd*.105,-.030+.105*u**.8,1.500-.005*u))],[.010+.002*(sd>0),(.026+.004*lay)*big,(.022+.004*lay)*big],16)
                fr=(sd>0)*max(0,1-u*2.6);x=sd*(.100-.052*u);yb=.052+.040*u;wv=rs.uniform(-.008,.008)
                C=[A[-1],g.rel((sd*(.108-.03*u),.020+.055*u-.045*fr,1.435)),g.rel((x*1.10+wv,yb-.075*fr,1.365)),g.rel((x*1.15,yb+.018-.125*fr,1.295)),g.rel((x*1.0+wv,yb+.030-.150*fr,1.225+.03*rs.rand())),g.rel((x*1.2-wv,yb+.022-.150*fr,1.165+.05*rs.rand()))]
                p=np.r_[A[:-1],g.free(C,.024,26,8)];p=sm(p,8);g.add(p,(.0165-.003*lay)*rs.uniform(.85,1.15),.0095,((0,.4),(.12,1),(.7,1.05),(1,.05)))
    g.grp='back'
    for i in range(13):
        a_=math.radians(-80+160*i/12);A=g.path([g.d((part,.03,1.62)),np.array([math.sin(a_)*.8,math.cos(a_)*.8,.45]),np.array([math.sin(a_)*.95,math.cos(a_)*.95,-.18])],[.008,.022,.020],18);x=.085*math.sin(a_);w=rs.uniform(-.006,.006)
        p=np.r_[A[:-1],g.free([A[-1],g.rel((x*1.05,.082,1.40)),g.rel((x*1.1+w,.080,1.33)),g.rel((x*1.1,.092,1.26)),g.rel((x*1.2-w,.080,1.17+.03*rs.rand()))],.014,22,8)];p=sm(p,8);g.add(p,.0175*rs.uniform(.85,1.15),.010,((0,.4),(.12,1),(.7,1.05),(1,.05)))
    face(g,part,((-1,1.0,.119,1.35),(1,1.05,.119,1.34)),.016,.030)
    return g.done('hair_loose',m)
def tail(B,m,tie,seed=5):
    """swept up into a high tail, with short pieces left loose in front"""
    g=Gr(B,seed);cap(B.a,B.f,B.z,m,FL);rs=g.rs;G=(0,.088,1.575);fur(B,m,FL,lambda c:np.array(G)+[0,.02,.03]-c,(.035,.055),.004)
    for lay in(0,1):
        g.grp=('up',lay)
        for i in range(24):
            a_=math.radians(-172+344*(i+.5*lay)/23);f=math.cos(a_/2) if 0 else (1+math.cos(a_))/2     # 1 at the forehead
            st=np.array([math.sin(a_)*.093,-math.cos(a_)*.105-.01,1.565 if abs(a_)<.7 else np.interp(abs(a_),[.7,1.1,1.6,2.2,3.1],[1.560,1.50,1.488,1.40,1.388])]);md=(st+np.array(G))/2+np.array([st[0]*.35,0,.035*f+.012]);h=.012+.016*f
            p=g.path([g.d(st),g.d(md),g.d(G)],[.001,h+.004*lay,.014],20);g.add(p,.0155*rs.uniform(.85,1.15),.0085,((0,.75),(.2,1),(.7,1),(1,.55)))
    g.grp=None;c=g.rel((0,.104,1.582)) if g.q==1 else g.S.at(g.d((0,.100,1.580)),.010);B_=np.array([0,.035,.020])
    for i in range(16):
        a_=i*2.4;r=.006+.012*math.sqrt(i/16);o=np.array([math.cos(a_)*r,0,math.sin(a_)*r]);wv=rs.uniform(-.012,.012);L=rs.uniform(.85,1.1)
        p=g.free([c+o*.7-B_*.4,c+B_+o*1.7,c+[o[0]*2.8,.070,.012+o[2]*2],c+[o[0]*3.2+wv,.092+o[2]*.6,-.060*L],c+[o[0]*2.4-wv,.080+o[2],-.145*L],c+[o[0]*3+wv,.100+o[2]*.4,-.205*L]],.012,28,1);g.add(p,.014*rs.uniform(.8,1.15),.0095,((0,.6),(.2,1),(.65,1),(1,.04)))
    an=np.linspace(0,2*math.pi,25)
    tubes('tie',[(c+[0,.004+.007*j,.002*j]+np.c_[np.cos(an)*.0195,0*an,np.sin(an)*.0195],np.full(25,.0045),np.full(25,.0035),np.c_[np.cos(an),0*an,np.sin(an)]) for j in range(3)],tie,8).modifiers.new('s','SUBSURF').render_levels=1
    face(g,-.006,((-1,1.0,.112,1.415),(1,1.0,.112,1.400)),.030,.034)
    return g.done('hair_tail',m)
def quiff(B,m,seed=7):
    """short sides, a thick swept top"""
    g=Gr(B,seed);cap(B.a,B.f,B.z,m,ML);rs=g.rs;c=B.c1;fur(B,m,ML,lambda c:(lambda t:np.c_[.35*t,.35+.55*t,-1*(1-t)+.5*t])(ss(1.555,1.59,c[:,2])),(.020,.034),.0042,N=7500,clumps=260);hair=c[:,2]-ML(c[:,1],0)>.002
    for lay in(0,1):   # short sides and back, combed down
        g.grp=('short',lay)
        for i in range(26):
            a_=math.radians(62+(236)*(i+.5*lay)/25.5);sx,cy=math.sin(a_),-math.cos(a_);z1=np.interp(abs(math.degrees(a_)-180),[0,45,75,90,120],[1.392,1.42,1.482,1.488,1.50])+.034*lay
            pth=g.path([g.d((sx*.085,cy*.10,1.585)),g.d((sx*.098,cy*.108-.004,1.54)),g.d((sx*.094,cy*.105-.006,(1.54+z1)/2)),g.d((sx*.084,cy*.096-.008,z1))],[.004,.0085+.003*lay,.0065+.003*lay,.002+.002*lay],16);g.add(pth,.0125*rs.uniform(.85,1.2),.0048,((0,.6),(.2,1),(.7,1),(1,.12)))
    for lay in(0,1,2):
        g.grp=('top',lay)
        for i in range(12-lay):
            u=(i+.5*(lay%2))/(11-lay*.5);x=-.080+.160*u;y0=-.118+.042*lay+.55*x*x*8*.6;st=np.array([x*.93,y0,1.572+.022*lay-1.6*x*x]);hh=(.040-.010*lay)*(1-.45*abs(x)/.08)*rs.uniform(.85,1.15)
            sw=.030;st=st+[0,.004,-.004];P=[g.d(st),g.d(st+[sw*.35,.018,.030]),g.d(st+[sw*.8,.062,.034-1.0*x*x]),g.d(st+[sw*1.0,.105,.018-2*x*x])];p=g.path(P,[.000,hh,hh*.95,.014+.004*lay],18);g.add(p,.0150*rs.uniform(.85,1.2),.0095,((0,.75),(.25,1.1),(.65,.9),(1,.05)))
    g.grp=None
    for i,(x,s) in enumerate(((-.012,1),(.006,1.0))):
        p=g.free([g.S.at(g.d((x+.01,-.105,1.585)),.012),g.S.at(g.d((x-.006,-.125,1.585)),.030),g.S.at(g.d((x-.024,-.128,1.562)),.024),g.S.at(g.d((x-.034,-.128,1.540)),.012)],.005,18,1);g.add(p,.0075,.0048,((0,.4),(.3,1.1),(.6,.9),(1,.04)))
    return g.done('hair_quiff',m)
def swept(B,m,seed=9):
    """long hair combed straight back to the collar"""
    g=Gr(B,seed);cap(B.a,B.f,B.z,m,ML);rs=g.rs;fur(B,m,ML,lambda c:np.c_[.0*c[:,0],1.+0*c[:,0],.35-1.0*ss(.0,.06,c[:,1])-.15*(c[:,2]<1.53)],(.035,.055),.0045,N=7500)
    for lay in(0,1):
        g.grp=('back',lay)
        for i in range(21-lay*3):
            x=-1+2*(i+.5*lay)/(20-3*lay);a_=x*1.42;st=np.array([math.sin(a_)*.092,-math.cos(a_)*.108-.008,np.interp(abs(a_),[0,.6,1.0,1.4,1.8],[1.574,1.566,1.530,1.490,1.488])]);f=math.cos(a_*.8)
            A=g.path([g.d(st),g.d((st[0]*1.04,st[1]*.35+.02,np.interp(abs(x),[0,.45,.75,1],[1.625,1.60,1.555,1.525]))),g.d((math.sin(a_)*.092,.075,1.53)),g.d((math.sin(a_)*.090,.082,1.455))],[.001,.013+.013*max(1-abs(x)*1.1,0)+.004*lay,.017,.016],22);w=rs.uniform(-.006,.006);X=math.sin(a_)*.075
            p=sm(np.r_[A[:-1],g.free([A[-1],g.rel((X+w,.082,1.39)),g.rel((X*1.1,.088,1.34)),g.rel((X*1.2-w,.100,1.295+.03*rs.rand()))],.010,14,1)],3);g.add(p,.0155*rs.uniform(.85,1.15),.009,((0,.7),(.2,1),(.7,1),(1,.05)))
    for sd in(-1,1):   # over the ear and down behind it, so the side is closed
        g.grp=('ear',sd)
        for i in range(7):
            u=i/6;w=rs.uniform(-.004,.004);A=g.path([g.d((sd*.092,-.052+.012*u,1.540-.050*u)),g.d((sd*.102,.000,1.550-.050*u)),g.d((sd*.094,.050,1.515-.050*u)),g.d((sd*.080,.078,1.450-.03*u))],[.003,.011,.014,.013],20);p=sm(np.r_[A[:-1],g.free([A[-1],g.rel((sd*.076+w,.080,1.385)),g.rel((sd*.080,.090,1.335)),g.rel((sd*.084-w,.098,1.300))],.010,12,1)],3);g.add(p,.0150,.008,((0,.7),(.2,1),(.7,1),(1,.05)))
    return g.done('hair_swept',m)
def beard(B,m,ln=.030,full=1,seed=3,N=7500):
    """a full, trimmed beard: a shaped mass first, then fine hairs combed along it, so no skin shows through and the edge stays soft"""
    real=getattr(B,'real',0);fine=.62 if real else 1;full=full*(.62 if real else 1);N=int(N*(1.7 if real else 1));rs=np.random.RandomState(seed);z=B.z;x,y,Z=abs(z[:,0]),z[:,1],z[:,2];d,u=beardfield(z);nv=norms(B.a,B.f)
    fr=np.exp(-(x/.042)**2);low=1-ss(1.338,1.372,Z);side=ss(-.075,-.045,y)
    th=(.0095*full*(1-.55*side)*ss(-.001,.020,d)+.0012*ss(.001,.006,d)-.0020*(1-ss(.002,.007,d)))*(1-ss(1.40,1.44,Z)*.5);mu=ss(0,.004,u);th=np.maximum(th,(.0068*(.6 if real else 1)*np.sqrt(np.clip(u/.0070,0,1))-.0012)*mu-(1-mu)*.0014)
    hang=ln*(.25+.75*fr)*low*ss(.0,.018,d)*(1-ss(-.085,-.035,y));p=B.a+nv*th[:,None]+np.c_[-z[:,0]*.35*hang/ln*fr,-.22*hang,-hang]
    k=d[B.f].min(1)>-.004;uq=np.unique(B.f[k]);r=np.full(len(z),-1);r[uq]=np.arange(len(uq));F=r[B.f[k]];q=p[uq];dq=d[uq];E=np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,3]],F[:,[3,0]]];E=np.r_[E,E[:,::-1]];ct=np.bincount(E[:,0],minlength=len(q))[:,None]
    for _ in range(7):
        a=np.stack([np.bincount(E[:,0],q[E[:,1],i],len(q)) for i in range(3)],1)/ct;q=q+(.55*ss(.002,.007,dq))[:,None]*(a-q)
    o=obj('beardcap',q,F,m);h=np.full(len(q),.13);o.data.attributes.new('hv','FLOAT_VECTOR','POINT').data.foreach_set('vector',np.c_[h,h,h].astype(np.float32).ravel())
    beardtint(B,m,d);qn=norms(q,F);bt=BVHTree.FromPolygons([V(v) for v in q],[tuple(map(int,f)) for f in F]);zq=z[uq];uu=u[uq]
    ar=np.linalg.norm(np.cross(q[F[:,2]]-q[F[:,0]],q[F[:,3]]-q[F[:,1]]),axis=1);pr=ar*ss(-.0030,.004,dq[F].mean(1)+.0010*np.sin(q[F].mean(1)@np.array([310.,270.,390.])))*(1+.8*(1-ss(.002,.010,dq[F].mean(1))));pr/=pr.sum();n=11;T=np.linspace(0,1,n);ix=rs.choice(len(pr),N,p=pr);b=rs.dirichlet([1,1,1,1],N)
    g_=lambda A:np.einsum('ij,ij...->i...',b,A[F[ix]]);x0=g_(q);nn=g_(qn);zz=g_(zq);dd=g_(dq);mm=g_(uu)>.0004;s=np.sign(zz[:,0]);ax=abs(zz[:,0])
    fl=np.c_[-zz[:,0]*4.5*(1-ss(1.345,1.39,zz[:,2])),np.where(ax>.05,-.22,-.05),-np.ones(N)];ml=np.c_[s,.25+0*s,-.25-1.9*ss(.012,.042,ax)];fl=np.where(mm[:,None],ml,fl)+rs.normal(0,.10,(N,3));fl/=np.linalg.norm(fl,axis=1)[:,None]
    ed=ss(.0,.010,dd);L=(.72 if real else 1)*np.where(mm,rs.uniform(.010,.017,N)*(.6+.4*ss(.004,.020,ax)),rs.uniform(.016,.028,N)*(.42+.58*ed));P=np.zeros((N,n,3));P[:,0]=x0-nn*.0012;c=x0.copy();nq=nn.copy();pv=fl.copy();hh=rs.rand(N)
    for i in range(1,n):
        gd=fl-(fl*nq).sum(1)[:,None]*nq*(nq[:,2]>-.45)[:,None];gd/=np.linalg.norm(gd,axis=1)[:,None]+1e-9;pv=.5*pv+.5*gd;pv/=np.linalg.norm(pv,axis=1)[:,None]+1e-9;c=c+pv*(L/(n-1))[:,None]
        for a in range(N):
            if nq[a,2]>-.45:
                h,hn,_,_=bt.find_nearest(V(c[a]));nq[a]=hn[:]
                if (V(c[a])-h).length<.006:c[a]=h[:]
        P[:,i]=c+nq*((.0004+.0016*hh)*ed+.0004+.0012*T[i]*hh)[:,None]
    tip=P[:,-1];c0=tip[rs.choice(N,330,replace=False)];D=np.linalg.norm(tip[:,None]-c0[None],axis=2);j=D.argmin(1);ok=D.min(1)<.010;P=P+((c0[j]-tip)*(.45*ok*ed)[:,None])[:,None]*ss(.2,1,T)[None,:,None]
    sh=rs.uniform(-.10,.16,330)[j];W=(.00062*fine*rs.uniform(.7,1.35,N)*(.55+.45*ed))[:,None]*np.interp(T,[0,.2,.65,1],[.5,1,.85,.06])[None];H=np.clip((.24+sh+rs.normal(0,.09,N)+.16*hh)[:,None]+.22*T[None],.02,1)
    keep_locks(P,np.repeat(nn[:,None],n,1),H,2600,.0017);FLOW.append(P[::2].astype(np.float32))
    # single hairs on the bare cheek and throat round it, fewer the further out, so that it grows out of the skin
    s_=np.nonzero((d>-.0050)&(d<.0015)&(u<.0004)&(y<-.02)&~((x<.042)&(abs(Z-1.376)<.024)))[0]
    if len(s_)>50:
        w_=np.exp((d[s_]-.0015)/.0018);s_=rs.choice(s_,900,p=w_/w_.sum());nq=nv[s_];g_=np.c_[-z[s_,0]*2.5*(1-ss(1.345,1.39,Z[s_])),np.where(x[s_]>.05,-.30,-.05),-np.ones(len(s_))]+rs.normal(0,.22,(len(s_),3));g_-=nq*(g_*nq).sum(1)[:,None];g_/=np.linalg.norm(g_,axis=1)[:,None]+1e-9
        t_=np.linspace(0,1,6)[None,:,None];l_=(rs.uniform(.005,.011,len(s_))*np.exp(np.minimum(d[s_],0)/.012))[:,None,None];LOCKS.append((B.a[s_][:,None]+g_[:,None]*l_*t_+nq[:,None]*(.0001+l_*.30*t_*(1.25-t_*.6)),np.repeat(nq[:,None],6,1),np.full(len(s_),.0008),3))
    return fast('beard',P,np.repeat(nn[:,None],n,1),W,W*.85,H,m)
def norms(a,f):
    t=obj('t',a,f);nv=np.zeros(len(a)*3);t.data.vertices.foreach_get('normal',nv);bpy.data.objects.remove(t);return nv.reshape(-1,3)
def beardtint(B,m,d):
    """soft shadow of short hairs on the skin at the edge of the beard"""
    o=bpy.data.objects['body'];at=o.data.color_attributes['Col'];n=len(at.data);c=np.zeros(n*4,np.float32);at.data.foreach_get('color',c);c=c.reshape(-1,4);i=np.arange(n)
    if n!=len(d):i=np.zeros(len(o.data.loops),int);o.data.loops.foreach_get('vertex_index',i)
    r=[q for q in m.node_tree.nodes if q.type=='VALTORGB'][0].color_ramp.elements;h=np.array(r[0].color[:3])*.7+np.array(r[1].color[:3])*.3;w=(.75*ss(-.0055,.002,d))[i][:,None];c[:,:3]=c[:,:3]*(1-w)+(c[:,:3]*.3+h*.7)*w;at.data.foreach_set('color',c.ravel())
