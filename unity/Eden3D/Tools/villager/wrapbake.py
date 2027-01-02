"""the light model of one garment and its two pictures. usage: b.sh wrapbake.py wool_m"""
import os,sys,time;import bpy,numpy as np,bmesh
key=sys.argv[-1];kind=key.split('_')[0];H=os.path.dirname(os.path.abspath(__file__))+'/';OUT=H+'game/';UN=os.environ.get('EDEN_UNITY',os.path.dirname(os.path.abspath(__file__))+'/../..')+'/Assets/Eden/Resources/Eden/Textures/';t0=time.time()
def say(*a):print('>>',round(time.time()-t0,1),*a)
bpy.ops.wm.open_mainfile(filepath=OUT+'w_'+key+'.blend');sc=bpy.context.scene;S=2048 if kind in('wool','fur','cloak') else 1024
W=[o for o in bpy.data.objects if o.type=='MESH' and o.get('wrap')];[bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o not in W]
BUD=dict(coat=2000,coatskirt=1000,collar=800,cuff=220,belt=260,buckle=90,belttail=50,toggle=40,furcollar=800,furcuff=200,furhem=600,furfront=300,cape=1800,capehem=560,chain=140,brooch=160,cowl=1100,hood=2000,hoodrim=800)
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
low=[];hi=[];hic=[];tips=[]   # a collar is painted apart from the coat, or the coat would carry its outline
for o in W:
    b=o.name.split('.')[0];(hic if 'collar' in b else hi).append(link(ev(o),'H'))
    if b in NO or (b=='brooch' and 0):continue
    if b.endswith('locks'):continue
    l=link(ev(o,('SOLIDIFY','SUBSURF') if b=='hoodrim' else ('SOLIDIFY',)),'L_'+b);want=BUD.get(b)
    if b=='coat' and any(x.name.startswith('belt') for x in W):   # the coat ends behind its belt
        z=np.mean([(x.matrix_world@v.co).z for x in W if x.name.split('.')[0]=='belt' for v in x.data.vertices]);bb=bmesh.new();bb.from_mesh(l.data);bmesh.ops.bisect_plane(bb,geom=bb.verts[:]+bb.edges[:]+bb.faces[:],plane_co=(0,0,z-.012),plane_no=(0,0,1),clear_inner=True);bb.to_mesh(l.data);bb.free();print('cut at',round(z,3))
    if b in('collar','furcollar','furhem','furcuff','furfront'):   # its outside must be its front, or the paint is taken from the wrong side
        me=l.data;n=np.zeros(len(me.vertices)*3);me.vertices.foreach_get('normal',n);p=np.zeros_like(n);me.vertices.foreach_get('co',p);n=n.reshape(-1,3);p=p.reshape(-1,3);c=p-p.mean(0);up=-n[:,1].sum() if b=='furfront' else (n[:,2]*.6+(n[:,:2]*c[:,:2]).sum(1)/(np.linalg.norm(c[:,:2],axis=1)+1e-6)).sum() if 'collar' in b else (n*c).sum();print(b,'out',round(float(up)))
        if up<0:me.flip_normals()
    if b.endswith('tips'):some(l,2.);tips.append(l);continue   # these take their paint from the fur they stand in
    elif b.startswith('fur'):   # the skin the fur grows from stands out to where the locks lie
        me=l.data;n=np.zeros(len(me.vertices)*3);me.vertices.foreach_get('normal',n);p=np.zeros_like(n);me.vertices.foreach_get('co',p);me.vertices.foreach_set('co',p+n*(.012 if b=='furhem' else .007))
    dec(l,int(want or 200));a=l.data.attributes.new('dye','INT','POINT');a.data.foreach_set('value',np.full(len(l.data.vertices),int(b in DYE)));a=l.data.attributes.new('fu','INT','POINT');a.data.foreach_set('value',np.full(len(l.data.vertices),int(b.startswith('fur'))));a=l.data.attributes.new('col','INT','POINT');a.data.foreach_set('value',np.full(len(l.data.vertices),int(b in('collar','furcollar'))));a=l.data.attributes.new('bit','INT','POINT');a.data.foreach_set('value',np.full(len(l.data.vertices),dict(coat=0,coatskirt=1,furhem=1,furhemlocks=1,furhemtips=1,belt=2,buckle=2,belttail=2,cape=3,capehem=3,chain=4,brooch=4,hood=5,hoodrim=5,cowl=6).get(b,0)+(1 if b.startswith('furfront') and 0 else 0)));low.append(l)
def join(L,n):
    bpy.ops.object.select_all(action='DESELECT');[x.select_set(True) for x in L];bpy.context.view_layer.objects.active=L[0]
    if len(L)>1:bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active;o.name=n;return o
[bpy.data.objects.remove(o) for o in W];h=join(hi,'HIGH');hc=join(hic,'HIGHC') if hic else None
for l in low:
    l.data.materials.clear()
    for ly in list(l.data.uv_layers):l.data.uv_layers.remove(ly)
L=join(low,'LOW');me=L.data;me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool));m=L.modifiers.new('t','TRIANGULATE');me=ev(L);L.modifiers.clear();L.data=me
bpy.ops.object.select_all(action='DESELECT');L.select_set(True);bpy.context.view_layer.objects.active=L;bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.004,area_weight=.3);bpy.ops.uv.average_islands_scale();bpy.ops.uv.pack_islands(margin=.004,rotate=True);bpy.ops.object.mode_set(mode='OBJECT');say('low',len(me.polygons),'high',len(h.data.polygons))
p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.get_devices();[setattr(d,'use',True) for d in p.devices];sc.render.engine='CYCLES';sc.cycles.device='GPU';sc.cycles.samples=6;sc.cycles.use_denoising=False;sc.view_settings.view_transform='Standard'
SW=[]
for m in {m for o in(h,hc) if o for m in o.data.materials if m}:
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
IM={n:bpy.data.images.new(n,S,S,float_buffer=True,is_data=True) for n in('col','mr','nor','ao','m','mc')+(('col_','mr_','nor_','ao_') if hc else ())};[(i.pixels.foreach_set(np.zeros(S*S*4,np.float32)),i.update(),i.pack()) for i in IM.values()]
bm_=bpy.data.materials.new('bake');bm_.use_nodes=True;tn=bm_.node_tree.nodes.new('ShaderNodeTexImage');bm_.node_tree.nodes.active=tn;L.data.materials.clear();L.data.materials.append(bm_)
def bake(im,ty,two=True,**kw):
    global h
    if hc and two:
        a_=h;a_.hide_render=True;hc.hide_render=False;h=hc;bake(im+'_',ty,False,**kw);h=a_;h.hide_render=False;hc.hide_render=True
    tn.image=IM[im];bpy.ops.object.select_all(action='DESELECT');h.select_set(True);L.select_set(True);bpy.context.view_layer.objects.active=L;bpy.ops.object.bake(type=ty,use_selected_to_active=True,cage_extrusion=.022,max_ray_distance=.045,margin=0,use_clear=False,**kw)
mode(0);bake('col','EMIT');mode(1);bake('mr','EMIT');mode(2);bake('nor','NORMAL',normal_space='TANGENT');h.hide_render=True
sc.world=sc.world or bpy.data.worlds.new('w');sc.world.light_settings.distance=.10;sc.cycles.samples=24;tn.image=IM['ao'];bpy.ops.object.select_all(action='DESELECT');L.select_set(True);h.hide_render=False;tn.image=IM['ao'];bake('ao','AO')
h.hide_render=True
if hc:hc.hide_render=True
em=bm_.node_tree.nodes.new('ShaderNodeEmission');bm_.node_tree.links.new(em.outputs[0],next(x for x in bm_.node_tree.nodes if x.type=='OUTPUT_MATERIAL').inputs[0]);bm_.node_tree.nodes.active=tn;tn.image=IM['m'];sc.cycles.samples=1;bpy.ops.object.select_all(action='DESELECT');L.select_set(True);bpy.ops.object.bake(type='EMIT',margin=0,use_clear=False)
if hc:at_=bm_.node_tree.nodes.new('ShaderNodeAttribute');at_.attribute_name='col';bm_.node_tree.links.new(at_.outputs['Fac'],em.inputs[0]);tn.image=IM['mc'];bm_.node_tree.nodes.active=tn;bpy.ops.object.bake(type='EMIT',margin=0,use_clear=False)
a={}
for n,i in IM.items():b=np.zeros(S*S*4,np.float32);i.pixels.foreach_get(b);a[n]=b.reshape(S,S,4)
if hc:
    mk=(a['mc'][...,0]>.5)[...,None]
    for n in('col','mr','nor','ao'):a[n]=np.where(mk,a[n+'_'],a[n])
    say('collar takes',float(mk.mean().round(3)))
hit=(a['m'][...,0]>.5)&(a['nor'][...,:3].sum(2)>.05);say('covered',hit.mean().round(3),'missed',(1-hit.sum()/(a['m'][...,0]>.5).sum()).round(4));shut=(a['ao'][...,0]<.06)|(a['nor'][...,2]<.62);shut&=hit&(kind!='fur');say('measured from inside the cloth',float(shut.mean().round(3)));hit&=~shut;full=np.concatenate([a['col'][...,:3],np.clip(a['ao'][...,:1]*1.12,.25,1),a['nor'][...,:2],a['mr'][...,:2]],2)
if kind=='fur':   # fur is lighter than the dark between its locks
    g=full[...,:3]@np.array([.3,.6,.1]);f=(full[...,6]<.2)[...,None];full[...,:3]=np.where(f,np.clip(full[...,:3]*1.45+.012,0,.8),full[...,:3]);full[...,3]=.42+.58*full[...,3]
if kind=='hood':   # no dark blots where the rim lies against the cloth
    full[...,3]=np.maximum(full[...,3],.60);flat=(a['nor'][...,2]<.90)[...,None];full[...,4:6]=np.where(flat,.5,full[...,4:6]);lu_=full[...,:3]@np.array([.3,.6,.1]);md=np.median(lu_[hit]);hit&=lu_>.6*md
def grow(A,ok,nn):
    ok=ok.copy()
    for _ in range(nn):
        if ok.all():break
        t=np.zeros_like(A);q=np.zeros(ok.shape,np.float32)
        for dy,dx in((0,1),(0,-1),(1,0),(-1,0)):r=np.roll(ok,(dy,dx),(0,1));t+=np.roll(A,(dy,dx),(0,1))*r[...,None];q+=r
        z_=~ok&(q>0);A[z_]=t[z_]/q[z_][:,None];ok|=z_
    return A
full=grow(full,hit,24 if kind=='fur' else 90);srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-6,1)**(1/2.4)-.055)
def png(name,A):im=bpy.data.images.new(name,S,S,alpha=True,is_data=True);im.alpha_mode='CHANNEL_PACKED';im.pixels.foreach_set(np.clip(A,0,1).astype(np.float32).ravel());im.filepath_raw=UN+name+'.png';im.file_format='PNG';im.save()
png('wear_'+key+'_c',np.concatenate([srgb(full[...,:3]),full[...,3:4]],2));png('wear_'+key+'_n',np.concatenate([full[...,4:6],full[...,6:7],full[...,7:8]],2))
def dump(o):
    me=o.data;n=len(me.vertices);P=np.zeros(n*3);me.vertices.foreach_get('co',P);N=np.zeros(n*3);me.vertices.foreach_get('normal',N);me.calc_loop_triangles();t=np.zeros(len(me.loop_triangles)*3,int);me.loop_triangles.foreach_get('loops',t);lv=np.zeros(len(me.loops),int);me.loops.foreach_get('vertex_index',lv);u=np.zeros(len(me.loops)*2);me.uv_layers[0].data.foreach_get('uv',u);d=np.zeros(n,int);me.attributes['dye'].data.foreach_get('value',d);b=np.zeros(n,int);me.attributes['bit'].data.foreach_get('value',b);cl=np.zeros(n,int);me.attributes['col'].data.foreach_get('value',cl);return dict(p=P.reshape(-1,3),n=N.reshape(-1,3),t=t.reshape(-1,3),lv=lv,uv=u.reshape(-1,2),dye=d,bit=b,col=cl)
near=dump(L)
def plant(D):   # the locks that stand out: each is as light and as lit as the fur at its root
    from mathutils.kdtree import KDTree
    f=np.zeros(len(L.data.vertices),int);L.data.attributes['fu'].data.foreach_get('value',f);f=np.nonzero(f)[0];lu=full[...,:3]@[.3,.6,.1]*full[...,3];e=np.zeros(len(D['p']),int);e[D['lv']]=np.arange(len(D['lv']));uv=np.clip((D['uv'][e[f]]*S).astype(int),0,S-1);g=lu[uv[:,1],uv[:,0]];f=f[g>np.percentile(g,55)];kt=KDTree(len(f));[kt.insert(D['p'][i],j) for j,i in enumerate(f)];kt.balance();one=np.zeros(len(D['p']),int);one[D['lv']]=np.arange(len(D['lv']))
    for l in tips:
        me=l.data;n=len(me.vertices);P=np.zeros(n*3);me.vertices.foreach_get('co',P);P=P.reshape(-1,3);me.calc_loop_triangles();t=np.zeros(len(me.loop_triangles)*3,int);me.loop_triangles.foreach_get('vertices',t);lab=np.arange(n);t=t.reshape(-1,3)
        for _ in range(60):
            k=lab.copy()
            for a,b in((0,1),(1,2),(2,0)):np.minimum.at(lab,t[:,a],k[t[:,b]]);np.minimum.at(lab,t[:,b],k[t[:,a]])
            if (lab==k).all():break
        g_=[kt.find(p) for p in P];d=np.array([g[2] for g in g_]);w=np.array([g[1] for g in g_]);Q=[];at=[]
        for q in np.unique(lab):   # one slim blade for each lock, from its root to its tip
            i=np.nonzero(lab==q)[0]
            if len(i)<3:continue
            a=i[d[i].argmin()];b=i[np.linalg.norm(P[i]-P[a],axis=1).argmax()];nr=D['n'][f[w[a]]];ax=P[b]-P[a];ax=(ax-nr*(ax@nr)*.70)*.62;ax[2]-=.30*abs(ax[2])+.004;P[b]=P[a]+ax;sd=np.cross(ax,nr);sd/=np.linalg.norm(sd)+1e-9;Q+=[P[a]-sd*.0022,P[a]+sd*.0022,P[b]];at+=[f[w[a]]]*3
        Q=np.array(Q);at=np.array(at);m=len(Q);t=np.arange(m).reshape(-1,3);fl=(np.cross(Q[t[:,1]]-Q[t[:,0]],Q[t[:,2]]-Q[t[:,0]])*D['n'][at[::3]]).sum(1)<0;t[fl]=t[fl][:,[0,2,1]];b0,b1=len(D['p']),len(D['lv'])
        D=dict(p=np.r_[D['p'],Q],n=np.r_[D['n'],D['n'][at]],t=np.r_[D['t'],b1+t],lv=np.r_[D['lv'],b0+np.arange(m)],uv=np.r_[D['uv'],D['uv'][one[at]]],**{k:np.r_[D[k],D[k][at]] for k in D if k not in('p','n','t','lv','uv')})
    return D
u=near['uv'][near['t'].ravel()];g=full[np.clip((u[:,1]*S).astype(int),0,S-1),np.clip((u[:,0]*S).astype(int),0,S-1),:3]@[.3,.6,.1];dy=near['dye'][near['lv'][near['t'].ravel()]]>0
near=plant(near) if tips else near;m=L.modifiers.new('d','DECIMATE');m.ratio=.13;m.use_collapse_triangulate=True;me=ev(L);L.modifiers.clear();L.data=me;far=dump(L);say('far',len(far['t']))
np.savez(OUT+'w_'+key+'_low.npz',mid=float(g[dy].mean()) if dy.any() else .2,**{'n_'+a:b for a,b in near.items()},**{'f_'+a:b for a,b in far.items()});say('done')
