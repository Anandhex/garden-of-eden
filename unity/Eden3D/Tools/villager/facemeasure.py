"""the twelve base heads in millimetres: landmarks on the shared mesh, the usual measurements of a head, and the meshes themselves for a check against real people. b.sh facemeasure.py f1,m1 (add ,out to write facecheck/<name>.obj and facecheck/faces.json)"""
import os,sys,json;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
A_=sys.argv[-1].split(',');OUT_='out' in A_;W=[q for q in A_ if q!='out'];sys.argv[-1]='wc'
from basefaces import *
C1=None
# from the smallest to the largest of ninety adults in a hundred, men then women: Bradtmiller and Friess 2004, table 8; eyes and ears from the studies in Tools/measure/REFERENCE.md
REAL=dict(face_width=((132,155),(124,146)),jaw_width=((105,140),(98,125)),face_height=((111,135),(104,124)),nose_height=((45,59),(42,55)),nose_width=((31,45),(28,41)),nose_out=((17,26),(16,25)),pupils=((59,71),(56,68)),mouth_width=((44,58),(42,55)),head_breadth=((144,163),(137,156)),head_length=((185,210),(175,199)),
 head_girth=((547,604),(527,585)),neck_girth=((355,465),(295,395)),eyes_apart=((28,43),(27,42)),eye_width=((27.5,34.5),(25.5,34)),eye_open=((7,14.5),(8,15)),eye_tilt=((0,10),(0,14)),ear_length=((55,71),(51,67)))
def marks(B):
    p=B.a1;c=B.c1;ax=abs(c[:,0]);L={}
    def near(n,t,m=None):
        for s,sd in((1,'_l'),(-1,'_r')) if t[0] else((0,''),):
            d=np.linalg.norm(c-np.array(t)*[s if s else 1,1,1],axis=1);d=d if m is None else np.where(m,d,9);L[n+sd]=int(d.argmin())
    mid=ax<1e-4
    def ext(n,m,k):   # the point that stands out furthest in one place, both sides from the shared layout
        i=np.where(m)[0];L[n]=int(i[(p[i]@np.array(k)).argmax()])
    bv=BVHTree.FromPolygons([V(q) for q in p],[tuple(map(int,q)) for q in B.f1]);im=np.where(mid&(c[:,1]<-.05)&(c[:,2]>1.27))[0]
    def line(z0,z1,back):   # the outline of the face from the side, between two heights: its deepest or its foremost place
        P=[bv.ray_cast(V((0,-.5,z)),V((0,1,0)))[0] for z in np.arange(z0,z1,.0004)];P=np.array([q for q in P if q is not None]);q=P[(P[:,1]*(1 if back else -1)).argmax()];return int(im[np.linalg.norm(p[im]-q,axis=1).argmin()]),q
    ez=B.e[2];L['nose_tip'],T=line(ez-.055,ez-.018,0);L['nose_root'],_=line(ez-.006,ez+.008,1);L['under_nose'],S_=line(T[2]-.020,T[2]-.006,1);ext('chin_front',mid&(c[:,2]>1.325)&(c[:,2]<1.350)&(c[:,1]<-.09),(0,-1,0));ext('chin_bottom',mid&(c[:,2]>1.300)&(c[:,2]<1.345)&(c[:,1]<-.095),(0,-.35,-1))
    ext('brow_mid',mid&(c[:,2]>1.480)&(c[:,2]<1.515)&(c[:,1]<-.1),(0,-1,0));ext('head_back',mid&(c[:,1]>.02)&(c[:,2]>1.42),(0,1,0));ext('head_top',mid&(c[:,2]>1.55),(0,0,1))
    ear=np.zeros(len(CV));ear[np.unique(FQ[FS==29])]=1;e_=subd(ear[:,None]*np.ones(3),FQ,1)[0][:,0]>.5;L['_ear']=e_
    for s,sd in((1,'_l'),(-1,'_r')):
        S=c[:,0]*s>0
        ext('nose_wing'+sd,S&(c[:,2]>1.402)&(c[:,2]<1.424)&(c[:,1]<-.125)&(ax<.0215),(s,0,0));ext('cheekbone'+sd,S&~e_&(abs(c[:,2]-1.436)<.012)&(c[:,1]<-.03)&(c[:,1]>-.09)&(ax<.10),(s,0,0));ext('jaw_corner'+sd,S&~e_&(abs(c[:,2]-1.364)<.012)&(c[:,1]<-.02)&(c[:,1]>-.08)&(ax<.11),(s,-.25,0));ext('head_side'+sd,S&~e_&(c[:,2]>1.50),(s,0,0))
        ext('ear_top'+sd,S&e_,(0,0,1));ext('ear_bottom'+sd,S&e_,(0,0,-1));i=np.where(S&(abs(c[:,2]-1.3778)<.0035)&(abs(ax-.0315)<.004)&(c[:,1]<-.10))[0];L['mouth_corner'+sd]=int(i[abs(ax[i]-.0320).argmin()]) if len(i) else L.get('x',0)
    return L
def table(B,L):
    p=B.a1*1e3;c=B.c1;g=lambda a,b,ax=None:float(abs(p[L[a]]-p[L[b]])[ax]) if ax is not None else float(np.linalg.norm(p[L[a]]-p[L[b]]))
    bv=BVHTree.FromPolygons([V(q) for q in B.a],[tuple(map(int,q)) for q in B.f]);e=B.e;X=np.arange(-1.7,1.7,.02);op=[]   # the opening between the lids: where the ball lies before the skin, seen from the front
    for x in X:
        for z_ in np.arange(-.30,.32,.05):
            t=1-x*x-z_*z_;h=bv.ray_cast(V((e[0]+x*B.R,-.4,e[2]+z_*B.R)),V((0,1,0)))
            if h[0] is None or h[0][1]>e[1]-B.R*(math.sqrt(t) if t>0 else 0)+.0002:op.append(x);break
    from fine import lidrows   # the lids meet where the loop along their edge turns back, in both corners
    q=B.a1[[r[0] for r in lidrows()]];q=q[np.linalg.norm(q-e,axis=1)<B.R*2.6];i,o=q[:,0].argmin(),q[:,0].argmax();eye=[float(q[i,0]*1e3),float(q[o,0]*1e3)];tilt=math.degrees(math.atan2(q[o,2]-q[i,2],q[o,0]-q[i,0]));zs=[]
    for z_ in np.arange(-.8,.8,.02):
        h=bv.ray_cast(V((e[0],-.4,e[2]+z_*B.R)),V((0,1,0)))
        if h[0] is None or h[0][1]>e[1]-B.R*math.sqrt(1-z_*z_)+.0001:zs.append(z_)
    open_=(max(zs)-min(zs))*B.R*1e3 if zs else 0
    def girth(P):   # a tape drawn tight round a flat cut
        from mathutils.geometry import convex_hull_2d
        h=P[convex_hull_2d([tuple(q) for q in P])];return float(np.linalg.norm(h-np.roll(h,1,0),axis=1).sum())
    zb=p[L['chin_bottom'],2];NK=(abs(c[:,0])<.12)&(c[:,2]>1.22)&(c[:,2]<1.36);n=min(girth(p[NK&(abs(p[:,2]-zb+d-(p[:,1]-p[L['chin_bottom'],1])*.25)<3)][:,:2]) for d in range(24,76,4));zg=p[L['brow_mid'],2];hg=girth(p[(abs(p[:,2]-zg-2)<3)&(c[:,2]>1.44)][:,:2])
    M=dict(head_breadth=g('head_side_l','head_side_r',0),head_length=g('brow_mid','head_back',1),face_width=g('cheekbone_l','cheekbone_r',0),jaw_width=g('jaw_corner_l','jaw_corner_r',0),face_height=g('nose_root','chin_bottom',2),nose_height=g('nose_root','under_nose',2),nose_width=g('nose_wing_l','nose_wing_r',0),nose_out=g('nose_tip','under_nose',1),
     eyes_apart=2*eye[0],eye_width=eye[1]-eye[0],pupils=2e3*float(B.e[0]),eye_open=open_,eye_tilt=tilt,mouth_width=g('mouth_corner_l','mouth_corner_r',0),ear_length=g('ear_top_l','ear_bottom_l'),neck_girth=n,head_girth=hg,lower_face_=g('under_nose','chin_bottom',2));return M,eye
def finest():
    """where each point of the shared mesh sits in the finest surface, the one that is drawn"""
    from fine import lin2
    from mathutils.kdtree import KDTree
    a,_=lin2(FQ,CV,1);b,_=lin2(FQ,CV,2);kt=KDTree(len(b));[kt.insert(V(p),i) for i,p in enumerate(b)];kt.balance();r=[kt.find(V(p)) for p in a];assert max(q[2] for q in r)<1e-6;return np.array([q[1] for q in r])
def keep(k,B):
    """measure one head and keep it in facecheck/ for facepack.py"""
    os.makedirs('facecheck',exist_ok=True);I=finest();head=B.c1[:,2]>1.20;A0=B.a1;q=B.a[I];print('>> kept points lie',round(float(np.linalg.norm(q-A0,axis=1)[head].max()*1e3),1),'mm apart at most',flush=True);B.a1=np.where(head[:,None],q,A0);L=marks(B);L.pop('_ear');M,eye=table(B,L);sx=0 if k[0]=='m' else 1
    print('>>',k,'  '.join(f'{q} {v:.0f}'+('' if a<=v<=b else f' <<{a}-{b}>>') for q,v in M.items() for a,b in[REAL.get(q,((0,999),)*2)[sx]]),flush=True)
    json.dump(dict(marks=L,mm=M,eye=dict(x=float(B.e[0]),y=float(B.e[1]),z=float(B.e[2]),r=float(B.R),inner_outer=eye)),open(f'facecheck/_{k}.json','w'));np.savez(f'facecheck/_{k}.npz',a1=B.a1,f1=B.f1,c1=B.c1);B.a1=A0
if __name__=='__main__':
    for k in W:keep(k,base(k))
