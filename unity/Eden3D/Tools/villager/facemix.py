"""new people from the twelve approved faces: two or three of one sex are blended on the shared mesh, then a few small linked sliders move whole features together, each within its own limit and all within one allowance. A face that breaks a real proportion is thrown away. Needs numpy only."""
import json,math,os,numpy as np
HERE=os.path.dirname(os.path.abspath(__file__));A=np.array
def ss(a,b,x):t=np.clip((np.asarray(x,float)-a)/(b-a),0,1);return t*t*(3-2*t)
NAMES=[g+str(i) for g,n in(('f',7),('m',8)) for i in range(1,n+1)]   # seven women, eight men
# what each slider does at its limit (1 or -1), and how far it may go. The words say which parts are linked to it
SLIDERS=dict(long='the face below the eyes longer: nose, lips and chin all come down in step, the throat follows',wide='cheekbones, jaw and half of the neck wider together',jaw='the corners of the jaw wider, the lower cheek and the neck with them',chin='the chin further forward and a little lower',
 nose_long='tip and foot of the nose lower, the upper lip gives way by half',nose_wide='wings and tip wider, the corners of the mouth follow a little',nose_out='the tip further out, the bridge follows by half',bridge='the bridge fuller, or hollow',mouth='the mouth wider, the folds beside it follow',lips='both lips fuller and further out, still closed on the same line',
 apart='the eyes further apart: ball, lids, lashes and brows move as one, the root of the nose widens',eye='eyes larger, ball and lids alike; it goes along with half of a longer opening',tilt='the outer corners of the eyes higher',brow='the brow higher, with its hair',cheek='fuller cheeks, also below the jaw',ear='larger ears',crown='the top of the head higher',skull='the head above the ears wider, the ears go with it',back='the back of the head further back',neck='the neck thicker or thinner, running out into jaw and shoulders',eye_long='the eye opening longer, its lids sliding over the same ball',eye_high='the eye opening higher')
AMOUNT=dict(long=8.5,wide=5.,jaw=6.5,chin=8.5,nose_long=5.,nose_wide=6.5,nose_out=4.5,bridge=1.4,mouth=7.,lips=1.5,apart=4.,eye=.035,tilt=4.5,brow=2.4,cheek=3.2,ear=.26,crown=8.,skull=6.,back=11.,neck=.25,eye_long=.22,eye_high=.08)   # mm, except eye, ear, neck, eye_long and eye_high (a part of their size) and tilt (degrees)
ALLOW=4.2   # all sliders together: the root of the sum of their squares
PAIRS=[('wide','jaw',1,1.25),('wide','cheek',1,1.3),('jaw','cheek',1,1.3),('long','nose_long',1,1.25),('long','wide',-1,1.35),('nose_out','bridge',1,1.3),('nose_out','chin',-1,1.1),('nose_wide','nose_long',-1,1.4),('apart','nose_wide',-1,1.2),('eye','apart',-1,1.1),('mouth','jaw',-1,1.2),('lips','chin',1,1.3),('crown','back',1,1.5),('wide','skull',-1,1.2),('long','crown',-1,1.3)]   # two that add up: a+s*b may not pass the last number
REAL=dict(face_width=((132,155),(124,146)),jaw_width=((105,140),(98,125)),face_height=((111,135),(104,124)),nose_height=((45,59),(42,55)),nose_width=((31,45),(28,41)),nose_out=((17,26),(16,25)),head_breadth=((144,163),(137,156)),head_length=((185,210),(175,199)),pupils=((59,71),(56,68)),mouth_width=((44,58),(42,55)),eyes_apart=((28,43),(27,42)),eye_width=((27.5,34.5),(25.5,34)),ear_length=((55,71),(51,67)),neck_girth=((356,462),(297,392)),
 spacing=((.84,1.34),(.84,1.34)),profile=((161,177),(161,177)),jaw_neck=((.80,1.22),(.94,1.32)))   # men, women. spacing: room between the eyes against one eye; profile: degrees from brow over the foot of the nose to the chin; jaw_neck: width of the jaw against that of a round neck of the same girth
def limited(s):
    """the sliders brought back inside their own limits, the limits of pairs and the allowance for all"""
    s={k:float(np.clip(v,-1,1)) for k,v in s.items() if abs(v)>1e-9}
    for a,b,g,m in PAIRS:
        t=s.get(a,0)+g*s.get(b,0)
        if abs(t)>m:
            for q in(a,b):
                if q in s:s[q]*=m/abs(t)
    n=math.sqrt(sum(v*v for v in s.values()));return {k:v*min(1,ALLOW/n) for k,v in s.items()} if n else s
class Face:pass
def blend(bank,mix,keys=('a','a1'),c=None):
    """mix: {name: part}. Round the eyes the distance from the middle of the ball is mixed on its own, so that lids still lie on the ball"""
    t=sum(mix.values());mix={k:v/t for k,v in mix.items()};assert len({k[0] for k in mix})==1;B=Face();B.mix=mix;B.e=sum(w*bank[k]['e'] for k,w in mix.items());B.R=sum(w*float(bank[k]['R']) for k,w in mix.items());B.sk=sum(w*bank[k]['sk'] for k,w in mix.items())
    for v in keys:
        p=sum(w*bank[k][v].astype(float) for k,w in mix.items())
        o={k:w for k,w in mix.items() if k!='f1'}
        if c is not None and 'f1' in mix and o:   # the first woman wears a dress whose edge is pressed into the shoulders: there the others count alone
            z=c if v=='a1' else bank['z'];t_=(1-ss(1.285,1.325,z[:,2]))[:,None];p=p*(1-t_)+t_*sum(w*bank[k][v].astype(float) for k,w in o.items())/sum(o.values())
        sd=np.where(p[:,0]<0,-1.,1.);q=np.c_[p[:,0]*sd,p[:,1:]]-B.e;r=np.linalg.norm(q,axis=1);i=np.nonzero(r<2.6*B.R)[0]
        rr=sum(w*np.linalg.norm(np.c_[bank[k][v][i,0]*sd[i],bank[k][v][i,1:]]-bank[k]['e'],axis=1)/float(bank[k]['R']) for k,w in mix.items())*B.R;f=1-ss(1.5,2.5,r[i]/B.R);q=q[i]*(1+f*(rr/np.maximum(r[i],1e-9)-1))[:,None];p[i]=(q+B.e)*np.c_[sd[i],0*sd[i]+1,0*sd[i]+1];setattr(B,v,p)
    return B
def extremes(p,c,e):
    """the landmarks, in mm, found anew on this face from the shared layout"""
    ax=abs(c[:,0]);mid=(ax<1e-4)&(c[:,1]<-.05);P=p*1e3;ez=e[2]*1e3;L={}
    def line(a,b,back):
        z=np.arange(ez+a,ez+b,.4);u,v=P[_E[:,0]],P[_E[:,1]];w=(z[:,None]-u[None,:,2])/(v[:,2]-u[:,2]+1e-9);y=np.where((w>=0)&(w<=1),u[None,:,1]+w*(v[:,1]-u[:,1]),999).min(1)   # the outline seen from the side, not what lies inside nose and mouth
        i=(y*(1 if back else -1)).argmax();return A([0,y[i],z[i]])
    def ext(m,k):i=np.nonzero(m)[0];return P[i[(P[i]@A(k,float)).argmax()]]
    L['tip']=line(-55,-18,0);L['root']=line(-6,8,1);t=L['tip'][2]-ez;L['foot']=line(t-20,t-6,1);L['chin']=ext(mid&(c[:,2]>1.325)&(c[:,2]<1.350)&(c[:,1]<-.09),(0,-1,0));L['bottom']=ext((ax<1e-4)&(c[:,2]>1.300)&(c[:,2]<1.345)&(c[:,1]<-.095),(0,-.35,-1));L['brow']=line(12,28,0)
    for s,n in((1,'l'),(-1,'r')):
        S=c[:,0]*s>0;L['wing_'+n]=ext(S&(c[:,2]>1.402)&(c[:,2]<1.424)&(c[:,1]<-.125)&(ax<.0215),(s,0,0));L['mouth_'+n]=None
        L['cheek_'+n]=ext(S&~EAR(c)&(abs(c[:,2]-1.436)<.012)&(c[:,1]<-.03)&(c[:,1]>-.09)&(ax<.10),(s,0,0));L['jaw_'+n]=ext(S&~EAR(c)&(abs(c[:,2]-1.364)<.012)&(c[:,1]<-.02)&(c[:,1]>-.08)&(ax<.11),(s,-.25,0))
        i=np.nonzero(S&(abs(c[:,2]-1.3778)<.0035)&(abs(ax-.0315)<.004)&(c[:,1]<-.10))[0];L['mouth_'+n]=P[i[abs(ax[i]-.0320).argmin()]];L['eartop_'+n]=ext(S&EAR(c),(0,0,1));L['earlow_'+n]=ext(S&EAR(c),(0,0,-1))
    return L
_ear={}
_E=np.load(os.path.join(HERE,'bank/mid1.npy'))   # the edges along the middle line
def EAR(c):
    if id(c) not in _ear:_ear[id(c)]=np.load(os.path.join(HERE,'bank/ear1.npy'))
    return _ear[id(c)]
def hull(P):   # a tape drawn tight round a flat cut
    P=P[np.lexsort((P[:,1],P[:,0]))]
    def half(Q):
        h=[]
        for q in Q:
            while len(h)>1 and (h[-1][0]-h[-2][0])*(q[1]-h[-2][1])-(h[-1][1]-h[-2][1])*(q[0]-h[-2][0])<=0:h.pop()
            h.append(q)
        return h[:-1]
    h=A(half(P)+half(P[::-1]));return float(np.linalg.norm(h-np.roll(h,1,0),axis=1).sum())
NECK=((358,448),(300,366))   # men, women: a neck is never left outside this, in mm
def girth(p,c,zb):n_=(abs(c[:,0])<.12)&(c[:,2]>1.22)&(c[:,2]<1.36);return min(hull(p[n_&(abs(p[:,2]-zb[2]+d-(p[:,1]-zb[1])*.25)<3)][:,:2]) for d in range(24,76,8))
def column(B,c,W,keys=('a','a1'),jaw=0,front=.80):
    """the neck made W mm round as a column: every level from just under the jaw to 45 mm below it grows by the same part, so it keeps its own shape; only below that does it run out into the shoulders. jaw: the sides of the jaw fill out with it, as they do on people; front: how much of it goes to the throat"""
    for _ in range(6):
        bot=extremes(B.a1,c,B.e)['bottom'];g=girth(B.a1*1e3,c,bot);k=W/g-1
        if abs(k)<.003:break
        zb,yb=bot[2]*1e-3,bot[1]*1e-3;m=(abs(c[:,0])<.10)&(abs(B.a1[:,2]-zb+.040)<.012);cy=(B.a1[m,1].min()+B.a1[m,1].max())/2;r0=g/2e3/math.pi
        for key in keys:
            p=getattr(B,key).copy();x,y=p[:,0],p[:,1]-cy;r=np.hypot(x,y)+1e-9;d=zb-p[:,2]+(p[:,1]-yb)*.25;w=(ss(-.085,.020,d)*(1-ss(.040,.118,d)) if jaw else np.interp(d,DOWN_,KEEP_))*(1-ss(1.35*r0,2.5*r0,r))*(1-((1-ss(-.016,.030,d))*ss(.030,.080,-y) if jaw else (1-ss(-.005,.016,d))*ss(.005,.050,-y)));p[:,0]+=k*w*x*1.08;p[:,1]+=k*w*y*((1+(front-1)*ss(.0,.035,-y)) if jaw else np.where(y<0,.80,1.0));setattr(B,key,p)
    return B
DOWN_=np.linspace(-.070,.130,81);KEEP_=ss(-.060,.016,DOWN_)*(1-ss(.040,.118,DOWN_))   # it starts softly inside the jaw, but the chin stays as it is
def necked(B,c,man,keys=('a','a1')):
    """the neck follows the head, its build and its age, and stays inside the real range"""
    lo,hi=NECK[0 if man else 1];want=girth(B.a1*1e3,c,extremes(B.a1,c,B.e)['bottom'])*(1+B.s.get('neck',0)*AMOUNT['neck']*(1 if man else .82));return column(B,c,float(np.clip(want,lo,hi)),keys,1,.80 if man else .30)
def measure(B,c,rim):
    """the face in mm; rim: the points of one lid edge on the shared mesh"""
    L=extremes(B.a1,c,B.e);p=B.a1*1e3;g=lambda a,i:abs(L[a+'_l'][i]-L[a+'_r'][i]);q=p[rim];q=q[np.linalg.norm(q-B.e*1e3,axis=1)<2.6e3*B.R];i,o=q[:,0].min(),q[:,0].max();u,v=L['brow'][1:]-L['foot'][1:],L['chin'][1:]-L['foot'][1:];an=360-math.degrees(math.atan2(u[0]*v[1]-u[1]*v[0],u@v))%360
    zb=L['bottom'];ng=girth(p,c,zb)
    jw=abs(p[(abs(c[:,2]-1.368)<.008)&(c[:,1]<-.02)&(abs(c[:,0])<.11),0]).max();nw=abs(p[(abs(c[:,2]-1.318)<.006)&(abs(c[:,0])<.09),0]).max()
    return dict(face_width=g('cheek',0),jaw_width=g('jaw',0),face_height=L['root'][2]-zb[2],nose_height=L['root'][2]-L['foot'][2],nose_width=g('wing',0),nose_out=float(np.linalg.norm(L['foot']-L['tip'])),head_breadth=2*abs(p[(c[:,2]>1.44)&~EAR(c),0]).max(),head_length=p[c[:,2]>1.40,1].max()-L['brow'][1],pupils=2e3*B.e[0],mouth_width=g('mouth',0),eyes_apart=2*i,eye_width=o-i,ear_length=float(np.linalg.norm(L['eartop_l']-L['earlow_l'])),neck_girth=ng,spacing=2*i/(o-i),profile=an,jaw_neck=g('jaw',0)/(ng/math.pi)),L
def slide(B,s,c,keys=('a','a1')):
    """moves the features. Every field runs out softly, is the same on both sides, and is laid out from this face's own landmarks"""
    s=limited(s);B.s=s
    if not s:return B
    L={k:v*1e-3 for k,v in extremes(B.a1,c,B.e).items()};e,R=B.e.copy(),B.R;K={k:s.get(k,0)*AMOUNT[k]*(1e-3 if k not in('eye','ear','tilt','neck','eye_long','eye_high') else 1) for k in SLIDERS};K['eye']=float(np.clip(K['eye']+.055*s.get('eye_long',0),-.055,.055));tip,foot,root,chin,bot=(L[k] for k in('tip','foot','root','chin','bottom'));mo=abs(L['mouth_l']);ck,jw,wg=(abs(L[k+'_l'])*[1,0,0]+L[k+'_l']*[0,1,1] for k in('cheek','jaw','wing'));mo=mo*[1,0,0]+L['mouth_l']*[0,1,1];et,eb=L['eartop_l'],L['earlow_l'];ec=(et+eb)/2
    for key in keys:
        p=getattr(B,key);sd=np.where(p[:,0]<0,-1.,1.);q=np.c_[p[:,0]*sd,p[:,1:]];x,y,z=q.T;d=np.zeros_like(q);fr=1-ss(-.075,-.030,y);g=lambda m,rx,ry,rz:np.exp(-((x-m[0])/rx)**2-((y-m[1])/ry)**2-((z-m[2])/rz)**2)
        ne=np.linalg.norm(q-e,axis=1)/R;lid=1-ss(1.7,3.1,ne)   # what belongs to the eye moves with the eye only
        f=1-lid;fw=ss(1.5,4.9,ne)   # widths fade over the whole cheek, so that no edge shows beside the eye
        t=np.clip((e[2]-.012-z)/(e[2]-.012-bot[2]),0,None);dz=np.where(t<=1,t,np.maximum(0,1-(t-1)/.75)**1.5);d[:,2]-=K['long']*dz*(1-ss(-.06,.02,y))*f
        w=ss(.022,.060,x)*ss(bot[2]-.070,bot[2]+.010,z)*(1-ss(e[2]+.025,e[2]+.075,z));up=ss(bot[2]-.012,bot[2]+.020,z);d[:,0]+=K['wide']*w*(.5+.5*up)*fw
        w=ss(.020,.055,x)*np.exp(-np.abs((z-jw[2])/.034)**2.5)*(1-ss(.0,.06,y));d[:,0]+=K['jaw']*w*f;d[:,0]+=.45*K['jaw']*ss(.015,.045,x)*(1-ss(jw[2]-.045,jw[2]-.015,z))*ss(bot[2]-.085,bot[2]-.030,z)
        w=g((0,chin[1],(chin[2]+bot[2])/2-.002),.026,.040,.017);d[:,1]-=K['chin']*w;d[:,2]-=.25*K['chin']*w;w=(1-ss(.012,.050,x))*np.exp(-((z-mo[2]+.010)/.0085)**2)*(1-ss(chin[1]+.02,chin[1]+.045,y));d[:,1]-=.42*K['chin']*w;w=np.exp(-((z-bot[2])/.016)**2)*(1-ss(.030,.060,x))*ss(chin[1]+.01,chin[1]+.035,y)*(1-ss(chin[1]+.05,chin[1]+.10,y));d[:,1]-=.35*K['chin']*w
        n_=(1-ss(.016,.032,x))*(1-ss(tip[1]+.030,tip[1]+.052,y));v=ss(foot[2]-.016,foot[2]-.001,z)*(1-ss(tip[2]+.004,root[2]-.004,z));d[:,2]-=K['nose_long']*n_*np.where(z<foot[2]-.001,.5+.5*v,1)*v
        w=np.exp(-((z-wg[2])/.011)**2)*(1-ss(tip[1]+.030,tip[1]+.045,y));d[:,0]+=K['nose_wide']/2*w*ss(.0,.014,x)*(1-ss(.021,.036,x))*1.15;d[:,0]+=K['nose_wide']*.18*g(mo,.012,.03,.010)
        w=(1-ss(.008,.026,x))*(1-ss(tip[1]+.022,tip[1]+.040,y));d[:,1]-=K['nose_out']*w*np.where(z<tip[2],np.exp(-((z-tip[2])/.0085)**2),1-.95*ss(tip[2],root[2],z))
        b_=(root[2]*.55+tip[2]*.45);d[:,1]-=K['bridge']*np.exp(-((z-b_)/.0105)**2)*(1-ss(.003,.016,x))*fr*f
        w=np.exp(-((z-mo[2])/.016)**2)*(1-ss(mo[1]+.02,mo[1]+.05,y));d[:,0]+=K['mouth']/2*w*np.clip(x/mo[0],0,1)*(1-ss(mo[0]+.004,mo[0]+.024,x))
        h=z-mo[2];w=(1-ss(.55*mo[0],1.08*mo[0],x))*(1-ss(mo[1]+.008,mo[1]+.03,y));d[:,2]+=K['lips']*w*np.clip(h/.0075,-1,1)*(1-ss(.0085,.0185,abs(h)));d[:,1]-=.8*K['lips']*w*np.exp(-(h/.0095)**2)
        d[:,0]+=K['cheek']*.55*ss(.022,.050,x)*np.exp(-((z-(mo[2]+.016))/.026)**2)*(1-ss(-.055,.0,y))*fw;d[:,1]-=K['cheek']*.5*g((.038,mo[1]+.012,mo[2]+.020),.019,.035,.020);d[:,2]-=K['cheek']*.5*g((.020,bot[1]+.030,bot[2]),.030,.035,.014)
        d[:,2]+=K['brow']*np.exp(-((z-e[2]-.021)/.0125)**2)*ss(.004,.014,x)*(1-ss(.050,.070,x))*fr*ss(1.25,1.75,ne)
        d[:,0]+=K['apart']*(lid+(1-lid)*.55*np.exp(-((z-e[2]-.010)/.024)**2)*ss(.004,.020,x)*(1-ss(.050,.072,x)))*fr
        w=(1-ss(.80,2.1,np.linalg.norm((q-ec)/[.030,.030,.038],axis=1)))*ss(ec[0]-.034,ec[0]-.004,x);d+=(q-(ec-[.006,0,0]))*(K['ear']*w)[:,None]
        up=ss(e[2]+.030,e[2]+.105,z);d[:,2]+=K['crown']*up
        w=ss(e[2]+.000,e[2]+.055,z)*ss(-.085,-.020,y);d[:,0]+=K['skull']*np.maximum(w,np.where(y>-.06,ss(e[2]-.050,e[2]+.020,z),0)*ss(-.06,-.02,y))*np.clip(x/.060,0,1)
        d[:,1]+=K['back']*ss(-.03,.060,y)**1.3*ss(e[2]-.060,e[2]+.030,z)*(1-.45*ss(e[2]+.045,e[2]+.110,z))
        # the eye itself: larger and tilted about the middle of its ball
        v=q-e;w=(1-ss(1.45,2.6,ne));wf=w*(1-ss(-.1,.35,v[:,1]/R));az,el=np.arctan2(v[:,0],-v[:,1]),np.arcsin(np.clip(v[:,2]/np.maximum(ne*R,1e-9),-1,1));ws=(1-ss(1.45,np.where(v[:,0]>0,3.6,2.6),ne))*(1-ss(.25,1.7,v[:,1]/R));a2,e2=az*(1+.62*min(K['eye_long'],0)*ws),el*(1+K['eye_high']*wf*(1-ss(.55,1.25,abs(el))));rr=ne*R;v2=np.c_[rr*np.cos(e2)*np.sin(a2),-rr*np.cos(e2)*np.cos(a2),rr*np.sin(e2)]
        if K['eye_long']>0:   # a longer opening is drawn out sideways; over the front of the ball it stays at its distance from the ball
            v2[:,0]*=1+K['eye_long']*wf;h=(1-ss(.60,.98,abs(v2[:,0])/R))*(1-ss(1.3,1.9,ne));v2*=(1+h*(rr/np.maximum(np.linalg.norm(v2,axis=1),1e-9)-1))[:,None]
        a=math.radians(K['tilt'])*w;k=1+K['eye']*w;r=np.c_[v2[:,0]*np.cos(a)-v2[:,2]*np.sin(a),v2[:,1],v2[:,0]*np.sin(a)+v2[:,2]*np.cos(a)]*k[:,None];d+=r-v
        d[:,0]*=ss(0,.0015,x);setattr(B,key,(q+d)*np.c_[sd,0*sd+1,0*sd+1])
    B.e=e+[K['apart'],0,0];B.R=R*(1+K['eye']);return B
def wrong(M,man):
    """which real range or proportion this face breaks"""
    return [k for k,r in REAL.items() if not r[0 if man else 1][0]<=M[k]<=r[0 if man else 1][1]]
SIZED=dict(face_width='wide',jaw_width='jaw',face_height='long',nose_height='nose_long',nose_width='nose_wide',nose_out='nose_out',pupils='apart',mouth_width='mouth',eye_width='eye_long',ear_length='ear',neck_girth='neck',profile='chin',head_breadth='skull',head_length='back')   # a size and the slider that rules it
WIDER=dict(face_width=1.85,jaw_width=1.6,nose_width=1.3,nose_height=1.6,face_height=1.3,ear_length=1.3,profile=1.45,head_breadth=1.5,head_length=1.7)   # drawn a little wider still, because limits and rejects take the ends away
FREE=dict(lips=.55,tilt=.5,brow=.6,bridge=.55,cheek=.5,crown=.5,eye_high=.5)   # sliders without a measured size: how widely they are spread
def wish(rs,man):
    """the sizes of a person by chance, spread like those of real people. A heavy build widens neck, jaw and cheeks together, and necks thicken with age"""
    b,age=rs.normal(),rs.uniform(18,70);W={}
    for k in SIZED:
        lo,hi=REAL[k][0 if man else 1];t=rs.normal()
        if k in('neck_girth','jaw_width','face_width','head_breadth'):t={'neck_girth':.75,'jaw_width':.5,'face_width':.5,'head_breadth':.35}[k]*b+{'neck_girth':.55,'jaw_width':.87,'face_width':.87,'head_breadth':.94}[k]*t+(.3*(age-44)/26 if k=='neck_girth' else 0)
        W[k]=(lo+hi)/2+(hi-lo)/2*float(np.clip(t*WIDER.get(k,1.15),-1.7,1.7))/1.74
    return W,b,age
def parents(rs,man,lead):
    """two or three of one sex; the first leads"""
    o=[i for i in rs.permutation(8 if man else 7) if i!=lead][:2 if rs.rand()<.4 else 1];w=rs.uniform(.74,.92);v=rs.dirichlet([2.]*len(o))*.6+.4/len(o);g='m' if man else'f';return {g+str(lead+1):float(w),**{g+str(i+1):float((1-w)*q) for i,q in zip(o,v)}}
def toward(make,W,s,J,c,rim,rounds=4):
    """finds the sliders that give a blend the wished sizes, inside all limits"""
    K=list(SIZED);sc=A([(REAL[k][0][1]-REAL[k][0][0])/2 for k in K])
    for i in range(rounds+1):
        B=make(s);M,_=measure(B,c,rim)
        if i==rounds:return B,M,B.s
        d=A([W[k]-M[k] for k in K])/sc;Q=J/sc[:,None];x=np.linalg.solve(Q.T@Q+.002*np.eye(len(K)),Q.T@d);s=dict(s)
        for k,v in zip(K,x):s[SIZED[k]]=float(np.clip(s.get(SIZED[k],0)+v,-1,1))
def slopes(make,c,rim):
    """how much each ruling slider changes each size"""
    K=list(SIZED);M=[];
    for k in K:a,b=(measure(make({SIZED[k]:t}),c,rim)[0] for t in(-.5,.5));M.append([b[q]-a[q] for q in K])
    return A(M).T
def faceonly(B,c):
    """the face alone, with the eyes lined up"""
    m=(c[:,2]>1.318)&(c[:,2]<1.462)&(c[:,1]<-.055)&(abs(c[:,0])<.072);return B.a1[m]*1e3-[0,B.e[1]*1e3,B.e[2]*1e3]
def apart_(a,b):return float(np.linalg.norm(a-b,axis=1).mean())
def light():
    b={};lay=dict(c1=np.load(HERE+'/facecheck/_f2.npz')['c1'])
    for k in NAMES:
        D=np.load(HERE+f'/facecheck/_{k}.npz');e=json.load(open(HERE+f'/facecheck/_{k}.json'))['eye'];b[k]=dict(a1=D['a1'],e=A([e['x'],e['y'],e['z']]),R=e['r'],sk=np.zeros(3))
    return b,lay
