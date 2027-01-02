"""game version, step 1: a light mesh with weights and pictures' places. usage: b.sh game1.py girl"""
import os,sys,time;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy,bmesh,numpy as np,math,mathutils
from mathutils import Vector as V,kdtree
from mathutils.bvhtree import BVHTree
k=sys.argv[-1].split(',')[0];OUT=os.path.dirname(os.path.abspath(__file__))+'/game/';t0=time.time()
def say(*a):print('>>',round(time.time()-t0,1),*a)
bpy.ops.wm.open_mainfile(filepath=OUT+k+'.blend');sc=bpy.context.scene;D=np.load(OUT+k+'.npz')
BUD=dict(face=6500,skin=4500,cloth=14500,hair=5200,beard=2200)
SKIP=('bg','st1','st2','hole','rivet','COL','stitch')
def kind(n):
    if n.startswith(('hair','cap')):return 'hair'
    if n.startswith('beard'):return 'beard'
    if n.startswith(('eye','iris','cornea')):return 'eye'
    if n.startswith(('brow','lash')):return 'line'
    return 'skin' if n.split('.')[0]=='body' else 'cloth'
obs=[o for o in bpy.data.objects if o.type=='MESH' and not o.name.startswith(('bg','COL'))]
lowc=bpy.data.collections.new('low');sc.collection.children.link(lowc)
def ev(o,lv=1):
    old=[]
    for m in o.modifiers:
        if m.type=='SUBSURF':old.append((m,m.levels));m.levels=min(m.levels,lv)
    dg=bpy.context.evaluated_depsgraph_get();dg.update();me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),depsgraph=dg);me.transform(o.matrix_world)
    for m,l in old:m.levels=l
    return me
def arr(me):
    v=np.zeros(len(me.vertices)*3);me.vertices.foreach_get('co',v);return v.reshape(-1,3)
def tris(me):me.calc_loop_triangles();t=np.zeros(len(me.loop_triangles)*3,int);me.loop_triangles.foreach_get('vertices',t);return t.reshape(-1,3)
# --- hair and beard: one skin round all the strands
def shell(name,srcs,rad,shrink,vox=.0028,its=(4,2)):
    P=np.concatenate([arr(ev(o)) for o in srcs]);me=bpy.data.meshes.new(name);me.vertices.add(len(P));me.vertices.foreach_set('co',P.ravel());me.update();o=bpy.data.objects.new(name,me);lowc.objects.link(o)
    g=bpy.data.node_groups.new('g','GeometryNodeTree');g.interface.new_socket('G',in_out='INPUT',socket_type='NodeSocketGeometry');g.interface.new_socket('G',in_out='OUTPUT',socket_type='NodeSocketGeometry');N=g.nodes;a=N.new('NodeGroupInput');z=N.new('NodeGroupOutput');p=N.new('GeometryNodeMeshToPoints');q=N.new('GeometryNodePointsToVolume');r=N.new('GeometryNodeVolumeToMesh')
    q.resolution_mode='VOXEL_SIZE';q.inputs['Voxel Size'].default_value=vox;q.inputs['Radius'].default_value=rad;r.inputs['Threshold'].default_value=.1;L=g.links;L.new(a.outputs[0],p.inputs[0]);L.new(p.outputs[0],q.inputs[0]);L.new(q.outputs[0],r.inputs[0]);L.new(r.outputs[0],z.inputs[0])
    m=o.modifiers.new('g','NODES');m.node_group=g;nm=ev(o);o.modifiers.clear();o.data=nm
    bm=bmesh.new();bm.from_mesh(nm)   # drop crumbs
    seen=set();big=[]
    bm.verts.ensure_lookup_table()
    for v in bm.verts:
        if v.index in seen:continue
        st=[v];seen.add(v.index);c=[]
        while st:
            x=st.pop();c.append(x)
            for e in x.link_edges:
                y=e.other_vert(x)
                if y.index not in seen:seen.add(y.index);st.append(y)
        big.append(c)
    mx=max(map(len,big));bmesh.ops.delete(bm,geom=[v for c in big if len(c)<mx*.02 for v in c],context='VERTS');bm.to_mesh(nm);bm.free()
    m=o.modifiers.new('s','SMOOTH');m.factor=.5;m.iterations=its[0];d=o.modifiers.new('d','DISPLACE');d.strength=-shrink;d.mid_level=0;s=o.modifiers.new('s2','SMOOTH');s.factor=.5;s.iterations=its[1];nm=ev(o);o.modifiers.clear();o.data=nm;say(name,len(nm.vertices));return o
low=[];hs=[o for o in obs if kind(o.name)=='hair'];bs=[o for o in obs if kind(o.name)=='beard']
for g_,q in((hs,'hair'),(bs,'beard')):   # plaits get a closer skin, so the three strands stay apart
    pl=[o for o in g_ if 'plait' in o.name]
    if pl:o=shell('L_'+q+'plait',pl,.0017,.0009,.0013,(1,1));low.append((o,q));[g_.remove(x) for x in pl]
CORD=('edge','hem','neck','tie','cord')
def cord(n):return n.split('.')[0].endswith(CORD)
def rope(o):
    """a trim, hem or cord for the light model: rings of six at even steps, a little proud of the cloth, instead of a thinned-out tube that dips in and out of it"""
    v=arr(o.data);caps=sorted(min(p.vertices) for p in o.data.polygons if len(p.vertices)==8);X=[];F=[];b=0
    if not caps or len(caps)%2 or len(v)%8:return None
    for s,e in zip(caps[::2],caps[1::2]):
        R=v[s:e+8].reshape(-1,8,3);c=R.mean(1);up=R[:,2]-c;th=np.linalg.norm(up,axis=1);wd=np.linalg.norm(R[:,0]-c,axis=1);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))];st=max(float(np.median(np.maximum(th,wd)))*5.2,.009);m=max(3,int(np.ceil(d[-1]/st))+1);i=np.unique(np.abs(d[None]-np.linspace(0,d[-1],m)[:,None]).argmin(1))
        Q=(c[:,None]+(R-c[:,None])*1.06+(up/(th[:,None]+1e-9)*.0007)[:,None])[i][:,[0,1,2,3,4,6]];k_=len(i);X.append(Q.reshape(-1,3));F+=[(b+a*6+j,b+a*6+(j+1)%6,b+(a+1)*6+(j+1)%6,b+(a+1)*6+j) for a in range(k_-1) for j in range(6)]+[tuple(b+j for j in range(6))[::-1],tuple(b+(k_-1)*6+j for j in range(6))];b+=k_*6
    me=bpy.data.meshes.new('rope');me.from_pydata([tuple(p) for p in np.concatenate(X)],[],F);me.update();me.transform(o.matrix_world);return me
if hs:
    o=shell('L_hair',hs,*((.0050,.0040) if k=='dyer' or 'fine' in D.files else (.0068,.0042)));low.append((o,'hair'))
    import bmesh   # a lock too thin for the solid hair leaves only its thick end hanging in the air: such crumbs go
    bm=bmesh.new();bm.from_mesh(o.data);bm.verts.ensure_lookup_table();seen=np.zeros(len(bm.verts),bool);gone=[];big_=len(bm.verts)
    for v0 in bm.verts:
        if seen[v0.index]:continue
        st=[v0];seen[v0.index]=True;isl=[]
        while st:
            q_=st.pop();isl.append(q_)
            for e_ in q_.link_edges:
                w_=e_.other_vert(q_)
                if not seen[w_.index]:seen[w_.index]=True;st.append(w_)
        if len(isl)<big_*.012:gone+=isl
    if gone:bmesh.ops.delete(bm,geom=gone,context='VERTS');bm.to_mesh(o.data);o.data.update()
    bm.free();say('crumbs of hair gone',len(gone),'of',big_)
    if k=='girl':   # the two locks beside her face run out to a point instead of ending like a board
        v=arr(o.data);z1=D['e'][2]-.005;f_=(v[:,1]<-.035)&(v[:,2]<z1)
        for sd in(-1,1):
            m=np.nonzero(f_&(v[:,0]*sd>0))[0]
            if len(m)<20:continue
            z=v[m,2];b=((z1-z)/.004).astype(int);n_=np.maximum(np.bincount(b),1);c_=np.stack([np.bincount(b,v[m,i])/n_ for i in(0,1)],1)[b];t=np.clip((z1-z)/(z1-z.min()),0,1);v[m,:2]=c_+(v[m,:2]-c_)*(1-.93*t**1.3)[:,None]
        o.data.vertices.foreach_set('co',v.ravel());o.data.update()
    if 'he' in D and not any(o_.get('fringe') for o_ in hs):   # it goes under the skin at the hairline, where single hairs take over
        from mathutils.kdtree import KDTree
        ha,he,hz=D['ha'],D['he'],D['hz'];kt=KDTree(len(ha));[kt.insert(p,i) for i,p in enumerate(ha)];kt.balance();v=arr(o.data);n_=0;rm=float(D['ramp']) if 'ramp' in D else .014
        for i,p in enumerate(v):
            q,j,d=kt.find(p)
            if 'ramp' in D and he[j]>.004:   # short hair lies close: a third less high than the skin round all its strands
                m=ha[[g[1] for g in kt.find_n(p,6)]].mean(0);w_=p-np.array([0,.01,ha[:,2].max()-.10]);w_/=np.linalg.norm(w_)+1e-9;h_=(p-m)@w_
                if h_>.003:p=p-w_*(h_-.003)*.40;v[i]=p
            if hz[j,2]<(1.385 if 'ramp' in D else 1.42) or hz[j,1]>(.05 if 'ramp' in D else .02) or he[j]>rm:continue
            t=min(max((rm-he[j])/rm,0),1);t=t*t*(3-2*t);m=ha[[g[1] for g in kt.find_n(p,6)]].mean(0);w_=p-np.array([0,-.005,ha[:,2].max()-.10]);w_/=np.linalg.norm(w_)+1e-9;h_=(p-m)@w_;v[i]=p-w_*max(h_+(.0045 if 'ramp' in D else .0030),0)*t;n_+=1
        o.data.vertices.foreach_set('co',v.ravel());o.data.update();say('hairline',n_)
if bs:
    o=shell('L_beard',bs,.0046,.0028,.0022);low.append((o,'beard'))
    # the lips stay clear: there the beard sinks behind the skin
    C1=D['c1'];lp=D['a1'][(abs(C1[:,2]-1.3762)<.002)&(abs(C1[:,0])<.004)&(C1[:,1]<-.10)];lp=lp[np.argmin(lp[:,1])];cr=D['a1'][(abs(C1[:,2]-1.3762)<.002)&(abs(C1[:,0]-.0315)<.002)&(C1[:,1]<-.09)][:,0].max()
    v=arr(o.data);u=np.sqrt((v[:,0]/(cr*.98))**2+((v[:,2]-lp[2]+.001)/(cr*(.32 if k.startswith('dwarf') else .40)))**2);t=np.clip((1.32-u)/.42,0,1);t=t*t*(3-2*t)*(v[:,1]<lp[1]+.05);v[:,1]+=.016*t;o.data.vertices.foreach_set('co',v.ravel());o.data.update();say('lips',lp.round(3),cr.round(3),int((t>0).sum()))
if bs and 'bd' in D:   # a painted short beard: the solid one rises out of the skin well inside the painted edge, and there is none on the upper lip
    from mathutils.kdtree import KDTree
    ha,bd,bu=D['ha'],D['bd'],D['bu'];kt=KDTree(len(ha));[kt.insert(p,i) for i,p in enumerate(ha)];kt.balance();v=arr(o.data);n_=0;cz=ha[:,2].max()-.10;away=np.zeros(len(v),bool)
    for i,p in enumerate(v):
        g6=[g[1] for g in kt.find_n(p,6)];d_=bd[g6].mean();away[i]=bu[g6].max()>.0002
        t=1-min(max((d_-.004)/.016,0),1);t=t*t*(3-2*t)
        if t<=0:continue
        m=ha[g6].mean(0);w_=m-np.array([0,-.02,min(m[2]+.02,cz)]);w_/=np.linalg.norm(w_)+1e-9;h_=(p-m)@w_;v[i]=p-w_*max(h_+.0035,0)*t;n_+=1
    o.data.vertices.foreach_set('co',v.ravel());bm=bmesh.new();bm.from_mesh(o.data);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.verts[i] for i in np.nonzero(away)[0]],context='VERTS');bm.to_mesh(o.data);bm.free();o.data.update();say('beard edge',n_,'lip',int(away.sum()))
def outward(me):
    """closed pieces whose faces look inwards (every trim, cord and band) are turned right side out: inside out they get no light and count as hidden"""
    bm=bmesh.new();bm.from_mesh(me);bm.faces.ensure_lookup_table();seen=np.zeros(len(bm.faces),bool);bad=[];n=0
    for f0 in bm.faces:
        if seen[f0.index]:continue
        st=[f0];seen[f0.index]=True;g=[];shut=True
        while st:
            f=st.pop();g.append(f)
            for e in f.edges:
                if len(e.link_faces)!=2:shut=False
                for h in e.link_faces:
                    if not seen[h.index]:seen[h.index]=True;st.append(h)
        if not shut:continue
        o_=g[0].verts[0].co.copy();vol=0
        for f in g:
            c=[v.co-o_ for v in f.verts]
            for i in range(1,len(c)-1):vol+=c[0].dot(c[i].cross(c[i+1]))
        if vol<0:bad+=g;n+=1
    if bad:bmesh.ops.reverse_faces(bm,faces=bad);bm.to_mesh(me);me.update()
    bm.free();return n
def sew(me):
    """where the finely divided part of the face meets the coarser skin, the long edges get the fine side's points, or thinning pulls the two apart and leaves a crack"""
    from mathutils.kdtree import KDTree
    bm=bmesh.new();bm.from_mesh(me);E=[e for e in bm.edges if len(e.link_faces)==1];O=list({v for e in E for v in e.verts});k_=KDTree(len(O));[k_.insert(v.co,i) for i,v in enumerate(O)];k_.balance();to={}
    for e in E:
        a,b=e.verts;d=b.co-a.co;L_=d.length;q=[]
        for _,i,_ in k_.find_range((a.co+b.co)/2,L_*.6):
            v=O[i];t=(v.co-a.co).dot(d)/(L_*L_+1e-18)
            if v not in(a,b) and .08<t<.92 and (v.co-a.co-d*t).length<L_*.12:q.append((t,v))
        if len(q) not in(1,3):continue
        x=e;t0=0
        for t,v in sorted(q,key=lambda t:t[0]):
            x,n_=bmesh.utils.edge_split(x,a,(t-t0)/(1-t0));n_.co=v.co;to[n_]=v;t0=t;a=n_;x=next(y for y in n_.link_edges if y.other_vert(n_)==b)
    if to:bmesh.ops.weld_verts(bm,targetmap=to)
    say('sewn',len(to),'open edges',len(E),'then',sum(len(e.link_faces)==1 for e in bm.edges));bm.to_mesh(me);bm.free();me.update()
turned=0
for o in obs:
    kd_=kind(o.name)
    if kd_ in('hair','beard') or o.name.startswith(SKIP):continue
    me=(rope(o) if kd_=='cloth' and cord(o.name) else None) or ev(o,1);
    if kd_=='skin':sew(me)
    turned+=outward(me);q=bpy.data.objects.new('L_'+o.name,me);lowc.objects.link(q);low.append((q,kd_))
say('parts',len(low),'turned right side out',turned)
CA=OUT+k+'_seen.npz'
import os
def fits():   # what was hidden on an older sculpt says nothing about this one
    if not os.path.exists(CA) or os.path.getmtime(CA)<os.path.getmtime(OUT+k+'.blend'):return False
    z=np.load(CA);return all(len(z[o.name])==len(o.data.polygons) for o,q in low if o.name in z.files)
if 'again' not in sys.argv[-1] and fits():
    Z=np.load(CA)
    for o,q in low:
        if o.name in Z.files:
            bm=bmesh.new();bm.from_mesh(o.data);bm.faces.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.faces[i] for i in np.nonzero(~Z[o.name])[0]],context='FACES');bm.to_mesh(o.data);bm.free()
else:
    Z={}
    # --- take away what nobody can see
    VS=[];FS_=[];n0=0;R=[]
    for o,kd_ in low:v=arr(o.data);f=tris(o.data);VS.append(v);FS_.append(f+n0);R.append((n0,len(v)));n0+=len(v)
    VV=np.concatenate(VS);FF=np.concatenate(FS_);bv=BVHTree.FromPolygons([tuple(p) for p in VV],[tuple(map(int,f)) for f in FF]);say('tree',len(FF))
    nk0=D['a1'][(abs(D['c1'][:,2]-1.318)<.01)&(abs(D['c1'][:,0])<.09)][:,2].mean();rs=np.random.RandomState(1);dirs=rs.normal(size=(26,3));dirs/=np.linalg.norm(dirs,axis=1)[:,None]
    for (o,kd_),v in zip(low,VS):
        if kd_ in('eye','line'):continue
        me=o.data;n=len(me.polygons);c=np.zeros(n*3);me.polygons.foreach_get('center',c);c=c.reshape(-1,3);nr=np.zeros(n*3);me.polygons.foreach_get('normal',nr);nr=nr.reshape(-1,3);keep=np.zeros(n,bool);step=1
        lim=.30
        if kd_=='skin':keep|=np.linalg.norm(np.c_[abs(c[:,0]),c[:,1:]]-D['e'],axis=1)<float(D['R'])*1.45
        if o.name.startswith(('L_apron','L_skirt','L_bibstrap','L_helm','L_tusk')) or cord(o.name):keep[:]=True   # they dip into each other at rest
        if k=='dyer' and o.name.startswith(('L_blouse','L_vest')):keep|=(abs(c[:,0])>.070)&(abs(c[:,0])<.20)&(c[:,2]>1.02)   # seen in the armhole when the arms come down
        if kd_=='hair':keep|=(c[:,1]<D['sk'][1]-.045 if 'sk' in D else c[:,1]<-.055)&(c[:,2]>D['e'][2]+.02)   # under a circlet it is shut in, yet seen
        if o.name.startswith('L_trousers'):keep|=(c[:,2]>nk0*.45)&(c[:,2]<nk0*.80)   # seen when they sit or stride
        idx=range(n) if n<60000 else np.arange(0,n)
        for i in idx:
            if keep[i]:continue
            p=V(c[i]+nr[i]*.0006)
            for d in dirs:
                s=d@nr[i];q=d if s>.05 else (-d if s<-.05 else None)
                if q is None:continue
                if bv.ray_cast(p,V(q),lim)[0] is None:keep[i]=True;break
        vk=np.zeros(len(me.vertices),bool);lv=np.zeros(len(me.loops),int);me.loops.foreach_get('vertex_index',lv);ls=np.zeros(n,int);me.polygons.foreach_get('loop_start',ls);lt=np.zeros(n,int);me.polygons.foreach_get('loop_total',lt);pf=np.repeat(np.arange(n),lt)
        for _ in range(5 if kd_=='skin' else 2):
            vk[:]=False;np.logical_or.at(vk,lv,keep[pf]);kk=np.zeros(n,bool);np.logical_or.at(kk,pf,vk[lv]);keep=kk
        if o.name.startswith(('L_shirt','L_blouse')) or o.name=='L_tunic':   # the lining of a sleeve would come through its cloth once both are made light
            for sd in(-1,1):
                m=c[:,0]*sd>.19;t=c[m]
                if len(t)<50:continue
                ax_=np.linalg.svd(t-t.mean(0),full_matrices=False)[2][0];w=(t-t.mean(0))@ax_;j=np.clip(((w-w.min())/.012).astype(int),0,99);nj=np.maximum(np.bincount(j,minlength=100),1);ce=np.stack([np.bincount(j,t[:,q],100)/nj for q in range(3)],1)[j];r_=t-ce;r_-=np.outer(r_@ax_,ax_);r_/=np.linalg.norm(r_,axis=1)[:,None]+1e-9;inn=(r_*nr[m]).sum(1)<-.12;mi=np.nonzero(m)[0];inn=np.array([bool(q) and sum(bv.ray_cast(V(c[mi[x]]+nr[mi[x]]*.0008),V(d_/np.linalg.norm(d_)),.16)[0] is None for d_ in (nr[mi[x]],nr[mi[x]]+.6*r_[x],nr[mi[x]]+.7*ax_,nr[mi[x]]-.7*ax_))<3 for x,q in enumerate(inn)]);keep[np.nonzero(m)[0][inn]]=False;say('lining',o.name,sd,int(inn.sum()),'of',int(m.sum()))
        if kd_ in('cloth','hair','skin') and not keep.all():   # a small gap amid what is seen is a hole, not a lining
            bm=bmesh.new();bm.from_mesh(me);bm.faces.ensure_lookup_table();seen=keep.copy();nb=0
            for i in np.nonzero(~keep)[0]:
                if seen[i]:continue
                st=[int(i)];seen[i]=True;g_=[]
                while st:
                    x=st.pop();g_.append(x)
                    for e_ in bm.faces[x].edges:
                        for f_ in e_.link_faces:
                            if not seen[f_.index]:seen[f_.index]=True;st.append(f_.index)
                if len(g_)<(700 if kd_=='skin' else max(30,n*.012)):   # (in the skin these are the bottoms of creases)
                   keep[g_]=True;nb+=1
            bm.free();say('holes closed',o.name,nb)
        Z[o.name]=keep.copy();bm=bmesh.new();bm.from_mesh(me);bm.faces.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.faces[i] for i in np.nonzero(~keep)[0]],context='FACES');bm.to_mesh(me);bm.free()
    np.savez(CA,**Z)
low=[(o,q) for o,q in low if len(o.data.polygons)];say('hidden parts gone',sum(len(o.data.polygons) for o,q in low))
# --- fewer triangles
def dec(o,want,grp=None):
    t=len(tris(o.data))
    if t<=want:return
    m=o.modifiers.new('d','DECIMATE');m.ratio=want/t;m.use_collapse_triangulate=True
    if grp is not None:
        g=o.vertex_groups.new(name='g')
        for w in np.unique(grp.round(1)):
            if w>0:g.add([int(i) for i in np.nonzero(grp.round(1)==w)[0]],float(w),'REPLACE')
        m.vertex_group='g';m.vertex_group_factor=1.0
    me=ev(o);o.modifiers.clear();o.vertex_groups.clear();o.data=me
area=lambda o:sum(p.area for p in o.data.polygons)
cl=[o for o,q in low if q=='cloth' and not cord(o.name)];A=np.array([area(o) for o in cl])**.62;A/=A.sum()
LEAST=dict(L_tusk=260,L_tusk_broken=420,L_tuskcap=260,L_tuskcap_r=48,L_kilt=2600,L_nail=70,**(dict(L_pouch=420,L_belt=700,L_vest=2600,L_lace=900,L_ringlet=160,L_buckle=120) if k=='dyer' else {}))   # small things on a face, and a kilt with deep folds, keep their shape
for o,a in zip(cl,A):dec(o,max(LEAST.get(o.name.split('.')[0],24),int(a*BUD['cloth'])))
nk=D['a1'][(abs(D['c1'][:,2]-1.318)<.01)&(abs(D['c1'][:,0])<.09)][:,2].mean();e=D['e'];Rr=float(D['R'])
for o,q in low:
    if q=='skin':
        dec(o,22000);v=arr(o.data);X=np.c_[abs(v[:,0]),v[:,1:]];de=np.linalg.norm(X-e,axis=1)/Rr;hd=v[:,2]>nk;z=v[:,2]
        w=np.where(hd,.55,.85);w=np.where((v[:,1]<-.02)&hd,.25,w);w=np.where(de<1.75,.0,w);mth=np.linalg.norm((X-[0,-.14*1,e[2]-.081])/[.045,.06,.022],axis=1);w=np.where((mth<1)&hd,.05,w);w=np.where((X[:,1]<e[1]-.05)&hd,np.minimum(w,.15),w)
        dec(o,BUD['face']+BUD['skin'],np.clip(w,.2,1))
    elif q=='eye':   # a clean ball, front half only, of the same size and bulge
        v=arr(o.data);ce=D['e']*[np.sign(np.median(v[:,0])),1,1];th=np.r_[0,np.linspace(.13,.66,6),np.linspace(.82,1.75,7)];A=24;T,W=np.meshgrid(th[1:],np.arange(A)/A*2*np.pi,indexing='ij');g=np.stack([np.sin(T)*np.cos(W),-np.cos(T),np.sin(T)*np.sin(W)],-1)*(1+.035*np.maximum(0,1-(T/.66)**2))[...,None]
        P=np.r_[[[0,-1.035,0]],g.reshape(-1,3)]*float(D['R'])+ce;rg_=len(th)-1;ff=[(0,1+(j+1)%A,1+j) for j in range(A)]+[(1+i*A+j,1+i*A+(j+1)%A,1+(i+1)*A+(j+1)%A,1+(i+1)*A+j) for i in range(rg_-1) for j in range(A)]
        m=bpy.data.meshes.new('e');m.from_pydata([tuple(p) for p in P],[],ff);m.update();n0=m.polygons[0].normal
        if n0.y>0:m.flip_normals()
        bm=bmesh.new();bm.from_mesh(m);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bmesh.ops.triangulate(bm,faces=bm.faces);bm.to_mesh(m);bm.free();m.update()
        if min(m.polygons,key=lambda p:p.center.y).normal.y>0:m.flip_normals()
        o.data=m
    elif q=='line':dec(o,340 if 'brow' in o.name else 420)
    elif q in BUD:dec(o,3600 if 'plait' in o.name else BUD[q])
for o,q in low:print('>>',o.name,q,len(tris(o.data)))
say('total',sum(len(tris(o.data)) for o,q in low))
# --- one object, with the kind of each corner kept
ks=['skin','cloth','hair','beard','eye','line']
for o,q in low:
    at=o.data.attributes.new('part','INT','POINT');at.data.foreach_set('value',np.full(len(o.data.vertices),ks.index(q)));nm=o.name[2:];at=o.data.attributes.new('fur','INT','POINT');at.data.foreach_set('value',np.full(len(o.data.vertices),int(nm.startswith(('cowl','fur','mantle')))));at=o.data.attributes.new('cord','INT','POINT');at.data.foreach_set('value',np.full(len(o.data.vertices),int(q=='cloth' and cord(o.name))));at=o.data.attributes.new('dye','INT','POINT');at.data.foreach_set('value',np.full(len(o.data.vertices),int(nm.startswith(dict(girl=('tunicskirt','vest'),maid=('skirt','vest'),dyer=('skirt','vest'),smith=('shirt',),man=('tunic',),trader=('vest','tunicskirt'),boy=('tunic','tunicskirt'),boyb=('vest',),boyc=('tunic','tunicskirt'),lassb=('skirt','tunic'),lassc=('skirt','vest'),lass=('skirt','vest'),gaffer=('tunic','tunicskirt'),granny=('skirt','cowl'),guard=('tunicskirt','vest'),priest=('skirt','tunic'),elfman=('tunicskirt','vest'),elfwoman=('skirt','vest'),dwarfman=('tunic','tunicskirt'),dwarfwoman=('skirt',),halfman=('vest',),halfwoman=('skirt','vest'),orcman=('tunic',),orcwoman=('skirt',)).get(k,('nothing',))) and 'edge' not in nm)));at=o.data.attributes.new('eng','INT','POINT');at.data.foreach_set('value',np.full(len(o.data.vertices),1 if nm in('helm','helmbrim') or nm.startswith(('helm.','helmbrim.')) else 2 if nm=='plate' or nm.startswith('plate.') else 3 if nm=='pauldron' or nm.startswith('pauldron.') else 9 if nm.startswith(('belt','pouch','flap','sole','welt','instep','bt','strap','buckle','helm','ring')) else 0));at=o.data.attributes.new('how','INT','POINT');at.data.foreach_set('value',np.full(len(o.data.vertices),1 if k=='orcman' and nm.startswith(('kilt','patch','gash','trousers')) else 2 if k=='orcman' and (nm=='rivet' or nm.startswith(('hole','keeper'))) else 6 if nm.startswith('apron') else 7 if nm.startswith('bibstrap') else 1 if nm.startswith(('skirt','tunicskirt','mailskirt')) else 2 if nm.startswith(('belt','pouch','flap')) else 3 if nm.startswith(('sole','welt','instep','bt')) else 5 if nm.startswith('brow') else 8 if nm.startswith('helm') else 4 if nm in('blouse','shirt','tunic') else 0))
    for ly in list(o.data.uv_layers):o.data.uv_layers.remove(ly)
    o.data.materials.clear();o.data.polygons.foreach_set('use_smooth',np.ones(len(o.data.polygons),bool))
bpy.ops.object.select_all(action='DESELECT')
for o,q in low:o.select_set(True)
bpy.context.view_layer.objects.active=low[0][0];bpy.ops.object.join();L=bpy.context.view_layer.objects.active;L.name='LOW';L.data.name='LOW'
L.data.uv_layers.new(name='uv');me=L.data;v=arr(me);pt=np.zeros(len(v),int);me.attributes['part'].data.foreach_get('value',pt)
# cut into few, large pieces: grow each from its flattest place, then give crumbs to a neighbour
bm=bmesh.new();bm.from_mesh(me);bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3]);bm.faces.index_update();bm.faces.ensure_lookup_table();nf=len(bm.faces);FN=np.array([f.normal[:] for f in bm.faces]);FC=np.array([f.calc_center_median()[:] for f in bm.faces]);FA=np.array([f.calc_area() for f in bm.faces]);NB=[[g.index for e in f.edges for g in e.link_faces if g!=f] for f in bm.faces];fp=np.array([pt[f.verts[0].index] for f in bm.faces])
reg=np.full(nf,-1);headf=(fp==0)&(FC[:,2]>nk+.004);rad=np.c_[FC[:,0],np.minimum(FC[:,1]-.02,-.02)];rad/=np.linalg.norm(rad,axis=1)[:,None];out=(FN[:,:2]*rad).sum(1);front=headf&(out>.10)&(FC[:,1]<.02)&(abs(FC[:,0])<.088*(D['hs'] if 'hs' in D else 1)+.004);r=0
def flood(a,ok,co,add):
    global r
    st=[a];reg[a]=r;m=FN[a]*FA[a]
    import heapq
    h=[(0,a)];
    while h:
        _,x=heapq.heappop(h)
        for y in NB[x]:
            if reg[y]>=0 or not ok[y] or fp[y]!=fp[a]:continue
            u=m/(np.linalg.norm(m)+1e-12);d=FN[y]@u
            if d>co:
                reg[y]=r
                if add:m=m+FN[y]*FA[y]
                heapq.heappush(h,(1-d,y))
    r+=1
al=np.ones(nf,bool)
if front.any():
    a=np.nonzero(front)[0][np.argmin(FC[front][:,1])];flood(a,front,-2,False)
for a in np.argsort(-FA):
    if reg[a]<0:flood(a,~front,.52 if fp[a] in(0,1) else .35,True)
# whatever ended up facing away from its piece starts one of its own, or the picture would fold over itself
for _ in range(6):
    mn=np.stack([np.bincount(reg,FA*FN[:,i],minlength=r) for i in range(3)],1);mn/=np.linalg.norm(mn,axis=1)[:,None]+1e-12;bad=((FN*mn[reg]).sum(1)<.12)&(reg!=0)
    if not bad.any():break
    bad&=np.bincount(reg,minlength=r)[reg]>1;reg[bad]=-1
    for a in np.nonzero(bad)[0][np.argsort(-FA[bad])]:
        if reg[a]<0:flood(a,bad,.52,True)
say('pieces before joining',r)
def merge(lim):
    cnt=np.bincount(reg);mn=np.stack([np.bincount(reg,FA*FN[:,i]) for i in range(3)],1);mn/=np.linalg.norm(mn,axis=1)[:,None]+1e-12
    for q in np.argsort(cnt):
        if cnt[q]==0 or cnt[q]>=lim or q==0:continue
        fs=np.nonzero(reg==q)[0];nb_={}
        for f in fs:
            for y in NB[f]:
                if reg[y]!=q and reg[y]!=0 and fp[y]==fp[f] and mn[q]@mn[reg[y]]>(.05 if cnt[q]>3 else -2):nb_[reg[y]]=nb_.get(reg[y],0)+1
        if nb_:t=max(nb_,key=nb_.get);reg[fs]=t;cnt[t]+=cnt[q];cnt[q]=0
for lim in(4,8,14,20):merge(lim)
bm.to_mesh(me);bm.free();rg=np.unique(reg);say('pieces',len(rg))
n=len(me.loops);lv=np.zeros(n,int);me.loops.foreach_get('vertex_index',lv);LV=lv.reshape(-1,3);uv=np.zeros((n,2));isl=np.repeat(reg,3);rf=reg[front][0] if front.any() else -1
def lay(q):
    fs=np.nonzero(reg==q)[0];li=(fs[:,None]*3+np.arange(3)).ravel();p=v[LV[fs].ravel()]
    if q==rf:uv[li]=np.c_[np.arctan2(p[:,0],-(p[:,1]-.02))*.088,p[:,2]];return fs
    m=(FN[fs]*FA[fs][:,None]).sum(0);m=m/np.linalg.norm(m) if np.linalg.norm(m)>1e-12 else np.array([1.,0,0]);t=np.cross([0,0,1.],m) if abs(m[2])<.9 else np.cross([0,1.,0],m);t/=np.linalg.norm(t);uv[li]=np.c_[p@t,p@np.cross(m,t)];return fs
def folds(fs,g=.0016):
    """faces that lie over another of the same piece in the picture"""
    T=uv[(fs[:,None]*3+np.arange(3))]/g;ar=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);sg=1 if np.sum(ar)>0 else -1;cell={};hit={}
    for i in np.argsort(-FA[fs]):
        if abs(ar[i])<1e-6:continue
        a,b,c=T[i];x0,y0=np.ceil(T[i].min(0)).astype(int);x1,y1=np.floor(T[i].max(0)).astype(int)
        if x1<x0 or y1<y0:continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));E=lambda p,q_:((q_[0]-p[0])*(Y-p[1])-(q_[1]-p[1])*(X-p[0]))/ar[i]
        ins=(E(a,b)>.02)&(E(b,c)>.02)&(E(c,a)>.02)
        for x,y in zip(X[ins],Y[ins]):
            if (x,y) in cell:hit[i]=1
            else:cell[(x,y)]=i
    return fs[list(hit)] if hit else fs[:0]
todo=list(rg);tot=0
for turn_ in range(6):
    new=[]
    for q in todo:
        fs=lay(q)
        if len(fs)<4:continue
        b_=folds(fs)
        if len(b_):
            tot+=len(b_);bad=np.zeros(nf,bool);bad[b_]=True;reg[b_]=-1;new.append(q)
            for a in b_[np.argsort(-FA[b_])]:
                if reg[a]<0:new.append(r);flood(a,bad,.52,True)
    todo=new
    if not todo:break
for q in todo:lay(q)
isl=np.repeat(reg,3);say('folded faces moved',tot,'pieces',len(np.unique(reg)))
# the head gets more of the picture
s=np.where((v[:,2]>nk)&(pt==0),1.75,np.where(pt==4,1.9,np.where(pt==5,1.6,np.where(pt==3,1.1,np.where(pt==2,1.0,1.)))))
# the face and the front of the eyes most of all; bare skin that cloth lies on, hardly any
if D['hs'] is not None and __import__('os').environ.get('REAL')=='1':
    from scipy_free import near
    hid=near(v,v[pt==1],.022)&(pt==0)&(v[:,2]<nk-.03);s[hid]=.42;s[pt==4]=4.2;fv=np.unique(LV[reg==rf]) if rf>=0 else [];s[fv]=4.0
u_,iv=np.unique(isl,return_inverse=True);cnt=np.bincount(iv);cx=np.c_[np.bincount(iv,uv[:,0]),np.bincount(iv,uv[:,1])]/cnt[:,None];sm_=np.bincount(iv,s[lv])/cnt;uv=cx[iv]+(uv-cx[iv])*sm_[iv][:,None];me.uv_layers[0].data.foreach_set('uv',uv.ravel());say('islands',len(u_));L.data.update()
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.pack_islands(margin=.0016,rotate=True,scale=True,shape_method='CONCAVE');bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.wm.save_as_mainfile(filepath=OUT+k+'_low.blend',compress=True);say('done',len(tris(L.data)))

uv=np.zeros(n*2);me.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,3,2);ar_=abs(np.cross(uv[:,1]-uv[:,0],uv[:,2]-uv[:,0]))/2;f_=uv[front].reshape(-1,2) if front.any() else uv.reshape(-1,2);say('used',ar_.sum().round(3),'range',uv.min().round(3),uv.max().round(3),'face size',((f_.max(0)-f_.min(0))*2048).round())
