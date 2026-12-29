"""step 2: paint the fine model's colour, bumps, metal and roughness into two pictures. usage: b.sh game2.py girl"""
import os,sys,time;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy,numpy as np
k=sys.argv[-1].split(',')[0];DV='CPU' if 'cpu' in sys.argv[-1] else 'GPU';OUT=os.path.dirname(os.path.abspath(__file__))+'/game/';t0=time.time();S=2048
def say(*a):print('>>',round(time.time()-t0,1),*a)
bpy.ops.wm.open_mainfile(filepath=OUT+k+'_low.blend');sc=bpy.context.scene
# where every corner of the light model lies in the picture, for silk.py
_m=bpy.data.objects['LOW'].data;_m.calc_loop_triangles();_t=np.zeros(len(_m.loop_triangles)*3,int);_m.loop_triangles.foreach_get('loops',_t);_l=np.zeros(len(_m.loops),int);_m.loops.foreach_get('vertex_index',_l);_v=np.zeros(len(_m.vertices)*3);_m.vertices.foreach_get('co',_v);_u=np.zeros(len(_m.loops)*2);_m.uv_layers.active.data.foreach_get('uv',_u);_p=np.zeros(len(_m.vertices),int);_m.attributes['part'].data.foreach_get('value',_p);_g=np.zeros(len(_m.vertices),int)
if 'eng' in _m.attributes:_m.attributes['eng'].data.foreach_get('value',_g)
np.savez(OUT+k+'_corners.npz',p=_v.reshape(-1,3)[_l[_t]],uv=_u.reshape(-1,2)[_t],part=_p[_l[_t]],eng=_g[_l[_t]])
p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.get_devices();[setattr(d,'use',True) for d in p.devices];sc.render.engine='CYCLES';sc.cycles.device=DV;sc.cycles.samples=6;sc.cycles.use_denoising=False;sc.view_settings.view_transform='Standard'
L=bpy.data.objects['LOW'];ks=['skin','cloth','hair','beard','eye','line']
def kind(n):
    if n.startswith(('hair','cap')):return 'hair'
    if n.startswith('beard'):return 'beard'
    if n.startswith(('eye','iris','cornea')):return 'eye'
    if n.startswith(('brow','lash')):return 'line'
    return 'skin' if n.split('.')[0]=='body' else 'cloth'
CORD=('edge','hem','neck','tie','cord')   # trims are painted from trims alone, and the cloth beside them without them
def cord(n):return n.split('.')[0].endswith(CORD)
ks=ks+['cord'];H={q:[] for q in ks}
for o in bpy.data.objects:
    if o.type=='MESH' and o!=L and not o.name.startswith(('bg','COL')):H['cord' if kind(o.name)=='cloth' and cord(o.name) else kind(o.name)].append(o)
    elif o.type=='LIGHT':o.hide_render=True
# each group becomes one fine mesh, as every object costs its own pass
for q in ks:
    if len(H[q])<1:continue
    bpy.ops.object.select_all(action='DESELECT');dg=bpy.context.evaluated_depsgraph_get();N=[]
    for h in H[q]:
        me=bpy.data.meshes.new_from_object(h.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg);me.transform(h.matrix_world);AW=-.6 if h.name.startswith('apron') else .6 if h.name.startswith('bibstrap') else 0;me.transform(__import__('mathutils').Matrix.Translation((0,AW,0)));o=bpy.data.objects.new('H_'+q,me);sc.collection.objects.link(o);o.select_set(True);N.append(o)
    for h in H[q]:bpy.data.objects.remove(h)
    bpy.context.view_layer.objects.active=N[0]
    if len(N)>1:bpy.ops.object.join()
    H[q]=[bpy.context.view_layer.objects.active]
say('joined')
# low split into groups that share the uv layout
# an apron and braces are painted a step away from what they lie on, or the pleats under them get painted on them
me=L.data;hw_=np.zeros(len(me.vertices),int);me.attributes['how'].data.foreach_get('value',hw_);v_=np.zeros(len(me.vertices)*3);me.vertices.foreach_get('co',v_);v_=v_.reshape(-1,3);v_[:,1]+=np.where(hw_==6,-.6,np.where(hw_==7,.6,0));me.vertices.foreach_set('co',v_.ravel());me.update()
pt=np.zeros(len(me.vertices),int);me.attributes['part'].data.foreach_get('value',pt);G={};_c=np.zeros(len(pt),int);me.attributes['cord'].data.foreach_get('value',_c);pt[_c>0]=6
import bmesh
for i,q in enumerate(ks):
    if not (pt==i).any():continue
    o=L.copy();o.data=me.copy();sc.collection.objects.link(o);bm=bmesh.new();bm.from_mesh(o.data);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[v for v in bm.verts if pt[v.index]!=i],context='VERTS');bm.to_mesh(o.data);bm.free();G[q]=o
L.hide_render=True
# each fine material gets switches: 0 its colour, 1 metal and roughness
mats={m for l in H.values() for o in l for m in o.data.materials if m};SW=[]
for m in mats:
    n=m.node_tree.nodes;l=m.node_tree.links;B=next((x for x in n if x.type=='BSDF_PRINCIPLED'),None);out=next(x for x in n if x.type=='OUTPUT_MATERIAL' and x.is_active_output)
    e=n.new('ShaderNodeEmission');c=n.new('ShaderNodeCombineColor');mx=n.new('ShaderNodeMix');mx.data_type='RGBA'
    if B:
        i=B.inputs['Base Color']
        if i.links:l.new(i.links[0].from_socket,mx.inputs[6])
        else:mx.inputs[6].default_value=i.default_value
        for s,t in(('Metallic',0),('Roughness',1)):
            i=B.inputs[s]
            if i.links:l.new(i.links[0].from_socket,c.inputs[t])
            else:c.inputs[t].default_value=i.default_value
    else:say('no principled',m.name)
    c.inputs[2].default_value=0;l.new(c.outputs[0],mx.inputs[7]);l.new(mx.outputs[2],e.inputs[0]);SW.append((m,mx.inputs[0],e,out,B))
def mode(x):
    for m,f,e,out,B in SW:
        l=m.node_tree.links
        if x<2:f.default_value=x;l.new(e.outputs[0],out.inputs[0])
        elif B:l.new(B.outputs[0],out.inputs[0])
IM={n:bpy.data.images.new(n,S,S,float_buffer=True,is_data=True) for n in('col','mr','nor','ao','col2')};[(i.pixels.foreach_set(np.zeros(S*S*4,np.float32)),i.update(),i.pack()) for i in IM.values()]
bm_=bpy.data.materials.new('bake');bm_.use_nodes=True;tn=bm_.node_tree.nodes.new('ShaderNodeTexImage');bm_.node_tree.nodes.active=tn
for q,o in G.items():o.data.materials.clear();o.data.materials.append(bm_)
def bake(q,im,ty,far=False,**kw):
    tn.image=IM[im];bpy.ops.object.select_all(action='DESELECT');[h.select_set(True) for h in H[q]];G[q].select_set(True);bpy.context.view_layer.objects.active=G[q]
    ce,mr=dict(skin=(.004,.010),cloth=(.007,.016),cord=(.004,.010),hair=(.010,.022),beard=(.008,.018),eye=(.003,.008),line=(.003,.008))[q]
    if far:ce,mr=.022,.055
    bpy.ops.object.bake(type=ty,use_selected_to_active=True,cage_extrusion=ce,max_ray_distance=mr,margin=0,use_clear=False,**kw)
def only(q):
    for r in ks:
        for h in H[r]:h.hide_render=r!=q
for q in G:
    G[q].hide_render=False;only(q)
    mode(0);bake(q,'col','EMIT');say(q,'colour')
    if q in('cloth','cord'):bake(q,'col2','EMIT',far=True)
    if q not in('skin','hair','beard','eye'):mode(1);bake(q,'mr','EMIT');say(q,'metal')   # those four are given theirs by detail.py, silk.py and the shader
    mode(2);bake(q,'nor','NORMAL',normal_space='TANGENT');G[q].hide_render=True;say('baked',q)
# shade where parts press on each other, on the light model itself
for h in bpy.data.objects:
    if h.type=='MESH':h.hide_render=True
L.hide_render=False;L.data.materials.clear();L.data.materials.append(bm_);sc.world=sc.world or bpy.data.worlds.new('w');sc.world.light_settings.distance=.12;sc.cycles.samples=24;tn.image=IM['ao'];bpy.ops.object.select_all(action='DESELECT');L.select_set(True);bpy.context.view_layer.objects.active=L;bpy.ops.object.bake(type='AO',margin=0,use_clear=False);say('ao')
# which places of the picture are used
IM['m']=bpy.data.images.new('m',S,S,float_buffer=True,is_data=True);em=bm_.node_tree.nodes.new('ShaderNodeEmission');bm_.node_tree.links.new(em.outputs[0],next(x for x in bm_.node_tree.nodes if x.type=='OUTPUT_MATERIAL').inputs[0]);bm_.node_tree.nodes.active=tn;tn.image=IM['m'];sc.cycles.samples=1;bpy.ops.object.bake(type='EMIT',margin=0,use_clear=False)
a={}
for n,i in IM.items():b=np.zeros(S*S*4,np.float32);i.pixels.foreach_get(b);a[n]=b.reshape(S,S,4)
np.savez(OUT+k+'_maps.npz',col2=a['col2'][...,:3].astype(np.float16),col=a['col'][...,:3].astype(np.float16),mr=a['mr'][...,:2].astype(np.float16),nor=a['nor'][...,:3].astype(np.float16),ao=a['ao'][...,0].astype(np.float16),m=a['m'][...,0]>.5);say('done')
