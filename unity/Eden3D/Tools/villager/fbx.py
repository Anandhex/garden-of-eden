"""One of the game's people as a Blender file and an FBX for other programs: body, clothes, eyes, hair and loose locks as meshes of their own, three levels of detail,
the 19 bones under Unity's Humanoid names, the living face as shape keys, and plain picture maps. usage: b.sh fbx.py hero_man   (EDEN_FBX says where to; default game/fbx)"""
import os,sys,json,gzip,shutil;import bpy,numpy as np
from mathutils import Vector as V
H=os.path.dirname(os.path.abspath(__file__))+'/';U=os.environ.get('EDEN_UNITY') or os.path.normpath(H+'../..');RS=U+'/Assets/Eden/Resources/Eden/';k=sys.argv[-1];O=(os.environ.get('EDEN_FBX') or H+'game/fbx')+'/'+k+'/';os.makedirs(O,exist_ok=True)
say=lambda *a:print('>>',*a)
b=gzip.open(RS+'Models/person_'+k+'.bytes').read();n=int.from_bytes(b[4:8],'little');h=json.loads(b[8:8+n]);d=b[8+n:]
# the game: y up, facing +z, left at -x. Blender: z up, facing -y, left at +x
turn=lambda p:np.c_[-p[:,0],-p[:,2],p[:,1]]
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
# ---- pictures: ours carry four things in two files; others want one thing in each
def img(name,A,data):
    im=bpy.data.images.new(name,A.shape[1],A.shape[0],alpha=A.shape[2]==4,is_data=data);X=np.ones(A.shape[:2]+(4,),np.float32);X[...,:A.shape[2]]=A;im.pixels.foreach_set(X.ravel());im.filepath_raw=O+name+'.png';im.file_format='PNG';im.save();return im
def read(f):
    im=bpy.data.images.load(RS+'Textures/'+f+'.png');im.colorspace_settings.name='Non-Color';im.alpha_mode='CHANNEL_PACKED';w,g=im.size;a=np.empty(w*g*4,np.float32);im.pixels.foreach_get(a);bpy.data.images.remove(im);return a.reshape(g,w,4)
c=read(k+'_c');q=read(k+'_n');xy=q[...,:2]*2-1;z=np.sqrt(np.clip(1-(xy**2).sum(2),0,1))
I=dict(base=img(k+'_BaseColor',c[...,:3],False),occ=img(k+'_Occlusion',np.repeat(c[...,3:],3,2),True),nor=img(k+'_Normal',np.dstack([q[...,:2],z*.5+.5]),True),metal=img(k+'_Metallic',np.repeat(q[...,2:3],3,2),True),rough=img(k+'_Roughness',np.repeat(q[...,3:],3,2),True),ms=img(k+'_MetallicSmoothness',np.dstack([q[...,2:3]]*3+[1-q[...,3:]]),True))
def mat(name):
    m=bpy.data.materials.new(k+'_'+name);m.use_nodes=True;N=m.node_tree.nodes;L=m.node_tree.links;P=N['Principled BSDF']
    def t(i):x=N.new('ShaderNodeTexImage');x.image=I[i];return x
    L.new(t('base').outputs[0],P.inputs['Base Color']);L.new(t('metal').outputs[0],P.inputs['Metallic']);L.new(t('rough').outputs[0],P.inputs['Roughness']);u=N.new('ShaderNodeNormalMap');L.new(t('nor').outputs[0],u.inputs['Color']);L.new(u.outputs[0],P.inputs['Normal'])
    if name=='Skin':P.inputs['Subsurface Weight'].default_value=.15;P.inputs['Subsurface Radius'].default_value=(1,.35,.2);P.inputs['Subsurface Scale'].default_value=.01
    return m
MT={}
# ---- bones
at=np.array([np.linalg.inv(np.array(x['bind']).reshape(4,4).T)[:3,3] for x in h['bones']]);at=turn(at);nm=[x['n'] for x in h['bones']];pr=[x['par'] for x in h['bones']]
ar=bpy.data.armatures.new('Skeleton');rig=bpy.data.objects.new('Skeleton',ar);sc.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;bpy.ops.object.mode_set(mode='EDIT');EB=[]
for i,a in enumerate(nm):
    e=ar.edit_bones.new(a);e.head=V(at[i]);kid=[j for j,p in enumerate(pr) if p==i];nxt={'Hips':'Spine','Chest':'Neck'}.get(a);tip=at[nm.index(nxt)] if nxt in nm else at[kid[0]] if kid else None
    if tip is None:tip=at[i]+(np.array([0,0,.2]) if a=='Head' else np.array([0,-.12,-.02]) if 'Foot' in a or 'Toe' in a else (at[i]-at[pr[i]])*.35)
    e.tail=V(tip);EB.append(e)
    if pr[i]>=0:e.parent=EB[pr[i]]
bpy.ops.object.mode_set(mode='OBJECT')
# ---- meshes
KS=['Body','Clothes','Hair','Beard','Eyes','Lashes'];MN=dict(Body='Skin',Clothes='Cloth',Hair='Hair',Beard='Hair',Eyes='Eyes',Lashes='Hair',Locks='Hair');count={}
def make(m,lod):
    g=lambda t,o,c_:np.frombuffer(d,t,m['n']*c_,o).reshape(-1,c_);P=turn(g('<f4',m['pos'],3).astype(float));NN=turn(g('i1',m['nor'],4)[:,:3]/127.);SI=g('u1',m['si'],4).astype(int);SW=g('u1',m['sw'],4)/255.;C={x['k']:g('<f4',x['o'],x['c']).astype(float) for x in m['ch']};T=np.frombuffer(d,'<u4' if m['big'] else '<u2',m['i'],m['idx']).reshape(-1,3).astype(int)[:,::-1]
    kind=np.clip(np.floor(C['uv'][:,2]+1e-3).astype(int),0,5);UV=C['uv'][:,:2]
    for w in range(6):
        F=T[kind[T[:,0]]==w]
        if not len(F):continue
        name='Locks' if m['name']=='locks' else KS[w]
        if m['name']=='face' and name in('Body','Clothes'):name='Head'
        # points that differ only in their picture place are one again
        u,first,inv=np.unique(np.round(P[F.ravel()]*1e5).astype(int),axis=0,return_index=True,return_inverse=True);inv=inv.ravel();src=F.ravel()[first];Q=inv.reshape(-1,3);ok=(Q[:,0]!=Q[:,1])&(Q[:,1]!=Q[:,2])&(Q[:,0]!=Q[:,2]);Q=Q[ok];F=F[ok]
        me=bpy.data.meshes.new(name);me.from_pydata([tuple(p) for p in P[src]],[],[tuple(map(int,t)) for t in Q]);ly=me.uv_layers.new(name='UVMap');ly.data.foreach_set('uv',UV[F.ravel()].astype(np.float32).ravel());me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool));me.normals_split_custom_set([tuple(x) for x in NN[F.ravel()]])
        full=name+'_LOD%d'%lod if lod else name+'_LOD0';me.name=full;o=bpy.data.objects.new(full,me);sc.collection.objects.link(o);mn=MN.get(name,'Skin');MT.setdefault(mn,None);MT[mn]=MT[mn] or mat(mn);me.materials.append(MT[mn])
        for i,a in enumerate(nm):
            ww=np.where(SI[src]==i,SW[src],0).sum(1);j=np.nonzero(ww>0)[0]
            if len(j):
                vg=o.vertex_groups.new(name=a)
                for x in j:vg.add([int(x)],float(ww[x]),'REPLACE')
        keys=[x for x in C if x not in('uv','lock') and C[x].shape[1]==3 and abs(C[x][src]).max()>1e-6]
        if m['name']=='face' and keys:
            o.shape_key_add(name='Basis')
            for x in keys:s=o.shape_key_add(name=x);s.data.foreach_set('co',(P[src]+turn(C[x][src])).astype(np.float32).ravel())
        o.parent=rig;o.modifiers.new('Skeleton','ARMATURE').object=rig;bpy.context.view_layer.objects.active=o;o.select_set(True)
        if name not in('Locks','Lashes') and not me.shape_keys:
            bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.tris_convert_to_quads(face_threshold=.70,shape_threshold=.70,uvs=True);bpy.ops.object.mode_set(mode='OBJECT')
        o.select_set(False);f=o.data.polygons;count[full]=(len(f),sum(len(x.vertices)==4 for x in f),sum(len(x.vertices)-2 for x in f))
        if lod==1:   # one step lighter still, for the farthest
            l2=o.copy();l2.data=o.data.copy();l2.name=l2.data.name=name+'_LOD2';sc.collection.objects.link(l2);x=l2.modifiers.new('d','DECIMATE');x.ratio=.4;l2.modifiers.move(1,0);bpy.context.view_layer.objects.active=l2;l2.select_set(True);bpy.ops.object.modifier_apply(modifier='d');l2.select_set(False);f=l2.data.polygons;count[l2.name]=(len(f),0,sum(len(x.vertices)-2 for x in f))
for m in h['meshes']:make(m,1 if m['name']=='far' else 0)
for l in range(3):say('LOD%d'%l,'triangles',sum(v[2] for a,v in count.items() if a.endswith(str(l))))
say('parts',{a:v for a,v in count.items()});nf=sum(v[0] for a,v in count.items() if a.endswith('0'));say('quads in LOD0 %.0f%%'%(100*sum(v[1] for a,v in count.items() if a.endswith('0'))/nf))
bpy.ops.wm.save_as_mainfile(filepath=O+k+'.blend',compress=True)
bpy.ops.export_scene.fbx(filepath=O+k+'.fbx',object_types={'ARMATURE','MESH'},add_leaf_bones=False,bake_anim=False,use_mesh_modifiers=False,mesh_smooth_type='OFF',path_mode='STRIP',axis_forward='-Z',axis_up='Y',apply_scale_options='FBX_SCALE_ALL',use_tspace=False)
say('written',O,sorted((f,os.path.getsize(O+f)//1024) for f in os.listdir(O)))
