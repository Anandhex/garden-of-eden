# Lays the net of the drawn body (base.npz: its loops, zones and everything built on them) over a real head and neck, so all that
# was made for it, hair, beards, clothes and moves, still fits. python3 reg.py m|f writes base_real_m.npz
import sys,numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix,diags
from scipy.sparse.linalg import splu
from scipy.interpolate import RBFInterpolator
k=sys.argv[1];D=np.load('base.npz');FQ=D['f'];FS=D['fs']
Sm=np.load('base_m.npz')['v'];Sf=D['v'];Rm=np.load('real_m.npz');Rf=np.load('real_f.npz');Tm=Rm['v'];Tf=Rf['v'];tri=Rm['t']
def norms(v,f):
    n=np.zeros_like(v)
    for a,b,c in ([(0,1,2)] if f.shape[1]==3 else [(0,1,2),(0,2,3)]):
        q=np.cross(v[f[:,b]]-v[f[:,a]],v[f[:,c]]-v[f[:,a]])
        for i in (a,b,c):np.add.at(n,f[:,i],q)
    return n/np.maximum(np.linalg.norm(n,axis=1),1e-12)[:,None]
eS=np.array([.0407,-.0828,1.63]);eT=(Rm['eL'].min(0)+Rm['eL'].max(0))/2
nT=norms(Tm,tri);nS=norms(Sm,FQ)
def front(v,n,x,z,r=.0025):   # the foremost point there
    d=np.hypot(v[:,0]-x,v[:,2]-z);i=np.nonzero(d<r)[0]
    if len(i)==0:i=d.argsort()[:3]
    return i[v[i,1].argmin()]
def side(v,n,y,z,r=.003):
    d=np.hypot(v[:,1]-y,v[:,2]-z);i=np.nonzero((d<r)&(v[:,0]>0))[0]
    if len(i)==0:i=d.argsort()[:3]
    return i[v[i,0].argmax()]
def rim(v,e,R,xi,xo,zi,zo,t,up):   # the edge of a lid: the first skin met above or below the middle of the opening
    x=xi+(xo-xi)*t;zc=zi+(zo-zi)*t;w=(abs(v[:,0]-x)<R*.07)&(np.linalg.norm(v-e,axis=1)>R*.985)&(np.linalg.norm(v-e,axis=1)<R*1.35)&(v[:,1]<e[1]-R*.2)
    w&=(v[:,2]>zc) if up else (v[:,2]<zc);i=np.nonzero(w)[0];q=abs(v[i,2]-zc);j=i[q<q.min()+R*.05];return j[v[j,1].argmin()]
L=[]  # pairs of places: in the drawn man, in the real one
F=lambda a,b:L.append((front(Sm,nS,a[0],a[1],.005),front(Tm,nT,*b)))
F((.071,1.6287),(.0509,1.5729));F((.0237,1.6274),(.0185,1.5718))
F((0,1.5873),(0,1.542));F((0,1.5696),(0,1.530));F((.0322,1.584),(.0195,1.537));F((.0329,1.5393),(.029,1.502))
F((0,1.5577),(0,1.5097));F((0,1.5196),(0,1.4927));F((0,1.5415),(0,1.5035));F((0,1.5365),(0,1.4985));F((0,1.633),(0,1.572));F((.059,1.6596),(.036,1.588));F((.025,1.656),(.012,1.585));F((.082,1.650),(.052,1.583))
F((0,1.70),(0,1.625));F((.05,1.70),(.04,1.625));F((0,1.505),(0,1.480));F((.03,1.495),(.025,1.472));F((.018,1.611),(.012,1.556));F((.055,1.585),(.040,1.540));F((.055,1.55),(.043,1.508))
def low(v,x):
    i=np.nonzero((abs(v[:,0]-x)<.003)&(v[:,1]<-.09)&(v[:,2]>1.43))[0];return i[v[i,2].argmin()]
L.append((low(Sm,0),low(Tm,0)))
G=lambda a,b:L.append((side(Sm,nS,*a),side(Tm,nT,*b)))
G((0,1.6675),(-.0386,1.5795));G((.031,1.620),(-.0206,1.560));G((-.010,1.5597),(-.051,1.5266));G((-.034,1.655),(-.0510,1.572))
top=lambda v:np.nonzero(abs(v[:,0])<1e-3)[0][v[abs(v[:,0])<1e-3,2].argmax()]
L.append((top(Sm),top(Tm)))
def back(v,z):
    i=np.nonzero((abs(v[:,0])<.002)&(abs(v[:,2]-z)<.014))[0];return i[v[i,1].argmax()]
L.append((back(Sm,1.68),back(Tm,1.61)));L.append((back(Sm,1.56),back(Tm,1.52)))
for t in (.12,.27,.42,.57,.72,.87):
    for up in (1,0):
        L.append((rim(Sm,eS,.0384,.0237,.071,1.6274,1.6287,t,up),rim(Tm,eT,.012,.0185,.0509,1.5718,1.5729,t,up)))
L=np.array(L)
S0,T=(Sm,Tm.copy()) if k=='m' else (Sf,Tf.copy())
eL=Rm['eL'] if k=='m' else Rf['eL'];e=(eL.min(0)+eL.max(0))/2
sc,off=((1.03,np.array([0,.008,0])) if k=='m' else (.965,np.array([0,.006,-.027])))
T=T*sc+off;e=e*sc+off
for a,b in L[:26]:print(S0[a].round(3),T[b].round(3))
neck=1.425 if k=='m' else 1.285;blend=.05   # below this the body stays as it was
fix=np.nonzero(S0[:,2]<neck-.005)[0];near=fix[S0[fix,2]>neck-.16];an=near[::6]
P=np.concatenate([S0[L[:,0]],S0[L[:,0]]*[-1,1,1],S0[an]]);Q=np.concatenate([T[L[:,1]],T[L[:,1]]*[-1,1,1],S0[an]])
u,i=np.unique(P.round(5),axis=0,return_index=True);rb=RBFInterpolator(P[i],(Q-P)[i],kernel='linear',smoothing=1e-5)
hd=S0[:,2]>neck-.02;V=S0.copy();V[hd]+=rb(S0[hd])
ends={}
# loops inside the mouth, the nose and behind the lids keep their shape and are only carried along
E=np.unique(np.sort(np.concatenate([FQ[:,[i,(i+1)%4]] for i in range(4)]),1),axis=0);n=len(V)
A=coo_matrix((np.ones(len(E)*2),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(n,n)).tocsr();dg=np.asarray(A.sum(1)).ravel();Lp=diags(np.ones(n))-diags(1/dg)@A
tr=cKDTree(T);nt=norms(T,tri);rimS=np.unique(L[26:,0])
R=.012*sc;mouth=np.unique(FQ[FS==49])
goal=Lp@V
for it in range(14):
    ns=norms(V,FQ);d,j=tr.query(V,k=12);
    # the nearest place that faces the same way
    g=(nt[j]*ns[:,None]).sum(2);c=d+np.where(g>.35,0,.03);b=c.argmin(1);r=np.arange(n);dist=d[r,b];to=T[j[r,b]];good=(g[r,b]>.35)&hd
    # to the plane there, so it can slide along the skin
    N=nt[j[r,b]];to=V+N*((to-V)*N).sum(1)[:,None]
    w=np.where(good,np.exp(-(dist/(.018 if it<5 else .010))**2),0)*np.clip((S0[:,2]-(neck-.01))/blend,0,1);w[mouth]=0
    q=V*np.where(V[:,:1]<0,[[-1,1,1]],1)-e;w[np.linalg.norm(q,axis=1)<R*.97]=0
    stiff=[30,20,12,8,5,3,2,1.4,1,.7,.5,.4,.3,.3][it]
    W=w*1.;Y=to*W[:,None]
    lm=np.r_[L[:,0]];lw=[8,8,8,6,5,4,3,3,2,2,2,2,2,2][it]
    # places picked by eye hold on both sides
    mir=cKDTree(S0).query(S0[lm]*[-1,1,1])[1]
    for ii,t in ((lm,T[L[:,1]]),(mir,T[L[:,1]]*[-1,1,1])):
        W[ii]+=lw;Y[ii]+=t*lw
    hold=~hd|(S0[:,2]<neck-.005);W[hold]+=1e4;Y[hold]+=S0[hold]*1e4
    M=(stiff*(Lp.T@Lp)+diags(W+1e-6)).tocsc();lu=splu(M);V=lu.solve(stiff*(Lp.T@goal)+Y+V*1e-6)
    V=(V+(V[cKDTree(S0).query(S0*[-1,1,1])[1]]*[-1,1,1]))/2;goal=Lp@V*.5+goal*.5 if it<6 else Lp@V*.85+goal*.15
    print(it,'moved to within',(dist[good&hd]*1000).mean().round(2),'mm')
np.savez('base_real_%s.npz'%k,v=V,e=e,R=R*1.0,T=T,tt=tri)
