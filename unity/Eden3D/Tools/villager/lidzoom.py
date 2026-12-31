import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import sys;K=sys.argv[-1].split(',');sys.argv[-1]='wc'
from basefaces import *
from pose import *
from neutral import *
N=[]
for k in K:
    for q in list(bpy.data.objects):bpy.data.objects.remove(q)
    sc.camera=None;RULE.clear();B=base(k)
    v=B.v if hasattr(B,'v') else None
    o=obj('body',toB(B.a) if 0 else B.a,B.f,mat('clay',CLAY,.55,spec=.4));neutral(1.62,10,soft=True);
    n=f'z_{k}.png';shot(n,0,B.e[2]-.004,3.3,1500,700,420,x=B.e[0]);N.append(n);print('>> drawn',k,flush=True)
tile('z.jpg',N,2)
