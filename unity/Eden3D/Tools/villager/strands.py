"""hair built from many fine tapered strands that follow the guide curves and gather into uneven clumps"""
from hair import *
def hairmat(name,a,b,scale=1):
    m=mat(name,rough=.56,spec=.22);n=m.node_tree.nodes;l=m.node_tree.links;B=n['Principled BSDF'];at=n.new('ShaderNodeAttribute');at.attribute_name='hv';sp=n.new('ShaderNodeSeparateXYZ');l.new(at.outputs['Vector'],sp.inputs[0])
    r=n.new('ShaderNodeValToRGB');e=r.color_ramp.elements;e[0].position=0;e[1].position=1;e[0].color=(*[c*.75 for c in lin(a)],1);e[1].color=(*lin(b),1);l.new(sp.outputs[0],r.inputs[0]);l.new(r.outputs[0],B.inputs['Base Color']);return m
def rs_(p,n):
    p=np.asarray(p,float);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))];t=np.linspace(0,d[-1],n);return np.stack([np.interp(t,d,p[:,k]) for k in range(3)],1)
def fast(name,P,U,W,T,hv,m,ns=5):
    """P: strands x points x 3"""
    s,n=P.shape[:2];D=np.gradient(P,axis=1);D/=np.linalg.norm(D,axis=2,keepdims=True)+1e-9;U=U-(U*D).sum(2,keepdims=True)*D;U/=np.linalg.norm(U,axis=2,keepdims=True)+1e-9;S=np.cross(D,U);a=np.arange(ns)/ns*2*math.pi
    X=P[:,:,None]+S[:,:,None]*(np.cos(a)[None,None,:,None]*W[:,:,None,None])+U[:,:,None]*(np.sin(a)[None,None,:,None]*T[:,:,None,None]);I=np.arange(s*n*ns).reshape(s,n,ns);J=np.roll(I,-1,2);F=np.stack([I[:,:-1],J[:,:-1],J[:,1:],I[:,1:]],-1).reshape(-1,4)
    me=bpy.data.meshes.new(name);me.vertices.add(s*n*ns);me.vertices.foreach_set('co',X.astype(np.float32).ravel());me.loops.add(len(F)*4);me.loops.foreach_set('vertex_index',F.ravel().astype(np.int32));me.polygons.add(len(F));me.polygons.foreach_set('loop_start',np.arange(len(F))*4);me.polygons.foreach_set('loop_total',np.full(len(F),4));me.polygons.foreach_set('use_smooth',np.ones(len(F),bool));me.update(calc_edges=True)
    h=np.repeat(hv[:,:,None],ns,2);v=np.stack([h,h*0,h*0],-1);at=me.attributes.new('hv','FLOAT_VECTOR','POINT');at.data.foreach_set('vector',v.astype(np.float32).ravel());me.materials.append(m);o=bpy.data.objects.new(name,me);sc.collection.objects.link(o);return o
def smooth1(x,n):
    for _ in range(n):x[:,1:-1]=(x[:,:-2]+2*x[:,1:-1]+x[:,2:])/4
    return x
def groom(name,L,G,m,sk,rad=.00115,dens=1.0,seed=1,n=26,clump=.62,wave=.0016):
    """L: guides (points, half width, half thickness, up); G: a group per guide. Guides of a group lie side by side and make one sheet of hair; group None is a single lock"""
    rs=np.random.RandomState(seed);PP=[];UU=[];WW=[];HV=[];groups={}
    for i,g in enumerate(G):groups.setdefault(('one',i) if g is None else g,[]).append(i)
    for key,ix in groups.items():
        A=np.array([rs_(L[i][0],n) for i in ix]);Up=np.array([rs_(L[i][3],n) for i in ix]);th=np.mean([np.max(L[i][2]) for i in ix]);wd=np.mean([np.max(L[i][1]) for i in ix]);k=len(ix);t=np.linspace(0,1,n)
        Up/=np.linalg.norm(Up,axis=2,keepdims=True)+1e-9
        if k==1:
            K=max(10,int(dens*wd/rad*7));D=np.gradient(A[0],axis=0);D/=np.linalg.norm(D,axis=1)[:,None]+1e-9;S=np.cross(D,Up[0]);r=np.sqrt(rs.rand(K));q=rs.uniform(0,2*math.pi,K);W=rs_(np.c_[L[ix[0]][1],0*np.asarray(L[ix[0]][1]),0*np.asarray(L[ix[0]][1])],n)[:,0] if 0 else np.interp(t,np.linspace(0,1,len(L[ix[0]][1])),L[ix[0]][1]);Tt=np.interp(t,np.linspace(0,1,len(L[ix[0]][2])),L[ix[0]][2])
            P=A[0][None]+S[None]*((r*np.cos(q))[:,None]*W)[...,None]+Up[0][None]*((r*np.sin(q))[:,None]*Tt)[...,None];U=np.repeat(Up,K,0);cut=rs.uniform(.80,1.0,K);t0=np.zeros(K);depth=.5+.5*r*np.sin(q)
        else:
            span=np.linalg.norm(A[1:]-A[:-1],axis=2).max(1).sum();K=int(dens*span/rad*3.4);v=np.sort(rs.rand(K));nc=max(5,int(span/.0125));c=np.sort(np.r_[0,rs.rand(nc-2),1]);near=c[abs(v[:,None]-c[None]).argmin(1)];cl=clump*rs.uniform(.6,1.2,K);vv=v[:,None]+(near-v)[:,None]*(cl[:,None]*ss(.12,1.0,t)[None])
            x=np.clip(vv,0,1)*(k-1);i0=np.minimum(x.astype(int),k-2);f=(x-i0)[...,None];f=f*f*(3-2*f)*.5+f*.5;jj=np.arange(n)[None];P=A[i0,jj]*(1-f)+A[i0+1,jj]*f;U=Up[i0,jj]*(1-f)+Up[i0+1,jj]*f;U/=np.linalg.norm(U,axis=2,keepdims=True)+1e-9
            depth=rs.rand(K);ch={q:rs.uniform(-.45,.65) for q in c};lift=np.array([ch[q] for q in near]);dist=abs(v-near)*k;P=P+U*(((depth-.6)[:,None]*th*.9+(lift*th*.55)[:,None]*ss(.05,.5,t)-(dist*th*.9)[:,None]*ss(.1,.6,t))*np.interp(t,[0,.12,1],[.15,1,.8]))[...,None]
            cut=rs.uniform(.84,1.0,K)*(np.array([{q:u for q,u in zip(c,rs.uniform(.88,1,len(c)))}[q] for q in near]));t0=np.where(rs.rand(K)<.55,rs.rand(K)*.13,rs.rand(K)**1.3*.55)
            # the mass underneath, so no scalp shows between strands
            xs=np.linspace(0,k-1,k*4);i1=np.minimum(xs.astype(int),k-2);ff=(xs-i1)[:,None,None];B_=A[i1]*(1-ff)+A[i1+1]*ff;Bu=Up[i1]*(1-ff)+Up[i1+1]*ff;B_=B_-Bu*(th*.62*np.interp(t,[0,.12,1],[.3,1,1]))[None,:,None];k0=int(n*.16);kk=2 if key[0]=='face' else int(n*.66);Q=B_[:,k0:k0+kk];f_=[(i*kk+j,i*kk+j+1,(i+1)*kk+j+1,(i+1)*kk+j) for i in range(len(xs)-1) for j in range(kk-1)];o=obj(name+'_under',Q.reshape(-1,3),f_,m);h=np.full(len(Q)*kk,.16);at=o.data.attributes.new('hv','FLOAT_VECTOR','POINT');at.data.foreach_set('vector',np.c_[h,h,h].astype(np.float32).ravel())
        # own wander, own length, own shade
        ph=rs.uniform(0,6.3,(K,3));fr=rs.uniform(1.2,2.8,K);P=P+wave*np.sin(fr[:,None,None]*3.1*t[None,:,None]+ph[:,None,:])*ss(.05,.7,t)[None,:,None]
        s=t0[:,None]+(cut-t0)[:,None]*t[None];x=s*(n-1);i0=np.minimum(x.astype(int),n-2);f=(x-i0)[...,None];r_=np.arange(K)[:,None];P=P[r_,i0]*(1-f)+P[r_,i0+1]*f;U=U[r_,i0]*(1-f)+U[r_,i0+1]*f
        w=rad*rs.uniform(.65,1.5,K)[:,None]*np.interp(t,[0,.22,.65,1],[.12,1,.9,.05])[None];PP.append(P);UU.append(U);WW.append(w);HV.append(np.clip(.12+.42*depth[:,None]+rs.normal(0,.12,K)[:,None]+.26*t[None],.02,1))
    P=np.concatenate(PP);W=np.concatenate(WW);return fast(name,P,np.concatenate(UU),W,W*.8,np.concatenate(HV),m)
def tint(m,z,e):
    """shade the skin toward the hair colour under the thin front hairs"""
    o=bpy.data.objects['body'];at=o.data.color_attributes['Col'];n=len(at.data);c=np.zeros(n*4,np.float32);at.data.foreach_get('color',c);c=c.reshape(-1,4)
    if n!=len(z):i=np.zeros(len(o.data.loops),int);o.data.loops.foreach_get('vertex_index',i)
    else:i=np.arange(n)
    r=[q for q in m.node_tree.nodes if q.type=='VALTORGB'][0].color_ramp.elements;h=np.array(r[0].color[:3])*.7+np.array(r[1].color[:3])*.3;w=(.12*ss(-.013,-.001,e)+.78*ss(-.003,.013,e))*(z[:,2]>1.36);w=w[i][:,None]
    c[:,:3]=c[:,:3]*(1-w)+c[:,:3]*.35*w+h*w*.65;at.data.foreach_set('color',c.ravel())
def cap(a,f,z,m,line):
    """thin scalp cover, kept a little inside the hairline; the short hairs of fur() make the edge"""
    e=z[:,2]-line(z[:,1],abs(z[:,0]));N=obj('tmp',a,f);nv=np.zeros(len(a)*3);N.data.vertices.foreach_get('normal',nv);nv=nv.reshape(-1,3);bpy.data.objects.remove(N)
    p=a+nv*(-.0012+.0026*ss(.010,.024,e))[:,None];tint(m,z,e);k=((e>.009)&(z[:,2]>1.37))[f].min(1)>0;u=np.unique(f[k]);r=np.full(len(a),-1);r[u]=np.arange(len(u));o=obj('cap',p[u],r[f[k]],m);q=np.full(len(u),.24);t=o.data.attributes.new('hv','FLOAT_VECTOR','POINT');t.data.foreach_set('vector',np.c_[q,q,q].astype(np.float32).ravel());return o
def fur(B,m,line,flow,L=(.030,.045),lift=.0035,N=6500,rad=.00095,seed=5,clumps=170,shade=.30):
    """short hairs all over the scalp, lying along the style's own direction (given on the woman's head)"""
    rs=np.random.RandomState(seed);z=B.z;t=obj('t',B.a,B.f);nv=np.zeros(len(B.a)*3);t.data.vertices.foreach_get('normal',nv);nv=nv.reshape(-1,3);bpy.data.objects.remove(t);cz=z[B.f].mean(1);e=cz[:,2]-line(cz[:,1],abs(cz[:,0]))
    ar=np.linalg.norm(np.cross(B.a[B.f[:,2]]-B.a[B.f[:,0]],B.a[B.f[:,3]]-B.a[B.f[:,1]]),axis=1);edge=(1-ss(.004,.022,e));pr=ar*ss(-.007,.012,e)**1.4*(cz[:,2]>1.37)*(1+2.2*edge);ears=np.repeat(FS,len(B.f)//len(FS))==29;pr[ears]=0;pr/=pr.sum();ix=rs.choice(len(pr),N,p=pr);b=rs.dirichlet([1,1,1,1],N);x0=(b[...,None]*B.a[B.f[ix]]).sum(1);nn=(b[...,None]*nv[B.f[ix]]).sum(1);nn/=np.linalg.norm(nn,axis=1)[:,None];c=(b[...,None]*z[B.f[ix]]).sum(1);n=12;T=np.linspace(0,1,n)
    ln=rs.uniform(*L,N)*(1-.10*edge[ix])*rs.uniform(.75,1.1,N);fl=flow(c)+rs.normal(0,.07,(N,3));P=np.zeros((N,n,3));q=x0-nn*.001;P[:,0]=q;bt=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,p)) for p in B.f]);nq=nn.copy()
    for i in range(1,n):   # walk along the scalp
        g=fl-(fl*nq).sum(1)[:,None]*nq;g/=np.linalg.norm(g,axis=1)[:,None]+1e-9;q=q+g*(ln/(n-1))[:,None]
        for k in range(N):
            h,hn,_,_=bt.find_nearest(V(q[k]));nq[k]=hn[:];q[k]=h[:]
        P[:,i]=q+nq*(.0012+lift*np.sin(T[i]*2.1)*(rs.rand(N)*.9+.35 if i==1 else hh))[:,None]
        if i==1:hh=rs.rand(N)*.9+.35
    c0=P[rs.choice(N,clumps,replace=False),-1];D=np.linalg.norm(P[:,-1][:,None]-c0[None],axis=2);j=D.argmin(1);ok=(D.min(1)<.014)*(1-.85*edge[ix]);P+=((c0[j]-P[:,-1])*(.55*ok)[:,None])[:,None]*ss(.2,1,T)[None,:,None]
    seg=np.linalg.norm(np.diff(P,axis=1),axis=2).max(1);bad=seg>.0065;tipe=np.array([e[bt.find_nearest(V(p))[2]] for p in P[:,-1]]);bad|=(tipe<-.010)&(cz[ix][:,1]<.03);P[bad]=P[bad][:,:1]+(P[bad]-P[bad][:,:1])*.02
    W=rad*(rs.uniform(.7,1.4,N)*(1-.52*edge[ix]))[:,None]*np.interp(T,[0,.3,.65,1],[.12,1,.85,.05])[None];H=np.clip(shade+rs.normal(0,.12,N)[:,None]+.28*T[None],.02,1);return fast('hairshort',P,np.repeat(nn[:,None],n,1),W,W*.85,H,m)
