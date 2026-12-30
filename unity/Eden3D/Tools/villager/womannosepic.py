"""the woman's new nose and brows beside the last version, in grey and in colour. b.sh womannosepic.py quick|full,old|new,grey|colour[,view...]"""
import os,sys,pickle;os.environ['REAL']='1';sys.path.insert(0,os.getcwd());A_=sys.argv[-1].split(',');sys.argv[-1]='wc'
from pose import *
from folk import *
from neutral import *
import woman,womanskin,wear,orc
FULL='full' in A_;SH=womanskin.SH;who='new' if 'new' in A_ else 'old';GREY='grey' in A_
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
sc.camera=None;B=type('B',(),{})();[B.__dict__.update(pickle.load(open(q,'rb'))) for q in('shape_woman.pkl','woman_final.pkl')];B.P=woman.person_('g');e=B.e;a0=B.a.copy()
from body import nrm
B.n1=nrm(B.a1,B.f1);B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1])
B0=type('B',(),{})();B0.__dict__.update(B.__dict__)
if who=='new':
    from womannose import nose
    nose(B);n0,n1=(np.cross(a[B.f[:,2]]-a[B.f[:,0]],a[B.f[:,3]]-a[B.f[:,1]]) for a in(a0,B.a));d=np.linalg.norm(B.a-a0,axis=1);p=a0-[0,0,e[2]];ax=abs(p[:,0]);rr=np.linalg.norm(np.c_[ax,a0[:,1:]]-e,axis=1)/B.R
    say=lambda n,m:print('>>',n,'moved at most',round(float(d[m].max())*1000,2),'mm')
    say('eye opening',rr<1.25);say('nostril openings and below',(p[:,2]<-.0425)&(p[:,2]>-.052)&(ax<.012));say('mouth and chin',p[:,2]<-.056);say('widest place of the nose',(abs(ax-.0165)<.0008)&(abs(p[:,2]+.040)<.003)&(p[:,1]<-.12));print('>> skin turned over',int(((n0*n1).sum(1)<0).sum()))
    pickle.dump({k:v for k,v in B.__dict__.items() if k not in('P','bvh','m')},open('woman_nose.pkl','wb'),4)
CL=next((q for q in A_ if q.startswith('close')),'');B.browclose=float(CL[5:] or 0)/2000;AR=next((q for q in A_ if q.startswith('arch')),'');B.browarch=float(AR[4:] or 0)/1000;CL+=AR;womanskin.coloured(B,False);SH.bun(B0,SH.strandmat('hairm',.68,.50,.45,.30));sc.cycles_curves.shape='RIBBONS'
for o in bpy.data.objects:
    if o.name.split('.')[0]=='eye':
        n=len(o.data.vertices);v=np.zeros(n*3);o.data.vertices.foreach_get('co',v);v=v.reshape(-1,3);sd=1 if v[:,0].mean()>0 else -1;c_=e*[sd,1,1];v=(v-c_)@np.array(mathutils.Matrix.Rotation(-sd*math.atan(e[0]/3.3),3,'Z')).T+c_;o.data.vertices.foreach_set('co',v.ravel());o.data.update()
c2=mat('c2',(.16,.16,.165),.85);P=wear.shirt(B,c2,sl=.10,bottom=.955,puff=.002,frames=0);orc.fit(B,P,1.15,1.20,.0025);build(P,'shirt',c2);[bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name.startswith('COL')]
neutral(1.62,40 if FULL else 12,soft=True)
if GREY:
    g=mat('plain',(.40,.40,.40),.62,spec=.35)
    for o in bpy.data.objects:
        if o.type in('MESH','CURVES') and o.name.split('.')[0] not in('bg','TURN','brow_hair','shirt','lash'):
            o.data.materials.clear();o.data.materials.append(g)
bpy.context.view_layer.update();k=1 if FULL else .5
VW=dict(front=(0,0,-.022,3.3,560,900,1080,0),three=(-38,-.062,-.022,3.3,560,900,1080,0),three2=(38,.062,-.022,3.3,560,900,1080,0),side=(-90,-.085,-.022,3.3,560,900,1080,0),below=(0,0,-.020,2.0,340,900,1080,-1.25),flat=(0,0,-.022,3.3,560,900,1080,0),brows=(0,0,.012,3.0,1000,1300,560,0))
W_=[q for q in A_ if q in VW] or [q for q in VW if not(GREY and q in('flat','brows'))]
if not GREY:eyelight()
for n_ in W_:
    a,x,z,dd,l,w,h_,up=VW[n_];turn(a)
    if n_=='flat':L=[o for o in bpy.data.objects if o.type=='LIGHT' and not o.hide_render];[setattr(o,'hide_render',True) for o in L];q=sc.world.node_tree.nodes['Background'].inputs;s0=q[1].default_value,tuple(q[0].default_value);q[0].default_value=(1,1,1,1);q[1].default_value=.95
    shot(f"wn_{who}{CL}_{'g' if GREY else 'c'}_{n_}.png",0,e[2]+z,dd,l,int(w*k),int(h_*k),x=x,up=up)
    if n_=='flat':q[1].default_value=s0[0];q[0].default_value=s0[1];[setattr(o,'hide_render',False) for o in L]
print('>> done',flush=True)
