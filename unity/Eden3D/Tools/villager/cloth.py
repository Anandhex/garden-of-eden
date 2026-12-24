from hair import *
def fabric(name,a,rough=.85,weave=900,bump=.12,sheen=.35,vc=None,thick=.0004):
    m=mat(name,lin(a),rough,sheen=sheen,vc=vc,spec=.25);n=m.node_tree.nodes;l=m.node_tree.links;B=n['Principled BSDF'];g=n.new('ShaderNodeTexCoord')
    w=n.new('ShaderNodeTexNoise');w.inputs['Scale'].default_value=weave;w.inputs['Detail'].default_value=2;l.new(g.outputs['Object'],w.inputs[0]);b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=bump*3;b.inputs['Distance'].default_value=thick;l.new(w.outputs[0],b.inputs['Height'])
    big=n.new('ShaderNodeTexNoise');big.inputs['Scale'].default_value=9;big.inputs['Detail'].default_value=4;l.new(g.outputs['Object'],big.inputs[0]);hs=n.new('ShaderNodeHueSaturation');mr=n.new('ShaderNodeMapRange');mr.inputs[1].default_value=.3;mr.inputs[2].default_value=.7;mr.inputs[3].default_value=.82;mr.inputs[4].default_value=1.12;l.new(big.outputs[0],mr.inputs[0]);l.new(mr.outputs[0],hs.inputs['Value'])
    if vc:l.new(l.new and B.inputs['Base Color'].links[0].from_socket,hs.inputs['Color'])
    else:hs.inputs['Color'].default_value=(*lin(a),1)
    l.new(hs.outputs[0],B.inputs['Base Color']);l.new(b.outputs[0],B.inputs['Normal']);return m
def grid(name,P,m,wrap=True,solid=0,lev=1):
    n,k=P.shape[:2];F=[(i*k+j,i*k+(j+1)%k,(i+1)*k+(j+1)%k,(i+1)*k+j) for i in range(n-1) for j in range(k if wrap else k-1)];o=obj(name,P.reshape(-1,3),F,m)
    if solid:s=o.modifiers.new('t','SOLIDIFY');s.thickness=solid;s.offset=1;s.use_rim=True
    if lev:s=o.modifiers.new('s','SUBSURF');s.levels=1;s.render_levels=lev
    return o
def wsm(r,n):
    for _ in range(n):r=(np.roll(r,1,-1)+2*r+np.roll(r,-1,-1))/4
    return r
class Torso:
    def __init__(s,S):s.b=S.b
    def r(s,az,z,ax=(0,-.01)):
        d=V((math.sin(az),-math.cos(az),0));h=s.b.ray_cast(V((ax[0],ax[1],z)),d,.4);return h[3] if h[0] else .1
    def loft(s,lo,hi,off,n=14,k=96,sm_=3,bridge=0,ax=(0,-.01)):
        A=np.arange(k)/k*2*math.pi;P=np.zeros((n,k,3))
        for i in range(n):
            t=i/(n-1);Z=np.array([lo(a)+(hi(a)-lo(a))*t for a in A]);r=np.array([s.r(a,z,ax) for a,z in zip(A,Z)]);q=wsm(r,sm_)
            if bridge:q=np.maximum(q,wsm(np.max([np.roll(r,j) for j in range(-bridge,bridge+1)],0)*.97,6))
            q=q+(off(t,A) if callable(off) else off);P[i]=np.c_[ax[0]+np.sin(A)*q,ax[1]-np.cos(A)*q,Z]
        return P
def pipe(name,pts,r,m,closed=True,flat=1,up=None,lev=1):
    p=np.asarray(pts,float)
    if closed:p=np.r_[p,p[:2]]
    n=len(p);u=(p-p.mean(0)) if up is None else np.tile(up,(n,1));o=tubes(name,[(p,np.full(n,r),np.full(n,r*flat),u)],m,8)
    if lev:o.modifiers.new('s','SUBSURF').render_levels=lev
    return o
def sim(o,frames,pin,shrink=0,bend=.6,mass=.2,tens=12,grav=1.0,quality=6,dist=.004,selfc=False):
    g=o.vertex_groups.new(name='pin')
    for i in np.nonzero(pin>0)[0]:g.add([int(i)],float(pin[i]),'REPLACE')
    c=o.modifiers.new('c','CLOTH');q=c.settings;q.quality=quality;q.mass=mass;q.tension_stiffness=q.compression_stiffness=tens;q.shear_stiffness=tens*.4;q.bending_stiffness=bend;q.vertex_group_mass='pin';q.shrink_min=shrink;q.effector_weights.gravity=grav;q.air_damping=2;q.tension_damping=q.compression_damping=8
    c.collision_settings.distance_min=dist;c.collision_settings.use_self_collision=selfc;c.collision_settings.self_distance_min=.003;c.point_cache.frame_end=frames
    for f in range(1,frames+1):sc.frame_set(f)
    dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg).to_mesh();a=np.zeros(len(e.vertices)*3);e.vertices.foreach_get('co',a);o.modifiers.remove(c);a=a.reshape(-1,3);o.data.vertices.foreach_set('co',a.ravel());o.data.update();sc.frame_set(1);return a
AS=np.array([.135,.01,1.235]);AE=np.array([.325,-.012,.875]);AD=(AE-AS)/np.linalg.norm(AE-AS)
def nline(x,y):return 1.232+.36*(y+.03)+.33*abs(x)
SL=.255
def blouse(v,m,trim,frames=28):
    a,f=subd(v,FQ,1);fs1=np.repeat(FS,4);keep=np.isin(fs1,[259,260,263,262,6])
    ax=np.c_[abs(a[:,0]),a[:,1:]];s=(ax-AS)@AD;arm=ax[:,0]>.13
    h=a[:,2]-nline(a[:,0],a[:,1]);wn=1-ss(-.010,.002,h);wc=np.where(arm,1-ss(SL-.004,SL+.012,s),1);w=wn*wc
    keep&=(w[f].max(1)>0)&(a[f][:,:,2].min(1)>.98);u=np.unique(f[keep]);r=np.full(len(a),-1);r[u]=np.arange(len(u))
    t=obj('tmp',a,f);nv=np.zeros(len(a)*3);t.data.vertices.foreach_get('normal',nv);nv=nv.reshape(-1,3);bpy.data.objects.remove(t)
    puff=np.where(arm,np.sin(np.clip(s/SL,0,1)*math.pi)**.7*.013,.0)+.004
    p=a+nv*(-.003+(.007+puff)*w)[:,None];o=obj('blouse',p[u],r[f[keep]],m);pin=np.where((w<.97)|(a[:,2]<1.03),1,0)[u].astype(float)
    pin=np.maximum(pin,(np.where(arm,ss(SL-.03,SL-.012,s),0))[u]);q=sim(o,frames,pin,shrink=-.20,bend=.25,mass=.12,tens=10,grav=.5)
    o.modifiers.new('s','SUBSURF').render_levels=1
    # gathered band at the neck
    bv=BVHTree.FromPolygons([V(x) for x in a],[tuple(map(int,x)) for x in f]);N=[]
    for A in np.linspace(0,2*math.pi,160,endpoint=False):
        z=1.25
        for _ in range(12):
            d=V((math.sin(A),-math.cos(A),0));hh=bv.ray_cast(V((0,0,z)),d,.4);z=.5*z+.5*nline(hh[0].x,hh[0].y) if hh[0] else z
        n=np.array(hh[1]);N.append(np.array(hh[0])+n*.0035)
    N=np.array(N);N=np.c_[wsm(N.T,3)].T;wv=np.sin(np.arange(160)*.95)*.0012;N2=N+np.c_[0*wv,0*wv,wv];pipe('neckband',N2,.0055,trim,flat=.75);pipe('neckfrill',N+np.c_[0*wv,0*wv,.007+wv*1.4],.0035,m,flat=.6)
    # rolled cuffs
    X=np.cross(AD,[0,1,0]);X/=np.linalg.norm(X);Y=np.cross(AD,X)
    for sd in(-1,1):
        rr=[]
        A=np.arange(48)/48*2*math.pi;c=AS+AD*SL
        for A0 in A:
            d=X*math.cos(A0)+Y*math.sin(A0);d2=d*[sd,1,1];hh=bv.ray_cast(V(c*[sd,1,1]),V(d2),.1);rr.append(hh[3] if hh[0] else .035)
        rr=wsm(np.array(rr),3);rs=np.random.RandomState(8+sd);prof=[(-.030,.004),(-.031,.0095),(-.022,.0125),(-.010,.0118),(-.003,.0125),(.006,.0145),(.016,.0125),(.018,.007),(.014,.002)];G=np.zeros((len(prof),48,3))
        wob=wsm(rs.normal(0,1,48),2)*.0018;wo2=wsm(rs.normal(0,1,48),2)*.0014
        for i,(dz,dr) in enumerate(prof):
            q=c+AD*dz+np.outer(rr+dr+wo2*(1 if i%2 else -.4),[0,0,0])+(np.cos(A)*(rr+dr+wo2))[:,None]*X+(np.sin(A)*(rr+dr+wo2))[:,None]*Y+wob[:,None]*AD;G[i]=q*[sd,1,1]
        if sd<0:G=G[:,::-1]
        grid('cuff',G,m,lev=2)
    return o
def skirt(T,m,apr,trim,frames=45):
    k,n=220,58;A=np.arange(k)/k*2*math.pi;zt,zb=.965,.205;top=T.loft(lambda a:zt,lambda a:zt+.001,.006,2,k)[0];P=np.zeros((n,k,3));rs=np.random.RandomState(3);ph=np.cumsum(rs.uniform(.6,1.4,k));ph=ph/ph[-1]*2*math.pi*21
    for i in range(n):
        t=i/(n-1);R=np.array([.108+.165*t**.72,.088+.165*t**.75]);amp=.020*t**.6;pl=np.sin(ph);e=np.c_[np.sin(A)*(R[0]+amp*pl),-.012+.012*0-np.cos(A)*(R[1]+amp*pl)];b=ss(0,.10,t);xy=top[:,:2]*(1-b)+e*b;P[i]=np.c_[xy,np.full(k,zt+(zb-zt)*t)]
    hip=.012;o=grid('skirt',P[:, ::1][::-1],m,lev=0);pin=np.zeros((n,k));pin[-3:]=1;q=sim(o,frames,pin.ravel(),bend=1.2,mass=.3,tens=18,dist=.006).reshape(n,k,3)[::-1]
    C=np.tile(np.array(lin('#b5762b')),(n,k,1));t=np.arange(n)/(n-1)
    band=lambda a,b:((t>a)&(t<b))[:,None,None];C=np.where(band(.90,.94),np.array(lin('#e4cfa0')),C);C=np.where(band(.955,1.01),np.array(lin('#7d4a1e')),C);vcol(o,C[::-1].reshape(-1,3));s=o.modifiers.new('t','SOLIDIFY');s.thickness=.004;s.offset=0;o.modifiers.new('s','SUBSURF').render_levels=2
    pipe('hem',q[-1],.0042,mat('hemm',lin('#7d4a1e'),.8),flat=1)
    # apron: rides on the folds of the skirt
    nn=int(n*.74);W=[j%k for j in range(-31,32)];a=q[:nn][:,W].copy();
    for _ in range(5):a[1:-1]=(a[:-2]+2*a[1:-1]+a[2:])/4;a[:,1:-1]=(a[:,:-2]+2*a[:,1:-1]+a[:,2:])/4
    out=a-np.array([0,.01,0]);out[...,2]=0;out/=np.linalg.norm(out,axis=-1)[...,None];sk=q[:nn][:,W];d=((sk-a)*out).sum(-1);d=np.maximum(d,0)
    for _ in range(3):d[1:-1]=np.maximum(d[1:-1],(d[:-2]+d[2:])/2);d[:,1:-1]=np.maximum(d[:,1:-1],(d[:,:-2]+d[:,2:])/2)
    a=a+out*(d+.007)[...,None];o2=grid('apron',a[::-1],apr,False,.0025,2);tt=np.arange(nn)/(nn-1);j=np.arange(len(W));c=np.tile(np.array(lin('#e9dcc3')),(nn,len(W),1));bl=np.array(lin('#5b7f86'))
    u=(j-31)/31;rd=np.array(lin('#b4533a'))
    for i in range(nn):
        for jj in range(len(W)):
            if .86<tt[i]<.885 or .955<tt[i]<.975:c[i,jj]=bl
            elif .895<tt[i]<.945 and (jj%8 in(3,4)) :c[i,jj]=rd
    vcol(o2,c[::-1].reshape(-1,3));return q
def bodice(T,m,trim,lace,shirt):
    hi=lambda a:1.112+.022*math.cos(a)**2*(1 if math.cos(a)<0 else .15)-.012*math.exp(-(a if a<math.pi else a-2*math.pi)**2/.05);lo=lambda a:.948-.022*math.exp(-(a if a<math.pi else a-2*math.pi)**2/.10)
    off=lambda t,A:.010+.0015*np.sin(t*9+A*3)
    P=T.loft(lo,hi,off,16,144,4,6);k=144;g=7;idx=np.arange(g,k-g+1);under=T.loft(lambda a:lo(a)+.004,lambda a:hi(a)-.004,.0062,10,144,4,6);grid('placket',under,shirt,lev=1)
    o=grid('bodice',P[:,idx],m,False,.0035,2)
    rim=np.r_[P[0,idx],P[1:-1,idx[-1]],P[-1,idx][::-1],P[1:-1,idx[0]][::-1]];n=rim-[0,-.01,0];n[:,2]=0;n/=np.linalg.norm(n,axis=1)[:,None];p=rim+n*.0022;nn=np.r_[n,n[:2]];p=np.r_[p,p[:2]];tubes('rim',[(p,np.full(len(p),.0042),np.full(len(p),.0032),nn)],trim,8).modifiers.new('s','SUBSURF').render_levels=1
    S=[]
    for j in(24,44,72,100,120):
        q=P[:,j];nv=q-[0,-.01,0];nv[:,2]=0;nv/=np.linalg.norm(nv,axis=1)[:,None]
        for dj in(-.0022,.0022):
            tan=np.cross(nv,[0,0,1]);S.append((q+nv*.0036+tan*dj,np.full(len(q),.0009),np.full(len(q),.0009),nv))
    tubes('seams',S,trim,5)
    # lacing
    Lc=[];E=[];rows=np.linspace(1.5,13.5,6)
    f=lambda i,j:np.array([np.interp(i,range(16),P[:,j,q]) for q in range(3)])+np.array([0,-.0062,0])
    for a in range(6):
        for j in(g+2,k-g-2):
            c=f(rows[a],j);an=np.linspace(0,2*math.pi,13);r=c+np.c_[np.cos(an)*.0034,0*an,np.sin(an)*.0034];E.append((r,np.full(13,.0011),np.full(13,.0013),np.tile([0,-1,0],(13,1))))
        if a<5:
            for s0,s1,dy in((g+2,k-g-2,0),(k-g-2,g+2,.0022)):
                p0,p1=f(rows[a],s0),f(rows[a+1],s1);t=np.linspace(0,1,9)[:,None];p=p0+(p1-p0)*t+np.array([0,-1,0])*(.0045*np.sin(t*math.pi)+dy*np.sin(t*math.pi));Lc.append((p,np.full(9,.0021),np.full(9,.0016),np.tile([0,-1,0],(9,1))))
    p0=(f(rows[5],g+2)+f(rows[5],k-g-2))/2+[0,-.004,0];Lc.append((np.array([f(rows[5],g+2),p0,f(rows[5],k-g-2)]),[.0021]*3,[.0016]*3,np.tile([0,-1,0],(3,1))))
    for q in(-1,1):
        Lc.append((spline([p0,p0+[q*.016,-.007,.008],p0+[q*.026,-.004,-.002],p0+[q*.014,-.006,-.008],p0],20),np.full(20,.0020),np.full(20,.0016),np.tile([0,-1,0],(20,1))));Lc.append((spline([p0,p0+[q*.008,-.007,-.016],p0+[q*.012,-.003,-.040]],10),np.full(10,.0020),np.full(10,.0016),np.tile([0,-1,0],(10,1))))
    tubes('lace',Lc,lace,8).modifiers.new('s','SUBSURF').render_levels=1;tubes('eyelet',E,mat('brass',lin('#c79a4a'),.3),6)
    return P
def belt(T,skq,leather,brass):
    k=120;ax=(0,-.01);tilt=lambda a:.946+.010*math.sin(a)-.006*math.cos(a);P=T.loft(lambda a:tilt(a)-.013,lambda a:tilt(a)+.013,.0185,5,k,8,5);P[[0,-1]]+= (P[[0,-1]]*[0,0,0]);grid('belt',P,leather,True,.004,2)
    j=9;c=P[2,j];n=c-[0,-.01,c[2]];n/=np.linalg.norm(n);t=np.cross([0,0,1],n);z=np.array([0,0,1.]);an=np.linspace(0,2*math.pi,33);sq=lambda a,e:np.sign(np.cos(a))*abs(np.cos(a))**e
    r=c+n*.0075+np.outer(sq(an,.45)*.017,t)+np.outer(np.sign(np.sin(an))*abs(np.sin(an))**.45*.019,z);tubes('buckle',[(r,np.full(33,.0030),np.full(33,.0028),np.tile(n,(33,1))),(np.array([c+n*.009-t*.017,c+n*.011,c+n*.009+t*.017]),[.002]*3,[.002]*3,np.tile(n,(3,1)))],brass,8).modifiers.new('s','SUBSURF').render_levels=1
    # pouch on the hip
    j=k-26;c=P[1,j];n=c-[0,-.01,c[2]];n/=np.linalg.norm(n);t=np.cross(z,n);U=np.linspace(-1,1,17);W_,H=np.meshgrid(np.linspace(0,2*math.pi,33)[:-1],np.linspace(-1,1,17));se=lambda x,e:np.sign(x)*abs(x)**e;cp=np.cos(H*math.pi/2);sp=np.sin(H*math.pi/2)
    B=c-z*.036+n*.020+(se(cp,.5)*se(np.cos(W_),.6)*(.036-.004*H))[...,None]*t+(se(cp,.6)*se(np.sin(W_),.8)*(.019-.004*H))[...,None]*n+(se(sp,.7)*.040)[...,None]*z;grid('pouch',B,leather,True,0,2)
    F=np.zeros((9,13,3))
    for i,s in enumerate(np.linspace(0,1,9)):
        for q,uu in enumerate(np.linspace(-1,1,13)):
            y=np.interp(s,[0,.2,.4,1],[.004,.030,.0455,.047]);h=np.interp(s,[0,.2,.4,1],[.008,.012,.0,-.036]);h-=.0*s;h+=(.012*uu*uu*s);F[i,q]=c+t*uu*(.039-.006*s*uu*uu)+n*(y-.012*abs(uu)**4)+z*h
    grid('flap',F,leather,False,.003,2);an=np.linspace(0,2*math.pi,13);kq=c+n*.052-z*.024;tubes('stud',[(np.array([kq-n*.004,kq,kq+n*.003]),[.006,.006,.002],[.006,.006,.002],np.tile(z,(3,1)))],brass,12).modifiers.new('s','SUBSURF').render_levels=2
def boots(v,m,sole,lace):
    top=.175;a,f=subd(v,FQ,1);fs1=np.repeat(FS,4);z=a[:,2];keep=(np.isin(fs1,[257,288]+list(range(316,323))))&(a[f][:,:,2].min(1)<top)
    u=np.unique(f[keep]);r=np.full(len(a),-1);r[u]=np.arange(len(u));F=r[f[keep]];p=a[u].copy();E=np.unique(np.sort(np.concatenate([F[:,[i,(i+1)%4]] for i in range(4)]),1),axis=0);dg=np.bincount(E.ravel(),minlength=len(p));toe=1-ss(-.115,-.085,p[:,1])
    def nor(p):
        t=obj('tmp',p,F);n=np.zeros(len(p)*3);t.data.vertices.foreach_get('normal',n);bpy.data.objects.remove(t);return n.reshape(-1,3)
    for it in range(90):
        q=np.zeros_like(p);np.add.at(q,E[:,0],p[E[:,1]]);np.add.at(q,E[:,1],p[E[:,0]]);w=(.12+.5*toe)*(1 if it<60 else .4)*(p[:,2]<top-.012);p+=w[:,None]*(q/dg[:,None]-p)
    n=nor(p);p+=n*(.0085+.007*toe+.004*ss(.08,.17,p[:,2]))[:,None];p[:,1]=np.where(p[:,1]<-.09,-.09+(p[:,1]+.09)*1.08,p[:,1])
    p+=n*(.0022*np.sin(p[:,2]*230+p[:,0]*40)*np.exp(-((p[:,2]-.085)/.022)**2))[:,None];p[:,2]=np.maximum(p[:,2],.010);o=obj('boots',p,F,m);s=o.modifiers.new('t','SOLIDIFY');s.thickness=.003;s.offset=1;o.modifiers.new('s','SUBSURF').render_levels=1
    from math import atan2
    for sd in(-1,1):
        q=p[(p[:,0]*sd>0)&(p[:,2]<.035)][:,:2];c=(q.max(0)+q.min(0))/2;A=np.arange(64)/64*2*math.pi;R=np.array([max(((q-c)@np.array([math.cos(x),math.sin(x)]))) for x in A])  # support function -> outline
        dR=np.gradient(np.r_[R[-1],R,R[0]])[1:-1]/(2*math.pi/64);ol=c+np.c_[R*np.cos(A)-dR*np.sin(A),R*np.sin(A)+dR*np.cos(A)];nn=np.c_[np.cos(A),np.sin(A)]
        G=np.array([np.c_[c+(ol-c)*.02,np.full(64,-.004)]]+[np.c_[ol+nn*o_,np.full(64,h)] for o_,h in((-.004,-.004),(.0015,-.002),(.003,.006),(.003,.013),(-.002,.016))]);grid('sole',G,sole,True,0,1)
        q=p[(p[:,0]*sd>0)&(abs(p[:,2]-.168)<.008)];c=q.mean(0);B=np.array([c+[np.cos(x)*np.ptp(q[:,0])/2,np.sin(x)*np.ptp(q[:,1])/2,0] for x in A[::2]]);B[:,2]=.172;P=np.stack([np.c_[(B-c)[:,:2]*k+c[:2],np.full(32,h)] for k,h in((1.02,.180),(1.12,.183),(1.16,.174),(1.15,.156),(1.10,.150),(1.02,.153))]);grid('bootcuff',P[::-1],m,True,0,2)
        bv=BVHTree.FromPolygons([V(x) for x in p],[tuple(map(int,x)) for x in F]);L=[];cx=np.mean(p[(p[:,0]*sd>0)&(p[:,2]<.12)][:,0]);
        for i,zz in enumerate(np.linspace(.055,.135,6)):
            row=[]
            for x in np.linspace(-.021,.021,11):
                yy=-.4;h=bv.ray_cast(V((cx+x,-.4,zz+(.012*(x/.021) if i%2 else -.012*(x/.021)))),V((0,1,0)))
                if h[0]:row.append(np.array(h[0])+np.array([0,-.0045,.001]))
            if len(row)>5:L.append((np.array(row),np.full(len(row),.0022),np.full(len(row),.0017),np.tile([0,-1,.3],(len(row),1))))
        tubes('bl',L,lace,8)
