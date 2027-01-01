"""shuts the eyes of everyone in a list and looks straight at each ball: how much of it still shows. b.sh shutcheck.py <list>,<from>,<to>"""
import sys,os;os.environ['REAL']='1';sys.path.insert(0,os.getcwd());A_=sys.argv[-1].split(',')
from newfaces import *
def open_(B):
    from mathutils.bvhtree import BVHTree
    bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);n=0
    for sd in(1,-1):
        for x in np.linspace(-.85,.85,35):
            for z in np.linspace(-.8,.8,33):
                if x*x+z*z>.85:continue
                y=-(1-x*x-z*z)**.5;h=bv.ray_cast(V(((B.e[0]+x*B.R)*sd,-.5,B.e[2]+z*B.R)),V((0,1,0)))[0];n+=h is None or h[1]>B.e[1]+y*B.R+.0004
    return n
bad=[]
for i in range(int(A_[1]),int(A_[2])):
    B=whole(J[i]);WL.lids(B,1.);n=open_(B)
    if n:bad.append((i,n))
print('>> shut',A_,'still open',bad,flush=True)
