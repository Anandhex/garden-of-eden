"""faces only, in plain clay, to judge the bones quickly: b.sh clay.py man,smith,...[;old]"""
import os,sys;os.environ['REAL']='1';HERO=os.path.dirname(os.path.abspath(__file__))+'/';sys.path.insert(0,HERO);A_=sys.argv[-1];W=A_.split(';')[0].split(',');old=A_.endswith(';old')
sys.argv[-1]=W[0]
if old:os.environ['PLAIN']='1'
from folk import *
import bpy,numpy as np
BASE=dict(man=M_,smith=M_,trader=dict(M_,nose=(.70,.86,.90),jaw=-.05,eye=.97),guard=GUARD,priest=PRIEST,gaffer=OLDM,girl=dict(W_,ear=.40),maid=dict(W_,**MAID),granny=OLDW,elfman=ELFM,elfwoman=ELFW,dwarfman=DWM,dwarfwoman=DWW,halfman=HAM,halfwoman=HAW,orcman=ORM,orcwoman=ORW,goblin=GOB,hobgoblin=HOB,ogre=OGR,troll=TRO,ghoul=GHO,wight=WIG,dryad=DRY)
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
skin_=bpy.data.materials.new('c');skin_.use_nodes=True;b=skin_.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(.48,.33,.26,1);b.inputs['Roughness'].default_value=.55
wh=bpy.data.materials.new('w');wh.use_nodes=True;wh.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.75,.72,.7,1);wh.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.15;ir=bpy.data.materials.new('i');ir.use_nodes=True;ir.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.05,.04,.03,1)
for i,k in enumerate(W):
    sys.argv[-1]=k;B=make(BASE[k]);z0=B.e[2]
    for r,an in enumerate((22,80)):
        a=math.radians(an);c,s=math.cos(a),math.sin(a);R=np.array([[c,-s,0],[s,c,0],[0,0,1]]);T_=np.array([i*.36,0,-r*.40])
        def add(v,f,m):
            me=bpy.data.meshes.new('m');me.from_pydata((((v-[0,0,z0])@R.T)+T_).tolist(),[],[tuple(map(int,q)) for q in f]);me.materials.append(m);me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));o=bpy.data.objects.new('m',me);bpy.context.collection.objects.link(o)
        keep=(B.a[B.f][:,:,2].mean(1)>z0-.19)&(abs(B.a[B.f][:,:,0]).mean(1)<.14);add(B.a,B.f[keep],skin_)
        for sd in(-1,1):
            th,ph=np.meshgrid(np.linspace(0,math.pi,25),np.linspace(0,2*math.pi,41));d=np.stack([np.sin(th)*np.cos(ph),-np.cos(th),np.sin(th)*np.sin(ph)],-1).reshape(-1,3);n=25;f=[(p*n+q,p*n+q+1,(p+1)*n+q+1,(p+1)*n+q) for p in range(40) for q in range(24)];e=B.e*[sd,1,1];add(e+d*B.R,[x for x in f if x[0]%25>3],wh);add(e+d*B.R*1.002,[x for x in f if x[0]%25<=3],ir)
sc=bpy.context.scene;n=len(W);cam=bpy.data.cameras.new('c');cam.type='ORTHO';cam.ortho_scale=max(n*.36,.8);co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);co.location=((n-1)*.18,-4,-.22);co.rotation_euler=(math.pi/2,0,0);sc.camera=co
for loc,e_,sz,col in(((-2.5,-3,2.2),190,1.0,(1,.95,.88)),((3,-2.5,.6),55,2.,(.8,.88,1)),((1.5,3,2.5),220,1.,(1,1,1))):
    l=bpy.data.lights.new('l','AREA');l.energy=e_;l.size=sz;l.color=col;o=bpy.data.objects.new('l',l);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(V(((n-1)*.18,0,-.2))-V(loc)).to_track_quat('-Z','Y').to_euler()
sc.world=bpy.data.worlds.new('w');sc.render.engine='BLENDER_EEVEE_NEXT';sc.eevee.taa_render_samples=24;sc.render.resolution_x=n*330;sc.render.resolution_y=int(n*330*.80/max(n*.36,.8));sc.view_settings.view_transform='AgX';sc.render.filepath=HERO+'clay_%s.png'%('old' if old else 'new');bpy.ops.render.render(write_still=True);print('>> done')
