"""the light model of one garment and its two pictures. usage: b.sh wrapbake.py wool_m"""
import os,sys,time;import bpy,numpy as np,bmesh
key=sys.argv[-1];kind=key.split('_')[0];H=os.path.dirname(os.path.abspath(__file__))+'/';OUT=H+'game/';UN=os.environ.get('EDEN_UNITY',os.path.dirname(os.path.abspath(__file__))+'/../..')+'/Assets/Eden/Resources/Eden/Textures/';t0=time.time()
def say(*a):print('>>',round(time.time()-t0,1),*a)
bpy.ops.wm.open_mainfile(filepath=OUT+'w_'+key+'.blend');sc=bpy.context.scene;S=2048 if kind in('wool','fur','cloak') else 1024
W=[o for o in bpy.data.objects if o.type=='MESH' and o.get('wrap')];[bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o not in W]
BUD=dict(coat=3600,coatskirt=1300,collar=1500,cuff=420,belt=260,buckle=90,belttail=50,toggle=60,loop=56,furcollar=900,furcuff=260,furhem=640,furfront=260,cape=4600,capehem=620,chain=140,brooch=160,cowl=1100,hood=2000,hoodrim=800)
DYE=('coat','coatskirt','collar') if kind=='wool' else ('cape','cowl','hood') ;NO=('placket','hem','capehem','collaredge','hole')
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
if kind=='fur':   # the skin of the fur, painted hair by hair, in place of the plain band it was laid out as
    MO=np.load(OUT+'w_'+key+'_more.npz');FU={n:[MO[f'{n}|{i}'] for i in range(5)] for n in sorted({k.split('|')[0] for k in MO.files if '|' in k})};CARDS=[]
    def pelt(nm,G,N,ln,wrap,down):
        """a band of fur as a picture (single hairs laid over each other) and as rows of loose strands that lie along it. Its first way is the way the hair grows"""
        ln=float(ln);wrap=bool(wrap)
        if abs(down).sum()>0:G=G.transpose(1,0,2);N=N.transpose(1,0,2);G,N=(G[::-1],N[::-1]) if G[0,:,2].mean()<G[-1,:,2].mean() else (G,N)
        r,c=G.shape[:2];rs=np.random.RandomState(len(nm)*7+3);q=np.concatenate([G,G[:,:1]],1) if wrap else G;wide=np.linalg.norm(np.diff(q,axis=1),axis=2).sum(1).mean();deep=np.linalg.norm(np.diff(G,axis=0),axis=2).sum(0).mean();pw=int(wide/.0005);ph=max(int(deep/.0005),16)
        # the picture: a thousand fine strokes to a few square centimetres, the later ones over the earlier
        C=np.zeros((ph,pw,3));C[:]=(.125,.083,.054);Z=np.zeros((ph,pw));K=int(pw*ph/26);fl=[rs.uniform(0,6.28,3) for _ in range(2)]
        bend=lambda x,y:.30*np.sin(x/pw*6.283*round(wide/.11)+fl[0][0]+y*.012)+.20*np.sin(x/pw*6.283*round(wide/.047)+fl[0][1]-y*.02)
        for lay in range(6):
            k=K//6;x0=rs.uniform(0,pw,k);y0=rs.uniform(-.25*ph-20,ph,k);L=rs.uniform(.55,1.2,k)*ln/.0005;a=bend(x0,y0)+rs.normal(0,.13,k);cv_=rs.normal(0,.16,k);w=rs.uniform(.55,1.25,k);h=(lay+rs.rand(k))/6;tone=rs.rand(k)
            warm=np.where(tone[:,None]<.60,np.array([.235,.155,.095]),np.where(tone[:,None]<.84,np.array([.345,.245,.160]),np.array([.155,.103,.067])))*(.80+.35*h[:,None])*rs.uniform(.86,1.14,(k,1))
            for t in np.linspace(0,1,int(L.max())+1):
                x=x0+L*(t*np.sin(a)+.5*cv_*t*t);y=y0+L*t*np.cos(a);ww=w*(1-t**2.2)*min(1,t*9+.3)
                for d in(-1,0,1):
                    on=np.clip(ww+.5-abs(d),0,1);yi=y.astype(int);ok=(yi>=0)&(yi<ph)&(on>.02);xi=((x+d).astype(int))%pw if wrap else np.clip((x+d).astype(int),0,pw-1);i=(yi[ok],xi[ok]);o=(on[ok]*.9)[:,None];C[i]=C[i]*(1-o)+warm[ok]*(.62+.50*t)*o;Z[i]=Z[i]*(1-o[:,0])+(h[ok]*.7+.3-.22*abs(d))*o[:,0]
        ims=[]
        for n_,A in(('c',C),('h',np.repeat(Z[...,None],3,2))):im=bpy.data.images.new(nm+n_,pw,ph,float_buffer=True,is_data=True);im.pixels.foreach_set(np.concatenate([A[::-1],np.ones((ph,pw,1))],2).astype(np.float32).ravel());im.update();im.pack();ims.append(im)
        m=bpy.data.materials.new(nm);m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;B=n['Principled BSDF'];B.inputs['Roughness'].default_value=.80;t1=n.new('ShaderNodeTexImage');t1.image=ims[0];t2=n.new('ShaderNodeTexImage');t2.image=ims[1];b=n.new('ShaderNodeBump');b.inputs['Distance'].default_value=.0016;b.inputs['Strength'].default_value=.5;l.new(t1.outputs[0],B.inputs['Base Color']);l.new(t2.outputs[0],b.inputs['Height']);l.new(b.outputs[0],B.inputs['Normal'])
        for t in(t1,t2):t.extension='REPEAT' if wrap else 'EXTEND'
        o=next(x for x in W if x.name.split('.')[0]==nm and not x.get('done'));me=bpy.data.meshes.new(nm);nc=c if wrap else c-1;F=[(i*c+j,i*c+(j+1)%c,(i+1)*c+(j+1)%c,(i+1)*c+j) for i in range(r-1) for j in range(nc)];me.from_pydata(G.reshape(-1,3).tolist(),[],F);u=me.uv_layers.new(name='fur');me.polygons.foreach_set('use_smooth',np.ones(len(F),bool));cw=c if wrap else c-1
        u.data.foreach_set('uv',np.array([(x/cw,1-y/(r-1)) for i in range(r-1) for j in range(nc) for y,x in((i,j),(i,j+1),(i+1,j+1),(i+1,j))],float).ravel());me.materials.append(m);o.data=me;o.matrix_world.identity();o['done']=1;o.modifiers.clear();s=o.modifiers.new('s','SUBSURF');s.levels=s.render_levels=1
        # the loose strands: strips that follow the band and lift a little off it
        def at(A,y,x):
            y=np.asarray(y,float);yc=np.clip(y,0,r-1);i=np.minimum(yc.astype(int),r-2);f=(y-i)[...,None];f=np.where((y>r-1)[...,None],f,np.clip(f,0,1));x=x%c if wrap else np.clip(x,0,c-1.001);j=x.astype(int)%c;g=(x-x.astype(int))[...,None];j1=(j+1)%c if wrap else np.minimum(j+1,c-1);a=A[i,j]*(1-g)+A[i,j1]*g;b=A[i+1,j]*(1-g)+A[i+1,j1]*g;return a+(b-a)*f
        area=wide*deep;K=int(area/(.000125 if nm!='furfront' else .00016));rl=deep/(r-1);cl=wide/cw;y0=np.clip(rs.uniform(-.1,1.,K),0,1)**.92*(r-1);y0=np.clip(y0,0,r-1.05);x0=rs.uniform(0,cw,K);L=ln*rs.uniform(.72,1.12,K);a=.30*np.sin(x0/cw*6.283*round(wide/.11)+fl[0][0])+rs.normal(0,.20,K);cu=rs.normal(0,.35,K);hw=rs.uniform(.0062,.0098,K);P=np.zeros((K,4,2,3));NN=np.zeros((K,4,2,3))
        most=(r-1)+.004/rl   # no tip hangs further over the edge than this
        for s_,t in enumerate((0,.36,.72,1.)):
            y=y0+L*t*np.cos(a)/rl;y=np.where(y>r-1,(r-1)+(y-(r-1))*.45,y);y=np.minimum(y,most);x=x0+L*(t*np.sin(a)+cu*t*t*.4)/cl;p=at(G,y,x);nn=at(N,np.minimum(y,r-1),x);nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-9;lift=.0008+(.0042+.0030*rs.rand(K))*math.sin(min(t*1.35,1)*math.pi/2)
            over=np.clip(y-(r-1),0,None)*rl;p=p+nn*(lift-over*.35)[:,None];
            for e,sg in enumerate((-1,1)):q_=at(G,np.minimum(y,r-1),x+.25);sd=q_-at(G,np.minimum(y,r-1),x-.25);sd/=np.linalg.norm(sd,axis=1)[:,None]+1e-9;P[:,s_,e]=p+sd*(sg*hw*(1-.30*t))[:,None];NN[:,s_,e]=nn+sd*sg*.16
        NN/=np.linalg.norm(NN,axis=3)[...,None];CARDS.append(dict(p=P,n=NN,r=rs.rand(K),band=nm,at=G));say('fur',nm,'strips',K,'picture',pw,ph)
    import math
    for nm in sorted(FU,key=lambda a:int(a.split('#')[1])):pelt(nm.split('#')[0],*FU[nm])
low=[];hi=[];hic=[];tips=[]   # a collar is painted apart from the coat, or the coat would carry its outline
for o in W:
    b=o.name.split('.')[0]
    if b=='collaredge':continue
    (hic if 'collar' in b else hi).append(link(ev(o),'H'))
    if b in NO or (b=='brooch' and 0):continue
    l=link(ev(o,('SOLIDIFY','SUBSURF') if b=='hoodrim' else ('SOLIDIFY',)),'L_'+b);want=BUD.get(b)
    if b=='coat' and any(x.name.startswith('belt') for x in W):   # the coat ends behind its belt
        z=np.mean([(x.matrix_world@v.co).z for x in W if x.name.split('.')[0]=='belt' for v in x.data.vertices]);bb=bmesh.new();bb.from_mesh(l.data);bmesh.ops.bisect_plane(bb,geom=bb.verts[:]+bb.edges[:]+bb.faces[:],plane_co=(0,0,z+.004),plane_no=(0,0,1),clear_inner=True);bb.to_mesh(l.data);bb.free();print('cut at',round(z,3))
    if b=='cape':   # one even sheet: simplified freely it got long thin triangles, and with them notches in its edge
        me=l.data;bpy.data.meshes.remove(me);me=ev(o,('SOLIDIFY','SUBSURF'));p=np.zeros(len(me.vertices)*3);me.vertices.foreach_get('co',p);p=p.reshape(-1,3);rw=len(p)//150;jj=np.unique(np.r_[np.arange(0,150,2),149]);ii=np.unique(np.r_[np.arange(0,rw,2),rw-1]);q=p.reshape(rw,150,3)[np.ix_(ii,jj)];nr,nc=q.shape[:2];m2=bpy.data.meshes.new('L_cape');m2.from_pydata(q.reshape(-1,3).tolist(),[],[(a*nc+c,a*nc+c+1,(a+1)*nc+c+1,(a+1)*nc+c) for a in range(nr-1) for c in range(nc-1)]);l=link(m2,'L_cape')
    if b in('collar','furcollar','furhem','furcuff','furfront','cape','coat','coatskirt'):   # its outside must be its front, or the paint is taken from the wrong side
        me=l.data;n=np.zeros(len(me.vertices)*3);me.vertices.foreach_get('normal',n);p=np.zeros_like(n);me.vertices.foreach_get('co',p);n=n.reshape(-1,3);p=p.reshape(-1,3);c=p-p.mean(0);up=-n[:,1].sum() if b=='furfront' else (n[:,2]*.6+(n[:,:2]*c[:,:2]).sum(1)/(np.linalg.norm(c[:,:2],axis=1)+1e-6)).sum() if 'collar' in b else (n*c).sum();print(b,'out',round(float(up)))
        if up<0:me.flip_normals()
        if b=='cape':n=np.zeros(len(me.vertices)*3);me.vertices.foreach_get('normal',n);p=np.zeros_like(n);me.vertices.foreach_get('co',p);me.vertices.foreach_set('co',p+n*.004);me.update()
    if b.startswith('fur'):   # the skin the fur grows from stands out to where the locks lie
        me=l.data;n=np.zeros(len(me.vertices)*3);me.vertices.foreach_get('normal',n);p=np.zeros_like(n);me.vertices.foreach_get('co',p);me.vertices.foreach_set('co',p+n*.0006)
    dec(l,int(want or 200));a=l.data.attributes.new('dye','INT','POINT');a.data.foreach_set('value',np.full(len(l.data.vertices),int(b in DYE)));a=l.data.attributes.new('fu','INT','POINT');a.data.foreach_set('value',np.full(len(l.data.vertices),int(b.startswith('fur'))));a=l.data.attributes.new('col','INT','POINT');a.data.foreach_set('value',np.full(len(l.data.vertices),int(b in('collar','furcollar'))));a=l.data.attributes.new('own','INT','POINT');a.data.foreach_set('value',np.full(len(l.data.vertices),dict(toggle=1,loop=2,coat=3,coatskirt=3).get(b,0)));a=l.data.attributes.new('bit','INT','POINT');a.data.foreach_set('value',np.full(len(l.data.vertices),dict(coat=0,coatskirt=1,furhem=1,furhemlocks=1,furhemtips=1,belt=2,buckle=2,belttail=2,cape=3,capehem=3,chain=4,brooch=4,hood=5,hoodrim=5,cowl=6).get(b,0)+(1 if b.startswith('furfront') and 0 else 0)));low.append(l)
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
IM={n:bpy.data.images.new(n,S,S,float_buffer=True,is_data=True) for n in('col','mr','nor','ao','m','mc','mo','hid')+(('col_','mr_','nor_','ao_') if hc else ())};[(i.pixels.foreach_set(np.zeros(S*S*4,np.float32)),i.update(),i.pack()) for i in IM.values()]
bm_=bpy.data.materials.new('bake');bm_.use_nodes=True;tn=bm_.node_tree.nodes.new('ShaderNodeTexImage');bm_.node_tree.nodes.active=tn;L.data.materials.clear();L.data.materials.append(bm_)
def bake(im,ty,two=True,**kw):
    global h
    if hc and two:
        a_=h;a_.hide_render=True;hc.hide_render=False;h=hc;bake(im+'_',ty,False,**kw);h=a_;h.hide_render=False;hc.hide_render=True
    tn.image=IM[im];bpy.ops.object.select_all(action='DESELECT');h.select_set(True);L.select_set(True);bpy.context.view_layer.objects.active=L;bpy.ops.object.bake(type=ty,use_selected_to_active=True,cage_extrusion=.012 if kind=='cloak' else .022,max_ray_distance=.026 if kind=='cloak' else .045,margin=0,use_clear=False,**kw)
mode(0);bake('col','EMIT');mode(1);bake('mr','EMIT');
for m,f,e,o_,B in SW:   # which of it is leather, metal or horn: a belt must not be painted on the coat under it
    for q in list(e.inputs[0].links):m.node_tree.links.remove(q)
    e.inputs[0].default_value=(float(m.name.split('.')[0] in('lea','gd','horn')),)*3+(1,)
bake('hid','EMIT',False);mode(2);bake('nor','NORMAL',normal_space='TANGENT');h.hide_render=True
sc.world=sc.world or bpy.data.worlds.new('w');sc.world.light_settings.distance=.10;sc.cycles.samples=24;tn.image=IM['ao'];bpy.ops.object.select_all(action='DESELECT');L.select_set(True);h.hide_render=False;tn.image=IM['ao'];bake('ao','AO')
h.hide_render=True
if hc:hc.hide_render=True
em=bm_.node_tree.nodes.new('ShaderNodeEmission');bm_.node_tree.links.new(em.outputs[0],next(x for x in bm_.node_tree.nodes if x.type=='OUTPUT_MATERIAL').inputs[0]);bm_.node_tree.nodes.active=tn;tn.image=IM['m'];sc.cycles.samples=1;bpy.ops.object.select_all(action='DESELECT');L.select_set(True);bpy.ops.object.bake(type='EMIT',margin=0,use_clear=False)
if hc:at_=bm_.node_tree.nodes.new('ShaderNodeAttribute');at_.attribute_name='col';bm_.node_tree.links.new(at_.outputs['Fac'],em.inputs[0]);tn.image=IM['mc'];bm_.node_tree.nodes.active=tn;bpy.ops.object.bake(type='EMIT',margin=0,use_clear=False)
if kind in('wool','fur'):ao_=bm_.node_tree.nodes.new('ShaderNodeAttribute');ao_.attribute_name='own';dv_=bm_.node_tree.nodes.new('ShaderNodeMath');dv_.operation='MULTIPLY';dv_.inputs[1].default_value=.5;bm_.node_tree.links.new(ao_.outputs['Fac'],dv_.inputs[0]);bm_.node_tree.links.new(dv_.outputs[0],em.inputs[0]);tn.image=IM['mo'];bm_.node_tree.nodes.active=tn;bpy.ops.object.bake(type='EMIT',margin=0,use_clear=False)
a={}
for n,i in IM.items():b=np.zeros(S*S*4,np.float32);i.pixels.foreach_get(b);a[n]=b.reshape(S,S,4)
if hc:
    mk=(a['mc'][...,0]>.5)[...,None]
    for n in('col','mr','nor','ao'):a[n]=np.where(mk,a[n+'_'],a[n])
    say('collar takes',float(mk.mean().round(3)))
hit=(a['m'][...,0]>.5)&(a['nor'][...,:3].sum(2)>.05);say('covered',hit.mean().round(3),'missed',(1-hit.sum()/(a['m'][...,0]>.5).sum()).round(4));shut=(a['ao'][...,0]<.06)|(a['nor'][...,2]<.62);shut&=hit&(kind!='fur');say('measured from inside the cloth',float(shut.mean().round(3)));hit&=~shut;full=np.concatenate([a['col'][...,:3],np.clip(a['ao'][...,:1]*1.12,.25,1),a['nor'][...,:2],a['mr'][...,:2]],2)
if kind=='fur':   # fur is lighter than the dark between its locks
    g=full[...,:3]@np.array([.3,.6,.1]);f=(full[...,6]<.2)[...,None];full[...,3]=.42+.58*full[...,3]
if kind in('wool','cloak'):full[...,3]=.40+.60*full[...,3]   # the light model throws its own shade in the game; painted as deep again it would be a black stain
if kind=='hood':   # no dark blots where the rim lies against the cloth
    full[...,3]=np.maximum(full[...,3],.60);flat=(a['nor'][...,2]<.90)[...,None];full[...,4:6]=np.where(flat,.5,full[...,4:6]);lu_=full[...,:3]@np.array([.3,.6,.1]);md=np.median(lu_[hit]);hit&=lu_>.6*md
if kind=='wool':   # toggles and their loops are too small to be measured well: horn and dark leather, as they were made
    o_=a['mo'][...,0];g=np.random.RandomState(2).normal(0,1,(S//4+1,S//4+1));g=np.repeat(np.repeat(g,4,0),4,1)[:S,:S,None]
    for lo,hi,c,ro in((.3,.7,(.50,.37,.215),.42),(.8,1.2,(.060,.034,.019),.62)):k=(o_>lo)&(o_<hi);full[k]=np.concatenate([np.array(c)*(1+.10*g[k]),np.full((k.sum(),1),.9),np.full((k.sum(),2),.5),np.zeros((k.sum(),1)),np.full((k.sum(),1),ro)],1);hit|=k
if kind in('wool','fur'):k=(a['mo'][...,0]>1.3)&(a['hid'][...,0]>.3);hit&=~k;print('>> belt taken off the coat',round(float(k.mean()),4))
def grow(A,ok,nn):
    ok=ok.copy()
    for _ in range(nn):
        if ok.all():break
        t=np.zeros_like(A);q=np.zeros(ok.shape,np.float32)
        for dy,dx in((0,1),(0,-1),(1,0),(-1,0)):r=np.roll(ok,(dy,dx),(0,1));t+=np.roll(A,(dy,dx),(0,1))*r[...,None];q+=r
        z_=~ok&(q>0);A[z_]=t[z_]/q[z_][:,None];ok|=z_
    return A
full=grow(full,hit,90);srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-6,1)**(1/2.4)-.055)
def png(name,A):im=bpy.data.images.new(name,S,S,alpha=True,is_data=True);im.alpha_mode='CHANNEL_PACKED';im.pixels.foreach_set(np.clip(A,0,1).astype(np.float32).ravel());im.filepath_raw=UN+name+'.png';im.file_format='PNG';im.save()
png('wear_'+key+'_c',np.concatenate([srgb(full[...,:3]),full[...,3:4]],2));png('wear_'+key+'_n',np.concatenate([full[...,4:6],full[...,6:7],full[...,7:8]],2))
def dump(o):
    me=o.data;n=len(me.vertices);P=np.zeros(n*3);me.vertices.foreach_get('co',P);N=np.zeros(n*3);me.vertices.foreach_get('normal',N);me.calc_loop_triangles();t=np.zeros(len(me.loop_triangles)*3,int);me.loop_triangles.foreach_get('loops',t);lv=np.zeros(len(me.loops),int);me.loops.foreach_get('vertex_index',lv);u=np.zeros(len(me.loops)*2);me.uv_layers[0].data.foreach_get('uv',u);d=np.zeros(n,int);me.attributes['dye'].data.foreach_get('value',d);b=np.zeros(n,int);me.attributes['bit'].data.foreach_get('value',b);cl=np.zeros(n,int);me.attributes['col'].data.foreach_get('value',cl);return dict(p=P.reshape(-1,3),n=N.reshape(-1,3),t=t.reshape(-1,3),lv=lv,uv=u.reshape(-1,2),dye=d,bit=b,col=cl)
near=dump(L)
u=near['uv'][near['t'].ravel()];g=full[np.clip((u[:,1]*S).astype(int),0,S-1),np.clip((u[:,0]*S).astype(int),0,S-1),:3]@[.3,.6,.1];dy=near['dye'][near['lv'][near['t'].ravel()]]>0
CA={}
if kind=='fur':   # each strip takes its colour from the painted fur under it, and goes wherever that goes on another body
    from mathutils.kdtree import KDTree
    f=np.zeros(len(L.data.vertices),int);L.data.attributes['fu'].data.foreach_get('value',f);f=np.nonzero(f)[0];one=np.zeros(len(near['p']),int);one[near['lv']]=np.arange(len(near['lv']));kt=KDTree(len(f));[kt.insert(near['p'][i],j) for j,i in enumerate(f)];kt.balance();lu=full[...,:3]@[.3,.6,.1];P=np.concatenate([c['p'] for c in CARDS]);NN=np.concatenate([c['n'] for c in CARDS]);RR=np.concatenate([c['r'] for c in CARDS]);K=len(P);ix=np.zeros((K,4,5),int);wt=np.zeros((K,4,5));ou=np.zeros((K,2));rs=np.random.RandomState(5)
    fx=np.nonzero(near['lv'][near['t']].ravel()>=0)[0];isf=np.zeros(len(near['p']),bool);isf[f]=True;tf=near['t'][isf[near['lv'][near['t']]].all(1)];tu=near['uv'][tf];tp=near['p'][near['lv'][tf]].mean(1);k3=KDTree(len(tp));[k3.insert(q,j) for j,q in enumerate(tp)];k3.balance();md=None
    pick=[]
    for i in range(K):
        for a in range(4):
            g=kt.find_n(P[i,a].mean(0),5);ix[i,a]=f[[q[1] for q in g]];d=np.array([q[2] for q in g]);w=1/(d+.002)**2;wt[i,a]=w/w.sum()
        pick.append(k3.find(P[i,1].mean(0))[1])
    pick=np.array(pick);b=rs.dirichlet((1,1,1),(K,7));cand=(tu[pick][:,None]*b[...,None]).sum(2);g=lu[np.clip((cand[...,1]*S).astype(int),0,S-1),np.clip((cand[...,0]*S).astype(int),0,S-1)];md=np.median(g);want=md*np.exp(np.clip(rs.normal(.14,.18,K),-.18,.6));g=np.where(g<md*.72,9.,g);j=abs(g-want[:,None]).argmin(1);ou=cand[np.arange(K),j];CA=dict(k_p=P,k_n=NN,k_i=ix,k_w=wt,k_uv=ou,k_r=RR);say('strips in all',K)
m=L.modifiers.new('d','DECIMATE');m.ratio=.13;m.use_collapse_triangulate=True;me=ev(L);L.modifiers.clear();L.data=me;far=dump(L);say('far',len(far['t']))
np.savez(OUT+'w_'+key+'_low.npz',mid=float(g[dy].mean()) if dy.any() else .2,**{'n_'+a:b for a,b in near.items()},**{'f_'+a:b for a,b in far.items()},**CA);say('done')
