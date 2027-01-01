"""the fifteen grown faces every other human face is mixed from: seven women and eight men on one shared mesh layout (the same points in the same order), so that any of them can be blended. b.sh basefaces.py f1,f2,m1 (full: clean pictures). Writes b_<name>.jpg: front, three-quarter and side"""
import os,sys;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from folk import *
import woman,math,mathutils
_N=dict(neck=.17,neckd=.07,set=1)
WOMEN={
 # round and full: full cheeks, short nose, small chin
 'f2':dict(_N,taper=.050,apple=2.4,hollow=-2.6,bone=-.4,nosew=1.10,nosed=.92,ball=1.10,tip=.0030,bridge=.0020,lips=1.12,pout=.8,mouthw=.98,chinw=.92,chinh=.84,long=-.0095,corner=.0020,own=[((.070,-.078,1.404),(.036,.056,.036),(.0088,-.0024,0)),((.052,-.100,1.352),(.030,.036,.016),(.0030,-.0020,-.0010))]),
 # wide high cheekbones over a narrow chin, a low flat bridge
 'f3':dict(_N,taper=.120,apple=.6,hollow=1.6,bone=5.0,nosew=.98,nosed=.84,ball=.94,tip=.0012,bridge=.0060,lips=1.10,pout=.6,mouthw=.98,chinw=.80,long=-.0072,corner=.0010,own=[((.080,-.078,1.440),(.026,.040,.020),(.0068,-.0050,.0010)),((.040,-.138,1.496),(.040,.030,.012),(0,.0036,0)),((.046,-.134,1.481),(.024,.026,.009),(0,-.0018,-.0014))]),
 # broad nose, full lips, a high round forehead and a long oval face
 'f4':dict(_N,taper=.090,apple=1.2,hollow=.6,bone=1.8,nosew=1.32,nosed=.86,ball=1.20,tip=.0008,bridge=.0036,lips=2.05,pout=2.7,mouthw=1.12,chinw=.90,long=-.0030,corner=.0010,own=[((0,-.140,1.545),(.060,.050,.030),(0,-.0050,0)),((0,-.110,1.336),(.070,.070,.024),(0,0,-.0030))]),
 # old and lean: hollow cheeks, thin lips, a long bent nose
 'f5':dict(_N,taper=.160,apple=-1.0,hollow=6.0,bone=3.2,nosew=.94,nosed=1.10,ball=.95,tip=-.0036,bridge=-.0044,lips=.60,pout=-.4,mouthw=1.19,chinw=.96,chinh=1.08,long=-.0100,corner=-.0010,own=[((.052,-.094,1.350),(.018,.030,.013),(.0026,-.0020,-.0034)),((.040,-.120,1.432),(.022,.030,.009),(0,.0036,0)),((.088,-.070,1.495),(.026,.044,.034),(-.0040,0,0))]),
 # strong: a square jaw, a broad chin, low straight brows
 'f6':dict(_N,taper=-.050,apple=-.2,hollow=2.8,bone=1.6,nosew=.92,nosed=1.04,ball=.86,tip=-.0012,bridge=-.0034,lips=.84,pout=.3,mouthw=1.12,chinw=1.24,chinh=1.0,long=-.0080,corner=.0002,own=[((.078,-.050,1.366),(.034,.056,.030),(.0078,0,-.0022)),((.040,-.138,1.496),(.044,.028,.010),(0,-.0036,-.0030)),((.022,-.122,1.340),(.020,.030,.016),(.0040,-.0014,0))]),
 # middle years: a long narrow face, a high arched nose, deep eyes, a small mouth over a rounded chin
 'f7':dict(_N,taper=.070,apple=.4,hollow=2.0,bone=.8,nosew=1.00,nosed=1.12,ball=1.0,tip=-.0020,bridge=-.0050,lips=.92,pout=.9,mouthw=.96,chinw=.98,chinh=1.10,long=.0010,corner=-.0006,own=[((.040,-.138,1.496),(.044,.030,.011),(0,-.0024,-.0010)),((.066,-.080,1.400),(.030,.050,.030),(-.0030,0,0))])}
EYE_={'f2':(.12,.04),'f3':(.11,.17),'f4':(.10,.08),'f5':(.13,.06),'f6':(.15,.05),'f7':(.10,.09)}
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
    if g('lips',1.)>1.3:s.sc((0,-.146,1.3768),(.040,.030,.0034),(1,1,g('lips')**-1.3));k=.0052*(g('lips')-1);s.mv((0,-.148,1.3800),(.034,.030,.0034),(0,0,-k));s.mv((0,-.148,1.3735),(.034,.030,.0034),(0,0,k))   # full lips that still close
    for c,r,d in g('own',[]):s.mv(c,r,d)
    if 'rest' in V:   # seen from the side, how far the chin comes to rest behind the lower lip
        for _ in range(3):
            lo=s.p[np.linalg.norm(np.c_[x,y,z]-[0,-.150,1.3675],axis=1).argmin(),1];d=lo+V['rest']-s.p[(x<.012)&(z>1.325)&(z<1.350)&(y<-.10),1].min();s.mv((0,-.128,1.339),(.036,.046,.022),(0,d,0));s.mv((.028,-.112,1.340),(.024,.036,.014),(0,d*.4,0))
    return s.out()
SKULL={'f1':{},'f7':dict(root=0.,underjaw=.0080,slope=.0030,earup=.0075,nose_=.0060,lobe=1.,crown=.004,behind=.004,skullw=-.035),
 'm7':dict(slope=.0010,wing=1.1,neckw=1.10,rest=.0045,crown=-.005,skullw=-.030,mouthw=.94,lips=1.05,pout=.4,corner=-.0006),'m8':dict(nose_=.0044,slope=.0008,neckw=.975,rest=.0055,crown=.006,skullw=-.045,mouthw=1.06,lips=.85,pout=0.,corner=.0010,own=[((.040,-.092,1.346),(.034,.056,.030),(-.0095,0,0))]),
 'f2':dict(root=0.,underjaw=.0110,wing=1.,slope=-.0020,earup=.0075,nose_=.0062,lobe=1.,crown=-.004,skullw=.0),'f3':dict(root=0.,underjaw=.0065,slope=.0012,earup=.0085,nose_=.0066,lobe=1.,crown=-.003,behind=.004,skullw=.015),'f4':dict(root=0.,underjaw=.0110,wing=1.,rest=.0045,slope=-.0006,earup=.0080,nose_=.0066,lobe=1.,crown=.005,behind=.006,skullw=-.02),'f5':dict(root=0.,underjaw=.0065,slope=.0026,earup=.0070,behind=.004,nose_=.0050,lobe=1.,crown=-.002,skullw=-.030,own=[((0,-.110,1.336),(.075,.075,.024),(0,0,-.0065))]),'f6':dict(root=0.,underjaw=.0065,slope=.0016,earup=.0085,nose_=.0066,lobe=1.,crown=.003,skullw=.0,own=[((0,-.110,1.336),(.075,.075,.024),(0,0,-.0045))]),
 'm1':dict(slope=.0035,wing=.9,neckw=1.0,rest=.0030,own=[((0,-.144,1.4640),(.0120,.034,.0105),(0,-.0024,0))],crown=-.006,skullw=-.015,mouthw=1.06,lips=.95,corner=-.0008),'m2':dict(nose_=.0040,slope=.0030,neckw=.90,rest=.0030,crown=.010,skullw=-.05,mouthw=.90,lips=.95,pout=.1,corner=.0004),'m3':dict(slope=-.0030,neckw=.99,rest=.0035,crown=-.004,skullw=.01,mouthw=.92,lips=1.30,pout=.5,corner=.0014),
 'm4':dict(slope=.0005,wing=1.,neckw=.99,rest=.0050,crown=.003,behind=.002,skullw=-.02,mouthw=1.10,lips=1.60,pout=1.2),'m5':dict(nose_=.0044,slope=.0060,neckw=.90,rest=.0010,crown=-.002,skullw=-.04,mouthw=1.04,lips=.70,pout=-.4,corner=-.0014),'m6':dict(nose_=.0074,slope=.0030,neckw=.95,rest=.0050,crown=-.003,behind=-.006,skullw=-.012,mouthw=.96,lips=1.15,pout=.3,corner=.0002)}
AGE=dict(f5=1.,m1=.45,m2=.25,m5=1.15,m6=.2,f7=.55,m7=.7)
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
        ln([(.0205,1.420),(.030,1.405),(.0375,1.388),(.041,1.370)],.0044,.0014*k)
        ln([(.034,1.374),(.036,1.362),(.034,1.350)],.0032,.0009*k)
        for h,w_ in((1.523,.046),(1.535,.052),(1.548,.046)):ln([(-.001,h),(w_*.5,h+.0030),(w_,h-.0010)],.0016,.00075*k,.5);ln([(w_*.4,h+.0026),(-.001,h),(-.002,h)],.0016,.00055*k,.5)
        ln([(.0075,1.478),(.0085,1.490),(.0080,1.502)],.0022,.00055*k*ss(.5,.9,k))
        for a,b in((.004,.004),(-.001,-.001),(-.006,-.0065)):ln([(.071,1.4635+a),(.078,1.4635+a*1.8),(.086,1.4635+a*2.6)],.0019,.00045*k)
        ln([(.026,1.442),(.040,1.4345),(.056,1.4385)],.0034,.0008*k,.6)
        H+=.0010*k*np.exp(-(((X-[.042,1.4425])/[.018,.0045])**2).sum(1))*ft
        H*=ss(1.12,1.35,e);p+=n*H[:,None]
        th=np.exp(-(((c[:,2]-1.300)/.020)**4))*ss(-.045,-.062,c[:,1]);x_=abs(c[:,0]);p+=n*(k*.0012*th*np.exp(-((x_-.010-.35*(1.325-c[:,2]))/.0035)**2))[:,None]
    evenat(B,lambda p,c:.85*ss(1.18,1.42,np.linalg.norm(p-B.e,axis=1)/B.R)*(1-ss(2.1,2.9,np.linalg.norm(p-B.e,axis=1)/B.R))*(1-ss(-.007,.001,p[:,2]-B.e[2]))*(c[:,1]<-.05),45)   # the bags soft, and no open seam
    B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);B.n1=nrm(B.a1,B.f1);return B
MAPART=dict(m1=8,m2=5,m3=6,m4=9,m5=1,m6=9,m7=8,m8=9)
def wide_(B,k=None):
    from womanface import apart
    k=B.P['name_'];B=manlids(jawed(B));apart(B,MAPART[k])
    if k in CORNER:corner_in(B,CORNER[k])
    return sided(again(B),k)
CORNER=dict(m1=.0018,m4=.0018,m5=.0016,m6=.0021,m7=.0017)
def manlids(B):
    """the men's lids built the way the women's are: one even edge that lies on the ball all the way round, wet skin in the inner corner"""
    from fine import lidedge,lin2,rowmark,dense,lidfold,rejoin
    from body import nrm
    e=B.e;v=lidedge(B.v,e,B.R)
    from fine import lidrows
    from mathutils.kdtree import KDTree   # the rows between the lid edge and the socket: laid out evenly, so that no old fold lies knotted under the new one
    kt=KDTree(len(CV));[kt.insert(V(p),i) for i,p in enumerate(CV)];kt.balance();R_=np.array([[q[k] for k in range(-3,5)] for q in lidrows()]);mi=np.vectorize(lambda i:kt.find(V(CV[i]*[-1,1,1]))[1])
    on=np.zeros(len(CV),bool);on[R_[:,5:].ravel()]=1;on[R_[:,:5].ravel()]=0;on[mi(np.nonzero(on)[0])]=1;E=np.r_[FQ[:,[0,1]],FQ[:,[1,2]],FQ[:,[2,3]],FQ[:,[3,0]]];dg=np.maximum(np.bincount(E.ravel(),minlength=len(v)),1);edge=np.zeros(len(CV),bool);edge[R_[:,:5].ravel()]=1;edge[mi(np.nonzero(edge)[0])]=1
    for _ in range(2):g_=on.copy();g_[E[on[E].any(1)].ravel()]=1;on=g_&~edge
    for _ in range(60):q=np.stack([np.bincount(E[:,0],v[E[:,1],j],len(v))+np.bincount(E[:,1],v[E[:,0],j],len(v)) for j in range(3)],1)/dg[:,None];v[on]=q[on]
    c_=np.c_[abs(v[:,0]),v[:,1:]]-e;ln_=np.linalg.norm(c_,axis=1);k_=np.maximum(1,1.13*B.R/np.maximum(ln_,1e-6));w=e+c_*k_[:,None];w[:,0]*=np.sign(v[:,0]+1e-12);v[on]=w[on]
    for v_,f_,n in(('a','f',2),('a1','f1',1)):
        p=getattr(B,v_);s=subd(v,FQ,n)[0];d=np.linalg.norm(np.c_[abs(s[:,0]),s[:,1:]]-e,axis=1)/B.R;setattr(B,v_,p+(1-ss(1.62,2.30,d))[:,None]*(s-p))
    B.rw,_=lin2(FQ,rowmark(),2);p=B.a[B.f].mean(1);d=np.linalg.norm(np.c_[abs(p[:,0]),p[:,1:]]-e,axis=1)/B.R;w_=lambda p,c:.75*ss(1.34,1.55,np.linalg.norm(p-e,axis=1)/B.R)*(1-ss(2.2,2.8,np.linalg.norm(p-e,axis=1)/B.R))*(c[:,1]<-.05)
    evenat(B,w_,30);evenat(B,lambda p,c:.9*np.exp(-((((p-e)/B.R-[-1.75,-.8,.15])/[.55,1.2,.75])**2).sum(1)**2),40)   # no small creases round the eyes
    dense(B,(d<2.45)&(p[:,1]<e[1]+.4*B.R),2)
    from fine import pol
    Q=pol((v[R_[:,3]]-e)/B.R);i,j=Q[:,0].argmin(),Q[:,0].argmax();hs=[Q[np.arange(a,b if b>a else b+len(Q))%len(Q)] for a,b in((i,j),(j,i))];U=max(hs,key=lambda h:h[:,1].mean());a0,a1=Q[i,0],Q[j,0];B.lidcurve=(a0,a1,np.polyfit((U[:,0]-a0)/(a1-a0),U[:,1],4));lidfold(B);rejoin(B);return again(B)
def jawed(B):return woman.eased(B,[((.080,-.040,1.345),(.034,.055,.036),.6,110)])   # no step where a man's jaw meets his neck
JAW_={'f2':(.2,1.33),'f3':(.35,1.21),'f4':(.45,1.26),'f5':(.5,1.20),'f6':(-.1,1.29),'f7':(.35,1.22)}
WEAR=dict(f1=(.82,.72),f2=(1.0,.78),f3=(1.0,.66),f4=(1.0,.72),f5=(1.0,.76),f6=(1.0,.80),f7=(1.0,.74))   # size, and how far it stands off the head
EARS=dict(f2=.80,f3=.72,f4=.78,f5=1.05,f6=.88,f7=.92)
_ears=woman.ears
FOLDS=dict(f2=(.80,.75),f3=(.62,.45),f4=(1.30,1.35),f5=(1.15,1.5),f6=(.95,1.15),f7=(1.45,1.45))   # how high above the lid edge the fold lies, and how deep
BROW_={'f2':dict(browarch=1.7,browz=.0016),'f3':dict(browarch=.9,browz=.0030,lidtop=.03,eyedx=-.0042),'f4':dict(browarch=2.2,browz=.0006,eyedx=-.0046),'f5':dict(browarch=1.3,browz=-.0008,lidtop=.06,eyedx=-.0057),'f6':dict(browarch=.35,browz=-.0034),'f7':dict(browarch=1.5,browz=-.0016,lidtop=.05,eyedx=-.0050)}
APART=dict(f2=16,f3=12,f4=12,f5=8,f6=13.5,f7=10)
_=lambda *a:list(a)
MEN_={
 'm1':dict(ear=.92,eye=.86,almond=(.14,.02),face=dict(wide=-.012,long=.0,jaw=4.6,chinwide=4.0,chin=2.0,ridge=3.8,jowl=1.6,cheekbone=1.6,hollow=.6,lips=-1.2,hump=.6,browup=-1.0)),
 'm2':dict(ear=.90,eye=.86,nose=(.62,1.06,1.10),almond=(.15,.02),face=dict(wide=-.085,long=.10,hump=4.6,droop=2.0,hollow=3.4,temple=2.0,jaw=-1.6,chin=1.8,lips=-1.0,ridge=1.4,cheekbone=1.6)),
 'm3':dict(ear=0.86,eye=.98,nose=(.70,.66,.74),almond=(.07,.03),mouth=(.92,1,1.06),face=dict(wide=-.030,long=-.10,hollow=-4.2,jaw=-1.2,ridge=-1.8,tip=1.0,chin=-.6,fold=-1.0,browup=1.0,brow=1.4)),
 'm4':dict(ear=0.9,eyedx=-.0034,eye=.90,nose=(1.22,.80,.92),almond=(.12,.05),mouth=(1.12,1,1.42),lipsout=1,face=dict(wide=-.030,long=.07,wings=2.6,hump=-2.6,lips=3.2,ridge=1.4,cheekbone=2.2,hollow=.8,jaw=.6,chin=.6,brow=1.2)),
 'm5':dict(ear=.92,azwide=.05,eye=.82,nose=(.86,.94,1.06),almond=(.13,.02),uneven=1.0,face=dict(wide=-.03,long=.05,hollow=4.4,temple=3.6,droop=3.4,hump=2.0,tip=1.2,under=3.4,fold=3.2,cheekbone=2.6,lips=-3.8,chin=2.8,jowl=2.6,ridge=2.4)),
 'm6':dict(ear=0.96,eyedx=-.0026,eye=.84,nose=(.90,.70,.92),almond=(.21,.12),face=dict(wide=.014,long=-.05,cheekbone=5.6,hollow=1.8,hump=-3.4,ridge=-1.6,jaw=1.0,chin=.4,lips=.4,wings=1.0,browup=.4)),
 # round and heavy, past his youth: full cheeks and jowls, a short thick nose, small eyes
 'm7':dict(ear=.94,eye=.82,nose=(1.06,.84,.98),almond=(.11,.03),uneven=.8,face=dict(wide=.005,long=-.04,hollow=-7.5,jaw=3.0,jowl=5.6,chin=-.4,chinwide=1.6,under=4.0,fold=1.5,ridge=.8,cheekbone=-.6,tip=1.0,wings=1.4,hump=-.8,lips=-.2,temple=-1.0)),
 # young and lean: a narrow face to a pointed chin, big ears that stand off, a short nose turned up
 'm8':dict(ear=.99,eye=.93,nose=(.74,.86,.90),almond=(.10,.00),mouth=(1.06,1,.92),face=dict(wide=-.075,long=.03,hollow=2.6,temple=1.0,jaw=-4.6,chinwide=-3.4,chin=1.6,ridge=.2,hump=-1.6,cheekbone=3.0,tip=2.0,lips=-.4,browup=1.6,brow=-.4))}
LIMITS=dict(eyes=(.95,1.90),chin=(-6.,3.),jaw=dict(f=(1.10,1.40),m=(.80,1.15)))   # a man's neck is nearly as wide as his jaw
def measures(B):
    """what makes a face believable, as numbers: the room between the eyes against one eye's width; how far the chin stands before (+) or behind (-) the lower lip, in mm; the width of the jaw against the neck under it"""
    bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);r=[]
    for s in(1,-1):u,_l=H.lids(bv,s,B.R);r.append(np.sort(B.e[0]+s*B.R*np.sin(u[[0,-1],0])*(1 if s>0 else 1)))
    U=r[0];a=2*U[0]/(U[1]-U[0]);c=B.z;p=B.a;m=abs(c[:,0])<.006;lip=p[m&(c[:,2]>1.360)&(c[:,2]<1.374)&(c[:,1]<-.12),1].min();ch=p[m&(c[:,2]>1.325)&(c[:,2]<1.350)&(c[:,1]<-.10),1].min()
    j=abs(p[(abs(c[:,2]-1.368)<.008)&(c[:,1]<-.02)&(abs(c[:,0])<.11),0]).max();n=abs(p[(abs(c[:,2]-1.318)<.006)&(abs(c[:,0])<.09),0]).max()
    return dict(eyes=round(float(a),2),chin=round(float(lip-ch)*1e3,1),jaw=round(float(j/n),2))
NAME=dict(f1='Woman 1, fine and long (the dyer)',f2='Woman 2, round and full',f3='Woman 3, wide high cheekbones',f4='Woman 4, broad nose, full lips',f5='Woman 5, old and lean',f6='Woman 6, strong square jaw',m1='Man 1, square and heavy',m2='Man 2, long, hooked nose',m3='Man 3, young and soft',m4='Man 4, broad nose, full lips',m5='Man 5, old and lean',m6='Man 6, wide flat cheekbones',f7='Woman 7, long with a high arched nose',m7='Man 7, round and heavy',m8='Man 8, lean with a pointed chin')
NOSE=dict(f2=('m3',35.,17.5),f3=('m6',32.,17.),f4=('m4',40.,17.5),f5=('m5',34.,19.5),f6=('m2',31.,19.),f7=('m2',32.5,20.))   # whose nose hers is formed after, how wide and how deep hers is (mm)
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
# the side view of each face in mm. root: how far the dip of the nose stands before the front of the eyeball; brow: how far the brow stands before the root; ahead: tip before root; deep: tip before the foot of the nose;
# bow: under 1 a full bridge, over 1 a hollow one; hump: a bump on it; tipz: tip up (+) or down; chin: how far the chin goes back; fill: skin between inner brow and nose root; short: the whole nose tip and base higher; shut: lips closed further; fall: how far a woman's forehead has gone back 60 mm above the pupils
SIDE=dict(f7=dict(chin=3.6,fill=2.0,short=6.5,root=13.4,brow=3.4,ahead=26.2,deep=17.8,bow=.84,hump=2.4,tipz=-1.4,rz=.0030,fall=7.0),m7=dict(chin=5.0,root=10.2,brow=3.4,ahead=23.5,deep=17.4,bow=1.22,tipz=.6),m8=dict(chin=4.6,root=10.2,brow=3.4,ahead=23.8,deep=16.9,bow=1.42,tipz=2.6),f2=dict(chin=4.2,fill=2.3,short=2.6,root=13.2,brow=2.8,ahead=21.5,deep=16.6,bow=1.62,tipz=2.6,fall=5.0),f3=dict(chin=4.2,fill=2.3,root=13.,brow=2.8,ahead=20.8,deep=16.4,bow=1.45,fall=7.0),f4=dict(chin=6.2,shut=.55,root=13.,brow=3.0,ahead=23.,deep=16.6,bow=1.22,tipz=-.4,fall=5.5),
 f5=dict(root=12.6,brow=3.4,ahead=26.,deep=18.6,bow=.92,hump=2.0,tipz=-2.4,fall=8.0),f6=dict(chin=2.8,fill=2.5,root=13.,brow=3.2,ahead=24.8,deep=17.8,bow=1.0,fall=7.5),
 m1=dict(root=10.4,brow=4.2,ahead=26.5,deep=17.4,bow=1.02),m2=dict(root=9.6,brow=4.4,ahead=29.,deep=18.4,bow=.90,hump=2.4,tipz=.4,rz=.0015),m3=dict(chin=6.0,root=10.4,brow=3.0,ahead=22.5,deep=17.2,bow=1.28,tipz=1.2),
 m4=dict(chin=3.2,root=10.4,brow=3.8,ahead=24.5,deep=17.4,bow=1.32),m5=dict(root=9.8,brow=4.4,ahead=28.6,deep=18.6,bow=.95,hump=1.8,tipz=-.6,rz=.0008),m6=dict(root=10.4,brow=2.8,ahead=25.4,deep=17.4,bow=1.24))
def evenat(B,w,n):
    """lets the skin settle where w, asked with the points themselves (x without its sign) and the shared layout, says so"""
    from body import nrm
    for v_,f_,c_ in(('a','f','z'),('a1','f1','c1')):
        p=getattr(B,v_).copy();f=getattr(B,f_);W=w(np.c_[abs(p[:,0]),p[:,1:]],np.c_[abs(getattr(B,c_)[:,0]),getattr(B,c_)[:,1:]]);E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];on=W>1e-3;E=E[on[E].any(1)];dg=np.maximum(np.bincount(E.ravel(),minlength=len(p)),1)
        if v_=='a':ln=np.linalg.norm(p[E[:,0]]-p[E[:,1]],axis=1);h_=(np.bincount(E[:,0],ln,len(p))+np.bincount(E[:,1],ln,len(p)))/dg;W=W*np.minimum(1,(np.percentile(h_[on],10)/np.maximum(h_,1e-7))**2)   # fine and coarse patches settle at one pace, so no step grows between them
        J=np.array(B.join) if v_=='a' and getattr(B,'join',None) else None
        for i_ in range(n if v_=='a' else max(1,n//6)):
            if J is not None and i_%4==3:
                for a_,t_ in enumerate((.25,.5,.75)):p[J[:,2+a_]]=p[J[:,0]]*(1-t_)+p[J[:,1]]*t_
            q=np.stack([np.bincount(E[:,0],p[E[:,1],j],len(p))+np.bincount(E[:,1],p[E[:,0],j],len(p)) for j in range(3)],1)/dg[:,None];
            if i_%20==0:nn=nrm(p,f)[on]   # only in and out: sideways it would fold the skin where fine and coarse patches meet
            p[on]+=nn*(((q-p)[on]*nn).sum(1)*(.8*W[on]))[:,None]
        setattr(B,v_,p)
    if getattr(B,'join',None):from fine import rejoin;rejoin(B)
def sided(B,k):
    """the face set to its own side view: the skin moves only forwards and backwards (the tip also up or down), the most along the middle line, less towards the cheeks"""
    G=SIDE[k];rz=G.get('rz',.004);e=B.e;y0=e[1]-B.R;bv=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);H=np.arange(-.062,.105,.0005);Y=[]
    for h in H:
        q=bv.ray_cast(V((0,-.5,e[2]+h)),V((0,1,0)))[0];Y.append(np.nan if q is None else y0-q[1])
    Y=np.array(Y);ok=np.isfinite(Y);Y=np.interp(H,H[ok],Y[ok]);w=(H>-.050)&(H<-.018);it=np.nonzero(w)[0][Y[w].argmax()];w=(H>H[it]-.020)&(H<H[it]-.005);ib=np.nonzero(w)[0][Y[w].argmin()];ht,hb=H[it],H[ib];root,ah=G['root']*1e-3,G['ahead']*1e-3;tip=root+ah;base=tip-G['deep']*1e-3;M=Y[ib]-base
    T=Y.copy();s_=np.clip((rz-H)/(rz-(ht+.004)),0,1);line=root+(ah-.0008)*s_**G['bow']+G.get('hump',0)*1e-3*np.exp(-((s_-.36)/.20)**2);T=np.where((H<=rz)&(H>=ht+.004),line,T);T=np.where((H<ht+.004)&(H>=ht-.001),Y+tip-Y[it],T);u=np.clip((ht-.001-H)/(ht-.001-hb),0,1);u=u*u*(3-2*u);T=np.where((H<ht-.001)&(H>=hb),Y+(tip-Y[it])*(1-u)-M*u,T);T=np.where(H<hb,Y-M,T)
    b=root+G['brow']*1e-3;up=(H>rz);t=np.clip((H-rz)/(.017-rz),0,1);T=np.where(up&(H<=.017),root+(b-root)*t*t*(3-2*t),T);ihb=np.argmin(abs(H-.017));T=np.where(H>.017,Y+(b-Y[ihb])*(1-ss(.030,.105,H))+0,T)
    if 'fall' in G:
        F=b+.0003-G['fall']*1e-3*(np.clip(H-.022,0,1)/.038)**2.1;w=ss(.056,.098,H);T=np.where(H>.017,F*(1-w)+Y*w,T)
    d=T-Y;d=np.convolve(np.pad(d,6,'edge'),np.ones(13)/13,'valid')
    for v_,c_ in(('a','z'),('a1','c1')):
        p=getattr(B,v_).copy();c=getattr(B,c_);h=p[:,2]-e[2];x=abs(p[:,0]);fr=1-ss(-.105,-.055,c[:,1]);D=np.interp(h,H,d)
        lo=ss(-.004,-.046,h)*(1-ss(.030,.088,x))*(1-ss(-.095,-.015,c[:,1]))*(1-ss(-.085,-.120,h));xa=np.interp(h,[-.05,-.03,-.01,.002,.010,.018,.05],[.010,.012,.007,.005,.007,.018,.030]);xb=np.interp(h,[-.05,-.03,-.01,.002,.010,.018,.05],[.028,.028,.024,.0175,.026,.044,.095]);n_=(1-ss(xa,xb,x))*fr
        dy=-M*lo*(1-n_)+D*n_;dy=np.where(h<hb,-M*(lo*(1-n_)+n_),dy);p[:,1]-=dy
        g=np.exp(-((x/.012)**2+((h-ht)/.010)**2))*fr;p[:,2]+=G.get('tipz',0)*1e-3*g;setattr(B,v_,p)
    evenat(B,lambda p,c:.9*np.exp(-(((p[:,0]-.0245)/.0135)**2+((p[:,2]-e[2]+.0195)/.0165)**2)**2)*(c[:,1]<-.10)*ss(1.18,1.50,np.linalg.norm(p-e,axis=1)/B.R),320 if k[0]=='f' else 60)   # from the inner eye down beside the nose
    for v_,c_ in(('a','z'),('a1','c1')):
        p=getattr(B,v_);c=getattr(B,c_);h=p[:,2]-e[2];x=abs(p[:,0]);fr=1-ss(-.105,-.050,c[:,1])
        if 'chin' in G:p[:,1]+=G['chin']*1e-3*ss(hb-.017,hb-.036,h)*(1-ss(-.105,-.145,h))*(1-ss(.026,.074,x))*fr
        if 'fill' in G:   # the inner ends of the brow bone back, the skin below them out: no frown
            d_=np.linalg.norm(np.c_[x,p[:,1:]]-e,axis=1)/B.R;g=G['fill']*1e-3*fr;p[:,1]+=g*(1.15*np.exp(-((x-.0195)/.0095)**2-((h-.0205)/.0080)**2)-.85*np.exp(-((x-.0185)/.0080)**2-((h-.0065)/.0055)**2)*ss(1.12,1.45,d_))
        if 'short' in G:p[:,2]+=G['short']*1e-3*ss(hb-.011,hb+.002,h)*(1-ss(ht+.004,ht+.022,h))*(1-ss(.021,.036,x))*fr
    if 'shut' in G:   # the two lips pressed together along the line of the mouth
        bv=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);X_=np.arange(0,.021,.002);L=[]
        for x_ in X_:
            hs=np.arange(hb-.030,hb-.012,.0002);ys=np.array([(bv.ray_cast(V((x_,-.5,e[2]+q)),V((0,1,0)))[0] or V((0,-1,0)))[1] for q in hs]);L.append(hs[ys.argmax()])
        cf=np.polyfit(X_,L,2);print('>> mouth line',np.round(np.array(L)*1e3,1))
        from body import nrm
        for v_,f_,c_ in(('a','f','z'),('a1','f1','c1')):
            p=getattr(B,v_);n=nrm(p,getattr(B,f_));x=abs(p[:,0]);h=p[:,2]-e[2]-np.polyval(cf,x);p[:,2]+=G['shut']*1e-3*np.clip(n[:,2]*1.6,-1,1)*np.exp(-(h/.0032)**4)*(1-ss(.020,.026,x))*(getattr(B,c_)[:,1]<-.09)
    if k=='f2':evenat(B,lambda p,c:.9*np.exp(-(((p[:,0]-.0245)/.0085)**2+((p[:,2]-e[2]+.020)/.0120)**2)**2)*(c[:,1]<-.08)*ss(1.3,1.6,np.linalg.norm(p-e,axis=1)/B.R),500)   # no bright edge beside her nose
    evenat(B,lambda p,c:.6*np.exp(-(p[:,0]/.012)**2-((p[:,2]-e[2]-.013)/.011)**2)*(c[:,1]<-.10),50 if k[0]=='f' else 14)   # between the brows
    evenat(B,lambda p,c:.55*np.exp(-(p[:,0]/.007)**2-((p[:,2]-e[2]+.007)/.019)**2)*(c[:,1]<-.10),70)   # along the bridge
    if k=='f6':evenat(B,lambda p,c:.9*np.exp(-((p[:,0]/.012)**2+((p[:,2]-e[2]-.001)/.010)**2)**2)*(c[:,1]<-.10),420)   # the root of her nose
    if k[0]=='f':evenat(B,lambda p,c:.85*np.exp(-((np.linalg.norm(p-e,axis=1)/B.R-2.45)/.45)**4)*ss(.004,.010,p[:,2]-e[2])*(c[:,1]<-.05),110)   # above the lids
    if k[0]=='f':evenat(B,lambda p,c:.85*ss(1.18,1.42,np.linalg.norm(p-B.e,axis=1)/B.R)*(1-ss(2.1,2.9,np.linalg.norm(p-B.e,axis=1)/B.R))*(1-ss(-.007,.001,p[:,2]-B.e[2]))*(c[:,1]<-.05),220)   # under the eye
    if k[0]=='f':evenat(B,lambda p,c:.85*np.exp(-(((p[:,0]-.055)/.026)**2+((p[:,2]-e[2]+.022)/.016)**2)**2)*(c[:,1]<-.05)*ss(1.35,1.65,np.linalg.norm(p-e,axis=1)/B.R),160)   # the cheekbone
    evenat(B,lambda p,c:.8*np.exp(-((c[:,0]-.0190)/.0050)**2-((c[:,2]-1.4130)/.0085)**2)*(c[:,1]<-.115),60)   # the outer edge of the nostril wings
    if getattr(B,'join',None):from fine import rejoin;rejoin(B)
    return again(B)
def corner_in(B,d):
    """the inner corner of the eye nearer to the nose; the ball stays"""
    from fine import lidrows
    q=B.a1[[r_[0] for r_ in lidrows()]];q=q[np.linalg.norm(q-B.e,axis=1)<B.R*2.6];c=q[q[:,0].argmin()]
    for v_ in('a','a1'):p=getattr(B,v_);x=np.c_[abs(p[:,0]),p[:,1:]]-c;p[:,0]-=np.sign(p[:,0])*d*np.exp(-(x[:,0]/.0052)**2-(x[:,1]/.012)**2-(x[:,2]/.0046)**2)
def finished(B,k):
    """the same last steps the first woman went through, each by its own measure"""
    from womanface import apart,repair
    apart(B,APART[k]);repair(B)
    from womanface import even
    even(B,lambda Z:.8*np.exp(-(((np.c_[abs(Z[:,0]),Z[:,1:]]-[0,-.105,1.553])/[.075,.060,.026])**2).sum(1)**2),96)
    return sided(noseof(again(B),k),k)
def again(B):
    from body import nrm
    for v_ in('a','a1'):q=getattr(B,v_);assert np.isfinite(q).all()
    B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);B.n1=nrm(B.a1,B.f1);return B
def approved():
    """the first woman exactly as she was approved, read from the kept file"""
    import pickle;B=type('B',(),{})();B.__dict__.update(pickle.load(open('woman_LOCKED2.pkl','rb')));B.P=dict(woman.person_('g'),browarch=1.9);B.m=0;return again(B)
def base(k):
    """one of the base faces, as a head on the shared mesh"""
    if k[0]=='f':
        sys.argv[-1]='wc'
        if k=='f1':return approved()
        import fine;fine.FOLD=FOLDS.get(k,(1.,1.));woman.ears=lambda B,even=1:_ears(B,*WEAR[k],even);woman.VAR[k]=WOMEN[k];woman.EY[k]=EYE_[k]
        P=dict(W_,head=W_.get('head',1)*1.035,ear=EARS[k],eye=.915,almond=EYE_[k],uneven=.8,after=lambda o:more(woman.womanly(o,WOMEN[k]),SKULL[k]),jawc=JAW_[k][0],neckw=JAW_[k][1],**{**dict(ek=1.13,azwide=.12,eyedx=woman.EYEDX,eyedy=.0034,browlift=.0002,lashln=.62,browsoft=1),**BROW_[k]})
        return aged(finished(woman.finish(make(P)),k),AGE.get(k,0))
    import fine;fine.FOLD=(1.,1.)
    sys.argv[-1]=k;B=aged(wide_(make(dict(M_,after=lambda o:more(o,SKULL[k]),uneven=MEN_[k].get('uneven',.6),browlift=.0003,browsoft=1.,name_=k,**{**dict(ek=1.03,azwide=.0,eyedx=-.0046,eyedy=.0030),**{q:v for q,v in MEN_[k].items() if q not in('uneven','lipsout')}}))),AGE.get(k,0))
    if k in GIRTH:
        import facemix as FM;FM.column(B,B.c1,GIRTH[k]);B=again(B)
    return B
GIRTH=dict(m7=432.,m8=362.)   # a heavy man's neck, in mm round
def turned(o,B):
    """both eyes on the one who looks at them"""
    n=len(o.data.vertices);v=np.zeros(n*3);o.data.vertices.foreach_get('co',v);v=v.reshape(-1,3);sd=1 if v[:,0].mean()>0 else -1;c=B.e*[sd,1,1];v=(v-c)@np.array(mathutils.Matrix.Rotation(-sd*math.atan(B.e[0]/3.3),3,'Z')).T+c;o.data.vertices.foreach_set('co',v.ravel());o.data.update()
LOOK_=dict(f1=dict(browt=.35,browtilt=.10),f2=dict(browt=.5,browtilt=.06),f3=dict(browt=.5,browtilt=.10),f4=dict(browt=.8,browtilt=.12),f5=dict(browt=.3,browtilt=.02),f6=dict(browt=1.2,browtilt=.06),f7=dict(browt=.7,browtilt=.08))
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
