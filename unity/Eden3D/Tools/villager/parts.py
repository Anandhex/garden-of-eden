from wear import *
def bootfoot(B,m,sole,over=None,laces=None):
    """a real boot shape: the foot swollen, melted together and smoothed, so no toes show"""
    c,a,f,n=B.c1,B.a1,B.f1,B.n1;top=.150;k=np.isin(B.fs1,[257,288]+list(range(316,323)))&(c[f][:,:,2].min(1)<top)
    for sd in(-1,1):
        F=f[k&(c[f][:,:,0].mean(1)*sd>0)];u=np.unique(F);r=np.full(len(a),-1);r[u]=np.arange(len(u));toe=1-ss(-.13,-.08,c[u,1]);p=a[u]+n[u]*(.0085+.004*toe)[:,None];p[:,2]=np.maximum(p[:,2],.004);t=obj('bt',p,r[F],m)
        bm=bmesh.new();bm.from_mesh(t.data);es=[e for e in bm.edges if e.is_boundary];bmesh.ops.holes_fill(bm,edges=es);bm.to_mesh(t.data);bm.free()
        q=t.modifiers.new('r','REMESH');q.mode='VOXEL';q.voxel_size=.0055;q.use_smooth_shade=True;q=t.modifiers.new('s','SMOOTH');q.iterations=16;q.factor=.6;dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(t.evaluated_get(dg));t.modifiers.clear();t.data=me;me.materials.clear();me.materials.append(m)
        P=np.array([v.co[:] for v in me.vertices]);y0=P[:,1].min();P[:,2]=np.where(P[:,2]<.030,np.maximum(P[:,2],.012),P[:,2]);tt=1-ss(y0,y0+.07,P[:,1]);P[:,2]+=.010*tt*ss(.02,.045,P[:,2]);cr=np.exp(-((P[:,1]-(y0+.085))/.018)**2)*ss(.03,.05,P[:,2]);P[:,2]-=.0022*cr*np.sin((P[:,1]-y0)*520);P[:,1]*=1.0;me.vertices.foreach_set('co',P.ravel());me.update();t.modifiers.new('s','SUBSURF').render_levels=1
        g=P[P[:,2]<.04][:,:2];ce=(g.max(0)+g.min(0))/2;A=np.arange(72)/72*2*math.pi;R=wsm(np.array([((g-ce)@np.array([math.cos(x),math.sin(x)])).max() for x in A]),2);dR=np.gradient(np.r_[R[-1],R,R[0]])[1:-1]/(2*math.pi/72);ol=ce+np.c_[R*np.cos(A)-dR*np.sin(A),R*np.sin(A)+dR*np.cos(A)];nn=np.c_[np.cos(A),np.sin(A)]
        grid('sole',np.array([np.c_[ce+(ol-ce)*.02,np.full(72,-.004)]]+[np.c_[ol+nn*o_,np.full(72,h)] for o_,h in((-.004,-.004),(.003,-.003),(.0055,.002),(.0055,.012),(.003,.016),(-.004,.017))]),sole,True,0,2)
        ring(np.c_[ol+nn*.0032,np.full(72,.0185)],np.c_[nn,0*A],sole,'welt',.0022)
        # a strap over the instep, one round the ankle
        b=BVHTree.FromPolygons([V(x) for x in P],[tuple(p.vertices) for p in me.polygons])
        for yy,zc,tl in((y0+.115,.02,.55),):
            q=[];N=[]
            for ang in np.linspace(-1.5,1.5,23):
                d=V((math.sin(ang),0,math.cos(ang)));h=b.ray_cast(V((ce[0],yy,.022))+d*.2,-d)
                if h[0]:q.append(np.array(h[0])+np.array(h[1])*.002+[0,abs(ang)*.012,0]);N.append(np.array(h[1]))
            tubes('instep',[(np.array(q),np.full(len(q),.0095),np.full(len(q),.0024),np.array(N))],over or m,8).modifiers.new('s','SUBSURF').render_levels=1
def bootleg(B,m,cuff,top=.40,fold=.075,over=None,wob=.0035,flare=.010):
    for sd in(-1,1):
        L=Limb(B,'leg',sd,over);T=np.linspace(-top,-.085,15);prof=[(t,.0085+flare*ss(-.15,min(-top,-.151),t)+.0025*math.sin(i*2.3)*(t>-.24)) for i,t in enumerate(T)];G=L.loft(prof,56,wob,3+sd);grid('bootleg',G,m,True,.003,2)
        pr=[(-top+.010,.012+flare),(-top-.004,.013+flare),(-top-.007,.018+flare),(-top+.004,.0225+flare),(-top+fold*.5,.0235+flare),(-top+fold,.0255+flare),(-top+fold+.003,.021+flare),(-top+fold-.006,.017+flare)];G=L.loft(pr,56,.0022,9+sd)
        A=np.arange(56)/56*2*math.pi;G[4:,:,2]-=(.012*np.cos(A*1+.0)**4)[None]*np.array([.5,1,1,1])[:,None];grid('bootcuff',G,cuff,True,0,2)
def ankle(B,m,mm):straps(B,(-.112,),m,mm,None,.0125,.0125)
def straps(B,ts,m,mm,over=None,hw=.008,off=.013,kind='leg',sides=(-1,1),ang=1.35):
    for sd in sides:
        L=Limb(B,kind,sd,over)
        for t in ts:
            o=off(t) if callable(off) else off;G=L.loft([(t-hw,o),(t,o+.0012),(t+hw,o)],56,0);grid('strapring',G,m,True,.0028,1);j=int((ang*sd%(2*math.pi))/(2*math.pi)*56)%56;c,d,x,y=L.at(t);n=G[1,j]-c;n-=n@d*d;n/=np.linalg.norm(n);buckle(G[1,j]+n*.0045,n,np.cross(d,n),hw*.95,hw*1.45,mm,.0017)
def bracer(B,m,edge,mm,s0=.262,s1=.372,sides=(-1,1),plate=None):
    for sd in sides:
        L=Limb(B,'arm',sd);T=np.linspace(s0,s1,9);pr=[(t,.0055+.0035*abs((t-s0)/(s1-s0)*2-1)**3+.002*(1-(t-s0)/(s1-s0))) for t in T];G=L.loft(pr,52);grid('bracer',G,m,True,.0032,2)
        for e in(0,-1):c=L.at(T[e])[0];n=G[e]-c;n/=np.linalg.norm(n,axis=1)[:,None];ring(G[e]+n*.0022,n,edge,'braceredge',.0030)
        if plate is not None:
            A0=.9*sd;PG=L.loft([(t,.0115+.004*(1-((t-s0)/(s1-s0)*2-1)**2)) for t in np.linspace(s0+.006,s1-.008,9)],15,arc=(A0+1.15+.35,A0+3.0+.3) if sd>0 else (A0-3.0-.3,A0-1.15-.35));W=np.linspace(-1,1,15);sh=np.linspace(-1,1,9);keep=PG.copy();cn=PG.mean(1,keepdims=True);PG=cn+(PG-cn)*(1-.30*np.maximum(0,sh)[:,None,None]**2-.10*np.maximum(0,-sh)[:,None,None]**2);grid('plate',PG,plate,False,.0035,2);c,d,x,y=L.at(.5*(s0+s1));bd=np.r_[PG[0],PG[1:-1,-1],PG[-1][::-1],PG[1:-1,0][::-1]];n=bd-c;n-=(n@d)[:,None]*d;n/=np.linalg.norm(n,axis=1)[:,None];ring(bd+n*.0030,n,edge if edge!=m else plate,'plateedge',.0024)
            rivets(PG[[1,1,-2,-2],[2,-3,3,-4]]+n.mean(0)*.0,(PG[[1,1,-2,-2],[2,-3,3,-4]]-c),mm,.0030)
        else:straps(B,(s0+.028,s1-.028),edge,mm,None,.0065,.0088,'arm',(sd,),2.2)
def tunicskirt(B,W,m,edge,z0=.965,z1=.70,slit=(1.25,1.9),fl=.055,seed=1,front=(-1.2,1.2),drop=0,rag=.006,name='tunicskirt',lift=.012):
    """front and back panels that hang from the belt, open at the sides"""
    out=[]
    for ce,(a0,a1) in((0,front),(math.pi,(math.pi-1.25,math.pi+1.25))):
        if a0 is None:continue
        k,n=61,24;A=np.linspace(a0,a1,k);G=np.zeros((n,k,3));rs=np.random.RandomState(seed+int(ce));w=sm(rs.normal(0,1,k),6);prev=np.zeros(k);ph=rs.uniform(0,6)
        for i in range(n):
            t=i/(n-1);b=z0+(z1-z0)*t-drop*t*np.sin((A-a0)/(a1-a0)*math.pi)**2*0-drop*t*((A-a0)/(a1-a0)-.5);b=b+(t**6)*w*rag*1.5;zz=B.zm(b);r=np.array([W.r(a,z) for a,z in zip(A,zz)]);r=np.maximum(sm(r,6),prev+.0008*(i>0));prev=r.copy();fold=(.006+.014*t)*(np.sin((A-ce)*8+ph+1.2*t)+.45*np.sin((A-ce)*17+ph*2))*ss(.02,.35,t)*.8;q=r+lift*(.35+.65*ss(0,.12,t))+fl*t**1.3*.55+fold;G[i]=np.c_[np.sin(A)*q,-.01-np.cos(A)*q,zz]
        G[1:-1]=(G[:-2]+2*G[1:-1]+G[2:])/4;grid(name,G,m,False,.0032,2);bd=np.r_[G[:,0],G[-1,1:-1],G[:,-1][::-1]];nn=bd-[0,-.01,0];nn[:,2]=0;nn/=np.linalg.norm(nn,axis=1)[:,None]
        if edge:tubes(name+'hem',[(bd+nn*.0016,np.full(len(bd),.0042),np.full(len(bd),.0030),nn)],edge,8).modifiers.new('s','SUBSURF').render_levels=1
        out.append(G)
    return out
def skirt(B,W,m,edge=None,z0=.965,z1=.20,fl=.15,seed=1,folds=17,lift=.010,name='skirt',grow=1):
    k,n=200,40;A=np.arange(k)/k*2*math.pi;G=np.zeros((n,k,3));rs=np.random.RandomState(seed);prev=np.zeros(k);jit=wsm(rs.normal(0,1,k),8);jit/=abs(jit).max();am=1+.6*wsm(rs.normal(0,1,k),6)
    for i in range(n):
        t=i/(n-1);z=B.zm(z0+(z1-z0)*t);r=wsm(np.array([W.r(a,z) for a in A]),7);r=np.maximum(r,prev+.0006*(i>0));prev=r.copy();h=(.0025+.019*t**.8*grow)*am;ph=folds*(A+.10*jit)+.8*t*jit*3;f=h*(np.sin(ph)+.25*np.sin(2*ph+1));q=r+lift*(.3+.7*ss(0,.08,t))+fl*t**1.15+f+h*.6;G[i]=np.c_[np.sin(A)*q,-.01-np.cos(A)*q*(1-.10*t),np.full(k,z)+.004*np.sin(ph)*t]
    grid(name,G,m,True,.003,2)
    if edge:
        for i,w_ in((-1,.006),(-5,.0035)):nn=np.c_[np.sin(A),-np.cos(A),0*A];ring(G[i]+nn*.002,nn,edge,'skirthem',w_,.4)
    return G
def apron(G,m,edge,lo=.80,half=.62,off=.007,z0=.02,shape=0):
    """a cloth laid over the front of a skirt"""
    n,k=G.shape[:2];A=np.arange(k)/k*2*math.pi;S=wsm(G.transpose(2,0,1),6).transpose(1,2,0);U=np.linspace(-half,half,41);T=np.linspace(z0,lo,34);P=np.zeros((34,41,3))
    for i,t in enumerate(T):
        for j,u in enumerate(U):
            tt=t if not shape else z0+(t-z0)*(1-shape*(abs(u)/half)**3);a=((u*(1-.10*t))%(2*math.pi))/(2*math.pi)*k;x=tt*(n-1);i0=int(min(x,n-2));j0=int(a)%k;fx=x-i0;fa=a-int(a);q=(S[i0,j0]*(1-fa)+S[i0,(j0+1)%k]*fa)*(1-fx)+(S[i0+1,j0]*(1-fa)+S[i0+1,(j0+1)%k]*fa)*fx;o=q-[0,-.01,q[2]];o/=np.linalg.norm(o);P[i,j]=q+o*(off+.012*t)
    grid('apron',P,m,False,.003,2);bd=np.r_[P[:,0],P[-1,1:-1],P[:,-1][::-1]];nn=bd-[0,-.01,0];nn[:,2]=0;nn/=np.linalg.norm(nn,axis=1)[:,None];tubes('apronedge',[(bd+nn*.002,np.full(len(bd),.0045),np.full(len(bd),.0026),nn)],edge,8).modifiers.new('s','SUBSURF').render_levels=1;return P
def bib(B,m,edge,mm,off=.013,top=1.215,w=.075):
    """the chest of a work apron, with straps over the shoulders"""
    fld=lambda c:smin(smin(top-c[:,2],c[:,2]-.94),np.where(c[:,1]<.0,w+.25*np.maximum(1.10-c[:,2],0)-abs(c[:,0]),-.05),.006);P=cut(B,[259,260,6,258,46],fld,off,relax=10);build(P,'bib',m,.004,2);trim(P,'bibedge',edge,.0032,1.2,.004)
    return P
def bibstraps(B,W,edge,mm,off=.008):
    ts=W.t
    for sd in(-1,1):
        q=[];N=[]
        for y,z in zip(np.r_[np.linspace(-.115,.075,20),np.linspace(.085,.095,14)],np.r_[1.205+.085*np.sin(np.linspace(0,math.pi*.80,20)+.02),np.linspace(1.235,.965,14)]):
            x=sd*((.062+.012*math.sin((y+.115)/.21*math.pi)) if z>1.24 or y<0 else .062-.045*(1.24-z)/.28);p0=V(B.c2b([x,y,z]));hs=[t.find_nearest(p0,.06) for t in ts];hs=[h for h in hs if h[0]];h=max(hs,key=lambda h:(h[0]-p0).dot(hs[0][1]));q.append(np.array(h[0])+np.array(h[1])*off);N.append(np.array(h[1]))
        N=list(sm(np.array(N),6))
        tubes('bibstrap',[(sm(np.array(q),5),np.full(34,.011),np.full(34,.0024),np.array(N))],edge,8).modifiers.new('s','SUBSURF').render_levels=1;rivets([q[1]],[N[1]],mm,.0055)
def glove(B,m,edge,s0=.30,sides=(-1,1),cuff=1):
    fl=lambda c:arm_s(c)-(s0 if not cuff else .345)
    for sd in sides:
        P=cut(B,[262,263]+[int(q) for q in np.unique(FS) if q not in(259,260,6,263,262,258,46,256,257,288,29) and CV[np.unique(FQ[FS==q])][:,2].mean()<.95 and abs(CV[np.unique(FQ[FS==q])][:,0]).mean()>.25],lambda c:np.where(c[:,0]*sd>0,fl(c),-.05),.0032);build(P,'glove',m,0,2)
        if cuff:
            L=Limb(B,'arm',sd);G=L.loft([(t,.0055+.013*ss(.37,s0,t)) for t in np.linspace(.374,s0,8)],52);grid('glovecuff',G,m,True,.003,2);c=L.at(s0)[0];n=G[-1]-c;n/=np.linalg.norm(n,axis=1)[:,None];ring(G[-1]+n*.0015,n,edge,'gloveedge',.0028)
def cowl(B,m,W=None,big=1.0,seed=2,vpt=.030):
    """a wide scarf lying in folds round the neck"""
    k,n=112,34;A=np.arange(k)/k*2*math.pi;c0=B.c1;G=np.zeros((n,k,3));ce=B.a1[(abs(c0[:,2]-1.30)<.008)&(abs(c0[:,0])<.07)].mean(0);rs=np.random.RandomState(seed);b=W or Waist(B);sh=1.12 if B.m else 1.0
    f=np.maximum(np.cos(A),0);bk=np.maximum(-np.cos(A),0);si=abs(np.sin(A))
    for i in range(n):
        u=i/(n-1);r=(.066+.066*u*big)*sh;rx=r*(1+.20*si*u);z=1.322-.012*f-(.036+.055*f**2*1.0+.012*bk+.012*si)*u**1.35*big-vpt*f**6*u;q=np.array([b.r(a,B.zm(zz)) if zz<1.26 else 0 for a,zz in zip(A,z)]);fd=2*math.pi*(2.7*u+.42*np.sin(A*1+.6)+.22*np.sin(2*A+seed));bump=.0125*np.maximum(np.sin(fd),-.55)*ss(0,.10,u)*(1-ss(.90,1,u))+.013*math.sin(min(1,u*1.05)*math.pi)**.6
        q=wsm(q,4);rr=np.maximum(rx,0*q);G[i]=np.c_[np.sin(A)*rr,ce[1]-np.cos(A)*rr*.92,B.zm(z)+0*A];Nn=np.c_[np.sin(A)*(.45+.4*u),-np.cos(A)*(.45+.4*u),np.full(k,.75-.45*u)];Nn/=np.linalg.norm(Nn,axis=1)[:,None];G[i]+=Nn*bump[:,None]
    # keep it outside the body and shirt
    ts=(W.t if W else [B.bvh])
    for i in range(n):
        for j in range(k):
            p=V(G[i,j])
            for t in ts:
                h=t.find_nearest(p,.06)
                if h[0]:
                    e=(p-h[0]).dot(h[1]);g=.006+.009*(i/(n-1))
                    if e<g:p=p+h[1]*(g-e)
            G[i,j]=p
    for _ in range(2):G[1:-1]=(G[:-2]+3*G[1:-1]+G[2:])/5;G=(np.roll(G,1,1)+3*G+np.roll(G,-1,1))/5
    grid('cowl',G,m,True,.0045,2);return G
def vest(B,m,edge,mm,arm=.012,bottom=.955,neckv=.115,gap=.016,off=.011,closed=False,seams=True):
    nk=lambda c:(1.243+.36*(c[:,1]+.03)+.25*abs(c[:,0])-np.where(c[:,1]<0,neckv*np.clip(1-abs(c[:,0])/.060,0,1)**1.0,0))-c[:,2]
    fld=lambda c:smin(smin(smin(nk(c),sleeve(c,arm)),c[:,2]-bottom),np.where((c[:,1]<.0)&(not closed),abs(c[:,0])-gap,.05),.006)
    P=cut(B,[259,260,6,263,262,258,46],fld,off,relax=6);build(P,'vest',m,.0042,2);trim(P,'vestedge',edge,.0034,1.15,.0042);return P
def cover(P,Q,gap=.006):
    """tuck cloth P under piece Q"""
    b=BVHTree.FromPolygons([V(x) for x in Q.p],[tuple(map(int,x)) for x in Q.F])
    for i,x in enumerate(P.p):
        h=b.find_nearest(V(x),.05)
        if h[0]:
            e=(V(x)-h[0]).dot(h[1]);side=(V(x)-h[0]-h[1]*e).length
            if side<.009 and e>-gap:P.p[i]=np.array(V(x)-h[1]*(e+gap))
def loftpiece(G):
    P=Piece();n,k=G.shape[:2];P.p=G.reshape(-1,3);P.F=np.array([(i*k+j,i*k+(j+1)%k,(i+1)*k+(j+1)%k,(i+1)*k+j) for i in range(n-1) for j in range(k)]);return P
def baldric(B,W,m,mm,hw=.014,z0=1.275,z1=.985,off=.006,sd=1,under=None):
    """a strap from one shoulder to the other hip"""
    k=120;A=np.arange(k)/k*2*math.pi;u=(1-np.sin(A)*sd)/2;P=[];N=[]
    ce=np.array([0,-.005,B.zm(1.13)]);tilt=(B.zm(z0)-B.zm(z1))/2;hx=.115*(1.25 if B.m else 1)
    d1=np.array([sd*hx*.78,0,tilt*1.02]);d1/=np.linalg.norm(d1);d2=np.array([0,-1.,0]);ax=np.cross(d1,d2)
    for a in A:
        d=V(d1*math.sin(a)+d2*math.cos(a));best=0
        for i,t in enumerate(W.t):
            h=t.ray_cast(V(ce),d,.27);
            if h[0]:best=max(best,h[3])
        P.append(best or .15);N.append(np.array(d))
    r=np.max([np.roll(P,j) for j in range(-3,4)],0);r=wsm(r,5)+off;N=np.array(N);hi=ss(B.zm(under)-.02,B.zm(under)+.01,(ce+N*r[:,None])[:,2]) if under else 0*r;r=r-hi*.009;C=ce+N*r[:,None];G=np.array([C-ax*hw,C+N*.001,C+ax*hw]);grid('baldric',G,m,True,.004,2);j=9;buckle(C[j]+N[j]*.0075,N[j],np.cross(ax,N[j]),hw*.95,hw*1.35,mm,.0024);idx=np.arange(20,k,9);idx=idx[hi[idx]<.05];rivets(C[idx]+N[idx]*.0048,N[idx],mm,.0028);return C,N,ax
def pauldron(B,m,edge,mm,sd=1,n=3,over=None):
    """leather plates stepped down the shoulder"""
    L=Limb(B,'arm',sd,over)
    for i in range(n):
        s0=-.012+.038*i;s1=s0+.056;K=23;arc=(-1.45,1.45);c0=math.pi/2;T=np.linspace(s0,s1,8);G=[]
        for j,t in enumerate(T):
            u=j/7;tt=max(t,.012);A=np.linspace(math.pi-1.35,math.pi+1.35,K);c,d,x,y=L.at(tt);r=L.rad(tt,A,4)+.016+.0055*(n-1-i)+.006*math.sin(u*math.pi*.6)+.004*u;v=(np.linspace(-1,1,K));up=np.array([0,0,1.])
            # angle measured from the top of the arm
            e=up-up@d*d;e/=np.linalg.norm(e);f=np.cross(d,e);AA=np.linspace(-1.45,1.45,K);base=c+(t-tt)*d
            rr=[]
            for q in AA:
                w=e*math.cos(q)+f*math.sin(q);h=L.b.ray_cast(V(c),V(w),.14);rr.append(h[3] if h[0] else .05)
            rr=sm(np.array(rr),5)+.014+.0055*(n-1-i)+.007*math.sin(u*math.pi*.55);G.append(base+(np.cos(AA)*rr)[:,None]*e+(np.sin(AA)*rr)[:,None]*f+d*(.010*u*(1-v**2)*1.2)[:,None]) if 0 else G.append(base+(np.cos(AA)*rr)[:,None]*e+(np.sin(AA)*rr)[:,None]*f+np.outer(.012*u*(1-v**2),d))
        G=np.array(G);grid('pauldron',G,m,False,.0042,2);c=L.at(max(s1,.02))[0];bd=np.r_[G[:,0],G[-1,1:-1],G[:,-1][::-1]];nn=bd-c;nn/=np.linalg.norm(nn,axis=1)[:,None];tubes('pauldronedge',[(bd+nn*.0042,np.full(len(bd),.0030),np.full(len(bd),.0026),nn)],edge,8).modifiers.new('s','SUBSURF').render_levels=1;rivets(G[-2,[2,6,-7,-3]]+nn.mean(0)*.003,G[-2,[2,6,-7,-3]]-c,mm,.0036)
def torn(q):return q
