# bust.py k1,k2,...: heads of the people as built, from ahead and from the side
import bpy,numpy as np,math,os,sys
H=os.path.dirname(os.path.abspath(__file__))+'/';from mathutils import Vector as V
for k in sys.argv[-1].split(','):
    bpy.ops.wm.open_mainfile(filepath=H+'game/'+k+'.blend');sc=bpy.context.scene;D=np.load(H+'game/'+k+'.npz');e=D['e']
    c=bpy.data.objects.new('kc',bpy.data.cameras.new('kc'));sc.collection.objects.link(c);sc.camera=c;c.data.lens=85;c.data.clip_start=.01;sc.render.resolution_x=420;sc.render.resolution_y=500;sc.render.resolution_percentage=100;sc.cycles.samples=12
    for a in(-28,-88):
        at=V((0,-.02,e[2]-.03));d=1.25*D['hs']/.79;r=math.radians(a);c.location=at+V((math.sin(r)*d,-math.cos(r)*d,.02));c.rotation_euler=(at-c.location).to_track_quat('-Z','Y').to_euler();sc.render.filepath=H+'game/bust_%s_%d.png'%(k,-a);sc.render.image_settings.file_format='PNG';bpy.ops.render.render(write_still=True)
