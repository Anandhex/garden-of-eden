"""two more levels of detail for the painted creatures, made from the finished models: `mid` (about two fifths of the near one) and `tiny` (a third of the far one).
usage: b.sh beastlod.py all   or names with commas. Running it again replaces what it made before; gameb.py's own models (body, face, far) are not touched."""
import os,sys,json,gzip,glob;import bpy,numpy as np
from mathutils import Vector as V,kdtree
H=os.path.dirname(os.path.abspath(__file__))+'/';U=os.environ.get('EDEN_UNITY') or os.path.normpath(H+'../..');M=U+'/Assets/Eden/Resources/Eden/Models/beast_'
def jaws(P,T,low,z=.771):
    """which jaw each point before the corner of the mouth belongs to (+1 lower, -1 upper, 0 behind it): the pieces the net falls into there, each by what most of its points say"""
    f=P[:,2]>z;c=np.where(f,np.arange(len(P)),-1);E=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]);E=E[f[E].all(1)]
    while True:
        o=c.copy();m=np.minimum(c[E[:,0]],c[E[:,1]]);np.minimum.at(c,E[:,0],m);np.minimum.at(c,E[:,1],m)
        if (o==c).all():break
    r=np.zeros(len(P),int);i=np.nonzero(f)[0]
    if len(i):n=np.bincount(c[i],minlength=len(P));y=np.bincount(c[i],np.asarray(low,float)[i],len(P));r[i]=np.where(y[c[i]]*2>n[c[i]],1,-1)
    return r
def one(k):
    b=gzip.open(M+k+'.bytes').read();n=int.from_bytes(b[4:8],'little');h=json.loads(b[8:8+n])
    if 'hero' not in h:return
    data=bytearray(b[8+n:])
    if 'lodat' in h:data=data[:h['lodat']]
    h['meshes']=[m for m in h['meshes'] if m['name'] not in('mid','tiny')];h['lodat']=len(data);d=bytes(data)
    def add(a):
        at=len(data);data.extend(a.tobytes());data.extend(b'\0'*(-len(data)%4));return at
    def read(m):
        g=lambda t,o,c:np.frombuffer(d,t,m['n']*c,o).reshape(-1,c);uv=[x for x in m['ch'] if x['k']=='uv'][0]
        return g('<f4',m['pos'],3).astype(float),g('i1',m['nor'],4)[:,:3]/127.,g('<f4',uv['o'],3).astype(float),g('u1',m['si'],4).astype(int),g('u1',m['sw'],4)/255.,np.frombuffer(d,'<u4' if m['big'] else '<u2',m['i'],m['idx']).reshape(-1,3).astype(int)
    def make(name,src,ratio):
        Q=[read(m) for m in h['meshes'] if m['name'] in src];off=np.cumsum([0]+[len(q[0]) for q in Q]);P,N,UV,SI,SW=[np.concatenate([q[i] for q in Q]) for i in range(5)];F=np.concatenate([q[5]+o for q,o in zip(Q,off)])
        if any(m['name']=='locks' for m in h['meshes']):UV[:,2]=np.where((UV[:,2]>6)&(UV[:,2]<6.5),6,UV[:,2])   # without the strips of fur the under-coat is not in their shade
        # the eyeballs keep to themselves; other points at one place are one again
        eye=(UV[:,2]>3.5)&(UV[:,2]<5)
        LJ=None
        if k=='wolf':LJ=(SW*(SI==[b_['n'] for b_ in h['bones']].index('jaw'))).sum(1)>=.5;eye=eye+2.*(LJ&(P[:,2]>.767))
        _,first,inv=np.unique(np.c_[np.round(P*2e4).astype(int),eye],axis=0,return_index=True,return_inverse=True);inv=inv.ravel();T=inv[F];ok=(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2]);T=T[ok];F=F[ok];_,u=np.unique(np.sort(T,1),axis=0,return_index=True);T=T[u];F=F[u]
        me=bpy.data.meshes.new(name);me.from_pydata([tuple(p) for p in P[first]],[],[tuple(map(int,t)) for t in T]);ly=me.uv_layers.new(name='u');ly.data.foreach_set('uv',UV[F.ravel(),:2].astype(np.float32).ravel());me.polygons.foreach_set('use_smooth',np.ones(len(T),bool));o=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(o)
        x=o.modifiers.new('d','DECIMATE');x.ratio=ratio;x.use_collapse_triangulate=True;e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();nv=len(e.vertices);v=np.zeros(nv*3);e.vertices.foreach_get('co',v);v=v.reshape(-1,3);l=np.zeros(len(e.loops),int);e.loops.foreach_get('vertex_index',l);uu=np.zeros(len(l)*2);e.uv_layers[0].data.foreach_get('uv',uu);uu=uu.reshape(-1,3,2);t=l.reshape(-1,3)
        kd=kdtree.KDTree(len(P));[kd.insert(V(p),i) for i,p in enumerate(P)];kd.balance();near=np.array([kd.find(V(p))[1] for p in v])
        if LJ is not None:   # each lip stays with its own jaw
            c=jaws(v,t,LJ[near]);K=[]
            for m_ in(~LJ,LJ):q=np.nonzero(m_&(P[:,2]>.76))[0];kk=kdtree.KDTree(len(q));[kk.insert(V(P[i]),int(i)) for i in q];kk.balance();K.append(kk)
            for i in np.nonzero(c)[0]:near[i]=K[int(c[i]>0)].find(V(v[i]))[1]
        # a triangle that reaches over the edge of a piece of the picture takes one true colour instead
        ed=np.linalg.norm(v[t]-v[np.roll(t,1,1)],axis=2);eu=np.linalg.norm(uu-np.roll(uu,1,1),axis=2);r=(eu/(ed+1e-9)).max(1);bad=np.nonzero(r>1.9*np.median(r))[0]
        for i in bad:uu[i]=UV[kd.find(V(v[t[i]].mean(0)))[1],:2]
        c=np.round(uu.reshape(-1,2)*32768).astype(int);_,f2,i2=np.unique(np.c_[l,c],axis=0,return_index=True,return_inverse=True);vv=l[f2];s=near[vv];m=len(vv);big=m>65535
        h['meshes'].append(dict(name=name,n=m,i=int(t.size),big=big,skin=True,pos=add(v[vv].astype('<f4')),nor=add(np.c_[np.round(N[s]*127),np.zeros(m)].astype(np.int8)),ch=[dict(k='uv',c=3,o=add(np.c_[uu.reshape(-1,2)[f2],UV[s,2]].astype('<f4')))],si=add(SI[s].astype(np.uint8)),sw=add(np.round(SW[s]*255).astype(np.uint8)),idx=add(i2.ravel().astype('<u4' if big else '<u2'))))
        bpy.data.objects.remove(o);bpy.data.meshes.remove(me);return len(t),len(bad)
    a=make('mid',('body','face'),.40);c=make('tiny',('far',),.35);js=json.dumps(h,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
    open(M+k+'.new','wb').write(gzip.compress(b[:4]+len(js).to_bytes(4,'little')+js+bytes(data),9,mtime=0));os.replace(M+k+'.new',M+k+'.bytes');print('>>',k,'triangles',sum(m['i']//3 for m in h['meshes'][:2]),a[0],h['meshes'][2]['i']//3,c[0],'made plain',a[1],c[1])
if __name__=='__main__':
    w=sys.argv[-1]
    for k in sorted(os.path.basename(f)[6:-6] for f in glob.glob(M+'*.bytes')) if w=='all' else w.split(','):one(k)
    print('>> done')
