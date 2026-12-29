import os
from groom import *
import bmesh
# ---------- surfaces
def wearmat(name,a,rough=.6,edge=None,edgeamt=.6,grain=0,gscale=300,metal=0,crease='#1d100c',creaseamt=.65,sheen=0,vc=None,blotch=.18):
    m=mat(name,lin(a),rough,sheen=sheen,vc=vc,spec=.3);n=m.node_tree.nodes;l=m.node_tree.links;B=n['Principled BSDF'];g=n.new('ShaderNodeTexCoord');bi=B.inputs['Base Color'];B.inputs['Metallic'].default_value=metal
    src=bi.links[0].from_socket if bi.links else None
    big=n.new('ShaderNodeTexNoise');big.inputs['Scale'].default_value=14;big.inputs['Detail'].default_value=5;l.new(g.outputs['Object'],big.inputs[0]);hs=n.new('ShaderNodeHueSaturation');mr=n.new('ShaderNodeMapRange');mr.inputs[1].default_value=.3;mr.inputs[2].default_value=.7;mr.inputs[3].default_value=1-blotch;mr.inputs[4].default_value=1+blotch*.8;l.new(big.outputs[0],mr.inputs[0]);l.new(mr.outputs[0],hs.inputs['Value'])
    if src:l.new(src,hs.inputs['Color'])
    else:hs.inputs['Color'].default_value=(*lin(a),1)
    last=hs.outputs[0]
    if edge:
        ge=n.new('ShaderNodeNewGeometry');mr=n.new('ShaderNodeMapRange');mr.inputs[1].default_value=.515;mr.inputs[2].default_value=.60;l.new(ge.outputs['Pointiness'],mr.inputs[0]);no=n.new('ShaderNodeTexNoise');no.inputs['Scale'].default_value=60;no.inputs['Detail'].default_value=4;l.new(g.outputs['Object'],no.inputs[0]);mu=n.new('ShaderNodeMath');mu.operation='MULTIPLY';l.new(mr.outputs[0],mu.inputs[0]);l.new(no.outputs[0],mu.inputs[1]);m2=n.new('ShaderNodeMath');m2.operation='MULTIPLY';m2.use_clamp=True;m2.inputs[1].default_value=edgeamt*2.4;l.new(mu.outputs[0],m2.inputs[0])
        x=n.new('ShaderNodeMix');x.data_type='RGBA';l.new(m2.outputs[0],x.inputs['Factor']);l.new(last,x.inputs[6]);x.inputs[7].default_value=(*lin(edge),1);last=x.outputs[2]
    l.new(last,bi)
    if grain:
        w=n.new('ShaderNodeTexNoise');w.inputs['Scale'].default_value=gscale;w.inputs['Detail'].default_value=3;l.new(g.outputs['Object'],w.inputs[0]);b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=grain;b.inputs['Distance'].default_value=.0006;l.new(w.outputs[0],b.inputs['Height']);l.new(b.outputs[0],B.inputs['Normal'])
    return ao(m,.028,crease,creaseamt)
def cloth_(name,c,vc=None):
    if os.environ.get('REAL','0')!='0':c=plain(c,.78,.86)
    return wearmat(name,c,.88,grain=.35,gscale=850,sheen=.25,crease='#2a1722',creaseamt=.55,vc=vc,blotch=.10)
def leather(name,c,edge='#b98a5c'):return wearmat(name,c,.50,edge,.62,.45,260)
def steel(name='steel',c='#8d8f96'):return wearmat(name,c,.34,'#e6e4dc',.75,.12,90,.85,'#17120f',.7,blotch=.22)
def gold(name='gold'):return wearmat(name,'#b98436',.34,'#ffe0a0',.7,.10,90,.85,'#3a1c0c',.7)
# ---------- cutting cloth out of the body
def fieldgrad(f,p,e=1e-4):return np.stack([(f(p+d)-f(p-d))/(2*e) for d in np.eye(3)*e],-1)
class Piece:pass
def cut(B,sets,field,off,lev=1,relax=0):
    """a garment cut out of the body where field>0 (field reads the shared rest shape, so it fits every body)"""
    a,f,c,n=B.a1,B.f1,B.c1,B.n1;k=np.isin(B.fs1,sets)&(field(c)[f].mean(1)>0);F=f[k];u=np.unique(F);r=np.full(len(a),-1);r[u]=np.arange(len(u));F=r[F];c=c[u].copy();p=a[u].copy();nv=n[u]
    E=np.concatenate([F[:,[i,(i+1)%4]] for i in range(4)]);Es=np.sort(E,1);uq,ct=np.unique(Es,axis=0,return_counts=True);be=uq[ct==1];bd=np.unique(be)
    for _ in range(4):   # slide the rim onto the line
        g=fieldgrad(field,c[bd]);v=field(c[bd]);s=(-v/np.maximum((g*g).sum(1),1e-3))[:,None]*g;L=np.linalg.norm(s,axis=1)[:,None];s*=np.minimum(1,.012/np.maximum(L,1e-9));c[bd]+=s*.7;p[bd]+=s*.7
    adj={}
    for x,y in be:adj.setdefault(x,[]).append(y);adj.setdefault(y,[]).append(x)
    loops=[];seen=set()
    for s0 in adj:
        if s0 in seen:continue
        L=[s0];seen.add(s0);cur=s0
        while 1:
            nx=[q for q in adj[cur] if q not in seen]
            if not nx:break
            cur=nx[0];seen.add(cur);L.append(cur)
        if len(L)>6:loops.append(np.array(L))
    for L in loops:
        for arr in(c,p):
            q=arr[L]
            for _ in range(5):q=(np.roll(q,1,0)+2*q+np.roll(q,-1,0))/4
            arr[L]=q
    e2=uq;dg=np.bincount(e2.ravel(),minlength=len(p));inn=np.ones(len(p),bool);inn[bd]=0
    for _ in range(3):q=nb(p,e2,dg);p[inn]+=.35*(q-p)[inn]
    P=Piece();P.u=u;P.c=c;P.F=F;P.n=nv;P.rim=bd;P.loops=loops;P.E=e2;P.dg=dg
    P.p=p+nv*np.asarray(off(c) if callable(off) else off).reshape(-1,1)
    for _ in range(relax):q=nb(P.p,e2,dg);P.p[inn]+=.5*(q-P.p)[inn]
    d=np.full(len(p),99);d[bd]=0
    for _ in range(10):
        m=d.copy();np.minimum.at(m,e2[:,0],d[e2[:,1]]+1);np.minimum.at(m,e2[:,1],d[e2[:,0]]+1);d=m
    P.edge=d;return P
def build(P,name,m,thick=.003,lev=1,offset=1):
    o=obj(name,P.p,P.F,m)
    if thick:s=o.modifiers.new('t','SOLIDIFY');s.thickness=thick;s.offset=offset;s.use_even_offset=False
    if lev:s=o.modifiers.new('s','SUBSURF');s.levels=1;s.render_levels=lev
    P.o=o;return o
def loopnormals(P,L):
    t=obj('t',P.p,P.F);n=np.zeros(len(P.p)*3);t.data.vertices.foreach_get('normal',n);bpy.data.objects.remove(t);return n.reshape(-1,3)[L]
def trim(P,name,m,r=.003,wide=1.0,lift=.0015,which=None,stitch=None,gap=.010):
    T=[];S_=[]
    for i,L in enumerate(P.loops):
        if which is not None and i not in which:continue
        n=loopnormals(P,L);q=P.p[L]+n*lift;q=np.r_[q,q[:2]];n=np.r_[n,n[:2]];T.append((q,np.full(len(q),r*wide),np.full(len(q),r*.85),n))
    if T:o=tubes(name,T,m,8);o.modifiers.new('s','SUBSURF').render_levels=1
def stitch(P,name,m,inset=.011,lift=.0052,ln=.0075,r=.0011,which=None):
    """a row of short stitches just inside the edge"""
    b=BVHTree.FromPolygons([V(x) for x in P.p],[tuple(map(int,x)) for x in P.F]);T=[]
    for i,L in enumerate(P.loops):
        if which is not None and i not in which:continue
        n=loopnormals(P,L);q=P.p[L];t=np.roll(q,-1,0)-np.roll(q,1,0);s=np.cross(n,t);s/=np.linalg.norm(s,axis=1)[:,None]+1e-9;ce=P.p[P.edge==2];
        if len(ce)==0:continue
        j=len(q)//2;near=ce[np.linalg.norm(ce-q[j],axis=1).argmin()];s*=np.sign((near-q[j])@s[j]) or 1;q=q+s*inset;q=np.r_[q,q[:1]];d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))];x=np.arange(0,d[-1]-ln,ln*1.7)
        for a in x:
            pp=np.stack([np.interp([a,a+ln*.5,a+ln],d,q[:,k]) for k in range(3)],1);h=[b.find_nearest(V(u)) for u in pp]
            if any(y[0] is None for y in h):continue
            N=np.array([y[1] for y in h]);pp=np.array([y[0] for y in h])+N*lift;T.append((pp,[r*.7,r,r*.7],[r*.7,r,r*.7],N))
    if T:tubes(name,T,m,5)
def simcloth(B,P,pin,frames=22,grow=-.14,bend=.4,mass=.15,grav=.6,tens=12):
    import hashlib;key=OUT+'cache_'+hashlib.md5(P.p.tobytes()+pin.tobytes()+repr((frames,grow,bend,mass,grav,tens)).encode()).hexdigest()[:12]+'.npy'
    if os.path.exists(key):P.p=np.load(key);return P
    col=getattr(B,'col',None)
    if not col:
        col=B.col=obj('COL',B.a1,B.f1);col.modifiers.new('c','COLLISION');col.collision.thickness_outer=.003;col.collision.cloth_friction=6;col.hide_render=True
    o=obj('simtmp',P.p,P.F);P.p=sim(o,frames,pin,grow,bend,mass,tens,grav,5,.003);bpy.data.objects.remove(o);np.save(key,P.p);return P
# ---------- shared places on the arm and leg
AL=.4075
def arm_s(c):return (np.c_[abs(c[:,0]),c[:,1:]]-AS)@AD
ARMS=[260,263,262];TORSO=[259,260,6,258]
def smin(a,b,k=.01):h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
def sleeve(c,sl):x=abs(c[:,0]);return np.where(x>.10,sl-arm_s(c),.05)
def shirt(B,m,neck=None,sl=.255,bottom=.93,grow=-.15,puff=.010,v=0,frames=22,thick=.0028):
    nk=neck or(lambda c:(1.250+.36*(c[:,1]+.03)+.33*abs(c[:,0])-v*np.exp(-(c[:,0]/.022)**2)*(c[:,1]<0))-c[:,2])
    fld=lambda c:smin(smin(nk(c),sleeve(c,sl)),c[:,2]-bottom)
    off=lambda c:.004+puff*np.where(abs(c[:,0])>.115,np.sin(np.clip(arm_s(c)/max(sl,.05),0,1)*math.pi)**.7,0)
    P=cut(B,[259,260,6,263,262,258,46],fld,off);P.sl=sl
    for _ in range(26 if B.m else 3):   # cloth bridges the hollows of the chest
        q=nb(P.p,P.E,P.dg);i=(P.edge>0)&(abs(P.c[:,0])<.12);P.p[i]+=.5*(q-P.p)[i]
    P.p+=P.n*(.007*ss(0,3,P.edge)*(abs(P.c[:,0])<.12))[:,None]
    if frames:
        s=arm_s(P.c);armm=abs(P.c[:,0])>.115;pin=np.where(P.edge<=1,1.,0.);pin=np.maximum(pin,(~armm)*(P.c[:,2]<1.0)*1.);pin=np.maximum(pin,np.where(P.c[:,2]>1.24,.3,0));simcloth(B,P,pin,frames,grow)
    return P
def trousers(B,m,low=.17,grow=-.13,frames=24,puff=.008,top=.965,flare=0):
    fld=lambda c:smin(top-c[:,2],c[:,2]-low);off=lambda c:.005+puff*ss(low,low+.12,c[:,2])*(1-ss(.78,.92,c[:,2]))
    P=cut(B,[258,259,256,257],fld,off)
    if frames:pin=np.where((P.edge<=1)|(P.c[:,2]>.90),1.,0.);simcloth(B,P,pin,frames,grow,.5,.2,1.0)
    return P
# ---------- things built round a limb or the waist
class Limb:
    def __init__(s,B,kind,sd,over=None):
        c=B.c1;s.sd=sd;s.kind=kind;m=(c[:,0]*sd>0);s.B=B
        if kind=='arm':t=arm_s(c);fv=np.zeros(len(c),bool);fv[np.unique(B.f1[np.isin(B.fs1,[262,263])])]=1;m&=fv&(abs(c[:,0])>.13);T=np.linspace(.0,.42,43)
        else:t=-c[:,2];m&=(c[:,2]<.72)&(c[:,2]>.03)&(abs(c[:,0])<.2)&((c[:,1]>-.07)|(c[:,2]>.12));T=np.linspace(-.70,-.08,60)
        s.T=T;C=np.array([B.a1[m&(abs(t-q)<.012)].mean(0) if (m&(abs(t-q)<.012)).any() else [np.nan]*3 for q in T])
        for j in range(3):ok=~np.isnan(C[:,j]);C[:,j]=np.interp(T,T[ok],C[ok,j])
        s.Cc=sm(C,3);v,f=over if over else(B.a1,B.f1);s.b=BVHTree.FromPolygons([V(p) for p in v],[tuple(map(int,q)) for q in f])
    def at(s,t):
        c=np.array([np.interp(t,s.T,s.Cc[:,j]) for j in range(3)]);d=np.array([np.interp(t+.01,s.T,s.Cc[:,j])-np.interp(t-.01,s.T,s.Cc[:,j]) for j in range(3)]);d/=np.linalg.norm(d);x=np.cross([0,1,0],d) if abs(d[1])<.9 else np.array([1.,0,0]);x/=np.linalg.norm(x);y=np.cross(d,x);return c,d,x,y
    def rad(s,t,A,sm_=3,cap_=None):
        cap_=cap_ or (.062 if s.kind=='arm' and t>.12 else .085 if s.kind=='leg' else .13)
        c,d,x,y=s.at(t);r=[]
        for q in A:
            v=x*math.sin(q)-y*math.cos(q)*1.0;h=s.b.ray_cast(V(c),V(v),cap_);p=c;tot=0;last=None;k=0
            while h[0] is not None and k<5:last=(h[0]-V(c)).length;h=s.b.ray_cast(h[0]+V(v)*.0008,V(v),max(cap_-last,.001));k+=1
            r.append(last if last else .04)
        return wsm(np.array(r),sm_)
    def pt(s,t,A,r):
        c,d,x,y=s.at(t);return c+(np.sin(A)*r)[:,None]*x-(np.cos(A)*r)[:,None]*y
    def loft(s,prof,k=48,wob=0,seed=1,arc=None):
        A=np.arange(k)/k*2*math.pi if arc is None else np.linspace(*arc,k);rs=np.random.RandomState(seed);G=[];w1=wsm(rs.normal(0,1,k),2)*wob
        for i,(t,dr) in enumerate(prof):
            r=s.rad(t,A)+dr;G.append(s.pt(t+0,A,r+w1*(1 if i%2 else -.5)))
        return np.array(G)
def wrap(L,t0,t1,m,turns=4,wd=.011,th=.0022,lift=.003,name='wrap',seed=0):
    """a strip wound round the limb"""
    n=int(turns*26);A=np.linspace(0,turns*2*math.pi,n);T=np.linspace(t0,t1,n);P=[];U=[]
    R={q:L.rad(q,np.linspace(0,2*math.pi,24,endpoint=False)) for q in np.linspace(min(t0,t1),max(t0,t1),9)};ks=sorted(R)
    for a,t in zip(A,T):
        i=min(range(len(ks)),key=lambda j:abs(ks[j]-t));r=np.interp(a%(2*math.pi),np.linspace(0,2*math.pi,24,endpoint=False),R[ks[i]],period=2*math.pi)+lift+.0012*math.sin(a*.5+seed);p=L.pt(t,np.array([a]),np.array([r]))[0];P.append(p);U.append(p-L.at(t)[0])
    P=sm(np.array(P),2);o=tubes(name,[(P,np.full(n,wd),np.full(n,th),np.array(U))],m,8);o.modifiers.new('s','SUBSURF').render_levels=1;return o
def ring(p,n,m,name,r=.002,flat=1):
    k=len(p);o=tubes(name,[(np.r_[p,p[:2]],np.full(k+2,r),np.full(k+2,r*flat),np.r_[n,n[:2]])],m,8);o.modifiers.new('s','SUBSURF').render_levels=1;return o
def buckle(c,n,t,w,h,m,r=.0024):
    z=np.cross(n,t);an=np.linspace(0,2*math.pi,29);e=.42;q=c+np.outer(np.sign(np.cos(an))*abs(np.cos(an))**e*w,t)+np.outer(np.sign(np.sin(an))*abs(np.sin(an))**e*h,z)
    o=tubes('buckle',[(q,np.full(29,r),np.full(29,r*.9),np.tile(n,(29,1))),(np.array([c-t*w+n*.001,c+n*.002,c+t*w*.95+n*.001]),[r*.6]*3,[r*.6]*3,np.tile(n,(3,1)))],m,8);o.modifiers.new('s','SUBSURF').render_levels=1
def rivets(P,N,m,r=.0035,name='rivet'):
    v=[];f=[];b=0;A=np.arange(10)/10*2*math.pi
    for p,n in zip(P,N):
        n=n/np.linalg.norm(n);t=np.cross(n,[.3,.2,1]);t/=np.linalg.norm(t);y=np.cross(n,t)
        for rr,h in((1,-.2),(1,.15),(.75,.5),(.35,.68)):v.append(p+np.outer(np.cos(A)*rr*r,t)+np.outer(np.sin(A)*rr*r,y)+n*h*r)
        v.append([p+n*.72*r]);f+=[(b+i*10+j,b+i*10+(j+1)%10,b+(i+1)*10+(j+1)%10,b+(i+1)*10+j) for i in range(3) for j in range(10)]+[(b+30+j,b+30+(j+1)%10,b+40) for j in range(10)];b+=41
    return obj(name,np.concatenate(v),f,m)
class Waist:
    """rays from the spine out through everything worn so far"""
    def __init__(s,B,objs=()):
        s.B=B;dg=bpy.context.evaluated_depsgraph_get();v=[B.a1];f=[B.f1.tolist()];b=len(B.a1);s.t=[BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1])]
        for o in objs:s.t.append(BVHTree.FromPolygons([V(x.co) for x in o.data.vertices],[tuple(p.vertices) for p in o.data.polygons]))
    def r(s,a,z,far=.32):
        d=V((math.sin(a),-math.cos(a),0));o=V((0,-.01,z));best=0
        for i,t in enumerate(s.t):
            h=t.ray_cast(o,d,far)
            if h[0] and (i or h[3]<.24):best=max(best,h[3])
        return best or .1
    def loft(s,lo,hi,off,n=6,k=120,sm_=4,bridge=3):
        A=np.arange(k)/k*2*math.pi;P=np.zeros((n,k,3))
        for i in range(n):
            t=i/(n-1);Z=np.array([s.B.zm(lo(a)+(hi(a)-lo(a))*t) for a in A]);q=np.array([s.r(a,z) for a,z in zip(A,Z)])
            if bridge:q=np.max([np.roll(q,j) for j in range(-bridge,bridge+1)],0)
            q=wsm(q,sm_)+(off(t,A) if callable(off) else off);P[i]=np.c_[np.sin(A)*q,-.01-np.cos(A)*q,Z]
        if bridge:P=P
        return P
def beltk(W,z,hw,m,mm,off=.004,tilt=(0,0),thick=.004,bk=8,tail=True,riv=0,edge=None,k=120):
    f=lambda a:z+tilt[0]*math.sin(a)+tilt[1]*math.cos(a);P=W.loft(lambda a:f(a)-hw,lambda a:f(a)+hw,off,5,k);r=np.linalg.norm(P[:,:,:2]-[0,-.01],axis=2);r[:]=r.max(0)*.6+r*.4;A=np.arange(k)/k*2*math.pi;P[:,:,0]=np.sin(A)*r;P[:,:,1]=-.01-np.cos(A)*r;grid('belt',P,m,True,thick,2)
    N=np.c_[np.sin(A),-np.cos(A),0*A]
    if edge:
        for e in(0,-1):ring(P[e]+N*thick,N,edge,'beltedge',.0018)
    c=P[2,bk%k]+N[bk%k]*(thick+.0035);t=np.cross([0,0,1],N[bk%k]);buckle(c,N[bk%k],t,hw*1.05,hw*1.38,mm,.0027)
    if tail:
        j=np.arange(bk+3,bk+20)%k;q=P[2,j]+N[j]*(thick+.0022);q[:,2]-=np.linspace(0,1,len(j))**2*hw*.9;u=np.linspace(0,1,len(j));tubes('belttail',[(q,hw*.80*np.where(u>.9,(1-u)*8+.2,1),np.full(len(j),.0018),N[j])],m,8).modifiers.new('s','SUBSURF').render_levels=1
        rivets(q[2:14:3]+N[j][2:14:3]*.0018,N[j][2:14:3],mm,.0016,'hole')
    if riv:j=np.arange(bk+26,k+bk-8,riv)%k;rivets(P[2,j]+N[j]*(thick+.0005),N[j],mm,.0036)
    return P,N
def pouch(P,N,j,m,mm,s=1.0,drop=.034):
    k=P.shape[1];j%=k;z=np.array([0,0,1.]);n=N[j];c=P[2,j]+n*.004;t=np.cross(z,n);W_,H_=np.meshgrid(np.linspace(0,2*math.pi,33)[:-1],np.linspace(-1,1,17));se=lambda x,e:np.sign(x)*abs(x)**e;cp=np.cos(H_*math.pi/2);sp=np.sin(H_*math.pi/2)
    B=c-z*drop*s+n*.019*s+(se(cp,.45)*se(np.cos(W_),.5)*(.034-.003*H_)*s)[...,None]*t+(se(cp,.6)*se(np.sin(W_),.8)*(.018-.004*H_)*s)[...,None]*n+(se(sp,.65)*.036*s)[...,None]*z;grid('pouch',B,m,True,0,2);F=np.zeros((11,15,3))
    for i,q in enumerate(np.linspace(0,1,11)):
        for jj,uu in enumerate(np.linspace(-1,1,15)):
            y=np.interp(q,[0,.15,.35,1],[.000,.024,.0405,.0425]);h=np.interp(q,[0,.15,.35,1],[.004,.0075,-.003,-.040])+.010*uu*uu*q;F[i,jj]=c+t*uu*(.0365-.004*q*uu*uu)*s+n*(y-.010*abs(uu)**5*min(1,q*3))*s+z*h*s
    grid('flap',F,m,False,.0028,2);bd=np.r_[F[1:,0],F[-1,1:-1],F[1:,-1][::-1]]+n*.0030;tubes('flapedge',[(bd,np.full(len(bd),.0016),np.full(len(bd),.0013),np.tile(n,(len(bd),1)))],m,6)
    q=c+n*.0445*s-z*.022*s;tubes('strap',[(np.array([q+z*.020*s-n*.001,q,q-z*.024*s-n*.001]),[.0062*s]*3,[.0016]*3,np.tile(n,(3,1)))],m,8);buckle(q-z*.006+n*.002,n,t,.0085*s,.0075*s,mm,.0016)
