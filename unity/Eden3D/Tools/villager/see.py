import bpy,sys,math,mathutils
k=sys.argv[-1];O='/private/tmp/claude-501/s/218368021492/scratchpad/hero/game/';bpy.ops.wm.open_mainfile(filepath=O+k+'.blend');sc=bpy.context.scene
import numpy as np
D=np.load(O+k+'.npz');e=D['e'];top=D['a1'][:,2].max()
c=bpy.data.objects.new('cc',bpy.data.cameras.new('cc'));sc.collection.objects.link(c);sc.camera=c
sc.render.engine='CYCLES';sc.cycles.samples=14;sc.cycles.use_denoising=True;sc.render.resolution_percentage=100
def shot(n,az,tz,dist,lens,w,h):
    a=math.radians(az);c.location=(math.sin(a)*dist,-math.cos(a)*dist,tz+dist*.06);d=mathutils.Vector((0,0,tz))-c.location;c.rotation_euler=d.to_track_quat('-Z','Y').to_euler();c.data.lens=lens;sc.render.resolution_x=w;sc.render.resolution_y=h;sc.render.filepath=O+'s_%s_%s.png'%(k,n);bpy.ops.render.render(write_still=True)
shot('b',22,top*.5,5,85,420,640);[setattr(o,'hide_render',True) for o in bpy.data.objects if o.name.startswith('bg')];shot('c',180,top*.5,5,85,420,640);[setattr(o,'hide_render',False) for o in bpy.data.objects if o.name.startswith('bg')];shot('f',14,e[2]-.02,1.6,105,640,640);shot('p',78,e[2]-.02,1.6,105,640,640);shot('n',0,e[2]-.02,1.6,105,640,640);print('>> seen')
