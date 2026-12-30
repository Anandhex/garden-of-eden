from studio import *
from mathutils.bvhtree import BVHTree
D=np.load(OUT+'base.npz');V0=D['v'].astype(float);FQ=D['f'];FS=D['fs']
E0=np.array([.0473,-.0785,1.4633]);R0=.0384
def ss(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
class Sculpt:
    def __init__(s,v):s.s=np.where(v[:,0]<0,-1.,1.);s.p=v.copy();s.p[:,0]=abs(s.p[:,0]);s.mid=s.p[:,0]<1e-5
    def g(s,c,r):
        d=(s.p-np.array(c))/np.array(r);return np.exp(-(d**2).sum(1)*1.5)
    def move(s,c,r,d,m=1):s.p+=(s.g(c,r)*m)[:,None]*np.array(d);return s
    def scale(s,c,r,k,m=1):s.p+=(s.g(c,r)*m)[:,None]*(s.p-np.array(c))*(np.array(k)-1);return s
    def out(s):
        s.p[s.mid,0]=0;q=s.p.copy();q[:,0]*=s.s;return q
P=dict(eye=1.2,elh=1.20,azw=1.02,tilt=.10)
def sculpt(v,p=P):
    s=Sculpt(v);head=ss(1.30,1.36,v[:,2])
    vs=np.zeros(len(v),int);  # face-set flags per vertex
    ear=np.zeros(len(v));ear[np.unique(FQ[FS==29])]=1
    # ears: small, tucked in
    a=np.array([.092,-.012,1.44]);w=ear*ss(.078,.100,s.p[:,0]);s.p+=w[:,None]*((s.p-a)*(np.array([.52,.66,.66])-1)+np.array([0,.004,-.006]))
    # cranium rounder and taller, face a bit wider at the cheeks, jaw slimmer
    s.scale((0,.0,1.52),(.16,.17,.10),(1.05,1.02,1.03));s.move((0,0,1.60),(.12,.14,.06),(0,0,.008))
    z=s.p[:,2];jaw=(1-ss(1.345,1.425,z))*ss(1.30,1.335,z)*ss(-.02,-.06,s.p[:,1]);s.p[:,0]*=1-.09*jaw
    s.move((.062,-.105,1.408),(.035,.04,.03),(.002,-.007,.003))          # cheek apple
    s.move((0,-.128,1.338),(.028,.035,.022),(0,-.015,-.007))                # chin forward
    s.move((.0,-.09,1.333),(.05,.05,.02),(0,0,.003))
    # nose: small, narrow, turned up
    nc=np.array([0,-.139,1.421]);w=s.g(nc,(.040,.045,.026));s.p+=w[:,None]*(s.p-nc)*(np.array([.50,.60,.70])-1);s.move((0,-.155,1.419),(.014,.02,.014),(0,-.005,.0055))
    s.move((0,-.139,1.450),(.014,.03,.026),(0,-.0005,0));s.scale((0,-.14,1.45),(.022,.03,.022),(.85,1,1))
    # mouth: less muzzle, neat full lips
    s.move((0,-.146,1.378),(.034,.03,.026),(0,.0075,.0));s.scale((0,-.14,1.377),(.05,.04,.022),(.84,1,.86))
    s.move((.036,-.13,1.379),(.014,.02,.012),(0,.001,.004))
    s.move((.030,-.13,1.377),(.012,.02,.014),(.004,.002,.0065))
    # brow ridge softer, forehead
    s.move((.045,-.135,1.505),(.04,.03,.02),(0,.004,.004));s.move((0,-.14,1.545),(.07,.05,.04),(0,-.004,0))
    # eyes: open the lids in angles round the ball, then grow the lot
    c=E0;q=s.p-c;r=np.linalg.norm(q,axis=1);az=np.arctan2(q[:,0],-q[:,1]);el=np.arcsin(np.clip(q[:,2]/np.maximum(r,1e-6),-1,1))
    w=np.exp(-((az/1.25)**4+(el/1.0)**4))*(1-ss(R0*1.35,R0*2.1,r))*(q[:,1]<.01)
    el2=el*(1+(np.where(el>0,p['elh'],1+(p['elh']-1)*.75)-1)*w)+p['tilt']*w*np.clip(az,-1,1);az2=az*(1+(p['azw']-1)*w)
    s.p=c+np.c_[r*np.cos(el2)*np.sin(az2),-r*np.cos(el2)*np.cos(az2),r*np.sin(el2)]*1.0
    k=p['eye'];d=np.linalg.norm((s.p-c)/np.array([1,1.0,1]),axis=1);w=1-ss(R0*1.15,R0*2.3,d);s.p=c+(s.p-c)*(1+(k-1)*w)[:,None]
    o=s.out()
    # relax the skin round the eyes and nose so nothing pinches
    x=abs(o[:,0]);dl=np.linalg.norm((np.c_[x,o[:,1:]]-c),axis=1);inh=(v[:,2]>1.32)&(o[:,1]<.0)
    w=inh*(1-ss(-.085,-.045,o[:,1]))*ss(R0*k*1.18,R0*k*1.42,dl)*(1-np.exp(-(((np.c_[x,o[:,1:]]-[0,-.15,1.377])/[.045,.05,.026])**2).sum(1)**2))*(1-.93*np.exp(-(((np.c_[x,o[:,1:]]-[0,-.158,1.415])/[.017,.04,.014])**2).sum(1)**2))
    E=np.unique(np.sort(np.concatenate([FQ[:,[i,(i+1)%4]] for i in range(4)]),1),axis=0);dg=np.bincount(E.ravel(),minlength=len(o))
    for _ in range(14):
        a=np.zeros_like(o);np.add.at(a,E[:,0],o[E[:,1]]);np.add.at(a,E[:,1],o[E[:,0]]);o=o+(.55*w)[:,None]*(a/dg[:,None]-o)
    return o
def eye_c():return E0.copy()
def subd(v,f,n=2,name='x'):
    o=obj(name,v,f);m=o.modifiers.new('s','SUBSURF');m.levels=m.render_levels=n;dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg).to_mesh()
    a=np.zeros(len(e.vertices)*3);e.vertices.foreach_get('co',a);q=np.zeros(len(e.polygons)*4,int);e.polygons.foreach_get('vertices',q);bpy.data.objects.remove(o);return a.reshape(-1,3),q.reshape(-1,4)
def vcol(o,c,name='Col'):
    a=o.data.attributes.new(name,'FLOAT_COLOR','POINT');a.data.foreach_set('color',np.c_[c,np.ones(len(c))].astype(np.float32).ravel())
def mix(a,b,t):return a+(np.asarray(b)-a)*np.asarray(t)[:,None]
def skin(z,base='#e8b090',blush='#e07a66',lip='#c0504a',freck=.5,mild=1):
    p=z.copy();x=abs(p[:,0]);y=p[:,1];Z=p[:,2];c=np.tile(np.array(lin(base)),(len(p),1));G=lambda q,r:np.exp(-((np.c_[x,y,Z]-q)/r)**2@np.ones(3))
    B=lin(blush);f=ss(1.30,1.36,Z)
    c=mix(c,B,.55*mild*G((.060,-.115,1.412),(.030,.05,.021)));c=mix(c,B,.42*mild*G((0,-.16,1.418),(.022,.02,.014)));c=mix(c,B,.2*mild*G((0,-.13,1.335),(.022,.03,.014)));c=mix(c,B,.55*mild*G((.115,-.01,1.45),(.03,.04,.05)))
    c=mix(c,lin('#a8604f'),.40*mild*np.exp(-(np.linalg.norm(p*[1,1,1]*np.where(p[:,:1]<0,[[-1,1,1]],1)-E0,axis=1)/.044)**6)*(y<-.09))
    front=y<-.115
    q=np.clip(x/.0315,0,1);mz=1.3762+2.5*x**2;top=mz+(.0165-.003*np.exp(-(x/.0045)**2))*(1-q**2.4);bot=mz-.0150*(1-q**2.2)
    m=ss(0,.0016,top-Z)*ss(0,.0016,Z-bot)*(1-ss(.0315,.0325,x))*front;c=mix(c,lin(lip),(.75 if mild==1 else .62)*m)
    rs=np.random.RandomState(5)
    if freck:
        for i in range(70):
            q=np.array([rs.normal(0,.042),0,1.422+rs.normal(0,.010)]);r=rs.uniform(.0008,.0015);d=np.hypot(p[:,0]-q[0],Z-q[2]);c=mix(c,lin('#a65a3c'),freck*rs.uniform(.4,1)*(1-ss(r*.6,r*1.2,d))*(y<-.09))
    return c,m
def eyeball(side,R,look=(0,0),iris=('#10160d','#33502f','#86a35a')):
    N,A=90,128;real=R<.02;th=np.concatenate([np.linspace(0,.75,66),np.linspace(.78,math.pi,N-66)]);an=np.arange(A)/A*2*math.pi;T,W=np.meshgrid(th,an,indexing='ij')
    ir=.485 if real else .60;v=np.stack([np.sin(T)*np.cos(W),-np.cos(T),np.sin(T)*np.sin(W)],-1)
    v*= (1+.035*np.maximum(0,1-(T/.66)**2))[...,None]
    r=T/ir;rs=np.random.RandomState(2);f=sum(rs.uniform(.3,1)*np.sin(W*k+rs.uniform(0,6)) for k in(9,17,23,31,41,53))/3
    c0,c1,c2=[np.array(lin(h)) for h in iris];C=np.ones(T.shape+(3,))*np.array(lin('#e3d8cf' if real else '#f3ebe6'));white=C.copy();white=white+(np.array(lin('#e2b3a8'))-white)*(.5*ss(.9,1.5,T))[...,None]
    I=c1+(c2-c1)*np.clip(.65*(.5-.5*v[...,2]/.55)+.25*f*ss(.35,.6,r)+.15,0,1)[...,None];I=I+(c0-I)*(ss(.74,1.0,r))[...,None]*.95;I=I+(c0-I)*(.55*ss(.1,.6,v[...,2]/.55))[...,None]
    I=I+(np.array((.004,.003,.003))-I)*(1-(ss(.33,.38,r) if real else ss(.42,.47,r)))[...,None]
    C=white+(I-white)*(1-ss(.97,1.06,r))[...,None]
    ax,az=look;Rz=np.array(mathutils.Euler((ax,0,az)).to_matrix());v=v.reshape(-1,3)@Rz.T
    fa=[(i*A+j,i*A+(j+1)%A,(i+1)*A+(j+1)%A,(i+1)*A+j) for i in range(len(th)-1) for j in range(A)]
    c=E0*np.array([side,1,1]);o=obj('eye',c+v*R,fa,mat('eyeM',vc='Col',rough=.12,coat=1));vcol(o,C.reshape(-1,3));return o
def tubes(name,curves,m,ns=6,cap=True):
    """curves: list of (pts Nx3, half-width N, half-thickness N, up Nx3)"""
    Vv=[];F=[];b=0
    for p,w,t,u in curves:
        p=np.asarray(p,float);n=len(p);d=np.gradient(p,axis=0);d/=np.linalg.norm(d,axis=1)[:,None]+1e-9;u=np.asarray(u,float);u=u-(u*d).sum(1)[:,None]*d;u/=np.linalg.norm(u,axis=1)[:,None]+1e-9;s=np.cross(d,u);a=np.arange(ns)/ns*2*math.pi
        r=p[:,None]+s[:,None]*(np.cos(a)[None,:,None]*np.asarray(w)[:,None,None])+u[:,None]*(np.sin(a)[None,:,None]*np.asarray(t)[:,None,None]);Vv.append(r.reshape(-1,3))
        F+=[(b+i*ns+j,b+i*ns+(j+1)%ns,b+(i+1)*ns+(j+1)%ns,b+(i+1)*ns+j) for i in range(n-1) for j in range(ns)]+[tuple(b+j for j in range(ns))[::-1],tuple(b+(n-1)*ns+j for j in range(ns))];b+=n*ns
    return obj(name,np.concatenate(Vv),F,m)
def lids(bvh,side,R):
    """find the lid edges by looking from outside at the ball"""
    c=E0*np.array([side,1,1]);res={}
    def vis(az,el):
        d=V((side*math.cos(el)*math.sin(az),-math.cos(el)*math.cos(az),math.sin(el)));h=bvh.ray_cast(V(c)+d*R*1.3,-d);return h[0] is None or (h[0]-V(c)).dot(d)<R*1.0   # nothing before the ball: open
    A=[a for a in np.linspace(-1.1,1.3,97) if any(vis(a,e) for e in np.linspace(-.35,.45,17))]
    up=[];lo=[]
    for a in A:
        es=np.linspace(-.8,1.0,181);vs=np.array([vis(a,e) for e in es]);g=np.nonzero(vs)[0];i=g[abs(es[g]-.05).argmin()];j=i
        while j+1<len(es) and vs[j+1]:j+=1
        while i>0 and vs[i-1]:i-=1
        if j-i<3:continue
        up.append((a,es[j]));lo.append((a,es[i]))
    return np.array(up),np.array(lo)
def onball(side,az,el,r):return E0*np.array([side,1,1])+np.asarray(r)[...,None]*np.stack([side*np.cos(el)*np.sin(az),-np.cos(el)*np.cos(az),np.sin(el)*np.ones_like(az)],-1)
def sm(a,n=3):
    for _ in range(n):b=a.copy();b[1:-1]=(a[:-2]+2*a[1:-1]+a[2:])/4;a=b
    return a
def features(hv,hf,R,hair='#2a130b',seed=1):
    bvh=BVHTree.FromPolygons([V(p) for p in hv],[tuple(map(int,q)) for q in hf]);dk=mat('lash',(.012,.006,.005),.5);br=mat('brow',lin(hair),.55)
    for sd in(-1,1):
        up,lo=lids(bvh,sd,R);L=[];ue=sm(up[:,1]);a=up[:,0];n=len(a);u=(a-a[0])/(a[-1]-a[0])
        p=onball(sd,a,ue+.012,R*1.045);nrm=p-E0*np.array([sd,1,1]);w=R*(.018+.040*ss(.1,.9,u))*np.clip((1-u)*14,.25,1);L.append((p,w*.9,w*.75,nrm))
        ae=a[-1];tail=np.linspace(0,1,8);  # flick
        for i in np.linspace(.12*n,n-1,17).astype(int):
            t=np.linspace(0,1,8);ln=R*(.07+.27*u[i]**1.6);aa=a[i]+(.02+.5*(u[i]-.35))*t*ln/R;ee=ue[i]+.015+ (.15*t+.85*t*t)*ln/R*(.9-.25*u[i]);rr=R*(1.05+.75*ln/R*np.sin(t*1.6))
            q=onball(sd,aa,ee,rr);ww=R*.026*(1-t)**.8+1e-5;L.append((q,ww*2.3,ww,q-E0*np.array([sd,1,1])))
        le=sm(lo[:,1])
        for i in np.linspace(.55*n,.93*n,6).astype(int):
            t=np.linspace(0,1,6);ln=R*.10;q=onball(sd,a[i]+.25*t*ln/R,le[i]-.01-t*ln/R*.8,R*(1.045+.14*t));ww=R*.010*(1-t)+1e-5;L.append((q,ww,ww,q-E0*np.array([sd,1,1])))
        tubes('lash',L,dk)
        # brow: many short hairs along an arch, on the skin
        rs=np.random.RandomState(seed);B=[]
        def surf(x,z):
            h=bvh.ray_cast(V((sd*x,-1,z)),V((0,1,0)));return np.array(h[0]),np.array(h[1])
        def arch(t):return .023+.066*t, 1.5085+.0135*math.sin(min(t,1)*math.pi*.78)-.006*t
        for i in range(230):
            t0=rs.uniform(0,.93)**.9;th=.0042*(ss(-.12,.18,t0))*(1-ss(.35,1.02,t0)*.85);o=rs.uniform(-1,1)*th;ln=.16*rs.uniform(.7,1.1);pts=[];nn=[]
            for k in range(6):
                t=t0+ln*k/5;x,z=arch(t);z+=o*(1-.75*k/5)+(.0022*(1-t0)*k/5 if t0<.25 else 0);s,nv=surf(x,z);pts.append(s+nv*(.0008+.0010*math.sin(k/5*3)));nn.append(nv)
            w=.00085*(1-np.linspace(0,1,6)**2)+.00008;B.append((pts,w,w,nn))
        tubes('brow',B,br,5)
    return bvh
def build_head(p=P,n=2,**kw):
    v=sculpt(V0,p);keep=np.ones(len(FQ),bool);a,f=subd(v,FQ,n);z,_=subd(V0,FQ,n);return v,a,f,z
