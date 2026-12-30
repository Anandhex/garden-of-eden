"""the dressed orc made ready for the game: standing with his arms out, the fur collar as flat tufts instead of 46,000 single hairs, and darker brows and eye sockets so that his look carries across a street. b.sh orcgame.py; then one.sh orcman"""
import os,sys,pickle;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));sys.argv[-1]='orc'
from pose import *
import orc,strands
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('stand_a.blend'));sc=bpy.context.scene
B=type('B',(),{})();B.__dict__.update(pickle.load(open('stand_a.pkl','rb')));rs=np.random.RandomState(4)
bm=bpy.data.objects['cowl'];dg=bpy.context.evaluated_depsgraph_get();bv=BVHTree.FromObject(bm,dg);HP=[]
for o in [o for o in bpy.data.objects if o.type=='CURVES']:   # every hair of the collar: root to tip
    n=len(o.data.points);p=np.zeros(n*3,np.float32);o.data.position_data.foreach_get('vector',p);C=len(o.data.curves);assert n%C==0;HP.append(p.reshape(C,n//C,3).astype(float));bpy.data.objects.remove(o)
def even(P,m=6):
    t=np.linspace(0,P.shape[1]-1,m);i=np.minimum(t.astype(int),P.shape[1]-2);f=(t-i)[None,:,None];return P[:,i]*(1-f)+P[:,i+1]*f
H=np.concatenate([even(p) for p in HP]);N_=int(os.environ.get('TUFTS',3200));kt=mathutils.kdtree.KDTree(len(H));[kt.insert(V(p),i) for i,p in enumerate(H[:,0])];kt.balance()
left=np.ones(len(H),bool);L=[]
for i in rs.permutation(len(H)):   # a tuft is the middle of the hairs that grow round one place, and no two grow from the same place
    if len(L)>=N_:break
    if not left[i]:continue
    j=[q[1] for q in kt.find_n(V(H[i,0]),14)];left[j[:7]]=False;L.append(H[j].mean(0)*.45+H[i]*.55)
P=np.array(L);h=[bv.find_nearest(V(p)) for p in P[:,0]];U=np.array([list(q[1]) for q in h]);U*=np.sign(((P[:,0]-P[:,0].mean(0))*U).sum(1))[:,None];P+=U[:,None]*(.0045*np.minimum(1,np.linspace(0,1,6)*4))[None,:,None];strands.LOCKS.append((P,np.repeat(U[:,None],6,1),.0098*rs.uniform(.7,1.3,len(P)),1));print('>> tufts',len(P),'from hairs',len(H))
# his look: the brows and the hollows of the eyes a little darker
b=bpy.data.objects['body'];n=len(b.data.vertices);v=np.zeros(n*3);b.data.vertices.foreach_get('co',v);v=v.reshape(-1,3);R=B.R;q=(np.c_[abs(v[:,0]),v[:,1:]]-B.e)/R
sock=np.exp(-((q[:,0]+.15)/1.55)**2-((q[:,2]-.55)/.95)**2)+.55*np.exp(-((q[:,0]+.1)/1.3)**2-((q[:,2]+.95)/.45)**2)+.45*np.exp(-(v[:,0]/.010)**2-((q[:,2]-1.0)/1.0)**2);sock=np.clip(sock,0,1)*(v[:,1]<B.e[1]+.02)
at=b.data.attributes['Col'];c=np.zeros(len(at.data)*4,np.float32);at.data.foreach_get('color',c);c=c.reshape(-1,4);assert len(c)==n,at.domain;c[:,:3]*=1-np.array([.46,.44,.36])*sock[:,None];at.data.foreach_set('color',c.ravel())
for m in {m for o in bpy.data.objects if o.name.startswith('brow') for m in o.data.materials}:
    i=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED').inputs['Base Color'];print('>> brow colour',[round(x,3) for x in i.default_value],bool(i.links))
    if not i.links:i.default_value=(*[x*.75 for x in i.default_value[:3]],1)
for o in bpy.data.objects:   # what lies under the kilt has its colour, so that nothing dark shows through its folds
    if o.name.startswith('trousers'):o.data.materials.clear();o.data.materials.append(bpy.data.materials['kiltm'])
m=bpy.data.materials['furhide'];q=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED');print('>> hide',[round(x,3) for x in q.inputs['Base Color'].default_value],bool(q.inputs['Base Color'].links))   # the hide under the fur is as dark as the fur and has no shine
for i,x in(('Base Color',(.030,.019,.012,1)),('Roughness',.95),('Metallic',0)):
    for l in list(q.inputs[i].links):m.node_tree.links.remove(l)
    q.inputs[i].default_value=x
[bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name.split('.')[0] in('helmtooth','cord')]   # the string of teeth lies buried in the fur, where nobody sees it
for o in bpy.data.objects:   # the iron on the broken tusk is painted apart from the bone inside it
    if o.name.startswith('tuskcap'):o.name='tuskcaptie'
m=(v[:,2]>.585)&(v[:,2]<.955)&(abs(v[:,0])<.24);w=np.zeros(n);w[m]=1;w*=ss(.585,.68,v[:,2])*(1-ss(.90,.955,v[:,2]));j=np.clip((v[:,2]/.01).astype(int),0,199)*2+(v[:,0]>0);nj=np.maximum(np.bincount(j[m],minlength=400),1);ce=np.stack([np.bincount(j[m],v[m,i],400)/nj for i in(0,1)],1)[j];d=v[:,:2]-ce;L_=np.linalg.norm(d,axis=1)[:,None]+1e-9;v[:,:2]-=d/L_*np.minimum(.014*w[:,None],L_*.3);b.data.vertices.foreach_set('co',v.ravel());b.data.update()   # the thighs stand back a little, so that no leg comes through the kilt when he walks
g='game/orcman';[os.remove(f) for f in(g+'_flow.npz',) if os.path.exists(f)];bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(g+'.blend'),compress=True,copy=True)
np.savez(g+'.npz',a1=B.a1,f1=B.f1,c1=B.c1,fs1=B.fs1,a=B.a,z=B.z,f=B.f,e=B.e,R=B.R,hs=B.hs,m=B.m,**strands.locks());print('>> saved')
