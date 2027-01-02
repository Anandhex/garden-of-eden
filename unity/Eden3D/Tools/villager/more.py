"""children, elders, guards and priests: what they need beyond the five grown-ups"""
from pose import *
# ---------- bodies (called by make() before the head is sized)
def _melt(o,w,n):
    for _ in range(n):o=o+w[:,None]*(nb(o)-o)
    return o
def childbody(o):
    z=CX[:,2];x=CX[:,0];y=CX[:,1];tor=(x<.17)
    o=_melt(o,.8*ss(1.01,1.06,z)*(1-ss(1.20,1.26,z))*(1-ss(-.02,.0,y))*tor,170)          # a flat chest
    o=_melt(o,.6*np.exp(-((z-.84)/.07)**4)*ss(.0,.03,y)*(x<.19),60)                         # and seat
    o[:,0]*=1-.09*np.exp(-((z-.82)/.13)**2)*(x<.19)+.06*np.exp(-((z-1.02)/.06)**2)*tor
    o[:,1]-=.007*np.exp(-((z-.98)/.07)**2)*(y<0)*(x<.12);return o                          # a small round belly
def elderbody(o):
    z=CX[:,2];x=CX[:,0];y=CX[:,1];o[:,1]-=.016*np.exp(-((z-.98)/.08)**2)*(y<0)*(x<.14);return o
CHILD=dict(W_,after=childbody,head=1.30,neck=.026,lid=.25,wing=0,bone=.12,eyein=.003,eye=1.06,elh=1.06,azw=1.0,tilt=.07,lidtop=.03,nose=(.56,.60,.70),noseup=.006,muzzle=.009,mouth=(.72,1,.74),smile=.0070,jaw=-.01,chin=(0,.004,.004),cheek=.012,brow=.003,ear=.72)
BOY=dict(CHILD,jaw=.02,tilt=.0,ear=.84,nose=(.66,.64,.80),eye=1.0,elh=1.0,brow=-.002)
OLDM=dict(M_,after=elderbody,eye=.86,elh=.80,lidtop=.20,tilt=-.06,nose=(.90,.94,1.04),noseup=-.003,mouth=(1.0,1,.66),smile=.0045,jaw=-.03,cheek=.005,brow=-.013,ear=.88,bone=1.25)
OLDW=dict(W_,after=elderbody,eye=.92,elh=.86,lidtop=.17,tilt=.00,nose=(.68,.80,.88),noseup=.0,mouth=(.90,1,.62),smile=.0080,jaw=-.06,cheek=.009,ear=.74,bone=1.15,chin=(0,-.006,-.008))
GUARD=dict(M_,nose=(.80,.90,.96),jaw=-.02,eye=.92,elh=.80,bone=1.15)
PRIEST=dict(M_,nose=(.66,.86,.94),jaw=-.10,eye=.93,lidtop=.13,smile=.005,ear=.78)
# ---------- age: folds pressed into the skin and a little shade in them
def _lines():
    L=[]
    for h,a in((1.522,.7),(1.536,.9),(1.550,.6)):t=np.linspace(-.052,.052,17);L.append((np.c_[t,0*t,h+.0025*np.sin(t*60+h*900)-.9*t*t],.0022,a,'z'))
    for s in(-1,1):
        t=np.linspace(0,1,12);L.append((np.c_[s*(.0195+.025*t**1.1),0*t,1.413-.040*t],.0030,1.5,'n'))                       # nose to mouth
        L.append((np.c_[s*(.036+.004*t),0*t,1.368-.018*t],.0024,.7,'m'))                                                    # corner of the mouth
        L.append((np.c_[s*(.030+.036*t),0*t,1.4405-.0075*np.sin(t*math.pi)],.0024,.9,'b'))                                  # bag under the eye
        L.append((np.c_[s*(.0075+0*t),0*t,1.476+.018*t],.0018,.7,'f'))                                                      # frown
        for k,(dz,sl) in enumerate(((.010,.35),(.0,.0),(-.010,-.38))):t=np.linspace(0,1,7);L.append((np.c_[s*(.081+.015*t),0*t,1.463+dz+sl*.018*t],.0017,.8,'c'))
    return L
def age(B,amt=1.0):
    """returns the shade for the paint; call before person()"""
    z=B.z;front=z[:,1]<-.03;d_=np.zeros(len(z));nv=np.zeros(len(z)*3);t=obj('t',B.a,B.f);t.data.vertices.foreach_get('normal',nv);bpy.data.objects.remove(t);nv=nv.reshape(-1,3)
    for p,w,a,kd in _lines():
        q=np.nonzero(front&(z[:,2]>p[:,2].min()-.02)&(z[:,2]<p[:,2].max()+.02))[0];A=p[:-1][:,[0,2]];D_=p[1:][:,[0,2]]-A;X=z[q][:,[0,2]][:,None]-A[None];u=np.clip((X*D_).sum(2)/((D_**2).sum(1)+1e-12),0,1);dd=np.linalg.norm(X-u[...,None]*D_,axis=2);j=dd.argmin(1);m=dd.min(1);al=(j+u[np.arange(len(q)),j])/len(A);fade=np.sin(np.clip(al,.04,.96)*math.pi)**.5 if kd in'zbf' else (1-.7*al)
        d_[q]=np.maximum(d_[q],a*fade*np.exp(-(m/w)**2))
    B.a=B.a-nv*(.0013*amt*d_)[:,None];B.shade=np.clip(d_*amt,0,1.2);return B.shade
def agepaint(B,o,spots=.5):
    """shade in the folds, paler and a little blotched"""
    n=len(o.data.color_attributes['Col'].data);c=np.zeros(n*4,np.float32);o.data.color_attributes['Col'].data.foreach_get('color',c);c=c.reshape(-1,4);i=np.arange(n)
    if n!=len(B.z):i=np.zeros(len(o.data.loops),int);o.data.loops.foreach_get('vertex_index',i)
    w=(.42*np.clip(getattr(B,'shade',np.zeros(len(B.z))),0,1))[i][:,None];c[:,:3]=c[:,:3]*(1-w)+c[:,:3]*np.array([.52,.34,.30])*w;rs=np.random.RandomState(4);f=np.zeros(len(B.z))
    for _ in range(26):q=np.array([rs.uniform(-.09,.09),rs.uniform(1.43,1.57)]);r=rs.uniform(.0012,.0032);f=np.maximum(f,rs.uniform(.3,.8)*(1-ss(r*.5,r*1.2,np.hypot(B.z[:,0]-q[0],B.z[:,2]-q[1])))*(B.z[:,1]<-.04))
    f=(spots*f)[i][:,None];c[:,:3]=c[:,:3]*(1-f*.45);o.data.color_attributes['Col'].data.foreach_set('color',c.ravel())
# ---------- hair
def crop(B,m,seed=7):
    """short all over: what shows under a helmet"""
    cap(B.a,B.f,B.z,m,ML);fur(B,m,ML,lambda c:np.c_[0*c[:,0],.7+0*c[:,0],-.7+0*c[:,0]],(.012,.020),.003,N=7000)
def bun(B,m,seed=5):
    """drawn back from the face into a knot"""
    g=Gr(B,seed);cap(B.a,B.f,B.z,m,FL);rs=g.rs;G=(0,.094,1.545);fur(B,m,FL,lambda c:np.array(G)+[0,.02,.02]-c,(.035,.055),.004)
    for lay in(0,1):
        g.grp=('up',lay)
        for i in range(24):
            a_=math.radians(-172+344*(i+.5*lay)/23);f=(1+math.cos(a_))/2
            st=np.array([math.sin(a_)*.093,-math.cos(a_)*.105-.01,1.565 if abs(a_)<.7 else np.interp(abs(a_),[.7,1.1,1.6,2.2,3.1],[1.560,1.50,1.488,1.40,1.388])]);md=(st+np.array(G))/2+np.array([st[0]*.38,0,.035*f+.010])
            p=g.path([g.d(st),g.d(md),g.d(G)],[.001,.011+.013*f+.004*lay,.012],20);g.add(p,.0155*rs.uniform(.85,1.15),.0085,((0,.75),(.2,1),(.7,1),(1,.55)))
    c=g.rel((0,.122,1.553)) if g.q==1 else g.S.at(g.d((0,.110,1.550)),.016);T=np.linspace(0,1,40)
    for j in range(7):   # locks wound round the knot
        g.grp=('knot',j%2);ph=j*2*math.pi/7;t=T*2*math.pi*1.15+ph;r=.026-.017*T;p=c+np.c_[np.cos(t)*r,-.010+.030*T+0*t,np.sin(t)*r];g.add(p*1.0,.0125,.010,((0,.4),(.15,1),(.8,.9),(1,.25)),np.c_[np.cos(t),.5+0*t,np.sin(t)])
    return g.done('hair_bun',m)
def plaits(B,m,tie,seed=6):
    """a middle parting and two plaits"""
    g=Gr(B,seed);cap(B.a,B.f,B.z,m,FL);rs=g.rs;fur(B,m,FL,lambda c:np.c_[np.tanh(c[:,0]/.015)*1.0,.55+0*c[:,0],-.35-.4*ss(.03,.08,abs(c[:,0]))],(.035,.055),.004)
    for sd in(-1,1):
        E_=(sd*.092,.028,1.430)
        for lay in(0,1):
            g.grp=('side',sd,lay)
            for i in range(12):
                u=(i+.5*lay)/11.5;y=-.118+.215*u;top=1.578+.045*math.sin(min(1,u*1.15)*math.pi)**.7-.10*max(0,u-.75)
                p=g.path([g.d((sd*.002,y,top)),g.d((sd*.074,-.080+.150*u,1.575-.035*u)),g.d((sd*.103,-.020+.075*u,1.500-.02*u)),g.d(E_)],[.007,.018+.004*lay,.017+.004*lay,.014],20);g.add(p,.0155*rs.uniform(.88,1.12),.0085,((0,.55),(.2,1),(.75,1),(1,.55)))
        a=(g.rel(E_) if g.q==1 else g.S.at(g.d(E_),0))+np.array([sd*.012*(1 if g.q==1 else .5),0,-.004]);path=g.free([a,g.rel((sd*.108,.010,1.375)),g.rel((sd*.104,-.030,1.320)),g.rel((sd*.090,-.070,1.262)),g.rel((sd*.086,-.084,1.205))],.020,60,6);T=np.linspace(0,1,60);w0=.0125*(1-.35*T)
        for j in range(3):   # three strands over and under each other
            g.grp=('plait',sd,j);t=T*2*math.pi*4.2+j*2*math.pi/3;g.add(path+np.c_[np.cos(t)*w0*.85,-np.sin(2*t)*w0*.50,0*t],.0074,.0072,((0,.8),(.1,1),(.85,.9),(1,.5)),np.tile([0,-1.,.1],(60,1)))
        g.grp=('tuft',sd);e=path[-1]
        for j in range(6):q=rs.uniform(-1,1,2)*.007;g.add(spline([e,e+[q[0],q[1],-.018],e+[q[0]*1.4,q[1]*1.2,-.040-.01*rs.rand()]],10),.0075,.006,((0,.7),(.4,1),(1,.05)),np.tile([0,-1.,.1],(10,1)))
        an=np.linspace(0,2*math.pi,21);tubes('tie',[(e+[0,0,.004-.006*k]+np.c_[np.cos(an)*.0115,np.sin(an)*.0115,0*an],np.full(21,.0038),np.full(21,.003),np.c_[np.cos(an),np.sin(an),0*an]) for k in range(2)],tie,8).modifiers.new('s','SUBSURF').render_levels=1
    return g.done('hair_plaits',m)
# ---------- clothes
def mail():
    """rings, drawn as rows of small bright arcs"""
    m=steel('mail','#6d7077');n=m.node_tree.nodes;l=m.node_tree.links;B=n['Principled BSDF'];g=n.new('ShaderNodeTexCoord');W_=[]
    for ax_ in('X','Z'):
        w=n.new('ShaderNodeTexWave');w.wave_type='BANDS';w.bands_direction=ax_;w.wave_profile='SIN';w.inputs['Scale'].default_value=22;w.inputs['Distortion'].default_value=.6;l.new(g.outputs['Object'],w.inputs[0]);W_.append(w)
    x=n.new('ShaderNodeMath');x.operation='MULTIPLY';l.new(W_[0].outputs['Fac'],x.inputs[0]);l.new(W_[1].outputs['Fac'],x.inputs[1]);src=B.inputs['Base Color'].links[0].from_socket if B.inputs['Base Color'].links else None;k=n.new('ShaderNodeMix');k.data_type='RGBA';k.blend_type='MULTIPLY';k.inputs[0].default_value=1
    r=n.new('ShaderNodeMapRange');r.inputs[1].default_value=0;r.inputs[2].default_value=.7;r.inputs[3].default_value=.28;r.inputs[4].default_value=1.25;l.new(x.outputs[0],r.inputs[0]);c=n.new('ShaderNodeCombineColor');[l.new(r.outputs[0],c.inputs[i]) for i in range(3)]
    if src:l.new(src,k.inputs[6])
    else:k.inputs[6].default_value=B.inputs['Base Color'].default_value
    l.new(c.outputs[0],k.inputs[7]);l.new(k.outputs[2],B.inputs['Base Color']);b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=.8;b.inputs['Distance'].default_value=.0015;l.new(x.outputs[0],b.inputs['Height'])
    if B.inputs['Normal'].links:l.new(B.inputs['Normal'].links[0].from_socket,b.inputs['Normal'])
    l.new(b.outputs[0],B.inputs['Normal']);return m
def helm(B,m,edge,mm):
    """a kettle hat: a round crown, a ridge and a wide brim turned down"""
    g=Gr(B);k=72;A=np.arange(k)/k*2*math.pi;d0=np.c_[np.sin(A),-np.cos(A)];rel=lambda x,y,z:g.rel((x,y,z));z0=1.548
    rx,ry=(.121,.141) if g.q==1 else (.126,.152);z0+=0 if g.q==1 else .006;G=[]
    for t in np.linspace(0,1,9):h=math.sin(t*math.pi/2);r=max(math.cos(t*math.pi/2),.012);G.append(np.array([rel(a*rx*r,b*ry*r-.004,z0+.100*h+.006*(abs(a)<.10)*(1-t)) for a,b in d0]))
    grid('helm',np.array(G),m,True,.004,2)
    Br=[np.array([rel(a*rx*s,b*ry*s-.004,z0+dz) for a,b in d0]) for s,dz in((.985,.004),(1.03,-.001),(1.20,-.010),(1.40,-.022),(1.47,-.029))];grid('helmbrim',np.array(Br),m,True,.0035,2);nn=np.c_[d0,0*A];ring(Br[-1],nn,m,'helmrim',.0036)
    band=np.array([rel(a*rx*1.012,b*ry*1.012-.004,z0+.010) for a,b in d0]);tubes('helmband',[(np.r_[band,band[:2]],np.full(k+2,.0085),np.full(k+2,.0026),np.r_[nn,nn[:2]])],m,8).modifiers.new('s','SUBSURF').render_levels=1;rivets(band[::6]+nn[::6]*.003,nn[::6],mm,.0036,'helmknob')
    for sd in(-1,1):   # chin strap
        p=g.free([g.rel((sd*.096,-.020,1.540)),g.rel((sd*.092,-.030,1.470)),g.rel((sd*.078,-.052,1.385)),g.rel((sd*.034,-.092,1.327)),g.rel((0,-.100,1.320))],.004,26,3);v=p-HR.SK;tubes('helmstrap',[(p,np.full(26,.0062),np.full(26,.0018),v/np.linalg.norm(v,axis=1)[:,None])],edge,8).modifiers.new('s','SUBSURF').render_levels=1
def pendant(B,W,m,mm,y0=1.13):
    """a disc on a cord"""
    q=[];N=[]
    for sd in(-1,1):
        P=[];Q=[]
        for t in np.linspace(0,1,16):
            z=1.250-(1.250-y0)*t;p0=V(B.c2b([sd*(.060*(1-t)+.004),-.10,z]));hs=[h for h in(b.find_nearest(p0,.09) for b in W.t) if h[0]];h=max(hs,key=lambda h:-h[0][1]);P.append(np.array(h[0])+np.array(h[1])*.004);Q.append(np.array(h[1]))
        q.append((sm(np.array(P),2),np.full(16,.0022),np.full(16,.0022),np.array(Q)));N.append((P[-1],Q[-1]))
    tubes('cord',q,m,8);c=(np.array(N[0][0])+np.array(N[1][0]))/2+[0,-.004,-.018];n=(np.array(N[0][1])+np.array(N[1][1]));n[0]=0;n/=np.linalg.norm(n);an=np.arange(28)/28*2*math.pi;x=np.array([1.,0,0]);u=np.cross(n,x)
    G=np.array([c+n*h+r*(np.cos(an)[:,None]*x+np.sin(an)[:,None]*u) for r,h in((.0005,.0045),(.007,.0045),(.0085,.003),(.014,.003),(.0165,.0045),(.0185,.002),(.0185,-.001))]);grid('disc',G,mm,True,.0015,1)
def shawl(B,m,W,seed=6):return cowl(B,m,W,1.5,seed,.050)

def pelt(G,n=900,ln=.038,wide=.0050,seed=5,u0=.0,u1=1.,lift=.45,back=None):
    """fur on a made piece (its grid of points): flat tufts that stand out a little and hang down. They become loose locks in the game"""
    from strands import LOCKS
    rs=np.random.RandomState(seed);a,b=G.shape[:2];du=np.gradient(G,axis=0);dv=np.roll(G,-1,1)-np.roll(G,1,1);N=np.cross(dv,du);N/=np.linalg.norm(N,axis=2,keepdims=True)+1e-9;c=G.mean((0,1));N*=np.sign(((G-c)*N*[1,1,0]).sum())
    i=rs.uniform(u0*(a-1),u1*(a-1)-1e-6,n);j=rs.uniform(0,b,n);i0=i.astype(int);j0=j.astype(int)%b;fi=(i-i0)[:,None];fj=(j%1)[:,None];at=lambda X:(X[i0,j0]*(1-fj)+X[i0,(j0+1)%b]*fj)*(1-fi)+(X[np.minimum(i0+1,a-1),j0]*(1-fj)+X[np.minimum(i0+1,a-1),(j0+1)%b]*fj)*fi
    p=at(G);nn=at(N);nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-9;dn=np.array([0,0,-1.])+rs.normal(0,.28,(n,3));dn-=nn*(dn*nn).sum(1)[:,None];dn/=np.linalg.norm(dn,axis=1)[:,None]+1e-9;L=ln*rs.uniform(.6,1.25,n);t=np.linspace(0,1,6)
    P=p[:,None]+dn[:,None]*(L[:,None]*t[None]*.85)[...,None]+nn[:,None]*(L[:,None]*(lift*np.sin(t*1.9))[None]*rs.uniform(.6,1.3,n)[:,None])[...,None]+np.array([0,0,-1.])*(L[:,None]*.25*t[None]**2)[...,None]
    LOCKS.append((P,np.repeat(nn[:,None],6,1),wide*rs.uniform(.7,1.3,n),1))
def mantle(B,m,W,big=1.0,seed=2,vpt=.030,n=1100,ln=.040):
    """a fur over the shoulders"""
    G=cowl(B,m,W,big,seed,vpt);pelt(G,n,ln,.0070,seed);return G
def teeth(B,W,ivory,cord,n=9,ln=.026,drop=.050,seed=3):
    """a string of teeth and bones round the neck"""
    rs=np.random.RandomState(seed);A=np.linspace(-1.75,1.75,46);P=[];Q=[]
    for a in A:
        p0=V(B.c2b([math.sin(a)*.082,-math.cos(a)*.105,1.262-drop*max(0,math.cos(a))]));h=[h for h in(b.find_nearest(p0,.12) for b in W.t) if h[0]];h=max(h,key=lambda h:(h[0]-p0).dot(h[1]));nv=np.array(h[1]);P.append(np.array(h[0])+nv*.0065);Q.append(nv)
    P=sm(np.array(P),4);Q=np.array(Q);Q/=np.linalg.norm(Q,axis=1)[:,None];k=len(P);tubes('cord',[(P,np.full(k,.0028),np.full(k,.0028),Q)],cord,8);L=[]
    for j in np.linspace(9,k-10,n).round().astype(int):
        s=rs.uniform(.75,1.2)*(1.15-.3*abs(j/(k-1)-.5)*2);d=np.array([rs.normal(0,.10),0,-1.]);d-=Q[j]*(d@Q[j]);d/=np.linalg.norm(d);t=np.linspace(0,1,9);q=P[j]+Q[j]*.0035+np.outer(t*ln*s,d)+np.outer(np.sin(t*2.2)*.0035,Q[j]);r=.0052*s*np.interp(t,[0,.2,.6,1],[.75,1,.7,.10]);L.append((q,r,r*.8,np.tile(Q[j],(9,1))))
    tubes('helmtooth',L,ivory,8).modifiers.new('s','SUBSURF').render_levels=1
