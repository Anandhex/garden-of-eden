"""step 2b, for smooth long hair: the painted hair is drawn out along the way it runs, so it lies in clean streaks instead of dots; and the nose is freed of stray dark. usage: python3 silk.py elfman"""
import os,sys,time,os,numpy as np
from scipy.spatial import cKDTree as KD
k=sys.argv[1];O=os.path.dirname(os.path.abspath(__file__))+'/game/';t0=time.time()
CURLY=k in('boyb','lassc')
if not CURLY and not os.path.exists(O+k+'_flow.npz'):sys.exit()
M=dict(np.load(O+k+'_maps.npz'));C=np.load(O+k+'_corners.npz');S=M['m'].shape[0];P=C['p'].reshape(-1,3,3);U=C['uv'].reshape(-1,3,2)*S;pt=C['part'].reshape(-1,3)[:,0]
def lay(ts):
    """the place on the model of every picture dot of these triangles"""
    X=[];Q=[]
    for t in ts:
        a,b,c=U[t];d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(d)<1e-9:continue
        x0,y0=np.maximum(np.floor(U[t].min(0)).astype(int)-1,0);x1,y1=np.minimum(np.ceil(U[t].max(0)).astype(int)+1,S-1);x,y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));x=x.ravel();y=y.ravel();px,py=x+.5,y+.5
        v=((px-a[0])*(c[1]-a[1])-(py-a[1])*(c[0]-a[0]))/d;w=((b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0]))/d;i=(v>-.02)&(w>-.02)&(v+w<1.02);X.append(np.c_[y,x][i]);Q.append(P[t][0]+np.outer(v[i],P[t][1]-P[t][0])+np.outer(w[i],P[t][2]-P[t][0]))
    X=np.concatenate(X);Q=np.concatenate(Q);_,i=np.unique(X[:,0]*S+X[:,1],return_index=True);return X[i],Q[i]
X,Q=lay(np.nonzero((pt==2)|((pt==3)&(not CURLY)))[0]);y,x=X.T;n=len(Q);print('dots',n,round(time.time()-t0,1))
A=[];D=[];F=None if CURLY else np.load(O+k+'_flow.npz')
for f in F.files if F else ():p=F[f];d=np.gradient(p,axis=1);A.append(p.reshape(-1,3));D.append(d.reshape(-1,3))
if CURLY:d=np.zeros_like(Q)
else:
    A=np.concatenate(A);D=np.concatenate(D);l=np.linalg.norm(D,axis=1);ok=l>1e-4;A=A[ok];D=D[ok]/l[ok][:,None]
    _,i=KD(A).query(Q,14,workers=4);d=D[i].mean(1);d/=np.linalg.norm(d,axis=1)[:,None]+1e-9
T=KD(Q);STEP=.0035;_,fw=T.query(Q+d*STEP,workers=4);_,bk=T.query(Q-d*STEP,workers=4)
def draw(V,N):
    s=V.copy();w=1.;a=b=np.arange(n)
    for j in range(1,N+1):a=fw[a];b=bk[b];g=.5+.5*np.cos(np.pi*j/(N+1));s=s+g*(V[a]+V[b]);w+=2*g
    return s/w
rs=np.random.RandomState(3);_,nb=T.query(Q,6,workers=4)
def grain(cell):   # one chance number to each little block of space
    q=np.floor(Q/cell).astype(np.int64);h=(q[:,0]*73856093^q[:,1]*19349663^q[:,2]*83492791)&0xfffff;return rs.rand(0x100000)[h]
def even(v):v=v-v.mean();return np.clip(v/(v.std()+1e-9),-2.2,2.2)
fine=even(draw(grain(.0016)[nb[:,:3]].mean(1),18));lock=even(draw(grain(.0060)[nb].mean(1),24))
if not CURLY:
    col=M['col'].astype(np.float32);c=col[y,x];hit=c.sum(1)>.01;med=np.median(c[hit],0);c[~hit]=med;c=draw(c[nb].mean(1),20);lum=c.mean(1,keepdims=True);c=np.where(lum<.55*med.mean(),c*(.55*med.mean()/np.maximum(lum,1e-4)),c)
    col[y,x]=np.clip(c*(1+.10*fine+.11*lock)[:,None],0,1);M['col']=col.astype(np.float16)
    nor=M['nor'].astype(np.float32);v=nor[y,x];v[v.sum(1)<.05]=(.5,.5,1);v[:,:2]=.5+(v[:,:2]-.5)*.28;v[:,2]=1;nor[y,x]=v
    mr=M['mr'].astype(np.float32);r=draw(mr[y,x],20);r[:,1]=np.clip(.50-.05*fine-.04*lock,.36,.62);r[:,0]=0;mr[y,x]=r;M['mr']=mr.astype(np.float16)
    ao=M['ao'].astype(np.float32);ao[y,x]=draw(ao[y,x][nb].mean(1),8)
else:   # curls stay as they were painted: each ringlet light on its round, and the hair between them darker
    col=M['col'].astype(np.float32);c=col[y,x];hit=c.sum(1)>.01;med=np.median(c[hit],0);H=np.nonzero(hit)[0];_,near=KD(Q[H]).query(Q,2,workers=4);dist=np.linalg.norm(Q[H[near[:,0]]]-Q,axis=1);own=c[H[near]].mean(1);lum=own.mean(1);lum/=np.median(lum[hit]);deep=np.clip(dist/.0013,0,1);lum=np.clip(lum,.55,1.6)**1.5*(1-.74*deep*deep*(3-2*deep));lum=lum[nb[:,:3]].mean(1);lum/=lum.mean()
    col[y,x]=np.clip(med*(np.clip(lum,.26,1.9)*(1+.07*fine))[:,None],0,1);M['col']=col.astype(np.float16)
    nor=M['nor'].astype(np.float32);v=nor[y,x][H[near]].mean(1);v[:,:2]=.5+(v[:,:2]-.5)*1.0*(1-.7*deep)[:,None];v[:,2]=1;nor[y,x]=v;mr=M['mr'].astype(np.float32);r=mr[y,x];r[:,1]=.50+.12*deep;r[:,0]=0;mr[y,x]=r;M['mr']=mr.astype(np.float16);ao=M['ao'].astype(np.float32);ao[y,x]=np.maximum(draw(ao[y,x][nb].mean(1),4),.72)*(1-.45*deep)
# the nose: no stray dark in its folds
s=np.nonzero(pt==0)[0];s=s[(abs(P[s][:,:,0]).max(1)<.03)&(P[s][:,:,2].min(1)>P[...,2].max()-.30)];tip=P[s].reshape(-1,3);tip=tip[np.argmin(tip[:,1])];s=s[np.linalg.norm(P[s].mean(1)-tip,axis=1)<.032];X,Q=lay(s);y,x=X.T;c=col[y,x];m=np.median(c,0);b=c.mean(1)<.80*m.mean();c[b]=m;col[y,x]=c;M['col']=col.astype(np.float16);ao[y,x]=np.maximum(ao[y,x],.82);v=nor[y,x];v[v.sum(1)<.05]=(.5,.5,1);v[:,:2]=.5+(v[:,:2]-.5)*.5;nor[y,x]=v;M['ao']=ao.astype(np.float16);M['nor']=nor.astype(np.float16)
# the circlet: one clean metal, no smudges from the hair it lies on
s=np.nonzero((pt==1)&(P[...,2].min(1)>tip[2]+.05)&k.startswith('elf'))[0]
if len(s):
    X,Q=lay(s);y,x=X.T;c=col[y,x];lit=c.sum(1)>.05;col[y,x]=np.quantile(c[lit],.6,axis=0);ao[y,x]=np.maximum(ao[y,x],.9);nor[y,x]=(.5,.5,1);r=M['mr'].astype(np.float32);r[y,x]=(.35,.38);M['mr']=r.astype(np.float16);M['col']=col.astype(np.float16);M['ao']=ao.astype(np.float16);M['nor']=nor.astype(np.float16);print('circlet dots',len(X))
np.savez(O+k+'_maps.npz',**M);print('nose at',tip.round(3),'freed',int(b.sum()));print('done',round(time.time()-t0,1))
