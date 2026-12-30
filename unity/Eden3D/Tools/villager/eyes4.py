"""the woman with her eyes set further apart: each eye, its socket, lids, folds, tear duct and brow move outward as one piece, the bridge widens, and the rest of the face stays. Run close.py wg first, which keeps the finished shape. b.sh eyes4.py full|quick[,percent...]"""
import os,sys,pickle,json;os.environ['REAL']='1';sys.path.insert(0,os.getcwd());A_=sys.argv[-1].split(',');sys.argv[-1]='wc'
from pose import *
from folk import *
from neutral import *
import woman,womanskin,wear,orc
from fine import rim,car
FULL='full' in A_;PC=[int(q) for q in A_ if q.isdigit()] or [0,5,8,10];OUT={}
def apart(B,pc):
    """each eye goes outward by half the growth; nothing in the socket is stretched"""
    e,R=B.e.copy(),B.R;s=e[0]*pc/100
    for v_ in('a','a1'):
        p=getattr(B,v_);x=abs(p[:,0]);y,z=p[:,1],p[:,2]-e[2];sil=np.max(x[(abs(z)<.006)&(y<e[1]+.055)&(y>e[1]+.02)])
        i0,o0=e[0]-1.24*R,e[0]+1.60*R;D=np.sqrt((np.maximum(0,i0-x)/i0)**2+(np.maximum(0,-z-1.30*R)/.021)**2+(np.maximum(0,x-o0)/max(.012,sil-.001-o0))**2+(np.maximum(0,z-.026)/.036)**2);w=(1-ss(0,1,D))*(1-ss(e[1]+.016,e[1]+.050,y));q=p.copy();q[:,0]+=np.sign(p[:,0])*w*s;setattr(B,v_,q)
    B.e=e+[s,0,0];B.apart=s;return s
def corners(B):
    """what is seen of each eye from straight in front, tear duct included: its inner and outer corner and its height"""
    f=B.f;bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in f]);rw=B.rw[:,0][f].mean(1);o=[]
    for sd in(-1,1):
        X=np.arange(-1.9*B.R,1.9*B.R,.00012);Z=np.arange(-1.0*B.R,1.0*B.R,.00012);M=np.zeros((len(Z),len(X)),bool)
        for i,z in enumerate(Z):
            for j,x in enumerate(X):
                h=bv.ray_cast(V((sd*(B.e[0]+x),-1.,B.e[2]+z)),V((0,1,0)));q=B.R**2-x*x-z*z
                M[i,j]=(q>0 and (h[0] is None or B.e[1]-math.sqrt(q)<h[0][1])) or (h[2] is not None and -3.2<rw[h[2]]<-.42)
        c=np.nonzero(M.any(0))[0];a,b=c[0],c[-1];za=Z[np.nonzero(M[:,a:a+4].any(1))[0]].mean();zb=Z[np.nonzero(M[:,b-3:b+1].any(1))[0]].mean();o.append((np.array([B.e[0]+X[a],0,za]),np.array([B.e[0]+X[b],0,zb]),M.sum(0).max()*.00012))
    return o
for pc in PC:
    for q in list(bpy.data.objects):bpy.data.objects.remove(q)
    sc.camera=None;RULE.clear();B=type('B',(),{})();B.__dict__.update(pickle.load(open('shape_woman.pkl','rb')));B.P=woman.person_('g');a0=B.a.copy();e0=B.e.copy();B0=type('B',(),{})();B0.__dict__.update(B.__dict__);s=apart(B,pc)
    from body import nrm
    if hasattr(B,'n1'):B.n1=nrm(B.a1,B.f1)
    B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1])
    if pc==0:np.savez('eye0.npz',a=a0)
    d=np.linalg.norm(B.a-a0,axis=1);z=B.a-[0,0,B.e[2]];chk={n:round(float(d[m].max())*1000,3) for n,m in dict(nose_tip=(abs(z[:,0])<.020)&(z[:,2]<-.034),cheek_and_below=z[:,2]<-.036,outline=abs(z[:,0])>.0665).items()}
    womanskin.coloured(B,False);SH=womanskin.SH;SH.bun(B0,SH.strandmat('hairm',.68,.50,.45,.30));sc.cycles_curves.shape='RIBBONS'
    # both eyes look at one point, straight ahead at the camera's distance
    for o in bpy.data.objects:
        if o.name.split('.')[0]=='eye':
            n=len(o.data.vertices);v=np.zeros(n*3);o.data.vertices.foreach_get('co',v);v=v.reshape(-1,3);sd=1 if v[:,0].mean()>0 else -1;c=B.e*[sd,1,1];t=-sd*math.atan(B.e[0]/3.3);v=(v-c)@np.array(mathutils.Matrix.Rotation(t,3,'Z')).T+c;o.data.vertices.foreach_set('co',v.ravel());o.data.update()
    C=corners(B);x=abs(B.a[:,0]);ear=np.zeros(len(B.a),bool);from fine import fsof
    ear[np.unique(B.f[fsof(B)==29])]=1;m=(abs(B.a[:,2]-B.e[2])<.0025)&~ear;fw=B.a[m,0].max()-B.a[m,0].min();mf=m&(B.a[:,1]<B.e[1]+.045);fw2=B.a[mf,0].max()-B.a[mf,0].min()
    pd=2*(B.e[0]-B.R*math.sin(math.atan(B.e[0]/3.3)));ig=C[1][0][0]+C[0][0][0];ew=np.mean([np.linalg.norm(c[1][[0,2]]-c[0][[0,2]]) for c in C]);tilt=np.mean([math.degrees(math.atan2(c[1][2]-c[0][2],abs(c[1][0])-abs(c[0][0]))) for c in C])
    # the gap between lid and ball: how far the inner edge of the lid stands off the ball
    lm=(B.rw[:,0]<-.8)&(B.rw[:,0]>-1.2)&(B.rw[:,0]<8);P=np.c_[abs(B.a[:,0]),B.a[:,1:]]-B.e;r=np.linalg.norm(P[lm],axis=1)/B.R
    OUT[pc]=dict(pd=pd*1000,face=fw*1000,face_front=fw2*1000,inner=ig*1000,eye=ew*1000,tilt=tilt,open=np.mean([c[2] for c in C])*1000,lid=[float(np.percentile(r,5)),float(np.percentile(r,95))],moved=chk,shift=s*1000);print('>>',pc,OUT[pc],flush=True)
    if 'num' in A_:continue
    c2=mat('c2',(.16,.16,.165),.85);P=wear.shirt(B,c2,sl=.10,bottom=.955,puff=.002,frames=0);orc.fit(B,P,1.15,1.20,.0025);build(P,'shirt',c2)
    if getattr(B,'col',None):
        try:bpy.data.objects.remove(B.col)
        except Exception:pass
    neutral(1.62,48 if FULL else 12,soft=True);bpy.context.view_layer.update();eyelight();N=[]
    for i,a in enumerate((0,-38)):turn(a);n=f'e4_{pc}_{i}.png';shot(n,0,e0[2]-.045,3.3,390,900 if FULL else 450,1080 if FULL else 540,x=(0,-.02)[i]);N.append(n)
json.dump(OUT,open('e4.json','w'));print('>> done',flush=True)
