"""the woman's finished face: brows and lid folds from three quarters of the change, mouth and chin from all of it, and the last repairs. Keeps the locked shape in woman_final.pkl. b.sh womanfinal.py full|quick[,flat][,view,...]"""
import os,sys,pickle,json;os.environ['REAL']='1';sys.path.insert(0,os.getcwd());A_=sys.argv[-1].split(',');sys.argv[-1]='wc'
from pose import *
from folk import *
from neutral import *
import woman,womanskin,wear,orc
from womanface import apart,settle,repair
from fine import rim,car,fsof
from body import nrm
FULL='full' in A_;SH=womanskin.SH
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
sc.camera=None;d_=pickle.load(open('shape_woman.pkl','rb'));B=type('B',(),{})();B.__dict__.update(d_);B.P=woman.person_('g');apart(B,10);a0=B.a.copy();B0=type('B',(),{})();B0.__dict__.update(B.__dict__);settle(B,1.,.001,.75);a1=B.a.copy();repair(B);e=B.e
B.n1=nrm(B.a1,B.f1);B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1])
d=np.linalg.norm(B.a-a0,axis=1);d2=np.linalg.norm(B.a-a1,axis=1);X=np.c_[abs(a0[:,0]),a0[:,1:]]-[0,0,e[2]];r=np.linalg.norm(X-[e[0],e[1],0],axis=1)/B.R
chk={k:round(float(d[m].max())*1000,3) for k,m in dict(eye_opening=(r<1.25)&(X[:,2]<.0050)&(X[:,2]>-.012),nose=(X[:,2]<.002)&(X[:,2]>-.0465)&(X[:,0]<.012),jaw_outline=(X[:,2]<-.050)&(X[:,0]>.050)).items()}
n0,n1=(np.cross(a[B.f[:,2]]-a[B.f[:,0]],a[B.f[:,3]]-a[B.f[:,1]]) for a in(a0,B.a));bad=int(((n0*n1).sum(1)<0).sum())
keep={k:v for k,v in B.__dict__.items() if k not in('P','bvh','m')};pickle.dump(keep,open('woman_final.pkl','wb'),4)
womanskin.coloured(B,False);SH.bun(B0,SH.strandmat('hairm',.68,.50,.45,.30));sc.cycles_curves.shape='RIBBONS'
c=np.zeros(len(B.a)*4,np.float32);bpy.data.objects['body'].data.attributes['Col'].data.foreach_get('color',c);c=c.reshape(-1,4)[:,:3];Z=B.z;red=lambda s:(lambda q:round(float((q[:,0]/q[:,1:].mean(1)).mean()),3))(c[(Z[:,0]*s>.040)&(Z[:,0]*s<.072)&(Z[:,2]>1.410)&(Z[:,2]<1.445)&(Z[:,1]<-.06)]);print('>> redness painted on each cheek',red(-1),red(1))
for o in bpy.data.objects:
    if o.name.split('.')[0]=='eye':
        n=len(o.data.vertices);v=np.zeros(n*3);o.data.vertices.foreach_get('co',v);v=v.reshape(-1,3);sd=1 if v[:,0].mean()>0 else -1;c_=e*[sd,1,1];v=(v-c_)@np.array(mathutils.Matrix.Rotation(-sd*math.atan(e[0]/3.3),3,'Z')).T+c_;o.data.vertices.foreach_set('co',v.ravel());o.data.update()
h=bpy.data.objects['brow_hair'];n=len(h.data.points);v=np.zeros(n*3,np.float32);h.data.position_data.foreach_get('vector',v);v=v.reshape(-1,3);v=np.c_[abs(v[:,0]),v[:,2]-e[2]];b=np.linspace(np.percentile(v[:,0],3),np.percentile(v[:,0],97),16);bn=[v[(v[:,0]>=s)&(v[:,0]<t),1] for s,t in zip(b[:-1],b[1:])];ml=[np.median(q) for q in bn]
mid=abs(Z[:,0])<.0009;near=lambda z_,yy:B.a[mid&(Z[:,1]<yy)][abs(Z[mid&(Z[:,1]<yy)][:,2]-z_).argmin()];sub=near(1.4027,-.148);mo=near(1.3780,-.142);cr=(abs(abs(Z[:,0])-.0315)<.0007)&(abs(Z[:,2]-1.3785)<.0012)&(Z[:,1]<-.10);mw=2*abs(B.a[cr,0]).mean()
O=dict(brow=max(ml)*1000,gap=2*v[:,0].min()*1000,nm=(sub[2]-mo[2])*1000,mw=mw*1000,mouth_z=(mo[2]-e[2])*1000,moved=chk,repair=round(float(d2.max())*1000,2),folded=bad,browthick=float(np.mean([np.percentile(q,90)-np.percentile(q,10) for q in bn]))*1000);json.dump(O,open('p5.json','w'));print('>>',O,flush=True)
c2=mat('c2',(.16,.16,.165),.85);P=wear.shirt(B,c2,sl=.10,bottom=.955,puff=.002,frames=0);orc.fit(B,P,1.15,1.20,.0025);build(P,'shirt',c2);[bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name.startswith('COL')]
neutral(1.62,48 if FULL else 14,soft=True);bpy.context.view_layer.update();k=1 if FULL else .5
VW=dict(front=(0,0,-.045,3.3,390,900,1080),three=(-38,-.02,-.045,3.3,390,900,1080),side=(-90,-.062,-.045,3.3,390,900,1080),brows=(0,0,.014,3.0,1000,1300,560),browl=(-24,-.030,.012,3.0,1900,1100,800),lip=(0,0,-.058,3.0,1700,1100,800),lip3=(-38,-.075,-.058,3.0,1700,1100,800))
W_=[q for q in A_ if q in VW] or list(VW)
if 'flat' in A_:   # even light from everywhere: what is still red then is in the skin
    L=[o for o in bpy.data.objects if o.type=='LIGHT'];[setattr(o,'hide_render',True) for o in L];w=sc.world.node_tree.nodes['Background'].inputs;s0=w[1].default_value,tuple(w[0].default_value);w[0].default_value=(1,1,1,1);w[1].default_value=.95;turn(0);shot('p5_flat.png',0,e[2]-.045,3.3,390,int(900*k),int(1080*k));w[1].default_value=s0[0];w[0].default_value=s0[1];[setattr(o,'hide_render',False) for o in L]
eyelight()
for n_ in W_:a,x,z,dd,l,w,h_=VW[n_];turn(a);shot(f'p5_{n_}.png',0,e[2]+z,dd,l,int(w*k),int(h_*k),x=x)
print('>> done',flush=True)
