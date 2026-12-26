"""the light model of one garment and its two pictures. usage: b.sh wrapbake.py wool_m"""
import os,sys,time;import bpy,numpy as np,bmesh
key=sys.argv[-1];kind=key.split('_')[0];H=os.path.dirname(os.path.abspath(__file__))+'/';OUT=H+'game/';UN=os.path.dirname(os.path.abspath(__file__))+'/../../Assets/Eden/Resources/Eden/Textures/';t0=time.time()
def say(*a):print('>>',round(time.time()-t0,1),*a)
bpy.ops.wm.open_mainfile(filepath=OUT+'w_'+key+'.blend');sc=bpy.context.scene;S=1024 if kind in('wool','fur','cloak') else 512
W=[o for o in bpy.data.objects if o.type=='MESH' and o.get('wrap')];[bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o not in W]
BUD=dict(coat=1150,coatskirt=620,collar=300,cuff=90,belt=170,buckle=60,belttail=40,toggle=26,furcollar=300,furcuff=90,furhem=260,furfront=150,cape=1000,capehem=170,chain=60,brooch=60,cowl=620,hood=900,hoodrim=120)
DYE=('coat','coatskirt','collar') if kind=='wool' else ('cape','cowl','hood') ;NO=('placket','loop','hem','collaredge','hole')
def ev(o,skip=()):
    for m in o.modifiers:
        if m.type in skip:m.show_viewport=False
        if m.type=='SUBSURF':m.levels=m.render_levels
    d=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(o.evaluated_get(d),preserve_all_data_layers=True,depsgraph=d);me.transform(o.matrix_world)
    for m in o.modifiers:m.show_viewport=True
    return me
def link(me,n):o=bpy.data.objects.new(n,me);sc.collection.objects.link(o);return o
def dec(o,want):
    me=o.data;me.calc_loop_triangles();t=len(me.loop_triangles)
    if t>want:m=o.modifiers.new('d','DECIMATE');m.ratio=want/t;m.use_collapse_triangulate=True;n=ev(o);o.modifiers.clear();o.data=n
def some(o,every):   # one lock of fur in so many, whole; the rest is painted on the skin below
    me=o.data;n=len(me.vertices);E=np.zeros(len(me.edges)*2,int);me.edges.foreach_get('vertices',E);E=E.reshape(-1,2);l=np.arange(n)
    while 1:
        k=l.copy();np.minimum.at(l,E[:,0],k[E[:,1]]);np.minimum.at(l,E[:,1],k[E[:,0]]);l=l[l]
        if (l==k).all():break
    u,i=np.unique(l,return_inverse=True);keep=np.random.default_rng(3).uniform(0,1,len(u))<1/every;b=bmesh.new();b.from_mesh(me);b.verts.ensure_lookup_table();bmesh.ops.delete(b,geom=[v for v in b.verts if not keep[i[v.index]]],context='VERTS');b.to_mesh(me);b.free()
low=[];hi=[]
for o in W:
    b=o.name.split('.')[0];hi.append(link(ev(o),'H'))
    if b in NO or (b=='brooch' and 0):continue
    if b.endswith('locks'):continue
    l=link(ev(o,('SOLIDIFY',)),'L_'+b);want=BUD.get(b)
    if b=='coat' and any(x.name.startswith('belt') for x in W):   # the coat ends behind its belt
        z=np.mean([(x.matrix_world@v.co).z for x in W if x.name.split('.')[0]=='belt' for v in x.data.vertices]);bb=bmesh.new();bb.from_mesh(l.data);bmesh.ops.bisect_plane(bb,geom=bb.verts[:]+bb.edges[:]+bb.faces[:],plane_co=(0,0,z-.012),plane_no=(0,0,1),clear_inner=True);bb.to_mesh(l.data);bb.free();print('cut at',round(z,3))
    if b in('collar','furcollar','furhem','furcuff','furfront'):   # its outside must be its front, or the paint is taken from the wrong side
        me=l.data;n=np.zeros(len(me.vertices)*3);me.vertices.foreach_get('normal',n);p=np.zeros_like(n);me.vertices.foreach_get('co',p);n=n.reshape(-1,3);p=p.reshape(-1,3);c=p-p.mean(0);up=-n[:,1].sum() if b=='furfront' else (n[:,2]*.6+(n[:,:2]*c[:,:2]).sum(1)/(np.linalg.norm(c[:,:2],axis=1)+1e-6)).sum() if 'collar' in b else (n*c).sum();print(b,'out',round(float(up)))
        if up<0:me.flip_normals()
    if b.endswith('tips'):some(l,6.);want=len(l.data.polygons)*.16
    elif b.startswith('fur'):   # the skin the fur grows from stands out to where the locks lie
        me=l.data;n=np.zeros(len(me.vertices)*3);me.vertices.foreach_get('normal',n);p=np.zeros_like(n);me.vertices.foreach_get('co',p);me.vertices.foreach_set('co',p+n*(.012 if b=='furhem' else .007))
    dec(l,int(want or 200));a=l.data.attributes.new('dye','INT','POINT');a.data.foreach_set('value',np.full(len(l.data.vertices),int(b in DYE)));a=l.data.attributes.new('bit','INT','POINT');a.data.foreach_set('value',np.full(len(l.data.vertices),dict(coat=0,coatskirt=1,furhem=1,furhemlocks=1,furhemtips=1,belt=2,buckle=2,belttail=2,cape=3,capehem=3,chain=4,brooch=4,hood=5,hoodrim=5,cowl=6).get(b,0)+(1 if b.startswith('furfront') and 0 else 0)));low.append(l)
def join(L,n):
    bpy.ops.object.select_all(action='DESELECT');[x.select_set(True) for x in L];bpy.context.view_layer.objects.active=L[0]
    if len(L)>1:bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active;o.name=n;return o
[bpy.data.objects.remove(o) for o in W];h=join(hi,'HIGH')
for l in low:
    l.data.materials.clear()
    for ly in list(l.data.uv_layers):l.data.uv_layers.remove(ly)
L=join(low,'LOW');me=L.data;me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool));m=L.modifiers.new('t','TRIANGULATE');me=ev(L);L.modifiers.clear();L.data=me
bpy.ops.object.select_all(action='DESELECT');L.select_set(True);bpy.context.view_layer.objects.active=L;bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.004,area_weight=.3);bpy.ops.uv.average_islands_scale();bpy.ops.uv.pack_islands(margin=.004,rotate=True);bpy.ops.object.mode_set(mode='OBJECT');say('low',len(me.polygons),'high',len(h.data.polygons))
p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.get_devices();[setattr(d,'use',True) for d in p.devices];sc.render.engine='CYCLES';sc.cycles.device='GPU';sc.cycles.samples=6;sc.cycles.use_denoising=False;sc.view_settings.view_transform='Standard'
SW=[]
for m in {m for m in h.data.materials if m}:
    n=m.node_tree.nodes;l=m.node_tree.links;B=next(x for x in n if x.type=='BSDF_PRINCIPLED');o_=next(x for x in n if x.type=='OUTPUT_MATERIAL' and x.is_active_output);e=n.new('ShaderNodeEmission');c=n.new('ShaderNodeCombineColor');mx=n.new('ShaderNodeMix');mx.data_type='RGBA';i=B.inputs['Base Color']
    if i.links:l.new(i.links[0].from_socket,mx.inputs[6])
    else:mx.inputs[6].default_value=i.default_value
    for s,t in(('Metallic',0),('Roughness',1)):
        i=B.inputs[s]
        if i.links:l.new(i.links[0].from_socket,c.inputs[t])
        else:c.inputs[t].default_value=i.default_value
    c.inputs[2].default_value=0;l.new(c.outputs[0],mx.inputs[7]);l.new(mx.outputs[2],e.inputs[0]);SW.append((m,mx.inputs[0],e,o_,B))
def mode(x):
    for m,f,e,o_,B in SW:
        if x<2:f.default_value=x;m.node_tree.links.new(e.outputs[0],o_.inputs[0])
        else:m.node_tree.links.new(B.outputs[0],o_.inputs[0])
IM={n:bpy.data.images.new(n,S,S,float_buffer=True,is_data=True) for n in('col','mr','nor','ao','m')};[(i.pixels.foreach_set(np.zeros(S*S*4,np.float32)),i.update(),i.pack()) for i in IM.values()]
bm_=bpy.data.materials.new('bake');bm_.use_nodes=True;tn=bm_.node_tree.nodes.new('ShaderNodeTexImage');bm_.node_tree.nodes.active=tn;L.data.materials.clear();L.data.materials.append(bm_)
def bake(im,ty,**kw):
    tn.image=IM[im];bpy.ops.object.select_all(action='DESELECT');h.select_set(True);L.select_set(True);bpy.context.view_layer.objects.active=L;bpy.ops.object.bake(type=ty,use_selected_to_active=True,cage_extrusion=.022,max_ray_distance=.045,margin=0,use_clear=False,**kw)
mode(0);bake('col','EMIT');mode(1);bake('mr','EMIT');mode(2);bake('nor','NORMAL',normal_space='TANGENT');h.hide_render=True
sc.world=sc.world or bpy.data.worlds.new('w');sc.world.light_settings.distance=.10;sc.cycles.samples=24;tn.image=IM['ao'];bpy.ops.object.select_all(action='DESELECT');L.select_set(True);h.hide_render=False;tn.image=IM['ao'];bake('ao','AO')
h.hide_render=True;em=bm_.node_tree.nodes.new('ShaderNodeEmission');bm_.node_tree.links.new(em.outputs[0],next(x for x in bm_.node_tree.nodes if x.type=='OUTPUT_MATERIAL').inputs[0]);bm_.node_tree.nodes.active=tn;tn.image=IM['m'];sc.cycles.samples=1;bpy.ops.object.select_all(action='DESELECT');L.select_set(True);bpy.ops.object.bake(type='EMIT',margin=0,use_clear=False)
a={}
for n,i in IM.items():b=np.zeros(S*S*4,np.float32);i.pixels.foreach_get(b);a[n]=b.reshape(S,S,4)
hit=(a['m'][...,0]>.5)&(a['nor'][...,:3].sum(2)>.05);say('covered',hit.mean().round(3),'missed',(1-hit.sum()/(a['m'][...,0]>.5).sum()).round(4));full=np.concatenate([a['col'][...,:3],np.clip(a['ao'][...,:1]*1.12,.25,1),a['nor'][...,:2],a['mr'][...,:2]],2)
if kind=='fur':   # fur is lighter than the dark between its locks
    g=full[...,:3]@np.array([.3,.6,.1]);f=(full[...,6]<.2)[...,None];full[...,:3]=np.where(f,np.clip(full[...,:3]*1.45+.012,0,.8),full[...,:3]);full[...,3]=.42+.58*full[...,3]
def grow(A,ok,nn):
    ok=ok.copy()
    for _ in range(nn):
        if ok.all():break
        t=np.zeros_like(A);q=np.zeros(ok.shape,np.float32)
        for dy,dx in((0,1),(0,-1),(1,0),(-1,0)):r=np.roll(ok,(dy,dx),(0,1));t+=np.roll(A,(dy,dx),(0,1))*r[...,None];q+=r
        z_=~ok&(q>0);A[z_]=t[z_]/q[z_][:,None];ok|=z_
    return A
full=grow(full,hit,24);srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-6,1)**(1/2.4)-.055)
def png(name,A):im=bpy.data.images.new(name,S,S,alpha=True,is_data=True);im.alpha_mode='CHANNEL_PACKED';im.pixels.foreach_set(np.clip(A,0,1).astype(np.float32).ravel());im.filepath_raw=UN+name+'.png';im.file_format='PNG';im.save()
png('wear_'+key+'_c',np.concatenate([srgb(full[...,:3]),full[...,3:4]],2));png('wear_'+key+'_n',np.concatenate([full[...,4:6],full[...,6:7],full[...,7:8]],2))
def dump(o):
    me=o.data;n=len(me.vertices);P=np.zeros(n*3);me.vertices.foreach_get('co',P);N=np.zeros(n*3);me.vertices.foreach_get('normal',N);me.calc_loop_triangles();t=np.zeros(len(me.loop_triangles)*3,int);me.loop_triangles.foreach_get('loops',t);lv=np.zeros(len(me.loops),int);me.loops.foreach_get('vertex_index',lv);u=np.zeros(len(me.loops)*2);me.uv_layers[0].data.foreach_get('uv',u);d=np.zeros(n,int);me.attributes['dye'].data.foreach_get('value',d);b=np.zeros(n,int);me.attributes['bit'].data.foreach_get('value',b);return dict(p=P.reshape(-1,3),n=N.reshape(-1,3),t=t.reshape(-1,3),lv=lv,uv=u.reshape(-1,2),dye=d,bit=b)
near=dump(L);u=near['uv'][near['t'].ravel()];g=full[np.clip((u[:,1]*S).astype(int),0,S-1),np.clip((u[:,0]*S).astype(int),0,S-1),:3]@[.3,.6,.1];dy=near['dye'][near['lv'][near['t'].ravel()]]>0
m=L.modifiers.new('d','DECIMATE');m.ratio=.22;m.use_collapse_triangulate=True;me=ev(L);L.modifiers.clear();L.data=me;far=dump(L);say('far',len(far['t']))
np.savez(OUT+'w_'+key+'_low.npz',mid=float(g[dy].mean()) if dy.any() else .2,**{'n_'+a:b for a,b in near.items()},**{'f_'+a:b for a,b in far.items()});say('done')
