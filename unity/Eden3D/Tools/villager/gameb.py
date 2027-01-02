"""a sculpted creature made light: mesh, weights, pictures, and the game's file. usage: b.sh gameb.py wolf[,coat triangles[,skin triangles[,picture size[,long hair from]]]]"""
import os,sys,time,json,gzip;HERO=os.path.dirname(os.path.abspath(__file__))+'/';sys.path.insert(0,HERO)
import bpy,bmesh,numpy as np,math
from mathutils import Vector as V,kdtree
UN=os.environ.get('EDEN_UNITY',os.path.dirname(os.path.abspath(__file__))+'/../..')+'/Assets/Eden/Resources/Eden/'
a_=sys.argv[-1].split(',');k=a_[0];NC=int(a_[1]) if len(a_)>1 else 9000;NS=int(a_[2]) if len(a_)>2 else 6500;SZ=int(a_[3]) if len(a_)>3 else 1024;S=1024 if os.environ.get('QUICK') else 2048;t0=time.time()
def say(*a):print('>>',round(time.time()-t0,1),*a,flush=True)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
toB=lambda p:np.stack([p[...,0],-p[...,2],p[...,1]],-1);toG=lambda p:np.stack([p[...,0],p[...,2],-p[...,1]],-1)
bpy.ops.wm.open_mainfile(filepath=HERO+'game/b_'+k+'.blend');sc=bpy.context.scene;D=np.load(HERO+'game/b_'+k+'.npz');sv=D['v'];sf=D['f'];sn=D['n'];SW=D['W'];ln=D['length'];eyes=json.loads(str(D['eyes']));N=[str(q) for q in D['names']];FAT=min(.0052,float(np.ptp(sv,0).max())/380);LONGF=float(D['longf']) if 'longf' in D else .026
if len(a_)>4:LONGF=float(a_[4])   # where long hair begins, for one whose flanks lie right at the usual line
for e in eyes:
    for q in('c','f','u','x'):e[q]=np.array(e[q])
LIPZ=.767;WOLF=k=='wolf';JT=None
if WOLF:   # the hold of the bones changes from neck to head over a hand's width, or the mane stands up behind the ears as a wall when the head is low
    tg_=D['tag'].astype(str);hg=[N.index(q) for q in('head','jaw','earL','earR')];SW=SW.astype(float).copy();G_=SW.copy();G_[:,hg[0]]=SW[:,hg].sum(1);G_[:,hg[1:]]=0;q_=np.nonzero((tg_!='ear')&(sv[:,2]>.15))[0];q_=np.random.RandomState(0).choice(q_,7000,False);g__=np.nonzero((tg_!='ear')&(sv[:,2]>.2)&(sv[:,2]<.70))[0];S2=SW.copy()
    for i in range(0,len(g__),4000):
        j=g__[i:i+4000];d_=((sv[j][:,None]-sv[q_][None])**2).sum(2);d_=np.exp(-d_/2/.050**2);d_/=d_.sum(1,keepdims=True);m_=(1-ss(.58,.68,sv[j,2]))[:,None];S2[j]=SW[j]*(1-m_)+(d_@G_[q_])*m_
    # before the corner of the mouth the lower lip goes with the jaw and the upper with the head
    SW=S2;JT=tg_=='jaw';z_=sv[:,2];a=z_>LIPZ;J=N.index('jaw');j_=np.where(JT,np.maximum(SW[:,J],.5+.5*ss(LIPZ,LIPZ+.032,z_)),SW[:,J]*(1-ss(LIPZ,LIPZ+.028,z_)));H0=N.index('head');SW[a,H0]+=SW[a,J]-j_[a];SW[a,J]=j_[a];
    # round the corner itself the hold of the jaw changes evenly, or the skin makes a spike there when the mouth opens
    q_=np.nonzero((z_>.733)&(z_<.795)&(sv[:,1]>.79)&(sv[:,1]<.88))[0];J_=SW[:,J].copy();s_=q_[::max(1,len(q_)//4000)]
    for i in range(0,len(q_),3000):j=q_[i:i+3000];d_=np.exp(-((sv[j][:,None]-sv[s_][None])**2).sum(2)/2/.007**2);J_[j]=(d_@SW[s_,J])/d_.sum(1)
    m_=(1-ss(.769,.787,z_))*ss(.735,.748,z_)*((sv[:,1]>.795)&(sv[:,1]<.872));j_=SW[:,J]*(1-m_)+J_*m_;SW[:,H0]+=SW[:,J]-j_;SW[:,J]=j_;SW=np.maximum(SW,0);SW/=SW.sum(1,keepdims=True)
def arr(me,w='co'):v=np.zeros(len(me.vertices)*3);me.vertices.foreach_get(w,v);return v.reshape(-1,3)
def rings(o,most=0):
    """the hairs of a coat as nine rings of four points each, however many rings they were made with; most: no more hairs than that, chosen at random"""
    v=arr(o.data);p=len(o.data.polygons);r=len(v)/max(1,len(v)-p);r=int(round(r)) if abs(r-round(r))<1e-6 and len(v)%(4*round(r))==0 and round(r)>2 else 9;P=v.reshape(-1,r,4,3)
    if most and len(P)>most:P=P[np.sort(np.random.RandomState(5).choice(len(P),most,replace=False))]
    if r==9:return P
    t=np.linspace(0,r-1,9);i=np.minimum(t.astype(int),r-2);f=(t-i)[None,:,None,None];return P[:,i]*(1-f)+P[:,i+1]*f
def ev(o):dg=bpy.context.evaluated_depsgraph_get();dg.update();return bpy.data.meshes.new_from_object(o.evaluated_get(dg),depsgraph=dg)
def new(name,me):o=bpy.data.objects.new(name,me);sc.collection.objects.link(o);return o
def cutf(o,keep):
    bm=bmesh.new();bm.from_mesh(o.data);bm.faces.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.faces[i] for i in np.nonzero(~keep)[0]],context='FACES');bm.to_mesh(o.data);bm.free()
def dec(o,want,grp=None):
    o.data.calc_loop_triangles();t=len(o.data.loop_triangles)
    if t<=want:return
    m=o.modifiers.new('d','DECIMATE');m.ratio=want/t;m.use_collapse_triangulate=True
    if grp is not None:
        g=o.vertex_groups.new(name='g');gr=grp.round(1)
        for w in np.unique(gr):
            if w>0:g.add([int(i) for i in np.nonzero(gr==w)[0]],float(w),'REPLACE')
        m.vertex_group='g';m.vertex_group_factor=1.
    me=ev(o);o.modifiers.clear();o.vertex_groups.clear();o.data=me
STRIPS=0
FURRED=dict(wolf=dict(fur_long=6600,fur_long_h=1500,fur_long_g=450,fur_long_p=350,fur_long_b=450,fur_long_m=250,fur_short=3300,fur_face=700)).get(k)   # real fur in the game: flat strips of single hairs (cut out by the shader, like the hair of people) over a smooth under-coat, in the places and with the lie of the hairs of the big model; how many strips of each kind
# loose locks for the outline of a long coat: the middle line of some of the long hairs, with the way out of the skin at the root
LK=None
if STRIPS:
    c=np.concatenate([rings(o).mean(2) for o in bpy.data.objects if o.name.startswith('fur_long')]);l_=np.linalg.norm(c[:,-1]-c[:,0],axis=1);rs=np.random.RandomState(2);p_=np.clip(l_-.012,0,.07);i=rs.choice(len(c),STRIPS,replace=False,p=p_/p_.sum());LK=toG(c[i])
if 'fur_long_claw' in bpy.data.objects:q=bpy.data.objects['fur_long_claw'];q.name='hard_claw';q['tris']=360   # a bird's claws are far too thin for the one skin round all its feathers
HAIRS=None;UP_=None
if FURRED:
    rs=np.random.RandomState(2);HAIRS=[];pts=[]
    for o in [q for q in bpy.data.objects if q.name in FURRED]:
        c=toG(rings(o,70000).mean(2));L_=np.linalg.norm(np.diff(c,axis=1),axis=2).sum(1);c_=c[L_>.009];l_=L_[L_>.009]**1.2;l_=l_*(1+1.3*ss(.30,.36,c_[:,0,2])*(1-ss(.60,.66,c_[:,0,2]))*(1-ss(.78,.86,c_[:,0,1]))) if WOLF and o.name.startswith('fur_long') else l_;i=rs.choice(len(c_),min(len(c_),FURRED[o.name]),replace=False,p=l_/l_.sum());HAIRS.append((o.name,c_[i]));pts.append(c[rs.permutation(len(c))[:30000]][:,3:9:2].reshape(-1,3));say('strips of',o.name,len(i))
    pts=np.concatenate(pts)
furs=[o for o in bpy.data.objects if o.name.startswith('fur_long')];hard=[o for o in bpy.data.objects if o.type=='MESH' and o.name.startswith('hard')]
eR=np.min([np.linalg.norm(np.c_[abs(sv[:,0]),sv[:,1:]]-e['c'],axis=1)/e['R'] for e in eyes],0) if eyes else np.full(len(sv),9.)
ks=kdtree.KDTree(len(sv));[ks.insert(V(p),i) for i,p in enumerate(sv)];ks.balance();low=[]
if FURRED:   # the under-coat: the skin itself, raised to the middle of the hair
    j=np.array([ks.find(V(p))[1] for p in pts]);h_=((pts-sv[j])*sn[j]).sum(1);ct=np.bincount(j,minlength=len(sv)).astype(float);UP_=np.bincount(j,np.clip(h_,0,.09)**2,len(sv));E_=np.concatenate([np.asarray(sf)[:,[a,(a+1)%np.asarray(sf).shape[1]]] for a in range(np.asarray(sf).shape[1])]);E_=np.r_[E_,E_[:,::-1]];dg=np.bincount(E_[:,0],minlength=len(sv))+1e-9
    for _ in range(40):UP_=.5*UP_+.5*np.bincount(E_[:,0],UP_[E_[:,1]],len(sv))/dg;ct=.5*ct+.5*np.bincount(E_[:,0],ct[E_[:,1]],len(sv))/dg
    UP_=np.minimum(np.sqrt(UP_/np.maximum(ct,1e-6)),ln*.85)*.90*ss(1.15,2.3,eR)*(ct>1e-5)
    for _ in range(12):UP_=.5*UP_+.5*np.bincount(E_[:,0],UP_[E_[:,1]],len(sv))/dg
    UP_=np.minimum(UP_,ln)*(1-.85*(D['tag'].astype(str)=='ear')*ss(.985,1.03,sv[:,1]));say('under-coat raised',(UP_.max()*1000).round(1),'mm at most, middle',(np.median(UP_)*1000).round(1))
# --- the coat: one skin round body and long hair, kept only where the hair is long
if furs and not FURRED:
    PP=[];FF=[];b=0
    for o in furs:
        P=rings(o,80000);s=len(P);c=P.mean(2,keepdims=True);r=np.linalg.norm(P-c,axis=3,keepdims=True);P=c+(P-c)/(r+1e-9)*np.where(r>.0065,r*1.03,np.maximum(np.minimum(r*1.5,.0065),FAT*np.interp(np.arange(9),[0,6,8],[1,1,.75])[None,:,None,None]))
        I=np.arange(s*36).reshape(s,9,4)+b;J=np.roll(I,-1,2);PP.append(P.reshape(-1,3));FF+=[np.stack([I[:,:-1],J[:,:-1],J[:,1:],I[:,1:]],-1).reshape(-1,4),I[:,0,::-1],I[:,-1]];b+=s*36
    B=bpy.data.objects['body'];tb=np.concatenate([np.array([f for f in sf])]);PP.append(toB(sv));q=sf+b
    v=np.concatenate(PP);f=np.concatenate(FF);bq=[tuple(p.vertices) for p in B.data.polygons];me=bpy.data.meshes.new('c');me.from_pydata(v.tolist(),[],f.tolist()+[tuple(b+i for i in x) for x in bq]);o=new('L_coat',me);m=o.modifiers.new('r','REMESH');m.mode='VOXEL';m.voxel_size=float(np.ptp(sv,0).max())/420;nm=ev(o);o.modifiers.clear();o.data=nm;del v,f,PP,FF
    s=o.modifiers.new('s','SMOOTH');s.factor=.5;s.iterations=3;nm=ev(o);o.modifiers.clear();o.data=nm;c=np.zeros(len(nm.polygons)*3);nm.polygons.foreach_get('center',c);c=toG(c.reshape(-1,3))
    kf=[ks.find(V(p)) for p in c];fl=np.array([ln[q[1]] for q in kf]);far_=np.array([q[2] for q in kf]);ok_=(fl>LONGF*.80)|(far_>max(LONGF*1.3,.03*min(1,float(np.ptp(sv,0).max())/2)))   # what stands well off the skin is a feather or long hair, whatever lies under it
    # manes, forelocks and tails hang over a short coat: those stay wherever they are
    mn=[rings(q,80000).mean(2)[::2].reshape(-1,3) for q in furs if q.name.startswith(('fur_long_m','fur_long_f','fur_long_t'))]
    if mn:
        mn=np.concatenate(mn);tk=kdtree.KDTree(len(mn));[tk.insert(V(p),i) for i,p in enumerate(mn)];tk.balance();rr=2.6*float(np.ptp(sv,0).max())/420;cb=toB(c);ok_|=np.array([tk.find(V(p))[2] for p in cb])<rr;say('mane kept',ok_.mean().round(3))
    say('coat skin',len(c));cutf(o,ok_)
    # crumbs away
    bm=bmesh.new();bm.from_mesh(o.data);seen=set();big=[]
    for v0 in bm.verts:
        if v0 in seen:continue
        st=[v0];seen.add(v0);c=[]
        while st:
            x=st.pop();c.append(x)
            for e in x.link_edges:
                y=e.other_vert(x)
                if y not in seen:seen.add(y);st.append(y)
        big.append(c)
    mx=max(map(len,big));bmesh.ops.delete(bm,geom=[v for c in big if len(c)<mx*.03 for v in c],context='VERTS');bm.to_mesh(o.data);bm.free();dec(o,NC);low.append((o,1))
    if k=='robin':   # a small face folded over among the plumage catches the light as a dark nick: its corners go to the middle of their neighbours
        fe=np.concatenate([arr(q.data)[::4] for q in furs if q.name.startswith(('fur_long_q','fur_long_tail'))]);fk=kdtree.KDTree(len(fe));[fk.insert(V(p),i) for i,p in enumerate(fe)];fk.balance();n_=0
        for _ in range(6):
            bm=bmesh.new();bm.from_mesh(o.data);bm.normal_update();P_={}
            for v in bm.verts:
                if not v.link_faces or v.is_boundary or fk.find(v.co)[2]<.012:continue
                nb=[e.other_vert(v) for e in v.link_edges];m=sum((w.normal for w in nb),V((0,0,0))).normalized()
                if min(f.normal.dot(m) for f in v.link_faces)<.55:P_[v]=sum((w.co for w in nb),V((0,0,0)))/len(nb)
            for v,p in P_.items():v.co=p
            n_+=len(P_);bm.to_mesh(o.data);bm.free()
        say('folds laid flat',n_,'left',len(P_))
# --- the skin where hair is short or none
o=bpy.data.objects['body'].copy();o.data=o.data.copy();o.name='L_skin';sc.collection.objects.link(o);v=arr(o.data)
if not np.allclose(v,toB(sv),atol=1e-4):say('the skin has moved?')
v+=toB(sn)*(np.clip(ln,0,.02)*(.16*(eR>1.7) if k!='robin' else .42*ss(1.12,1.9,eR)))[:,None];
if FURRED:v=toB(sv+sn*UP_[:,None])
if WOLF:
    ea_=D['tag'].astype(str)=='ear';yb=np.arange(1.0,1.062,.0015);ed_=[]
    for g in(-1,1):
        q=ea_&(g*sv[:,0]>.02);ed_.append(np.array([max([abs(sv[q&(abs(sv[:,1]-y)<.0016),0]).max()] if (q&(abs(sv[:,1]-y)<.0016)).any() else [0]) for y in yb]))
    gp=np.where((yb>1.008)&(yb<1.055)&(ed_[0]>0)&(ed_[1]>0),np.maximum(ed_[0]-ed_[1],0),0);gp=np.maximum.reduce([np.roll(gp,i) for i in(-1,0,1)]);q=np.nonzero(ea_&(sv[:,0]>.02)&(sv[:,1]>1.005))[0];x=sv[q,0];ex=np.interp(sv[q,1],yb,ed_[1]);v[q,0]+=np.interp(sv[q,1],yb,gp)*ss(.022,.002,ex-x);
    lq=np.nonzero(ea_&(sv[:,0]<-.02))[0];lk_=kdtree.KDTree(len(lq));[lk_.insert(V(v[i]*[-1,1,1]),int(i)) for i in lq];lk_.balance()   # and laid on the other ear's shape there, edge and all
    bw=ss(1.018,1.026,v[:,1])*(1-ss(1.050,1.057,v[:,1]))
    for i in q:
        b_=bw[i]*ss(.024,.010,np.interp(v[i,1],yb,ed_[0])-v[i,0])
        if b_>.01:h=lk_.find_n(V(v[i]),6);z_=np.array([1/(x[2]+1e-3) for x in h]);z_/=z_.sum();v[i]+=b_*(z_@np.array([x[0][:] for x in h])-v[i])
    for _ in range(2):
        pr=[np.array([max([abs(v[t_&(abs(v[:,1]-y)<.0016),0]).max()] if (t_&(abs(v[:,1]-y)<.0016)).any() else [0]) for y in yb]) for t_ in(ea_&(v[:,0]<-.02),ea_&(v[:,0]>.02))];g2=np.where((yb>1.010)&(yb<1.055)&(pr[0]>0)&(pr[1]>0),np.maximum(pr[0]-pr[1],0),0);v[q,0]+=np.interp(v[q,1],yb,g2)*ss(.016,.001,np.interp(v[q,1],yb,pr[1])-v[q,0])
    say('ear filled out by',(gp.max()*1000).round(1),'mm at most')
o.data.vertices.foreach_set('co',v.ravel());keep=np.array([min(ln[i] for i in p.vertices)<LONGF*1.25 for p in o.data.polygons]);w=np.ones(len(sv))*.7;hd=SW[:,[i for i,a in enumerate(N) if a in('head','jaw')]].sum(1)
w=np.where(hd>.5,.25,w);w=np.where(eR<2.0,.0,w);
if WOLF:yt=np.interp(sv[:,2],[.767,.78,.80,.82,.84,.86,.88,.89],[.835,.8347,.831,.8276,.822,.8197,.8244,.8247]);w=np.where((sv[:,2]>.755)&(abs(sv[:,1]-yt)<.010)&(sv[:,2]<.895),.1,w);w=np.where((D['tag'].astype(str)=='ear')&(sv[:,1]>.985),.1,w)
used=np.zeros(len(sv),bool);[used.__setitem__(list(p.vertices),True) for p,q in zip(o.data.polygons,keep) if q]
if not furs or FURRED:keep[:]=True;used[:]=True
cutf(o,keep);bm=bmesh.new();bm.from_mesh(o.data);
if k!='skeleton':   # specks that hang loose at the edge of a wing
    seen=set();lost=[]
    for v0 in bm.verts:
        if v0 in seen:continue
        st=[v0];seen.add(v0);c=[]
        while st:
            x=st.pop();c.append(x)
            for e in x.link_edges:
                y=e.other_vert(x)
                if y not in seen:seen.add(y);st.append(y)
        if len(c)<len(bm.verts)*.0015 and any(x.link_faces for x in c) and not furs or len(c)<24:lost+=c
    say('specks',len(lost));gone_=set(x.index for x in lost)
else:gone_=set()
bm.verts.ensure_lookup_table();used[[i for i in gone_ if i<len(used)]]=False;bmesh.ops.delete(bm,geom=[x for x in bm.verts if not x.link_faces or x.index in gone_],context='VERTS');n1=len(bm.verts);bm.to_mesh(o.data);bm.free();w=w[used] if used.sum()==n1 else np.full(n1,.5)
if WOLF:   # the lips come apart where the lower jaw meets the upper
    jt_=JT[used];bm=bmesh.new();bm.from_mesh(o.data);bm.verts.ensure_lookup_table();sr=bm.verts.layers.int.new('src')
    for x in bm.verts:x[sr]=x.index
    ed=[e for e in bm.edges if jt_[e.verts[0].index]!=jt_[e.verts[1].index]]
    # the line runs through the corners of the last faces of the jaw: a face is the jaw's when most of it is
    fj={f:sum(jt_[x.index] for x in f.verts)*2>=len(f.verts) for f in bm.faces};ed=[e for e in bm.edges if len(e.link_faces)==2 and fj[e.link_faces[0]]!=fj[e.link_faces[1]] and min(-x.co.y for x in e.verts)>LIPZ];bmesh.ops.split_edges(bm,edges=ed);bm.verts.index_update();w=np.array([w[x[sr]] for x in bm.verts]);bm.verts.layers.int.remove(sr);bm.to_mesh(o.data);bm.free();say('lips parted along',len(ed),'edges')
dec(o,NS,np.clip(w,.1,1))
if WOLF:   # a small face folded over in the coat shows as a black nick: its corners go to the middle of their neighbours
    n_=0
    for _ in range(8):
        bm=bmesh.new();bm.from_mesh(o.data);bm.normal_update();P_={}
        for x in bm.verts:
            g=toG(np.array(x.co[:]))
            if not x.link_faces or x.is_boundary or g[2]>.70 or g[1]<.60 and not(g[2]<-.33 and g[1]>.50) or abs(g[0])>.03 and g[1]>.965 and g[2]>.60:continue
            nb=[e.other_vert(x) for e in x.link_edges];m=sum((y.normal for y in nb),V((0,0,0))).normalized()
            if min(f.normal.dot(m) for f in x.link_faces)<.30:P_[x]=sum((y.co for y in nb),V((0,0,0)))/len(nb)
        for x,p in P_.items():x.co=p
        n_+=len(P_);bm.to_mesh(o.data);bm.free()
        if not P_:break
    say('folds in the coat laid flat',n_,'left',len(P_))
low.append((o,0))
for h in hard:
    q=h.copy();q.data=ev(h);q.name='L_'+h.name;sc.collection.objects.link(q);q.modifiers.clear();dec(q,int(h.get('tris',1200)));low.append((q,0))
# --- the eyes: a clean front half each
for e in eyes:
    for g in(-1,1):
        th=np.r_[np.linspace(.13,.66,6),np.linspace(.82,1.75,6)];A_=20;T,H=np.meshgrid(th,np.arange(A_)/A_*2*np.pi,indexing='ij');dr=lambda T,H:e['f']*np.cos(T)[...,None]+e['x']*(np.sin(T)*np.cos(H))[...,None]+e['u']*(np.sin(T)*np.sin(H))[...,None];P=np.r_[[e['f']],dr(T,H).reshape(-1,3)]*e['R']*1.0+e['c'];P=P*[g,1,1]
        ff=[(0,1+j,1+(j+1)%A_) for j in range(A_)]+[(1+i*A_+j,1+(i+1)*A_+j,1+(i+1)*A_+(j+1)%A_,1+i*A_+(j+1)%A_) for i in range(len(th)-1) for j in range(A_)];m=bpy.data.meshes.new('e');m.from_pydata(toB(P).tolist(),[],ff);m.update();bm=bmesh.new();bm.from_mesh(m);bmesh.ops.triangulate(bm,faces=bm.faces);bm.to_mesh(m);bm.free();m.update()
        p0=m.polygons[0]
        if V(p0.normal).dot(V(toB(e['f']*[g,1,1])))<0:m.flip_normals()
        low.append((new('L_eye',m),4))
for o,q in low:
    o.data.calc_loop_triangles();print('>>',o.name,len(o.data.loop_triangles));at=o.data.attributes.new('part','INT','POINT');at.data.foreach_set('value',np.full(len(o.data.vertices),q))
    for l in list(o.data.uv_layers):o.data.uv_layers.remove(l)
    for l in list(o.data.color_attributes):o.data.color_attributes.remove(l)
    o.data.materials.clear();o.data.polygons.foreach_set('use_smooth',np.ones(len(o.data.polygons),bool));at=o.data.attributes.new('sewn','INT','POINT');at.data.foreach_set('value',np.full(len(o.data.vertices),int(o.name.startswith('L_hard_skirt'))))
bpy.ops.object.select_all(action='DESELECT');[o.select_set(True) for o,_ in low];bpy.context.view_layer.objects.active=low[0][0];bpy.ops.object.join();L=bpy.context.view_layer.objects.active;L.name='LOW';SCALED=any(o.name.startswith('fur_short_s') for o in bpy.data.objects)
bm=bmesh.new();bm.from_mesh(L.data);bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3]);bm.to_mesh(L.data);bm.free();me=L.data;me.uv_layers.new(name='uv')
# cut into few, large pieces: grow each from its flattest place, then give crumbs to a neighbour
import heapq
bm=bmesh.new();bm.from_mesh(me);bm.faces.ensure_lookup_table();nf=len(bm.faces);FN=np.array([f.normal[:] for f in bm.faces]);FC=np.array([f.calc_center_median()[:] for f in bm.faces]);FA=np.array([f.calc_area() for f in bm.faces])+1e-12;NB=[[g.index for e in f.edges for g in e.link_faces if g is not f] for f in bm.faces];bm.free()
# the folds between locks do not decide where a piece ends: the way the ground under them faces does
SM=FN.copy()
for _ in range(8):SM=np.array([SM[i]*FA[i]+sum((SM[j]*FA[j] for j in q),np.zeros(3)) for i,q in enumerate(NB)]);SM/=np.linalg.norm(SM,axis=1)[:,None]+1e-12
reg=np.full(nf,-1);r=0;LT=np.array([p.vertices[:] for p in me.polygons]);VB=arr(me)
def flood(a,ok,co):
    global r
    reg[a]=r;m=SM[a]*FA[a];h=[(0,a)]
    while h:
        _,x=heapq.heappop(h)
        for y in NB[x]:
            if reg[y]>=0 or not ok[y]:continue
            u=m/(np.linalg.norm(m)+1e-12);d=min(SM[y]@u,FN[y]@u+.45)
            if d>co:reg[y]=r;m=m+SM[y]*FA[y];heapq.heappush(h,(1-d,y))
    r+=1
al=np.ones(nf,bool)
for a in np.argsort(-FA):
    if reg[a]<0:flood(a,al,.50)
def means():mn=np.stack([np.bincount(reg,FA*FN[:,i],minlength=r) for i in range(3)],1);return mn/(np.linalg.norm(mn,axis=1)[:,None]+1e-12)
def merge(lim):
    cnt=np.bincount(reg,minlength=r);mn=means()
    for q in np.argsort(cnt):
        if cnt[q]==0 or cnt[q]>=lim:continue
        fs=np.nonzero(reg==q)[0];nb={}
        for f in fs:
            for y in NB[f]:
                if reg[y]!=q and mn[q]@mn[reg[y]]>(.05 if cnt[q]>3 else -2):nb[reg[y]]=nb.get(reg[y],0)+1
        if nb:t=max(nb,key=nb.get);reg[fs]=t;cnt[t]+=cnt[q];cnt[q]=0
for lim in(4,8,16,30):merge(lim)
uv_=np.zeros((nf,3,2))
def lay(q):
    fs=np.nonzero(reg==q)[0];m=(FN[fs]*FA[fs][:,None]).sum(0);m=m/np.linalg.norm(m) if np.linalg.norm(m)>1e-12 else np.array([1.,0,0]);t=np.cross([0,0,1.],m) if abs(m[2])<.9 else np.cross([0,1.,0],m);t/=np.linalg.norm(t);p=VB[LT[fs]];uv_[fs]=np.stack([p@t,p@np.cross(m,t)],-1);return fs
def folds(fs,g):
    T=uv_[fs]/g;ar=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);sg=1 if ar.sum()>0 else -1;cell={};hit=set()
    for i in np.argsort(-FA[fs]):
        if ar[i]*sg<=1e-6:
            if abs(ar[i])>.05:hit.add(i)
            continue
        a,b_,c=T[i];x0,y0=np.ceil(T[i].min(0)).astype(int);x1,y1=np.floor(T[i].max(0)).astype(int)
        for x in range(x0,x1+1):
            for y in range(y0,y1+1):
                E=lambda p,q_:((q_[0]-p[0])*(y-p[1])-(q_[1]-p[1])*(x-p[0]))/ar[i]
                if E(a,b_)>.02 and E(b_,c)>.02 and E(c,a)>.02:
                    if (x,y) in cell and cell[(x,y)]!=i:hit.add(i)
                    else:cell[(x,y)]=i
    return fs[list(hit)] if hit else fs[:0]
todo=list(np.unique(reg));tot=0;gs=float(np.ptp(VB,0).max())/700
for _ in range(6):
    new_=[]
    for q in todo:
        fs=lay(q)
        if len(fs)<3:continue
        b_=folds(fs,gs)
        if len(b_):
            tot+=len(b_);bad=np.zeros(nf,bool);bad[b_]=True;reg[b_]=-1;new_.append(q)
            for a in b_[np.argsort(-FA[b_])]:
                if reg[a]<0:new_.append(r);flood(a,bad,.45)
    todo=new_
    if not todo:break
for q in todo:lay(q)
me.uv_layers[0].data.foreach_set('uv',uv_.ravel());say('pieces',len(np.unique(reg)),'folded faces moved',tot)
v=toG(arr(me));n=len(v);nr=toG(arr(me,'normal'));pt=np.zeros(n,int);me.attributes['part'].data.foreach_get('value',pt);nl=len(me.loops);lv=np.zeros(nl,int);me.loops.foreach_get('vertex_index',lv);uv=np.zeros(nl*2);me.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,2)
# the head and eyes get more of the picture: islands, by shared corners
def lips(P,T):
    """the open edges along the mouth: +1 the lower lip, -1 the upper, 0 elsewhere"""
    E=np.sort(np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1);ft=np.tile(np.arange(len(T)),3);u,i,c=np.unique(E,axis=0,return_inverse=True,return_counts=True);i=i.ravel();o=np.zeros(len(P),int);s_=np.zeros(len(P));m=P[T].mean(1)
    a=np.zeros(len(P),bool);a[u[c==1].ravel()]=True;a&=(P[:,2]>LIPZ-.006)&(P[:,1]<.86)&(P[:,1]>.80)
    for j in range(3):s_+=np.bincount(T[:,j],m[:,1]-P[T[:,j],1],len(P))
    o[a]=np.where(s_[a]<0,1,-1);return o
from beastlod import jaws
def hold(P,T):
    near=[ks.find_n(V(p),5) for p in P];w=np.zeros((len(P),len(N)))
    for i,h in enumerate(near):d=np.array([1/(q[2]+3e-3)**2 for q in h]);d/=d.sum();w[i]=d@SW[[q[1] for q in h]]
    if not WOLF:return w,None
    sd=lips(P,T);K=[]
    for m in(~JT,JT):q=np.nonzero(m&(sv[:,2]>.74))[0];t=kdtree.KDTree(len(q));[t.insert(V(sv[i]),int(i)) for i in q];t.balance();K.append(t)
    # every point near the mouth belongs to one jaw: the edge says which, its neighbours follow it, the rest go by the sculpt; a point held by both would be drawn out into a string
    # every point before the corner of the mouth belongs to one jaw: there the two are separate pieces of the net; a point held by both would be drawn out into a string
    c=jaws(P,T,np.array([JT[h[0][1]] for h in near]));sd=np.where((sd!=0)&(c!=0),c,sd)
    for i in np.nonzero((c!=0)|(sd!=0))[0]:
        h=K[int((c[i] or sd[i])>0)].find_n(V(P[i]),5);d=np.array([1/(x[2]+3e-3)**2 for x in h]);d/=d.sum();w[i]=d@SW[[x[1] for x in h]]
    return w,sd
w,LIP=hold(v,lv.reshape(-1,3))
if WOLF:say('lower lip',int((LIP>0).sum()),'upper',int((LIP<0).sum()))
if k=='robin':   # his wing lies so close to the side that the nearest skin is the body's: what belongs to a wing feather goes with the wing, a little less near the shoulder
    wp=[toG(rings(o).mean(2).reshape(-1,3)) for o in furs if o.name.startswith('fur_long_q')];wp=np.concatenate(wp);wk=kdtree.KDTree(len(wp));[wk.insert(V(p),i) for i,p in enumerate(wp)];wk.balance();wd_=np.array([wk.find(V(p))[2] for p in v]);at_=D['at'][N.index('w0L')];wi=ss(.0135,.0070,wd_)*ss(.002,.014,np.linalg.norm(np.c_[abs(v[:,0])-abs(at_[0]),v[:,1:]-at_[1:]],axis=1))*(pt==1)
    WB=np.zeros_like(w);WB[np.arange(n),np.where(v[:,0]<0,N.index('w0L'),N.index('w0R'))]=1;w=w*(1-wi[:,None])+WB*wi[:,None];say('wing points',int((wi>.5).sum()))
HI=[N.index(q) for q in N if q in('head','jaw') or q.startswith('ear')];JI=N.index('head')
for i in np.nonzero(pt==4)[0]:w[i]=0;w[i,JI]=1
hdv=w[:,HI].sum(1);sc_=np.where(pt==4,2.4,1+.75*(hdv>.5));isl=np.repeat(reg,3);_,iv=np.unique(isl,return_inverse=True);iv=iv.ravel();cnt=np.bincount(iv);cx=np.c_[np.bincount(iv,uv[:,0]),np.bincount(iv,uv[:,1])]/cnt[:,None];sm=np.bincount(iv,sc_[lv])/cnt;uv=cx[iv]+(uv-cx[iv])*sm[iv][:,None];me.uv_layers[0].data.foreach_set('uv',uv.ravel());say('islands',len(cnt))
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.pack_islands(margin=.0018,rotate=True,scale=True,shape_method='CONCAVE');bpy.ops.object.mode_set(mode='OBJECT');me=L.data;uv=np.zeros(nl*2);me.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,2);q=uv.reshape(-1,3,2);say('used',abs(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])).sum().round(3)/2)
# --- paint
p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.get_devices();[setattr(d,'use',True) for d in p.devices];sc.render.engine='CYCLES';sc.cycles.device='GPU';sc.cycles.use_denoising=False
# above some six million points the graphics chip gives up and paints black: a very hairy beast loses some of its short hairs
def thin(o,keep):
    """leave only some of the hairs of a coat, chosen at random: rings of four points, the same number in every hair"""
    od=o.data;r=round(len(od.vertices)/(len(od.vertices)-len(od.polygons)));q=4*r;f=4*(r-1);n0=len(od.vertices)//q;n1=max(1000,int(n0*keep));kp=np.sort(np.random.RandomState(1).permutation(n0)[:n1]);n1=len(kp);at=od.color_attributes['Col']
    co=np.zeros(n0*q*3,np.float32);od.vertices.foreach_get('co',co);lp=np.zeros(len(od.loops),np.int32);od.loops.foreach_get('vertex_index',lp);lp=lp.reshape(n0,-1);cl=np.zeros(len(at.data)*4,np.float32);at.data.foreach_get('color',cl);cl=cl.reshape(n0,-1)
    nw=bpy.data.meshes.new('thin');nw.vertices.add(n1*q);nw.loops.add(n1*f*4);nw.polygons.add(n1*f);nw.vertices.foreach_set('co',co.reshape(n0,-1)[kp].ravel());nw.loops.foreach_set('vertex_index',(lp[kp]-kp[:,None]*q+np.arange(n1)[:,None]*q).ravel().astype(np.int32));nw.polygons.foreach_set('loop_start',np.arange(n1*f,dtype=np.int32)*4);nw.polygons.foreach_set('use_smooth',np.ones(n1*f,bool))
    nc=nw.color_attributes.new('Col',at.data_type,at.domain);nc.data.foreach_set('color',cl[kp].ravel());nw.color_attributes.active_color=nc;[nw.materials.append(m) for m in od.materials];nw.update(calc_edges=True);o.data=nw;bpy.data.meshes.remove(od);say('hairs thinned',o.name,n0,n1)
def hairy(o):v,p=len(o.data.vertices),len(o.data.polygons);r=v/max(1,v-p);return o.type=='MESH' and o.name.startswith('fur_') and v>p and abs(r-round(r))<1e-6 and 4<=round(r)<=12 and v%(4*round(r))==0 and len(o.data.loops)==4*p
tot_=sum(len(o.data.vertices) for o in bpy.data.objects if o.type=='MESH')
if tot_>5.9e6:
    hs=[o for o in bpy.data.objects if hairy(o) and not o.name.startswith(('fur_long_q','fur_long_tail'))];st=[o for o in hs if not o.name.startswith('fur_long')];c_=lambda l:sum(len(o.data.vertices) for o in l);kp_=1-(tot_-5.7e6)/max(1,c_(st))
    if kp_<.4:st=hs;kp_=1-(tot_-5.7e6)/c_(hs)   # the short hair alone is not enough
    say('points',tot_,'kept',round(kp_,2));[thin(o,kp_) for o in st]
H={0:[],4:[]}
for o in list(bpy.data.objects):
    if o.type=='LIGHT':bpy.data.objects.remove(o)
    elif o.type=='MESH' and o!=L:
        if o.name.startswith('bg') or o.name.startswith('L_'):bpy.data.objects.remove(o)
        else:H[4 if o.name.startswith('eye') else 0].append(o)
em=bpy.data.materials.new('em');em.use_nodes=True;nn=em.node_tree.nodes;nn.clear();a=nn.new('ShaderNodeVertexColor');a.layer_name='Col';e_=nn.new('ShaderNodeEmission');ou=nn.new('ShaderNodeOutputMaterial');em.node_tree.links.new(a.outputs[0],e_.inputs[0]);em.node_tree.links.new(e_.outputs[0],ou.inputs[0])
for l in H.values():
    for o in l:o.data.materials.clear();o.data.materials.append(em)
G={}
for g,ids in((0,(0,)),(4,(4,))):
    if not H[g]:continue
    bpy.ops.object.select_all(action='DESELECT');[o.select_set(True) for o in H[g]];bpy.context.view_layer.objects.active=H[g][0]
    if len(H[g])>1:bpy.ops.object.join()
    H[g]=bpy.context.view_layer.objects.active
    for i in ids:
        if not ((pt==4) if i==4 else (pt!=4)).any():continue
        o=L.copy();o.data=me.copy();sc.collection.objects.link(o);bm=bmesh.new();bm.from_mesh(o.data);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[x for x in bm.verts if (pt[x.index]==4)!=(i==4)],context='VERTS');bm.to_mesh(o.data);bm.free()
        cg=o.copy();cg.data=o.data.copy();sc.collection.objects.link(cg);ptc=pt[pt!=4] if i==0 else pt[pt==4];co=np.zeros(len(ptc)*3);cg.data.vertices.foreach_get('co',co);no=np.zeros(len(ptc)*3);cg.data.vertices.foreach_get('normal',no);f0=min(1,float(np.ptp(sv,0).max())/2);cg.data.vertices.foreach_set('co',co+no*np.repeat(np.where(ptc==0,.011 if FURRED else .007,np.where(ptc==1,.020,.003)),3)*f0);cg.data.update();cg.name='cage'+str(i);G[i]=(o,g,cg)
IM={q:bpy.data.images.new(q,S,S,float_buffer=True,is_data=True) for q in('col','nor','ao','m')};[(i.pixels.foreach_set(np.zeros(S*S*4,np.float32)),i.update(),i.pack()) for i in IM.values()]
bk=bpy.data.materials.new('bake');bk.use_nodes=True;tn=bk.node_tree.nodes.new('ShaderNodeTexImage');bk.node_tree.nodes.active=tn;every=[o for o in bpy.data.objects if o.type=='MESH']
sc.render.use_persistent_data=True
def bake(im,ty,o,h=None,cg=None,mr=.03,smp=4,**kw):
    for x in every:x.hide_render=x not in(o,h)
    tn.image=IM[im];sc.cycles.samples=smp;bpy.ops.object.select_all(action='DESELECT')
    if h:h.select_set(True)
    o.select_set(True);bpy.context.view_layer.objects.active=o;kw.update(dict(use_selected_to_active=True,use_cage=True,cage_object=cg.name,max_ray_distance=mr) if h else {});bpy.ops.object.bake(type=ty,margin=0,use_clear=False,**kw)
R_=float(np.ptp(sv,0).max());L.data.materials.clear();L.data.materials.append(bk);f_=min(1,R_/2)
for i,(o,g,cg) in G.items():
    o.data.materials.clear();o.data.materials.append(bk);mr={0:.055*f_,4:.010*f_}[i];bake('col','EMIT',o,H[g],cg,mr);say('colour');bake('nor','NORMAL',o,H[g],cg,mr,normal_space='TANGENT');say('painted',i)
sc.world=sc.world or bpy.data.worlds.new('w');sc.world.light_settings.distance=.25*f_;bake('ao','AO',L,smp=24);e2=bk.node_tree.nodes.new('ShaderNodeEmission');bk.node_tree.links.new(e2.outputs[0],next(x for x in bk.node_tree.nodes if x.type=='OUTPUT_MATERIAL').inputs[0]);bk.node_tree.nodes.active=tn;bake('m','EMIT',L,smp=1);say('shade')
# where each dot is, and what it is made of
import beastskin
TG=D['tag'].astype(str);n_=len(me.vertices);ov=np.array([ks.find(V(p))[1] for p in toG(arr(me))]);sw_=np.zeros(n_,int);me.attributes['sewn'].data.foreach_get('value',sw_);fu_=np.where(np.isin(TG[ov],['claw','horn','tusk','hoof','nose','inear','belt','cloth','buckle']),0,ss(.0018,.0034,ln[ov]) if not SCALED else 0.);pa=np.zeros(n_,int);me.attributes['part'].data.foreach_get('value',pa);fu_=np.where(pa==1,1,fu_)*(sw_==0)
tg=np.c_[fu_,np.maximum(sw_,np.isin(TG[ov],['belt','cloth'])),np.isin(TG[ov],['claw','horn','tusk','hoof'])*(sw_==0),np.ones(n_)].astype(np.float32);c_=me.color_attributes.new('tg','FLOAT_COLOR','POINT');c_.data.foreach_set('color',tg.ravel())
nt=bk.node_tree;ge=nt.nodes.new('ShaderNodeNewGeometry');ma=nt.nodes.new('ShaderNodeVectorMath');ma.operation='MULTIPLY_ADD';ma.inputs[1].default_value=(.05,)*3;ma.inputs[2].default_value=(.5,)*3;nt.links.new(ge.outputs['Position'],ma.inputs[0]);vc=nt.nodes.new('ShaderNodeVertexColor');vc.layer_name='tg'
for q,so_ in(('pos',ma.outputs[0]),('tg',vc.outputs[0])):
    i=IM[q]=bpy.data.images.new(q,S,S,float_buffer=True,is_data=True);i.pixels.foreach_set(np.zeros(S*S*4,np.float32));i.update();i.pack();nt.links.new(so_,e2.inputs[0]);nt.nodes.active=tn;bake(q,'EMIT',L,smp=1)
if WOLF:   # seen from outside only the lit tips of the long hair are caught; in the full coat half of what one sees is the shade between them
    vg=toG(arr(me));ng=toG(arr(me,'normal'));x_,y_,z_=vg.T;nk=ss(.24,.34,z_)*(1-ss(.55,.63,z_))*ss(.60,.68,y_);bd=(1-ss(.22,.34,z_))*ss(.56,.66,y_)*ss(-.42,-.25,z_)
    dk=(1-.31*nk*(1-.35*ss(-.2,-.8,ng[:,1])))*(1-.16*nk*ss(.35,.85,ng[:,1]))*(1-.14*bd);c_=me.color_attributes.new('dk','FLOAT_COLOR','POINT');c_.data.foreach_set('color',np.c_[dk,dk,dk,np.ones(n_)].astype(np.float32).ravel());vc.layer_name='dk';i=IM['dk']=bpy.data.images.new('dk',S,S,float_buffer=True,is_data=True);i.pixels.foreach_set(np.zeros(S*S*4,np.float32));i.update();i.pack();nt.links.new(vc.outputs[0],e2.inputs[0]);nt.nodes.active=tn;bake('dk','EMIT',L,smp=1)
say('places')
P_={}
for q,i in IM.items():b=np.zeros(S*S*4,np.float32);i.pixels.foreach_get(b);P_[q]=b.reshape(S,S,4)
mk=P_['m'][...,0]>.5;
if P_['nor'][mk][:,:2].std()<.004 or P_['col'][mk][:,:3].std()<.002:say('Error: the pictures came out blank');sys.stdout.flush();os._exit(3)
hit=mk&(P_['nor'][...,:3].sum(2)>.05);say('covered',mk.mean().round(3),'missed',((mk&~hit).sum()/mk.sum()).round(4));full=np.concatenate([P_['col'][...,:3],P_['ao'][...,:1],P_['nor'][...,:2],np.zeros((S,S,1),np.float32),np.full((S,S,1),.72,np.float32)],2)
c0_=full[...,:3].copy()
beastskin.work(full,mk,(P_['pos'][...,:3]-.5)*20,P_['tg'][...,:3],SCALED,float(np.ptp(sv,0).max()),k=='skeleton',{'frog':.45,'toad':1.}.get(k,0));say('hide')
full[mk&~hit,4:6]=.5
if k in 'crow raven rook robin wren nightingale lark pigeon wood_pigeon buzzard hawk owl gull cormorant mallard goose swan heron partridge pheasant vulture golden_eagle ptarmigan red_grouse bustard curlew crane parrot hen'.split():   # feathers let light through: no black under their edges, and no edge as steep as a wall
    full[...,3]=.52+.48*full[...,3];d_=full[...,4:6]*2-1;l_=np.linalg.norm(d_,axis=2,keepdims=True)+1e-6;full[...,4:6]=.5+.5*d_*(.5*np.tanh(l_/.5)/l_)
if FURRED:z_=mk&hit&(P_['tg'][...,0]>.3);full[z_,:3]=c0_[z_]*.85+full[z_,:3]*.15;full[z_,4:6]=.5+.45*(full[z_,4:6]-.5);full[z_,3]=.35+.65*full[z_,3]
if WOLF:
    full[...,:3]*=np.where(mk&hit,P_['dk'][...,0],1.)[...,None]
    # single white hairs of the neck lie on the coat under the strips as flecks: there it takes the mean of what is round it
    def box(A,r_):
        for ax in(0,1):c=np.cumsum(np.concatenate([np.zeros_like(A[:1]) if ax==0 else np.zeros_like(A[:,:1]),A],ax,dtype=np.float64),ax);n_=A.shape[ax];i=np.arange(n_);a,b=np.clip(i-r_,0,n_),np.clip(i+r_+1,0,n_);A=(c[b]-c[a] if ax==0 else c[:,b]-c[:,a]).astype(np.float32)
        return A
    o_=(mk&hit).astype(np.float32)[...,None];f_=np.minimum(1,ss(.03,.16,1-P_['dk'][...,0]))*.75*o_[...,0];full[...,:3]+=(box(full[...,:3]*o_,9)/np.maximum(box(o_,9),1e-3)-full[...,:3])*f_[...,None]
if WOLF:   # the dark tips of the guard hairs lie together in short strokes along the lie of mane and back: drawn into a grid of 3 mm, from which coat and strips both take them
    rs_=np.random.RandomState(21);cs_=np.concatenate([c for q,c in HAIRS if q.startswith('fur_long')]);a_=cs_[:,0];cs_=cs_[rs_.permutation(np.nonzero((a_[:,1]>.50)&(a_[:,2]>-.62)&(a_[:,2]<.66))[0])];tk_=[]
    for c in cs_:   # none nearer to another than a finger's breadth
        m_=c[len(c)//2];d_=.011+.016*rs_.rand()**1.5;
        if all((m_-t)@(m_-t)>d_*d_ for t in tk_ if abs(m_[2]-t[2])<d_):tk_.append(m_);globals().setdefault('ST_',[]).append(c)
        if len(tk_)>=2600:break
    STEP_=.003;lo_g=np.array([-.32,.20,-1.0]);dm_=(np.array([.64,1.0,1.9])/STEP_).astype(int);GR=np.zeros(dm_,np.float32);ST_=np.array(ST_);p_=np.array([[np.interp(np.linspace(a,b,26),np.linspace(0,1,ST_.shape[1]),c[:,i]) for i in range(3)] for c,a,b in zip(ST_,rs_.rand(len(ST_))*.35,1-rs_.rand(len(ST_))*.35)]).transpose(0,2,1);bk_=p_[:,13,2]<.22;md_=p_[bk_].mean(1,keepdims=True);p_[bk_]=md_+(p_[bk_]-md_)*2.3;sd_=np.cross(np.gradient(p_,axis=1),[0,1,0.01]);sd_/=np.linalg.norm(sd_,axis=2,keepdims=True)+1e-9
    q_=p_[:,13];wd_=(.0008+.0028*rs_.rand(len(ST_))**1.5)*np.where(q_[:,2]<.22,.72,1.);st_=(.18+.82*rs_.rand(len(ST_))**1.4)*np.clip(.62+.30*np.sin(q_[:,2]*31+q_[:,1]*17+q_[:,0]*23)+.28*np.sin(q_[:,2]*13.3-q_[:,1]*29+1)+.2*np.sin(q_[:,0]*41+q_[:,2]*47),.10,1.1)*np.where(q_[:,2]<.22,.95,1.12)
    for o_ in np.linspace(-1,1,7):   # as broad as a pencil in the middle, pointed at both ends
        t_=np.linspace(0,1,26);g_=p_+sd_*(o_*wd_[:,None]*np.sin(np.pi*np.clip(t_*1.02,0,1))[None]**.7)[...,None];i_=np.clip(((g_-lo_g)/STEP_).astype(int),1,dm_-2);np.maximum.at(GR,tuple(i_.reshape(-1,3).T),np.repeat(st_,26).astype(np.float32))
    for ax in range(3):GR=np.maximum(GR,.6*np.maximum(np.roll(GR,1,ax),np.roll(GR,-1,ax)))   # the skin lies a little under the hair
    for ax in range(3):GR=.5*GR+.25*np.roll(GR,1,ax)+.25*np.roll(GR,-1,ax)
    def strokes(p,lum):
        i=np.clip(((p-lo_g)/STEP_).astype(int),0,dm_-1);z=ss(.50,.60,p[...,1])*ss(-.66,-.56,p[...,2])*(1-ss(.60,.68,p[...,2]))*(1-ss(.20,.33,lum));return np.clip(GR[i[...,0],i[...,1],i[...,2]]*1.5,0,1),z
    pg_=toG((P_['pos'][...,:3]-.5)*20);lm_=full[...,:3]@np.array([.3,.6,.1]);g_,z_=strokes(pg_,lm_);o_=mk&hit&(z_>.3);MGs_=float(g_[o_].mean());DKs_=.62;full[...,:3]*=np.where(mk&hit,1+z_*((1-DKs_*g_)/(1-DKs_*MGs_)-1),1)[...,None];say('dark strokes spread',float((g_[o_]*DKs_).std()/(1-DKs_*MGs_)),'back',float((g_[o_&(pg_[...,2]<.2)]*DKs_).std()));say('dark strokes',len(ST_),'over',round(MGs_,3),'of mane and back')
    # the same strokes down the front of the neck and the chest, as far as the forelegs: drawn apart, so that mane and back stay as they are
    r2_=np.random.RandomState(22);cr_=np.concatenate([c for q,c in HAIRS if q.startswith('fur_long')]);a_=cr_[:,0];cr_=cr_[r2_.permutation(np.nonzero((a_[:,1]>.38)&(a_[:,1]<.76)&(a_[:,2]>.14)&(a_[:,2]<.84))[0])];tk_=[];S2_=[]
    for c in cr_:
        m_=c[len(c)//2];d_=.040+.018*r2_.rand()**1.5
        if all((m_-t)@(m_-t)>d_*d_ for t in tk_ if abs(m_[2]-t[2])<d_):tk_.append(m_);S2_.append(c)
        if len(tk_)>=2200:break
    S2_=np.array(S2_);G2=np.zeros(dm_,np.float32);kf_=kdtree.KDTree(len(cr_));[kf_.insert(V(c[len(c)//2]),i) for i,c in enumerate(cr_)];kf_.balance();fd_=cr_[:,-1]-cr_[:,0];fd_/=np.linalg.norm(fd_,axis=1)[:,None]+1e-9;ps_=S2_[:,S2_.shape[1]//2].copy();tr_=[ps_.copy()];ln_=r2_.uniform(.080,.110,len(S2_))/25
    for st in range(25):   # from tuft to tuft along the lie of the hair
        nb_=[[q[1] for q in kf_.find_n(V(p),5)] for p in ps_];d_=np.array([fd_[q].mean(0) for q in nb_]);at_=np.array([cr_[q][:,cr_.shape[1]//2].mean(0) for q in nb_]);ps_=ps_+d_*ln_[:,None];ps_=ps_+.25*((at_-ps_)-d_*((at_-ps_)*d_).sum(1)[:,None]);tr_.append(ps_.copy())
    p2_=np.array(tr_).transpose(1,0,2);sd_=np.cross(np.gradient(p2_,axis=1),p2_-np.array([0,.55,.30]));sd_/=np.linalg.norm(sd_,axis=2,keepdims=True)+1e-9
    w2_=.0085+.0050*r2_.rand(len(S2_));t2_=.72+.28*r2_.rand(len(S2_))
    for o_ in np.linspace(-1,1,17):
        t_=np.linspace(0,1,26);g_=p2_+sd_*(o_*w2_[:,None]*np.sin(np.pi*np.clip(t_*1.02,0,1))[None]**.7)[...,None];i_=np.clip(((g_-lo_g)/STEP_).astype(int),1,dm_-2);np.maximum.at(G2,tuple(i_.reshape(-1,3).T),np.repeat(t2_,26).astype(np.float32))
    for ax in range(3):G2=np.maximum(G2,.6*np.maximum(np.roll(G2,1,ax),np.roll(G2,-1,ax)))
    for ax in range(3):G2=.5*G2+.25*np.roll(G2,1,ax)+.25*np.roll(G2,-1,ax)
    def chest_(p,lum,z1):
        i=np.clip(((p-lo_g)/STEP_).astype(int),0,dm_-1);return np.clip(G2[i[...,0],i[...,1],i[...,2]]*1.5,0,1),ss(.47,.55,p[...,1])*ss(.16,.24,p[...,2])*(1-ss(.72,.82,p[...,2]))*(1-ss(.74,.80,p[...,1]))*(1-ss(.60,.74,lum))*(1-z1)
    g2_,zr_=chest_(pg_,lm_,z_);o_=mk&hit&(zr_>.3);MR_=float(g2_[o_].mean());full[...,:3]*=np.where(mk&hit,(1+zr_*(1.06*(1-.72*g2_)/(1-.72*MR_)-1))*(1-.09*ss(.82,.87,pg_[...,1])*ss(.45,.55,pg_[...,2])*(1-ss(.50,.66,lm_))),1)[...,None];say('ruff',len(S2_),'strokes, over',round(MR_,3),'spread',float((g2_[o_]*DKs_).std()/(1-DKs_*MR_)),'paleness there',np.percentile(lm_[mk&hit&(pg_[...,1]>.44)&(pg_[...,1]<.55)&(pg_[...,2]>.25)&(pg_[...,2]<.55)],[10,50,90]).round(3))
if k=='robin':   # round the eye the short down lies as flat as the plumage beside it, or its steep edge stays dark in every light
    q_=(P_['pos'][...,:3]-.5)*20;q_[...,0]=abs(q_[...,0]);r__=np.min([np.linalg.norm(q_-toB(np.array(e['c'])),axis=2)/e['R'] for e in eyes],0);z_=mk&hit&(P_['tg'][...,0]<=.5)&(r__<3.6)&(r__>1.12);full[z_,4:6]=.5+.30*(full[z_,4:6]-.5);full[z_,3]=.80+.20*full[z_,3];say('round the eye',int(z_.sum()))
    import birdpaint;so_=mk&hit&(P_['tg'][...,0]>.5);full[...,:3],b_,c_=birdpaint.bird(full[...,:3],so_);N0=full[...,4:6].copy();w_=so_.astype(np.float32)[...,None];full[...,4:6]=np.where(so_[...,None],.5+1.7*(birdpaint.blur(N0*w_,2)/(birdpaint.blur(w_,2)+1e-4)-.5),N0);full[...,3:4]=np.where(so_[...,None],.72+.28*birdpaint.blur(full[...,3:4]*w_,3)/(birdpaint.blur(w_,3)+1e-4),full[...,3:4]);say('plumage',so_.mean().round(3),'specks filled',int(b_),'orange',int(c_))
def grow(A,ok,nn_):
    ok=ok.copy()
    for _ in range(nn_):
        if ok.all():break
        t=np.zeros_like(A);q=np.zeros(ok.shape,np.float32)
        for dy,dx in((0,1),(0,-1),(1,0),(-1,0)):r=np.roll(ok,(dy,dx),(0,1));t+=np.roll(A,(dy,dx),(0,1))*r[...,None];q+=r
        z_=~ok&(q>0);A[z_]=t[z_]/q[z_][:,None];ok|=z_
    return A
ao=full[...,3].copy();full=grow(full,hit,22);full[...,3]=np.where(mk,ao,full[...,3]);srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-6,1)**(1/2.4)-.055)
r_=S//SZ;full=full.reshape(SZ,r_,SZ,r_,8).mean((1,3))
def fill(A,ok):
    if ok.all() or A.shape[0]<=2:return A
    n_=A.shape[0]//2;o=ok.astype(np.float32);w=o.reshape(n_,2,n_,2).sum((1,3));B=(A*o[...,None]).reshape(n_,2,n_,2,-1).sum((1,3))/np.maximum(w,1)[...,None];B=fill(B,w>0);U=B.repeat(2,0).repeat(2,1);return np.where(ok[...,None],A,U)
okp=grow(mk[...,None].astype(np.float32),mk,20)[...,0]>.5
if FURRED:   # white fur is never as bright as paper: the sun would make a patch of it
    l_=full[...,:3]@np.array([.3,.6,.1],np.float32);full[...,:3]*=(np.where(l_>.30,.30+.20*(1-np.exp(-np.maximum(l_-.30,0)/.20)),l_)/np.maximum(l_,1e-5))[...,None]
full=fill(full,(okp[::r_,::r_] if r_==1 else okp.reshape(SZ,r_,SZ,r_).all((1,3))))
# where one part sinks into another its shade is black, and that black would show as a line along the join: the seen shade goes on into it
sh=full[...,3:4].copy();full[...,3:4]=np.maximum(fill(grow(sh,sh[...,0]>=.42,12),grow(sh.copy(),sh[...,0]>=.42,12)[...,0]>=.42),.42)
# a small empty square for the eyelids: their colour, dark at the edge
LQ=None;LC=np.array([.2,.2,.2])
if eyes:
    q0=np.c_[abs(v[:,0]),v[:,1:]]-eyes[0]['c'];r0=np.linalg.norm(q0,axis=1)/eyes[0]['R'];up=(q0@eyes[0]['u'])>0;px=np.clip((uv*SZ).astype(int),0,SZ-1);ring=(pt[lv]<4)&up[lv]&(r0[lv]>1.2)&(r0[lv]<1.9)
    if ring.any():LC=np.median(full[px[ring,1],px[ring,0],:3],0)
    mm=mk.reshape(SZ,r_,SZ,r_).any((1,3));I_=np.zeros((SZ+1,SZ+1),int);I_[1:,1:]=np.cumsum(np.cumsum(mm,0),1)
    for sz in(40,28,20,14,10):
        E_=I_[sz:,sz:]-I_[:-sz,sz:]-I_[sz:,:-sz]+I_[:-sz,:-sz];w0=np.argwhere(E_==0)
        if len(w0):LQ=(int(w0[len(w0)//2][0]),int(w0[len(w0)//2][1]),sz);break
    if LQ:
        y0,x0,sz=LQ;t=(np.arange(sz)+.5)/sz;full[y0:y0+sz,x0:x0+sz,:3]=LC*(.95-.75*ss(.30,.12,t))[:,None,None]*np.ones((sz,sz,1));full[y0:y0+sz,x0:x0+sz,3:8]=[1,.5,.5,0,.72]
    say('lid patch',LQ,LC.round(2))
def png(name,A):
    im=bpy.data.images.new(name,SZ,SZ,alpha=True,is_data=True);im.alpha_mode='CHANNEL_PACKED';im.pixels.foreach_set(np.clip(A,0,1).astype(np.float32).ravel());im.filepath_raw=UN+'Textures/'+name+'.png';im.file_format='PNG';im.save()
# --- the living eye: how each point goes when it blinks and looks aside
bl=np.zeros((n,3));lk=bl.copy();face=pt==4;Q=np.c_[abs(v[:,0]),v[:,1:]];sg=np.where(v[:,0]<0,-1,1)[:,None]*[1,0,0]+[0,1,1]
for e in eyes:
    q=Q-e['c'];r=np.linalg.norm(q,axis=1);R=e['R'];x,y,z=q@e['x'],q@e['u'],q@e['f'];az=np.arctan2(x,z);el=np.arcsin(np.clip(y/(r+1e-9),-1,1));t=np.clip(1-(az/e['wide'])**2,0,1)**.62;u=e['open'][0]*t;l=e['open'][1]*t
    m=(pt!=4)&(r<R*2.1);face|=m;m=m&(z>0)&(el>u-.16)&(abs(az)<e['wide']*1.2);fall=m*(1-ss(0,.75,el-u))*(1-ss(1.45,2.05,r/R))*(.10 if LQ else 1);e2=el-fall*(u-l)*.95;r2=np.where(fall>0,np.maximum(r,R*1.07),r);nq=(e['x']*(np.cos(e2)*np.sin(az))[:,None]+e['u']*np.sin(e2)[:,None]+e['f']*(np.cos(e2)*np.cos(az))[:,None])*r2[:,None];bl+=np.where((fall>1e-3)[:,None],(nq-q)*sg,0)
    m=(pt==4)&(r<R*1.3);a=.22;c_,s_=math.cos(a),math.sin(a)
    P0=v-e['c']*sg;RY=np.array([[c_,0,s_],[0,1,0],[-s_,0,c_]]);lk+=np.where(m[:,None],P0@RY.T-P0,0)
# lids of their own: folded away under the brow while the eye is open, sliding down over it when it shuts
if LQ:
    y0,x0,sz=LQ;NA,NR=13,7
    for e in eyes:
        az=np.linspace(-1,1,NA)*e['wide']*1.04;t=np.clip(1-(az/(e['wide']*1.06))**2,0,1)**.62;u=e['open'][0]*t;l=e['open'][1]*t;g_=np.linspace(0,1,NR)[:,None]
        d=lambda el,rr:(e['x']*(np.cos(el)*np.sin(az))[...,None]+e['u']*np.sin(el)[...,None]+e['f']*(np.cos(el)*np.cos(az))[...,None])*e['R']*rr
        op=d((u+.34)*(1-g_)+(u+.05)*g_,1.012);cl=d((u+.16)*(1-g_)+(l-.05)*g_,1.045);nn_=cl/np.linalg.norm(cl,axis=2,keepdims=True);uu=np.stack([(x0+2+(sz-4)*np.tile(np.linspace(0,1,NA),(NR,1)))/SZ,(y0+1.5+(sz-3)*(1-np.tile(g_,(1,NA))))/SZ],-1)
        i=np.arange(NA*NR).reshape(NR,NA);T=np.concatenate([np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:]],-1).reshape(-1,3),np.stack([i[:-1,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,3)])
        for sg_ in(-1,1):
            f=[sg_,1,1];O=(op+e['c'])*f;C=(cl+e['c'])*f;M=nn_*f;O=O.reshape(-1,3);C=C.reshape(-1,3);M=M.reshape(-1,3);q=T.copy();a=np.cross(C[q[:,1]]-C[q[:,0]],C[q[:,2]]-C[q[:,0]]);want=1 if ((np.cross(v[lv[1::3]]-v[lv[::3]],v[lv[2::3]]-v[lv[::3]])*nr[lv[::3]]).sum(1)>0).mean()>.5 else -1
            if ((a*M[q[:,0]]).sum(1)>0).mean()>.5 and want<0 or ((a*M[q[:,0]]).sum(1)>0).mean()<.5 and want>0:q=q[:,[0,2,1]]
            b=len(v);k_=len(O);v=np.r_[v,O];nr=np.r_[nr,M];pt=np.r_[pt,np.full(k_,2)];face=np.r_[face,np.ones(k_,bool)];bl=np.r_[bl,C-O];lk=np.r_[lk,np.zeros((k_,3))];ww=np.zeros((k_,len(N)));ww[:,JI]=1;w=np.r_[w,ww];lv=np.r_[lv,(q+b).ravel()];uv=np.r_[uv,uu.reshape(-1,2)[q.ravel()]]
    nl=len(lv);n=len(v)
MQ=None
if WOLF:   # the inside of the mouth: palate, floor, throat, tongue and teeth, with a small strip of the picture for their colours
    mm=mk.reshape(SZ,r_,SZ,r_).any((1,3));mm[LQ[0]:LQ[0]+LQ[2],LQ[1]:LQ[1]+LQ[2]]=True;I_=np.zeros((SZ+1,SZ+1),int);I_[1:,1:]=np.cumsum(np.cumsum(mm,0),1)
    for sz in(40,32,24,18,14):
        E_=I_[sz:,sz:]-I_[:-sz,sz:]-I_[sz:,:-sz]+I_[:-sz,:-sz];w0=np.argwhere(E_==0)
        if len(w0):MQ=(int(w0[len(w0)//2][0]),int(w0[len(w0)//2][1]),sz);break
    y0,x0,sz=MQ;tx=(np.arange(sz)+.5)/sz;CL=np.array([[.007,.0032,.003],[.007,.0032,.003],[.17,.055,.050],[.17,.055,.050],[.33,.115,.105],[.33,.115,.105],[.72,.62,.42],[.72,.62,.42]]);XX=[0,.16,.30,.44,.56,.70,.82,1]
    full[y0:y0+sz,x0:x0+sz,:3]=np.stack([np.interp(tx,XX,CL[:,i]) for i in range(3)],1)[None];full[y0:y0+sz,x0:x0+sz,3:8]=[.45,.5,.5,0,.62];full[y0:y0+sz,x0:x0+sz,3]=np.interp(tx,XX,[.04,.04,.45,.45,.60,.60,.62,.62])[None];UC=lambda g:np.stack([(x0+sz*np.asarray(g,float))/SZ,np.full(np.shape(g),(y0+sz/2)/SZ)],-1);DARK,GUM,TONGUE,TOOTH=.08,.37,.63,.91
    MV=[];MN=[];MT=[];MG=[];MW=[]
    def put(P,Nn,T,g,J):b=sum(map(len,MV));MV.append(P);MN.append(Nn/(np.linalg.norm(Nn,axis=1)[:,None]+1e-9));MT.append(np.asarray(T)+b);MG.append(np.broadcast_to(np.asarray(g,float),(len(P),)).copy());MW.append(np.broadcast_to(np.asarray(J,float),(len(P),)).copy())
    lo_=lambda z:.5+.5*ss(LIPZ,LIPZ+.032,z);up_=lambda z:.5*(1-ss(LIPZ,LIPZ+.028,z));M_=30;CH={}
    for g in(1,-1):
        q=v[:len(LIP)][LIP==g];q=q[np.argsort(np.arctan2(q[:,0],q[:,2]-.80))];d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))];CH[g]=np.stack([np.interp(np.linspace(0,d[-1],M_),d,q[:,i]) for i in range(3)],1);say('lip',g,len(q),d[-1].round(3),q[0].round(3),q[len(q)//2].round(3),q[-1].round(3))
    HJ={}
    for g in(1,-1):
        q=np.nonzero(LIP==g)[0];qt=kdtree.KDTree(len(q));[qt.insert(V(v[i]),int(i)) for i in q];qt.balance();HJ[g]=np.array([w[qt.find(V(p))[1],N.index('jaw')] for p in CH[g]])
    # at the corners both begin at one point
    for e_ in(0,-1):c=(CH[1][e_]+CH[-1][e_])/2;CH[1][e_]=CH[-1][e_]=c;HJ[1][e_]=HJ[-1][e_]=(HJ[1][e_]+HJ[-1][e_])/2
    ts=np.array([0,.14,.45,1.]);ends={};RG={};JE={}
    for g in(1,-1):
        c=CH[g];C=np.c_[np.zeros(M_),c[:,1],np.clip(c[:,2],.768,.862)];P=c[:,None]+(C-c)[:,None]*ts[None,:,None];P[...,1]+=-g*(.0005 if g<0 else .0005)*(ts==0)+(.0095 if g<0 else -.0075)*np.sin(ts*np.pi/2)*(ts>0);P[:,3]=(P[:,3]+P[::-1,3])/2;J=HJ[g][:,None]*(1-ts)+(HJ[g]+HJ[g][::-1])[:,None]/2*ts;JE[g]=np.r_[J[0],J[-1][::-1][1:]];J=J.ravel();RG[g]=P.copy();Nn=np.stack([-P[...,0],c[:,None,1]+.002*g-P[...,1],.82-P[...,2]],-1)*[1,1,.25]
        i=np.arange(M_*4).reshape(M_,4);T=np.concatenate([np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:]],-1).reshape(-1,3),np.stack([i[:-1,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,3)]);deep=ss(.77,.82,c[:,2])[:,None];G_=DARK+(GUM-DARK)*np.array([0,.9,1,1])[None]*deep;put(P.reshape(-1,3),Nn.reshape(-1,3),T,G_.ravel(),J);ends[g]=np.r_[P[0],P[-1][::-1][1:]]
    e0,e1=ends[-1],ends[1];m=len(e0);i=np.arange(m);T=np.concatenate([np.c_[i[:-1],i[1:],i[1:]+m],np.c_[i[:-1],i[1:]+m,i[:-1]+m]]);put(np.r_[e0,e1],np.tile([0,0,1.],(2*m,1)),T,DARK,np.r_[JE[-1],JE[1]])
    yl=lambda z,g:np.interp(z,CH[g][M_//2:][::-1,2],CH[g][M_//2:][::-1,1])
    # the cheek inside: from one jaw to the other across the corner of the mouth, seen from both sides
    for side in(slice(0,6),slice(M_-6,M_)):
        a,b=RG[-1][side,1],RG[1][side,1];m=len(a);k_=np.arange(m) if side.start==0 else np.arange(m)[::-1];c=(a+b)/2;c[:,2]-=.012*k_/(m-1);i=np.arange(m-1);ja,jb=HJ[-1][side],HJ[1][side];T=np.concatenate([np.c_[i+o,i+1+o,i+1+m+o] for o in(0,m)]+[np.c_[i+o,i+1+m+o,i+m+o] for o in(0,m)])
        for g in(1,-1):put(np.r_[a,c,b],np.c_[-np.sign(np.r_[a,c,b][:,0]),np.zeros((3*m,2))]*g,T,DARK,np.r_[ja,(ja+jb)/2,jb])
    # the tongue
    zz=np.linspace(.772,.872,9);hw=np.interp(zz,[.772,.80,.84,.866,.872],[.0120,.0125,.0112,.0070,.0025]);uu=np.linspace(-1,1,7);P=np.stack([hw[:,None]*uu[None],yl(zz,1)[:,None]-.0060+.0052*np.sqrt(np.clip(1-uu**2,0,1))[None]-.0016*np.exp(-(uu/.18)**2)[None],np.repeat(zz[:,None],7,1)],-1);P[-1,:,1]-=.002;Nn=np.stack([np.tile(uu*.8,(9,1)),np.ones((9,7)),np.zeros((9,7))],-1);Nn[-1,:,2]=1;i=np.arange(63).reshape(9,7);T=np.concatenate([np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:]],-1).reshape(-1,3),np.stack([i[:-1,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,3)]);put(P.reshape(-1,3),Nn.reshape(-1,3),T,TONGUE,np.repeat(lo_(zz),7))
    # the teeth: small cones in two rows, the big ones in front
    for g,row in((-1,[(.0020,.0042,.0016),(.0056,.0044,.0017),(.0092,.0052,.0019),(.8690,.0096,.0029),(.8560,.0042,.0024),(.8460,.0052,.0029),(.8350,.0060,.0033),(.8230,.0078,.0042),(.8090,.0050,.0042)]),(1,[(.0018,.0036,.0014),(.0048,.0038,.0015),(.0078,.0042,.0016),(.8765,.0140,.0030),(.8620,.0038,.0022),(.8510,.0050,.0027),(.8400,.0058,.0031),(.8290,.0064,.0034),(.8150,.0078,.0042)])):
        c=CH[g][M_//2:]
        for a,hh,r in row:
            big=hh>.0100
            if a<.1:j=int(np.argmin(abs(c[:,0]-a-.001)));p=c[j].copy();p[0]=a;p[2]-=.0045 if g<0 else .0035
            else:j=int(np.argmin(abs(c[:,2]-a)+(c[:,0]<.006)));p=np.array([np.interp(a,c[::-1,2],c[::-1,0])-((.0062 if big else .0048) if g<0 else .0060),yl(a,g),a])
            for sg_ in(-1,1):
                ph=np.arange(6)/6*2*np.pi;P=[];Nn=[]
                for h_,rr in((-.004,1.),(hh*.5,.78 if not big else .70)):P.append(np.c_[p[0]+r*rr*.72*np.cos(ph),np.full(6,p[1]+g*h_),p[2]+r*rr*(1. if big or a<.1 else 1.35)*np.sin(ph)-(.0012 if big and h_>0 else 0)]);Nn.append(np.c_[np.cos(ph),np.full(6,g*.25),np.sin(ph)])
                P=np.r_[np.concatenate(P),[[p[0]-.0004,p[1]+g*hh,p[2]-(.0036 if big else 0)]]];Nn=np.r_[np.concatenate(Nn),[[0,g,0]]];P=P*[sg_,1,1];Nn=Nn*[sg_,1,1];T=[q for i in range(6) for q in((i,(i+1)%6,6+(i+1)%6),(i,6+(i+1)%6,6+i),(6+i,6+(i+1)%6,12))];put(P,Nn,T,TOOTH,(lo_ if g>0 else up_)(np.float64(p[2])));put(P[:6],np.tile([[0,-g,0.]],(6,1)),[(0,i,i+1) for i in range(1,5)],TOOTH,(lo_ if g>0 else up_)(np.float64(p[2])))
    PP_=np.concatenate(MV);NN_=np.concatenate(MN);q=np.concatenate(MT);kk=len(PP_);good=((np.cross(v[lv[1::3]]-v[lv[::3]],v[lv[2::3]]-v[lv[::3]])*nr[lv[::3]]).sum(1)>0).mean()>.5;mine=(np.cross(PP_[q[:,1]]-PP_[q[:,0]],PP_[q[:,2]]-PP_[q[:,0]])*NN_[q].sum(1)).sum(1)>0;q=np.where((mine!=good)[:,None],q[:,[0,2,1]],q);b=len(v);ww=np.zeros((kk,len(N)));J=np.concatenate(MW);ww[:,N.index('jaw')]=J;ww[:,JI]=1-J;INNER=(PP_,NN_,q,UC(np.concatenate(MG)),ww,sum(len(x) for x in MV[:7]))
    v=np.r_[v,PP_];nr=np.r_[nr,NN_];pt=np.r_[pt,np.full(kk,3)];face=np.r_[face,np.zeros(kk,bool)];bl=np.r_[bl,np.zeros((kk,3))];lk=np.r_[lk,np.zeros((kk,3))];w=np.r_[w,ww];lv=np.r_[lv,(q+b).ravel()];uv=np.r_[uv,INNER[3][q.ravel()]];nl=len(lv);n=len(v);say('inside of the mouth',len(q),'triangles, patch',MQ)
if LK is not None:
    K_,R_n=len(LK),5;row=np.array([0,2,4,6,8]);C=LK[:,row];ko=kdtree.KDTree(int((pt==1).sum()));ci=np.nonzero(pt==1)[0];[ko.insert(V(v[i]),int(i)) for i in ci];ko.balance();rt=np.array([[ko.find(V(p))[1] for p in q] for q in C[:,[0,2,4]]]);nn_=nr[rt[:,1]];D_=np.gradient(C,axis=1);D_/=np.linalg.norm(D_,axis=2,keepdims=True)+1e-9;sd=np.cross(D_,nn_[:,None]);sd/=np.linalg.norm(sd,axis=2,keepdims=True)+1e-9
    L_=np.linalg.norm(C[:,-1]-C[:,0],axis=1);wd=(np.clip(L_*.066,.0022,.0052)*rs.uniform(.7,1.25,K_))[:,None]*np.array([.55,1.,.85,.5,0]);lift=np.array([-.004,.0035,.0060,.0075,.0075]);C=C+nn_[:,None]*lift[None,:,None]
    P2=np.stack([C-sd*wd[...,None],C+sd*wd[...,None]],2)[:, :].reshape(K_,-1,3)[:,:9];N2=np.stack([nn_[:,None]*.9-sd*.35+D_*.15,nn_[:,None]*.9+sd*.35+D_*.15],2).reshape(K_,-1,3)[:,:9];N2/=np.linalg.norm(N2,axis=2,keepdims=True)
    fl_=np.full(n,-1);fl_[lv[::-1]]=np.arange(len(lv))[::-1];cu=uv[fl_[rt[np.arange(K_),rs.randint(1,3,K_)]]];T=np.array([(0,2,3),(0,3,1),(2,4,5),(2,5,3),(4,6,7),(4,7,5),(6,8,7)]);b=len(v);q=(T[None]+np.arange(K_)[:,None,None]*9).reshape(-1,3);PP_=P2.reshape(-1,3);NN_=N2.reshape(-1,3);good=((np.cross(v[lv[1::3]]-v[lv[::3]],v[lv[2::3]]-v[lv[::3]])*nr[lv[::3]]).sum(1)>0).mean()>.5;mine=(np.cross(PP_[q[:,1]]-PP_[q[:,0]],PP_[q[:,2]]-PP_[q[:,0]])*NN_[q[:,0]]).sum(1)>0;q=np.where((mine!=good)[:,None],q[:,[0,2,1]],q)
    kk=len(PP_);v=np.r_[v,PP_];nr=np.r_[nr,NN_];pt=np.r_[pt,np.full(kk,1)];face=np.r_[face,np.zeros(kk,bool)];bl=np.r_[bl,np.zeros((kk,3))];lk=np.r_[lk,np.zeros((kk,3))];w=np.r_[w,np.repeat(w[rt[:,0]],9,0)];lv=np.r_[lv,(q+b).ravel()];uv=np.r_[uv,np.repeat(cu,21,0)];nl=len(lv);n=len(v);say('locks',K_)
# --- write
png('beast_'+k+'_c',np.concatenate([srgb(full[...,:3]),full[...,3:4]],2));png('beast_'+k+'_n',full[...,4:8])
h=json.loads(gzip.open(UN+'Models/beast_'+k+'.bytes').read()[8:].split(b'\0')[0].decode('utf8','ignore') if 0 else open(HERO+'heads/'+k+'.json').read());data=bytearray();ME=[]
def add(a):
    at=len(data);data.extend(a.tobytes());data.extend(b'\0'*(-len(data)%4));return at
F=np.arange(nl).reshape(-1,3);fn=np.cross(v[lv[F[:,1]]]-v[lv[F[:,0]]],v[lv[F[:,2]]]-v[lv[F[:,0]]]);same=((fn*nr[lv[F]].mean(1)).sum(1)>0).mean();say('corners the way of the normal',same.round(3))
def mesh(name,F,P,Nn,lv,uv,w,pt,ds):
    if same<.5:F=F[:,[0,2,1]]
    key=np.c_[lv,(uv*32768).round().astype(int)];use,ix=np.unique(F,return_inverse=True);_,first,inv=np.unique(key[use],axis=0,return_index=True,return_inverse=True);c=use[first];ix=inv.ravel()[ix.ravel()].reshape(-1,3);vv=lv[c];m=len(c);top=np.argsort(-w[vv],1)[:,:4];tw=np.take_along_axis(w[vv],top,1);tw/=tw.sum(1,keepdims=True);tb=np.round(tw*255).astype(int);tb[:,0]+=255-tb.sum(1);pp=pt[vv]
    o=dict(name=name,n=m,i=int(ix.size),big=m>65535,skin=True,pos=add(P[vv].astype('<f4')),nor=add(np.c_[np.round(Nn[vv]*127),np.zeros(m)].astype(np.int8)),ch=[dict(k='uv',c=3,o=add(np.c_[uv[c],np.where(pp==4,4.3 if k in('skeleton','black_dog') else 4,6. if k in('wolf','robin') else 1.4)].astype('<f4')))])
    for q,d in ds:o['ch'].append(dict(k=q,c=3,o=add(d[vv].astype('<f4'))))
    o['si']=add(top.astype(np.uint8));o['sw']=add(tb.astype(np.uint8));o['idx']=add(ix.astype('<u4' if o['big'] else '<u2').ravel());ME.append(o);say(name,m,'points',len(ix),'triangles')
def strips():
    """the fur: every strip four points long and two wide, rooted in the under-coat, moving with the skin at its root and coloured like the coat under its middle"""
    C=np.concatenate([c for _,c in HAIRS])[:,[0,3,6,8]];sh=np.concatenate([np.full(len(c),q in('fur_short','fur_face')) for q,c in HAIRS]);rs=np.random.RandomState(8);K=len(C);L_=np.linalg.norm(np.diff(C,axis=1),axis=2).sum(1);ci=np.nonzero((pt[:n]!=4)&(pt[:n]!=3))[0];ko=kdtree.KDTree(len(ci));[ko.insert(V(v[i]),int(i)) for i in ci];ko.balance();rt=np.array([ko.find(V(p))[1] for p in C[:,0]]);md=np.array([ko.find(V(p))[1] for p in C[:,2]]);nn=nr[rt]*.5+nr[md]*.5;nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-9
    D=np.gradient(C,axis=1);D/=np.linalg.norm(D,axis=2,keepdims=True)+1e-9;S=np.cross(D,nn[:,None]);S/=np.linalg.norm(S,axis=2,keepdims=True)+1e-9;W=np.where(sh,np.clip(L_*.19,.0022,.0040),np.clip(L_*.15,.0042,.0085))*rs.uniform(.75,1.25,K);P=np.stack([C-S*(W[:,None]*[.8,1,.95,.7])[...,None],C+S*(W[:,None]*[.8,1,.95,.7])[...,None]],2)
    if WOLF:   # by the mouth each hair keeps to its own lip, and none reaches across
        cj=w[:,N.index('jaw')]>.45;jr=JT[[ks.find(V(p))[1] for p in C[:,0]]];jt=JT[[ks.find(V(p))[1] for p in C[:,3]]];nm=C[:,0,2]>LIPZ;ok=~(nm&(jr!=jt))
        for i in np.nonzero(nm&ok)[0]:
            for A,q in((rt,0),(md,2)):
                c=[int(t[1]) for t in ko.find_n(V(C[i,q]),24)];c=[t for t in c if cj[t]==jr[i]] or c;A[i]=c[0]
        P=P[ok];C=C[ok];sh=sh[ok];rt=rt[ok];md=md[ok];nn=nn[ok];D=D[ok];S=S[ok];W=W[ok];L_=L_[ok];K=len(C);say('hairs across the mouth left out',int((~ok).sum()))
        ruff=ss(.28,.36,C[:,0,2])*(1-ss(.50,.58,C[:,0,2]))*(1-sh)
    else:ruff=np.zeros(K)
    # no strip hides in the under-coat: from its first third on it lies clear of it
    for a,want in((1,.0012),(2,.0030),(3,.0036)):
        for i in range(K):
            j=ko.find(V(C[i,a]))[1];d=(C[i,a]-v[j])@nr[j];w_=want*(.5 if sh[i] else 1)
            if d<w_:P[i,a]+=nr[j]*min(w_-d,.02)
    for a,top in((2,.020),(3,.024)):   # nor does one hang in the air
        for i in range(K):
            j=ko.find(V(P[i,a].mean(0)))[1];d=(P[i,a].mean(0)-v[j]);e=np.linalg.norm(d)
            t_=top*(1+ruff[i]*(.9 if a==3 else .5)) if ruff[i]>.05 else top*(.5 if nn[i,1]<-.35 and not sh[i] else 1)   # least of all under the throat
            if e>t_:P[i,a]-=d*(1-t_/e)
    # the colour of the coat round its middle, neither the lightest nor the darkest of it
    pu=np.clip((uv*SZ).astype(int),0,SZ-1);fl=np.zeros(n,int);fl[lv[::-1]]=np.arange(len(lv))[::-1];cv=np.sqrt(np.clip(full[pu[:,1],pu[:,0],:3],0,1))[fl];mc=[]
    # the plain colour of the coat right under it (the mean of a hand's breadth of points), never that of one light or dark hair: such strips stand out as dabs
    for i in range(K):
        if WOLF and i==0:gs_=[strokes(C[:,a],np.zeros(K)) for a in(1,2)];gs_=(np.maximum(gs_[0][0],gs_[1][0]),gs_[1][1]);lt_=np.array([(np.median(cv[[int(t[1]) for t in ko.find_n(V(p),24)]],0)**2)@np.array([.3,.6,.1]) for p in C[:,2]]);rf_=[chest_(C[:,a],lt_,gs_[1]*(1-ss(.20,.33,lt_))) for a in(1,2)];r_=np.random.RandomState(23).rand(K);q_=.35*rf_[0][0]+.65*rf_[1][0]+.16*(r_-.5);on_=(rf_[1][1]>.5)&(C[:,2,1]<.70);TN_=np.where(q_>np.quantile(q_[on_],.60),(1-ss(.70,.76,C[:,2,1]))*(.85+.15*r_),(1-ss(.60,.68,C[:,2,1]))*(-.10-.28*r_))*rf_[1][1];np.savez(os.path.join(os.path.dirname(os.path.abspath(__file__)),'ruffdbg.npz'),C=C,TN=TN_,q=q_,lt=lt_,rf=rf_[1][1],g=rf_[1][0]);say('dark tufts of the ruff',float((TN_>.06).sum()/max(1,(abs(TN_)>.06).sum())),'of',int((abs(TN_)>.06).sum()))   # the loose tufts are what one sees of a ruff: those along a streak are dark at the tip (not on the white cheek), the others a little lighter for it, and as no such colour is painted there each carries it as a number of its own
        q=np.array([int(t[1]) for t in ko.find_n(V(C[i,2]),90 if WOLF and gs_[1][i]>.3 else 24)]);m_=np.median(cv[q],0)
        if WOLF and len(q)>24:z=gs_[1][i]*(1-ss(.20,.33,(m_**2)@np.array([.3,.6,.1])));m_=m_*np.sqrt(1+z*((1-DKs_*gs_[0][i])/(1-DKs_*MGs_)-1))
        if WOLF:TN_[i]*=1-ss(.66,.84,(m_**2)@np.array([.3,.6,.1]))
        e=((cv[q]-m_)**2).sum(1)+1e-4*np.arange(len(q))/24;mc.append(int(q[np.argsort(e)[int(rs.rand()*2)]]))
    N2=np.repeat((nn[:,None]*.95+D*(.07 if WOLF else .2))[:,:,None],2,2);N2[:,:,0]-=S*.13;N2[:,:,1]+=S*.13;N2/=np.linalg.norm(N2,axis=3,keepdims=True);fl=np.zeros(n,int);fl[lv[::-1]]=np.arange(len(lv))[::-1];cu=uv[fl[np.array(mc)]];P=P.reshape(-1,3);m=len(P);I0=(np.arange(K)[:,None]*8+np.arange(3)[None]*2).ravel();LF=np.concatenate([np.c_[I0,I0+1,I0+3],np.c_[I0,I0+3,I0+2]]);ww=np.repeat(w[rt],8,0)
    if WOLF:   # the end of a hair goes with the coat it lies on, not with its root, or it is left in the air when the jaw or the neck turns
        Q_=P.reshape(K,4,2,3).mean(2);wr=np.stack([w[rt]]+[w[[ko.find(V(p))[1] for p in Q_[:,a]]] for a in(1,2,3)],1);wr[nm[ok]]=w[rt][nm[ok]][:,None];wr[:,1]=.5*wr[:,0]+.5*wr[:,1];ww=np.repeat(wr.reshape(K*4,-1),2,0)
    top=np.argsort(-ww,1)[:,:4];tw=np.take_along_axis(ww,top,1);tw/=tw.sum(1,keepdims=True);tb=np.round(tw*255).astype(int);tb[:,0]+=255-tb.sum(1)
    al=np.tile(np.repeat([0,.36,.74,1.],2),K);ac=np.tile([0.,1.],K*4);o=dict(name='locks',n=m,i=int(LF.size),big=m>65535,skin=True,pos=add(P.astype('<f4')),nor=add(np.c_[np.round(N2.reshape(-1,3)*127),np.zeros(m)].astype(np.int8)),ch=[dict(k='uv',c=3,o=add(np.c_[np.repeat(cu,8,0),np.full(m,6.)].astype('<f4'))),dict(k='lock',c=3,o=add(np.c_[ac,al,np.repeat(rs.rand(K)*.999+(np.where(abs(TN_)>.06,8+np.round(TN_*7),0) if WOLF else 0),8)].astype('<f4')))]);o['si']=add(top.astype(np.uint8));o['sw']=add(tb.astype(np.uint8));o['idx']=add(LF.astype('<u4' if o['big'] else '<u2').ravel());ME.append(o);say('strips',K,'triangles',len(LF))
ff=face[lv][F].all(1);mesh('body',F[~ff],v,nr,lv,uv,w,pt,[]);z0=bl*0;mesh('face',F[ff],v,nr,lv,uv,w,pt,[('blink',bl),('open',z0),('smile',z0),('look',lk)])
fo=L.copy();fo.data=me.copy();sc.collection.objects.link(fo);m=fo.modifiers.new('d','DECIMATE');m.ratio=.14;m.use_collapse_triangulate=True;fm=ev(fo);fv=toG(arr(fm));fnr=toG(arr(fm,'normal'));fl=len(fm.loops);l2=np.zeros(fl,int);fm.loops.foreach_get('vertex_index',l2);u2=np.zeros(fl*2);fm.uv_layers[0].data.foreach_get('uv',u2);ix_=np.nonzero(pt!=3)[0];kv=kdtree.KDTree(len(ix_));[kv.insert(V(v[i]),int(i)) for i in ix_];kv.balance();nv=np.array([kv.find(V(p))[1] for p in fv])
# a far triangle that reaches over the edge of a piece of the picture takes one true colour instead
from mathutils.bvhtree import BVHTree
u2=u2.reshape(-1,2);FT=l2.reshape(-1,3);U3=u2.reshape(-1,3,2);keep=(pt[lv][F]<3).all(1);F0=F[keep];TR=BVHTree.FromPolygons([tuple(q) for q in v],[tuple(int(z) for z in q) for q in lv[F0]]);e3=np.linalg.norm(fv[FT]-fv[np.roll(FT,1,1)],axis=2);eu=np.linalg.norm(U3-np.roll(U3,1,1),axis=2);rt=(eu/(e3+1e-9)).max(1);BC=np.array([[1/3]*3,[.5,.5,0],[0,.5,.5],[.5,0,.5],[.6,.2,.2],[.2,.6,.2],[.2,.2,.6],[.8,.1,.1],[.1,.8,.1],[.1,.1,.8]]);sp=np.einsum('kj,ijc->ikc',BC,U3);si=np.clip((sp*S).astype(int),0,S-1);bad=(~mk[si[...,1],si[...,0]]).any(1)|(rt>1.7*np.median(rt));neye=pt[nv][FT].max(1)>=4
for i in np.nonzero(bad)[0]:
    p=V(fv[FT[i]].mean(0));h_=TR.find_nearest(p)
    if h_[2] is None:continue
    a,b,c=v[lv[F0[h_[2]]]];M_=np.linalg.lstsq(np.stack([a,b,c],1),np.array(h_[0]),rcond=None)[0];M_=np.clip(M_,0,1);M_/=M_.sum();u_=M_@uv[F0[h_[2]]];U3[i]=u_+(U3[i]-U3[i].mean(0))*.0
say('far triangles made plain',int(bad.sum()),'of',len(bad));
wf=w[nv]
if WOLF:
    wf=hold(fv,FT)[0];wf[pt[nv]>=2]=w[nv][pt[nv]>=2];PP_,NN_,q,cu_,ww,cut=INNER;q=q[(q<cut).all(1)];PP_=PP_[:cut];b=len(fv);fv=np.r_[fv,PP_];fnr=np.r_[fnr,NN_[:cut]];l2=np.r_[l2,(q+b).ravel()];u2=np.r_[u2.reshape(-1,2),cu_[q.ravel()]];wf=np.r_[wf,ww[:cut]];nv=np.r_[nv,np.full(cut,ix_[0])];fl=len(l2)
mesh('far',np.arange(fl).reshape(-1,3),fv,fnr,l2,u2.reshape(-1,2),wf,pt[nv],[])
if FURRED:strips()
at=D['at'];BO=[]
for i,a in enumerate(N):
    p=str(D['par'][i]);j=N.index(p) if p else -1;lp=at[i]-(at[j] if j>=0 else 0);M=np.eye(4);M[:3,3]=-at[i];BO.append(dict(n=a,par=j,p=[float(q) for q in lp],q=[0,0,0,1],s=[1,1,1],bind=[float(q) for q in M.T.ravel()]))
g_=full[...,:3]@np.array([.3,.6,.1]);uq=np.clip((uv*SZ).astype(int),0,SZ-1);mid=float(np.mean(g_[uq[:,1],uq[:,0]][pt[lv]<4]));h['real']=h['real']*(h['hi'][1]-h['lo'][1])/float(np.ptp(v[:,1]));h.update(hero='beast_'+k,mid=[mid,.2,0.],lo=v.min(0).tolist(),hi=v.max(0).tolist(),bones=BO,meshes=ME)
js=json.dumps(h,separators=(',',':')).encode();js+=b' '*(-len(js)%4);open(UN+'Models/beast_'+k+'.bytes','wb').write(gzip.compress(b'\x45\x44\x4e\x31'+len(js).to_bytes(4,'little')+js+bytes(data),9,mtime=0));say('file',len(data)//1024,'KB');say('done')
