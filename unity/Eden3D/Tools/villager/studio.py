import bpy,math,mathutils,numpy as np,os
V=mathutils.Vector; OUT=os.path.dirname(os.path.abspath(__file__))+'/'
sc=bpy.context.scene
def mat(name,rgb=(.8,.8,.8),rough=.6,sss=0,vc=None,sheen=0,spec=.5,coat=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*rgb,1);b.inputs['Roughness'].default_value=rough;b.inputs['Specular IOR Level'].default_value=spec
    if sss:b.inputs['Subsurface Weight'].default_value=sss;b.inputs['Subsurface Radius'].default_value=(1,.35,.2);b.inputs['Subsurface Scale'].default_value=.012
    if sheen:b.inputs['Sheen Weight'].default_value=sheen;b.inputs['Sheen Roughness'].default_value=.4
    if coat:b.inputs['Coat Weight'].default_value=coat;b.inputs['Coat Roughness'].default_value=.05
    if vc:
        a=m.node_tree.nodes.new('ShaderNodeVertexColor');a.layer_name=vc;m.node_tree.links.new(a.outputs[0],b.inputs['Base Color'])
    return m
def lin(h): h=h.lstrip('#');return tuple(((c/12.92) if c<=.04045 else ((c+.055)/1.055)**2.4) for c in(int(h[i:i+2],16)/255 for i in(0,2,4)))
def obj(name,v,f,m=None,smooth=True):
    me=bpy.data.meshes.new(name);me.from_pydata([tuple(map(float,p)) for p in v],[],[tuple(int(i) for i in q) for q in f]);me.update()
    if smooth:me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    o=bpy.data.objects.new(name,me);sc.collection.objects.link(o)
    if m:me.materials.append(m)
    return o
def area(loc,at,e,s,c):
    l=bpy.data.lights.new('l','AREA');l.energy=e;l.size=s;l.color=c;o=bpy.data.objects.new('l',l);o.location=loc;o.rotation_euler=(V(at)-V(loc)).to_track_quat('-Z','Y').to_euler();sc.collection.objects.link(o);return o
def studio(cycles=True,samples=48):
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;b=w.node_tree.nodes['Background'];b.inputs[0].default_value=(.24,.23,.23,1);b.inputs[1].default_value=.55
    bg=mat('bg',lin('#8b7f78'),.95,spec=0);n=40;P=[];F=[]
    for i in range(n):
        t=i/(n-1);y,z=(-4+t*8,0) if t<.75 else (2+1.6*math.sin((t-.75)*4*math.pi/2),1.6*(1-math.cos((t-.75)*4*math.pi/2))) 
        P+=[(-9,y,z),(9,y,z)]
    P+=[(-9,3.6,9),(9,3.6,9)]
    for i in range(n):F.append((2*i,2*i+1,2*i+3,2*i+2))
    obj('bg',P,F,bg)
    area((-1.7,-2.6,2.7),(0,0,1.2),75,1.1,(1,.90,.80));area((2.4,-1.6,1.4),(0,0,1.1),16,2,(.80,.80,1));area((1.5,1.6,2.5),(0,0,1.3),95,.7,(.78,.80,1));area((-1.8,1.5,2.0),(0,0,1.2),45,.8,(1,.78,.62))
    sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=.35
    if cycles:
        sc.render.engine='CYCLES';p=bpy.context.preferences.addons['cycles'].preferences;sc.render.use_persistent_data=True;p.compute_device_type='METAL';p.get_devices();[setattr(d,'use',True) for d in p.devices];sc.cycles.device='GPU';sc.cycles.samples=samples;sc.cycles.use_denoising=True;sc.cycles.max_bounces=5
    else: sc.render.engine='BLENDER_EEVEE_NEXT';sc.eevee.taa_render_samples=32
def shot(n,az,z,dist,lens=85,w=600,h=600,x=0,up=0):
    c=sc.camera or bpy.data.objects.new('c',bpy.data.cameras.new('c'))
    if not sc.camera:sc.collection.objects.link(c);sc.camera=c
    a=math.radians(az);c.data.lens=lens;c.location=(x+math.sin(a)*dist,-math.cos(a)*dist,z+up);c.rotation_euler=(V((x,0,z))-c.location).to_track_quat('-Z','Y').to_euler();sc.render.resolution_x=w;sc.render.resolution_y=h;sc.render.filepath=OUT+n;bpy.ops.render.render(write_still=True)
def tile(out,names,cols):
    import subprocess;subprocess.run(['python3','-c',f"from PIL import Image\nI=[Image.open('{OUT}'+n).convert('RGB') for n in {names!r}];w,h=I[0].size;c={cols};S=Image.new('RGB',(w*c,h*-(-len(I)//c)))\nfor i,x in enumerate(I):S.paste(x,(i%c*w,i//c*h))\nS.save('{OUT}{out}',quality=92)"])

def turn(deg,keep=('bg','l','c')):
    """turn the whole figure, so the lights stay put"""
    e=bpy.data.objects.get('TURN')
    if not e:
        e=bpy.data.objects.new('TURN',None);sc.collection.objects.link(e)
        for o in list(bpy.data.objects):
            if o.type in('MESH','CURVE','CURVES') and not o.name.startswith('bg') and o.parent is None:o.parent=e
    e.rotation_euler=(0,0,math.radians(deg))
def sheet(out,angs,z,dist,w,h,lens=85):
    N=[]
    for i,a in enumerate(angs):turn(-a);n=f'{out}_{i}.png';shot(n,0,z,dist,lens,w,h);N.append(n)
    tile(out+'.jpg',N,len(N))
