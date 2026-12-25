import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy
k=sys.argv[-1];H=os.path.dirname(os.path.abspath(__file__))+'/';bpy.ops.wm.open_mainfile(filepath=H+k+'.blend')
import studio;studio.sc=bpy.context.scene
p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.get_devices();[setattr(d,'use',True) for d in p.devices];studio.sc.cycles.samples=20
z=1.72 if k in('man','smith','trader') else 1.51
studio.shot(k+'_z.png',{'girl':10,'trader':8,'maid':-8,'smith':-10,'man':-10}[k],z,1.75,170,560,460,up=.10)
