"""real hair for the woman: tens of thousands of single hairs drawn as curves. A loose, low, practical bun, a fine irregular hairline, flyaways, soft brows and the down on her cheeks"""
from folk import *
from groom import Gr
def curves(name,L,m):
    """L: (points, thickness along the hair)"""
    c=bpy.data.hair_curves.new(name);c.add_curves([len(p) for p,_ in L]);P=np.concatenate([p for p,_ in L]).astype(np.float32);c.position_data.foreach_set('vector',P.ravel());a=c.attributes.new('radius','FLOAT','POINT');a.data.foreach_set('value',np.concatenate([w for _,w in L]).astype(np.float32));o=bpy.data.objects.new(name,c);bpy.context.scene.collection.objects.link(o);c.materials.append(m);return o
def strandmat(name,mel=.70,red=.42,var=.35,rough=.34):
    m=bpy.data.materials.new(name);m.use_nodes=True;t=m.node_tree;t.nodes.clear();h=t.nodes.new('ShaderNodeBsdfHairPrincipled');h.model='CHIANG';h.parametrization='MELANIN';o=t.nodes.new('ShaderNodeOutputMaterial');t.links.new(h.outputs[0],o.inputs[0])
    for k,v in(('Melanin',mel),('Melanin Redness',red),('Roughness',rough),('Radial Roughness',.45),('Random Color',var),('Random Roughness',.25),('IOR',1.47),('Coat',.0)):h.inputs[k].default_value=v
    i=t.nodes.new('ShaderNodeHairInfo');t.links.new(i.outputs['Random'],h.inputs['Random']);return m
# how high the hair begins, by how far back on the head: round over the brow, forward at the temple, a wisp before the ear, over the ear and down to the nape
LINE=lambda y,x:np.interp(y,[-.15,-.11,-.090,-.076,-.064,-.054,-.046,-.034,-.022,.012,.030,.045,.1],[1.558,1.552,1.538,1.516,1.493,1.475,1.468,1.472,1.489,1.487,1.452,1.398,1.386])+(1-ss(-.085,-.055,y))*(-.0035*np.exp(-(x/.018)**2)+.0025*np.exp(-((x-.045)/.020)**2))
def bun(B,m,n=52000,seed=5):
    from fine import fsof
    from body import nrm
    g=Gr(B,seed);rs=g.rs;f=B.f;fs=fsof(B);nv=nrm(B.a,f);z=B.z;ear=np.zeros(len(z),bool);ear[np.unique(f[fs==29])]=1
    wob=lambda q:.0030*np.sin(q[:,0]*150+q[:,2]*170+1)+.0020*np.sin(q[:,1]*390+q[:,0]*260)+.0010*np.sin(q[:,2]*610+q[:,0]*420)
    up=lambda q:q[:,2]-LINE(q[:,1],abs(q[:,0]))+wob(q)
    F=f[(up(z)[f].min(1)>-.012)&(z[f][...,2].min(1)>1.37)&(abs(z[f][...,0]).max(1)<.115)&~ear[f].any(1)]
    T=np.r_[F[:,[0,1,2]],F[:,[0,2,3]]];ar=np.linalg.norm(np.cross(B.a[T[:,1]]-B.a[T[:,0]],B.a[T[:,2]]-B.a[T[:,0]]),axis=1)
    def scatter(k):
        i=rs.choice(len(T),k,p=ar/ar.sum());u,v=rs.rand(2,k);s=u+v>1;u[s],v[s]=1-u[s],1-v[s];w=np.stack([1-u-v,u,v],1)[...,None];return (B.a[T[i]]*w).sum(1),(z[T[i]]*w).sum(1),(nv[T[i]]*w).sum(1)
    # the scalp is shaded a little, never painted on as a cap: it only shows between the hairs
    N=bpy.data.objects['body'];er=ear.astype(float);w=ss(.003,.034,up(z))*(z[:,2]>1.37)*(1-er);at=N.data.attributes['Col'];w=np.r_[w,np.zeros(max(0,len(at.data)-len(w)))]   # points added later lie on the fingers
    c_=np.zeros(len(at.data)*4,np.float32);at.data.foreach_get('color',c_);c_=c_.reshape(-1,4);c_[:,:3]+=(np.array(lin('#3b281b'))-c_[:,:3])*(.86*w)[:,None];at.data.foreach_set('color',c_.ravel())
    t0=g.rel((0,.088,1.430));bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in f]);h=bv.ray_cast(V((0,.6,t0[2])),V((0,-1,0)));c=np.array(h[0])+[.003,.004,0];kd=c-HR.SK;K=20;t=np.linspace(0,1,K);L=[]
    # guides: from the root back over the top of the ear and in to the knot, loose enough to stand off the head
    q,Z,NV=scatter(2600);e=up(Z);k=e>.004;q,Z,NV,e=q[k],Z[k],NV[k],e[k];G=[];R=[];I=[]
    for i in range(len(q)):
        x,y,hh=Z[i];sd=1 if x>rs.normal(.004,.0035) else -1;hi=float(np.clip((hh-1.50)/.09,0,1));fr=float(np.clip((.05-y)/.17,0,1));d0=q[i]-HR.SK;bk=float(ss(-.015,.060,y));md=g.d(((1-bk)*sd*(.094-.010*hi)+bk*float(np.clip(x*1.25,-.094,.094)),.012+.030*(1-fr)+.016*hi+bk*.075*(1-min(1,abs(x)/.075)),1.480+.052*hi));D=[d0,md*(.65*fr+.35)+d0*(.65*(1-fr)),kd+np.array([(sd*(1-bk)+bk*float(np.clip(x/.05,-1,1)))*.014,-.008,.012*(hi-.4)])]
        cl=.5*np.sin(hh*150+y*90+sd)+.5*np.sin(y*210-hh*70+x*50);H=[.0006,.0100+.0034*cl+.0075*hi+rs.uniform(-.0018,.0030),.0140+.0036*cl+.002*hi+rs.uniform(-.0020,.0030),.010+.006*rs.rand()];p=g.path(D,H,K)
        if p[:,2].min()<min(q[i][2],c[2])-.012:continue
        p[0]=q[i];wv=.0017*np.sin(t*rs.uniform(9,15)+cl*3+rs.uniform(0,1.5))*np.sin(t*math.pi);p[:,2]+=wv;G.append(p);R.append(q[i]);I.append(sd)
    G=np.array(G);R=np.array(R);I=np.array(I);from mathutils.kdtree import KDTree
    kt=KDTree(len(R));[kt.insert(V(r),i) for i,r in enumerate(R)];kt.balance()
    q,Z,NV=scatter(n);e=up(Z);dens=ss(-.0060,.022,e)**1.3;k=rs.rand(n)<.05*(e>-.0060)+.95*dens;q,Z,NV,e=q[k],Z[k],NV[k],e[k]
    for i in range(len(q)):
        j=kt.find(V(q[i]))[1];p=G[j].copy();o_=q[i]-p[0];s=1-.80*ss(.04,.42,t)*(1-.25*ss(.6,1,t));p+=o_*s[:,None]+NV[i]*(rs.uniform(-.0012,.0016)*np.sin(t*math.pi))[:,None]+rs.normal(0,.0005,3)*np.sin(t*math.pi*rs.uniform(1,2.4))[:,None];p[0]=q[i]-NV[i]*.0006
        full=ss(.002,.018,np.array([e[i]]))[0];r=.000034*rs.uniform(.75,1.25)*(.55+.45*full)
        if rs.rand()>full*.75+.25:   # young, short hairs along the edge
            m_=int(rs.randint(5,12));p=p[:m_];tt=np.linspace(0,1,m_);p=p+NV[i]*(tt**2*rs.uniform(.000,.004))[:,None]+rs.normal(0,.0022,3)*(tt**2)[:,None];w=r*.8*(1-tt**1.5)+3e-6
        else:w=r*np.interp(t,[0,.1,1],[.6,1,.9])
        L.append((p,w))
    # flyaways: single hairs that left the rest, over the crown, at the temples and at the nape
    ed=np.nonzero(e<.030)[0];an=np.arange(len(q));pick=np.r_[rs.choice(an,520),rs.choice(ed,420)]
    for i in pick:
        p=G[kt.find(V(q[i]))[1]].copy();a=int(rs.randint(8,K));p=p[:a];tt=np.linspace(0,1,a);d=(p-HR.SK);d/=np.linalg.norm(d,axis=1)[:,None];p=p+(q[i]-p[0])+d*(np.sin(tt*rs.uniform(1.2,3.0))*rs.uniform(.002,.009))[:,None]+rs.normal(0,.0050,3)*(tt**2)[:,None]+[0,0,-.004]*(tt**3)[:,None];L.append((p,.000031*(1-.7*tt**2)))
    # a few thin locks that slipped out: before each ear and at the nape
    for sd,b,ln,nn in((1,(.0775,-.074,1.502),.100,150),(-1,(.0775,-.070,1.500),.074,100),(1,(.030,.062,1.392),.045,70),(-1,(.036,.058,1.392),.055,60)):
        b=g.rel((sd*b[0],b[1],b[2]));face_=b[1]<HR.SK[1]
        if not face_:b=np.array(bv.ray_cast(V((b[0],.6,b[2]+.004)),V((0,-1,0)))[0])
        for _ in range(nn):
            tt=np.linspace(0,1,16);l_=ln*rs.uniform(.55,1.1);o_=rs.normal(0,.0016,3);cv=np.sin(tt*4.2+rs.normal(0,.25));p=b+o_*(1+.9*tt[:,None])+np.c_[sd*(.005*np.sin(tt*2.6)+.0016*cv),(.004 if face_ else .004)*tt+.0030*cv*tt,-l_*tt]
            p=np.array([g.S.off(k_,(.0015+.0100*math.sin(min(1,a_/7)*math.pi/2)*(1-.45*a_/15) if face_ else .0022)+.0018*rs.rand()) if a_>0 else k_ for a_,k_ in enumerate(p)]);L.append((sm(p,2),.000032*(1-.75*tt**2)*(ss(-.05,.40,tt) if face_ else 1)))
    # the knot: a rope of hair wound loosely round itself, uneven hanks, ends that stick out
    A=.0215*g.k/.79
    for h_ in range(13):
        a0=rs.uniform(0,6.28);sp=rs.uniform(3.8,6.6);ph=rs.uniform(0,6.28);rr=rs.uniform(.0085,.0125);off=rs.normal(0,.0030,3);tl=rs.normal(0,.34,2);A_=A*(1.02 if h_<8 else rs.uniform(.30,.62));off[1]+=(h_>7)*.004;M=int(rs.randint(1100,1700))
        for _ in range(M):
            tt=np.linspace(0,1,30);T_=tt*sp;a=a0+T_+rs.normal(0,.10);b_=ph+T_*.75+rs.normal(0,.35);u=rs.rand()**.5;r_=rr*u;dx=A_+r_*np.cos(b_)+.0018*np.sin(T_*2+h_);P=np.c_[np.cos(a)*dx,.013+r_*1.25*np.sin(b_)+.0025*np.sin(T_*1.3+h_),np.sin(a)*dx*.92];P[:,1]+=P[:,0]*tl[0]+P[:,2]*tl[1];L.append((c+off+P+rs.normal(0,.0004,3),.000034*np.interp(tt,[0,.05,.93,1],[.3,1,1,.2])))
    for _ in range(170):
        a=rs.uniform(0,6.28);tt=np.linspace(0,1,14);l_=rs.uniform(.012,.040);d=np.array([math.cos(a),rs.uniform(-.1,.7),math.sin(a)]);tn=np.array([-math.sin(a),0,math.cos(a)]);L.append((c+[0,.014,0]+d*(A+.006+l_*.45*tt[:,None])+tn*(l_*np.sin(tt*1.6))[:,None]+[0,0,-.010]*(tt**2)[:,None],.000028*(1-.8*tt**2)))
    print('>> hairs',len(L),flush=True);return curves('hair_bun',L,m)
def crop(B,m,n=95000,seed=5,top=.026,side=.014):
    """a man's short hair: single hairs from his own scalp, forward over the top, down the sides and from the crown to the nape, thinner and shorter towards a broken hairline"""
    from fine import fsof
    from body import nrm
    import folk;A=np.array
    from mathutils.kdtree import KDTree
    rs=np.random.RandomState(seed);f=B.f;fs=fsof(B);nv=nrm(B.a,f);z=B.z;ear=np.zeros(len(z),bool);ear[np.unique(f[fs==29])]=1
    wob=lambda q:.0026*np.sin(q[:,0]*150+q[:,2]*170+1)+.0018*np.sin(q[:,1]*390+q[:,0]*260)+.0010*np.sin(q[:,2]*610+q[:,0]*420)
    up=lambda q:q[:,2]-folk.ML(q[:,1],abs(q[:,0]))+wob(q)
    F=f[(up(z)[f].min(1)>-.012)&(z[f][...,2].min(1)>1.37)&~ear[f].any(1)];T=np.r_[F[:,[0,1,2]],F[:,[0,2,3]]];ar=np.linalg.norm(np.cross(B.a[T[:,1]]-B.a[T[:,0]],B.a[T[:,2]]-B.a[T[:,0]]),axis=1)
    i=rs.choice(len(T),n,p=ar/ar.sum());u,v=rs.rand(2,n);s=u+v>1;u[s],v[s]=1-u[s],1-v[s];w=np.stack([1-u-v,u,v],1)[...,None];x0,c,nn=[(q[T[i]]*w).sum(1) for q in(B.a,z,nv)]
    e=up(c);k=rs.rand(n)<.12*ss(-.008,-.003,e)+.88*ss(-.003,.017,e);x0,c,nn,e=x0[k],c[k],nn[k],e[k];n=len(e);nn/=np.linalg.norm(nn,axis=1)[:,None]
    high=ss(1.525,1.585,c[:,2]);crown=A([.006,.062,1.600]);r=c-crown;r/=np.linalg.norm(r,axis=1)[:,None]+1e-9   # the whorl: all hair leaves it, turning a little
    turn_=np.cross(A([0,.5,.86]),r);fl=r+.45*turn_*np.exp(-(np.linalg.norm(c-crown,axis=1)/.035)**2)[:,None]
    sd=ss(.045,.068,abs(c[:,0]))*(1-high);fl=fl*(1-sd)[:,None]+A([0,.35,-1.])*sd[:,None]
    fl+=.10*np.c_[np.sin(c[:,1]*95+c[:,2]*60),np.sin(c[:,0]*110+c[:,2]*70),np.sin(c[:,0]*80+c[:,1]*75)]+rs.normal(0,.13,(n,3))*(1+5*np.exp(-(np.linalg.norm(c-crown,axis=1)/.016)**2))[:,None];g=fl-(fl*nn).sum(1)[:,None]*nn;g/=np.linalg.norm(g,axis=1)[:,None]+1e-9
    ln=(side+(top-side)*high)*(.30+.70*ss(-.002,.030,e))*rs.uniform(.55,1.12,n);t=np.linspace(0,1,7);lay=rs.rand(n)**1.3;a=ln[:,None]*t
    P=x0[:,None]+g[:,None]*(a*.97)[...,None]+nn[:,None]*(-.0006+(.10+.28*lay)[:,None]*a*(1-.45*t)+.0012*lay[:,None]*np.sin(t*2.2)-a**2/(2*.088))[...,None]
    # loose locks: neighbours lean towards one another at their tips, each by its own amount
    mid=rs.choice(n,1500,replace=False);kd=KDTree(1500);[kd.insert(P[j,-1],q) for q,j in enumerate(mid)];kd.balance();q=np.array([kd.find(p)[1] for p in P[:,-1]]);d=P[mid[q],-1]-P[:,-1];d*=(rs.uniform(.05,.55,n)*(np.linalg.norm(d,axis=1)<.009))[:,None];P+=d[:,None]*(t**1.8)[None,:,None]
    W=(rs.uniform(.000038,.000062,n)*(.72+.28*ss(0,.02,e)))[:,None]*np.interp(t,[0,.7,1],[1,.85,.25]);return curves('crop',list(zip(P,W)),m)
def brows(B,m,seed=6):
    """every brow hair on its own: upright and thin at the inner end, lying outward along the arch, few and fine at the tail"""
    rs=np.random.RandomState(seed);bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);L=[];e=B.e;K=B.R/.01236;bs=getattr(B,'calm',0.);bh=getattr(B,'browthin',1.);en=1-bh;so=getattr(B,'browsoft',0);bc=getattr(B,'browclose',0.);ar=getattr(B,'browarch',0.)/K;TA=np.linspace(0,1,41);HA=1.25*np.exp(-((TA-.60)/.27)**2)-.55*(1-ss(0,.45,TA))-.35*ss(.70,1.,TA)   # browarch: the inner end lower, a soft peak past the middle, the tail falling
    sl=lambda T:ar*np.interp(np.clip(T,0,1),TA,np.gradient(HA,TA))/.0395   # bh: how thick; the inner end then thins out hair by hair
    for sd in(-1,1):
        x0,x1=.0125*K,.0520*K;mid=lambda T:e[2]+K*(.0172+.0056*np.sin(np.clip(T,0,1)*math.pi*.74)-.0030*T+ar*(np.interp(np.clip(T,0,1),TA,HA)));hw=lambda T:K*(.0034*ss(-.10,.25,T)*(1-.80*ss(.45,1.03,T))+.0004);j=rs.uniform(-.0006,.0006,3)
        for _ in range(int(430*(1+.9*en)*(1+bc/.030))):
            T=rs.beta(1.35,1.25);o=np.clip(rs.normal(0,.55),-1.5,1.5);den=ss(-.02-.05*bs,.22-.11*bs,T)*(1-.35*ss(.7,1.,T))*(1 if bh==1 else .10+.90*ss(.02,.34,T+.05*o))
            if rs.rand()>.18*(1 if bh==1 else ss(0,.3,T))+.82*den:continue
            if so and rs.rand()>.12+.88*ss(-.02,.42,T+.10*o):continue   # the inner end thins out into single fine hairs
            x=x0+(x1-x0)*T+getattr(B,'apart',0.)-getattr(B,'browin',0.)-bc*np.clip(1-T/.80,0,1)**1.35;z=mid(T)-getattr(B,'browdown',0.)+bh*hw(T)*o*(1+.35*en/.15*(1-ss(0,.25,T)) if bh<1 else 1)+j[0];a=np.interp(T,[0,.12,.35,.7,1],[1.35,1.0,.50,.12,-.30])+np.arctan(sl(T))*ss(.05,.35,T)-.42*o*ss(.12,.4,T)+rs.normal(0,.14);l=K*(1-.18*so)*rs.uniform(.0050,.0085)*np.interp(T,[0,.2,.7,1],[.65,1,.9,.62]);t=np.linspace(0,1,7);a_=a-.45*t*(1-.5*T);dx=np.cumsum(np.r_[0,np.cos(a_[1:])])*l/6;dz=np.cumsum(np.r_[0,np.sin(a_[1:])])*l/6;P=[]
            for k in range(7):
                h=bv.ray_cast(V((sd*(x+dx[k]),-1.,z+dz[k])),V((0,1,0)))
                if h[0] is None:break
                P.append(np.array(h[0])+np.array(h[1])*(-.0002+.0011*math.sin(t[k]*2.4)))
            if len(P)==7:L.append((np.array(P),.000040*rs.uniform(.7,1.2)*(.6+.4*den)*(1 if bh==1 else .52+.48*ss(0,.32,T))*(1-.30*so*(1-ss(.05,.45,T)))*(1-.85*t**1.6)))
    q_=np.sort([p[0][:,0].mean() for p in L if p[0][0,0]>0]);print('>> between the brows, mm: first hairs',round(q_[int(len(q_)*.02)]*2000,1),'full brow',round(q_[int(len(q_)*.12)]*2000,1))
    return curves('brow_hair',L,m)   # browclose: how far the inner ends reach in; the tails stay
def down(B,m,n=9000,seed=3):
    """the pale down on cheeks, jaw and upper lip, seen only where the light comes from behind"""
    from body import nrm
    rs=np.random.RandomState(seed);z=B.z;nv=nrm(B.a,B.f);x=abs(z[:,0]);r=np.linalg.norm(np.c_[abs(B.a[:,0]),B.a[:,1:]]-B.e,axis=1)/B.R;ok=np.nonzero((z[:,1]<-.02)&(z[:,2]>1.335)&(z[:,2]<1.45)&(x>.018)&(x<.10)&(r>1.9))[0];L=[]
    for i in rs.choice(ok,n):
        d=np.array([np.sign(z[i,0])*.25,.35,-.9])+rs.normal(0,.18,3);d-=nv[i]*(d@nv[i]);t=np.linspace(0,1,4)[:,None];p=B.a[i]+rs.normal(0,.0004,3);p=p-nv[i]*.0002+(d*t+nv[i]*(.55*t-.25*t*t))*rs.uniform(.0010,.0022);L.append((p,.0000075*(1-.8*t[:,0])))
    return curves('down',L,m)
