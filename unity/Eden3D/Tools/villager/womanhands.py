"""a dyer's hands: blue that never washes out, deepest round the nails and in the creases, worn pale on the knuckles, fading unevenly up the forearm"""
from wear import *
def fingers(B,k=.95):
    """knuckles, creases and a bed for every nail: the same work as on the orc, at a young woman's strength. Nothing above the hands moves"""
    import orc
    a,a1=B.a.copy(),B.a1.copy();orc.handwork(B);B.a=a+(B.a-a)*k;B.a1=a1+(B.a1-a1)*k;h=B.z[:,2]>1.25;print('>> face moved by the work on the hands',float(abs(B.a-a)[h].max()));B.soft=.55;orc.nailbeds(B)
    from body import nrm;B.n1=nrm(B.a1,B.f1);B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1])
def nailm():
    """a clear nail over pink skin, stained: blue has crept in from the sides and under the end, and scratches keep it"""
    from orcskin import _nodes
    m=mat('nail',rough=.34,spec=.45,sss=.12);b,l,nn,ma,rg,mix,tex,bump=_nodes(m);k=nn('VertexColor',layer_name='Kind');s=nn('SeparateColor');l.new(k.outputs[0],s.inputs[0]);u,v,sd=s.outputs;fi=tex('Noise',900);md=tex('Noise',170);side=ma('ABSOLUTE',ma('SUBTRACT',ma('MULTIPLY',v,2.),1.));w=ma('MULTIPLY',ma('SUBTRACT',md,.5),.35)
    c=mix(rg(md,.3,.7),'#9c7468','#ad8779');c=mix(ma('MULTIPLY',rg(u,.05,.24,1.,0.),.35),c,'#c0a496');c=mix(ma('MULTIPLY',rg(u,.86,.92),.55),c,'#a99f8c');c=mix(ma('MULTIPLY',rg(ma('ADD',md,ma('MULTIPLY',sd,.15)),.22,.62),.78),c,'#38506a');c=mix(ma('MULTIPLY',rg(ma('ADD',side,w),.40,.95),.90),c,'#14283d');c=mix(ma('MULTIPLY',rg(ma('ADD',u,ma('MULTIPLY',w,.4)),.90,.985),.85),c,'#14283d');c=mix(ma('MULTIPLY',rg(ma('ADD',u,ma('MULTIPLY',w,.4)),.10,.0),.85),c,'#14283d')
    l.new(c,b.inputs['Base Color']);l.new(rg(fi,.3,.7,.28,.44),b.inputs['Roughness']);bump(fi,.00012);return m
def dyed(B,o,strength=1.):
    from fine import fsof
    from grip import FG
    f=B.f;n=len(B.a);p=B.a;Z=B.z;s=arm_s(Z);ax=abs(Z[:,0]);fs=fsof(B);E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];dg=np.maximum(np.bincount(E.ravel(),minlength=n),1)
    def av(a,k=1):
        for _ in range(k):a=np.stack([(np.bincount(E[:,0],c[E[:,1]],n)+np.bincount(E[:,1],c[E[:,0]],n))/dg for c in(a.T if a.ndim>1 else [a])],1);a=a[:,0] if a.shape[1]==1 else a
        return a
    nv=np.zeros(n*3,np.float32);o.data.vertices.foreach_get('normal',nv);nv=nv.reshape(-1,3);u=av(p,2)-p;el=av(np.bincount(E[:,0],np.linalg.norm(p[E[:,0]]-p[E[:,1]],axis=1),n)/np.maximum(np.bincount(E[:,0],minlength=n),1),2)+1e-5;cv=(u*nv).sum(1)/el**2;cv=av(np.clip(cv,-900,900),2);arm=(ax>.2)&(s>.18);lo,hi=np.percentile(cv[arm],[60,97]);fold=ss(lo,hi,cv);ridge=ss(-np.percentile(cv[arm],35),-np.percentile(cv[arm],4),-cv)
    rs=np.random.RandomState(8);ns=lambda fr,k:sum(np.sin(p@(rs.normal(size=3)*fr)+rs.uniform(0,6)) for _ in range(k))/k**.5
    a,b,c,d=ns(38,7),ns(120,8),ns(420,9),ns(1100,9)
    tip=np.zeros(n)
    for rs_ in FG:v=np.unique(f[np.isin(fs,rs_[2:])]);tip[v]=1.
    for rs_ in FG[1:]:v=np.unique(f[np.isin(fs,rs_[1:2])]);tip[v]=np.maximum(tip[v],.45)
    tip=av(tip,30);hand=ss(.375,.425,s)
    w=ss(.235,.420,s+.030*a+.012*b)*(ax>.2)*np.clip(.31+.13*a+.12*b+.10*c+.06*d,.05,.74)+hand*(.12+.05*b);w=np.clip(w,0,.74);on=ss(.24,.36,s+.02*b)*(ax>.2);w=w+on*(.46*fold*(.6+.4*hand)+.10*tip*(.8+.6*b+.4*a)-.26*ridge*(1-.3*tip)+.035*d);
    if getattr(B,'plates',None):   # deepest in the fold round each nail
        kt=mathutils.kdtree.KDTree(sum(len(P)*2+P.shape[1]*2 for P,_ in B.plates));i=0
        for P,_ in B.plates:
            for q in list(P[:,0])+list(P[:,-1])+list(P[0])+list(P[-1]):kt.insert(V(q),i);i+=1
        kt.balance();near=np.array([kt.find(V(q))[2] if t_>.05 else 1. for q,t_ in zip(p,tip)]);bl_=np.clip(1+.55*b+.35*c,.25,1.7);w=w+np.clip(.50+.20*b+.13*c+.06*d,.12,.75)*np.exp(-(near/(.0017*bl_))**2)+.10*np.exp(-(near/.0055)**2)*(1+.7*b+.4*c)
    w=np.clip(w*strength,0,.93)
    at_=o.data.attributes['Col'];q=np.zeros(n*4,np.float32);at_.data.foreach_get('color',q);q=q.reshape(-1,4);ink=np.array(lin('#163f61'))*(1+.18*np.clip(b,-1,1))[:,None];deep=np.array(lin('#0f2f4d'));ink=ink+(deep-ink)*np.clip(fold*.7+.25*tip,0,1)[:,None]
    q[:,:3]=q[:,:3]*(1-w[:,None])+(ink*.72+q[:,:3]*ink*1.1)*w[:,None];at_.data.foreach_set('color',q.ravel());o.data.update();print('>> dyed skin',int((w>.1).sum()),'deepest',round(float(w.max()),2))
