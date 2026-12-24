from body import *
class Gr:
    def __init__(g,B,seed=2):
        g.B=B;g.S=Skull(B.a,B.f);HR.SK[:]=B.sk;g.k=B.hs*(1.03 if B.m else 1);g.L=[];g.rs=np.random.RandomState(seed)
    def rel(g,p):"""a place given on the woman's head (rest shape), on this head""";return HR.SK+(np.array(p,float)-[0,-.012,1.50])*g.k
    def d(g,p):return g.rel(p)-HR.SK
    def path(g,dirs,hs,n=26):
        D=spline([np.array(d)/np.linalg.norm(d) for d in dirs],n);h=sm(np.interp(np.linspace(0,1,n),np.linspace(0,1,len(hs)),hs),4);return np.array([g.S.at(d,q) for d,q in zip(D,h)])
    def free(g,p,r=.006,n=34,s=2):p=spline(p,n);p=np.array([g.S.off(q,r) for q in p]);return sm(p,s)
    def add(g,p,w,th,prof=((0,.5),(.12,1),(.6,1),(1,.06)),up=None):
        t=np.linspace(0,1,len(p));f=np.interp(t,*zip(*prof));g.L.append((p,w*f,th*np.maximum(f,.15*0+f),(p-HR.SK) if up is None else up))
    def root(g,mask,n,mind):
        i=np.nonzero(mask)[0];g.rs.shuffle(i);K=[]
        for j in i:
            q=g.B.a1[j]
            if all(np.linalg.norm(q-g.B.a1[k])>mind for k in K):K.append(j)
            if len(K)>=n:break
        return K
    def tuft(g,j,flow,ln,lift,w,th,curl=0,n=12,sink=.004):
        p0=g.B.a1[j]-g.B.n1[j]*sink;nv=g.B.n1[j];fl=np.array(flow,float);fl-=fl@nv*nv*.85;fl/=np.linalg.norm(fl);t=np.linspace(0,1,n)[:,None];p=p0+fl*ln*t+nv*(lift*np.sin(t*2.2)+sink)+np.cross(nv,fl)*curl*t*t;p=np.array([g.S.off(q,th*.5+.001) if i>1 else q for i,q in enumerate(p)]);g.add(p,w,th,((0,.55),(.25,1),(.6,.9),(1,.04)),np.tile(nv,(n,1)))
    def done(g,name,m,strands=9):return locks(name,g.L,m,14,strands)
FL=lambda y,x:np.interp(y,[-.15,-.11,-.085,-.06,-.042,-.02,.012,.03,.045,.1],[1.574,1.568,1.552,1.520,1.482,1.488,1.487,1.455,1.395,1.385])
ML=lambda y,x:np.interp(y,[-.15,-.11,-.085,-.06,-.050,-.034,-.02,.012,.03,.045,.1],[1.572,1.566,1.552,1.530,1.50,1.455,1.487,1.487,1.455,1.390,1.375])
def loose(B,m,seed=4,part=-.03):
    """thick side-swept hair that falls behind the shoulders"""
    g=Gr(B,seed);cap(B.a,B.f,B.z,m,FL);rs=g.rs
    for sd in(-1,1):
        for lay in(0,1):
            K=11-lay*2
            for i in range(K):
                u=(i+.5*lay)/(K-1);u=min(u,1);y=-.122+.16*u;big=1.35 if sd>0 else 1
                st=(part-sd*.004,y,1.575+.05*min(1,u*2.2));A=g.path([g.d(st),g.d((sd*.085,-.092+.150*u,1.575+.01*u)),g.d((sd*.105,-.030+.105*u**.8,1.500-.005*u))],[.010+.002*(sd>0),(.026+.004*lay)*big,(.022+.004*lay)*big],16)
                fr=(sd>0)*max(0,1-u*2.6);x=sd*(.100-.052*u);yb=.052+.040*u;wv=rs.uniform(-.008,.008)
                C=[A[-1],g.rel((sd*(.108-.03*u),.020+.055*u-.045*fr,1.435)),g.rel((x*1.10+wv,yb-.075*fr,1.365)),g.rel((x*1.15,yb+.018-.125*fr,1.295)),g.rel((x*1.0+wv,yb+.030-.150*fr,1.225+.03*rs.rand())),g.rel((x*1.2-wv,yb+.022-.150*fr,1.165+.05*rs.rand()))]
                p=np.r_[A[:-1],g.free(C,.014,26,8)];p=sm(p,8);g.add(p,(.0165-.003*lay)*rs.uniform(.85,1.15),.0095,((0,.4),(.12,1),(.7,1.05),(1,.05)))
    for i in range(13):
        a_=math.radians(-80+160*i/12);A=g.path([g.d((part,.03,1.62)),np.array([math.sin(a_)*.8,math.cos(a_)*.8,.45]),np.array([math.sin(a_)*.95,math.cos(a_)*.95,-.18])],[.008,.022,.020],18);x=.085*math.sin(a_);w=rs.uniform(-.006,.006)
        p=np.r_[A[:-1],g.free([A[-1],g.rel((x*1.05,.082,1.40)),g.rel((x*1.1+w,.080,1.33)),g.rel((x*1.1,.092,1.26)),g.rel((x*1.2-w,.080,1.17+.03*rs.rand()))],.014,22,8)];p=sm(p,8);g.add(p,.0175*rs.uniform(.85,1.15),.010,((0,.4),(.12,1),(.7,1.05),(1,.05)))
    for sd,w in((-1,.0075),(1,.0085)):   # locks by the face
        p=g.free([g.S.at(g.d((part+sd*.01,-.10,1.60)),.012),g.S.at(g.d((sd*.055,-.105,1.585)),.030),g.S.at(g.d((sd*.095,-.085,1.545)),.028),g.rel((sd*.119,-.082,1.47)),g.rel((sd*.108,-.088,1.41)),g.rel((sd*.116,-.092,1.35))],.007,30,2);g.add(p,w,w*.6,((0,.5),(.2,1.15),(.6,1),(1,.04)))
    return g.done('hair_loose',m)
def tail(B,m,tie,seed=5):
    """swept up into a high tail, with short pieces left loose in front"""
    g=Gr(B,seed);cap(B.a,B.f,B.z,m,FL);rs=g.rs;G=(0,.088,1.575)
    for lay in(0,1):
        for i in range(24):
            a_=math.radians(-172+344*(i+.5*lay)/23);f=math.cos(a_/2) if 0 else (1+math.cos(a_))/2     # 1 at the forehead
            st=np.array([math.sin(a_)*.093,-math.cos(a_)*.105-.01,1.565 if abs(a_)<.7 else np.interp(abs(a_),[.7,1.1,1.6,2.2,3.1],[1.560,1.50,1.488,1.40,1.388])]);md=(st+np.array(G))/2+np.array([st[0]*.35,0,.035*f+.012]);h=.012+.016*f
            p=g.path([g.d(st),g.d(md),g.d(G)],[.001,h+.004*lay,.014],20);g.add(p,.0155*rs.uniform(.85,1.15),.0085,((0,.75),(.2,1),(.7,1),(1,.55)))
    c=g.rel((0,.104,1.582));B_=np.array([0,.035,.020])
    for i in range(16):
        a_=i*2.4;r=.006+.012*math.sqrt(i/16);o=np.array([math.cos(a_)*r,0,math.sin(a_)*r]);wv=rs.uniform(-.012,.012);L=rs.uniform(.85,1.1)
        p=g.free([c+o*.7-B_*.4,c+B_+o*1.7,c+[o[0]*2.8,.070,.012+o[2]*2],c+[o[0]*3.2+wv,.092+o[2]*.6,-.060*L],c+[o[0]*2.4-wv,.080+o[2],-.145*L],c+[o[0]*3+wv,.100+o[2]*.4,-.205*L]],.012,28,1);g.add(p,.014*rs.uniform(.8,1.15),.0095,((0,.6),(.2,1),(.65,1),(1,.04)))
    an=np.linspace(0,2*math.pi,25)
    tubes('tie',[(c+[0,.004+.007*j,.002*j]+np.c_[np.cos(an)*.0195,0*an,np.sin(an)*.0195],np.full(25,.0045),np.full(25,.0035),np.c_[np.cos(an),0*an,np.sin(an)]) for j in range(3)],tie,8).modifiers.new('s','SUBSURF').render_levels=1
    for sd,x,ln,w in((-1,.030,.10,.0085),(-1,.055,.13,.006),(1,.040,.12,.0095),(1,.065,.10,.006),(1,.012,.055,.006)):
        p=g.free([g.S.at(g.d((sd*x*.5,-.095,1.60)),.012),g.S.at(g.d((sd*x*1.1,-.12,1.585)),.030),g.S.at(g.d((sd*(x*1.1+.030),-.11,1.545)),.026),g.rel((sd*(x*.6+.074),-.108,1.545-ln*.7)),g.rel((sd*(x*.6+.066),-.112,1.545-ln*1.1))],.007,26,2);g.add(p,w,w*.6,((0,.4),(.25,1.15),(.6,1),(1,.04)))
    return g.done('hair_tail',m)
def quiff(B,m,seed=7):
    """short sides, a thick swept top"""
    g=Gr(B,seed);cap(B.a,B.f,B.z,m,ML);rs=g.rs;c=B.c1;hair=c[:,2]-ML(c[:,1],0)>.002
    for lay in(0,1):   # short sides and back, combed down in flat overlapping clumps
        for i in range(26):
            a_=math.radians(62+(236)*(i+.5*lay)/25.5);sx,cy=math.sin(a_),-math.cos(a_);z1=np.interp(abs(math.degrees(a_)-180),[0,45,75,90,120],[1.392,1.42,1.482,1.488,1.50])+.034*lay
            pth=g.path([g.d((sx*.085,cy*.10,1.585)),g.d((sx*.098,cy*.108-.004,1.54)),g.d((sx*.094,cy*.105-.006,(1.54+z1)/2)),g.d((sx*.084,cy*.096-.008,z1))],[.004,.0085+.003*lay,.0065+.003*lay,.002+.002*lay],16);g.add(pth,.0125*rs.uniform(.85,1.2),.0048,((0,.6),(.2,1),(.7,1),(1,.12)))
    for lay in(0,1,2):
        for i in range(12-lay):
            u=(i+.5*(lay%2))/(11-lay*.5);x=-.080+.160*u;y0=-.118+.042*lay+.55*x*x*8*.6;st=np.array([x*.93,y0,1.572+.022*lay-1.6*x*x]);hh=(.040-.010*lay)*(1-.45*abs(x)/.08)*rs.uniform(.85,1.15)
            sw=.030;st=st+[0,.004,-.004];P=[g.d(st),g.d(st+[sw*.35,.018,.030]),g.d(st+[sw*.8,.062,.034-1.0*x*x]),g.d(st+[sw*1.0,.105,.018-2*x*x])];p=g.path(P,[.000,hh,hh*.95,.014+.004*lay],18);g.add(p,.0150*rs.uniform(.85,1.2),.0095,((0,.75),(.25,1.1),(.65,.9),(1,.05)))
    for i,(x,s) in enumerate(((-.012,1),(.006,1.0))):
        p=g.free([g.S.at(g.d((x+.01,-.105,1.585)),.012),g.S.at(g.d((x-.006,-.125,1.585)),.030),g.S.at(g.d((x-.024,-.128,1.562)),.024),g.S.at(g.d((x-.034,-.128,1.540)),.012)],.005,18,1);g.add(p,.0075,.0048,((0,.4),(.3,1.1),(.6,.9),(1,.04)))
    return g.done('hair_quiff',m)
def swept(B,m,seed=9):
    """long hair combed straight back to the collar"""
    g=Gr(B,seed);cap(B.a,B.f,B.z,m,ML);rs=g.rs
    for lay in(0,1):
        for i in range(21-lay*3):
            x=-1+2*(i+.5*lay)/(20-3*lay);a_=x*1.42;st=np.array([math.sin(a_)*.092,-math.cos(a_)*.108-.008,np.interp(abs(a_),[0,.6,1.0,1.4,1.8],[1.574,1.566,1.530,1.490,1.488])]);f=math.cos(a_*.8)
            A=g.path([g.d(st),g.d((st[0]*1.04,st[1]*.35+.02,np.interp(abs(x),[0,.45,.75,1],[1.625,1.60,1.555,1.525]))),g.d((math.sin(a_)*.092,.075,1.53)),g.d((math.sin(a_)*.090,.082,1.455))],[.001,.013+.013*max(1-abs(x)*1.1,0)+.004*lay,.017,.016],22);w=rs.uniform(-.006,.006);X=math.sin(a_)*.075
            p=sm(np.r_[A[:-1],g.free([A[-1],g.rel((X+w,.082,1.39)),g.rel((X*1.1,.088,1.34)),g.rel((X*1.2-w,.100,1.295+.03*rs.rand()))],.010,14,1)],3);g.add(p,.0155*rs.uniform(.85,1.15),.009,((0,.7),(.2,1),(.7,1),(1,.05)))
    return g.done('hair_swept',m)
def beard(B,m,ln=.030,full=1,seed=3):
    """a thick shaped mass with big combed clumps laid over it"""
    g=Gr(B,seed);rs=g.rs;c=B.c1;z=B.z;w=beardmask(z);fr=np.exp(-(z[:,0]/.055)**2);dn=1-ss(1.345,1.40,z[:,2]);t=obj('t',B.a,B.f);nv=np.zeros(len(B.a)*3);t.data.vertices.foreach_get('normal',nv);nv=nv.reshape(-1,3);bpy.data.objects.remove(t)
    p=B.a+nv*(-.003+ss(.25,.9,w)*(.0085+.010*dn*fr*full))[:,None];p[:,2]-=ss(.3,1,w)*dn*fr*ln*.35
    k=w[B.f].max(1)>.02;u=np.unique(B.f[k]);r=np.full(len(z),-1);r[u]=np.arange(len(u));o=obj('beardcap',p[u],r[B.f[k]],m);q=z[u];at=o.data.attributes.new('hv','FLOAT_VECTOR','POINT');at.data.foreach_set('vector',np.c_[q[:,0]*260,q[:,1]*120,q[:,2]*14].astype(np.float32).ravel())
    w1=beardmask(c);S0=g.S;pb=BVHTree.FromPolygons([V(x) for x in p],[tuple(map(int,x)) for x in B.f]);must=(c[:,2]>1.392)&(abs(c[:,0])<.05);rows=[]
    for j in g.root((w1>.8)&~must&(c[:,2]>1.33),80,.0120):
        x,y,zz=c[j];f=1-ss(.0,.065,abs(x));d=1-ss(1.35,1.43,zz);L=(.034+.014*d+ln*.6*f*d);n=12;t_=np.linspace(0,1,n)[:,None];q0=np.array(pb.find_nearest(V(B.a1[j]+B.n1[j]*.012))[0]);fl=np.array([-x*3.0*d,-.22*f*d-(.35 if abs(x)>.045 else 0),-1]);fl/=np.linalg.norm(fl);pp=q0+fl*L*t_
        P=[]
        for i,qq in enumerate(pp):
            h,nn,_,dd=pb.find_nearest(V(qq));h=np.array(h);nn=np.array(nn);e=(qq-h)@nn;P.append(h+nn*.0012 if e<.0012 or (i<n*.55) else qq)
        P=sm(np.array(P),2);P[:,0]*=1-.22*np.linspace(0,1,n)**2*(P[:,2]<B.a1[np.linalg.norm(c-[0,-.13,1.34],axis=1).argmin()][2]+.01);g.add(P,.0118*rs.uniform(.85,1.2),.0040,((0,.45),(.3,1.05),(.7,.85),(1,.05)),np.tile(B.n1[j],(n,1)))
    mc=lambda sd,x,y,zq:B.a1[np.linalg.norm(c-[sd*x,y,zq],axis=1).argmin()]
    for sd in(-1,1):
        for dz,L,wd in((0,1,.0068),(-.0035,.92,.006),(.0035,.8,.005)):
            a_,b_,d_=mc(sd,.004,-.150,1.4015),mc(sd,.022,-.142,1.399),mc(sd,.038,-.128,1.386);o=np.array([0,-.006,dz]);pp=spline([a_+o*[1,1,1],b_+o+[0,-.002,.001],b_+(d_-b_)*L+o,b_+(d_-b_)*L*1.35+o+[sd*.002,.003,-.006]],16);g.add(pp,wd,wd*.8,((0,.55),(.3,1.15),(.65,.9),(1,.05)),np.tile([0,-1,.2],(16,1)))
    return g.done('beard',m,7)
