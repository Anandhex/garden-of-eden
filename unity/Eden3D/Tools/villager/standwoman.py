"""the dyer, dressed and standing: wool vest that laces, linen sleeves gathered into cuffs, skirt and stained apron, belt and pouch, dyed hands, her weight on one leg. The face is the locked one. b.sh standwoman.py quick|full[,re][,view,...]"""
import os,sys,pickle,time;os.environ['REAL']='1';sys.path.insert(0,os.getcwd());A_=sys.argv[-1].split(',');sys.argv[-1]='wc'
from pose import *
from folk import *
from neutral import *
from grip import Rig,un,rot
import woman,womanskin,wear,orc,parts
from womanface import apart
from woven import *
from womanhands import dyed,fingers,nailm
T0=time.time();tk=lambda s:print('>>',s,round(time.time()-T0),flush=True);SH=womanskin.SH;EX=next((q for q in('smile','blink','half') if q in A_),None);KEEP='standw_a'+('_'+EX if EX else '');RE='re' in A_ and os.path.exists(KEEP+'.blend');new=lambda d:(lambda q:(q.__dict__.update(d),q)[1])(type('B',(),{})())
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
sc.camera=None
co_=lambda o:np.array([v.co for v in o.data.vertices])
def put(o,P):o.data.vertices.foreach_set('co',np.asarray(P).ravel());o.data.update()
if not RE:
    B=new(pickle.load(open('woman_nose.pkl','rb')));B.P=woman.person_('g');B.browclose,B.browarch=.019,.0022;B0=new(pickle.load(open('shape_woman.pkl','rb')));B0.P=B.P;B.m=B0.m;apart(B0,10);B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);B.zm=lambda q:np.interp(q,B.zt[0],B.zt[1])+np.minimum(np.asarray(q)-B.zt[0][0],0);B.c2b=lambda q:(lambda i:B.a1[i]+(np.array(q,float)-B.c1[i]))(np.linalg.norm(B.c1-np.array(q,float),axis=1).argmin())
    if EX:from womanlive import live;live(B,EX)
    fingers(B);womanskin.coloured(B,False);orc.nails(B,nailm(),.0012);SH.bun(B0,SH.strandmat('hairm',.68,.50,.45,.30));e=B.e
    for o in bpy.data.objects:   # both eyes look at the same place
        if o.name.split('.')[0]=='eye':v=co_(o);sd=1 if v[:,0].mean()>0 else -1;c_=e*[sd,1,1];put(o,(v-c_)@np.array(mathutils.Matrix.Rotation(-sd*math.atan(e[0]/3.3),3,'Z')).T+c_)
    dyed(B,bpy.data.objects['body']);tk('body')
    linen=woven('linen','#cfc4ab','#a8997c','#e2d9c4',520,.00085,vary=.10,fuzz=.15,depth=.0003);wool=woven('woolvest','#43586a','#2c3b47','#677d8f',900,.0011,True,fuzz=.55,depth=.0006);skm=woven('skirtwool','#66503a','#46362a','#83694c',1300,.0012,True,fuzz=.2,depth=.0006,splash=('#2c3f52',.20),low=.55,stainz=(.15,.55));apm=woven('apronlinen','#b3a58a','#8a7c62','#cdc1a8',1240,.0010,vary=.14,fuzz=.15,depth=.0004,splash=('#2b4a68',.33),low=1.2,stainz=(.25,.86))
    from wear import wearmat
    bind=woven('binding','#3a3f42','#262b2e','#59605f',900,.0011,depth=.0002);thread=mat('thread',lin('#c0b392'),.85);cord=wearmat('cord','#8b7350',.75,'#a98f68',.4,.4,900);lea=leather('lea','#5c4028','#8a6846');tan=leather('tan','#7e5c3c','#a88560');dk=leather('dk','#33241b','#6a4c36');sole=leather('sole','#2a1c15','#4a382c');st=steel('st','#7d776c')
    sh=shirt(B,linen,sl=.262,v=.030,puff=.024,frames=0);nk_=lambda c:(1.250+.36*(c[:,1]+.03)+.25*abs(c[:,0])-np.where(c[:,1]<0,.085*np.clip(1-abs(c[:,0])/.060,0,1),0))-c[:,2]
    arm_h=lambda c:np.minimum(.100+.024*ss(1.13,1.25,c[:,2])+.30*(np.maximum(0,1.152-c[:,2])/.040)**2,.156)-abs(c[:,0])   # an armhole that runs straight up to a narrow strap and rounds off under the arm
    vf=lambda c:smin(smin(smin(nk_(c),arm_h(c)),c[:,2]-.945),np.where(c[:,1]<.0,abs(c[:,0])-.010,.05),.006);vs=wear.cut(B,[259,260,6,263,262,258,46],vf,.011,relax=6);build(vs,'vest',wool,.0042,2);trim(vs,'vestedge',bind,.0034,1.15,.0042);vo=vs.o;c_=vs.c;az=np.arctan2(c_[:,0],-c_[:,1]-.01);rs=np.random.RandomState(9);wr=sum(np.sin(c_[:,2]*f_+az*g_+q_)*np.exp(-((c_[:,2]-z_)/.022)**2)*np.clip(np.sin(az*h_+q_*2),0,1) for f_,g_,q_,z_,h_ in zip(rs.uniform(190,300,7),rs.uniform(-3,3,7),rs.uniform(0,6,7),rs.uniform(.965,1.05,7),(1,-1,2,-2,1.5,-1.5,1)));vs.p=vs.p+vs.n*(wr*.0017*ss(0,2,vs.edge))[:,None];put(vo,vs.p)   # small creases where she bends at the waist
    stitch(vs,'veststitch',thread,.0085,.0048,.0062,.0007);parts.cover(sh,vs)
    for q in list(bpy.data.objects):   # a thin binding
        if q.name.startswith('vestedge'):bpy.data.objects.remove(q)
    trim(vs,'vestedge',bind,.0022,1.25,.0036);so=build(sh,'blouse',linen,.0016)
    arm_=abs(sh.c[:,0])>.115;weaveco(so,np.where(arm_[:,None],armround(sh.c),around(sh.c)));weaveco(vo,around(vs.c));np.savez('standw_sh.npz',c=sh.c,edge=sh.edge)
    # the lacing: a cord through a row of holes down both edges
    bv=BVHTree.FromPolygons([V(x) for x in vs.p],[tuple(map(int,x)) for x in vs.F]);holes=[]
    for z in np.linspace(.990,1.138,5):
        r=[]
        for s_ in(-1,1):
            h=bv.ray_cast(V((s_*.0215,-.5,float(B.zm(z)))),V((0,1,0)))
            if h[0] is None:h=bv.find_nearest(V((s_*.0215,-.14,float(B.zm(z)))))
            r.append((np.array(h[0]),np.array(h[1])))
        holes.append(r)
    L_=[];out=lambda q,k:q[0]+q[1]*k
    for i in range(len(holes)-1):
        for a_,b_ in((0,1),(1,0)):
            p0,p1=out(holes[i][a_],.0050),out(holes[i+1][b_],.0050);n0=(holes[i][a_][1]+holes[i+1][b_][1])/2;t=np.linspace(0,1,9)[:,None];L_.append((p0*(1-t)+p1*t+n0*(np.sin(t*math.pi)*(.0012+.0016*(a_==0))),np.full(9,.0014),np.full(9,.0014),np.tile(n0,(9,1))))
    p0,p1=out(holes[0][0],.0052),out(holes[0][1],.0052);L_.append((np.array([p0,(p0+p1)/2+[0,-.001,0],p1]),[.0014]*3,[.0014]*3,np.tile(holes[0][0][1],(3,1))))
    T_=holes[-1];kn=(T_[0][0]+T_[1][0])/2+T_[0][1]*.0065;f_=T_[0][1];rs=np.random.RandomState(2)
    for s_ in(-1,1):   # a loose bow
        t=np.linspace(0,1,17);lp=np.c_[s_*(.004+.021*np.sin(t*math.pi)*(1-.15*t)),np.zeros(17),-.013*np.sin(t*2*math.pi)*.8-.010*np.sin(t*math.pi)];L_.append((kn+lp+f_*(.002+.002*np.sin(t*math.pi))[:,None],np.full(17,.0014),np.full(17,.0014),np.tile(f_,(17,1))));t=np.linspace(0,1,13);e_=np.c_[s_*(.002+.012*t+.003*np.sin(t*5)),0*t,-.062*t-(.012 if s_>0 else 0)*t];q=kn+e_
        for j in range(len(q)):h=bv.find_nearest(V(q[j]));q[j]=np.array(h[0])+np.array(h[1])*.0062
        L_.append((q,np.full(13,.0014),np.full(13,.0014),np.tile(f_,(13,1))));L_.append((np.array([out(T_[0 if s_<0 else 1],.0030),out(T_[0 if s_<0 else 1],.0058),kn]),[.0014]*3,[.0014]*3,np.tile(f_,(3,1))))
    L_.append((np.array([kn+[-.0035,0,0]+f_*.002,kn+f_*.004,kn+[.0035,0,0]+f_*.002]),[.0028,.0036,.0028],[.0024,.003,.0024],np.tile(f_,(3,1))));tubes('lace',L_,cord,8);ey=[(q[0]+q[1]*.0043,q[1]) for r in holes for q in r];wear.rivets([q[0] for q in ey],[q[1] for q in ey],bind,.0026,'eyelet');tk('top')
    # cuffs: a band the sleeve is gathered into, buttoned below the elbow
    for sd in(-1,1):
        L=wear.Limb(B,'arm',sd);G=L.loft([(t,o_) for t,o_ in((.256,.0052),(.259,.0070),(.268,.0074),(.277,.0072),(.281,.0060),(.280,.0044))],64,.0004,5+sd);c_=grid('cuff',G,linen,True,0,2);A=np.arange(64)/64*2*math.pi;weaveco(c_,np.stack([np.tile(np.cos(A),(6,1)),np.tile(np.sin(A),(6,1)),np.tile(np.array([.256,.259,.268,.277,.281,.284])[:,None],(1,64))],-1).reshape(-1,3))
        for i in(1,3):
            q=G[i]+(G[i]-G[i].mean(0))*.012;S_=[]
            for j in range(0,64,2):S_.append((np.array([q[j],q[(j+1)%64]]),[.0006]*2,[.0006]*2,np.tile(un(q[j]-q.mean(0)),(2,1))))
            tubes('cuffstitch',S_,thread,5)
    W=Waist(B,[vo]);G=parts.skirt(B,W,skm,None,z0=.955,z1=.135,fl=.060,folds=13,seed=4,grow=1.1);k=G.shape[1];A=np.arange(k)/k*2*math.pi;s_=bpy.data.objects['skirt'];weaveco(s_,np.stack([np.tile(np.cos(A),(len(G),1)),np.tile(np.sin(A),(len(G),1)),G[:,:,2]],-1).reshape(-1,3));s_.modifiers.clear()
    P,N=wear.beltk(W,.952,.0105,lea,st,.018,(0,.003),riv=0,bk=112);parts.pouch(P,N,26,tan,st,.8);parts.bootfoot(B,dk,sole,lea);parts.bootleg(B,dk,lea,.165,.03,flare=.0);[bpy.data.objects.remove(q) for q in list(bpy.data.objects) if q.name.startswith('bootcuff')]
    if getattr(B,'col',None):bpy.data.objects.remove(B.col);B.col=None
    [so.data.materials.append(q) for q in(apm,thread)]   # kept with the figure for the apron made later
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(KEEP+'.blend'),copy=True);d={}
    for k_,v in B.__dict__.items():
        try:pickle.dumps(v);d[k_]=v
        except Exception:pass
    pickle.dump(d,open(KEEP+'.pkl','wb'),4);tk('dressed')
else:
    B=new(pickle.load(open(KEEP+'.pkl','rb')));B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1])
    with bpy.data.libraries.load(os.path.abspath(KEEP+'.blend')) as (a_,b_):b_.objects=a_.objects
    [sc.collection.objects.link(o) for o in b_.objects if o];tk('loaded')
B.zm=lambda q:np.interp(q,B.zt[0],B.zt[1])+np.minimum(np.asarray(q)-B.zt[0][0],0);M_=bpy.data.materials
# ---- she stands: the weight on her right leg, that hip high, the left knee loose, the shoulders the other way
R=Rig(B);R.solve((0,0,1),(9,9,0),{},{-1:((.012,.010,0),12),1:((.030,-.075,0),26)},hips=(-.046,.004,-.010),lean=1.5,roll=-5.5,tilt=9.,yaw=-6,head=(7,1,3))
R.hang(-1,(-.215,-.05,-1),(.05,-.18,-1),(1.,.25,0),(-.5,.9,0),(15,20,10),4,.975);R.hang(1,(.17,-.28,-1),(-.12,-.42,-1),(-1.,.10,.15),(.6,.9,-.1),(17,24,12),5,.955)
K_,W_=R.weights(B.a1);a1p=R.move(B.a1,K_,W_);R.lowk=.25;R.pose(low=('skirt',));tk('posed')
# ---- the cloth falls: first the sleeves, then the skirt, then the apron over it
def hangs(name,pts,F,pin,frames,grow,col,bend=.4,mass=.18,tens=14,thick=.003,grav=1.,q=6):
    import hashlib;key=OUT+'cache_w'+hashlib.md5(pts.astype(np.float32).tobytes()+pin.tobytes()+repr((frames,grow,bend,mass,tens,grav,q,col[0].shape,round(float(col[0].sum()),3))).encode()).hexdigest()[:12]+'.npy'
    if os.path.exists(key):return np.load(key)
    c=obj('COL',*col);c.modifiers.new('c','COLLISION');c.collision.thickness_outer=thick;c.collision.cloth_friction=8;c.hide_render=True;o=obj('simtmp',pts,F);p=wear.sim(o,frames,pin,grow,bend,mass,tens,grav,q,thick);bpy.data.objects.remove(o);bpy.data.objects.remove(c);np.save(key,p);return p
faces=lambda o:[tuple(p.vertices) for p in o.data.polygons]
def outward(P,F):   # faces that look away from the middle, as the falling cloth needs them
    F=np.array(F);n_=np.cross(P[F[:,2]]-P[F[:,0]],P[F[:,3]]-P[F[:,1]]);m_=P[F].mean(1)-P.mean(0);return F if (n_[:,:2]*m_[:,:2]).sum()>0 else F[:,::-1]
d_=np.load('standw_sh.npz');o=bpy.data.objects['blouse'];s=arm_s(d_['c']);ar=abs(d_['c'][:,0])>.115;pin=np.where((d_['edge']<=1)|(~ar)|(s<.012),1.,0.);P=co_(o);bp=BVHTree.FromPolygons([V(p) for p in a1p],[tuple(map(int,q)) for q in B.f1]);top_=ss(1.17,1.215,d_['c'][:,2])*(1-ss(.045,.10,np.where(ar,s,0)))
for i in np.nonzero(top_>0)[0]:   # linen lies on the shoulder and only opens out below it
    h=bp.find_nearest(V(P[i]),.08)
    if h[0]:P[i]=P[i]*(1-top_[i])+(np.array(h[0])+np.array(h[1])*.0035)*top_[i]
P2=hangs('blouse',P,faces(o),pin,26,-.20,(a1p,B.f1),.25,.12,10,.0025,1.2);put(o,P2)
bl=BVHTree.FromPolygons([V(p) for p in P2],faces(o));vo=bpy.data.objects['vest'];P=co_(vo);D=np.zeros_like(P);zt_=B.zm(1.150)   # the straps of the vest lie down on the shoulders again after the arms have come down
for i,p in enumerate(P):
    h=bl.find_nearest(V(p),.08)
    if h[0]:
        n_=np.array(h[1]);d=(p-np.array(h[0]))@n_;w=ss(zt_,zt_+.05,p[2]);D[i]=n_*(.0042-d)*(w if d>.0042 else 1)
E_=np.array([list(e.vertices) for e in vo.data.edges]);dg=np.maximum(np.bincount(E_.ravel(),minlength=len(P)),1)
for _ in range(6):D=.5*D+.5*np.stack([np.bincount(E_[:,0],D[E_[:,1],c],len(P))+np.bincount(E_[:,1],D[E_[:,0],c],len(P)) for c in range(3)],1)/dg[:,None]
kt=mathutils.kdtree.KDTree(len(P));[kt.insert(V(p),i) for i,p in enumerate(P)];kt.balance();put(vo,P+D)
for q in bpy.data.objects:
    if q.type=='MESH' and q.name.split('.')[0] in('vestedge','veststitch','lace','eyelet'):X=co_(q);put(q,X+np.array([np.mean([D[g[1]] for g in kt.find_n(V(x),4)],0) for x in X]))
print('>> vest laid down by up to',round(float(np.linalg.norm(D,axis=1).max())*1000,1),'mm');tk('sleeves')
o=bpy.data.objects['skirt'];P=co_(o);n,k=40,200;pin=np.zeros((n,k));pin[0]=pin[1]=1;pin[2]=.5;bx=np.isin(B.f1,np.where(R.wa>.25)[0]).any(1);bt=BVHTree.FromPolygons([V(p) for p in a1p],[tuple(map(int,q)) for q in B.f1[~bx]]);c0=P.reshape(n,k,3)[0].mean(0);X=P.reshape(n,k,3);A=np.arange(k)/k*2*math.pi;bw=ss(-.35,-.75,np.cos(A));Y=X.copy()
for _ in range(60):Y=(np.roll(Y,1,1)+2*Y+np.roll(Y,-1,1))/4
for i in range(n):   # behind, broad folds of uneven width in place of the crowded ones
    t=i/(n-1);dr=Y[i]-[c0[0],c0[1],0];dr[:,2]=0;dr/=np.linalg.norm(dr,axis=1)[:,None];f_=(.003+.020*t**.8)*(np.sin(9*A+.9*np.sin(2.3*A)+.5*t)*(1+.35*np.sin(3.1*A+1)));X[i]=X[i]*(1-bw)[:,None]+(Y[i]+dr*(f_+.010*t)[:,None])*bw[:,None]
for i in range(n):   # nothing of her is outside the skirt before it falls
    c_=np.array([c0[0],c0[1]+0,0]);dr=X[i]-c_;dr[:,2]=0;l=np.linalg.norm(dr,axis=1);dr/=l[:,None];need=l.copy()
    for j in range(k):
        o_=V((X[i,j,0]+dr[j,0]*.25,X[i,j,1]+dr[j,1]*.25,X[i,j,2]));h=bt.ray_cast(o_,V(-dr[j]),.45)
        if h[0]:need[j]=max(l[j],l[j]+.25-h[3]+.007)
    ex=need-l;ex=np.maximum(ex,wsm(np.max([np.roll(ex,q) for q in range(-4,5)],0),5));X[i]+=dr*ex[:,None]
P=X.reshape(-1,3);P2=hangs('skirt',P,faces(o),pin.ravel(),34,.0,(a1p,B.f1[~bx]),1.6,.35,34,.004,1.);put(o,P2);s=o.modifiers.new('t','SOLIDIFY');s.thickness=.003;s.offset=1;o.modifiers.new('s','SUBSURF').render_levels=2;tk('skirt')
G=P2.reshape(n,k,3);c0=G[0].mean(0)*[1,1,0]-[0,-.01,0];nx=57;ny=50;S=wsm(G.transpose(2,0,1),3).transpose(1,2,0);AP=np.zeros((ny,nx,3));half=.62
for i,t in enumerate(np.linspace(.0,.76,ny)):
    for j,u in enumerate(np.linspace(-half,half,nx)):
        a=((u*(1-.06*t))%(2*math.pi))/(2*math.pi)*k;x=t*(n-1);i0=min(int(x),n-2);j0=int(a)%k;fx=x-i0;fa=a-int(a);q=(S[i0,j0]*(1-fa)+S[i0,(j0+1)%k]*fa)*(1-fx)+(S[i0+1,j0]*(1-fa)+S[i0+1,(j0+1)%k]*fa)*fx;w=q-c0-[0,-.01,q[2]];w/=np.linalg.norm(w);AP[i,j]=q+w*(.011+.010*t)
F=[(i*nx+j,i*nx+j+1,(i+1)*nx+j+1,(i+1)*nx+j) for i in range(ny-1) for j in range(nx-1)];pin=np.zeros((ny,nx));pin[:2]=1;pin[2]=.4;v=AP.reshape(-1,3);P3=hangs('apron',v,F,pin.ravel(),26,-.035,(P2,outward(P2,faces(o))),.35,.16,12,.0035,1.);A3=P3.reshape(ny,nx,3)
ap=obj('apron',P3,F,M_['apronlinen']);g=np.linspace(-half,half,nx);weaveco(ap,np.stack([np.tile(np.cos(g),(ny,1)),np.tile(np.sin(g),(ny,1)),AP[:,:,2]],-1).reshape(-1,3));q=ap.modifiers.new('t','SOLIDIFY');q.thickness=.0018;q.offset=1;ap.modifiers.new('s','SUBSURF').render_levels=2
nv=np.zeros(len(P3)*3);ap.data.vertices.foreach_get('normal',nv);nv=nv.reshape(ny,nx,3);nv*=np.sign((nv[:,nx//2]@[0,-1,0]).mean())
def hemrow(L,N_):   # a narrow turned hem, held by a row of small stitches
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(L,axis=0),axis=1))];x=np.arange(0,d[-1]-.006,.0095);I=lambda a,Y:np.stack([np.interp(a,d,Y[:,c]) for c in range(3)],-1);return [(I(np.array([a,a+.003,a+.006]),L)+I(np.array([a]*3),N_)*.0030,[.0004,.0007,.0004],[.0004,.0007,.0004],I(np.array([a]*3),N_)) for a in x]
tubes('apronstitch',hemrow(A3[-3],nv[-3])+hemrow(A3[:,1],nv[:,1])+hemrow(A3[:,-2],nv[:,-2]),M_['thread'],5);tk('apron')
# the belt is drawn tight over the vest and the skirt, and the pouch hangs from it
sk_=bpy.data.objects['skirt'];TT=[BVHTree.FromPolygons([V(p) for p in co_(q)],faces(q)) for q in(sk_,bpy.data.objects['vest'],bpy.data.objects['blouse'])];b_=bpy.data.objects['belt'];P=co_(b_);c0=P.mean(0);kb=P.shape[0]//5;Q=P.reshape(5,kb,3);gap=np.zeros((5,kb))
for i in range(5):
    for j in range(kb):
        w=Q[i,j]-c0;w[2]=0;l=np.linalg.norm(w);w/=l;hit=[]
        for t_ in TT:
            h=t_.ray_cast(V(Q[i,j]+w*.12),V(-w),.30)
            if h[0]:hit.append(h[3]-.12)
        gap[i,j]=min(hit) if hit else 0
g=np.clip(gap.min(0)-.0062,-.012,.045);g=np.minimum(g,wsm(g,3));g=wsm(g,4);ang_=lambda X:np.arctan2(X[:,1]-c0[1],X[:,0]-c0[0]);aa=ang_(Q[2]);od=np.argsort(aa);gi=lambda a:np.interp(a,aa[od],g[od],period=2*math.pi);print('>> belt drawn in by',np.round([g.min()*1000,g.mean()*1000,g.max()*1000],1),'mm')
for q in list(bpy.data.objects):
    nm=q.name.split('.')[0]
    if nm in('belt','belttail','keeper','hole','buckle','pouch','flap','flapedge','strap'):
        X=co_(q)
        if np.linalg.norm(X.mean(0)-c0)>.35:continue
        a=ang_(X);m_=gi(a) if nm in('belt','belttail') else np.full(len(X),float(gi(ang_(X.mean(0)[None]))[0]));w=X-c0;w[:,2]=0
        if nm not in('belt','belttail'):w=np.tile(w.mean(0),(len(X),1))
        w/=np.linalg.norm(w,axis=1)[:,None];put(q,X-w*m_[:,None])
exec(open('womanshots.py').read())
