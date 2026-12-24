from head import *
def hairmat(name,a,b,scale=1):
    m=mat(name,rough=.38,spec=.45);n=m.node_tree.nodes;l=m.node_tree.links;B=n['Principled BSDF'];B.inputs['Anisotropic'].default_value=.6
    at=n.new('ShaderNodeAttribute');at.attribute_name='hv';no=n.new('ShaderNodeTexNoise');no.inputs['Scale'].default_value=1;no.inputs['Detail'].default_value=3;l.new(at.outputs['Vector'],no.inputs['Vector'])
    r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.28;r.color_ramp.elements[1].position=.75;r.color_ramp.elements[0].color=(*lin(a),1);r.color_ramp.elements[1].color=(*lin(b),1);l.new(no.outputs[0],r.inputs[0]);l.new(r.outputs[0],B.inputs['Base Color'])
    bu=n.new('ShaderNodeBump');bu.inputs['Strength'].default_value=.55;bu.inputs['Distance'].default_value=.0016;l.new(no.outputs[0],bu.inputs['Height']);l.new(bu.outputs[0],B.inputs['Normal']);return m
def spline(P,n):
    P=np.asarray(P,float);k=len(P);d=np.r_[0,np.cumsum(np.sqrt(np.linalg.norm(np.diff(P,axis=0),axis=1)))];t=np.linspace(0,d[-1],n);M=np.gradient(P,d,axis=0);i=np.clip(np.searchsorted(d,t,'right')-1,0,k-2);h=(d[i+1]-d[i]);u=((t-d[i])/h)[:,None];h=h[:,None]
    return (2*u**3-3*u**2+1)*P[i]+(u**3-2*u**2+u)*h*M[i]+(-2*u**3+3*u**2)*P[i+1]+(u**3-u**2)*h*M[i+1]
def locks(name,C,m,ns=14,strands=9):
    """fat sculpted locks: ridged tubes with hair lines running along them"""
    o=tubes(name,C,m,ns);H=[]
    vs=o.data.vertices;i=0;rs=np.random.RandomState(4)
    for p,w,t,u in C:
        n=len(p);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.asarray(p),axis=0),axis=1))];a=np.arange(ns)/ns*2*math.pi;k=rs.uniform(0,90)
        H.append(np.stack([np.cos(a)[None]*strands*.8+k+0*d[:,None],np.sin(a)[None]*strands*.8+0*d[:,None],d[:,None]*7+0*a[None]],-1).reshape(-1,3))
    a=o.data.attributes.new('hv','FLOAT_VECTOR','POINT');a.data.foreach_set('vector',np.concatenate(H).astype(np.float32).ravel());s=o.modifiers.new('s','SUBSURF');s.levels=1;s.render_levels=2;return o
SK=np.array([0,-.012,1.50])
class Skull:
    def __init__(s,a,f):s.b=BVHTree.FromPolygons([V(p) for p in a],[tuple(map(int,q)) for q in f])
    def at(s,d,h):
        d=V(d).normalized();q=s.b.ray_cast(V(SK)+d*.4,-d);r=(q[0]-V(SK)).length if q[0] else .1;return SK+np.array(d)*(r+h)
    def off(s,p,r):
        q,n,_,dist=s.b.find_nearest(V(p));sg=(V(p)-q).dot(n);return np.array(p) if sg>r else np.array(q+n*r)
def cap(a,f,z,m,line):
    y=z[:,1];h=line(y,abs(z[:,0]));w=ss(-.006,.008,z[:,2]-h)*(z[:,2]>1.37);N=obj('tmp',a,f);nv=np.zeros(len(a)*3);N.data.vertices.foreach_get('normal',nv);nv=nv.reshape(-1,3);bpy.data.objects.remove(N)
    p=a+nv*(-.004+.0105*w)[:,None];k=(w[f].max(1)>0);u=np.unique(f[k]);r=np.full(len(a),-1);r[u]=np.arange(len(u));o=obj('cap',p[u],r[f[k]],m)
    d=p[u]-[-.03,0,0];hv=np.c_[np.arctan2(d[:,2]-1.45,d[:,1])*30,d[:,0]*20,d[:,0]*5];t=o.data.attributes.new('hv','FLOAT_VECTOR','POINT');t.data.foreach_set('vector',hv.astype(np.float32).ravel());return o
def braid_hair(a,f,z,m,rib,part=-.022,seed=2):
    S=Skull(a,f);rs=np.random.RandomState(seed);L=[]
    line=lambda y,x:np.interp(y,[-.15,-.11,-.085,-.06,-.042,-.02,.012,.03,.045,.1],[1.580,1.574,1.556,1.522,1.482,1.488,1.487,1.455,1.395,1.385])
    cap(a,f,z,m,line)
    G=np.array([.036,.062,1.392])
    def path(dirs,hs,n=26):
        D=spline([np.array(d)/np.linalg.norm(d) for d in dirs],n);H=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(hs)),hs);H=sm(H,4);return np.array([S.at(d,h) for d,h in zip(D,H)])
    for sd in(-1,1):
        for lay in(0,1):
            K=13 if lay==0 else 9
            for i in range(K):
                u=(i+.5*lay)/(K-1);u=min(u,1);y=-.128+.165*u;top=1.578+.045*min(1,u*2.2)
                st=np.array([part+sd*.006,y,top])-SK;md=np.array([sd*.10,-.082+.150*u**.8,1.548+.02*u])-SK;m2=np.array([sd*(.10-.02*u),-.012+.09*u**.7,1.482-.012*u])-SK;m3=np.array([sd*.055,.085,1.425+.01*u])-SK;en=G+rs.normal(0,.007,3)-SK
                e=.004*lay;p=path([st,md,m2,m3,en],[.004,.017+e+rs.uniform(0,.003),.015+e,.013+e,.012]);t=np.linspace(0,1,len(p));w=(.0150-.002*lay)*np.interp(t,[0,.12,.55,1],[.45,1,1,.5])*rs.uniform(.85,1.15);th=.0085*np.interp(t,[0,.15,.8,1],[.5,1,1,.7]);L.append((p,w,th,p-SK))
    for i in range(15):                                                  # down the back of the head
        for lay in(0,1):
            az=math.radians(-88+176*(i+.5*lay)/14.5);st=np.array([part+.03*math.sin(az)*.5,.028,1.62])-SK;md=np.array([math.sin(az)*.8,math.cos(az)*.8,.45]);m2=np.array([math.sin(az)*.92+.04,math.cos(az)*.95,-.22]);en=G+rs.normal(0,.007,3)-SK
            p=path([st,md,m2,en],[.008,.017+.003*lay,.015,.012]);t=np.linspace(0,1,len(p));w=(.0165-.003*lay)*np.interp(t,[0,.15,.55,1],[.4,1,1,.45])*rs.uniform(.85,1.15);th=.0085*np.interp(t,[0,.15,.8,1],[.5,1,1,.7]);L.append((p,w,th,p-SK))
    # loose locks that frame the face
    for sd,wd,sc in((-1,.010,1),(-1,.0055,.72),(1,.0095,.93),(1,.005,.62)):
        o=0 if wd>.008 else .008;x=sd
        p=spline([S.at(np.array([part+sd*.008,-.100+o,1.60])-SK,.012),S.at(np.array([sd*.050,-.110+o,1.585])-SK,.022),S.at(np.array([x*.088,-.100+o,1.550])-SK,.022),[x*(.118),-.108+o,1.49],[x*(.117),-.104+o,1.49-.062*sc],[x*(.102),-.112+o,1.49-.115*sc],[x*(.112),-.118+o,1.49-.150*sc]],34);p=np.array([S.off(q,.006) for q in p]);p=sm(p,3);t=np.linspace(0,1,len(p));w=wd*np.interp(t,[0,.2,.6,1],[.6,1.15,1,.04]);L.append((p,w,w*.55,p-SK))
    # fine loose hairs
    for i in range(34):
        sd=rs.choice([-1,1]);u=rs.uniform(0,1);st=np.array([part,-.12+.15*u,1.60])-SK;md=np.array([sd*.1,-.07+.14*u,1.55])-SK;en=np.array([sd*rs.uniform(.05,.1),.03+.05*u,rs.uniform(1.42,1.5)])-SK;h=rs.uniform(.026,.033);p=path([st,md,en],[.012,h,h+rs.uniform(-.005,.006)],18);w=np.full(len(p),.0006)*np.sin(np.linspace(.1,3.1,len(p)));L.append((p,w,w,p-SK))
    # braid over the shoulder
    c=spline([G,[.066,.046,1.352],[.088,.004,1.318],[.094,-.052,1.283],[.090,-.108,1.225],[.084,-.150,1.150],[.080,-.158,1.07],[.078,-.150,.985]],150);c=np.array([S.off(q,.028) for q in c]);c=sm(c,30)
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))];T=np.gradient(c,axis=0);T/=np.linalg.norm(T,axis=1)[:,None];up=np.array([S.b.find_nearest(V(q))[1][:] for q in c]);up=sm(up,30);up-= (up*T).sum(1)[:,None]*T;up/=np.linalg.norm(up,axis=1)[:,None];s=np.cross(T,up);Ln=d[-1]
    env=np.interp(d/Ln,[0,.12,.55,1],[.75,1,.92,.55])
    for k in range(3):
        ph=d/.082*2*math.pi+2*math.pi*k/3;q=c+s*(.0175*env*np.sin(ph))[:,None]+up*(.0085*env*np.sin(2*ph))[:,None];L.append((q,.0165*env,.0118*env,up))
    e=c[-1];tl=T[-1]
    for i in range(9):
        a0=i*2.4;of=s[-1]*math.cos(a0)*.008+up[-1]*math.sin(a0)*.006;p=spline([e-tl*.012+of*.4,e+tl*.025+of*1.5,e+tl*.06+of*1.6,e+tl*(.085+.006*(i%3))+of*.3+s[-1]*.006],14);t=np.linspace(0,1,14);w=.0085*np.interp(t,[0,.35,1],[.6,1,.05]);L.append((p,w,w*.8,up[-1]+of*30))
    locks('hair',L,m)
    # ribbon and bow
    R=[]
    for j in range(4):
        an=np.linspace(0,2*math.pi,25);q=e+tl*(-.007+.005*j)+s[-1]*(np.cos(an)*.0125)[:,None]+up[-1]*(np.sin(an)*.0105)[:,None];R.append((q,np.full(25,.0032),np.full(25,.002),q-e))
    f0=e+up[-1]*.012
    for q in(1,-1):
        p=spline([f0,f0+s[-1]*q*.022+tl*-.014+up[-1]*.006,f0+s[-1]*q*.038+tl*-.004+up[-1]*.004,f0+s[-1]*q*.022+tl*.008+up[-1]*.008,f0],24);R.append((p,np.full(24,.0065),np.full(24,.0011),np.tile(up[-1],(24,1))+0*p+tl*.9*0+s[-1]*0))
        p=spline([f0,f0+s[-1]*q*.012+tl*.025+up[-1]*.003,f0+s[-1]*q*.020+tl*.055],14);R.append((p,np.full(14,.0055),np.full(14,.0009),np.tile(up[-1],(14,1))))
    R.append((np.array([f0-tl*.005,f0,f0+tl*.005]),[.005,.0065,.005],[.004,.0055,.004],np.tile(up[-1],(3,1))));r=tubes('ribbon',R,rib,10);r.modifiers.new('s','SUBSURF').render_levels=2
    return S
