"""step 3: hang the light model on the game's 19 bones, add the living face, write the file and its two pictures. usage: b.sh game3.py girl"""
import os,sys,time,json,gzip;HERO=os.path.dirname(os.path.abspath(__file__))+'/';UN=os.environ.get('EDEN_UNITY',HERO+'../..')+'/'
sys.path[:0]=[HERO,UN+'Tools/moves']
import bpy,numpy as np,math
from mathutils import Vector as V,kdtree
from mathutils.bvhtree import BVHTree
import head as H
from rig import Rig,load,mq
from wear import arm_s,AS,AD
k=sys.argv[-1];OUT=HERO+'game/';t0=time.time();MOD=UN+'Assets/Eden/Resources/Eden/Models/';TEX=UN+'Assets/Eden/Resources/Eden/Textures/'
def say(*a):print('>>',round(time.time()-t0,1),*a)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
D=np.load(OUT+k+'.npz');FINE=k=='dyer' or 'fine' in D.files;b=D['a1'];c=D['c1'];f1=D['f1'];ax=abs(c[:,0]);man=bool(D['m']);STAND=dict(elfman=1.92,elfwoman=1.80,orcman=2.20,orcwoman=2.05,goblin=1.15,hobgoblin=1.85,ogre=2.9,troll=2.7,hillgiant=5.4,frostgiant=6.0,stonegiant=5.7,ghoul=1.85,wight=1.87,dryad=1.60);KIN=(('goblin','m'),('hobgoblin','m'),('ogre','m'),('troll','m'),('hill_giant','m'),('frost_giant','m'),('stone_giant','m'),('ghoul','m'),('wight','m'),('dryad','f'));WHO=dict(girl=('hero_fighter','f','guard'),maid=('hero_woman','f',''),dyer=('hero_dyer','f',''),man=('hero_man','m',''),smith=('hero_smith','m','smith'),trader=('hero_trader','m','trader'),boy=('hero_boy','m',''),boyb=('hero_boy2','m',''),boyc=('hero_boy3','m',''),lassb=('hero_girl2','f',''),lassc=('hero_girl3','f',''),lass=('hero_girl','f',''),gaffer=('hero_gaffer','m',''),granny=('hero_granny','f',''),guard=('hero_guard','m','guard'),priest=('hero_priest','m','priest'),**{a+b:('hero_'+a+'_'+b,c,'') for a in('elf','dwarf','half','orc') for b,c in(('man','m'),('woman','f'))},**{q.replace('_',''):('hero_'+q,c,'') for q,c in KIN})[k]
TALL=dict(boy=.70,lass=.68,boyb=.67,boyc=.74,lassb=.65,lassc=.72,gaffer=.97,granny=.95,elfman=1.03,elfwoman=1.05,dwarfman=.76,dwarfwoman=.77,halfman=.66,halfwoman=.68,orcman=1.05,orcwoman=1.05).get(k,1.);LONG=('maid','dyer','granny','priest','lass','lassb','lassc','elfwoman','dwarfwoman','halfwoman','orcwoman')
bpy.ops.wm.open_mainfile(filepath=OUT+k+'_low.blend');L=bpy.data.objects['LOW'];me=L.data
# --- weights on the bare body: each point belongs to one bone, then the borders are softened
R=Rig();N=R.n;I={n:i for i,n in enumerate(N)};s=arm_s(c);C_=np.c_[ax,c[:,1:]];off=np.linalg.norm((C_-AS)-s[:,None]*AD,axis=1);arm=(s>.018)&(off<np.where(s>.30,.115,.085))&(ax>.128)&~((c[:,2]<1.0)&(ax<.20))
def cen(m):assert m.any();return b[m].mean(0)
def ring(t,q,m,w=.010):return cen(m&(abs(t-q)<w))
z=c[:,2];J={}
girth=[(np.linalg.norm((b[arm&(c[:,0]>0)&(abs(s-q)<.008)]-ring(s,q,arm&(c[:,0]>0),.008)),axis=1).mean(),q) for q in np.arange(.34,.46,.006)];wr=min(girth)[1];say('wrist',round(wr,3),'arm to',s[arm].max().round(3))
Z=lambda q,m=None:ring(z,q,(ax<.12) if m is None else m)
for sd,g in(('Left',1),('Right',-1)):   # Blender's +x is the person's own left
    m=arm&(c[:,0]*g>0);J[sd+'UpperArm']=ring(s,.030,m);J[sd+'LowerArm']=ring(s,.222,m);J[sd+'Hand']=ring(s,wr,m);l=(c[:,0]*g>0)&~arm
    hip=ring(z,.735,l);J[sd+'UpperLeg']=np.array([hip[0]*.98,hip[1],ring(z,.835,l&(ax<.12))[2]]);J[sd+'LowerLeg']=ring(z,.445,l);an=ring(z,.085,l&(c[:,1]>-.02));J[sd+'Foot']=an
    J[sd+'Shoulder']=np.array([g*.033,J[sd+'UpperArm'][1],J[sd+'UpperArm'][2]+.028])
def mid(q,y):p=Z(q);return np.array([0,p[1]+y,p[2]])
J['Hips']=mid(.875,.0);J['Spine']=mid(.965,.0);J['Chest']=mid(1.085,.0);J['Neck']=mid(1.285,.012);J['Head']=mid(1.355,.0)
T=np.zeros(len(c),int);T[:]=I['Hips'];T[z>.945]=I['Spine'];T[z>1.075]=I['Chest'];T[(z>1.285)&(ax<.085)]=I['Neck'];T[z>1.350]=I['Head']
for sd,g in(('Left',1),('Right',-1)):
    m=c[:,0]*g>0;T[m&~arm&(z<.815-.25*np.maximum(.05-ax,0))]=I[sd+'UpperLeg'];T[m&~arm&(z<.445)]=I[sd+'LowerLeg'];T[m&~arm&(z<.090)]=I[sd+'Foot']
    T[m&(ax>.075)&(z>1.15)&(z<1.30)&(T==I['Chest'])]=I[sd+'Shoulder'];T[m&arm]=I[sd+'UpperArm'];T[m&arm&(s>.222)]=I[sd+'LowerArm'];T[m&arm&(s>wr)]=I[sd+'Hand']
W=np.eye(19)[T];E=np.unique(np.sort(np.concatenate([f1[:,[i,(i+1)%4]] for i in range(4)]),1),axis=0);dg=np.bincount(E.ravel(),minlength=len(c))[:,None]
keep=np.isin(T,[I['LeftHand'],I['RightHand']])&(s>wr+.03)
for i in range(46):
    A=np.stack([np.bincount(E[:,0],W[E[:,1],j],len(c))+np.bincount(E[:,1],W[E[:,0],j],len(c)) for j in range(19)],1)/dg;W2=.4*W+.6*A;W2[keep]=W[keep];W=W2
# --- the light mesh takes its weights from the skin below it
n=len(me.vertices);P=np.zeros(n*3);me.vertices.foreach_get('co',P);P=P.reshape(-1,3);nr=np.zeros(n*3);me.vertices.foreach_get('normal',nr);nr=nr.reshape(-1,3);pt=np.zeros(n,int);me.attributes['part'].data.foreach_get('value',pt)
dye=np.zeros(n,int);me.attributes['dye'].data.foreach_get('value',dye);how=np.zeros(n,int);me.attributes['how'].data.foreach_get('value',how);
kd=kdtree.KDTree(len(b));[kd.insert(V(p),i) for i,p in enumerate(b)];kd.balance();w=np.zeros((n,19));CZ=np.zeros((n,3))
# (a sleeve hangs close to the ribs: whether a point is the arm's or the body's goes by which it is nearer to, for its girth)
KA=[kdtree.KDTree(int(q.sum())) for q in(~arm,arm)]
for K_,q in zip(KA,(~arm,arm)):[K_.insert(V(b[a]),int(a)) for a in np.nonzero(q)[0]];K_.balance()
ra=np.linalg.norm((b[arm&(s>.08)&(s<.18)]*[1,1,1])-np.where((c[arm&(s>.08)&(s<.18),0]>0)[:,None],ring(s,.13,arm&(c[:,0]>0)),ring(s,.13,arm&(c[:,0]<0))),axis=1).mean();rb=abs(b[(~arm)&(abs(z-1.12)<.02),0]).max();A0=(J['LeftUpperArm'],J['LeftHand']);say('girth',ra.round(3),rb.round(3))
def skin_of(p,cloth,m,sleeved):
    q=np.array([abs(p[0]),p[1],p[2]]);d=A0[1]-A0[0];L_=np.linalg.norm(d);d=d/L_;t=(q-A0[0])@d
    if not cloth or t<.05 or p[2]<A0[1][2]-.05:return kd.find_n(V(p),6)
    da=np.linalg.norm(q-A0[0]-d*t);inw=sleeved and m[0]*(1 if p[0]>0 else -1)<-.12 and q[0]>rb*.8 and da<ra*2.3;return KA[int(inw or min(da/(ra*(1.5 if sleeved else 1.05)),9 if da<ra*2.3 else 99)<q[0]/rb)].find_n(V(p),6)
for i,p in enumerate(P):
    h=skin_of(p,pt[i]==1 and how[i] in(0,4),nr[i],how[i]==4);d=np.array([1/(q[2]+2e-3)**2 for q in h]);d/=d.sum();j=[q[1] for q in h];w[i]=d@W[j];CZ[i]=d@c[j]+(p-b[j[0]])*.0
# no point of a sleeve goes its own way, nor does a loose scrap of it hang between arm and ribs
ed=np.zeros(len(me.edges)*2,int);me.edges.foreach_get('vertices',ed);ed=ed.reshape(-1,2);armw=[i for a,i in I.items() if a[0] in 'LR' and ('Arm' in a or 'Hand' in a)];sl=how==4;dn_=np.maximum(np.bincount(ed.ravel(),minlength=n),1)[:,None]
for it in range(8):
    m_=np.stack([np.bincount(ed[:,0],w[ed[:,1],j],n)+np.bincount(ed[:,1],w[ed[:,0],j],n) for j in range(19)],1)/dn_;far_=sl&(abs(m_[:,armw].sum(1)-w[:,armw].sum(1))>(.45 if it<5 else -1));w[far_]=(m_ if it<5 else .5*w+.5*m_)[far_]
lb=np.arange(n)
while True:
    l0=lb.copy();np.minimum.at(lb,ed[:,0],l0[ed[:,1]]);np.minimum.at(lb,ed[:,1],l0[ed[:,0]]);lb=lb[lb]
    if (lb==l0).all():break
cn=np.bincount(lb[sl],minlength=n);say('sleeve pieces',[(int(cn[a]),round(float(w[(lb==a)][:,armw].sum(1).mean()),2),P[lb==a].mean(0).round(2).tolist()) for a in np.nonzero(cn)[0]][:14])
for a in np.nonzero(cn)[0]:
    q=np.nonzero(lb==a)[0];f_=w[q][:,armw].sum(1).mean()
    if len(q)>250 or P[q,2].mean()<A0[1][2]-.05:continue
    K_=KA[int(f_>.4)]
    for i in q:
        h=K_.find_n(V(P[i]),6);d=np.array([1/(t[2]+2e-3)**2 for t in h]);w[i]=(d/d.sum())@W[[t[1] for t in h]]
def only(m,ws):w[m]=0;[w.__setitem__((m,I[a]),v[m] if np.ndim(v) else v) for a,v in ws.items()]
nk=J['Neck'][2];hw=ss(nk-.10,nk+.03,P[:,2]);hairy=np.isin(pt,[2,3]);only(hairy,{'Head':hw,'Chest':1-hw});only(np.isin(pt,[4,5])|(how==8),{'Head':1.})
# skirts hang from the hips and go with the thighs, evenly round
x=P[:,0];zc=P[:,2]/J['Neck'][2]*1.285;inn=np.array([kd.find(V(p))[2] for p in P]);sk=(pt==1)&np.isin(how,(1,6))
armj=[i for a,i in I.items() if 'Arm' in a or 'Hand' in a or 'Shoulder' in a];legj=[i for a,i in I.items() if 'Leg' in a or 'Foot' in a]
m=np.nonzero((how==2))[0];w[np.ix_(m,armj+legj)]=0;w[m,I['Hips']]+=np.where(w[m].sum(1)<.02,1,0)+.3
m=np.nonzero(how==3)[0]
for sd,g in(('Left',1),('Right',-1)):q=m[P[m,0]*g>0];only(np.isin(np.arange(n),q),{sd+'Foot':1.})
if sk.any():
    wd_=.125 if k=='orcman' else .075;r=ss(-wd_,wd_,x);long_=k in LONG or k=='gaffer';dn=(.95 if long_ else .82)*(1-ss(.60,.90,zc));kn=(.70*(1-ss(.26,.52,zc)) if long_ else .38*(1-ss(.20,.46,zc)));only(sk,{'Hips':1-dn,'LeftUpperLeg':dn*r*(1-kn),'RightUpperLeg':dn*(1-r)*(1-kn),'LeftLowerLeg':dn*r*kn,'RightLowerLeg':dn*(1-r)*kn})
if k=='orcman':   # where the kilt runs under the belt it goes with the belt, so that its top edge stays covered
    t=np.nonzero(how==2)[0];kt=kdtree.KDTree(len(t));[kt.insert(V(P[a]),i) for i,a in enumerate(t)];kt.balance();lo_=P[t,2].min()
    for i in np.nonzero(sk&(P[:,2]>lo_-.05))[0]:h=[t[q[1]] for q in kt.find_n(V(P[i]),6)];f_=ss(lo_-.05,lo_+.005,P[i,2]);w[i]=w[i]*(1-f_)+f_*(w[h]/w[h].sum(1,keepdims=True)).mean(0)
if (how==7).any():   # braces lie on the shirt and go where it goes
    t=np.nonzero(how==4)[0];kt=kdtree.KDTree(len(t));[kt.insert(V(P[a]),i) for i,a in enumerate(t)];kt.balance()
    for i in np.nonzero(how==7)[0]:w[i]=w[t[[h[1] for h in kt.find_n(V(P[i]),8)]]].mean(0)
w/=w.sum(1,keepdims=True)
# --- turn the limbs so that they rest as the game's skeleton does
P0_,nr0_=P.copy(),nr.copy();U=np.array([[-1.,0,0],[0,0,1],[0,-1,0]]);P=P@U.T;nr=nr@U.T;J={a:U@p for a,p in J.items()};par=R.par
def turn(a,q):a=a/np.linalg.norm(a);q=q/np.linalg.norm(q);v=np.cross(a,q);d=a@q;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+d)
hand={sd:(U@cen(arm&(c[:,0]*g>0)&(s>wr+.07)&(s<wr+.12)))-J[sd+'Hand'] for sd,g in(('Left',1),('Right',-1))}
G={a:np.eye(3) for a in N}
for sd in('Left','Right'):
    for a,q in(('UpperArm','LowerArm'),('LowerArm','Hand'),('UpperLeg','LowerLeg'),('LowerLeg','Foot')):G[sd+a]=turn(J[sd+q]-J[sd+a],R.rest(sd+q)-R.rest(sd+a))
    hd=R.W[I[sd+'Hand']]@np.array([0,1.,0]);G[sd+'Hand']=turn(hand[sd],hd)
G['LeftFoot']=G['RightFoot']=np.eye(3);NP={}
for i,a in enumerate(N):p=par[i];NP[a]=J[a] if p<0 else NP[N[p]]+G[N[p]]@(J[a]-J[N[p]])
Q=np.zeros_like(P);Qn=np.zeros_like(P)
for i,a in enumerate(N):Q+=w[:,i:i+1]*((P-J[a])@G[a].T+NP[a]);Qn+=w[:,i:i+1]*(nr@G[a].T)
gd=Q[:,1].min();Q[:,1]-=gd;NP={a:p-[0,gd,0] for a,p in NP.items()};Qn/=np.linalg.norm(Qn,axis=1)[:,None]
import os
if os.environ.get('REST'):   # only the bare body in the game's own rest, for clothes that go over everything (wraps.py)
    Pb=b@U.T;Qb=sum(W[:,i:i+1]*((Pb-J[a])@G[a].T+NP[a]+[0,gd,0]) for i,a in enumerate(N))-[0,gd,0];me.calc_loop_triangles();tr_=np.zeros(len(me.loop_triangles)*3,int);me.loop_triangles.foreach_get('vertices',tr_)
    np.savez(OUT+k+'_rest.npz',r=Qb,W=W,c=c,f=f1,fs=D['fs1'],q=Q,qn=Qn,qw=w,pt=pt,how=how,tr=tr_.reshape(-1,3),names=np.array(N),J=np.array([NP[a] for a in N]),tall=TALL,man=man);say('rest saved');sys.exit()
def out(Q_,h_,a,b_):   # skirts stand a little further off the legs, and an apron off the skirt; none of it at the belt
    lo=1-ss(.70,.86,Q_[:,1]/NP['Hips'][1]);d=Q_*[1,0,1]-[0,0,NP['Hips'][2]];d/=np.linalg.norm(d,axis=1)[:,None]+1e-9;return Q_+d*(np.where(h_==1,a,0)*lo)[:,None]
def clear(Q_,h_,top,by):   # what lies on top stands clear of everything under it, however the folds run
    Q_=Q_.copy();m=np.nonzero(h_==top)[0]
    if not len(m):return Q_
    un=np.nonzero(np.isin(h_,[1,0,4] if top==6 else [4])&(Q_[:,1]>Q_[m,1].min()-.03)&(Q_[:,1]<Q_[m,1].max()+.03))[0];c=np.array([0,0,NP['Hips'][2]])
    q=Q_[un]-c;ru=np.hypot(q[:,0],q[:,2]);au=np.arctan2(q[:,0],q[:,2]);q=Q_[m]-c;r=np.hypot(q[:,0],q[:,2]);a=np.arctan2(q[:,0],q[:,2])
    ku=kdtree.KDTree(len(un));[ku.insert((au[i]*.2,Q_[un[i],1],0),i) for i in range(len(un))];ku.balance();need=np.zeros(len(m))
    for i in range(len(m)):
        # only what is close under it counts: not an arm hanging beside her
        h=[ru[t[1]] for t in ku.find_range((a[i]*.2,Q_[m[i],1],0),.022)];h=[g for g in h if g<r[i]+.035];need[i]=max(0,max(h)+by-r[i]) if h else 0
    km=kdtree.KDTree(len(m));[km.insert(V(Q_[j]),i) for i,j in enumerate(m)];km.balance();nb=[[t[1] for t in km.find_range(V(Q_[j]),.035)] for j in m]
    s_=np.array([need[b].max() for b in nb]);s_=np.array([s_[b].mean() for b in nb]);d=np.c_[np.sin(a),0*a,np.cos(a)];Q_[m]+=d*s_[:,None];say('clear',top,s_.max().round(4),s_.mean().round(4));return Q_
Q=out(Q,how,dict(gaffer=.016,guard=.008,orcman=.013).get(k,.004),0)
if k=='orcman':fz_=np.zeros(n,int);me.attributes['fur'].data.foreach_get('value',fz_);m_=(fz_>0)&(pt==1);Q[m_]-=np.nan_to_num(Qn[m_])*.007   # the hide lies down between its tufts
Q=clear(clear(Q,how,6,.014 if k in('priest','granny') else .007),how,7,.004)
say('hips',NP['Hips'].round(3),'tall',Q[:,1].max().round(3),'arm',[round(float(np.linalg.norm(NP['LeftHand']-NP['LeftLowerArm'])),3),round(float(np.linalg.norm(NP['LeftLowerArm']-NP['LeftUpperArm'])),3)],'shoulder',NP['LeftUpperArm'].round(3),'hand',NP['LeftHand'].round(3))
# --- the living face: how each point goes when they blink, speak, smile and look aside (all in the head's own rest)
hz=D['z'];ha=D['a'];e=D['e'];Rr=float(D['R']);bl=np.zeros((n,3));op=bl.copy();sm_=bl.copy();lk=bl.copy();B0=P@U;face=np.isin(pt,[4,5])|((pt==0)&(P[:,1]>J['Neck'][1]+.005))|(pt==3)
H.E0=e.copy();H.R0=Rr;bv=BVHTree.FromPolygons([tuple(p) for p in ha],[tuple(map(int,q)) for q in D['f']]);kz=kdtree.KDTree(len(ha));[kz.insert(V(p),i) for i,p in enumerate(ha)];kz.balance()
fi=np.nonzero(face)[0];cz=np.zeros((n,3));cz[fi]=[hz[kz.find(V(B0[i]))[1]] for i in fi]
for sd in(-1,1):
    up,lo=H.lids(bv,sd,Rr);ce=e*[sd,1,1];q=(B0[fi]-ce)*[sd,1,1];r=np.linalg.norm(q,axis=1);az=np.arctan2(q[:,0],-q[:,1]);el=np.arcsin(np.clip(q[:,2]/r,-1,1));u=np.interp(az,up[:,0],H.sm(up[:,1],4));l=np.interp(az,lo[:,0],H.sm(lo[:,1],4));gap=np.where((az>up[0,0]-.12)&(az<up[-1,0]+.14),np.maximum(u-l,0),0)
    m=(q[:,1]<0)&np.isin(pt[fi],[0,5])&(r<Rr*(1.9))&(el>u-.09)&(B0[fi,2]<e[2]+Rr*1.05);brow=how[fi]==5;fall=np.where(pt[fi]==5,1,1-ss(.0,.62,el-u))*(1-ss(1.35,1.9,r/Rr))*m*~brow
    e2=el-fall*(gap*.93);r2=np.maximum(r,Rr*1.035)*np.where(fall>0,1,1)+0;r2=np.where(fall>0,np.maximum(r,Rr*1.045),r);nq=np.stack([r2*np.cos(e2)*np.sin(az),-r2*np.cos(e2)*np.cos(az),r2*np.sin(e2)],1);bl[fi]+=np.where((fall>1e-3)[:,None],(nq-q)*[sd,1,1],0)
    m=(pt[fi]==4)&(B0[fi,0]*sd>0);a=.20;Rz=np.array([[math.cos(a),-math.sin(a),0],[math.sin(a),math.cos(a),0],[0,0,1]]);qq=B0[fi]-ce;lk[fi]+=np.where(m[:,None],qq@Rz.T-qq,0)
X=np.c_[abs(cz[:,0]),cz[:,1:]];g=np.sign(B0[:,0]);sf=face&(pt!=4)&(pt!=5);mz=1.3762;zz=X[:,2]
jw=sf*(X[:,1]<-.05)*ss(mz-.0004,mz-.0030,zz) if 0 else sf*(X[:,1]<-.05)*(1-ss(mz-.0030,mz-.0004,zz))*(1-.75*ss(.012,.034,X[:,0])*ss(1.362,1.374,zz))*ss(1.300,1.330,zz)*(1-ss(.050,.085,X[:,0]))
gapm=sf*(X[:,1]<-.05)*np.exp(-((zz-mz+.0016)/.0017)**2)*(1-ss(.018,.027,X[:,0]));op[:,2]=-.0065*jw;op[:,1]=.0015*jw;ul=sf*(X[:,1]<-.10)*np.exp(-((zz-1.3815)/.006)**2-(X[:,0]/.022)**2)*(zz>=mz);op[:,2]+=.0014*ul
w1=sf*np.exp(-(((X-[.0315,-.132,1.3765])/[.013,.03,.012])**2).sum(1));w2=sf*np.exp(-(((X-[.062,-.105,1.418])/[.026,.04,.018])**2).sum(1));sm_[:,0]=g*(.0045*w1+.0012*w2);sm_[:,2]=.0050*w1+.0038*w2;sm_[:,1]=.0020*w1-.0016*w2
if os.path.exists(OUT+k+'_live.npz'):   # a face whose smile and blink were made on the finished head itself (orclivegame.py): the light one goes the same way
    z_=np.load(OUT+k+'_live.npz');assert int(z_['n'])==len(ha);R_=np.linalg.norm(np.c_[abs(B0[:,0]),B0[:,1:]]-e,axis=1)/Rr;wet=(pt==1)&(R_<1.75)&(B0[:,1]<0);face|=wet;fi=np.nonzero(face)[0];bl[:]=0;sm_[:]=0
    near=[kz.find_n(V(B0[i]),24 if wet[i] else 5) for i in fi];ni=np.array([[q[1] for q in h]+[h[-1][1]]*(24-len(h)) for h in near]);nw=np.array([[1/(q[2]+2e-4) for q in h]+[0]*(24-len(h)) for h in near]);nw/=nw.sum(1)[:,None]
    for T_,q in((bl,'blink'),(sm_,'smile')):
        D_=np.zeros((len(ha),3));D_[z_[q+'_i']]=z_[q];T_[fi]=(D_[ni]*nw[...,None]).sum(1)
    LIDS=np.zeros(n);LIDS[fi]=ss(.0018,.0046,np.linalg.norm(bl[fi],axis=1))*(pt[fi]==0)*(bl[fi,2]<0);i_=np.nonzero(LIDS>0)[0];ce_=e*np.c_[np.sign(B0[i_,0]),0*i_+1,0*i_+1];r_=(B0[i_]-ce_);r_/=np.linalg.norm(r_,axis=1)[:,None];r_=r_@U.T   # skin that lies folded away over an open eye is seen when it shuts: it takes the light as the lid does
    Qn[i_]=Qn[i_]*(1-.75*LIDS[i_,None])+r_*.75*LIDS[i_,None];Qn[i_]/=np.linalg.norm(Qn[i_],axis=1)[:,None]
    T_=(pt[fi]==4);bl[fi[T_]]=[0,.0034,0];sm_[fi[T_]]=0;h_=wet[fi];bl[fi[h_],1]+=.0035
    li=fi[(pt[fi]==5)&(how[fi]!=5)];h0=np.array([kz.find(V(B0[i]))[0] for i in li]) if len(li) else np.zeros((0,3));bl[li]-=(B0[li]-h0)*.8;say('its own smile and blink',int((abs(bl).max(1)>1e-5).sum()),'points,',int(wet.sum()),'wet,',len(li),'of the lashes')
for q in(bl,op,sm_,lk):q[:]=q@U.T
SHUT=None
if k=='dyer':   # the way her skin faces round a shut eye: the fold over the open one is gone from it. Its length says how much it counts
    pf=np.array([list(p.vertices) for p in me.polygons if len(p.vertices)==3]) if all(len(p.vertices)==3 for p in me.polygons) else np.array([list(t.vertices) for t in me.loop_triangles]);_,wl=np.unique((B0*2e5).round().astype(int),axis=0,return_inverse=True);wl=wl.ravel();pf=pf[(pt[pf]==0).all(1)&(np.linalg.norm(np.c_[abs(B0[pf].mean(1)[:,0]),B0[pf].mean(1)[:,1:]]-e,axis=1)<3.2*Rr)]
    X=(B0@U.T)+bl;gn=np.cross(X[pf[:,1]]-X[pf[:,0]],X[pf[:,2]]-X[pf[:,0]]);S=np.zeros((wl.max()+1,3));[np.add.at(S,wl[pf[:,j]],gn) for j in range(3)];S/=np.linalg.norm(S,axis=1)[:,None]+1e-12;E3_=wl[np.concatenate([pf[:,[0,1]],pf[:,[1,2]],pf[:,[2,0]]])];E3_=np.concatenate([E3_,E3_[:,::-1]])
    for _ in range(6):
        T2=S*1.;np.add.at(T2,E3_[:,0],S[E3_[:,1]]*.5);S=T2/(np.linalg.norm(T2,axis=1)[:,None]+1e-12)
    sn=S[wl];sn*=np.sign((sn*Qn).sum(1))[:,None]*1. if ((sn*Qn).sum(1)[pf.ravel()]>0).mean()<.02 else 1.
    ec=(e*np.c_[np.sign(B0[:,0]),np.ones(n),np.ones(n)])@U.T;ra_=X-ec;rl=np.linalg.norm(ra_,axis=1);ra_/=rl[:,None];ra_+=[0,.12,0];kb_=(1-ss(1.10,1.55,rl/Rr))*.80;sn=sn*(1-kb_)[:,None]+ra_*kb_[:,None];sn/=np.linalg.norm(sn,axis=1)[:,None]   # over the ball the lid is as round as the ball
    d_=(B0-e*np.c_[np.sign(B0[:,0]),np.ones(n),np.ones(n)])/Rr;r_=np.sqrt((d_[:,0]/1.55)**2+((d_[:,2]-.45)/1.15)**2);wt=(1-ss(.72,1.,r_))*(pt==0)*(B0[:,1]<e[1]+.3*Rr)*(np.linalg.norm(S[wl],axis=1)>.5)*(d_[:,2]>-.62);SHUT=np.where(wt[:,None]>0,np.nan_to_num(sn)*wt[:,None],0.);say("shut lids face",int((wt>0).sum()),"points",int(np.isnan(SHUT).sum()),"broken")   # skin folded away over an open eye faces inward, and outward once it shuts
if man and False:pass
# --- write
nl=len(me.loops);lv=np.zeros(nl,int);me.loops.foreach_get('vertex_index',lv);uv=np.zeros(nl*2);me.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,2);F=np.arange(nl).reshape(-1,3);key=np.c_[lv,(uv*32768).round().astype(int)];_,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.ravel();vi=lv[first];uu=uv[first];F=inv[F][:,[0,2,1]] if 0 else inv[F]
ftag=face[lv].reshape(-1,3).all(1);data=bytearray();ME=[]
def add(a):
    at=len(data);data.extend(a.tobytes());data.extend(b'\0'*(-len(data)%4));return at
PELT=np.zeros(n,int);k=='orcman' and me.attributes['fur'].data.foreach_get('value',PELT);PELT=(PELT>0)&(pt==1)   # the hide under a collar of fur is an animal's, not cloth
def mesh(name,F,deltas,at=None,nn=None,under=None,veil=None,ex=None):
    use,ix=np.unique(F,return_inverse=True);ix=ix.reshape(-1,3);sink=np.zeros(len(use));mark=np.zeros(len(use))
    for T_,dn,mk_ in((under,.0005,0),(veil,0,.42)):
        if T_ is None or not len(T_):continue
        u_,x_=np.unique(T_,return_inverse=True);ix=np.r_[ix,x_.reshape(-1,3)+len(use)];use=np.r_[use,u_];sink=np.r_[sink,np.full(len(u_),dn)];mark=np.r_[mark,np.full(len(u_),mk_)]   # under: a lining half a millimetre below, so that a slit shows skin and not the dark inside of the head; veil: what closes the lips, gone once they part
    v=vi[use];m=len(use);vw=v
    pos=(Q[v]-np.nan_to_num(Qn[v])*sink[:,None] if at is None else at[use]);nor=Qn[v] if nn is None else nn[use]
    uvz=np.c_[uu[use],np.where(mark>0,mark,np.where(PELT[v],6.3,pt[v]+.4*np.where(pt[v]==0,gapm[v],dye[v])))] if at is None else np.c_[uu[use],lab[0][use]+.4*(lab[1][use]>0)*(lab[0][use]==1)];sh_=[(a,d[v]) for a,d in(('blink',bl),('open',op),('smile',sm_),('look',lk))]+([('shut',SHUT[v]/TALL)] if SHUT is not None else []) if deltas else []
    if ex is not None:   # teeth and the dark behind them
        ix=np.r_[ix,ex['F']+m];q_=len(ex['p']);m+=q_;vw=np.r_[v,ex['v']];pos=np.r_[pos,ex['p']];nor=np.r_[nor,ex['n']];uvz=np.r_[uvz,ex['uv']];sh_=[(a,np.r_[d,ex['op'] if a=='open' else np.zeros((q_,3))]) for a,d in sh_]
    top=np.argsort(-w[vw],1)[:,:4];tw=np.take_along_axis(w[vw],top,1);tw/=tw.sum(1,keepdims=True);tb=np.round(tw*255).astype(int);tb[:,0]+=255-tb.sum(1)
    o=dict(name=name,n=m,i=int(ix.size),big=m>65535,skin=True,pos=add((pos*TALL).astype('<f4')),nor=add(np.c_[np.round(nor*127),np.zeros(m)].astype(np.int8)),ch=[]);
    def ch(n_,a):o['ch'].append(dict(k=n_,c=a.shape[1],o=add(a.astype('<f4'))))
    ch('uv',uvz);[ch(a,d*TALL) for a,d in sh_]
    o['si']=add(top.astype(np.uint8));o['sw']=add(tb.astype(np.uint8));o['idx']=add(ix.astype('<u4' if o['big'] else '<u2').ravel());ME.append(o);say(name,m,'points',len(ix),'triangles')
def mouth(T):
    """a mouth that can open: T are the triangles of skin that stretch from lip to lip. Two rows of teeth, the lower one going with the jaw, and a dark wall behind"""
    y=op[:,1];v_=np.unique(vi[T]);hi=v_[UP_[v_]];lo=v_[~UP_[v_]];front=[];xs=np.linspace(-.032,.032,33);gs=lambda a,x:(np.exp(-((Q[a,0]-x)/.004)**2)+1e-9)
    y0=float(np.mean([(gs(a,0)*Q[a,1]).sum()/gs(a,0).sum() for a in(hi,lo)]));sk=np.nonzero((pt==0)&(abs(Q[:,1]-y0)<.012)&(abs(Q[:,0])<.04)&(Q[:,2]>Q[v_,2].max()-.05))[0]
    for x in xs:
        a=sk[abs(Q[sk,0]-x)<.0035];front.append(Q[a,2].max() if len(a) else np.nan)
    front=np.array(front);front=np.interp(xs,xs[~np.isnan(front)],front[~np.isnan(front)]);dv=np.array([(gs(v_,x)*Q[v_,2]).sum()/gs(v_,x).sum() for x in xs]);zc=min(front[16]-.0070,dv[16]-.0024);arc=lambda x:np.minimum(np.minimum(zc-24*x*x,np.interp(x,xs,front)-.0070-9*x*x),np.interp(x,xs,dv)-.0026-9*x*x)   # never in front of what closes the lips
    jaw=np.array([0,-OPENS*.92,0.]);p_=[];n_=[];u_=[];o_=[];F_=[]
    def grid(px,nr,uv_,o3):
        r_,c_=px.shape[:2];b=sum(len(a) for a in p_);p_.append(px.reshape(-1,3));n_.append(nr.reshape(-1,3));u_.append(uv_.reshape(-1,3));o_.append(o3.reshape(-1,3))
        I=np.arange(r_*c_).reshape(r_,c_)+b;a,b_,c,d=I[:-1,:-1].ravel(),I[:-1,1:].ravel(),I[1:,:-1].ravel(),I[1:,1:].ravel();F_.append(np.r_[np.c_[a,b_,d],np.c_[a,d,c]])
    for wd,root,tip,back,low in(((.0083,.0064,.0070),.0085,-.0022,0,0),((.0052,.0057,.0064,.0062),-.0062,-.0019,.0040,1)):
        for s_ in(-1,1):
            x=.0001
            for i,w_ in enumerate(wd):
                w_*=.93;a=np.linspace(0,1,5);h=np.linspace(0,1,5);A_,H_=np.meshgrid(a,h);X_=s_*(x+A_*w_*.97);rd=(2*A_-1)**2;tp=tip*(1 if not low else 1)+(.0006*rd**2+(.0007 if i==1 else 0))*(-1 if low else 1);Y_=y0+root+(tp-root)*H_;Z_=arc(x+a*w_)[None]-back+.0009*(1-rd)-.0005*H_**3
                sl=s_*26*(x+A_*w_);N_=np.stack([np.sin(np.arctan(sl))+s_*(2*A_-1)*.35,(.12 if low else -.12)*(H_*2-1),np.cos(np.arctan(sl))],-1);N_/=np.linalg.norm(N_,axis=-1,keepdims=True);grid(np.stack([X_,Y_,Z_],-1),N_,np.stack([abs(X_)/.030,H_,np.full(X_.shape,.48)],-1),np.broadcast_to(jaw if low else np.zeros(3),X_.shape+(3,)));x+=w_
    X_,H_=np.meshgrid(np.linspace(-.029,.029,15),np.linspace(1,-1,9));d_=(1-(X_/.029)**2)*(1-H_**2);grid(np.stack([X_,y0+.0125*H_,arc(X_)-.0050-.022*d_**.6],-1),np.broadcast_to([0.,0,1],X_.shape+(3,)),np.stack([d_,0*X_+.5,0*X_+.455],-1),jaw*(.5-.5*H_)[...,None])   # a hollow, darker the deeper
    A_,H_=np.meshgrid(np.linspace(-1,1,9),np.linspace(0,1,7));r_=np.sqrt(1-A_**2*.96);Y_=y0-.0078+.0062*r_*np.sqrt(np.clip(H_*3,0,1))-.0009*np.exp(-(A_/.12)**2)*H_;Z_=arc(0*A_)-.0060-.016*H_-.006*A_**2;ny=ss(.0,.3,H_);grid(np.stack([A_*.0165,Y_,Z_],-1),np.stack([A_*.7,.25+.75*ny,1-.8*ny],-1)/np.linalg.norm(np.stack([A_*.7,.25+.75*ny,1-.8*ny],-1),axis=-1,keepdims=True),np.stack([abs(A_),H_,0*A_+.465],-1),np.broadcast_to(jaw*.72,A_.shape+(3,)))   # the tongue lies between the lower teeth
    p_=np.concatenate(p_);F_=np.concatenate(F_);n_=np.concatenate(n_);t_=kdtree.KDTree(len(v_));[t_.insert(V(Q[a]),i) for i,a in enumerate(v_)];t_.balance()
    fw=(np.cross(p_[F_[:,1]]-p_[F_[:,0]],p_[F_[:,2]]-p_[F_[:,0]])*n_[F_].mean(1)).sum(1)<0;F_[fw]=F_[fw][:,[0,2,1]]
    say('a mouth with',len(F_),'triangles, line at',round(y0,4));return dict(p=p_,n=n_,uv=np.concatenate(u_),op=np.concatenate(o_),F=F_,v=np.array([v_[t_.find(V(a))[1]] for a in p_]))
# winding: Unity shows a face whose corners go clockwise; ours are mirrored on the way, so check against the normals
a_,b_,c_=(Q[vi[F[:,i]]] for i in range(3));fn=np.cross(b_-a_,c_-a_);sg=((fn*Qn[vi[F]].mean(1)).sum(1)>0).mean();say('corners the way of the normal',sg.round(3))
if sg<.5:F=F[:,[0,2,1]]
# nobody sees her thighs under so long a skirt, and they would come through it when she runs
if k=='priest':   # the skin of his neck and chest came through the collar here and there
    ct_=F[(pt[vi[F]]==1).all(1)];cb_=BVHTree.FromPolygons([tuple(p) for p in Q[vi]],[tuple(map(int,f)) for f in ct_]);fc_=kdtree.KDTree(int(face.sum()));[fc_.insert(V(Q[i]),int(i)) for i in np.nonzero(face)[0]];fc_.balance();mo_=0
    for i in np.nonzero((pt==0)&~face&(Q[:,1]>J['Neck'][1]-.20)&(w[:,armw].sum(1)<.3))[0]:
        h_=cb_.find_nearest(V(Q[i]),.009)
        if h_[0] is None or fc_.find(V(Q[i]))[2]<.012:continue
        Q[i]-=np.nan_to_num(Qn[i])*(.009-h_[3]);mo_+=1
    say('skin set back under the collar',mo_)
zn=P[:,1]/J['Neck'][1]*1.285;thigh=(k in LONG)&(pt==0)&(zn>(.52 if k[:4]=='lass' else .40))&(zn<.90)&(w[:,armw].sum(1)<.3);
# nor the seat of the trousers under a back panel, which comes through it on a chair
# (only if there is such a panel: a man in a short vest keeps his seat)
if k not in LONG and k!='orcman':   # (his short trousers hang with the kilt)
    seat=(pt==1)&(how==0)&(dye==0)&(zn>.64)&(zn<.925)&(P[:,2]<J['Hips'][2]-.015)&(w[:,armw].sum(1)<.3);mv=np.zeros(n*3);me.vertices.foreach_get('co',mv);mv=mv.reshape(-1,3);mn=np.zeros(n*3);me.vertices.foreach_get('normal',mn);mn=mn.reshape(-1,3);tf=lv.reshape(-1,3);tf=tf[(pt[tf[:,0]]==1)&((how[tf[:,0]]!=0)|(dye[tf[:,0]]!=0))]
    tb=BVHTree.FromPolygons([tuple(p) for p in mv],[tuple(map(int,f)) for f in tf]) if len(tf) else None;cov=np.zeros(n,bool)
    for i in np.nonzero(seat)[0]:cov[i]=tb is not None and sum(tb.ray_cast(V(mv[i]+mn[i]*.001),V(d_).normalized(),.12)[0] is not None for d_ in (mn[i],mn[i]+[0,0,.5],mn[i]-[0,0,.5],[0,1,0]))>=3
    thigh|=seat&(cov.sum()>.15*max(1,seat.sum()));say('seat left out',int(cov.sum()),'of',int(seat.sum()))
body_=~ftag&~thigh[lv].reshape(-1,3).any(1)
mesh('near',F[body_],False);GR=None
if os.path.exists(OUT+k+'_grip.npz'):   # hands that have been closed finger by finger (orcgrip.py) come along as they are, right hand first
    z_=np.load(OUT+k+'_grip.npz');assert int(z_['n'])==n,'the hands were made for an older model';lv_=vi[np.unique(F[body_])];GR=[]
    for sd,i_ in(('Right',0),('Left',1)):
        T_=G[sd+'Hand']@U;m_=np.nonzero((np.abs(z_['dP'][lv_]).max(1)>1e-5)&((P0_[lv_,0]>0)==(i_==1)))[0];RH_=U@z_['RH%d'%i_]@U.T@G[sd+'Hand'].T;GR.append(dict(n=len(m_),i=add(m_.astype('<u2')),p=add((z_['dP'][lv_[m_]]@T_.T*TALL).astype('<f4')),d=add((z_['dN'][lv_[m_]]@T_.T).astype('<f4')),mid=[float(q) for q in T_@z_['mid%d'%i_]*TALL],up=[float(q) for q in T_@z_['up%d'%i_]]))
        e_=np.degrees([np.arcsin(-RH_[1,2]),np.arctan2(RH_[0,2],RH_[2,2]),np.arctan2(RH_[1,0],RH_[1,1])]);say('hand in the lean',sd,'wrist',((U@z_['wr%d'%i_]-[0,gd,0])*TALL).round(4).tolist(),'turn',e_.round(2).tolist())
FA=F[ftag]
# far: the same model with a sixth of the triangles
fo=L.copy();fo.data=me.copy();bpy.context.scene.collection.objects.link(fo);import bmesh
# linings, which lie close under something else, would come through once there are fewer triangles
J0z=me.vertices[0].co.z*0+float(np.median(P[pt==5]@U[:,2]))-.13;bm=bmesh.new();bm.from_mesh(fo.data);bm.faces.ensure_lookup_table();tv=BVHTree.FromBMesh(bm);gone=[]
bm.faces.ensure_lookup_table()
def hid(i):return i is not None and how[bm.faces[i].verts[0].index]!=7   # a brace hides no shirt
for f in bm.faces:
    if pt[f.verts[0].index] in(4,5) or how[f.verts[0].index]==7:continue
    c0=f.calc_center_median();ht=sum(hid(tv.ray_cast(c0+f.normal*.0004,(f.normal+V(d)*.6).normalized(),.022)[2]) for d in((0,0,0),(1,0,0),(-1,0,0),(0,0,1),(0,0,-1)))
    if ht>=4 and J0z*.62<c0.z<J0z:gone.append(f)
say('linings left out',len(gone));bmesh.ops.delete(bm,geom=gone,context='FACES');bm.to_mesh(fo.data);bm.free()
vg=fo.data.attributes.new('vid','INT','POINT')
hf=np.zeros(len(fo.data.vertices),int);fo.data.attributes['how'].data.foreach_get('value',hf);g_=fo.vertex_groups.new(name='thin');g_.add([int(i) for i in np.nonzero(hf!=7)[0]],1.,'REPLACE')   # braces are too thin to thin further
pf_=np.zeros(len(hf),int);fo.data.attributes['part'].data.foreach_get('value',pf_);bald_=not (pt==2).any()
if bald_:   # a head without hair shows its own outline, so it keeps more of its triangles
    zf_=np.array([v_.co.z for v_ in fo.data.vertices]);g_.add([int(i) for i in np.nonzero((pf_==0)&(zf_>J0z))[0]],.35,'REPLACE')
m=fo.modifiers.new('d','DECIMATE');m.ratio=.23 if bald_ else .15;m.vertex_group='thin';m.use_collapse_triangulate=True;dgp=bpy.context.evaluated_depsgraph_get();fm=bpy.data.meshes.new_from_object(fo.evaluated_get(dgp),depsgraph=dgp)
fn_=len(fm.vertices);fp=np.zeros(fn_*3);fm.vertices.foreach_get('co',fp);fp=fp.reshape(-1,3);k2=kdtree.KDTree(n);[k2.insert(V(p),i) for i,p in enumerate(B0)];k2.balance();fnr=np.zeros(fn_*3);fm.vertices.foreach_get('normal',fnr);fnr=fnr.reshape(-1,3);nr0=np.zeros(n*3);me.vertices.foreach_get('normal',nr0);nr0=nr0.reshape(-1,3)
def like(p,q):   # the nearest point that looks the same way: a lining lies close under its cloth
    h=k2.find_n(V(p),12);return next((a[1] for a in h if nr0[a[1]]@q>.35),h[0][1])
nv=np.array([like(p,q) for p,q in zip(fp,fnr)])
# each kept point goes where its nearest neighbour in the light model went
fl=len(fm.loops);l2=np.zeros(fl,int);fm.loops.foreach_get('vertex_index',l2);u2=np.zeros(fl*2);fm.uv_layers[0].data.foreach_get('uv',u2);u2=u2.reshape(-1,2);key=np.c_[l2,(u2*32768).round().astype(int)];_,fs,iv=np.unique(key,axis=0,return_index=True,return_inverse=True);iv=iv.ravel()
lab=None;S=(vi,uu,Q);fw=w[nv];fP=fp@U.T;FQ=sum(fw[:,i:i+1]*((fP-J[a])@G[a].T+NP[a]+[0,gd,0]) for i,a in enumerate(N))-[0,gd,0];FN_=sum(fw[:,i:i+1]*((fnr@U.T)@G[a].T) for i,a in enumerate(N));FN_/=np.linalg.norm(FN_,axis=1)[:,None]+1e-9;vi=nv[l2[fs]];uu=u2[fs];FF=iv.reshape(-1,3);FF=FF if sg>=.5 else FF[:,[0,2,1]]
def kept(name,was):
    a=fm.attributes.get(name);b_=np.zeros(fn_,int)
    if a is None:return was
    a.data.foreach_get('value',b_);r_=was.copy();return b_
fh=kept('how',how[nv]);FQ=out(FQ,fh,dict(gaffer=.018,guard=.010).get(k,.006),0);FQ=clear(clear(FQ,fh,6,.020 if k in('priest','granny') else .012),fh,7,.007);FQQ=FQ[l2[fs]];
FF=FF[~thigh[vi[FF]].any(1)];lab=(np.where(kept('fur',PELT[nv].astype(int))[l2[fs]]>0,6.3,kept('part',pt[nv])[l2[fs]]),kept('dye',dye[nv])[l2[fs]]);mesh('far',FF,False,FQQ,FN_[l2[fs]]);vi,uu,Q=S;UN_=None
if FINE and k!='dyer':
    s_=FA[(pt[vi[FA]]==0).all(1)];_,wl=np.unique(np.round(Q[vi[s_]].reshape(-1,3),5),axis=0,return_inverse=True);wl=wl.reshape(-1,3);ed=np.sort(np.r_[wl[:,[0,1]],wl[:,[1,2]],wl[:,[2,0]]],1);ue,ie,ce=np.unique(ed,axis=0,return_inverse=True,return_counts=True);lone=(ce[ie.ravel()]==1).reshape(3,-1).T
    q_=Q[vi[s_]];ci=c[vi[s_]].mean(1);ey_=np.linalg.norm(np.c_[abs(ci[:,0]),ci[:,1:]]-D['e'],axis=1)<1.8*float(D['R']);mo_=(abs(ci[:,0])<.031)&(abs(ci[:,2]-1.3760)<.013);pts=np.concatenate([(q_[:,i]+q_[:,(i+1)%3])[lone[:,i]&~ey_&~mo_]/2 for i in range(3)])
    kt=kdtree.KDTree(len(pts));[kt.insert(V(p),i) for i,p in enumerate(pts)];kt.balance();nr=np.array([kt.find(V(p))[2] for p in q_.mean(1)]);UN_=s_[(nr<.004)&~ey_&~mo_];say('lined under slits',len(UN_),'triangles')
VE_=EX_=None
if FINE and k!='dyer':   # a fold the size of a grain on the brow: its points go to the middle of those round them
    t_=FA[(pt[vi[FA]]==0).all(1)&(X[vi[FA],2].min(1)>1.497)&(X[vi[FA],1].max(1)<-.06)];a,b,q=(Q[vi[t_[:,i]]] for i in range(3));g_=np.cross(b-a,q-a);d_=(g_*Qn[vi[t_]].mean(1)).sum(1)/(np.linalg.norm(g_,axis=1)+1e-15);d_*=np.sign(np.median(d_));_,wl_=np.unique((Q*1e5).round().astype(int),axis=0,return_inverse=True);wl_=wl_.ravel();bad_=np.unique(wl_[vi[t_[d_<.72]]])
    if 0<len(bad_)<30 and k in('trader','gaffer'):   # all of them, and what lies within half a millimetre of them, in one point
        p_=Q[np.nonzero(np.isin(wl_,bad_))[0]];me_=np.nonzero((pt==0)&(np.linalg.norm(Q[:,None]-p_[None],axis=2).min(1)<.0006))[0];c_=p_.mean(0);rg_=np.nonzero((pt==0)&(np.linalg.norm(Q-c_,axis=1)<.016)&(np.linalg.norm(Q-c_,axis=1)>.0045))[0];nn_=Qn[rg_].mean(0);nn_/=np.linalg.norm(nn_);off_=((Q[rg_]-c_)@nn_)
        d2_=Q[rg_]-c_;d2_=d2_-np.outer(d2_@nn_,nn_);A_=np.c_[np.ones(len(rg_)),d2_,(d2_**2).sum(1)];c_=c_+nn_*np.linalg.lstsq(A_,off_,rcond=None)[0][0];Q[me_]=c_;Qn[me_]=nn_;say('fold on the brow:',len(me_),'points in one, widest apart',round(float(np.ptp(p_,axis=0).max()*1e3),1),'mm')
if FINE and k!='dyer':
    def meet(T_):
        """how high the lips meet at each place across: there the face lies deepest, or is open"""
        a,b,q=(X[vi[T_[:,i]]] for i in range(3));n_=(abs(a[:,2]-mz)<.03)&(a[:,1]<-.05);a,b,q=a[n_],b[n_],q[n_];ar=(b[:,0]-a[:,0])*(q[:,2]-a[:,2])-(b[:,2]-a[:,2])*(q[:,0]-a[:,0]);ar=np.where(abs(ar)<1e-12,np.nan,ar);xs=np.linspace(-.024,.024,25);zs=np.arange(mz-.0060,mz+.0060,.0003);o=[]
        # the near half of a face is kept in X as it is, so both halves count
        for x in xs:
            d=[]
            for z_ in zs:
                w1=((x-a[:,0])*(q[:,2]-a[:,2])-(z_-a[:,2])*(q[:,0]-a[:,0]))/ar;w2=((b[:,0]-a[:,0])*(z_-a[:,2])-(b[:,2]-a[:,2])*(x-a[:,0]))/ar;h_=(w1>=0)&(w2>=0)&(w1+w2<=1);d.append((a[:,1]+w1*(b[:,1]-a[:,1])+w2*(q[:,1]-a[:,1]))[h_].min() if h_.any() else np.nan)
            d=np.array(d);d=np.where(np.isnan(d)|(d>np.nanmin(d)+.030),np.nanmin(d)+.030,d);r_=d-np.interp(zs,[zs[0],zs[-1]],[d[0],d[-1]]);w=np.where(r_>.75*r_.max(),1.,0.);o.append((w*zs).sum()/w.sum())
        o=np.array(o);o=(o+o[::-1])/2;o=np.median(np.lib.stride_tricks.sliding_window_view(np.pad(o,2,'edge'),5),1);f_=np.polyfit(xs,o,2,w=np.exp(-(xs/.020)**4));say('lips meet, mm from the middle height',((np.polyval(f_,xs[::4])-mz)*1e3).round(1).tolist());return np.polyval(f_,np.clip(X[:,0],-.024,.024))
    X0_=X;X=np.c_[g*X[:,0],X[:,1:]];ln_=meet(FA);X=X0_;ax_=abs(X[:,0]);UP_=zz>=ln_;lens=lambda a:np.clip(1-(a/.0272)**2,0,1)**.8;c_=UP_[vi[FA]].sum(1);sp=(pt[vi[FA]]==0).all(1)&(c_>0)&(c_<3)&(ax_[vi[FA]].max(1)<.0345)&(X[vi[FA],1].max(1)<-.05)
    OPENS=.0088;LIFT=.0008;fx_=(pt==0)*(X[:,1]<-.05)*(1-ss(.029,.042,ax_));up_=fx_*(1-ss(.006,.016,zz-ln_))*UP_;lw_=fx_*(1-ss(.004,.014,ln_-zz))*~UP_;le_=lens(ax_);dn_=-.0010*ss(.012,.027,ax_)
    op[:,1]+=up_*(LIFT*le_+dn_-op[:,1])+lw_*(-OPENS*le_+dn_-op[:,1]);op[:,0]*=1-np.maximum(up_,lw_);op[:,2]*=1-up_
    if UN_ is not None:c_=UP_[vi[UN_]].sum(1);UN_=UN_[~((c_>0)&(c_<3)&(ax_[vi[UN_]].max(1)<.034)&(X[vi[UN_],1].max(1)<-.05))]
    q_=Q[vi[FA]].mean(1);VE_=FA[sp&(q_[:,2]>q_[sp,2].max()-.022)];EX_=mouth(VE_)
    # each triangle that reaches from lip to lip is cut where the line between them crosses it, and the cut has two sides: one goes with the upper lip, one with the lower. Shut, they lie on one another
    KEEP={a:globals()[a] for a in 'Q Qn pt gapm dye PELT bl op sm_ lk w'.split()};kv,kuu=vi,uu;add_={a:[] for a in KEEP};nv_=[];nu_=[];seen={};new=[]
    def cut(a,b):
        """the two points, above and below, where the edge between corners a and b is cut"""
        if (a,b) not in seen:
            p,q=(a,b) if UP_[vi[a]] else (b,a);hp,hq=zz[vi[p]]-ln_[vi[p]],ln_[vi[q]]-zz[vi[q]];t=float(np.clip(hp/(hp+hq+1e-9),.10,.90));o=[]
            for side in(0,1):
                for a_,l_ in add_.items():A_=KEEP[a_];l_.append(A_[vi[p]]*(1-t)+A_[vi[q]]*t if A_.dtype.kind=='f' else A_[vi[p]])
                x_=ax_[vi[p]]*(1-t)+ax_[vi[q]]*t;add_['op'][-1]=np.array([0,(-OPENS if side else LIFT)*lens(x_)-.0010*ss(.012,.027,x_),0.]);nv_.append(len(Q)+len(nv_));nu_.append(uu[p]*(1-t)+uu[q]*t);o.append(len(uu)+len(nu_)-1)
            seen[(a,b)]=seen[(b,a)]=o
        return seen[(a,b)]
    for t_ in FA[sp]:
        u_=UP_[vi[t_]];i=int(np.nonzero(u_==(u_.sum()==1))[0][0]);a,b,c_=t_[i],t_[(i+1)%3],t_[(i+2)%3];s_=0 if UP_[vi[a]] else 1;e1,e2=cut(a,b),cut(a,c_);new+=[[a,e1[s_],e2[s_]],[e1[1-s_],b,c_],[e1[1-s_],c_,e2[1-s_]]]
    for a_,l_ in add_.items():globals()[a_]=np.concatenate([KEEP[a_],np.array(l_).astype(KEEP[a_].dtype)])
    vi=np.r_[vi,np.array(nv_,int)];uu=np.r_[uu,np.array(nu_)];FA=np.r_[FA[~sp],np.array(new,int)];say('lips cut at',len(nv_)//2,'places')
    mesh('face',FA,True,under=UN_,ex=EX_);globals().update(KEEP);vi,uu=kv,kuu
else:mesh('face',FA,True,under=UN_)
# loose locks over the hair and beard: flat strips whose strands are cut out by the shader
if 'lp' in D:
    LP,LU,LW=D['lp'],D['lu'],D['lw'];kp_=np.ones(len(LP),bool)
    _s=np.cross(np.gradient(LP,axis=1),LU);_s/=np.linalg.norm(_s,axis=2,keepdims=True)+1e-9;_s*=LW[:,None,None]
    for i,p in enumerate(LP):   # none over the lips, nor a corner of one
        q=c[[kd.find(V(t))[1] for t in np.r_[p,p-_s[i],p+_s[i]]]];kp_[i]=not (np.exp(-((q[:,0]/.036)**2+((q[:,2]-1.3760)/.0172)**2)**3)>.4).any()
    _C=np.load(OUT+k+'_corners.npz');_T=_C['p'].reshape(-1,3,3);_T=_T[np.isin(_C['part'].reshape(-1,3)[:,0],(2,3))];_X=np.concatenate([_T.mean(1),_T.reshape(-1,3),(_T[:,0]+_T[:,1])/2,(_T[:,1]+_T[:,2])/2,(_T[:,2]+_T[:,0])/2]);_h=kdtree.KDTree(len(_X));[_h.insert(V(p),i) for i,p in enumerate(_X)];_h.balance()
    for i in np.nonzero(kp_)[0] if 'fringe' not in D else []:   # nor any that hangs on the bare forehead, away from the hair
        kp_[i]=not any(t[1]<D['e'][1]+.055 and t[2]>D['e'][2]+.022 and _h.find(V(t))[2]>.0072 and kd.find(V(t))[2]<.007 for t in LP[i])
    if 'fringe' not in D:   # nor a short one that starts at the hairline and runs down over the forehead
        _d=(LP[:,0,1]<D['e'][1]+.045)&(LP[:,0,2]>D['e'][2]+.048)&(LP[:,-1,2]<LP[:,0,2]-.003)&(np.linalg.norm(np.diff(LP,axis=1),axis=2).sum(1)<.045);say('down the forehead',int((_d&kp_).sum()));kp_&=~_d
    if 'ramp' in D:   # nor one of short hair that touches the painted hairline: there its cut end would show as a black crumb
        _q=kdtree.KDTree(len(D['ha']));[_q.insert(V(p),i) for i,p in enumerate(D['ha'])];_q.balance();_lc=D['lc'] if 'lc' in D else np.zeros(len(kp_),int)
        _e=np.array([min(D['he'][_q.find(V(t))[1]] for t in p) for p in LP]);_f=np.array([max(-.09,p[:,1].min()) for p in LP]);_d=(_lc==0)&(_e<.013)&(_f<.03)&(LP[:,:,2].min(1)>D['e'][2]-.03);say('at the hairline',int((_d&kp_).sum()));kp_&=~_d
    LC=(D['lc'] if 'lc' in D else np.zeros(len(kp_),int))[kp_];LP,LU,LW=LP[kp_],LU[kp_],LW[kp_];NEW_=np.zeros(len(LP),bool)
    if 'ramp' in D and FINE and k!='dyer':   # short hair has no edge: where the solid hair, and the solid beard, come up out of the painted skin, hairs that are rooted in the skin lie across
        ha_=D['ha'];_f=np.load(OUT+k+'_flow.npz');rs2=np.random.RandomState(31);mid_h=np.array([0,-.005,ha_[:,2].max()-.10])
        def rooted(at,flow,n,gap,ln,wd,down):
            r_=at[rs2.permutation(len(at))];t_=kdtree.KDTree(len(flow));[t_.insert(V(f[0]),i) for i,f in enumerate(flow)];t_.balance();g_=[];P_=[];U_=[];cells={}
            for i in r_:
                p=ha_[i];c_=tuple(np.floor(p/gap).astype(int))
                if any(((ha_[j]-p)**2).sum()<gap*gap for a in(-1,0,1) for b in(-1,0,1) for d in(-1,0,1) for j in cells.get((c_[0]+a,c_[1]+b,c_[2]+d),())):continue
                cells.setdefault(c_,[]).append(i);f=flow[[q[1] for q in t_.find_n(V(p),5)]];d_=(f[:,-1]-f[:,0]).mean(0) if t_.find(V(p))[2]<.012 else np.array(down);d_=d_/(np.linalg.norm(d_)+1e-9)+rs2.normal(0,.08,3);L=rs2.uniform(*ln);q=p.copy();a_=[];u_=[]
                for s in np.linspace(0,1,LP.shape[1]):
                    nb_=ha_[[g[1] for g in _q.find_n(V(q),14)]];e_=np.linalg.eigh(np.cov((nb_-nb_.mean(0)).T))[1][:,0];e_*=np.sign(e_@(q-mid_h)) or 1;b_=ha_[_q.find(V(q))[1]];a_.append(b_+e_*(.0003+.0016*s));u_.append(e_);d_=d_-e_*(d_@e_);d_/=np.linalg.norm(d_)+1e-9;q=b_+d_*L/(LP.shape[1]-1)
                P_.append(a_);U_.append(u_)
                if len(P_)>=n:break
            return np.array(P_),np.array(U_),wd*rs2.uniform(.7,1.3,len(P_))
        he_,hz_=D['he'],D['hz'];J_=[rooted(np.nonzero((he_>.004)&(he_<.050)&(hz_[:,2]>1.395)&(hz_[:,1]<.03))[0],_f['arr_0'],900,.0030,(.015,.027),.0024,(0,1,.1))]
        if 'bd' in D and 'arr_1' in _f.files and (pt==3).any():J_.append(rooted(np.nonzero((D['bd']>.0005)&(D['bd']<.026)&(D['bu']<.004)&(hz_[:,1]<.0))[0],_f['arr_1'],900,.0028,(.009,.016),.0021,(0,-.15,-1)))
        ap_=np.concatenate([q[0] for q in J_]);au_=np.concatenate([q[1] for q in J_]);aw_=np.concatenate([q[2] for q in J_]);q=c[[[kd.find(V(t))[1] for t in p] for p in ap_]];g_=~(np.exp(-((q[...,0]/.034)**2+((q[...,2]-1.3760)/.0150)**2)**3)>.4).any(1);ap_,au_,aw_=ap_[g_],au_[g_],aw_[g_];say('rooted in the skin',[len(q[0]) for q in J_],'kept',len(ap_))
        LP=np.concatenate([LP,ap_]);LU=np.concatenate([LU,au_]);LW=np.r_[LW,aw_];LC=np.r_[LC,np.zeros(len(ap_),int)];NEW_=np.r_[NEW_,np.ones(len(ap_),bool)]
    if FINE and k!='dyer' and not man:   # wisps that hang free by the ear of a woman whose hair is tied back look torn off
        o_=np.array([max(kd.find(V(t))[2] for t in p) for p in LP]);z_=LP[...,2]-D['e'][2];g_=~((o_>.0035)&(abs(LP[...,0]).max(1)>.052)&(z_.min(1)<.035)&(z_.max(1)<.075));say('wisps by the ears left out',int((~g_).sum()),'of',len(g_));LP,LU,LW,LC,NEW_=LP[g_],LU[g_],LW[g_],LC[g_],NEW_[g_]
    if FINE and k!='dyer' and man:
        q_=c[[[kd.find(V(t))[1] for t in p] for p in LP]];g_=~((LC==0)&((abs(q_[...,0])<.036)&(q_[...,2]>1.3560)&(q_[...,2]<1.4080)&(q_[...,1]<-.05)).any(1));say('dabs by the mouth left out',int((~g_).sum()));LP,LU,LW,LC,NEW_=LP[g_],LU[g_],LW[g_],LC[g_],NEW_[g_]
    K_,m_=LP.shape[:2]
    def tree_(ks_):
        h_=np.nonzero(np.isin(pt[vi],ks_))[0];t_=kdtree.KDTree(len(h_));[t_.insert(V(B0[vi[j]]),i) for i,j in enumerate(h_)];t_.balance();return h_,t_
    TR=[tree_([2,3]),None]   # hair lies on hair, fur on what it is sewn to
    if (LC==1).any():
        fu_=np.zeros(len(me.vertices),int)
        if 'fur' in me.attributes:me.attributes['fur'].data.foreach_get('value',fu_)
        h_=np.nonzero(fu_[vi]>0)[0]
        if len(h_)<9:h_=np.nonzero(pt[vi]==1)[0]
        t_=kdtree.KDTree(len(h_));[t_.insert(V(B0[vi[j]]),i) for i,j in enumerate(h_)];t_.balance();TR[1]=(h_,t_);say('fur is sewn to',len(h_),'corners')
    rs_=np.random.RandomState(3)
    lo_=(LC==0)&(LP[:,-1,2]<D['e'][2]-.02);_e0=LP[:,-1].copy();t_=LP[lo_,-1]-LP[lo_,-2];LP[lo_,-1]+=t_/(np.linalg.norm(t_,axis=1)[:,None]+1e-9)*rs_.uniform(.006,.030,(lo_.sum(),1))   # single hairs run past the ends of the solid hair
    if 'fringe' in D:   # and past the ends of a fringe
        fr_=(LC==0)&(LP[:,-1,1]<-.075)&(LP[:,-1,2]<D['e'][2]+.050)&~lo_;t_=LP[fr_,-1]-LP[fr_,-3];LP[fr_,-1]+=t_/(np.linalg.norm(t_,axis=1)[:,None]+1e-9)*rs_.uniform(.004,.014,(fr_.sum(),1));say('fringe',int(fr_.sum()))
    for i in np.nonzero(lo_)[0]:   # but none into the neck
        if kd.find(V(LP[i,-1]))[2]<.008:
            LP[i,-1]=_e0[i] if kd.find(V(_e0[i]))[2]>.005 else LP[i,-2]+(LP[i,-2]-LP[i,-3])*.05
    T_=np.gradient(LP,axis=1);T_/=np.linalg.norm(T_,axis=2,keepdims=True)+1e-9;S_=np.cross(T_,LU);S_/=np.linalg.norm(S_,axis=2,keepdims=True)+1e-9;ln_=np.linspace(0,1,m_);ON_=LC==3;LC=np.where(LC>=2,0,LC);wd=LW[:,None]*np.interp(ln_,[0,.25,.7,1],[.7,1,.9,.45])[None];lp_=LP+LU*.0010
    E2=np.stack([lp_-S_*wd[...,None],lp_+S_*wd[...,None]],2).reshape(-1,3);
    # they lie on the solid hair: tucked in at the root, clear of it from there on
    al_=np.tile(np.repeat(ln_,2),K_);E0_=E2.copy()
    for _ in range(2):
        for i,p in enumerate(E2):
            if ON_[i//(m_*2)]:continue   # one that grows out of bare skin stays where it is
            hv_,kl=TR[LC[i//(m_*2)]];h=kl.find_n(V(p),5);j=vi[hv_[[t[1] for t in h]]];nn_=nr0_[j].mean(0);nn_/=np.linalg.norm(nn_)+1e-9;d_=((p-P0_[j])@nn_).mean();t_=al_[i];want=.0036*min(1,t_*5)-.0006+.0012*t_
            top=LC[i//(m_*2)]==0 and p[2]>D['e'][2]+.045
            if d_<want or (top and d_>want+.0012):E2[i]=p+nn_*(want+(.0012 if d_>want else 0)-d_)   # and on the crown none may stand up
    for i in np.nonzero(np.repeat(NEW_,m_*2))[0]:   # those rooted in the skin lie on it until the solid hair has come up
        p=E2[i];nb_=ha_[[g[1] for g in _q.find_n(V(p),8)]];e_=LU[i//(m_*2),i%(m_*2)//2];d_=((p-nb_.mean(0))@e_);want=.0003+.0013*al_[i]
        if d_<want:E2[i]=p+e_*(want-d_)
    if (LC==1).any():   # a tuft moves as one, so it keeps its curve instead of breaking at every point
        o_=(E2-E0_).reshape(K_,m_,2,3).mean(2);f_=LC==1;w_=np.interp(ln_,[0,.3,1],[1,1,.6]);big_=o_[f_][np.arange(f_.sum()),np.linalg.norm(o_[f_][:,1:4],axis=2).argmax(1)+1]
        E2=E2.reshape(K_,m_,2,3);E2[f_]=E0_.reshape(K_,m_,2,3)[f_]+(big_[:,None]*w_[None,:,None])[:,:,None];E2=E2.reshape(-1,3)
    DROP_=np.zeros(K_,bool)
    if FINE and k!='dyer' and man:   # at the hairline a strip runs smoothly: one that is bent back and forth over the rim of the solid hair shows as a light and dark chip
        q_=E2.reshape(K_,m_,2,3);at_=(LC==0)&~ON_&(q_[...,1].min((1,2))<D['e'][1]+.075)&(q_[...,2].max((1,2))>D['e'][2]+.030)
        if k=='gaffer':at_|=(LC==0)&~ON_&(q_[...,2].max((1,2))<D['e'][2]-.060)   # and so do those of a pale beard, where every bent one shows as a dark hole
        for _ in range(3):q_[at_,1:-1]=.25*q_[at_,:-2]+.5*q_[at_,1:-1]+.25*q_[at_,2:]
        t_=np.diff(q_.mean(2),axis=1);t_/=np.linalg.norm(t_,axis=2,keepdims=True)+1e-9;s_=q_[:,:,1]-q_[:,:,0];s_/=np.linalg.norm(s_,axis=2,keepdims=True)+1e-9
        DROP_=at_&(((t_[:,1:]*t_[:,:-1]).sum(2).min(1)<.80)|((s_[:,1:]*s_[:,:-1]).sum(2).min(1)<.75));E2=q_.reshape(-1,3);say('at the hairline smoothed',int(at_.sum()),'bent ones left out',int(DROP_.sum()))
    nr_=lambda p,q_:TR[q_][0][TR[q_][1].find(V(p))[1]]
    near_=np.array([nr_(p,LC[i//(m_*2)]) for i,p in enumerate(E2)]);mid_=np.array([nr_(p,LC[i]) for i,p in enumerate(LP[:,m_//2])]);sv=vi[near_]
    ww=w[sv];E3=E2@U.T;LQ=sum(ww[:,i:i+1]*((E3-J[a])@G[a].T+NP[a]+[0,gd,0]) for i,a in enumerate(N))-[0,gd,0];un_=np.repeat(LU.reshape(-1,3),2,0)@U.T;Qs_=Qn[sv].copy()
    if k=='gaffer':   # the solid beard has folds of its own; a strip is lit as the whole beard round it is
        for i in np.nonzero(pt[sv]==3)[0]:hv_,kl=TR[0];j_=vi[hv_[[t[1] for t in kl.find_n(V(E2[i]),60)]]];Qs_[i]=Qn[j_][pt[j_]==3].mean(0) if (pt[j_]==3).any() else Qs_[i]
        q_=E2-np.array([0,E2[pt[sv]==3][:,1].mean()+.045,0]);q_[:,2]=-.02;q_/=np.linalg.norm(q_,axis=1)[:,None]+1e-9;q_=q_@U.T;i_=pt[sv]==3;f_=np.where((Qs_*q_).sum(1)<.35,1.,0.)[:,None]*i_[:,None];Qs_=Qs_*(1-f_)+q_*f_;r_=np.where((un_*Qs_).sum(1)<0,-1.,1.);un_=np.where(i_[:,None],un_*r_[:,None]*.4+Qs_*.6,un_);say('beard strips that faced inward',int(((r_<0)&i_).sum()))
    LN=Qs_*.6+un_*.4;nw_=np.repeat(NEW_,m_*2);LN[nw_]=un_[nw_];LN/=np.linalg.norm(LN,axis=1)[:,None]+1e-9
    # every strip takes a middling colour from the hair near it, or a few come out as pale or dark patches
    _cc=np.load(OUT+k+'_maps.npz')['col'].astype(np.float32);_z=_cc.shape[0];_q=np.clip((uu*_z).astype(int),0,_z-1);_l=_cc[_q[:,1],_q[:,0]].sum(1)
    if (LC==1).any():   # from further off the picture is blurred, so what lies round the place counts too
        _s=_cc.sum(2);_x=np.max([_s[np.clip(_q[:,1]+dy,0,_z-1),np.clip(_q[:,0]+dx,0,_z-1)] for dy in(-9,-5,0,5,9) for dx in(-9,-5,0,5,9)],0);FUR_=(np.median(_l[TR[1][0]]),_x);say('safe for fur',int((_x[TR[1][0]]<FUR_[0]*1.8).sum()))
    trimmed=np.zeros(len(me.vertices),int)
    if 'cord' in me.attributes:me.attributes['cord'].data.foreach_get('value',trimmed)
    MID_={}
    def md0_(q_,hv_):
        o_=mid_[:K_][(~NEW_)&(pt[vi[mid_]]==q_)];o_=o_ if len(o_)>20 else hv_[pt[vi[hv_]]==q_];l_=_l[o_];return float(np.median(l_[l_>.35*np.percentile(l_,90)]))
    dk_=[]
    for i_ in range(K_):
        hv_,kl=TR[LC[i_]];cand=hv_[[t[1] for t in kl.find_n(V(LP[i_,m_//2]),400 if NEW_[i_] else 60)]];same=(pt[vi[cand]]==pt[vi[mid_[i_]]])&(trimmed[vi[cand]]==0);   # a fur takes nothing from a gold trim beside it
        cand=cand[same] if same.any() else cand;
        if LC[i_]==1:   # nor from a tusk above it that shone into its picture
            md_,_x=FUR_;ok_=_x[cand]<md_*1.8;cand=cand[ok_] if ok_.any() else TR[1][0][np.argsort(_x[TR[1][0]])[:40]]
        if NEW_[i_]:   # the solid hair near its edge lies under the skin and was painted dark there: those at the edge take the middling colour of all of it
            q_=pt[vi[cand[0]]];MID_[q_]=MID_.get(q_) or md0_(q_,hv_);mid_[i_]=cand[np.argsort(abs(_l[cand]-MID_[q_]))[rs_.randint(0,12)]];continue
        mid_[i_]=cand[np.argsort(_l[cand])[int(len(cand)*(.25 if LC[i_]==1 else .55))]]
        if FINE and k!='dyer' and LC[i_]==0:dk_.append(i_)
    for i_ in dk_:   # by the ears and the nape the solid hair was painted dark under itself
        q_=pt[vi[mid_[i_]]];MID_[q_]=MID_.get(q_) or md0_(q_,TR[0][0])
        if _l[mid_[i_]]<.6*MID_[q_]:g_=TR[0][0][pt[vi[TR[0][0]]]==q_];mid_[i_]=g_[np.argsort(abs(_l[g_]-MID_[q_]))[rs_.randint(0,40)]]
    ucol=np.repeat(uu[mid_],m_*2,0);ac=np.tile([0.,1.],K_*m_);al=np.tile(np.repeat(ln_,2),K_);sd_=np.repeat(rs_.rand(K_),m_*2);ucol=np.repeat(uu[mid_],m_*2,0);I0=(np.arange(K_)[:,None]*m_*2+np.arange(m_-1)[None]*2).ravel();LF=np.concatenate([np.c_[I0,I0+1,I0+3],np.c_[I0,I0+3,I0+2]])
    LF=LF[~DROP_[LF[:,0]//(m_*2)]]
    m=len(LQ);top=np.argsort(-ww,1)[:,:4];tw=np.take_along_axis(ww,top,1);tw/=tw.sum(1,keepdims=True);tb=np.round(tw*255).astype(int);tb[:,0]+=255-tb.sum(1)
    o=dict(name='locks',n=m,i=int(LF.size),big=m>65535,skin=True,pos=add((LQ*TALL).astype('<f4')),nor=add(np.c_[np.round(LN*127),np.zeros(m)].astype(np.int8)),ch=[dict(k='uv',c=3,o=add(np.c_[ucol,np.where((pt[sv]==4)&(k in('wight','ghoul')),4.1,pt[sv])].astype('<f4'))),dict(k='lock',c=3,o=add(np.c_[ac,al,sd_+16*((pt[sv]==3)&(k not in('orcman','gaffer')))].astype('<f4')))]);o['si']=add(top.astype(np.uint8));o['sw']=add(tb.astype(np.uint8));o['idx']=add(LF.astype('<u4' if o['big'] else '<u2').ravel());ME.append(o);say('locks',K_,m,'points',len(LF),'triangles')
HB=load('person_player.bytes')[0]['bones'];BO=[]
for i,a in enumerate(N):
    p=par[i];lp=NP[a] if p<0 else R.W[p].T@(NP[a]-NP[N[p]]);M=np.eye(4);M[:3,:3]=R.W[i];M[:3,3]=NP[a]*TALL;BO.append(dict(n=a,par=p,p=[float(q)*TALL for q in lp],q=HB[i]['q'],s=HB[i]['s'],bind=[float(q) for q in np.linalg.inv(M).T.ravel()]))
_c=np.load(OUT+k+'_maps.npz')['col'].astype(np.float32);_s=_c.shape[0];_u=np.clip((uu*_s).astype(int),0,_s-1);_g=_c[_u[:,1],_u[:,0]]@np.array([.3,.6,.1]);md=lambda m:float(np.mean(_g[m])) if m.any() else .2
def iris_():   # how light the coloured part of the eye is painted, for other colours of eye
    g=_c[_u[:,1],_u[:,0]][pt[vi]==4]@np.array([.3,.6,.1]);g=g[(g>.02)&(g<.22)];return float(np.median(g)) if len(g) else 0.
HIGH=float(Q[:,1].max());hd=dict(mid=[md((pt[vi]==1)&(dye[vi]>0)),md(pt[vi]==2),iris_()],flesh=[float(np.median(_c[_u[:,1],_u[:,0],i][(pt[vi]==0)&face[vi]])) for i in range(3)],kind='person',name=WHO[0],sex=WHO[1],age=dict(boy='child',lass='child',boyb='child',boyc='child',lassb='child',lassc='child',gaffer='elder',granny='elder').get(k,'adult'),folk=next((f for q,f in(('elf','elf'),('dwarf','dwarf'),('half','halfling'),('orc','orc')) if k.startswith(q)),WHO[0][5:] if k in STAND else 'human'),body='hero',job=WHO[2],tall=STAND.get(k,HIGH*TALL)/(HIGH*TALL),broad=1,high=HIGH*TALL,hero=WHO[0],bones=BO,meshes=ME);hd.update(dict(grip=GR) if GR else {});h=json.dumps(hd,separators=(',',':')).encode();h+=b' '*(-len(h)%4)
open(MOD+'person_'+WHO[0]+'.bytes','wb').write(gzip.compress(b'\x45\x44\x4e\x31'+len(h).to_bytes(4,'little')+h+bytes(data),9,mtime=0));say('file',len(h),len(data)//1024,'KB')
np.savez(OUT+k+'_where.npz',tall=TALL,gd=gd)   # how the head was moved, for other faces on this body (otherfaces.py)
sys.path.insert(0,HERO);import eyes as EY;EY.eyes(MOD+'person_'+WHO[0]+'.bytes',say)   # lids that close, lashes on their edges
# --- pictures: colour with the pressed shade in alpha; bumps in red and green, metal in blue, roughness in alpha
a=np.load(OUT+k+'_maps.npz');mk=a['m'];S_=mk.shape[0];col=a['col'].astype(np.float32);mr=a['mr'].astype(np.float32);no=a['nor'].astype(np.float32);ao=a['ao'].astype(np.float32);hit=mk&(no.sum(2)>.05);c2=a['col2'].astype(np.float32);no[mk&~hit]=(.5,.5,1);z2=mk&~hit&(c2.sum(2)>.001);col[z2]=c2[z2];mr[z2]=(0,.7);hit=hit|z2;# a triangle no ray found a colour for takes that of its nearest neighbour of the same kind
TF=np.arange(nl).reshape(-1,3);UU=uv[TF]*S_;cu=np.clip(UU.mean(1).astype(int),0,S_-1);okc=hit[cu[:,1],cu[:,0]];pc=P[lv[TF]].mean(1);kd_=pt[lv[TF[:,0]]]*2+dye[lv[TF[:,0]]];bad_=np.nonzero(~okc)[0]
fq_=np.zeros(len(me.vertices),int)
if 'fur' in me.attributes:me.attributes['fur'].data.foreach_get('value',fq_)
fq_=np.nonzero((fq_[lv[TF]]>0).all(1)&(col[cu[:,1],cu[:,0]].sum(1)>1.8*np.median(col[cu[:,1],cu[:,0]].sum(1)[(fq_[lv[TF]]>0).all(1)])))[0] if fq_.any() else [];say('pale fur painted over',len(fq_));okc[fq_]=False;pale_=set(map(int,fq_));bad_=np.nonzero(~okc)[0]   # fur that took the colour of a tusk above it
for t in bad_:
    g_=np.nonzero(okc&(kd_==kd_[t]))[0]
    if not len(g_):continue
    q=g_[np.argmin(((pc[g_]-pc[t])**2).sum(1))];a0,b0,c0=UU[t];x0,y0=np.clip(np.floor(UU[t].min(0)).astype(int)-1,0,S_-1);x1,y1=np.clip(np.ceil(UU[t].max(0)).astype(int)+1,0,S_-1);X_,Y_=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));ar=np.cross(b0-a0,c0-a0)
    if abs(ar)<1e-9:continue
    E_=lambda p,r:((r[0]-p[0])*(Y_+.5-p[1])-(r[1]-p[1])*(X_+.5-p[0]))/ar
    i_=(E_(a0,b0)>-.05)&(E_(b0,c0)>-.05)&(E_(c0,a0)>-.05)&(~hit[Y_,X_]|(int(t) in pale_));col[Y_[i_],X_[i_]]=col[cu[q,1],cu[q,0]];mr[Y_[i_],X_[i_]]=mr[cu[q,1],cu[q,0]];no[Y_[i_],X_[i_]]=(.5,.5,1);hit[Y_[i_],X_[i_]]=True
say('coloured from beside them',len(bad_));full=np.concatenate([col,ao[...,None],no[...,:2],mr],2);say('covered',mk.mean().round(3),'missed',(mk&~hit).sum()/mk.sum())
def grow(A,ok,nn):
    ok=ok.copy()
    for _ in range(nn):
        if ok.all():break
        t=np.zeros_like(A);q=np.zeros(ok.shape,np.float32)
        for dy,dx in((0,1),(0,-1),(1,0),(-1,0)):r=np.roll(ok,(dy,dx),(0,1));t+=np.roll(A,(dy,dx),(0,1))*r[...,None];q+=r
        z_=~ok&(q>0);A[z_]=t[z_]/q[z_][:,None];ok|=z_
    return A
full=grow(full,hit,14);srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-6,1)**(1/2.4)-.055)
def png(name,A):
    im=bpy.data.images.new(name,S_,S_,alpha=True,is_data=True);im.alpha_mode='CHANNEL_PACKED';im.pixels.foreach_set(np.clip(A,0,1).astype(np.float32).ravel());im.filepath_raw=TEX+name+'.png';im.file_format='PNG';im.save()
def texels(T):   # the dots of the picture that these faces cover
    m_=np.zeros((S_,S_),bool)
    for t_ in T:
        a0,b0,c0=uu[t_]*S_;ar=np.cross(b0-a0,c0-a0)
        if abs(ar)<1e-9:continue
        x0,y0=np.floor(np.minimum(np.minimum(a0,b0),c0)).astype(int);x1,y1=np.ceil(np.maximum(np.maximum(a0,b0),c0)).astype(int);X_,Y_=np.meshgrid(np.arange(x0,x1+1).clip(0,S_-1),np.arange(y0,y1+1).clip(0,S_-1));E_=lambda p,q:((q[0]-p[0])*(Y_+.5-p[1])-(q[1]-p[1])*(X_+.5-p[0]))/ar;i_=(E_(a0,b0)>-.05)&(E_(b0,c0)>-.05)&(E_(c0,a0)>-.05);m_[Y_[i_],X_[i_]]=True
    return m_
if os.path.exists(OUT+k+'_live.npz'):   # nor is it black from lying in the fold
    sk_=(pt[vi[F]]==0).all(1);W_=np.zeros((S_,S_))   # how far each dot lies on the lid, evenly from point to point
    for t_ in F[(LIDS[vi[F]].max(1)>.02)&sk_]:
        a0,b0,c0=uu[t_]*S_;ar=np.cross(b0-a0,c0-a0)
        if abs(ar)<1e-9:continue
        x0,y0=np.floor(uu[t_].min(0)*S_).astype(int)-1;x1,y1=np.ceil(uu[t_].max(0)*S_).astype(int)+1;X_,Y_=np.meshgrid(np.arange(x0,x1+1).clip(0,S_-1),np.arange(y0,y1+1).clip(0,S_-1));E_=lambda p,q:((q[0]-p[0])*(Y_+.5-p[1])-(q[1]-p[1])*(X_+.5-p[0]))/ar
        u_=np.stack([E_(b0,c0),E_(c0,a0),E_(a0,b0)],-1);i_=u_.min(-1)>-.15;W_[Y_[i_],X_[i_]]=np.maximum(W_[Y_[i_],X_[i_]],(u_[i_].clip(0,1)*LIDS[vi[t_]]).sum(-1))
    c3=B0[vi[F]].mean(1);up=texels(F[sk_&(c3[:,0]<0)&(abs(-c3[:,0]-e[0])<1.1*Rr)&(c3[:,2]>e[2]+.75*Rr)&(c3[:,2]<e[2]+1.7*Rr)&(c3[:,1]<e[1]+.5*Rr)&(LIDS[vi[F]].max(1)<.05)]);g_=full[...,:3][up];lum=g_.mean(1);t_=np.median(g_[lum>np.percentile(lum,30)],0)   # the colour of the skin just over the eye without the scar
    m_=W_>.02;h_=ss(.05,.55,W_[m_])[:,None];h_=h_*(1-ss(.55,.85,full[...,:3][m_].mean(1)/t_.mean()))[:,None] if FINE else h_;full[...,:3][m_]=full[...,:3][m_]*(1-h_)+t_*h_;full[...,3][m_]=np.maximum(full[...,3][m_],.80*h_[:,0]);full[...,4:6][m_]=full[...,4:6][m_]*(1-.85*h_)+.5*.85*h_;q_=np.median(full[...,6:8][up],0);full[...,6:8][m_]=full[...,6:8][m_]*(1-h_)+q_*h_;say('lids',int(m_.sum()),'dots, coloured',t_.round(3),'from',int(up.sum()))
if FINE:m_=texels(F[(pt[vi[F]]==5).all(1)]);full[...,7][m_]=.90;full[...,6][m_]=1;full[...,4][m_]=full[...,5][m_]=.5   # no shine on lashes
if k=='dyer' or 'bun' in D.files:   # the parting: bare scalp between the hair of the left and of the right
    for t_ in F[(pt[vi[F]]==2).all(1)&(abs(B0[vi[F]][...,0]).min(1)<.004)]:
        p3=B0[vi[t_]]
        if p3[:,1].min()>.045 or p3[:,2].max()<e[2]+.06:continue
        a0,b0,c0=uu[t_]*S_;ar=np.cross(b0-a0,c0-a0)
        if abs(ar)<1e-9:continue
        x0,y0=np.floor(uu[t_].min(0)*S_).astype(int)-1;x1,y1=np.ceil(uu[t_].max(0)*S_).astype(int)+1;X_,Y_=np.meshgrid(np.arange(x0,x1+1).clip(0,S_-1),np.arange(y0,y1+1).clip(0,S_-1));E_=lambda p,q:((q[0]-p[0])*(Y_+.5-p[1])-(q[1]-p[1])*(X_+.5-p[0]))/ar
        u_=np.stack([E_(b0,c0),E_(c0,a0),E_(a0,b0)],-1);i_=u_.min(-1)>-.10;q_=u_[i_]@p3;x_=q_[:,0]-.0004*np.sin(q_[:,1]*120);f_=(np.exp(-(x_/.0011)**2)*.30*(1-ss(.000,.040,q_[:,1])))[:,None];sh_=(1-.40*np.exp(-(x_/.0045)**2))[:,None];y,x=Y_[i_],X_[i_];full[y,x,:3]=full[y,x,:3]*sh_*(1-f_)+np.array([.26,.15,.10])*f_
if 'browp' in D.files:   # brows painted on the skin hair by hair, as fine as the picture goes
    bp_=D['browp'];kb_=kdtree.KDTree(len(bp_));[kb_.insert(V(p),i) for i,p in enumerate(bp_)];kb_.balance();lo3,hi3=bp_.min(0)-.003,bp_.max(0)+.003;c3=B0[vi[F]];ok=(pt[vi[F]]==0).all(1)&(c3.max(1)>lo3).all(1)&(c3.min(1)<hi3).all(1);nd=0;D_=np.zeros((S_,S_))
    for t_ in F[ok]:
        a0,b0,c0=uu[t_]*S_;ar=np.cross(b0-a0,c0-a0)
        if abs(ar)<1e-9:continue
        x0,y0=np.floor(uu[t_].min(0)*S_).astype(int)-1;x1,y1=np.ceil(uu[t_].max(0)*S_).astype(int)+1;X_,Y_=np.meshgrid(np.arange(x0,x1+1).clip(0,S_-1),np.arange(y0,y1+1).clip(0,S_-1));E_=lambda p,q:((q[0]-p[0])*(Y_+.5-p[1])-(q[1]-p[1])*(X_+.5-p[0]))/ar
        u_=np.stack([E_(b0,c0),E_(c0,a0),E_(a0,b0)],-1);i_=u_.min(-1)>-.10
        for y,x,p in zip(Y_[i_],X_[i_],u_[i_]@B0[vi[t_]]):D_[y,x]=sum(math.exp(-(h[2]/.00034)**2) for h in kb_.find_range(V(p),.0009))
    f_=(.88*(1-np.exp(-np.maximum(D_-.7,0)/2.)))[...,None];lin_=np.array(D['brc'] if 'brc' in D.files else [.050,.027,.0145]);
    if lin_.mean()>.2:   # pale brows: single hairs, some still dark, over skin that they shade
        bh_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(bp_,axis=0),axis=1)>.002)];hr_=np.random.RandomState(6).rand(bh_.max()+1)[bh_];hs_=np.where(hr_<.42,.14+.35*hr_,.62+.55*(hr_-.42));SH_=np.ones((S_,S_))
        for t_ in F[ok]:
            a0,b0,c0=uu[t_]*S_;ar=np.cross(b0-a0,c0-a0)
            if abs(ar)<1e-9:continue
            x0,y0=np.floor(uu[t_].min(0)*S_).astype(int)-1;x1,y1=np.ceil(uu[t_].max(0)*S_).astype(int)+1;X_,Y_=np.meshgrid(np.arange(x0,x1+1).clip(0,S_-1),np.arange(y0,y1+1).clip(0,S_-1));E_=lambda p,q:((q[0]-p[0])*(Y_+.5-p[1])-(q[1]-p[1])*(X_+.5-p[0]))/ar
            u_=np.stack([E_(b0,c0),E_(c0,a0),E_(a0,b0)],-1);i_=u_.min(-1)>-.10
            for y,x,p in zip(Y_[i_],X_[i_],u_[i_]@B0[vi[t_]]):
                if D_[y,x]>.05:h_=min(kb_.find_range(V(p),.0009),key=lambda h:h[2]);SH_[y,x]=hs_[h_[1]]
        full[...,:3]*=1-.42*np.clip(D_/2.5,0,1)[...,None];lin_=lin_*SH_[...,None]
    full[...,:3]=full[...,:3]*(1-f_)+lin_*f_;say('brows painted',int((D_>.2).sum()),'dots, thickest',D_.max().round(1))
for hn_ in [q for q in('hairp','beardp') if q in D.files]:   # the hair at the forehead begins as single hairs on the skin, and a short beard is made of them
    hp_=D[hn_];cell=.00045;from collections import Counter;W3={}
    for q in np.floor(hp_/cell).astype(int):q=tuple(q);W3[q]=W3.get(q,0)+1
    lo3,hi3=hp_.min(0)-.002,hp_.max(0)+.002;c3=B0[vi[F]];ok=(pt[vi[F]]==0).all(1)&(c3.max(1)>lo3).all(1)&(c3.min(1)<hi3).all(1);D_=np.zeros((S_,S_));O_=[(a,b,c) for a in(-1,0,1) for b in(-1,0,1) for c in(-1,0,1)]
    for t_ in F[ok]:
        a0,b0,c0=uu[t_]*S_;ar=np.cross(b0-a0,c0-a0)
        if abs(ar)<1e-9:continue
        x0,y0=np.floor(uu[t_].min(0)*S_).astype(int)-1;x1,y1=np.ceil(uu[t_].max(0)*S_).astype(int)+1;X_,Y_=np.meshgrid(np.arange(x0,x1+1).clip(0,S_-1),np.arange(y0,y1+1).clip(0,S_-1));E_=lambda p,q:((q[0]-p[0])*(Y_+.5-p[1])-(q[1]-p[1])*(X_+.5-p[0]))/ar
        u_=np.stack([E_(b0,c0),E_(c0,a0),E_(a0,b0)],-1);i_=u_.min(-1)>-.10
        for y,x,p in zip(Y_[i_],X_[i_],u_[i_]@B0[vi[t_]]):
            a,b,c=np.floor(p/cell).astype(int);D_[y,x]=sum(W3.get((a+i,b+j,c+l),0) for i,j,l in O_)
    kb_,pc_=(.93,30 if 'ramp' not in D else 22) if hn_=='hairp' else (float(D['beardk']),62);x_=D_/max(np.percentile(D_[D_>0],pc_),1);f_=(kb_*(1-np.exp(-x_*1.1-(.9*x_*x_ if hn_=='hairp' else 0))))[...,None];hc_=np.array(D['hrc'] if 'hrc' in D.files else [.021,.0125,.0080])
    if hn_=='hairp' and FINE and k!='dyer':   # the colour of the hair it runs into, a little uneven as strands are
        cu_=uu[F[(pt[vi[F]]==2).all(1)]].mean(1)*S_;q_=np.clip(cu_.astype(int),0,S_-1);hc_=full[q_[:,1],q_[:,0],:3].mean(0)*(.66+.42*np.clip(x_/1.7,0,1.3))[...,None];say('hair is',full[q_[:,1],q_[:,0],:3].mean(0).round(3),'first hairs',np.round(D['hrc'],3) if 'hrc' in D.files else '')
    if hn_=='beardp' and FINE and (pt==3).any():   # and a short beard that of the longer one it runs into
        cu_=uu[F[(pt[vi[F]]==3).all(1)]].mean(1)*S_;q_=np.clip(cu_.astype(int),0,S_-1);g_=full[q_[:,1],q_[:,0],:3];g_=g_[g_.sum(1)>=np.median(g_.sum(1))*.7];hc_=g_.mean(0)*(.78+.34*np.clip(x_/1.7,0,1.3))[...,None];say('beard is',g_.mean(0).round(3),'was',np.round(D['hrc'],3) if 'hrc' in D.files else '')
    full[...,:3]=full[...,:3]*(1-f_)+hc_*f_;full[...,7]=np.maximum(full[...,7],.8*f_[...,0]);full[...,6]=np.maximum(full[...,6],f_[...,0]/kb_);say(hn_,'painted',int((D_>0).sum()),'dots, middle',np.percentile(D_[D_>0],[25,50,75]))
if PELT.any():   # nothing sewn or worn pale shows between the tufts
    m_=np.zeros((S_,S_),bool)
    for t_ in F[PELT[vi[F]].all(1)]:
        a0,b0,c0=uu[t_]*S_;ar=np.cross(b0-a0,c0-a0)
        if abs(ar)<1e-9:continue
        x0,y0=np.floor(np.minimum(np.minimum(a0,b0),c0)).astype(int);x1,y1=np.ceil(np.maximum(np.maximum(a0,b0),c0)).astype(int);X_,Y_=np.meshgrid(np.arange(x0,x1+1).clip(0,S_-1),np.arange(y0,y1+1).clip(0,S_-1));E_=lambda p,q:((q[0]-p[0])*(Y_+.5-p[1])-(q[1]-p[1])*(X_+.5-p[0]))/ar;i_=(E_(a0,b0)>-.05)&(E_(b0,c0)>-.05)&(E_(c0,a0)>-.05);m_[Y_[i_],X_[i_]]=True
    m_=m_|np.roll(m_,2,0)|np.roll(m_,-2,0)|np.roll(m_,2,1)|np.roll(m_,-2,1);full[...,:3][m_]=np.minimum(full[...,:3][m_],np.array([.036,.023,.0145]));full[...,7][m_]=.86;full[...,6][m_]=0;say('hide under the fur',int(m_.sum()))
if FINE:   # the one dot all the lashes take their shine from
    b_=gzip.decompress(open(MOD+'person_'+WHO[0]+'.bytes','rb').read());n_=int.from_bytes(b_[4:8],'little');h_=json.loads(b_[8:8+n_]);d_=b_[8+n_:];q_=[c_ for m_ in h_['meshes'] if m_['name']=='face' for c_ in m_['ch'] if c_['k']=='uv'][0];N_=[m_['n'] for m_ in h_['meshes'] if m_['name']=='face'][0];u_=np.frombuffer(d_[q_['o']:q_['o']+N_*q_['c']*4],'<f4').reshape(-1,q_['c']);u_=u_[abs(u_[:,2]-5.3)<.05][0];x,y=int(u_[0]*S_),int(u_[1]*S_);full[max(y-2,0):y+3,max(x-2,0):x+3,6]=1;full[max(y-2,0):y+3,max(x-2,0):x+3,7]=.95;full[max(y-2,0):y+3,max(x-2,0):x+3,3]=.3
png(WHO[0]+'_c',np.concatenate([srgb(full[...,:3]),full[...,3:4]],2));png(WHO[0]+'_n',np.concatenate([full[...,4:6],full[...,6:7],full[...,7:8]],2));say('done')
