"""the twelve grown faces every other human face is mixed from: six women and six men on one shared mesh layout (the same points in the same order), so that any of them can be blended. b.sh basefaces.py f1,f2,m1 (full: clean pictures). Writes b_<name>.jpg: front, three-quarter and side"""
import os,sys;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from folk import *
import woman,math,mathutils
_N=dict(neck=.17,neckd=.07,set=1)
WOMEN={
 # round and full: full cheeks, short nose, small chin
 'f2':dict(_N,taper=.050,apple=3.4,hollow=-2.6,bone=-.4,nosew=1.10,nosed=.92,ball=1.10,tip=.0030,bridge=.0020,lips=1.12,pout=.8,mouthw=.98,chinw=.92,chinh=.90,long=-.0075,corner=.0020,own=[((.070,-.078,1.404),(.036,.056,.036),(.0070,-.0024,0)),((.052,-.100,1.352),(.030,.036,.016),(.0030,-.0020,-.0010))]),
 # wide high cheekbones over a narrow chin, a low flat bridge
 'f3':dict(_N,taper=.120,apple=.6,hollow=1.6,bone=5.0,nosew=.98,nosed=.84,ball=.94,tip=.0012,bridge=.0060,lips=1.10,pout=.6,mouthw=.98,chinw=.80,long=-.0040,corner=.0010,own=[((.080,-.078,1.440),(.026,.040,.020),(.0068,-.0050,.0010)),((.040,-.138,1.496),(.040,.030,.012),(0,.0036,0)),((.046,-.134,1.481),(.024,.026,.009),(0,-.0018,-.0014))]),
 # broad nose, full lips, a high round forehead and a long oval face
 'f4':dict(_N,taper=.090,apple=1.2,hollow=.6,bone=1.8,nosew=1.32,nosed=.86,ball=1.20,tip=.0008,bridge=.0036,lips=2.05,pout=2.7,mouthw=1.12,chinw=.90,long=-.0030,corner=.0010,own=[((0,-.140,1.545),(.060,.050,.030),(0,-.0050,0)),((0,-.110,1.336),(.070,.070,.024),(0,0,-.0030))]),
 # old and lean: hollow cheeks, thin lips, a long bent nose
 'f5':dict(_N,taper=.110,apple=-1.0,hollow=5.4,bone=3.2,nosew=.94,nosed=1.10,ball=.95,tip=-.0036,bridge=-.0044,lips=.60,pout=-.4,mouthw=1.08,chinw=.96,long=-.0050,corner=-.0010,own=[((.052,-.094,1.350),(.018,.030,.013),(.0026,-.0020,-.0034)),((.040,-.120,1.432),(.022,.030,.009),(0,.0036,0)),((.088,-.070,1.495),(.026,.044,.034),(-.0040,0,0))]),
 # strong: a square jaw, a broad chin, low straight brows
 'f6':dict(_N,taper=-.030,apple=-.2,hollow=2.8,bone=1.6,nosew=.92,nosed=1.04,ball=.86,tip=-.0012,bridge=-.0034,lips=.84,pout=.3,mouthw=1.12,chinw=1.24,long=-.0055,corner=.0002,own=[((.078,-.050,1.366),(.034,.056,.030),(.0066,0,-.0016)),((.040,-.138,1.496),(.044,.028,.010),(0,-.0036,-.0030)),((.022,-.122,1.340),(.020,.030,.016),(.0040,-.0014,0))])}
EYE_={'f2':(.17,.0),'f3':(.26,.12),'f4':(.13,.08),'f5':(.32,-.07),'f6':(.24,.01)}
def more(o,V):
    """what the common brushes cannot say: how tall and long the skull is, the lips, the width of nose and mouth"""
    s=Sc(o);x,y,z=CX.T;g=lambda k,d=0.:V.get(k,d);hd=x<.14;ne=1-EAR*ss(.078,.092,x)
    s.p[:,2]+=g('crown')*ss(1.495,1.600,z)*hd*ne;s.p[:,1]+=g('behind')*ss(.01,.09,y)*ss(1.37,1.43,z)*hd*ne;s.p[:,0]*=1+g('skullw')*ss(1.47,1.53,z)*hd*ne
    if g('nose_',.0044):   # a nose that stands as far out of the face as real ones do
        n_=g('nose_',.0056);s.mv((0,-.154,1.4175),(.0165,.034,.0150),(0,-n_,0));s.mv((0,-.146,1.4370),(.0095,.030,.0150),(0,-n_*.42,0))
    if 'neckw' in V:   # the neck as strong as the jaw above it
        w=np.exp(-((z-1.292)/.040)**4)*(x<.105);c=s.p[w>.6][:,1].mean();s.p[:,0]*=1+(V['neckw']-1)*w;s.p[:,1]=c+(s.p[:,1]-c)*(1+(V['neckw']-1)*.8*w)
    # the braincase laid onto one egg: as wide, long and high as it is, without peaks or flats
    k=g('round',.85);sk=hd&(ne>.99);mid_=sk&(x<.004);bnd=mid_&(abs(z-1.497)<.012);C=np.array([0,(s.p[bnd&(y<0),1].mean()+s.p[bnd&(y>0),1].mean())/2+.004,s.p[bnd,2].mean()]);q=s.p-C;band=sk&(abs(z-1.520)<.022);wa=np.percentile(s.p[band,0],99);fr=-(q[mid_&(abs(z-1.530)<.010)&(y<0),1].min())*1.02;bk=q[mid_&(z>1.44)&(y>.03),1].max();tp=q[sk&(z>1.57),2].max()
    n_=2.2;R_=((abs(q[:,0])/wa)**n_+(np.where(q[:,1]<0,-q[:,1]/fr,q[:,1]/bk))**n_+(np.maximum(q[:,2],0)/tp)**n_)**(1/n_);w=k*np.where(y<0,ss(1.512,1.560,z),1)*ss(1.470,1.530,z)*hd*ne*ss(.55,.75,R_);w=w+(1-w)*0;s.p+=(w*(1/np.maximum(R_,.3)-1))[:,None]*q
    if 'lips' in V:
        s.sc((0,-.146,1.3768),(.036,.030,.0200),(g('mouthw',1.),1,g('lips',1.)));p_=g('pout');s.mv((0,-.151,1.3850),(.0200,.022,.0075),(0,-.0019*p_,.0003));s.mv((0,-.150,1.3675),(.0185,.022,.0080),(0,-.0031*p_,0));s.mv((.0090,-.150,1.3915),(.0080,.020,.0045),(0,-.0006,.0009));s.mv((0,-.151,1.3920),(.0042,.020,.0045),(0,.0005,-.0006));s.mv((.0315,-.128,1.3775),(.0075,.020,.0065),(0,.0010,g('corner')))
    s.p[:,2]+=EAR*ss(.078,.092,x)*g('earup',.0055)   # the ear reaches from the brow to the base of the nose
    for c,r,d in g('own',[]):s.mv(c,r,d)
    if 'rest' in V:   # seen from the side, how far the chin comes to rest behind the lower lip
        for _ in range(3):
            lo=s.p[np.linalg.norm(np.c_[x,y,z]-[0,-.150,1.3675],axis=1).argmin(),1];d=lo+V['rest']-s.p[(x<.012)&(z>1.325)&(z<1.350)&(y<-.10),1].min();s.mv((0,-.128,1.339),(.036,.046,.022),(0,d,0));s.mv((.028,-.112,1.340),(.024,.036,.014),(0,d*.4,0))
    return s.out()
SKULL={'f1':{},'f2':dict(crown=-.004,skullw=.0),'f3':dict(crown=-.003,behind=.004,skullw=.015),'f4':dict(crown=.005,behind=.006,skullw=-.02),'f5':dict(nose_=.0046,crown=-.002,skullw=-.030,own=[((0,-.110,1.336),(.075,.075,.024),(0,0,-.0065))]),'f6':dict(crown=.003,skullw=.0,own=[((0,-.110,1.336),(.075,.075,.024),(0,0,-.0045))]),
 'm1':dict(neckw=.93,rest=.0030,crown=-.006,skullw=.0,mouthw=1.06,lips=.95,corner=-.0008),'m2':dict(nose_=.0040,neckw=.90,rest=.0015,crown=.010,skullw=-.05,mouthw=.90,lips=.95,pout=.1,corner=.0004),'m3':dict(neckw=.94,rest=.0020,crown=-.004,skullw=.01,mouthw=.92,lips=1.30,pout=.5,corner=.0014),
 'm4':dict(neckw=.91,rest=.0015,crown=.003,behind=.002,skullw=-.02,mouthw=1.10,lips=1.60,pout=1.2),'m5':dict(nose_=.0044,neckw=.89,rest=.0010,crown=-.002,skullw=-.04,mouthw=1.04,lips=.70,pout=-.4,corner=-.0014),'m6':dict(neckw=.90,rest=.0015,crown=-.003,behind=-.006,skullw=-.012,mouthw=.96,lips=1.15,pout=.3,corner=.0002)}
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
MAPART=dict(m1=4,m2=6,m3=7,m4=8,m5=3,m6=6)
def wide_(B,k=None):
    from womanface import apart
    B=jawed(B);apart(B,MAPART[B.P['name_']]);return again(B)
def jawed(B):return woman.eased(B,[((.080,-.040,1.345),(.034,.055,.036),.6,110)])   # no step where a man's jaw meets his neck
JAW_={'f2':(.2,1.24),'f3':(.35,1.21),'f4':(.45,1.21),'f5':(.5,1.19),'f6':(-.1,1.25)}
BROW_={'f2':dict(browarch=1.7),'f3':dict(browarch=1.2,lidtop=.05,eyedx=-.0062),'f4':dict(browarch=1.8,eyedx=-.0060),'f5':dict(browarch=1.3,browz=-.0008,lidtop=.12,eyedx=-.0060),'f6':dict(browarch=.6,browz=-.0022)}
APART=dict(f2=9,f3=11,f4=12,f5=10,f6=8)
_=lambda *a:list(a)
MEN_={
 'm1':dict(eye=.86,almond=(.14,.02),face=dict(wide=-.008,long=-.05,jaw=3.0,chinwide=4.0,chin=2.0,ridge=3.8,jowl=1.6,cheekbone=1.6,hollow=.6,lips=-1.2,hump=.6,browup=-1.0)),
 'm2':dict(eye=.86,nose=(.62,1.06,1.10),almond=(.24,-.03),face=dict(wide=-.085,long=.10,hump=4.6,droop=2.0,hollow=3.4,temple=2.0,jaw=-1.6,chin=1.8,lips=-1.0,ridge=1.4,cheekbone=1.6)),
 'm3':dict(eye=.98,nose=(.70,.66,.74),almond=(.07,.03),mouth=(.92,1,1.06),face=dict(wide=-.020,long=-.10,hollow=-4.2,jaw=-1.2,ridge=-1.8,tip=1.0,chin=-.6,fold=-1.0,browup=1.0,brow=1.4)),
 'm4':dict(eye=.90,nose=(1.22,.80,.92),almond=(.12,.05),mouth=(1.12,1,1.42),lipsout=1,face=dict(wide=-.020,wings=2.6,hump=-2.6,lips=3.2,ridge=1.4,cheekbone=2.2,hollow=.8,jaw=.6,chin=.6,brow=1.2)),
 'm5':dict(eye=.82,nose=(.86,.94,1.06),almond=(.26,-.10),uneven=1.0,face=dict(wide=-.03,long=.05,hollow=4.4,temple=3.6,droop=3.4,hump=2.0,tip=1.2,under=3.4,fold=3.2,cheekbone=2.6,lips=-3.8,chin=2.8,jowl=2.6,ridge=2.4)),
 'm6':dict(eye=.84,nose=(.90,.70,.92),almond=(.36,.12),face=dict(wide=.002,long=.02,cheekbone=5.2,hollow=1.8,hump=-3.4,ridge=-1.6,jaw=1.0,chin=.4,lips=.4,wings=1.0,browup=.4))}
LIMITS=dict(eyes=(.95,1.90),chin=(-6.,3.),jaw=dict(f=(1.10,1.40),m=(.80,1.15)))   # a man's neck is nearly as wide as his jaw
def measures(B):
    """what makes a face believable, as numbers: the room between the eyes against one eye's width; how far the chin stands before (+) or behind (-) the lower lip, in mm; the width of the jaw against the neck under it"""
    bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);r=[]
    for s in(1,-1):u,_l=H.lids(bv,s,B.R);r.append(np.sort(B.e[0]+s*B.R*np.sin(u[[0,-1],0])*(1 if s>0 else 1)))
    U=r[0];a=2*U[0]/(U[1]-U[0]);c=B.z;p=B.a;m=abs(c[:,0])<.006;lip=p[m&(c[:,2]>1.360)&(c[:,2]<1.374)&(c[:,1]<-.12),1].min();ch=p[m&(c[:,2]>1.325)&(c[:,2]<1.350)&(c[:,1]<-.10),1].min()
    j=abs(p[(abs(c[:,2]-1.368)<.008)&(c[:,1]<-.02)&(abs(c[:,0])<.11),0]).max();n=abs(p[(abs(c[:,2]-1.318)<.006)&(abs(c[:,0])<.09),0]).max()
    return dict(eyes=round(float(a),2),chin=round(float(lip-ch)*1e3,1),jaw=round(float(j/n),2))
NAME=dict(f1='Woman 1, fine and long (the dyer)',f2='Woman 2, round and full',f3='Woman 3, wide high cheekbones',f4='Woman 4, broad nose, full lips',f5='Woman 5, old and lean',f6='Woman 6, strong square jaw',m1='Man 1, square and heavy',m2='Man 2, long, hooked nose',m3='Man 3, young and soft',m4='Man 4, broad nose, full lips',m5='Man 5, old and lean',m6='Man 6, wide flat cheekbones')
def finished(B,k):
    """the same last steps the first woman went through, each by its own measure"""
    from womanface import apart,repair
    apart(B,APART[k]);repair(B);again(B);return B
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
        woman.VAR[k]=WOMEN[k];woman.EY[k]=EYE_[k]
        P=dict(W_,head=W_.get('head',1)*1.035,ear=.50,eye=.915,almond=EYE_[k],uneven=.8,after=lambda o:more(woman.womanly(o,WOMEN[k]),SKULL[k]),jawc=JAW_[k][0],neckw=JAW_[k][1],**{**dict(ek=1.13,azwide=.12,eyedx=woman.EYEDX,eyedy=.0034,browlift=.0002,lashln=.62,browsoft=1),**BROW_[k]})
        return aged(finished(woman.finish(make(P)),k),AGE.get(k,0))
    sys.argv[-1]=k;return aged(wide_(make(dict(M_,after=lambda o:more(o,SKULL[k]),uneven=MEN_[k].get('uneven',.6),browlift=.0003,browsoft=1.,name_=k,**dict(ek=1.03,azwide=.0,eyedx=-.0046,eyedy=.0030),**{q:v for q,v in MEN_[k].items() if q not in('uneven','lipsout')}))),AGE.get(k,0))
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
        for i,a in enumerate((0,-38,-90)):turn(a);n=f'b_{k}_{i}.png';shot(n,0,z,3.3,372,int(PX*.92),PX,x=0 if i<2 else -.022);N.append(n)
        tile(f'b_{k}.jpg',N,3);print('>> drawn',k,flush=True)
