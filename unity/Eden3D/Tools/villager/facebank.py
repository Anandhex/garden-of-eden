"""brings the fifteen approved faces onto one common fine layout, so that they can be mixed point by point. b.sh facebank.py wc. Reads bank/raw_<name>.pkl, writes bank/layout.npz (shared) and bank/<name>.npz"""
import os,sys,pickle;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));sys.argv[-1]='wc'
from fine import *
from mathutils.kdtree import KDTree
W=[g+str(i) for g,n in(('f',7),('m',8)) for i in range(1,n+1)];O=lambda d:(lambda B:(B.__dict__.update(d),B)[1])(type('B',(),{})())
L2,F2=subd(CV,FQ,2);N=len(L2);key=lambda f:np.sort(f,1);enc=lambda f:(lambda s:s[:,0]*(1<<42)+s[:,1]*(1<<21)+s[:,2])(key(f).astype(np.int64))
E2=enc(F2);on=np.zeros(len(F2),bool);J={}
for k in W:
    B=O(pickle.load(open(f'bank/raw_{k}.pkl','rb')));assert abs(B.z[:N]-L2).max()<1e-5,k
    f=B.f[(B.f<N).all(1)];cut=~np.isin(E2,enc(f));on|=cut;print('>>',k,len(B.a),'cut finer',int(cut.sum()),flush=True)
# the same on both sides, and a patch without holes
c=L2[F2].mean(1);kt=KDTree(len(c));[kt.insert(V(p),i) for i,p in enumerate(c)];kt.balance();i=np.nonzero(on)[0];on[[kt.find(V(c[j]*[-1,1,1]))[1] for j in i]]=1
for _ in range(2):t=np.zeros(N,bool);t[F2[on].ravel()]=1;on|=(t[F2].sum(1)>=4)
print('>> shared patch',int(on.sum()),flush=True);lay=None
for k in W:
    B=O(pickle.load(open(f'bank/raw_{k}.pkl','rb')));S=O(dict(a=B.a[:N].copy(),f=F2.copy(),z=L2.copy()));S.rw=B.rw[:N].copy();S.rw,_=lin2(FQ,rowmark(),2);S.fs=np.repeat(FS,16);dense(S,on,2)
    if lay is None:lay=dict(f=S.f.astype(np.int32),z=S.z,rw=S.rw,fs=S.fs,join=np.array(S.join,np.int32));np.savez('bank/layout.npz',f1=B.f1,c1=B.c1,**lay)
    assert (S.f==lay['f']).all();a=S.a.copy();new=np.arange(N,len(a));old=np.arange(N,len(B.a));kt=KDTree(len(old));[kt.insert(V(B.z[j]),int(j)) for j in old];kt.balance();hit=0;far=[]
    for j in new:
        g=kt.find_range(V(S.z[j]),2e-6)
        if g:q=min((np.linalg.norm(B.a[r[1]]-S.a[j]),r[1]) for r in g);far.append(q[0]);a[j]=B.a[q[1]];hit+=1
    far=np.array(far)*1e3;print('>>',k,'of',len(new),'finest points',hit,'are its own; they lie',far.max().round(2),'mm off the smoothed ones at most,',np.percentile(far,99).round(2),'for 99 in 100',flush=True)
    S.a=a;rejoin(S);np.savez(f'bank/{k}.npz',a=S.a.astype(np.float32),a1=B.a1.astype(np.float32),e=B.e,R=B.R,sk=B.sk);pickle.dump({q:v for q,v in B.__dict__.items() if q not in('a','f','z','a1','f1','c1','rw','fs','join','fs1','v')},open(f'bank/{k}_about.pkl','wb'),4)
