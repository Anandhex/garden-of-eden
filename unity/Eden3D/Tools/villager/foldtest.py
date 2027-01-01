"""counts skin that turns over on the fine mesh: each slider at both ends, then a list. python3 foldtest.py [list,from,to]"""
import sys,json,numpy as np,facemix as F
Y=np.load('bank/layout.npz');z,f,c=Y['z'],Y['f'],Y['c1'];b=dict(z=z)
def get(k):
    if k not in b:d=np.load(f'bank/{k}.npz');b[k]=dict(a=d['a'],a1=d['a1'],e=d['e'],R=float(d['R']),sk=d['sk'])
n=lambda p:np.cross(p[f[:,2]]-p[f[:,0]],p[f[:,3]]-p[f[:,1]])
def turned(mix,s,man):
    [get(k) for k in mix];B=F.blend(b,mix,c=c);a0=B.a;F.slide(B,s,c);F.necked(B,c,man);m=(n(a0)*n(B.a)).sum(1)<0;return int(m.sum()),(a0[f[m]].mean((0,1)).round(3) if m.any() else '')
if len(sys.argv)<2:
    for g in'fm':
        for k in F.SLIDERS:
            r=[turned({g+'4':.8,g+'6':.2},{k:t},g=='m') for t in(-1,1)]
            if max(q[0] for q in r)>30:print(g,k,r)
else:
    n_,a,z_=sys.argv[1].split(',');J=json.load(open(f'people/{n_}.json'));bad=[(i,)+turned(J[i]['mix'],J[i]['sliders'],J[i]['sex']=='m') for i in range(int(a),int(z_))];print([q for q in bad if q[1]>30])
