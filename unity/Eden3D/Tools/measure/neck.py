"""girth of each mixed person's neck at set heights below the chin, as a tape would lie. A real neck stays nearly the same for 3 to 5 cm; one that grows at once is a slope into the shoulders.
python3 neck.py <folder with people.npz and people.json> <facecheck folder>   needs numpy and scipy"""
import json,sys,numpy as np
from scipy.spatial import ConvexHull,cKDTree
D=np.load(sys.argv[1]+'/people.npz');P=json.load(open(sys.argv[1]+'/people.json'))['people'];F=D['f']
B=np.load(sys.argv[2]+'/faces.npz');BJ=json.load(open(sys.argv[2]+'/faces.json'))['faces']
V=np.array([D['mid_'+p['sex']]+D['v'][i]*1e-4 for i,p in enumerate(P)])*1000
MEN=['m%d'%i for i in range(1,7)]   # the middle man is the mean of these six; this finds the people's points on the base mesh
back={int(a):i for i,a in enumerate(cKDTree(np.mean([B[k+'_v'] for k in MEN],0)).query(D['mid_m'])[1])}
E=np.unique(np.sort(np.concatenate([F[:,[i,(i+1)%4]] for i in range(4)]),1),axis=0);E=E[E[:,0]!=E[:,1]];T=np.radians(17);N=np.array([0,-np.sin(T),np.cos(T)])
def girth(v,o):
    d=(v-o)@N;a,b=d[E[:,0]],d[E[:,1]];m=a*b<0;k=(a[m]/(a[m]-b[m]))[:,None];c=v[E[m,0]]*(1-k)+v[E[m,1]]*k;q=np.c_[c[:,0],(c-o)@np.cross(N,[1.,0,0])];h=q[ConvexHull(q).vertices];return np.linalg.norm(h-np.roll(h,1,0),axis=1).sum()
DOWN=(16,24,32,40,48)
G=[]
for v,p in zip(V,P):
    c=v[back[BJ[max(p['mix'],key=p['mix'].get)]['landmarks']['chin_bottom']]][2]
    G.append([girth(v,np.array([0,v[(abs(v[:,0])<4)&(abs(v[:,2]-c+d)<4),1].min(),c-d])) for d in DOWN])
G=np.array(G)
for s,top in(('f',390),('m',460)):
    I=np.array([i for i,p in enumerate(P) if p['sex']==s]);g=G[I];print(s,'mm below the chin',DOWN,'mean',g.mean(0).round().tolist(),'sd',g.std(0).round().tolist(),'over',top,'at 32:',(I[g[:,2]>top]+1).tolist(),'grows over 15% from 16 to 32:',int((g[:,2]/g[:,0]>1.15).sum()))
