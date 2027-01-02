"""the skin of the neck and chest is painted in several pieces; where two of them meet the colour and the shade may differ by a little, and a zigzag line shows in low sun. This evens both sides out to their mean, over a finger's breadth.
usage: python3 seams.py [smith guard ...]   after game3.py (and before young.py). Not for the woman and the dyer, whose look is settled"""
import gzip,json,os,sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree as KT
H=os.path.dirname(os.path.abspath(__file__))+'/';R=os.environ.get('EDEN_UNITY',H+'../..')+'/Assets/Eden/Resources/Eden/';WIDE=.022   # metres
def one(k):
    b=gzip.open(R+f'Models/person_hero_{k}.bytes').read();n=int.from_bytes(b[4:8],'little');h=json.loads(b[8:8+n]);d=b[8+n:];P=[];U=[];T=[];at=0
    for m in h['meshes']:
        if m['name'] not in('near','face'):continue
        P.append(np.frombuffer(d,'<f4',m['n']*3,m['pos']).reshape(-1,3).astype(float));c=next(q for q in m['ch'] if q['k']=='uv');U.append(np.frombuffer(d,'<f4',m['n']*3,c['o']).reshape(-1,3).astype(float));T.append(np.frombuffer(d,'<u4' if m['big'] else '<u2',m['i'],m['idx']).reshape(-1,3).astype(int)+at);at+=m['n']
    P,U,T=map(np.concatenate,(P,U,T));top=P[:,1].max();chin=np.median(P[(U[:,2]>3.9)&(U[:,2]<4.1),1])-.105;T=T[(U[T,2]<.02).all(1)&(P[T,1].max(1)<chin)&(P[T,1].min(1)>chin-.34)]
    _,key=np.unique(np.round(P*2e4).astype(int),axis=0,return_inverse=True);key=key.ravel();E={}
    for t in T:
        for i,j in((0,1),(1,2),(2,0)):
            a,b_=t[i],t[j];a,b_=(a,b_) if key[a]<key[b_] else (b_,a);E.setdefault((key[a],key[b_]),[]).append((a,b_))
    S_=[(q[0],q[1]) for q in E.values() if len(q)==2 and max(np.linalg.norm(U[q[0][e],:2]-U[q[1][e],:2]) for e in(0,1))>.0015]
    f=R+f'Textures/hero_{k}_c.png';A=np.asarray(Image.open(f)).astype(float)/255;B=np.asarray(Image.open(R+f'Textures/hero_{k}_n.png')).astype(float)/255;S=A.shape[0]
    # every spot of the picture that is skin of the neck: where it lies, and which piece it belongs to
    lab=np.arange(len(P));e=np.concatenate([T[:,[0,1]],T[:,[1,2]]]);uk=np.unique(np.round(U[:,:2]*3e4).astype(int)*1,axis=0,return_inverse=True)[1].ravel();lab=uk.copy();
    while 1:
        o=lab.copy();mn=np.minimum(lab[uk[e[:,0]]],lab[uk[e[:,1]]]);np.minimum.at(lab,uk[e[:,0]],mn);np.minimum.at(lab,uk[e[:,1]],mn)
        if (o==lab).all():break
    px=[];py=[];pp=[];pl=[]
    for t in T:
        x,y=U[t,0]*S-.5,(1-U[t,1])*S-.5;X,Y=np.meshgrid(np.arange(int(np.floor(x.min()))-5,int(x.max())+7),np.arange(int(np.floor(y.min()))-5,int(y.max())+7));D=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
        if abs(D)<1e-9:continue
        w1=((X-x[0])*(y[2]-y[0])-(x[2]-x[0])*(Y-y[0]))/D;w2=((x[1]-x[0])*(Y-y[0])-(X-x[0])*(y[1]-y[0]))/D;s=4.5/np.sqrt(abs(D));g=(w1>-s)&(w2>-s)&(w1+w2<1+s)&(X>=0)&(Y>=0)&(X<S)&(Y<S);px.append(X[g]);py.append(Y[g]);pl.append(np.full(g.sum(),lab[uk[t[0]]]));pp.append((1-w1[g]-w2[g])[:,None]*P[t[0]]+w1[g][:,None]*P[t[1]]+w2[g][:,None]*P[t[2]])
    px,py,pl,pp=map(np.concatenate,(px,py,pl,pp));bare=B[py,px,2]<.04
    def see(u):
        x=np.clip((u[:,0]*S).astype(int),3,S-4);y=np.clip(((1-u[:,1])*S).astype(int),3,S-4);return np.mean([A[y+i,x+j] for i in(-2,0,2) for j in(-2,0,2)],0)
    Q=[];D_=[];L=[]
    for (a,b_),(c,e_) in S_:
        for t in np.linspace(0,1,7):
            ua=U[a,:2]*(1-t)+U[b_,:2]*t;uc=U[c,:2]*(1-t)+U[e_,:2]*t;Q.append(P[a]*(1-t)+P[b_]*t);D_.append((ua,uc));L.append((lab[uk[a]],lab[uk[c]]))
    if not Q:print(k,'no seams');return
    Q=np.array(Q);ua=np.array([q[0] for q in D_]);uc=np.array([q[1] for q in D_]);L=np.array(L);df=see(uc)-see(ua);KQ=KT(Q);nb=KQ.query_ball_point(Q,.006);even=lambda x:np.array([x[i].mean(0) for i in nb]);say=lambda w:print(w,abs(even(df)[:,:3]).mean().round(4),np.percentile(abs(even(df)[:,:3]),95).round(3),'shade',abs(even(df)[:,3]).mean().round(3),end='  ');print(k,len(S_),'edges;',end=' ');say('step before')
    for again in range(4):   # each round takes about half of what is left
        O=np.zeros((len(px),4))
        for side,sg in((0,.5),(1,-.5)):
            for l in np.unique(L[:,side]):
                s=np.nonzero(L[:,side]==l)[0];i=np.nonzero((pl==l)&bare)[0]
                if len(i)==0:continue
                r,j=KT(Q[s]).query(pp[i],min(12,len(s)));r=r.reshape(len(i),-1);j=j.reshape(len(i),-1);w=np.exp(-((r-r[:,:1])/.0022)**2);w/=w.sum(1)[:,None];v=(w[...,None]*df[s][j]).sum(1)*sg;O[i]+=v*(np.clip(1-r[:,0]/WIDE,0,1)**2)[:,None]
        new=A.copy();new[py,px]=A[py,px]+O;A=np.clip(new,0,1);df=see(uc)-see(ua)
    say('after');print();Image.fromarray(np.round(A*255).astype(np.uint8)).save(f,optimize=True)
for k in sys.argv[1:] or('man','smith','trader','gaffer','guard','priest','fighter','granny'):one(k)
