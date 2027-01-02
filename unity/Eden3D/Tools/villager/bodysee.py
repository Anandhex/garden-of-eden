"""one dressed body of the game, whole and its head close up, in its own colours: b.sh bodysee.py maid"""
import sys,os;os.environ['REAL']='1';sys.path.insert(0,os.getcwd());k=sys.argv[-1];sys.argv[-1]='wc'
from pose import *
from neutral import *
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(f'game/{k}.blend'));import studio,neutral,pose,cloth;D=np.load(f'game/{k}.npz')
for m in list(sys.modules.values()):
    if hasattr(m,'sc') and not isinstance(getattr(m,'sc'),bpy.types.Scene if 0 else type(None)):
        try:m.sc=bpy.context.scene
        except Exception:pass
sc=bpy.context.scene;globals()['sc']=sc
for o in list(bpy.data.objects):
    if o.type in('LIGHT','CAMERA') or o.name.startswith('bg') or o.name=='TURN':bpy.data.objects.remove(o)
sc.camera=None;neutral.neutral(1.62,14,soft=True);z=float(D['e'][2]);H_=1.8;N=[]
for i,(a,zz,l,r) in enumerate(((0,.92,42,(560,820)),(-35,z-.05,210,(820,820)),(-90,z-.05,210,(820,820)))):turn(a);n=f'z_{k}_{i}.png';shot(n,0,zz,4.6,l,*r);N.append(n)
print('>> drawn',k)
