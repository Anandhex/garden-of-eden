"""the old orc's clothes; run from stand.py"""
def press(P,N,hw,deep=.006,closed=True):
    """a tight strap sinks into the flesh, which swells a little beside it"""
    P=np.asarray(P);Q=np.r_[P,P[:1]] if closed else P;kt=mathutils.kdtree.KDTree(len(Q)*4);L=np.concatenate([Q[:-1]+(Q[1:]-Q[:-1])*t for t in(0,.25,.5,.75)]);kt=mathutils.kdtree.KDTree(len(L));[kt.insert(V(p),i) for i,p in enumerate(L)];kt.balance()
    from body import nrm
    for v_,f_ in(('a','f'),('a1','f1')):
        p=getattr(B,v_);n=nrm(p,getattr(B,f_));lo,hi=L.min(0)-.05,L.max(0)+.05;ix=np.nonzero(((p>lo)&(p<hi)).all(1))[0];d=np.array([kt.find(V(p[i]))[2] for i in ix]);m=d<.05;ix,d=ix[m],d[m];p=p.copy();p[ix]+=n[ix]*(-deep*(1-ss(hw*.75,hw*1.25,d))+.45*deep*np.exp(-((d-hw*1.75)/(hw*.55))**2))[:,None];setattr(B,v_,p)
    B.n1=nrm(B.a1,B.f1);B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1])
def gone(*names):[bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name.split('.')[0] in names]
BZ=.968;C,N,_=baldric(B,Waist(B),strapm,iron,.0200,sd=1,off=.0);gone('baldric','buckle','rivet');press(C,N,.0200,.0075)
P,N=beltk(Waist(B),BZ,.0270,beltm,iron,.0,(0,.004),tail=False);gone('belt','buckle');press(P[2],N,.0270,.0085)
for sd in(-1,1):
    L_=Limb(B,'arm',sd);[press(L_.loft([(t,.0)],40)[0],None,.0075,.0035) for t in(.268,.366)]
for v_ in('a','a1'):   # he looks up from under his brows, and the upper lids lift with the eyes
    p=getattr(B,v_);sg=np.where(p[:,0]<0,-1.,1.);q=p*np.c_[sg,1+0*sg,1+0*sg]-B.e;r=np.linalg.norm(q,axis=1)/B.R;el=np.arctan2(q[:,2],-q[:,1]);az=np.arctan2(q[:,0],-q[:,1]);w=(1-ss(1.30,1.75,r))*ss(-.02,.16,el)*(1-ss(.62,1.05,el))*np.exp(-((az-.05)/.62)**4)*(q[:,1]<0);t=.150*w;c,s_=np.cos(t),np.sin(t);y=q[:,1]*c+q[:,2]*s_*1.;z=q[:,2]*c-q[:,1]*s_;q[:,1],q[:,2]=y,z;setattr(B,v_,(q+B.e)*np.c_[sg,1+0*sg,1+0*sg])
orcskin.coloured(B,iron);tk('skin')
for o in bpy.data.objects:   # the head is lowered, so the eyes look up from under the brows
    if o.name.startswith('eye'):
        n=len(o.data.vertices);v=np.zeros(n*3);o.data.vertices.foreach_get('co',v);v=v.reshape(-1,3);c=B.e*[np.sign(v[0,0]),1,1];v=(v-c)@rot((1,0,0),math.radians(-9)).T+c;o.data.vertices.foreach_set('co',v.ravel())
# ---- clothes, made on him as he stands with his arms out
tr=trousers(B,char,.70,puff=.002,frames=0,top=.955);orc.fit(B,tr,.86,.90,.0025);build(tr,'trousers',char,.002);W=Waist(B)
def kilt():
    """one heavy hide wound round the hips and lapped over itself at the front: drawn in hard under the belt, stiff folds below it, a hem worn and torn away"""
    rs=np.random.RandomState(8);k,n=420,120;a0=-.42;A=np.linspace(a0,a0+2*math.pi+.62,k);T=np.linspace(0,1,n);z0,z1=BZ+.030,.560;per=lambda f,s:sum(rs.normal()*np.sin(A*j+rs.uniform(0,6)) for j in range(1,f))/f**.5*s
    hem=.016*np.sin(A*2.3+1)+.010*np.sin(A*5.1+2)+per(9,.012)+per(40,.0045);
    for _ in range(9):   # places where the edge has torn or worn through
        c=rs.uniform(A[0],A[-1]);w=rs.uniform(.012,.050);hem+=rs.uniform(.014,.046)*np.exp(-(abs(A-c)/w)**1.4)
    G=np.zeros((n,k,3));fo=[(rs.uniform(-3.1,3.6),rs.uniform(.05,.12),rs.uniform(.006,.016),rs.uniform(.0,.35),rs.normal(0,.12)) for _ in range(30)];prev=np.zeros(k);R0=[]
    zs=B.zm(np.linspace(z0,z1,40));AA=np.linspace(-math.pi,math.pi,181);TB=np.array([[W.r(a,z) for a in AA] for z in zs]);TB=np.array([wsm(np.r_[r[:-1]],3) for r in TB]);TB=np.c_[TB,TB[:,0]]
    for i in range(1,40):TB[i]=np.maximum(TB[i],TB[i-1]-.0020)
    for i,t in enumerate(T):
        zz=B.zm(z0+(z1-z0)*t)+hem*t**3*1.35;r=np.array([np.interp((a+math.pi)%(2*math.pi)-math.pi,AA,TB[min(39,int(t*39))]*(1-(t*39)%1)+TB[min(39,int(t*39)+1)]*((t*39)%1)) for a in A])
        f=sum(h*np.exp(-(((A-c-s*t+math.pi)%(2*math.pi)-math.pi)/w)**2)*ss(b,b+.45,t) for c,w,h,b,s in fo);f=f-.35*np.mean(f)+.0030*np.sin(A*23+3*t)*ss(.05,.4,t);lap=.0062*ss(A[-1]-.74,A[-1]-.58,A);q=r+.0030+.030*t**1.25+f+lap*(1+.4*t);G[i]=np.c_[np.sin(A)*q,-.01-np.cos(A)*q,zz]
    for z_,s_ in((.19,.0035),(.33,.0025),(.55,.003)):   # lying creases from thirty years of sitting down
        i=np.arange(n)/n;c=z_+.035*np.sin(A*2+z_*20);nr=G-[0,-.01,0];nr[...,2]=0;nr/=np.linalg.norm(nr,axis=2)[...,None];G+=nr*(-s_*np.exp(-((i[:,None]-c[None])/.011)**2)*(np.sin(A*3+z_*9)>-.3)[None])[...,None]
    o=grid('kilt',G,kiltm,False,.0042,1);nr=np.cross(np.gradient(G,axis=1),np.gradient(G,axis=0));nr/=np.linalg.norm(nr,axis=2)[...,None]+1e-9;nr*=np.sign((nr[5,0]@(G[5,0]-[0,-.01,G[5,0,2]])))
    ST=[]
    def stitch_(Q,U,ln=.0085,gap=.0065,r=.00095):
        d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))];x=.004
        while x<d[-1]-ln:
            s=np.array([x,x+ln*.5,x+ln]);q=np.stack([np.interp(s,d,Q[:,j]) for j in range(3)],1);u=np.stack([np.interp(s,d,U[:,j]) for j in range(3)],1);ST.append((q+u*np.array([.0006,.0019,.0006])[:,None],[r*.7,r,r*.7],[r*.7,r,r*.7],u));x+=ln+gap*rs.uniform(.8,1.3)
    for (i0,i1,j0,j1) in((44,72,150,186),(70,96,268,292),(58,80,40,62),(30,46,214,240)):   # patches sewn on where it wore through
        g=G[i0:i1,j0:j1]+nr[i0:i1,j0:j1]*.0050;a,b=g.shape[:2];u=np.linspace(-1,1,a)[:,None];v=np.linspace(-1,1,b)[None];w=1-.05*(abs(u)**3+abs(v)**3)-.03*np.sin(u*7+v*5+i0);c=g[a//2,b//2];g=c+(g-c)*w[...,None];grid('patch',g,patchm,False,.0022,1);bd=np.r_[g[2,2:-2],g[2:-2,-3],g[-3,2:-2][::-1],g[2:-2,2][::-1]];U=np.r_[nr[i0+2,j0+2:j1-2],nr[i0+2:i1-2,j1-3],nr[i1-3,j0+2:j1-2][::-1],nr[i0+2:i1-2,j0+2][::-1]];stitch_(bd+U*.0022,U)
    stitch_(G[4:-4,-9]+nr[4:-4,-9]*.0042,nr[4:-4,-9],.011,.010,.0011);stitch_(G[4:-4,-16]+nr[4:-4,-16]*.0042,nr[4:-4,-16],.011,.010,.0011)
    c=[(j,60+int(30*rs.rand())) for j in(110,330)]   # old cuts, laced shut
    for j,i in c:
        Q=np.array([G[i+t,j+int(3*math.sin(t*.4))]+nr[i+t,j]*.0045 for t in range(0,26)])
        for t in range(1,25,4):d=(G[i+t,j+4]-G[i+t,j-4]);d/=np.linalg.norm(d);U=nr[i+t,j];q=Q[t];ST.append((np.array([q-d*.0085,q+U*.0022,q+d*.0085+[0,0,.004]]),[.0011]*3,[.0011]*3,np.tile(U,(3,1))))
        tubes('gash',[(Q-nr[i,j]*.0004,.0016*np.sin(np.linspace(.1,3.04,26)),np.full(26,.0006),np.tile(nr[i,j],(26,1)))],mat('gash',(.008,.005,.003),.9),6)
    tubes('kiltstitch',ST,thread,5);return G,o
G,ko=kilt();tk('kilt')
WK=Waist(B,[ko]);P,N=beltk(WK,BZ,.0270,beltm,iron,.0006,(0,.004),thick=.0050,bk=6,tail=False)
def belttail():
    k=P.shape[1];j=np.arange(9,34)%k;u=np.linspace(0,1,25);q=P[2,j]+N[j]*.0078;q[:,2]-=u**2*.010;tubes('belttail',[(q,.0225*np.where(u>.88,(1-u)*7.2+.14,1),np.full(25,.0022),N[j])],beltm,10).modifiers.new('s','SUBSURF').render_levels=1;rivets(q[3:20:4]+N[j][3:20:4]*.0021,N[j][3:20:4],mat('hole',(.01,.007,.005),.9),.0024,'hole')
    jj=[20,21];L=[]
    for x in(16,):   # the keeper that holds the loose end down
        q0=P[:,x]+N[x]*.0105;L.append((np.r_[[q0[0]-N[x]*.010-[0,0,.003]],q0,[q0[-1]-N[x]*.010+[0,0,.003]]],np.full(len(q0)+2,.0065),np.full(len(q0)+2,.0018),np.tile(N[x],(len(q0)+2,1))))
    tubes('keeper',L,beltm,8);j=np.arange(40,k-4,8);rivets(P[2,j]+N[j]*.0056,N[j],iron,.0050)
belttail();baldric(B,Waist(B,[ko]),strapm,iron,.0200,sd=1,off=.0008);bracer(B,bracem,beltm,iron,.270,.372,(-1,1),None);bootfoot(B,bootm,solem,strapm);
for o in [o for o in bpy.data.objects if o.name.split('.')[0]=='sole']:   # the sole is one solid piece, so nothing shows through at the hollow of the foot
    q=np.array([v.co for v in o.data.vertices])[-72:];c=q.mean(0);grid('insole',np.array([q*[1,1,1]-[0,0,.0012]]+[c+(q-c)*k+[0,0,.0015] for k in(.8,.5,.2,.02)]),bootm,True,0,1)
bootleg(B,bootm,oldleather('cuffm','#4a3828','#8f7250',scale=1.4),.36,.06,flare=.006);straps(B,(-.25,-.17),strapm,iron);tk('dressed')
for o in bpy.data.objects:   # creases across the ankle and dents in the shafts of the boots
    if o.name.startswith(('bootleg','bt')):
        n=len(o.data.vertices);v=np.zeros(n*3);o.data.vertices.foreach_get('co',v);v=v.reshape(-1,3);nn=np.zeros(n*3);o.data.vertices.foreach_get('normal',nn);nn=nn.reshape(-1,3);h=v[:,2];w=np.exp(-((h-.155)/.055)**2);o.data.vertices.foreach_set('co',(v+nn*(w*.0042*np.sin(h*230+5*np.sin(np.arctan2(v[:,0]-.1*np.sign(v[:,0]),v[:,1])*1.5))+.0025*np.sin(v@[37,29,31])*np.sin(v@[-23,41,17]))[:,None]).ravel())
# ---- the fur: every hair on its own, in clumps
hidem=oldleather('furhide','#33271c','#5a4632');FG_=cowl(B,hidem,Waist(B,[]),1.22,5,.016)
def fur(G,n=46000,seed=4):
    rs=np.random.RandomState(seed);a,b=G.shape[:2];du=np.gradient(G,axis=0);dv=np.roll(G,-1,1)-np.roll(G,1,1);Nn=np.cross(dv,du);Nn/=np.linalg.norm(Nn,axis=2,keepdims=True)+1e-9;c=G.mean((0,1));Nn*=np.sign(((G-c)*Nn*[1,1,0]).sum());at=lambda X,i,j:(lambda i0,j0,fi,fj:(X[i0,j0]*(1-fj)+X[i0,(j0+1)%b]*fj)*(1-fi)+(X[np.minimum(i0+1,a-1),j0]*(1-fj)+X[np.minimum(i0+1,a-1),(j0+1)%b]*fj)*fi)(i.astype(int),j.astype(int)%b,(i%1)[:,None],(j%1)[:,None])
    m=1500;ci=rs.uniform(1,a-1.01,m);cj=rs.uniform(0,b,m);k=rs.randint(m,size=n);i=np.clip(ci[k]+rs.normal(0,.75,n),0,a-1.01);j=(cj[k]+rs.normal(0,1.0,n))%b;p=at(G,i,j);nv=at(Nn,i,j);nv/=np.linalg.norm(nv,axis=1)[:,None];cp=at(G,ci,cj)[k];ln=(.036+.020*rs.rand(m)[k])*rs.uniform(.65,1.15,n);dn=np.array([0,0,-1.])+np.c_[rs.normal(0,.40,(m,2)),rs.normal(0,.15,m)][k]+rs.normal(0,.10,(n,3));out=(p-c)*[1,1,0];out/=np.linalg.norm(out,axis=1)[:,None]+1e-9;dn+=out*.55;dn-=nv*(dn*nv).sum(1)[:,None];dn/=np.linalg.norm(dn,axis=1)[:,None]+1e-9;t=np.linspace(0,1,8);L=[]
    P_=p[:,None]+dn[:,None]*(ln[:,None]*t)[...,None]+nv[:,None]*(ln[:,None]*(.50*np.sin(t*1.7)-.10*t**2)*rs.uniform(.6,1.3,n)[:,None])[...,None]+np.array([0,0,-1.])*(ln[:,None]*.30*t**2)[...,None];P_-=((p-cp)[:,None]*(.70*t**1.3)[None,:,None])
    w=.000085*rs.uniform(.6,1.2,n);dk=rs.rand(n);R=[(q,w_*(1-.88*t**1.5)) for q,w_ in zip(P_,w)]
    for lo,hi,nm,mel,red in((0,.58,'fur_a',.90,.25),(.58,.90,'fur_b',.70,.40),(.90,1.01,'fur_c',.22,.15)):curves(nm,[r for r,x in zip(R,dk) if lo<=x<hi],strandmat(nm,mel,red,.35,.42))
fur(FG_);teeth(B,Waist(B,[q for q in bpy.data.objects if q.name.startswith('cowl')]),mat('bone',lin('#b3a27e'),.5,spec=.35),strapm,7,.028);tk('fur')
