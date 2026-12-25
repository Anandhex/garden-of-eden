from cloth import *
import head as H, hair as HR
CV=V0; CX=np.c_[abs(CV[:,0]),CV[:,1:]]
EDG=np.unique(np.sort(np.concatenate([FQ[:,[i,(i+1)%4]] for i in range(4)]),1),axis=0);DEG=np.bincount(EDG.ravel(),minlength=len(CV))
def nb(o,E=EDG,dg=DEG):
    a=np.zeros_like(o);np.add.at(a,E[:,0],o[E[:,1]]);np.add.at(a,E[:,1],o[E[:,0]]);return a/dg[:,None]
class Sc:
    """brushes placed in the woman's rest shape, applied to any body with the same mesh"""
    def __init__(s,v):s.p=v.copy();s.sg=np.where(CV[:,0]<0,-1.,1.);s.p[:,0]*=s.sg;s.base=s.p.copy()
    def C(s,c):c=np.array(c,float);i=np.linalg.norm(CX-c,axis=1).argmin();return s.base[i]+c-CX[i]
    def g(s,c,r):return np.exp(-(((CX-np.array(c))/np.array(r))**2).sum(1)*1.5)
    def mv(s,c,r,d):s.p+=s.g(c,r)[:,None]*np.array(d);return s
    def sc(s,c,r,k):s.p+=s.g(c,r)[:,None]*(s.p-s.C(c))*(np.array(k)-1);return s
    def out(s):s.p[abs(CV[:,0])<1e-5,0]=0;o=s.p.copy();o[:,0]*=s.sg;return o
W_=dict(sex='f',bone=1.0,eyein=.0045,eye=1.02,elh=1.00,azw=1.03,tilt=.17,nose=(.54,.70,.78),noseup=.004,muzzle=.008,mouth=(.86,1,.86),smile=.0062,jaw=-.17,chin=(0,-.011,-.010),cheek=.008,brow=.001,ear=.62,head=.93,lidtop=.09)
MAID=dict(bone=.75,eye=1.07,elh=1.05,lidtop=.06,tilt=.12,cheek=.010,nose=(.52,.66,.74),noseup=.0055,smile=.0075,jaw=-.14)
M_=dict(sex='m',bone=1.0,eye=.94,elh=.84,azw=1.04,tilt=.08,nose=(.76,.80,.92),noseup=.002,muzzle=.007,mouth=(1.0,1,.84),smile=.003,jaw=-.075,chin=(0,-.004,-.006),cheek=.003,brow=-.010,ear=.72,head=.95,lidtop=.10)
def make(P):
    m=P['sex']=='m';v=np.load(OUT+'base_m.npz')['v'].astype(float) if m else CV.copy();e0=np.array([.0407,-.0828,1.63]) if m else np.array([.0473,-.0785,1.4633])
    s=Sc(v);z=CX[:,2];x=CX[:,0];y=CX[:,1]
    ear=np.zeros(len(v));ear[np.unique(FQ[FS==29])]=1;a=s.C((.092,-.012,1.44));w=ear*ss(.078,.100,x);k=P['ear'];s.p+=w[:,None]*((s.p-a)*(np.array([k*.85,k,k])-1)+np.array([0,.004,-.004]))
    s.sc((0,0,1.52),(.16,.17,.10),(1.04,1.02,1.02));s.mv((0,0,1.60),(.12,.14,.06),(0,0,.006))
    jaw=(1-ss(1.345,1.425,z))*ss(1.30,1.335,z)*(1-ss(-.06,-.02,y));s.p[:,0]*=1+P['jaw']*jaw
    if not m:s.mv((.066,-.055,1.368),(.022,.03,.018),(.004,.0,-.001));s.mv((.055,-.105,1.375),(.02,.03,.018),(-.004,.003,0))
    s.mv((.066,-.100,1.418),(.030,.04,.022),(P['cheek']*.5,-P['cheek'],P['cheek']*.6));s.mv((0,-.128,1.338),(.028,.035,.022),P['chin'])
    nc=(0,-.139,1.421);C=s.C(nc);w=s.g(nc,(.040,.045,.026));s.p+=w[:,None]*(s.p-C)*(np.array(P['nose'])-1);s.mv((0,-.155,1.419),(.014,.02,.014),(0,-.004,P['noseup']));s.mv((0,-.141,1.445),(.012,.03,.026),(0,-.0035,0))
    s.mv((0,-.146,1.378),(.034,.03,.026),(0,P['muzzle'],0));s.sc((0,-.14,1.377),(.05,.04,.022),P['mouth']);s.mv((.030,-.13,1.378),(.012,.02,.014),(.003,.001,P['smile']))
    s.mv((.045,-.135,1.505),(.045,.03,.018),(0,P['brow'],P['brow']*.6));s.mv((0,-.14,1.545),(.07,.05,.04),(0,-.003,0))
    if m:s.mv((.072,-.055,1.362),(.028,.045,.028),(.009,-.002,-.005));s.mv((.022,-.125,1.338),(.02,.03,.02),(.006,-.002,0));s.sc((0,-.02,1.33),(.10,.10,.05),(1.03,1.0,1))
    q=s.p-e0;r=np.linalg.norm(q,axis=1);az=np.arctan2(q[:,0],-q[:,1]);el=np.arcsin(np.clip(q[:,2]/np.maximum(r,1e-6),-1,1));w=np.exp(-((az/1.25)**4+(el/1.0)**4))*(1-ss(R0*1.35,R0*2.1,r))*(q[:,1]<.01)*(z>1.36)
    e=P['elh'];el2=el*(1+(np.where(el>0,e,1+(e-1)*.75)-1)*w)+P['tilt']*w*np.clip(az,-1,1)-P['lidtop']*w*ss(.05,.5,el)*(1-ss(.8,1.2,el));az2=az*(1+(P['azw']-1)*w)
    s.p=e0+np.c_[r*np.cos(el2)*np.sin(az2),-r*np.cos(el2)*np.cos(az2),r*np.sin(el2)];k=P['eye'];d=np.linalg.norm(s.p-e0,axis=1);w=(1-ss(R0*1.15,R0*2.3,d))*(z>1.34);s.p=e0+(s.p-e0)*(1+(k-1)*w)[:,None]
    ei=P.get('eyein',0);w=np.exp(-((np.linalg.norm(s.p-e0,axis=1)/(R0*1.9))**4))*(z>1.36);s.p[:,0]-=ei*w;e0=e0-np.array([ei,0,0])
    o=s.out();X=np.c_[abs(o[:,0]),o[:,1:]];dl=np.linalg.norm(X-e0,axis=1);c=CX
    w=(z>1.32)*(1-ss(-.085,-.045,y))*ss(R0*k*1.18,R0*k*1.42,dl)*(1-np.exp(-(((c-[0,-.15,1.377])/[.045,.05,.026])**2).sum(1)**2))*(1-.95*np.exp(-(((c-[0,-.158,1.418])/[.019,.04,.018])**2).sum(1)**2))
    for _ in range(6 if m else 9):o=o+(.5*w)[:,None]*(nb(o)-o)
    # facial bones, after the smoothing so they stay readable; the eyes are left alone
    bo=P.get('bone',0)
    if bo:
        s.p=np.c_[abs(o[:,0]),o[:,1:]];p0=s.p.copy()
        if m:
            s.mv((.078,-.082,1.434),(.022,.034,.011),(.0042,-.0034,.0012));s.mv((.064,-.100,1.398),(.022,.030,.016),(-.0050,.0046,0))   # cheekbone, hollow under it
            s.mv((.040,-.138,1.493),(.034,.030,.010),(0,-.0050,-.0010));s.mv((0,-.140,1.478),(.014,.030,.010),(0,.0022,0));s.mv((.088,-.075,1.490),(.018,.030,.020),(-.0030,0,0))   # brow ridge, root of the nose, temple
            s.sc((0,-.150,1.440),(.020,.040,.020),(.74,1,1));s.mv((0,-.152,1.447),(.009,.030,.014),(0,-.0032,0));s.mv((.015,-.150,1.412),(.007,.020,.007),(.0010,-.0006,0))   # bridge, wings
            s.mv((.080,-.040,1.366),(.018,.030,.014),(.0022,0,-.0020));s.mv((.052,-.095,1.348),(.026,.030,.010),(.0020,-.0020,-.0020));s.mv((.012,-.132,1.340),(.014,.026,.013),(.0015,-.0045,-.0010));s.mv((0,-.138,1.356),(.022,.026,.006),(0,.0030,0))   # jaw corner, jaw line, chin, dip under the lip
        else:
            s.mv((.076,-.084,1.436),(.021,.032,.011),(.0030,-.0030,.0012));s.mv((.064,-.098,1.398),(.022,.030,.016),(-.0052,.0042,0))
            s.mv((.042,-.136,1.494),(.032,.030,.010),(0,-.0022,0));s.mv((0,-.140,1.478),(.012,.030,.010),(0,.0014,0))
            s.sc((0,-.150,1.440),(.018,.040,.020),(.76,1,1));s.mv((0,-.152,1.447),(.008,.030,.014),(0,-.0022,0));s.mv((.013,-.150,1.412),(.006,.020,.006),(.0008,-.0005,0))
            s.mv((.074,-.040,1.366),(.018,.030,.014),(.0002,0,-.0008));s.mv((.050,-.095,1.350),(.024,.030,.012),(-.0024,0,.0006));s.mv((0,-.134,1.340),(.014,.026,.013),(0,-.0030,-.0006));s.mv((0,-.138,1.356),(.020,.026,.006),(0,.0022,0))
        s.p=p0+(s.p-p0)*(bo*ss(R0*k*1.22,R0*k*1.65,dl))[:,None];o=s.out()
        for _ in range(1):o=o+(.35*w)[:,None]*(nb(o)-o)
    # body shape
    X=np.c_[abs(o[:,0]),o[:,1:]]
    if not m:
        leg=(1-ss(.72,.84,z));hz=np.exp(-((z-.80)/.13)**2)*(x<.19);o[:,0]*=1-.05*hz
    if P.get('after'):o=P['after'](o)
    hc=np.array([0,-.005,np.interp(1.352,[1.288,1.364],[1.432,1.524]) if m else 1.352]);w=ss(1.325,1.375,z)*np.where(x<.17,1,0);h=P['head'];o=hc+(o-hc)*(1+(h-1)*w)[:,None];nk=P.get('neck',0);o[:,2]-=nk*ss(1.270,1.335,z)*(x<.17)
    B=type('B',(),{})();B.P=P;B.m=m;B.v=o;B.e=hc+(e0-hc)*h-[0,0,nk];B.R=R0*k*h;B.a,B.f=subd(o,FQ,2);B.z,_=subd(CV,FQ,2);B.a1,B.f1=subd(o,FQ,1);B.c1,_=subd(CV,FQ,1);B.fs1=np.repeat(FS,4)
    t=(x<.125)&(z>.80)&(z<1.33)&(abs(y)<.13);i=np.argsort(z[t]);zz=z[t][i];aa=o[t][i,2];bz=np.linspace(.80,1.32,40);B.zt=(bz,np.array([aa[abs(zz-q)<.012].mean() for q in bz]));B.zm=lambda q:np.interp(q,B.zt[0],B.zt[1])+np.minimum(np.asarray(q)-B.zt[0][0],0)
    B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);B.hs=h;B.c2b=lambda q:(lambda i:B.a1[i]+(np.array(q,float)-B.c1[i]))(np.linalg.norm(B.c1-np.array(q,float),axis=1).argmin());B.sk=hc+((np.array([0,-.012,1.678]) if m else np.array([0,-.012,1.50]))-hc)*h-[0,0,nk]
    tmp=obj('tmp',B.a1,B.f1);n=np.zeros(len(B.a1)*3);tmp.data.vertices.foreach_get('normal',n);B.n1=n.reshape(-1,3);bpy.data.objects.remove(tmp);return B
def skinmat():
    m=mat('skin',vc='Col',rough=.55,sss=.14,spec=.35);return m
def ao(m,dist=.03,col='#3a1c18',amt=.55):
    """darken the creases, as a painter would"""
    n=m.node_tree.nodes;l=m.node_tree.links;B=n['Principled BSDF'];i=B.inputs['Base Color'];a=n.new('ShaderNodeAmbientOcclusion');a.inputs['Distance'].default_value=dist;a.samples=6;mr=n.new('ShaderNodeMapRange');mr.inputs[1].default_value=.35;mr.inputs[2].default_value=.95;mr.inputs[3].default_value=amt;mr.inputs[4].default_value=0;l.new(a.outputs['AO'],mr.inputs[0]);x=n.new('ShaderNodeMix');x.data_type='RGBA';x.blend_type='MULTIPLY'
    l.new(mr.outputs[0],x.inputs['Factor'])
    if i.links:l.new(i.links[0].from_socket,x.inputs[6])
    else:x.inputs[6].default_value=i.default_value
    x.inputs[7].default_value=(*lin(col),1);l.new(x.outputs[2],i);return m
def lidpaint(B,c):
    e=B.e;p=np.c_[abs(B.a[:,0]),B.a[:,1:]];d=np.linalg.norm(p-e,axis=1)/B.R;up=ss(-.1,.5,(p[:,2]-e[2])/B.R);return mix(c,lin(B.P.get('lidc','#8a4a3e' if not B.m else '#80513f')),B.P.get('lid',1)*(.55 if not B.m else .3)*up*(1-ss(1.05,1.55,d))*(p[:,1]<e[1]))
def person(B,skin_='#e3a988',lip=None,iris=None,hairc='#2a130b',browt=1.0,browh=.86,lash=1,freck=.0,stub=0,look=(0,0),browtilt=.0):
    o=obj('body',B.a,B.f,ao(skinmat(),.02,'#8a3a2a',.45));lip=lip or('#b5524e' if not B.m else '#b06a55');c,m=skin(B.z,skin_,'#e2857a' if not B.m else '#c9674c',lip,freck);
    if B.m or B.P.get('blush'):c0,_=skin(B.z,skin_,B.P.get('blush','#c97a5c'),lip,freck);c=c0
    c=lidpaint(B,c)
    if stub:
        x,y,z=abs(B.z[:,0]),B.z[:,1],B.z[:,2];w=beardmask(B.z);c=mix(c,lin('#5b4034'),stub*w)
    vcol(o,c);H.E0=B.e.copy();H.R0=B.R/1.0
    ey=[eyeball(s,B.R,look,iris or('#10160d','#33502f','#86a35a')) for s in(-1,1)]
    feat(B,hairc,browt,browh,lash,browtilt);return o
def feat(B,hair,bt,bh,lash,btilt):
    R=B.R;e=B.e;bvh=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);dk=mat('lash',(.012,.006,.005),.6,spec=.2);br=mat('brow',lin(hair),.6,spec=.2)
    for sd in(-1,1):
        up,lo=lids(bvh,sd,R);ue=sm(up[:,1]);a=up[:,0];n=len(a);u=(a-a[0])/(a[-1]-a[0]);S=np.array([sd,1,1]);L=[]
        rim=[]
        for aa_,ee_ in zip(a,ue):
            dd=V((sd*math.cos(ee_+.05)*math.sin(aa_),-math.cos(ee_+.05)*math.cos(aa_),math.sin(ee_+.05)));hh=bvh.ray_cast(V(e*S)+dd*R*2.2,-dd);rim.append((hh[0]-V(e*S)).length if hh[0] else R*1.05)
        rim=sm(np.clip(np.array(rim),R*1.02,R*1.30),6)+R*.012
        p=onball(sd,a,ue+.012,rim);w=R*((.016+.040*B.P.get('wing',1)*ss(.1,.85,u)) if lash else np.full(n,.022))*np.clip((1-u)*12,.3,1)*np.clip(u*7,.12,1);L.append((p,w,w*.7,p-e*S))
        if lash and B.P.get('wing',1):   # one swept wing and three soft clumps, drawn as shapes rather than single hairs
            for i0,ln,dr in((n-1,.24,.42),(int(.91*n),.18,.62),(int(.80*n),.12,.85)):
                t=np.linspace(0,1,8);aa=a[i0]-.03+ln*t*.9;ee=ue[i0]+.02+ln*dr*t**1.6;q=onball(sd,aa,ee,rim[i0]+R*.20*np.sin(t*1.5));ww=R*.036*(1-t)**.8+1e-5;L.append((q,ww,ww*.5,q-e*S))
        tubes('lash',L,dk);rs=np.random.RandomState(3);Q=[]
        def surf(x,z):
            h=bvh.ray_cast(V((sd*x,-1,z)),V((0,1,0)));return np.array(h[0]),np.array(h[1])
        T=np.linspace(0,1,22);x=e[0]+R*(-.62+1.62*T);z=e[2]+R*(bh+btilt*(T-.3)+.30*np.sin(np.minimum(T,1)*math.pi*.80)-.10*T);S_=[surf(i,j) for i,j in zip(x,z)];p=np.array([s[0]+s[1]*.0006 for s in S_]);nn=np.array([s[1] for s in S_]);w=R*.115*bt*ss(-.05,.38,T)**.8*(1-ss(.50,1.03,T)*.94);Q.append((p,np.full(22,1)*w*.95,w*.42,nn))
        for i in range(16):
            t0=rs.uniform(0,.8);k=np.linspace(0,1,6);t=np.clip(t0+.2*k,0,1);o=rs.uniform(-.8,.8)*np.interp(t0,T,w);xx=np.interp(t,T,x);zz=np.interp(t,T,z)+o*(1-.6*k)+(R*.05*(1-t0)*k if t0<.2 else 0);sf=[surf(i_,j_) for i_,j_ in zip(xx,zz)];q=np.array([s[0]+s[1]*(.0012+R*.03*bt*np.sin(kk*3)) for s,kk in zip(sf,k)]);ww=R*.026*bt*(1-k**2)+1e-5;Q.append((q,ww,ww,np.array([s[1] for s in sf])))
        tubes('brow',Q,br,8).modifiers.new('s','SUBSURF').render_levels=1
def beardmask(z):
    x,y,Z=abs(z[:,0]),z[:,1],z[:,2];w=(1-ss(1.385,1.402,Z+.0*x-.30*np.clip(x-.03,0,.04)-.45*np.maximum(x-.07,0)))*ss(1.318,1.335,Z)*(1-ss(-.02,-.008,y));w=np.maximum(w,np.exp(-((Z-1.4015)/.006)**4)*(1-ss(.030,.040,x))*(y<-.11));side=np.exp(-((y+.034)/.012)**4)*ss(1.36,1.38,Z)*(1-ss(1.46,1.47,Z))*(x>.07);w=np.maximum(w,side);lipz=np.exp(-((x/.034)**2+((Z-1.3755)/.0165)**2)**3);return np.clip(w*(1-lipz),0,1)
def beardfield(z,wide=0):
    """how far inside the beard a point of the skin is, in metres, below zero outside: (whole, moustache)"""
    x,y,Z=abs(z[:,0]),z[:,1],z[:,2]
    top=np.interp(y,[-.140,-.125,-.112,-.095,-.075,-.055,-.042,-.030],[1.356,1.366,1.3835,1.387,1.392,1.405,1.436,1.478])+wide
    b=np.minimum(top-Z,np.minimum((Z-np.interp(y,[-.12,-.06,-.02],[1.318,1.322,1.345]))*1.0,-.018-y));b=np.where(Z>1.40,np.minimum(b,.0135-abs(y+.034)),b)
    mo=1-np.sqrt((x/.0385)**2+((Z-1.3745)/np.where(Z>1.3745,.0125,.0160))**2);b=np.minimum(b,-mo*.022)
    c=np.interp(x,[0,.012,.028,.042,.052],[1.3942,1.3935,1.3880,1.3740,1.3560]);hw=np.interp(x,[0,.004,.015,.035,.052],[.0050,.0060,.0075,.0078,.006]);u=np.minimum(hw-abs(Z-c),(.054-x));u=np.where(y<-.085,u,-1)
    return np.maximum(b,u),u

