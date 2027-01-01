import os,sys;os.environ['REAL']='1';sys.path.insert(0,os.getcwd());sys.argv[-1]='wc'
from fine import *
a,_=lin2(FQ,CV,1);e=np.zeros(len(CV));e[np.unique(FQ[FS==29])]=1;r=subd(e[:,None]*np.ones(3),FQ,1)[0][:,0]>.5;np.save('bank/ear1.npy',r)
from mathutils.kdtree import KDTree
k=KDTree(len(a));[k.insert(V(p),i) for i,p in enumerate(a)];k.balance();i=[k.find(V(CV[q[0]]))[1] for q in lidrows()];np.save('bank/rim1.npy',i);print('>>',r.sum(),len(i))
# the edges along the middle line of the middle mesh
d=np.load('bank/layout.npz');c,f=d['c1'],d['f1'];m=(abs(c[:,0])<1e-4)&(c[:,1]<-.05);E=np.concatenate([f[:,[i,(i+1)%4]] for i in range(4)]);np.save('bank/mid1.npy',np.unique(np.sort(E[m[E].all(1)],1),axis=0))
