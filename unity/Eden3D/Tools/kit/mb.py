# A small mesh builder over Blender: boxes, tubes, lofts, with UVs in metres and vertex colours.
import bpy, numpy as np, math, os
HERE=os.path.dirname(os.path.abspath(__file__))
SCALE=dict(plaster=3,timber=1.0,planks=1.4,thatch=2.2,shingle=2.0,tile=2.0,stone=2.6,cobble=2.4,bark=1.1,cloth=.5,earth=3)
_m={}
def mat(name):
    if name in _m: return _m[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.92; b.inputs['Metallic'].default_value=0
    leaf=name.startswith('leaf') or name=='hair' or name.startswith('feat'); p=f'{HERE}/tex/{name}'
    flat=dict(iron=((.09,.09,.1),.55,.6),glass=((.10,.13,.14),.25,0),glow=((1,.62,.25),.6,0),straw=((.62,.46,.2),.95,0),cream=((.8,.74,.6),.9,0),red=((.5,.09,.07),.9,0),blue=((.09,.18,.33),.9,0),apple=((.6,.1,.05),.5,0),cabbage=((.25,.42,.14),.8,0),bread=((.6,.33,.12),.8,0),dark=((.03,.025,.02),1,0),water=((.05,.11,.12),.08,0),rope=((.45,.35,.2),1,0))
    if name in flat: c,r,k=flat[name]; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=k
    else:
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(p+('.png' if leaf else '.jpg')); nt.links.new(t.outputs[0],b.inputs['Base Color'])
        if leaf: nt.links.new(t.outputs[1],b.inputs['Alpha']); m.use_backface_culling=False
        elif os.path.exists(p+'_n.jpg'):
            i=nt.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(p+'_n.jpg'); i.image.colorspace_settings.name='Non-Color'; q=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(i.outputs[0],q.inputs['Color']); nt.links.new(q.outputs[0],b.inputs['Normal'])
    if name=='eye': b.inputs['Roughness'].default_value=.12
    if name.startswith('face'): b.inputs['Roughness'].default_value=.62
    if name=='hair': b.inputs['Roughness'].default_value=.55
    if name=='glow': b.inputs['Emission Color'].default_value=(1,.55,.2,1); b.inputs['Emission Strength'].default_value=1
    _m[name]=m; return m
class MB:
    def __init__(s): s.v=[];s.f=[];s.uv=[];s.m=[];s.c=[];s.sm=[];s.n={};s.mats=[]
    def mi(s,m):
        if m not in s.mats: s.mats.append(m)
        return s.mats.index(m)
    def face(s,pts,uvs,m,col=1.,smooth=False,idx=None,normals=None):
        if idx is None: k=len(s.v); s.v+=[tuple(p) for p in pts]; idx=list(range(k,k+len(pts)))
        s.f.append(idx); s.uv.append(uvs); s.m.append(s.mi(m)); s.sm.append(smooth); s.c.append([col]*len(idx) if np.isscalar(col) else col)
        if normals is not None: s.n[len(s.f)-1]=normals
    def box(s,c,size,m,rot=None,col=1.,taper=1.,skip=(),grain=None,off=0.):
        """grain: axis (0..2) the texture's V runs along; default Z"""
        sx,sy,sz=[q/2 for q in size]; P=[]
        for z in(-1,1):
            t=taper if z>0 else 1
            for x,y in((-1,-1),(1,-1),(1,1),(-1,1)): P.append(np.array([x*sx*t,y*sy*t,z*sz]))
        if rot is not None: P=[rot@p for p in P]
        P=[p+np.array(c) for p in P]; k=SCALE.get(m,1); g=2 if grain is None else grain
        for nm,ids,(a,b) in(('-y',(0,1,5,4),(0,2)),('+x',(1,2,6,5),(1,2)),('+y',(2,3,7,6),(0,2)),('-x',(3,0,4,7),(1,2)),('+z',(4,5,6,7),(0,1)),('-z',(3,2,1,0),(0,1))):
            if nm in skip: continue
            L=[2*[sx,sy,sz][a],2*[sx,sy,sz][b]]; U=[(0,0),(L[0],0),(L[0],L[1]),(0,L[1])]
            if a==g: U=[(v,u) for u,v in U]
            o=off or (abs(c[0])*1.37+abs(c[1])*.73+abs(c[2])*.31)%1 if m in('timber','planks') else off
            s.face([P[i] for i in ids],[(u/k+o,v/k+o*.7) for u,v in U],m,col if nm!='-z' else col*.6)
    def beam(s,a,b,t,m='timber',col=1.,up=(0,0,1),w=None):
        a,b=np.array(a,float),np.array(b,float); d=b-a; L=np.linalg.norm(d); z=d/L; u=np.array(up,float)
        if abs(z@u)>.95: u=np.array([1.,0,0])
        x=np.cross(u,z); x/=np.linalg.norm(x); y=np.cross(z,x); s.box((a+b)/2,(t,w or t,L),m,np.stack([x,y,z],1),col)
    def tube(s,pts,rad,m,n=8,col=1.,cap=True,smooth=True,uvk=None):
        pts=[np.array(p,float) for p in pts]; k0=len(s.v); u=np.array([0,1.,0.]); L=0; ls=[]; k=uvk or SCALE.get(m,1)
        for i,p in enumerate(pts):
            t=pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]; t/=np.linalg.norm(t)+1e-9; 
            if abs(t@u)>.95: u=np.array([1.,0,0])
            x=np.cross(u,t); x/=np.linalg.norm(x); y=np.cross(t,x); u=y if abs(t@y)<.9 else u
            if i: L+=np.linalg.norm(p-pts[i-1])
            ls.append(L); r=rad[i] if hasattr(rad,'__len__') else rad
            for j in range(n): a=2*math.pi*j/n; s.v.append(tuple(p+r*(math.cos(a)*x+math.sin(a)*y)))
        rr=(max(rad) if hasattr(rad,'__len__') else rad); reps=max(1,round(2*math.pi*rr/k))
        for i in range(len(pts)-1):
            for j in range(n):
                q=(j+1)%n; s.face(None,[(j/n*reps,ls[i]/k),((j+1)/n*reps,ls[i]/k),((j+1)/n*reps,ls[i+1]/k),(j/n*reps,ls[i+1]/k)],m,col,smooth,[k0+i*n+j,k0+i*n+q,k0+(i+1)*n+q,k0+(i+1)*n+j])
        if cap:
            for i,rev in((0,1),(len(pts)-1,0)):
                P=[s.v[k0+i*n+j] for j in range(n)]; P=P[::-1] if rev else P; s.face(P,[(.5+.4*math.cos(2*math.pi*j/n),.5+.4*math.sin(2*math.pi*j/n)) for j in range(n)],m,col)
    def grid(s,P,U,m,col=None,smooth=True):
        """P[i][j] points, U[i][j] uvs"""
        k=len(s.v); a,b=len(P),len(P[0]); s.v+=[tuple(p) for r in P for p in r]
        for i in range(a-1):
            for j in range(b-1): 
                q=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)]; s.face(None,[U[x][y] for x,y in q],m,1. if col is None else [col[x][y] for x,y in q],smooth,[k+x*b+y for x,y in q])
    def build(s,name):
        me=bpy.data.meshes.new(name); me.from_pydata(s.v,[],s.f)
        for m in s.mats: me.materials.append(mat(m))
        me.polygons.foreach_set('material_index',s.m); me.polygons.foreach_set('use_smooth',s.sm)
        uv=me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv',[x for f in s.uv for p in f for x in p])
        c=me.color_attributes.new('Col','BYTE_COLOR','CORNER'); c.data.foreach_set('color',[x for f in s.c for q in f for x in ((q,q,q,1.) if np.isscalar(q) else (*q,1.))])
        if s.n:
            L=[]
            for i,p in enumerate(me.polygons):
                L+=[tuple(x) for x in s.n[i]] if i in s.n else [tuple(p.normal)]*len(p.vertices)
            # keep smooth trunks smooth
            vn=[tuple(v.normal) for v in me.vertices]; k=0
            for i,p in enumerate(me.polygons):
                for vi in p.vertices:
                    if i not in s.n and p.use_smooth: L[k]=vn[vi]
                    k+=1
            me.normals_split_custom_set(L)
        o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
def tris(o): return sum(len(p.vertices)-2 for p in o.data.polygons)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear()
def export(objs,path,anim=False,**k):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',use_selection=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_image_format='AUTO',export_animations=anim,export_yup=True,export_apply=False,**k)
