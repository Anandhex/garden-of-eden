import sys;sys.path.insert(0,__import__("os").path.dirname(__import__("os").path.abspath(__file__)))
import bpy
k=sys.argv[-1];bpy.ops.wm.open_mainfile(filepath=__import__("os").path.dirname(__import__("os").path.abspath(__file__))+'/'+k+'.blend')
from studio import *
import studio;studio.sc=bpy.context.scene
p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.get_devices();[setattr(d,'use',True) for d in p.devices];studio.sc.cycles.samples=32
studio.shot(k+'_h.png',{'girl':18,'trader':14,'maid':-14,'smith':-16,'man':-18}[k],1.60 if k in('man','smith','trader') else 1.40,1.75,85,800,900)
studio.shot(k+'_b.png',{'girl':150,'trader':115,'maid':-105,'smith':-115,'man':-120}[k],1.60 if k in('man','smith','trader') else 1.40,1.75,85,800,900)
