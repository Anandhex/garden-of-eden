"""how far apart the base faces are: the average distance in mm between the same points of two faces, laid over each other at the eyes; prints the closest pairs. python3 facealike.py"""
import numpy as np,json,itertools
P={}
for k in[g+str(i) for g in'fm' for i in range(1,7)]+['f7','m7','m8']:
    D=np.load(f'facecheck/_{k}.npz');e=json.load(open(f'facecheck/_{k}.json'))['eye'];c=D['c1'];on=(c[:,1]<-.045)&(c[:,2]>1.325)&(c[:,2]<1.545)&(abs(c[:,0])<.09);P[k]=(D['a1'][on]-[0,e['y'],e['z']])*1e3
R=sorted((np.linalg.norm(P[a]-P[b],axis=1).mean(),a,b) for a,b in itertools.combinations(P,2) if a[0]==b[0]);print('closest:','  '.join(f'{a}/{b} {d:.1f}' for d,a,b in R[:10]))
