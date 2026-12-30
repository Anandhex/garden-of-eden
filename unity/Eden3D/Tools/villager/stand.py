"""the old standard-bearer, dressed and standing: fur collar, worn leather kilt, belt, strap, bracers, boots, and a torn banner on a heavy pole that he leans on with both hands. b.sh stand.py quick | full[,views]"""
import os,sys;os.environ['REAL']='1';sys.path.insert(0,os.getcwd());A_=sys.argv[-1].split(',');sys.argv[-1]='orc'
from pose import *
from folk import *
from neutral import *
from more import *
from grip import Rig,un,rot
import bmesh
import orc,orcskin,pickle,time
from orcskin import _nodes
from singlehair import curves,strandmat
T0=time.time();tk=lambda s:print('>>',s,round(time.time()-T0),flush=True)
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
sc.camera=None;CK='shape_orc.pkl';SRC=['orc.py','fine.py','body.py','head.py']
if os.path.exists(CK) and os.path.getmtime(CK)>max(map(os.path.getmtime,SRC)):B=type('B',(),{})();B.__dict__.update(pickle.load(open(CK,'rb')));B.P=orc.ORC
else:
    B=make(orc.ORC);orc.finish(B);d={}
    for k,v in B.__dict__.items():
        try:pickle.dumps(v);d[k]=v
        except Exception:pass
    d.pop('P',None);pickle.dump(d,open(CK,'wb'),4)
B.zm=lambda q:np.interp(q,B.zt[0],B.zt[1])+np.minimum(np.asarray(q)-B.zt[0][0],0)
if not hasattr(B,'bvh'):B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1])
if not hasattr(B,'c2b'):B.c2b=lambda q:(lambda i:B.a1[i]+(np.array(q,float)-B.c1[i]))(np.linalg.norm(B.c1-np.array(q,float),axis=1).argmin())
# ---- materials
def oldleather(name,base,worn,dark='#1a120b',scale=1.,rough=.56,dirt=0.,deep=1.,cuts=0.):
    """leather that has been worn for thirty years: rubbed pale on edges and folds, cracked, scratched, stained, dusty towards the ground"""
    m=mat(name,rough=rough,spec=.35);b,l,nn,ma,rg,mix,tex,bump=_nodes(m);ge=nn('NewGeometry').outputs['Pointiness'];big=tex('Noise',7*scale);md=tex('Noise',38*scale);fi=tex('Noise',420);gr=tex('Voronoi',520,feature='DISTANCE_TO_EDGE');cr=ma('MULTIPLY',rg(tex('Voronoi',150*scale,(1,1,.45),feature='DISTANCE_TO_EDGE'),.0,.030,1.,0.),rg(tex('Noise',21*scale),.56,.70))
    line=lambda v,w:rg(ma('ABSOLUTE',ma('SUBTRACT',v,.5)),.0,w,1.,0.);s1=ma('MULTIPLY',line(tex('Noise',46*scale,(1,1,.10)),.010),rg(tex('Noise',13*scale),.50,.62));s2=ma('MULTIPLY',line(tex('Noise',60*scale,(.12,.3,1.2)),.008),rg(tex('Noise',17*scale),.52,.64));sc_=ma('MAXIMUM',s1,s2)
    if cuts:sc_=ma('MAXIMUM',sc_,ma('MULTIPLY',ma('MAXIMUM',ma('MULTIPLY',line(tex('Noise',34*scale,(.10,.6,1.6)),.016),rg(tex('Noise',11*scale),.42,.52)),ma('MULTIPLY',line(tex('Noise',52*scale,(.7,.16,1.4)),.012),rg(tex('Noise',15*scale),.44,.56))),cuts))
    c=mix(ma('MULTIPLY',rg(big,.30,.75),.55),base,dark);c=mix(ma('MULTIPLY',rg(md,.40,.80),.22),c,worn);c=mix(ma('MULTIPLY',ma('MULTIPLY',rg(ge,.505,.565),rg(fi,.25,.65)),.85),c,worn);c=mix(ma('MULTIPLY',sc_,.60),c,worn);c=mix(ma('MULTIPLY',cr,.8*deep),c,dark)
    if dirt:
        z=nn('SeparateXYZ');co=nn('NewGeometry');l.new(co.outputs['Position'],z.inputs[0]);du=ma('MULTIPLY',rg(ma('ADD',z.outputs[2],ma('MULTIPLY',ma('SUBTRACT',md,.5),.35*dirt)),.0,dirt,1.,0.),rg(fi,.2,.6,.45,1.));c=mix(ma('MULTIPLY',ma('MULTIPLY',du,.70),rg(tex('Noise',19),.36,.62,.25,1.)),c,'#65563f')
    l.new(c,b.inputs['Base Color']);l.new(ma('ADD',rough-.10,ma('MULTIPLY',md,.25)),b.inputs['Roughness']);bump(ma('SUBTRACT',ma('ADD',ma('MULTIPLY',rg(gr,0,.35),.22),ma('MULTIPLY',md,.5)),ma('ADD',ma('MULTIPLY',cr,.9*deep),ma('MULTIPLY',sc_,.5))),.0011);return ao(m,.030,'#0f0a06',.55)
kiltm=oldleather('kiltm','#54402c','#94744f',deep=1.2);beltm=oldleather('beltm','#33231a','#7a5a3e',scale=1.6);strapm=oldleather('strapm','#3d2a1d','#86643f',scale=1.6);bracem=oldleather('bracem','#46311f','#8d6b45',scale=1.5);bootm=oldleather('bootm','#2f231a','#75593d',scale=1.5,dirt=.20,cuts=1.);solem=oldleather('solem','#3a2c1f','#8a7252',scale=1.6,dirt=.05,cuts=1.,deep=1.4);patchm=oldleather('patchm','#6a4e33','#a88760',scale=1.8);iron=orcskin.bandmat();thread=mat('thread',lin('#a08a64'),.8)
char=cloth_('char','#39342d')
KEEP='stand_a';RE='re' in A_ and os.path.exists(KEEP+'.blend')
if not RE:
    exec(open('standclothes.py').read())
    if getattr(B,'col',None):bpy.data.objects.remove(B.col);B.col=None
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(KEEP+'.blend'),copy=True);d={}
    for k,v in B.__dict__.items():
        try:pickle.dumps(v);d[k]=v
        except Exception:pass
    pickle.dump(d,open(KEEP+'.pkl','wb'),4)
else:   # the dressed figure is kept, so that a new pose is quick to try
    B=type('B',(),{})();B.__dict__.update(pickle.load(open(KEEP+'.pkl','rb')));B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1])
    with bpy.data.libraries.load(os.path.abspath(KEEP+'.blend')) as (a_,b_):b_.objects=a_.objects
    [sc.collection.objects.link(o) for o in b_.objects if o];iron=bpy.data.materials['band']
# ---- he stands
B.zm=lambda q:np.interp(q,B.zt[0],B.zt[1])+np.minimum(np.asarray(q)-B.zt[0][0],0)
R=Rig(B);tk('joints');SZ=.79;RP=.0205;top,foot=np.array([-.215,-.300,2.60]),np.array([-.085,-.530,0.])   # SZ: he is drawn at 1.74 m and stands 2.2 m tall in the game
ax=un(top-foot);R.solve(ax,foot,{-1:(1.395,(.30,-1.,0),(-.95,.10,-.8)),1:(1.130,(-.95,-.55,0),(.85,.10,-1))},{1:((.0,.030,0),14),-1:((-.030,-.105,0),32)},hips=(.074,.066,-.034),lean=25,roll=7,tilt=-13,yaw=-27,head=(22,0,-4),rp=RP)
R.pose(low=('kilt','patch','gash','kiltstitch','trousers'));tk('posed')
body=bpy.data.objects['body']
def bv_(o):dg=bpy.context.evaluated_depsgraph_get();return BVHTree.FromObject(o,dg)
bb=bv_(body)
co_=lambda o:np.array([v.co for v in o.data.vertices])
def off(o,g,wrap=False):
    """keeps cloth this far from the skin"""
    P=co_(o);Q=P.copy()
    for i,p in enumerate(P):
        h=bb.find_nearest(V(p),.06)
        if h[0]:
            d=(V(p)-h[0]).dot(h[1])
            if wrap:Q[i]=h[0]+h[1]*g
            elif d<g:Q[i]=p+np.array(h[1])*(g-d)
    o.data.vertices.foreach_set('co',Q.ravel());o.data.update();return P,Q-P
off(bpy.data.objects['trousers'],.0018,True);KP,KD=off(bpy.data.objects['kilt'],.0075);
def cinch(main,rest,gap,reach=.016,most=.030,fade=None):
    """pulls a band tight: it goes in by the smallest gap round about, and all that is fixed to it goes with it"""
    pick=lambda names:[o for o in bpy.data.objects if o.type=='MESH' and o.name.split('.')[0] in names]
    for o in pick((main,)):
        P=co_(o);H=[bb.find_nearest(V(p)) for p in P];D=np.array([(V(p)-h[0]).dot(h[1]) for p,h in zip(P,H)]);N=np.array([list(h[1]) for h in H]);kt=mathutils.kdtree.KDTree(len(P));[kt.insert(V(p),i) for i,p in enumerate(P)];kt.balance();near=[[q[1] for q in kt.find_range(V(p),reach)] for p in P];G=np.array([D[q].min() for q in near]);G=np.array([G[q].mean() for q in near]);G=np.array([G[q].mean() for q in near]);NN=np.array([N[q].mean(0) for q in near]);NN/=np.linalg.norm(NN,axis=1)[:,None]+1e-9;M=-NN*np.clip(G-gap,-.006,most)[:,None]*(ss(*fade,P[:,2])[:,None] if fade else 1);o.data.vertices.foreach_set('co',(P+M).ravel());o.data.update();print('>> cinched',o.name,'by',round(float(np.clip(G-gap,-.006,most).mean())*1000,1),'mm, most',round(float(np.clip(G-gap,-.006,most).max())*1000,1))
        for r in pick(rest):
            q=co_(r);h=[kt.find(V(x)) for x in q]
            if np.median([x[2] for x in h])<.045:r.data.vertices.foreach_set('co',np.array([a+M[x[1]] for a,x in zip(q,h)]).ravel());r.data.update()
cinch('belt',('belttail','keeper','rivet','hole','buckle'),.0062,.022)
cinch('bracer',('braceredge','strapring','buckle'),.0012);cinch('bracer',('braceredge','strapring','buckle'),.0008,.007,.012);cinch('bootleg',('bootcuff',),.0012,.012,fade=(.26,.33));cinch('bootleg',('bootcuff',),.0003,.005,.012,fade=(.30,.34))
BT=np.concatenate([co_(o) for o in bpy.data.objects if o.name.split('.')[0]=='belt'])
for v in bpy.data.objects['kilt'].data.vertices:   # its top edge stays under the belt
    m=np.hypot(BT[:,0]-v.co.x,BT[:,1]-v.co.y)<.030
    if m.any() and v.co.z>BT[m,2].min()+.008:
        h=bb.find_nearest(v.co,.06);v.co.z=min(v.co.z,BT[m,2].max()-.010)
        if h[0]:v.co=V((h[0].x+h[1].x*.0022,h[0].y+h[1].y*.0022,v.co.z))
kt=mathutils.kdtree.KDTree(len(KP));[kt.insert(V(p),i) for i,p in enumerate(KP)];kt.balance()
for o in bpy.data.objects:   # patches, cuts and stitches go with the leather they sit on
    if o.name.split('.')[0] in('patch','gash','kiltstitch'):
        P=co_(o);o.data.vertices.foreach_set('co',np.array([p+np.mean([KD[q[1]] for q in kt.find_n(V(p),4)],0) for p in P]).ravel());o.data.update()
def snug(names,gap=.0006,reach=.028,most=.045):
    """what is pulled tight lies on the skin: each part goes in by the gap under it"""
    for o in bpy.data.objects:
        if o.type!='MESH' or not o.name.startswith(names):continue
        P=np.array([v.co for v in o.data.vertices]);D=np.zeros(len(P));N=np.zeros_like(P)
        for i,p in enumerate(P):
            h=bb.find_nearest(V(p));d=(V(p)-h[0]);D[i]=d.length*(1 if d.dot(h[1])>0 else -1);N[i]=h[1]
        kt=mathutils.kdtree.KDTree(len(P));[kt.insert(V(p),i) for i,p in enumerate(P)];kt.balance();G=np.array([min(D[q[1]] for q in kt.find_range(V(p),reach)) for p in P]);G2=np.array([np.mean([G[q[1]] for q in kt.find_range(V(p),reach)]) for p in P]);NN=np.array([np.mean([N[q[1]] for q in kt.find_range(V(p),reach*.6)],0) for p in P]);NN/=np.linalg.norm(NN,axis=1)[:,None]+1e-9
        dn=np.clip(G2-gap,-.012,most)
        for i,p in enumerate(P-NN*dn[:,None]):   # its ends go down behind the belt, never through it
            h=tb.find_nearest(V(p),.03)
            t_=TZ(p)
            if h[0] and p[2]<t_-.004:dn[i]+=.012*ss(t_-.004,t_-.012,p[2])
        P-=NN*dn[:,None];o.data.vertices.foreach_set('co',P.ravel());o.data.update()
        for r in bpy.data.objects:   # its rivets and its buckle go with it
            if r.type=='MESH' and r.name.split('.')[0] in('rivet','buckle'):
                q=co_(r);h=[kt.find(V(x)) for x in q]
                if np.median([x[2] for x in h])<.030:r.data.vertices.foreach_set('co',np.array([a-NN[x[1]]*dn[x[1]] for a,x in zip(q,h)]).ravel());r.data.update()
tb=bv_(bpy.data.objects['belt']);BT=np.concatenate([co_(o) for o in bpy.data.objects if o.name.split('.')[0]=='belt'])
def TZ(p):d=np.hypot(BT[:,0]-p[0],BT[:,1]-p[1]);return BT[d<d.min()+.012,2].max()
for o in bpy.data.objects:   # no stitch crosses the belt, and the cuts lie in the leather
    nm=o.name.split('.')[0]
    if nm=='kiltstitch':
        b_=bmesh.new();b_.from_mesh(o.data);dl=[v for v in b_.verts if (lambda m:m.any() and v.co.z>BT[m,2].min()-.004)(np.hypot(BT[:,0]-v.co.x,BT[:,1]-v.co.y)<.035)];bmesh.ops.delete(b_,geom=dl,context='VERTS');b_.to_mesh(o.data);b_.free()
    if nm=='gash':
        kb=bv_(bpy.data.objects['kilt'])
        for v in o.data.vertices:
            h=kb.find_nearest(v.co,.03)
            if h[0]:d=(v.co-h[0]);v.co=h[0]+d*(min(d.length,.0008)/max(d.length,1e-6))
kb=bv_(bpy.data.objects['kilt'])
for o in bpy.data.objects:   # every stitch lies on the leather, also where the kilt turns sharply
    if o.name.split('.')[0]=='kiltstitch':
        P=co_(o)
        for i,p in enumerate(P):
            h=kb.find_nearest(V(p),.08)
            if h[0]:
                d=V(p)-h[0];l_=d.length
                if l_>.0016:P[i]=np.array(h[0]+d*(.0016/l_))
        o.data.vertices.foreach_set('co',P.ravel());o.data.update()
snug(('baldric',));
import bmesh
BT=np.concatenate([co_(o) for o in bpy.data.objects if o.name.split('.')[0]=='belt'])
for o in bpy.data.objects:   # the strap ends behind the belt
    if o.name.startswith('baldric'):
        b_=bmesh.new();b_.from_mesh(o.data);dl=[]
        for v in b_.verts:
            m=np.hypot(BT[:,0]-v.co.x,BT[:,1]-v.co.y)<.045
            if m.any() and v.co.z<BT[m,2].max()-.034:dl.append(v)
        bmesh.ops.delete(b_,geom=dl,context='VERTS');b_.to_mesh(o.data);b_.free()
tk('fitted')
# ---- the standard
old_=set(bpy.data.objects);foot0,RP0=foot,RP;foot,RP=foot/SZ,RP/SZ;exec(open('banner.py').read());foot,RP=foot0,RP0
for o in set(bpy.data.objects)-old_:
    if o.type=='CURVES':
        c=o.data.position_data;v=np.zeros(len(c)*3,np.float32);c.foreach_get('vector',v);c.foreach_set('vector',v*SZ);r=o.data.attributes['radius'].data;w=np.zeros(len(r),np.float32);r.foreach_get('value',w);r.foreach_set('value',w*SZ)
    else:
        v=np.zeros(len(o.data.vertices)*3);o.data.vertices.foreach_get('co',v);o.data.vertices.foreach_set('co',v*SZ)
        for q in o.modifiers:
            if q.type=='SOLIDIFY':q.thickness*=SZ
tk('banner')
exec(open('standshots.py').read())
