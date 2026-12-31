"""the twelve grown faces every other human face is mixed from: six women and six men on one shared mesh layout (the same points in the same order), so that any of them can be blended. b.sh basefaces.py f1,f2,m1 (full: clean pictures). Writes b_<name>.jpg: front, three-quarter and side"""
import os,sys;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from folk import *
import woman,math,mathutils
_N=dict(neck=.17,neckd=.07,set=1)
WOMEN={
 # round and full: full cheeks, short nose, small chin
 'f2':dict(_N,taper=.050,apple=3.4,hollow=-2.6,bone=-.4,nosew=1.10,nosed=.92,ball=1.10,tip=.0030,bridge=.0020,lips=1.12,pout=.8,mouthw=.98,chinw=.92,chinh=.84,long=-.0095,corner=.0020,own=[((.070,-.078,1.404),(.036,.056,.036),(.0088,-.0024,0)),((.052,-.100,1.352),(.030,.036,.016),(.0030,-.0020,-.0010))]),
 # wide high cheekbones over a narrow chin, a low flat bridge
 'f3':dict(_N,taper=.120,apple=.6,hollow=1.6,bone=5.0,nosew=.98,nosed=.84,ball=.94,tip=.0012,bridge=.0060,lips=1.10,pout=.6,mouthw=.98,chinw=.80,long=-.0072,corner=.0010,own=[((.080,-.078,1.440),(.026,.040,.020),(.0068,-.0050,.0010)),((.040,-.138,1.496),(.040,.030,.012),(0,.0036,0)),((.046,-.134,1.481),(.024,.026,.009),(0,-.0018,-.0014))]),
 # broad nose, full lips, a high round forehead and a long oval face
 'f4':dict(_N,taper=.090,apple=1.2,hollow=.6,bone=1.8,nosew=1.32,nosed=.86,ball=1.20,tip=.0008,bridge=.0036,lips=2.05,pout=2.7,mouthw=1.12,chinw=.90,long=-.0030,corner=.0010,own=[((0,-.140,1.545),(.060,.050,.030),(0,-.0050,0)),((0,-.110,1.336),(.070,.070,.024),(0,0,-.0030))]),
 # old and lean: hollow cheeks, thin lips, a long bent nose
 'f5':dict(_N,taper=.160,apple=-1.0,hollow=6.0,bone=3.2,nosew=.94,nosed=1.10,ball=.95,tip=-.0036,bridge=-.0044,lips=.60,pout=-.4,mouthw=1.19,chinw=.96,chinh=1.08,long=-.0100,corner=-.0010,own=[((.052,-.094,1.350),(.018,.030,.013),(.0026,-.0020,-.0034)),((.040,-.120,1.432),(.022,.030,.009),(0,.0036,0)),((.088,-.070,1.495),(.026,.044,.034),(-.0040,0,0))]),
 # strong: a square jaw, a broad chin, low straight brows
 'f6':dict(_N,taper=-.050,apple=-.2,hollow=2.8,bone=1.6,nosew=.92,nosed=1.04,ball=.86,tip=-.0012,bridge=-.0034,lips=.84,pout=.3,mouthw=1.12,chinw=1.24,chinh=1.0,long=-.0080,corner=.0002,own=[((.078,-.050,1.366),(.034,.056,.030),(.0080,0,-.0020)),((.040,-.138,1.496),(.044,.028,.010),(0,-.0036,-.0030)),((.022,-.122,1.340),(.020,.030,.016),(.0040,-.0014,0))])}
EYE_={'f2':(.14,.06),'f3':(.12,.13),'f4':(.10,.08),'f5':(.13,.06),'f6':(.16,.06)}
def more(o,V):
    """what the common brushes cannot say: how tall and long the skull is, the lips, the width of nose and mouth"""
    s=Sc(o);x,y,z=CX.T;g=lambda k,d=0.:V.get(k,d);hd=x<.14;ne=1-EAR*ss(.078,.092,x)
    s.p[:,2]+=g('crown')*ss(1.495,1.600,z)*hd*ne;s.p[:,1]+=g('behind')*ss(.01,.09,y)*ss(1.37,1.43,z)*hd*ne;s.p[:,0]*=1+g('skullw')*ss(1.47,1.53,z)*hd*ne
    if g('nose_',.0044):   # a nose that stands as far out of the face as real ones do
        n_=g('nose_',.0056);s.mv((0,-.152,1.4190),(.0200,.036,.0185),(0,-n_*.92,0));s.mv((0,-.146,1.4390),(.0105,.030,.0165),(0,-n_*.40,0));lb=g('lobe',0);s.mv((0,-.150,1.4085),(.0125,.030,.0072),(0,-.0052*lb,-.0012*lb));s.mv((0,-.156,1.4235),(.0120,.030,.0080),(0,-.0014*lb,.0006*lb))   # the full lobe under the tip
    if 'neckw' in V:   # the neck as strong as the jaw above it
        w=np.exp(-((z-1.292)/.040)**4)*(x<.105);c=s.p[w>.6][:,1].mean();s.p[:,0]*=1+(V['neckw']-1)*w;s.p[:,1]=c+(s.p[:,1]-c)*(1+(V['neckw']-1)*.8*w)
    # the braincase laid onto one egg: as wide, long and high as it is, without peaks or flats
    k=g('round',.85);sk=hd&(ne>.99);mid_=sk&(x<.004);bnd=mid_&(abs(z-1.497)<.012);C=np.array([0,(s.p[bnd&(y<0),1].mean()+s.p[bnd&(y>0),1].mean())/2+.004,s.p[bnd,2].mean()]);q=s.p-C;band=sk&(abs(z-1.520)<.022);wa=np.percentile(s.p[band,0],99);fr=-(q[mid_&(abs(z-1.530)<.010)&(y<0),1].min())*1.02;bk=q[mid_&(z>1.44)&(y>.03),1].max();tp=q[sk&(z>1.57),2].max()
    n_=2.2;R_=((abs(q[:,0])/wa)**n_+(np.where(q[:,1]<0,-q[:,1]/fr,q[:,1]/bk))**n_+(np.maximum(q[:,2],0)/tp)**n_)**(1/n_);w=k*np.where(y<0,ss(1.512,1.560,z),1)*ss(1.470,1.530,z)*hd*ne*ss(.55,.75,R_);w=w+(1-w)*0;s.p+=(w*(1/np.maximum(R_,.3)-1))[:,None]*q
    if 'lips' in V:
        s.sc((0,-.146,1.3768),(.036,.030,.0200),(g('mouthw',1.),1,g('lips',1.)));p_=g('pout');s.mv((0,-.151,1.3850),(.0200,.022,.0075),(0,-.0019*p_,.0003));s.mv((0,-.150,1.3675),(.0185,.022,.0080),(0,-.0031*p_,0));s.mv((.0090,-.150,1.3915),(.0080,.020,.0045),(0,-.0006,.0009));s.mv((0,-.151,1.3920),(.0042,.020,.0045),(0,.0005,-.0006));s.mv((.0315,-.128,1.3775),(.0075,.020,.0065),(0,.0010,g('corner')))
    s.p[:,2]+=EAR*ss(.078,.092,x)*g('earup',.0055)   # the ear reaches from the brow to the base of the nose
    k=g('root')   # the deepest place of the bridge level with the upper lid, not above it
    if k:s.mv((0,-.142,1.4655),(.0100,.034,.0062),(0,.0016*k,0));s.mv((0,-.142,1.4790),(.0130,.034,.0085),(0,-.0024*k,0))
    if g('underjaw'):s.mv((.052,-.048,1.334),(.032,.042,.020),(0,0,g('underjaw')));s.mv((.030,-.080,1.330),(.026,.026,.014),(0,0,g('underjaw')*.35))   # the underside of the jaw rises towards the ear
    k=g('wing')   # nostrils with round wings and a groove behind them
    if k:s.mv((.0150,-.142,1.4135),(.0055,.016,.0058),(.0010*k,-.0012*k,.0003*k));s.mv((.0205,-.131,1.4210),(.0040,.018,.0060),(0,.0020*k,0));s.mv((.0175,-.136,1.4040),(.0050,.015,.0040),(-.0016*k,.0010*k,.0016*k))
    if g('slope'):s.mv((0,-.120,1.566),(.095,.070,.040),(0,g('slope'),0));s.mv((0,-.130,1.525),(.080,.050,.020),(0,g('slope')*.45,0))
    if g('lips',1.)>1.3:s.sc((0,-.146,1.3768),(.040,.030,.0034),(1,1,g('lips')**-1.3));k=.0019*(g('lips')-1);s.mv((0,-.148,1.3800),(.034,.030,.0034),(0,0,-k));s.mv((0,-.148,1.3735),(.034,.030,.0034),(0,0,k))   # full lips that still close
    for c,r,d in g('own',[]):s.mv(c,r,d)
    if 'rest' in V:   # seen from the side, how far the chin comes to rest behind the lower lip
        for _ in range(3):
            lo=s.p[np.linalg.norm(np.c_[x,y,z]-[0,-.150,1.3675],axis=1).argmin(),1];d=lo+V['rest']-s.p[(x<.012)&(z>1.325)&(z<1.350)&(y<-.10),1].min();s.mv((0,-.128,1.339),(.036,.046,.022),(0,d,0));s.mv((.028,-.112,1.340),(.024,.036,.014),(0,d*.4,0))
    return s.out()
SKULL={'f1':{},'f2':dict(root=1.,underjaw=.0065,wing=1.,slope=-.0020,earup=.0075,nose_=.0062,lobe=1.,crown=-.004,skullw=.0),'f3':dict(root=1.,underjaw=.0065,slope=.0012,earup=.0085,nose_=.0066,lobe=1.,crown=-.003,behind=.004,skullw=.015),'f4':dict(root=1.,underjaw=.0065,wing=1.,rest=.0045,slope=-.0006,earup=.0080,nose_=.0066,lobe=1.,crown=.005,behind=.006,skullw=-.02),'f5':dict(root=1.,underjaw=.0065,slope=.0026,earup=.0070,behind=.004,nose_=.0050,lobe=1.,crown=-.002,skullw=-.030,own=[((0,-.110,1.336),(.075,.075,.024),(0,0,-.0065))]),'f6':dict(root=1.,underjaw=.0065,slope=.0016,earup=.0085,nose_=.0066,lobe=1.,crown=.003,skullw=.0,own=[((0,-.110,1.336),(.075,.075,.024),(0,0,-.0045))]),
 'm1':dict(slope=.0035,wing=.9,neckw=1.0,rest=.0030,own=[((0,-.144,1.4640),(.0120,.034,.0105),(0,-.0024,0))],crown=-.006,skullw=-.015,mouthw=1.06,lips=.95,corner=-.0008),'m2':dict(nose_=.0040,slope=.0030,neckw=.90,rest=.0030,crown=.010,skullw=-.05,mouthw=.90,lips=.95,pout=.1,corner=.0004),'m3':dict(slope=-.0030,neckw=.99,rest=.0035,crown=-.004,skullw=.01,mouthw=.92,lips=1.30,pout=.5,corner=.0014),
 'm4':dict(slope=.0005,wing=1.,neckw=.99,rest=.0050,crown=.003,behind=.002,skullw=-.02,mouthw=1.10,lips=1.60,pout=1.2),'m5':dict(nose_=.0044,slope=.0060,neckw=.90,rest=.0010,crown=-.002,skullw=-.04,mouthw=1.04,lips=.70,pout=-.4,corner=-.0014),'m6':dict(nose_=.0074,slope=.0030,neckw=.95,rest=.0050,crown=-.003,behind=-.006,skullw=-.012,mouthw=.96,lips=1.15,pout=.3,corner=.0002)}
AGE=dict(f2=.35,f5=1.,m1=.45,m2=.25,m5=1.15,m6=.2)
def aged(B,k):
    """years: lines on the forehead, beside the eyes and from nose to mouth, bags under the eyes, bands on the throat"""
    if not k:return B
    from body import nrm
    rs=np.random.RandomState(4)
    for v_,f_,c_ in(('a','f','z'),('a1','f1','c1')):
        p=getattr(B,v_);f=getattr(B,f_);c=getattr(B,c_);n=nrm(p,f);X=np.c_[abs(c[:,0]),c[:,2]];ft=ss(-.030,-.055,c[:,1]);H=np.zeros(len(p));rs=np.random.RandomState(4);e=np.linalg.norm(np.c_[abs(p[:,0]),p[:,1:]]-B.e,axis=1)/B.R
        def ln(L,w,d,soft=.35):   # a groove with a low swelling beside it, fading at both ends
            nonlocal H
            L=np.array(L,float);A=L[:-1];E=np.diff(L,axis=0);Q=X[:,None]-A[None];u=np.clip((Q*E).sum(2)/(E**2).sum(1),0,1);D=np.linalg.norm(Q-u[...,None]*E,axis=2);i=D.argmin(1);t=(i+u[np.arange(len(X)),i])/len(A);D=D.min(1);fd=ss(-.02,.25,t)*(1-ss(.72,1.02,t));H+=(-d*np.exp(-(D/w)**2)+d*soft*np.exp(-((D-2.0*w)/(1.1*w))**2))*fd*ft
        ln([(.0205,1.420),(.030,1.405),(.0375,1.388),(.041,1.370)],.0036,.0016*k)
        ln([(.034,1.374),(.036,1.362),(.034,1.350)],.0032,.0009*k)
        for h,w_ in((1.523,.046),(1.535,.052),(1.548,.046)):ln([(-.001,h),(w_*.5,h+.0030),(w_,h-.0010)],.0016,.00075*k,.5);ln([(w_*.4,h+.0026),(-.001,h),(-.002,h)],.0016,.00055*k,.5)
        ln([(.0075,1.478),(.0085,1.490),(.0080,1.502)],.0016,.0010*k)
        for a,b in((.004,.004),(-.001,-.001),(-.006,-.0065)):ln([(.071,1.4635+a),(.078,1.4635+a*1.8),(.086,1.4635+a*2.6)],.0011,.00065*k)
        ln([(.026,1.442),(.040,1.4345),(.056,1.4385)],.0022,.0011*k,.6)
        H+=.0010*k*np.exp(-(((X-[.042,1.4425])/[.018,.0045])**2).sum(1))*ft
        H*=ss(1.12,1.35,e);p+=n*H[:,None]
        th=np.exp(-(((c[:,2]-1.300)/.020)**4))*ss(-.045,-.062,c[:,1]);x_=abs(c[:,0]);p+=n*(k*.0012*th*np.exp(-((x_-.010-.35*(1.325-c[:,2]))/.0035)**2))[:,None]
    B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);B.n1=nrm(B.a1,B.f1);return B
MAPART=dict(m1=8,m2=5,m3=6,m4=9,m5=1,m6=9)
def wide_(B,k=None):
    from womanface import apart
    B=manlids(jawed(B));apart(B,MAPART[B.P['name_']]);return again(B)
def manlids(B):
    """the men's lids built the way the women's are: one even edge that lies on the ball all the way round, wet skin in the inner corner"""
    from fine import lidedge,lin2,rowmark,dense,lidfold,rejoin
    from body import nrm
    e=B.e;v=lidedge(B.v,e,B.R)
    for v_,f_,n in(('a','f',2),('a1','f1',1)):
        p=getattr(B,v_);s=subd(v,FQ,n)[0];d=np.linalg.norm(np.c_[abs(s[:,0]),s[:,1:]]-e,axis=1)/B.R;setattr(B,v_,p+(1-ss(1.40,1.95,d))[:,None]*(s-p))
    B.rw,_=lin2(FQ,rowmark(),2);p=B.a[B.f].mean(1);d=np.linalg.norm(np.c_[abs(p[:,0]),p[:,1:]]-e,axis=1)/B.R;dense(B,(d<1.62)&(p[:,1]<e[1]+.4*B.R),2);lidfold(B);rejoin(B);return again(B)
def jawed(B):return woman.eased(B,[((.080,-.040,1.345),(.034,.055,.036),.6,110)])   # no step where a man's jaw meets his neck
JAW_={'f2':(.2,1.33),'f3':(.35,1.21),'f4':(.45,1.26),'f5':(.5,1.20),'f6':(-.1,1.29)}
WEAR=dict(f1=(.82,.72),f2=(1.0,.78),f3=(1.0,.66),f4=(1.0,.72),f5=(1.0,.76),f6=(1.0,.80))   # size, and how far it stands off the head
EARS=dict(f2=.80,f3=.72,f4=.78,f5=1.05,f6=.88)
_ears=woman.ears
BROW_={'f2':dict(browarch=1.7),'f3':dict(browarch=1.2,lidtop=.03,eyedx=-.0042),'f4':dict(browarch=1.8,eyedx=-.0046),'f5':dict(browarch=1.3,browz=-.0008,lidtop=.06,eyedx=-.0057),'f6':dict(browarch=.6,browz=-.0022)}
APART=dict(f2=16,f3=12,f4=12,f5=9,f6=12)
_=lambda *a:list(a)
MEN_={
 'm1':dict(ear=.92,eye=.86,almond=(.14,.02),face=dict(wide=-.012,long=.0,jaw=4.6,chinwide=4.0,chin=2.0,ridge=3.8,jowl=1.6,cheekbone=1.6,hollow=.6,lips=-1.2,hump=.6,browup=-1.0)),
 'm2':dict(ear=.90,eye=.86,nose=(.62,1.06,1.10),almond=(.15,.02),face=dict(wide=-.085,long=.10,hump=4.6,droop=2.0,hollow=3.4,temple=2.0,jaw=-1.6,chin=1.8,lips=-1.0,ridge=1.4,cheekbone=1.6)),
 'm3':dict(ear=0.86,eye=.98,nose=(.70,.66,.74),almond=(.07,.03),mouth=(.92,1,1.06),face=dict(wide=-.030,long=-.10,hollow=-4.2,jaw=-1.2,ridge=-1.8,tip=1.0,chin=-.6,fold=-1.0,browup=1.0,brow=1.4)),
 'm4':dict(ear=0.9,eyedx=-.0034,eye=.90,nose=(1.22,.80,.92),almond=(.12,.05),mouth=(1.12,1,1.42),lipsout=1,face=dict(wide=-.030,long=.07,wings=2.6,hump=-2.6,lips=3.2,ridge=1.4,cheekbone=2.2,hollow=.8,jaw=.6,chin=.6,brow=1.2)),
 'm5':dict(ear=.92,azwide=.05,eye=.82,nose=(.86,.94,1.06),almond=(.13,.02),uneven=1.0,face=dict(wide=-.03,long=.05,hollow=4.4,temple=3.6,droop=3.4,hump=2.0,tip=1.2,under=3.4,fold=3.2,cheekbone=2.6,lips=-3.8,chin=2.8,jowl=2.6,ridge=2.4)),
 'm6':dict(ear=0.96,eyedx=-.0026,eye=.84,nose=(.90,.70,.92),almond=(.21,.12),face=dict(wide=.014,long=-.05,cheekbone=5.6,hollow=1.8,hump=-3.4,ridge=-1.6,jaw=1.0,chin=.4,lips=.4,wings=1.0,browup=.4))}
LIMITS=dict(eyes=(.95,1.90),chin=(-6.,3.),jaw=dict(f=(1.10,1.40),m=(.80,1.15)))   # a man's neck is nearly as wide as his jaw
def measures(B):
    """what makes a face believable, as numbers: the room between the eyes against one eye's width; how far the chin stands before (+) or behind (-) the lower lip, in mm; the width of the jaw against the neck under it"""
    bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);r=[]
    for s in(1,-1):u,_l=H.lids(bv,s,B.R);r.append(np.sort(B.e[0]+s*B.R*np.sin(u[[0,-1],0])*(1 if s>0 else 1)))
    U=r[0];a=2*U[0]/(U[1]-U[0]);c=B.z;p=B.a;m=abs(c[:,0])<.006;lip=p[m&(c[:,2]>1.360)&(c[:,2]<1.374)&(c[:,1]<-.12),1].min();ch=p[m&(c[:,2]>1.325)&(c[:,2]<1.350)&(c[:,1]<-.10),1].min()
    j=abs(p[(abs(c[:,2]-1.368)<.008)&(c[:,1]<-.02)&(abs(c[:,0])<.11),0]).max();n=abs(p[(abs(c[:,2]-1.318)<.006)&(abs(c[:,0])<.09),0]).max()
    return dict(eyes=round(float(a),2),chin=round(float(lip-ch)*1e3,1),jaw=round(float(j/n),2))
NAME=dict(f1='Woman 1, fine and long (the dyer)',f2='Woman 2, round and full',f3='Woman 3, wide high cheekbones',f4='Woman 4, broad nose, full lips',f5='Woman 5, old and lean',f6='Woman 6, strong square jaw',m1='Man 1, square and heavy',m2='Man 2, long, hooked nose',m3='Man 3, young and soft',m4='Man 4, broad nose, full lips',m5='Man 5, old and lean',m6='Man 6, wide flat cheekbones')
NOSE=dict(f2=('m3',35.,17.5),f3=('m6',34.,17.),f4=('m4',40.,17.5),f5=('m5',33.,19.5),f6=('m1',33.,19.))   # whose nose hers is formed after, how wide and how deep hers is (mm)
def noseof(B,k):
    """a round tip with a full lobe under it, wings and a groove behind them: the form of a grown nose carried over on the shared mesh, at her own length, width and depth"""
    from facemeasure import marks
    from mathutils.kdtree import KDTree
    src,wide,deep=NOSE[k];N=np.load('noses.npz');M=N[src].astype(float);mr,ms,mt,ml,mR=N[src+'_'];L=marks(B);p=B.a1;R,S=p[L['nose_root']],p[L['under_nose']]
    t=(M[:,2]-M[ms,2])/(M[mr,2]-M[ms,2]);kx=wide*1e-3/abs(M[ml,0]-M[mR,0]);ky=deep*1e-3/abs(M[mt,1]-M[ms,1]);ln=lambda a,b:a+(b-a)*np.clip(t,-.3,1.2)
    T=np.c_[M[:,0]*kx,ln(S[1],R[1])+(M[:,1]-ln(M[ms,1],M[mr,1]))*ky,S[2]+t*(R[2]-S[2])];c=B.c1;x=abs(c[:,0])
    w=(1-ss(.015,.0275,x))*ss(1.396,1.407,c[:,2])*(1-ss(1.446,1.474,c[:,2]))*(1-ss(-.118,-.100,c[:,1]));d=(T-p)*w[:,None];f=B.f1;E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];E=E[(w[E]>0).any(1)];dg=np.maximum(np.bincount(E.ravel(),minlength=len(p)),1)
    for _ in range(3):q=np.zeros_like(d);np.add.at(q,E[:,0],d[E[:,1]]);np.add.at(q,E[:,1],d[E[:,0]]);d=d+(.5*np.minimum(1,w*4))[:,None]*(q/dg[:,None]-d)
    I=np.nonzero(w>0)[0];I=np.unique(np.r_[I,E.ravel()]);kt=KDTree(len(I));[kt.insert(V(c[i]),int(i)) for i in I];kt.balance();z=B.z;J=np.nonzero((abs(z[:,0])<.032)&(z[:,2]>1.386)&(z[:,2]<1.480)&(z[:,1]<-.095))[0]
    for j in J:
        g=kt.find_n(V(z[j]),16);u=np.array([q[2] for q in g]);u=np.exp(-(u/(u[-1]*.55))**2)*(1-u/u[-1]);B.a[j]+=(u[:,None]*d[[q[1] for q in g]]).sum(0)/u.sum()
    B.a1=p+d
    from womanface import even
    even(B,lambda Z:.5*np.exp(-((abs(Z[:,0])/.019)**4+((Z[:,2]-1.430)/.022)**4))*(Z[:,1]<-.118),12)
    fr=lambda Z:(Z[:,1]<-.100)*(1-ss(.022,.032,abs(Z[:,0])))
    even(B,lambda Z:.7*fr(Z)*np.exp(-((Z[:,2]-1.3965)/.0050)**4)*(1-.75*np.exp(-(abs(Z[:,0])/.004)**2)),90);even(B,lambda Z:.6*fr(Z)*np.exp(-((Z[:,2]-1.462)/.013)**4)*(1-ss(.009,.013,abs(Z[:,0]))),120);from fine import rejoin;rejoin(B);return again(B)
def finished(B,k):
    """the same last steps the first woman went through, each by its own measure"""
    from womanface import apart,repair
    apart(B,APART[k]);repair(B)
    from womanface import even
    even(B,lambda Z:.8*np.exp(-(((np.c_[abs(Z[:,0]),Z[:,1:]]-[0,-.105,1.553])/[.075,.060,.026])**2).sum(1)**2),96)
    return noseof(again(B),k)
def again(B):
    from body import nrm
    for v_ in('a','a1'):q=getattr(B,v_);assert np.isfinite(q).all()
    B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);B.n1=nrm(B.a1,B.f1);return B
def approved():
    """the first woman exactly as she was approved, read from the kept file"""
    import pickle;B=type('B',(),{})();B.__dict__.update(pickle.load(open('woman_LOCKED2.pkl','rb')));B.P=dict(woman.person_('g'),browarch=1.9);B.m=0;return again(B)
def base(k):
    """one of the twelve, as a head on the shared mesh"""
    if k[0]=='f':
        sys.argv[-1]='wc'
        if k=='f1':return approved()
        woman.ears=lambda B,even=1:_ears(B,*WEAR[k],even);woman.VAR[k]=WOMEN[k];woman.EY[k]=EYE_[k]
        P=dict(W_,head=W_.get('head',1)*1.035,ear=EARS[k],eye=.915,almond=EYE_[k],uneven=.8,after=lambda o:more(woman.womanly(o,WOMEN[k]),SKULL[k]),jawc=JAW_[k][0],neckw=JAW_[k][1],**{**dict(ek=1.13,azwide=.12,eyedx=woman.EYEDX,eyedy=.0034,browlift=.0002,lashln=.62,browsoft=1),**BROW_[k]})
        return aged(finished(woman.finish(make(P)),k),AGE.get(k,0))
    sys.argv[-1]=k;return aged(wide_(make(dict(M_,after=lambda o:more(o,SKULL[k]),uneven=MEN_[k].get('uneven',.6),browlift=.0003,browsoft=1.,name_=k,**{**dict(ek=1.03,azwide=.0,eyedx=-.0046,eyedy=.0030),**{q:v for q,v in MEN_[k].items() if q not in('uneven','lipsout')}}))),AGE.get(k,0))
def turned(o,B):
    """both eyes on the one who looks at them"""
    n=len(o.data.vertices);v=np.zeros(n*3);o.data.vertices.foreach_get('co',v);v=v.reshape(-1,3);sd=1 if v[:,0].mean()>0 else -1;c=B.e*[sd,1,1];v=(v-c)@np.array(mathutils.Matrix.Rotation(-sd*math.atan(B.e[0]/3.3),3,'Z')).T+c;o.data.vertices.foreach_set('co',v.ravel());o.data.update()
LOOK_=dict(f1=dict(browt=.35,browtilt=.10),f2=dict(browt=.5,browtilt=.06),f3=dict(browt=.5,browtilt=.10),f4=dict(browt=.8,browtilt=.12),f5=dict(browt=.3,browtilt=.02),f6=dict(browt=1.2,browtilt=.06))
if __name__=='__main__':
    A_=sys.argv[-1].split(',');FULL='full' in A_;W=[q for q in A_ if q!='full'];sys.argv[-1]='wc'
    from pose import *
    from neutral import *
    import facemeasure
    PX=900 if FULL else 640
    for k in W:
        for q in list(bpy.data.objects):bpy.data.objects.remove(q)
        sc.camera=None;RULE.clear();B=base(k);facemeasure.keep(k,B);person(B,'#9a9a9a',hairc='#4d4d4d',iris=('#101010','#4a4a4a','#8a8a8a'),lash=1.2 if k[0]=='f' else .5,**LOOK_.get(k,dict(browt=.95,browtilt=.05,browh=.5)))
        [turned(o,B) for o in bpy.data.objects if o.name.split('.')[0]=='eye']
        o=bpy.data.objects['body'];o.data.materials.clear();o.data.materials.append(mat('clay',CLAY,.55,spec=.4));np.savez('base_%s.npz'%k,a=B.a,a1=B.a1,e=B.e,R=B.R,sk=B.sk)
        neutral(1.62,40 if FULL else 14,soft=True);z=B.e[2]-.018;N=[]
        for i,a in enumerate((0,-38,-90)):turn(a);n=f'b_{k}_{i}.png';shot(n,0,z,3.3,372,int(PX*.92),PX,x=0 if i<2 else -.034);N.append(n)
        tile(f'b_{k}.jpg',N,3);print('>> drawn',k,flush=True)
