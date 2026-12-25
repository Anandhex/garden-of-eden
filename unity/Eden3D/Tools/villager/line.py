import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from studio import *
import bpy
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
R=[('maid',-1.42,16),('smith',-.72,10),('girl',0,-4),('man',.70,-10),('trader',1.40,-18)]
for k,x,a in R:
    with bpy.data.libraries.load(OUT+k+'.blend') as(s,d):d.objects=[o for o in s.objects if not o.startswith(('bg','l','c.','COL','t.')) or o.startswith(('lash','lacing'))]
    e=bpy.data.objects.new('P_'+k,None);sc.collection.objects.link(e)
    for o in d.objects:
        if o and o.type=='MESH':
            sc.collection.objects.link(o)
            if o.parent is None or o.parent.name.startswith('TURN'):o.parent=e
    e.location=(x,0 if k!='girl' else -.12,0);e.rotation_euler=(0,0,math.radians(a))
studio(True,40)
for o in bpy.data.objects:
    if o.type=='LIGHT':o.location=V(o.location)*1.35;o.data.energy*=2.0;o.data.size*=1.6
shot('line.png',0,.90,8.6,70,2400,1250);print('>> ok')
