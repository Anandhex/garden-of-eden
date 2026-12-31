"""the dressed dyer made ready for the game: standing with her arms out, the skirt and the apron fallen straight, and her 67,000 single hairs as a smooth head of hair with flat locks over it. b.sh womangame.py; then one.sh dyer"""
import os,sys,pickle,re;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));sys.argv[-1]='wc'
from pose import *
import wear,strands,time
from woven import *
from grip import Rig
from hair import hairmat
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('standw_a.blend'));sc=bpy.context.scene;import neutral as NT_
for m in list(sys.modules.values()):   # they still hold the scene that was there before
    if getattr(m,'__file__',None) and os.path.dirname(os.path.abspath(m.__file__))==os.path.dirname(os.path.abspath(__file__)) and hasattr(m,'sc'):m.sc=sc
T0=time.time();tk=lambda s:print('>>',s,round(time.time()-T0),flush=True)
B=type('B',(),{})();B.__dict__.update(pickle.load(open('standw_a.pkl','rb')));rs=np.random.RandomState(4);M_=bpy.data.materials;co_=lambda o:np.array([v.co for v in o.data.vertices])
def put(o,P):o.data.vertices.foreach_set('co',np.asarray(P).ravel());o.data.update()
B.zm=lambda q:np.interp(q,B.zt[0],B.zt[1])+np.minimum(np.asarray(q)-B.zt[0][0],0)
# ---- the hair: every strand from root to tip
def strandsof(o):
    p=np.zeros(len(o.data.points)*3,np.float32);o.data.position_data.foreach_get('vector',p);p=p.reshape(-1,3).astype(float);s=np.array([c.first_point_index for c in o.data.curves]);n=np.array([c.points_length for c in o.data.curves]);return p,s,n
def even(p,s,n,m):
    t=np.linspace(0,1,m)[None]*(n-1)[:,None];i=np.minimum(t.astype(int),(n-2)[:,None]);f=(t-i)[...,None];return p[s[:,None]+i]*(1-f)+p[s[:,None]+i+1]*f
hb=bpy.data.objects['hair_bun'];p,s,n=strandsof(hb);H=even(p,s,n,20);ln=np.linalg.norm(np.diff(H,axis=1),axis=2).sum(1);long_=ln>.05;print('>> hairs',len(H),'long',int(long_.sum()),'length',np.percentile(ln,[5,50,95]).round(3));KC=np.median(H[-4000:].reshape(-1,3),0);inK=np.linalg.norm(H-KC,axis=2).max(1)<.045;K0=H[inK&long_];H=H[long_&~inK];print('>> knot of',len(K0),'hairs round',KC.round(3))
ce=np.array([0,B.e[1]+.095,B.e[2]+.035]);kn=np.median(H[:,-1],0);far=np.linalg.norm(H[:,-1]-kn,axis=1)>.060;far|=H[...,2].min(1)<kn[2]-.040;print('>> knot',kn.round(3),'loose hairs',int(far.sum()));IN=np.nonzero(~far)[0];k=rs.choice(IN,11000,replace=False);P=H[k];U=P-ce;U/=np.linalg.norm(U,axis=2,keepdims=True);t=np.linspace(0,1,20);hm=hairmat('hairgame','#241a13','#574232');dp=np.linalg.norm(P-ce,axis=2)
w=.00075*rs.uniform(.7,1.3,len(P))[:,None]*np.interp(t,[0,.12,.9,1],[.5,1,1,.6])[None];hv=np.clip(.45+rs.normal(0,.15,len(P))[:,None]+0*t[None],.05,1);strands.fast('hair',P,U,w,w,hv,hm)
strands.LOCKS.clear();kt=mathutils.kdtree.KDTree(len(H));[kt.insert(V(q[3]),i) for i,q in enumerate(H)];kt.balance();left=~(far&(H[:,0,1]>=0));L=[];WD=[]
out_=np.linalg.norm(H-ce,axis=2).mean(1);
for i in np.r_[rs.choice(np.nonzero(far&(H[:,0,1]<0))[0],70,replace=False),rs.permutation(len(H))]:   # a lock is the middle of the hairs beside it; only hairs that lie on top make one
    if len(L)>=1500:break
    if not left[i]:continue
    j=[q[1] for q in kt.find_n(V(H[i,3]),16)];left[j[:9]]=False;L.append(H[i] if far[i] else H[j].mean(0)*.4+H[i]*.6);WD.append(.0017 if far[i] else .0036)
L=np.array(L);jj=np.linspace(0,19,6).round().astype(int);P=L[:,jj];U=P-ce;U/=np.linalg.norm(U,axis=2,keepdims=True);strands.LOCKS.append((P,U,np.array(WD)*rs.uniform(.7,1.2,len(P)),0));print('>> locks',len(P))
# the knot at the back is a piece of its own, wound close, with locks that go round it
k=rs.choice(len(K0),min(5200,len(K0)),replace=False);P=K0[k];U=P-KC;U/=np.linalg.norm(U,axis=2,keepdims=True)+1e-9;w=.00060*np.interp(t,[0,.1,.9,1],[.5,1,1,.4])[None]*np.ones((len(P),1));strands.fast('hairplait',P,U,w,w,np.clip(.45+rs.normal(0,.2,len(P))[:,None]+0*t[None],.05,1),hm)
k=rs.choice(len(K0),260,replace=False);a_=rs.randint(0,12,260);P=np.stack([K0[i][np.linspace(a,a+7,6).round().astype(int)] for i,a in zip(k,a_)]);U=P-KC;U/=np.linalg.norm(U,axis=2,keepdims=True)+1e-9;strands.LOCKS.append((P+U*.0012,U,.0017*rs.uniform(.7,1.2,len(P)),2))
from singlehair import LINE as HL
strands.LINE.update(ha=B.a.astype(np.float32),he=(B.z[:,2]-HL(B.z[:,1],abs(B.z[:,0]))).astype(np.float32),hz=B.z.astype(np.float32))   # where her hair begins, so that the solid hair goes under the skin there
np.savez('game/dyer_flow.npz',H[::3].astype(np.float32))
br=bpy.data.objects['brow_hair'];p,s,n=strandsof(br);Q=even(p,s,n,5);bvb=BVHTree.FromPolygons([V(q) for q in B.a],[tuple(map(int,q)) for q in B.f])
# the first inch of every hair at the forehead and the temples, laid on the skin: painted there, the hair begins as single hairs and not like the rim of a cap
G=even(p,s,n,2)[:0];HF=H[(H[:,0,1]<.045)&(H[:,0,2]>B.e[2]-.02)];d_=np.linalg.norm(np.diff(HF,axis=1),axis=2);cu=np.c_[np.zeros(len(HF)),np.cumsum(d_,1)];HP=[]
for q,c in zip(HF[::2],cu[::2]):
    for a in np.arange(0,.024,.0009):
        x=np.array([np.interp(a,c,q[:,i]) for i in range(3)]);h=bvb.find_nearest(V(x),.007)
        if h[0]:HP.append(np.array(h[0]))
HP=np.array(HP);print('>> hairline',len(HF),'hairs',len(HP),'points')
# the brows: the approved ones, which game3.py paints on the skin hair by hair, with some hairs of their own standing over the paint
D=even(p,s,n,14).reshape(-1,3);kt=mathutils.kdtree.KDTree(len(D));[kt.insert(V(q),i) for i,q in enumerate(D)];kt.balance()
dq=np.array([len(kt.find_range(V(q[2]),.0008)) for q in Q]);dq=np.maximum(dq-np.percentile(dq,35),0).astype(float);k=rs.choice(len(Q),260,replace=False,p=dq/dq.sum());X=[];F=[]
for i in k:
    a,b=Q[i,0],Q[i,4];u=np.array(bvb.find_nearest(V(Q[i,2]))[1]);w=np.cross(b-a,u);w*=.00012/np.linalg.norm(w);o_=u*.00022;j_=len(X);X+=[a-w+o_*.3,a+w+o_*.3,b+w*.35+o_,b-w*.35+o_];F.append((j_,j_+1,j_+2,j_+3))
bm=mat('browgame',lin('#40291c'),.6,spec=.2);obj('brow',np.array(X),F,bm)
for o in [o for o in bpy.data.objects if o.type=='CURVES' or o.name.startswith('COL')]:bpy.data.objects.remove(o)
tk('hair')
# ---- the skirt, the apron and the belt fall as they do in the finished figure, but with her feet side by side
src=open('standwoman.py').read();cut=lambda a,b:src[src.index(a):src.index(b)]
B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);R=Rig(B);K_,W_=R.weights(B.a1);a1p=B.a1
exec(cut('def hangs(','d_=np.load('));P2=None
exec(cut("d_=np.load('","bl=BVHTree.FromPolygons"));tk('sleeves')
exec(cut("o=bpy.data.objects['skirt'];P=co_(o);n,k=40,200","exec(open('womanshots.py')"));tk('cloth')
for q in list(bpy.data.objects):   # stitches finer than a dot of the picture only cost points
    if q.name.split('.')[0] in('veststitch','cuffstitch','apronstitch','hole'):bpy.data.objects.remove(q)
for m in M_:   # threads finer than a dot of the picture turn into a chequered pattern: the game draws its own close by
    if not m.use_nodes:continue
    fl=[x for x in m.node_tree.nodes if x.type=='MATH' and x.operation=='FLOOR']
    for x in fl:
        if not x.inputs[0].links:continue
        s=x.inputs[0].links[0].from_socket
        for l in list(s.links):t_=l.to_socket;m.node_tree.links.remove(l);t_.default_value=.32
    if fl:print('>> plain threads',m.name,len(fl))
bpy.data.objects['eyelet'].name='ringlet'   # (what begins with eye is taken for an eye)
for m_ in [q for q in bpy.data.objects['blouse'].modifiers if q.type=='SOLIDIFY']:bpy.data.objects['blouse'].modifiers.remove(m_)   # one sheet: the lining of a creased sleeve comes through it once both are light
for nm in('skirt','apron','pouch'):   # skirt and apron one sheet too, and all three with their faces outwards
    q=bpy.data.objects[nm]
    for m_ in [m_ for m_ in q.modifiers if m_.type=='SOLIDIFY']:q.modifiers.remove(m_)
    X=co_(q);fc=[tuple(f.vertices) for f in q.data.polygons];ax_=X.mean(0) if nm=='pouch' else np.array([X[:,0].mean()*0,.0,0]);s_=0
    for f in fc:
        c_=X[list(f)].mean(0)-ax_;c_=c_ if nm=='pouch' else c_*[1,1,0];s_+=np.cross(X[f[1]]-X[f[0]],X[f[2]]-X[f[0]])@c_
    if s_<0:q.data.flip_normals()
    print('>> faces',nm,'turned' if s_<0 else 'right')
sk_=bpy.data.objects['skirt'];ts=BVHTree.FromPolygons([V(p) for p in co_(sk_)],[tuple(f.vertices) for f in sk_.data.polygons]);bag=[q for q in bpy.data.objects if q.name.split('.')[0] in('pouch','flap','flapedge','strap') and np.linalg.norm(co_(q).mean(0)-co_(bpy.data.objects['pouch']).mean(0))<.12];X=co_(bpy.data.objects['pouch']);w=X.mean(0)*[1,1,0];w/=np.linalg.norm(w);dp_=[]
for p_ in X:
    h=ts.ray_cast(V(p_+w*.2),V(-w),.4)
    if h[0]:dp_.append((np.array(h[0])-p_)@w)
mv=max(np.percentile(dp_,96)+.002,0) if dp_ else 0;[put(q,co_(q)+w*mv) for q in bag];print('>> pouch out by',round(mv*1000,1),'mm',[q.name for q in bag])   # it hangs on the skirt, not in it
for q in bpy.data.objects:   # the buckle and the end of the belt lie over the apron
    if q.name.split('.')[0] in('buckle','belttail','keeper') and abs(co_(q)[:,0].mean())<.11:X=co_(q);w=X.mean(0)*[1,1,0];w/=np.linalg.norm(w);put(q,X+w*.0065)
g='game/dyer';bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(g+'.blend'),compress=True,copy=True)
np.savez(g+'.npz',a1=B.a1,f1=B.f1,c1=B.c1,fs1=B.fs1,a=B.a,z=B.z,f=B.f,e=B.e,R=B.R,hs=B.hs,m=B.m,browp=D.astype(np.float32),hairp=HP.astype(np.float32),**strands.locks());tk('saved')
if 'see' not in sys.argv:sys.exit()
from neutral import *
sc.camera=None;neutral(1.62,14,soft=True);turn(-30);shot('wg0.png',0,.87,6.2,122,500,860);turn(180);shot('wg1.png',0,.87,6.2,122,500,860);turn(-35);shot('wg2.png',0,1.40,3.,330,860,860);tile('wg.jpg',['wg0.png','wg1.png','wg2.png'],3);tk('done')
