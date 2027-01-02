"""clothes for the seasons that go over whatever someone wears: a wool coat, a fur coat, a cloak and its hood, made on the bare man or woman in the game's own rest pose. usage: b.sh wraps.py wool_m   (then wrapfit.py hangs them on everyone)"""
import os,sys,time;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from pose import *
from parts import *
T0=time.time();tk=lambda s:print('>>',s,round(time.time()-T0,1),flush=True)
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
key=sys.argv[-1];kind_,sx=key.split('_');G=os.path.dirname(os.path.abspath(__file__))+'/game/';D=np.load(G+('man' if sx=='m' else 'maid')+'_rest.npz')
U=np.array([[-1.,0,0],[0,0,1],[0,-1,0]])
class Bd:pass
B=Bd();SEE=D["q"]@U;B.m=sx=='m';B.a1=D['r']@U;B.f1=D['f'];B.c1=D['c'];B.fs1=D['fs']
_o=obj('n',B.a1,B.f1);nn=np.zeros(len(B.a1)*3);_o.data.vertices.foreach_get('normal',nn);B.n1=nn.reshape(-1,3);bpy.data.objects.remove(_o)
B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);z=B.c1[:,2];x=abs(B.c1[:,0]);y=B.c1[:,1];t=(x<.125)&(abs(y)<.13);bz=np.linspace(.12,1.32,70);ty=np.where(z<.8,x<.2,t);B.zt=(bz,np.array([B.a1[ty.astype(bool)&(abs(z-q)<.014)][:,2].mean() for q in bz]));B.zm=lambda q:np.interp(q,*B.zt)
wool=cloth_('wool','#6d6a63');woold=cloth_('woold','#5c5953');hide=wearmat('hide','#43342a',.86,'#6d5743',.35,.5,220);lea=leather('lea','#4a2f1e');horn=leather('horn','#cdb48a','#efe0bd');gd=gold();cape=cloth_('cape','#5a6a52');caped=cloth_('caped','#4b5944')
fur=cloth_('furm','#5b412c');fur1=cloth_('fur1','#8f6d4c');fur2=cloth_('fur2','#bd9c74');bone_=arm_s(B.c1)
def smooth(P,n,k=.5,m=None):
    for _ in range(n):
        q=nb(P.p,P.E,P.dg);i=np.ones(len(P.p),bool) if m is None else m;P.p[i]+=k*(q-P.p)[i]
def normals(P):
    t=obj('t',P.p,P.F);n=np.zeros(len(P.p)*3);t.data.vertices.foreach_get('normal',n);bpy.data.objects.remove(t);return n.reshape(-1,3)
def creases(P,much=1.):
    """the folds thick cloth keeps: slanting rings where an arm bends and above the cuff, pulls from the armpit, soft pleats that bag over the belt"""
    from mathutils import kdtree
    kt=kdtree.KDTree(len(B.a1));[kt.insert(V(p),i) for i,p in enumerate(B.a1)];kt.balance();ix=np.array([kt.find(V(p))[1] for p in P.p]);c=B.c1[ix];n=normals(P);p=P.p;AS=np.array([.135,.01,1.235]);AE=np.array([.325,-.012,.875]);AD=(AE-AS)/np.linalg.norm(AE-AS)
    at=lambda c:(np.c_[abs(c[:,0]),c[:,1:]]-AS)@AD;off=lambda c,s:np.linalg.norm(np.c_[abs(c[:,0]),c[:,1:]]-AS-s[:,None]*AD,axis=1);s=at(c);arm=ss(.02,.07,s)*(off(c,s)<.115)*(abs(c[:,0])>.128);sb=at(B.c1);ab=(off(B.c1,sb)<.115)&(abs(B.c1[:,0])>.128);h=np.zeros(len(p));rs=np.random.RandomState(6);ridge=lambda x:(.5+.5*np.cos(x))**1.7-.36
    for sd in(-1,1):
        q=np.linspace(0,.36,19);m=ab&(np.sign(B.c1[:,0])==sd);C=np.array([B.a1[m&(abs(sb-a)<.014)].mean(0) for a in q]);i=(np.sign(c[:,0])==sd)&(arm>0);ce=np.stack([np.interp(s[i],q,C[:,a]) for a in range(3)],1);d=p[i]-ce;ax=C[-1]-C[0];ax/=np.linalg.norm(ax);e1=np.cross(ax,[0,1.,0]);e1/=np.linalg.norm(e1);e2=np.cross(ax,e1);f=np.arctan2(d@e1,d@e2);t=s[i]
        wob=.5*np.sin(2*f+1+sd)+.35*np.sin(3*f+2.2);x1=t/.034*2*math.pi+1.5*np.sin(f+.6*sd)+wob;x2=t/.021*2*math.pi+1.1*np.sin(f-1.2)+wob*1.3;el=np.exp(-((t-.185)/.050)**2)*(.45+.55*(.5+.5*np.cos(f-.4*sd)));cu=ss(.235,.275,t)*(1-ss(.315,.335,t))*(.6+.4*np.sin(2*f+.5));h[i]+=arm[i]*(.0150*el*ridge(x1)+.0105*cu*ridge(x2)+.0040*ridge(f*3+t*26+sd))
    tr=1-np.clip(arm*1.6,0,1);z_=p[:,2];a=np.arctan2(p[:,0],-p[:,1]);zb=B.zm(.985);u=np.clip((z_-zb)/max(B.zm(1.20)-zb,.1),0,1.3);jit=.35*np.sin(3*a+1)+.3*np.sin(5*a+2.3);h+=tr*(.0135*(1-ss(.10,.75,u))*ridge(13*a+jit*3+u*1.4*np.sin(a*2))+.0060*(1-ss(.55,1.0,u))*ridge(21*a+5*jit))
    for sd in(-1,1):   # from the armpit down across the chest and the back
        o=np.array([sd*.150,0,B.zm(1.155)]);d=p-o;fr=np.sign(p[:,1]);r=np.linalg.norm(d[:,[0,2]],axis=1);an=np.arctan2(d[:,2],-sd*d[:,0]);h+=.0115*tr*np.exp(-((r-.078)/.040)**2)*ss(.030,.065,r)*ridge(an*6.5+.8*fr+12*r)*(np.sign(p[:,0])==sd)*ss(.02,.05,abs(p[:,1]))
    for _ in range(1):h=(h+nb(h[:,None]*[1,1,1],P.E,P.dg)[:,0])/2
    P.p=P.p+n*(h*much*ss(0,3,P.edge))[:,None]
def coat(m,sl=.340,out=.014):
    """thick cloth: it bridges what lies under it and stands off, so that no muscle shows through"""
    P=shirt(B,m,sl=sl,bottom=.93,puff=.012,grow=-.13,frames=26,v=.01);smooth(P,2,.4);smooth(P,22 if B.m else 34,.5,P.edge>1);P.p+=normals(P)*out*(ss(0,2,P.edge)*.7+.3)[:,None];
    # the folds need closer points than the cloth was cut with
    t=obj('fine',P.p,P.F,m);t.modifiers.new('s','SUBSURF').render_levels=1;t.modifiers[-1].levels=1;me=bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get()));bpy.data.objects.remove(t);Q=Piece();Q.p=np.array([v.co for v in me.vertices]);Q.F=np.array([list(f.vertices) for f in me.polygons]);Q.E=np.array([list(e.vertices) for e in me.edges]);Q.dg=np.bincount(Q.E.ravel(),minlength=len(Q.p))
    from mathutils import kdtree
    kt=kdtree.KDTree(len(P.p));[kt.insert(V(p),i) for i,p in enumerate(P.p)];kt.balance();Q.edge=P.edge[[kt.find(V(p))[1] for p in Q.p]];creases(Q,1. if kind_=='wool' else .6);o=build(Q,'coat',m,.005,1);return P,o
def tuft(pts,nor,down,ln,wd,m,name,seed=0):
    """short locks of fur: a leaf of six faces each, laid along the skin and curling off it"""
    rs=np.random.RandomState(seed);v=[];f=[]
    for p,n,d in zip(pts,nor,down):
        d=d+rs.normal(0,.20,3);d-=n*(d@n);d/=np.linalg.norm(d)+1e-9;s=np.cross(n,d);L=ln*rs.uniform(.7,1.3);w=wd*rs.uniform(.8,1.2);b=len(v)
        for t,ww,h in((0,.8,.0),(.35,1.,.20),(.75,.70,.22),(1.,.05,.08)):
            c=p+d*L*t+n*L*h;v+=[c-s*w*ww,c+n*w*.55*(1-t*.6),c+s*w*ww]
        for i in range(3):
            for j in(0,1):f.append((b+i*3+j,b+i*3+j+1,b+i*3+4+j,b+i*3+3+j))
        f.append((b+0,b+3,b+6,b+9));f.append((b+2,b+5,b+8,b+11))
    return obj(name,np.array(v),f,m)
def furry(name,Gd,m,wrap=True,ln=.030,wd=.0065,dens=1,seed=1,fat=.012,down=None):
    """a band of fur over a grid of points"""
    n,k=Gd.shape[:2];du=np.gradient(Gd,axis=0);dv=(np.roll(Gd,-1,1)-np.roll(Gd,1,1)) if wrap else np.gradient(Gd,axis=1);N=np.cross(dv,du);N/=np.linalg.norm(N,axis=2)[...,None]+1e-9;ce=Gd.mean((0,1));sg=np.sign(((Gd-ce)*N).sum());N*=sg or 1
    prof=np.sin(np.linspace(.12,1,n)*math.pi)**.5 if n>2 else np.ones(n);Gf=Gd+N*(fat*prof)[:,None,None];grid(name,Gf,m,wrap,.004,1);
    FUR[name+'#%d'%len(FUR)]=(Gf,N,ln,wrap,np.array(down if down is not None else (0,0,0.)));return Gf
FUR={}   # laid out for wrapbake.py, which paints it and sets single strands on it
def envelope(objs,k,zs,far=.40,arms=True,oy=-.01):
    W=Waist(B,objs);A=np.arange(k)/k*2*math.pi;R=np.zeros((len(zs),k))
    for i,zz in enumerate(zs):
        for j,a in enumerate(A):
            d=V((math.sin(a),-math.cos(a),0));best=0
            for t in W.t:
                o=V((0,oy,zz));r=0;h=t.ray_cast(o,d,far)
                while h[0] is not None:
                    r+=h[3]
                    if arms or r<.21:best=max(best,r)
                    r+=.001;h=t.ray_cast(o+d*r,d,far-r)
            R[i,j]=best
    return A,R
def front(o,zs,x0,off):   # points on the coat's front, seen from ahead
    dg=bpy.context.evaluated_depsgraph_get();ts=[BVHTree.FromObject(q,dg) for q in o];r=[]
    for zz in zs:
        h=[t.ray_cast(V((x0,-1,zz)),V((0,1,0)),2) for t in ts];h=[q for q in h if q[0] is not None];b=min(h,key=lambda q:q[3]);r.append((np.array(b[0])+[0,-off,0],np.array(b[1])))
    return np.array([a for a,_ in r]),np.array([b if b[1]<0 else -b for _,b in r])
def collar(m,r0,h,w,n=16,k=96,oy=0,drop=.05,name='collar',over=None,lift=.019):
    """stands round the neck and turns down; its outer half lies on the coat 'over', so that no gap shows between them"""
    c=B.a1[(abs(z-1.30)<.008)&(x<.07)].mean(0);A=np.arange(k)/k*2*math.pi;C=np.zeros((n,k,3));zb=B.zm(1.262)
    for i in range(n):
        u=i/(n-1);up=np.sin(min(u*2.1,1)*math.pi/2);rr=r0+w*max(0,(u-.42)/.58)**1.0+.010*u;zz=zb+h*up-drop*max(0,(u-.5)/.5)**1.4;f=np.maximum(np.cos(A),0);C[i]=np.c_[np.sin(A)*rr*1.10,c[1]+oy-np.cos(A)*rr*(.98+.10*f),zz-.020*f**2-.006*np.sin(3*A)*u]
    if over is not None:
        t=BVHTree.FromObject(over,bpy.context.evaluated_depsgraph_get());out=np.zeros((n,k))
        for i in range(n):
            u=i/(n-1)
            if u<.45:continue
            for j in range(k):   # as high as the coat is below it
                p=C[i,j];h=t.ray_cast(V((p[0],p[1],p[2]+.09)),V((0,0,-1)),.30)
                if h[0] is not None:out[i,j]=max(h[0].z+lift*(1.1-.5*u)-p[2],0) if u<.95 else h[0].z+lift*.5-p[2]
        for _ in range(40):out=(np.roll(out,1,1)+2*out+np.roll(out,-1,1))/4
        C[...,2]+=np.clip(out,-.05,.07)*ss(.45,.75,np.linspace(0,1,n))[:,None]
    return C
obs0=set(bpy.data.objects)
if kind_ in('wool','fur'):
    m=wool if kind_=='wool' else hide;P,o=coat(m);tk('coat');W=Waist(B,[o]);z1=.47 if kind_=='wool' else .50
    S=skirt(B,W,m,None,z0=.985,z1=z1,fl=.085 if B.m else .115,folds=9,lift=.007,seed=4,name='coatskirt',grow=.75);so=bpy.data.objects['coatskirt'];W2=Waist(B,[o,so]);beltk(W2,.985,.019,lea,gd,.007,(0,.004),riv=0);tk('skirt')
    ov=(P.p,P.F);zf=np.linspace(B.zm(1.235),B.zm(z1+.012),60)
    if kind_=='wool':
        for xx in(.030,):q,n_=front([o,so],zf,xx,.0022);tubes('placket',[(q,np.full(60,.0030),np.full(60,.0026),n_)],woold,8).modifiers.new('s','SUBSURF').render_levels=1
        zt=np.linspace(B.zm(1.160 if B.m else 1.205),B.zm(1.02),4 if B.m else 5);q,n_=front([o],zt,.030,.0075)
        for p in q:
            tubes('toggle',[(np.array([p+[-.017,0,.001],p+[0,-.004,0],p+[.017,0,-.001]]),[.0035,.0058,.0035],[.0035,.0058,.0035],np.tile([0,-1.,0],(3,1)))],horn,8).modifiers.new('s','SUBSURF').render_levels=1
            for sg in(-1,1):
                e_,_=front([o],[p[2]+.0045,p[2]-.0045],.030+sg*.044,.0018);g_,_=front([o],[p[2]],.030+sg*.052,.0012);tubes('loop',[(np.array([p+[sg*.003,.0005,.0035],p*.5+e_[0]*.5+[0,-.001,0],e_[0],g_[0],e_[1],p*.5+e_[1]*.5+[0,-.001,0],p+[sg*.003,.0005,-.0035]]),[.0017]*7,[.0017]*7,np.tile([0,-1.,0],(7,1)))],lea,6)
        C=collar(wool,.064 if B.m else .054,.052,.078,n=20,drop=.080,over=o);grid('collar',C,wool,True,.006,2);nn_=C[-1]-C[-1].mean(0);nn_/=np.linalg.norm(nn_,axis=1)[:,None];ring(C[-1],nn_,woold,'collaredge',.0024)
        for sd in(-1,1):
            C=Limb(B,'arm',sd,ov).loft([(.292,.006),(.294,.013),(.315,.015),(.338,.016),(.342,.009)],56);grid('cuff',C,woold,True,.004,2)
        ring(S[-1]*[1,1,1]+0,np.c_[S[-1][:,:2]-S[-1][:,:2].mean(0),0*S[-1][:,2]]/.25,woold,'hem',.0050,.5)
    else:
        C=collar(fur,.068 if B.m else .058,.046,.094,n=18,drop=.080,over=o);furry('furcollar',C,fur,True,.040,.0085,1.0,2,.016)
        for sd in(-1,1):
            C=Limb(B,'arm',sd,ov).loft([(t,.006) for t in np.linspace(.285,.345,7)],56);furry('furcuff',C,fur,True,.024,.0062,1.0,3+sd,.010)
        k_=S.shape[1];H=np.array([S[-6]*(1-u)+S[-1]*u for u in np.linspace(0,1.05,6)]);furry('furhem',H,fur,True,.028,.0078,.9,7,.011)
        q0,n0=front([o,so],zf,.004,.001);Gp=np.stack([front([o,so],zf,xx,.002)[0] for xx in(-.014,.002,.018,.034,.048)],1);furry('furfront',Gp.transpose(1,0,2)[:, :, :],fur,False,.024,.0062,.9,9,.008,down=(0,0,-1.))
elif kind_=='cloak':
    k,n=150,44;zs=np.linspace(B.zm(1.285),B.zm(.24),n);A,R=envelope([],240,zs,.34);As=A
    Gd=np.zeros((n,k,3));prev=np.zeros(k);rs=np.random.RandomState(3);jit=sm(rs.normal(0,1,k),10);jit/=abs(jit).max()
    for i,zz in enumerate(zs):
        t=i/(n-1);e0=.36+1.36*ss(.02,.30,t)**.8+.14*t;a=np.linspace(e0,2*math.pi-e0,k);r=np.interp(a,np.r_[As,2*math.pi],np.r_[R[i],R[i][0]]);r=np.maximum(sm(r,5),0);r=np.maximum(r,.058)
        r=np.maximum(r+.018,prev*.992+.0008+.0030*t);r=sm(r,4);prev=r.copy();u=np.linspace(0,1,k);am=(.0045+.0195*t**.8);ph=(u-.5)*2*math.pi*6.5+1.4*jit;fo=am*(np.sin(ph)+.3*np.sin(2*ph+1))*ss(.03,.26,t);r=r+fo+am*.5
        Gd[i]=np.c_[np.sin(a)*r,-.01-np.cos(a)*r,zz+.006*np.sin(ph)*t*0+.010*jit*t**4]
    for _ in range(14):Gd[1:-1]=(Gd[:-2]+2*Gd[1:-1]+Gd[2:])/4   # the cloth falls from the shoulder in one curve, with no step where the arm is
    G0=[]
    for u in np.linspace(1,0,8)[:-1]:   # the yoke: from the edge at the shoulders in to the neck, so that nothing worn below shows between cloak and hood
        g=Gd[0].copy();g[:,:2]=(g[:,:2]-[0,-.005])*(1-.62*u)+[0,-.005];g[:,2]+=.030*math.sin(u*math.pi/2);G0.append(g)
    grid('cape',np.concatenate([np.array(G0),Gd]),cape,False,.004,2);YOKE=Gd[0][:,2].max()+.0015;bd=np.r_[Gd[:,0],Gd[-1,1:-1],Gd[:,-1][::-1]];nn_=bd-[0,-.01,0];nn_[:,2]=0;nn_/=np.linalg.norm(nn_,axis=1)[:,None];tubes('capehem',[(bd+nn_*.002,np.full(len(bd),.0042),np.full(len(bd),.0032),nn_)],caped,8).modifiers.new('s','SUBSURF').render_levels=1;tk('cape')
    a,b=Gd[2,0],Gd[2,-1];mid_=(a+b)/2+[0,-.010,-.012];tubes('chain',[(np.array([a+[0,-.006,0],a*.6+b*.4+[0,-.012,-.016],b*.6+a*.4+[0,-.012,-.016],b+[0,-.006,0]]),[.0032]*4,[.0032]*4,np.tile([0,-1.,0],(4,1)))],gd,8).modifiers.new('s','SUBSURF').render_levels=2
    rivets(np.array([a+[0,-.007,0],b+[0,-.007,0]]),np.array([[0,-1.,.1]]*2),gd,.015,'brooch')
elif kind_ in('hood','hooddown'):
    if kind_=='hooddown':
        C=cowl(B,cape,None,1.05,seed=5,vpt=.010);
    else:
        q=D['q']@U;pt=D['pt'];tr=D['tr'];hd=BVHTree.FromPolygons([V(p) for p in q],[tuple(map(int,f)) for f in tr[np.isin(pt[tr[:,0]],[0,2])]]);k,n=96,64;hz_=q[np.isin(pt,[0,2])][:,2].max()+.016;z0=B.zm(1.245);brow=B.a1[(abs(z-1.500)<.006)&(x<.02)&(y<-.1)][:,2].mean() if ((abs(z-1.500)<.006)&(x<.02)&(y<-.1)).any() else hz_-.10;hp=q[np.isin(pt,[0,2])];hp=hp[(hp[:,2]>brow-.01)&(abs(hp[:,0])<.05)];oc=(hp[:,1].min()+hp[:,1].max())/2;OY=lambda f:-.005+(oc+.005)*ss(.12,.42,f);Gd=np.zeros((n,k,3));tt=np.linspace(0,1,n);R_=np.zeros((n,k));Z_=np.zeros(n)
        fb=(brow-z0)/(hz_-z0);arch=lambda f:(.10+1.02*ss(.06,.30,f))*np.sqrt(np.clip(1-(max(f-fb+.10,0)/.33)**2,0,1))+.001   # the opening ends in a round arch over the forehead, and above it the cloth is whole
        for i,t_ in enumerate(tt):   # from the shoulders up to the crown, open before the face
            zz=z0+(hz_-z0)*np.sin(t_*math.pi/2)**1.0;Z_[i]=zz;f=(zz-z0)/(hz_-z0);a0=arch(f);oy=OY(f);A=np.linspace(a0,2*math.pi-a0,k)
            for j,a in enumerate(A):
                d=V((math.sin(a),-math.cos(a),0));o_=V((0,oy,min(zz,hz_-.022)));r=0;best=.05;h=hd.ray_cast(o_,d,.3)
                while h[0] is not None:
                    r+=h[3]
                    if r<.20:best=max(best,r)
                    r+=.001;h=hd.ray_cast(o_+d*r,d,.3-r)
                R_[i,j]=min(best,.165)
            bk=np.maximum(-np.cos(A),0);cap_=np.sqrt(np.clip(1-((zz-(hz_-.105))/.106)**2,0,1)) if zz>hz_-.105 else 1.;R_[i]=(np.maximum(sm(R_[i],3),.084)+.013+.014*bk**2*ss(.30,.62,f)*(1-ss(.80,1,f)))*max(cap_,.03)
        for i in range(n-2,-1,-1):R_[i]=np.maximum(R_[i],R_[i+1]*.994)   # cloth hangs down from where it is widest
        for i in range(n):
            f=(Z_[i]-z0)/(hz_-z0);a0=arch(f);oy=OY(f);A=np.linspace(a0,2*math.pi-a0,k);R_[i]+=.040*(1-ss(0,.30,f))*(.55+.45*abs(np.sin(A)));Gd[i]=np.c_[np.sin(A)*R_[i],oy-np.cos(A)*R_[i],np.full(k,Z_[i])]
        for _ in range(5):Gd[1:-1]=(Gd[:-2]+2*Gd[1:-1]+Gd[2:])/4;Gd[:,1:-1]=(Gd[:,:-2]+2*Gd[:,1:-1]+Gd[:,2:])/4
        ax_=Gd-np.stack([0*Z_,OY((Z_-z0)/(hz_-z0)),0*Z_],1)[:,None];ax_[...,2]=0;ax_/=np.linalg.norm(ax_,axis=2)[...,None]+1e-9;uu=np.linspace(-1,1,k);fo=.0050*np.sin(tt[:,None]*15+3.2*abs(uu)[None]+.8*np.sin(uu*4)[None])*(ss(.05,.2,tt)*(1-ss(.62,.85,tt)))[:,None]*(abs(uu)<.93);Gd+=ax_*fo[...,None]
        ho=grid('hood',Gd,cape,True,.005,2);import bmesh;bb=bmesh.new();bb.from_mesh(ho.data);cut_=[f for f in bb.faces if max(e.calc_length() for e in f.edges if abs((e.verts[0].co-e.verts[1].co).z)<.012 or 1)>.034 and f.calc_center_median().y<-.02];print('>> open',len(cut_));bmesh.ops.delete(bb,geom=cut_,context='FACES_ONLY');zt_=max(v.co.z for v in bb.verts);ed=[e for e in bb.edges if e.is_boundary and min(v.co.z for v in e.verts)>zt_-.004 and max(abs(v.co.x) for v in e.verts)<.02];print('>> crown closed',len(ed),len(bmesh.ops.holes_fill(bb,edges=ed,sides=0)['faces']));bb.to_mesh(ho.data);bb.free()   # nothing stretches across the opening
        top_=int(np.argmax([arch((q-z0)/(hz_-z0))<.03 for q in Z_]));bd=np.r_[Gd[:top_+1,0],Gd[:top_+1,-1][::-1]];l_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(bd,axis=0),axis=1))];g_=np.linspace(0,l_[-1],46);bd=np.stack([np.interp(g_,l_,bd[:,a]) for a in range(3)],1);nn_=np.tile([0,-1.,0],(len(bd),1));tubes('hoodrim',[(bd,np.full(len(bd),.0068),np.full(len(bd),.0055),nn_)],caped,8).modifiers.new('s','SUBSURF').render_levels=1
tk('made');new=[q for q in bpy.data.objects if q not in obs0 and q.type=='MESH' and q.name!='COL']
if getattr(B,'col',None):bpy.data.objects.remove(B.col)
for q in new:q['wrap']=1
bm_=obj('body',D['q']@U,D['tr'],mat('grey',lin('#b98a6a'),.8));bpy.ops.wm.save_as_mainfile(filepath=G+'w_'+key+'.blend',compress=True)
np.savez(G+'w_'+key+'_more.npz',yoke=locals().get('YOKE',9.),**{f'{a}|{i}':np.asarray(b) for a,t in FUR.items() for i,b in enumerate(t)});studio(True,20);H_=1.80 if B.m else 1.62;sheet('w_'+key,(0,40,180),H_*.505,5.2 if B.m else 4.75,460,960);tk('done')
