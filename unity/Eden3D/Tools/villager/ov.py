# ov.py out  name:npz[:key] ... : front, 3/4 and side of heads, orthographic, with a grid of centimetres
import sys,os;H=os.path.dirname(os.path.abspath(__file__))+'/';sys.path.insert(0,H)
from studio import *
A=sys.argv[sys.argv.index('--')+1:];out=A[0];jobs=[a.split(':') for a in A[1:]]
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
sc.render.engine='BLENDER_WORKBENCH';s=sc.display.shading;s.light='STUDIO';s.show_cavity=True;s.cavity_type='BOTH';s.color_type='SINGLE';s.single_color=(.72,.55,.46);sc.render.resolution_x=560;sc.render.resolution_y=700
c=bpy.data.objects.new('c',bpy.data.cameras.new('c'));sc.collection.objects.link(c);sc.camera=c;c.data.type='ORTHO';N=[];sc.view_settings.view_transform='Standard'
for j,(n,f,*k) in enumerate(jobs):
    D=np.load(H+f);z0,hh=(float(k[0]),float(k[1])) if k else (0,0);fa=D['t'] if 't' in D else D['f'] if 'f' in D else np.load(H+'base.npz')['f'];o=obj(n,D['v'],fa)
    es=[]
    if 'eL' in D and 'ef' not in D:es=[obj('e',D['eL'],[]),]
    c.data.ortho_scale=hh
    for a in (0,40,90):
        r=math.radians(a);c.location=(math.sin(r)*4,-math.cos(r)*4,z0);c.rotation_euler=(math.pi/2,0,r);fn=f'ov_{j}_{a}.png';sc.render.filepath=H+fn;bpy.ops.render.render(write_still=True);N.append(fn)
    for q in list(bpy.data.objects):
        if q!=c:bpy.data.objects.remove(q)
tile(out,N,3)
