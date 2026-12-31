"""clean pictures of a mesh with no lens distortion, in Blender: views.py in.npz prefix [[name,centre,towards the camera,width in m,pixels across,pixels down],..] as JSON"""
import bpy,sys,numpy as np,mathutils
D=np.load(sys.argv[1]);v,f=D['v'].astype(float),D['f'].astype(int);out=sys.argv[2]
for o in list(bpy.data.objects):bpy.data.objects.remove(o)
P=np.c_[v[:,0],-v[:,2],v[:,1]]
m=bpy.data.meshes.new('m');m.from_pydata(P.tolist(),[],[list(dict.fromkeys(q)) for q in f.tolist()]);m.update();o=bpy.data.objects.new('m',m);bpy.context.collection.objects.link(o);m.shade_smooth()
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=12;sc.cycles.use_denoising=False;sc.cycles.device='CPU'
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.8,.8,.8,1);w.node_tree.nodes['Background'].inputs[1].default_value=.35
def sun(r,e):
    l=bpy.data.lights.new('s','SUN');l.energy=e;l.angle=.2;q=bpy.data.objects.new('s',l);q.rotation_euler=r;bpy.context.collection.objects.link(q)
sun((.7,.5,0),2.2);sun((.9,-.9,2.5),.8);sun((1.2,.2,-1.2),1.)
def shot(name,c,d,sz,W,H):
    cam=bpy.data.cameras.new('c');cam.type='ORTHO';cam.ortho_scale=sz;q=bpy.data.objects.new('c',cam);bpy.context.collection.objects.link(q)
    d=mathutils.Vector(d);c=mathutils.Vector(c);q.location=c+d*5;q.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler();sc.camera=q;sc.render.resolution_x=W;sc.render.resolution_y=H;sc.render.filepath=out+name+'.png';bpy.ops.render.render(write_still=True)
import json
for n,c,d,s,W,H in json.loads(sys.argv[3]):shot(n,c,d,s,W,H)
