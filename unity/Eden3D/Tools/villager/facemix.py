"""new people from the twelve approved faces: two or three of one sex are blended on the shared mesh, then a few small linked sliders move whole features together, each within its own limit and all within one allowance. A face that breaks a real proportion is thrown away. Needs numpy only.
python3 facemix.py  tries the limits and prints what is thrown away and why"""
import json,math,os,numpy as np
HERE=os.path.dirname(os.path.abspath(__file__));A=np.array
def ss(a,b,x):t=np.clip((np.asarray(x,float)-a)/(b-a),0,1);return t*t*(3-2*t)
NAMES=[g+str(i) for g in'fm' for i in range(1,7)]
# what each slider does at its limit (1 or -1), and how far it may go. The words say which parts are linked to it
SLIDERS=dict(long='the face below the eyes longer: nose, lips and chin all come down in step, the throat follows',wide='cheekbones, jaw and half of the neck wider together',jaw='the corners of the jaw wider, the lower cheek and the neck with them',chin='the chin further forward and a little lower',
 nose_long='tip and foot of the nose lower, the upper lip gives way by half',nose_wide='wings and tip wider, the corners of the mouth follow a little',nose_out='the tip further out, the bridge follows by half',bridge='the bridge fuller, or hollow',mouth='the mouth wider, the folds beside it follow',lips='both lips fuller and further out, still closed on the same line',
 apart='the eyes further apart: ball, lids, lashes and brows move as one, the root of the nose widens',eye='eyes larger, ball and lids alike',tilt='the outer corners of the eyes higher',brow='the brow higher, with its hair',cheek='fuller cheeks, also below the jaw',ear='larger ears',crown='the top of the head higher',skull='the head above the ears wider, the ears go with it',back='the back of the head further back')
AMOUNT=dict(long=5.,wide=3.5,jaw=4.,chin=2.2,nose_long=2.4,nose_wide=1.8,nose_out=1.4,bridge=1.1,mouth=2.8,lips=1.3,apart=1.1,eye=.035,tilt=4.,brow=2.2,cheek=2.8,ear=.06,crown=7.,skull=3.5,back=6.)   # mm, except eye and ear (a part of their size) and tilt (degrees)
ALLOW=2.8   # all sliders together: the root of the sum of their squares
PAIRS=[('wide','jaw',1,1.25),('wide','cheek',1,1.3),('jaw','cheek',1,1.3),('long','nose_long',1,1.25),('long','wide',-1,1.35),('nose_out','bridge',1,1.3),('nose_out','chin',-1,1.1),('nose_wide','nose_long',-1,1.4),('apart','nose_wide',-1,1.2),('eye','apart',-1,1.1),('mouth','jaw',-1,1.2),('lips','chin',1,1.3),('crown','back',1,1.3),('wide','skull',-1,1.2),('long','crown',-1,1.3)]   # two that add up: a+s*b may not pass the last number
REAL=dict(face_width=((132,155),(124,146)),jaw_width=((105,140),(98,125)),face_height=((111,135),(104,124)),nose_height=((45,59),(42,55)),nose_width=((31,45),(28,41)),nose_out=((17,26),(16,25)),pupils=((59,71),(56,68)),mouth_width=((44,58),(42,55)),eyes_apart=((28,43),(27,42)),eye_width=((27.5,34.5),(25.5,34)),ear_length=((55,71),(51,67)),neck_girth=((355,465),(295,395)),
 spacing=((.84,1.34),(.84,1.34)),profile=((164,178),(164,178)),jaw_neck=((.80,1.15),(1.10,1.40)))   # men, women. spacing: room between the eyes against one eye; profile: degrees from brow over the foot of the nose to the chin; jaw_neck: width of the jaw against the neck below it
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
NECK=((360,455),(302,385))   # men, women: how thick a neck may be before it is brought back, in mm
def girth(p,c,zb):n_=(abs(c[:,0])<.12)&(c[:,2]>1.22)&(c[:,2]<1.36);return min(hull(p[n_&(abs(p[:,2]-zb[2]+d-(p[:,1]-zb[1])*.25)<3)][:,:2]) for d in range(24,76,8))
def necked(B,c,man,keys=('a','a1')):
    """the neck follows the head: one too thin or too thick for a grown person is brought just inside the real range, running out into jaw and shoulders"""
    lo,hi=NECK[0 if man else 1];bot=extremes(B.a1,c,B.e)['bottom']
    for _ in range(6):
        g=girth(B.a1*1e3,c,bot);k=np.clip(g,lo,hi)/g
        if abs(k-1)<.002:break
        zb=bot[2]*1e-3;m=(abs(c[:,0])<.10)&(abs(B.a1[:,2]-zb+.045)<.012);cy=(B.a1[m,1].min()+B.a1[m,1].max())/2
        for key in keys:p=getattr(B,key);w=(1-ss(zb-.030,zb+.012,p[:,2]+.25*(p[:,1]-cy)*(p[:,1]>cy)))*ss(zb-.125,zb-.065,p[:,2])*(1-ss(.062,.098,abs(p[:,0])));p=p.copy();p[:,0]*=1+(k-1)*w;p[:,1]+=(p[:,1]-cy)*(k-1)*w;setattr(B,key,p)
    return B
def measure(B,c,rim):
    """the face in mm; rim: the points of one lid edge on the shared mesh"""
    L=extremes(B.a1,c,B.e);p=B.a1*1e3;g=lambda a,i:abs(L[a+'_l'][i]-L[a+'_r'][i]);q=p[rim];q=q[np.linalg.norm(q-B.e*1e3,axis=1)<2.6e3*B.R];i,o=q[:,0].min(),q[:,0].max();u,v=L['brow'][1:]-L['foot'][1:],L['chin'][1:]-L['foot'][1:];an=360-math.degrees(math.atan2(u[0]*v[1]-u[1]*v[0],u@v))%360
    zb=L['bottom'];ng=girth(p,c,zb)
    jw=abs(p[(abs(c[:,2]-1.368)<.008)&(c[:,1]<-.02)&(abs(c[:,0])<.11),0]).max();nw=abs(p[(abs(c[:,2]-1.318)<.006)&(abs(c[:,0])<.09),0]).max()
    return dict(face_width=g('cheek',0),jaw_width=g('jaw',0),face_height=L['root'][2]-zb[2],nose_height=L['root'][2]-L['foot'][2],nose_width=g('wing',0),nose_out=L['foot'][1]-L['tip'][1],pupils=2e3*B.e[0],mouth_width=g('mouth',0),eyes_apart=2*i,eye_width=o-i,ear_length=float(np.linalg.norm(L['eartop_l']-L['earlow_l'])),neck_girth=ng,spacing=2*i/(o-i),profile=an,jaw_neck=jw/nw),L
def slide(B,s,c,keys=('a','a1')):
    """moves the features. Every field runs out softly, is the same on both sides, and is laid out from this face's own landmarks"""
    s=limited(s);B.s=s
    if not s:return B
    L={k:v*1e-3 for k,v in extremes(B.a1,c,B.e).items()};e,R=B.e.copy(),B.R;K={k:s.get(k,0)*AMOUNT[k]*(1e-3 if k not in('eye','ear','tilt') else 1) for k in SLIDERS};tip,foot,root,chin,bot=(L[k] for k in('tip','foot','root','chin','bottom'));mo=abs(L['mouth_l']);ck,jw,wg=(abs(L[k+'_l'])*[1,0,0]+L[k+'_l']*[0,1,1] for k in('cheek','jaw','wing'));mo=mo*[1,0,0]+L['mouth_l']*[0,1,1];et,eb=L['eartop_l'],L['earlow_l'];ec=(et+eb)/2
    for key in keys:
        p=getattr(B,key);sd=np.where(p[:,0]<0,-1.,1.);q=np.c_[p[:,0]*sd,p[:,1:]];x,y,z=q.T;d=np.zeros_like(q);fr=1-ss(-.075,-.030,y);g=lambda m,rx,ry,rz:np.exp(-((x-m[0])/rx)**2-((y-m[1])/ry)**2-((z-m[2])/rz)**2)
        ne=np.linalg.norm(q-e,axis=1)/R;lid=1-ss(1.7,3.1,ne)   # what belongs to the eye moves with the eye only
        f=1-lid
        t=np.clip((e[2]-.012-z)/(e[2]-.012-bot[2]),0,None);dz=np.where(t<=1,t,np.maximum(0,1-(t-1)/.75)**1.5);d[:,2]-=K['long']*dz*(1-ss(-.06,.02,y))*f
        w=ss(.022,.060,x)*ss(bot[2]-.070,bot[2]+.010,z)*(1-ss(e[2]+.025,e[2]+.075,z));up=ss(bot[2]-.012,bot[2]+.020,z);d[:,0]+=K['wide']*w*(.5+.5*up)*f
        w=ss(.020,.055,x)*np.exp(-np.abs((z-jw[2])/.034)**2.5)*(1-ss(.0,.06,y));d[:,0]+=K['jaw']*w*f;d[:,0]+=.45*K['jaw']*ss(.015,.045,x)*(1-ss(jw[2]-.045,jw[2]-.015,z))*ss(bot[2]-.085,bot[2]-.030,z)
        w=g((0,chin[1],(chin[2]+bot[2])/2-.002),.026,.040,.017);d[:,1]-=K['chin']*w;d[:,2]-=.45*K['chin']*w
        n_=(1-ss(.016,.032,x))*(1-ss(tip[1]+.030,tip[1]+.052,y));v=ss(foot[2]-.016,foot[2]-.001,z)*(1-ss(tip[2]+.004,root[2]-.004,z));d[:,2]-=K['nose_long']*n_*np.where(z<foot[2]-.001,.5+.5*v,1)*v
        w=np.exp(-((z-wg[2])/.011)**2)*(1-ss(tip[1]+.030,tip[1]+.045,y));d[:,0]+=K['nose_wide']/2*w*ss(.0,.014,x)*(1-ss(.021,.036,x))*1.15;d[:,0]+=K['nose_wide']*.18*g(mo,.012,.03,.010)
        w=(1-ss(.008,.026,x))*(1-ss(tip[1]+.022,tip[1]+.040,y));d[:,1]-=K['nose_out']*w*np.where(z<tip[2],np.exp(-((z-tip[2])/.0085)**2),1-.95*ss(tip[2],root[2],z))
        b_=(root[2]*.55+tip[2]*.45);d[:,1]-=K['bridge']*np.exp(-((z-b_)/.0105)**2)*(1-ss(.003,.016,x))*fr*f
        w=np.exp(-((z-mo[2])/.016)**2)*(1-ss(mo[1]+.02,mo[1]+.05,y));d[:,0]+=K['mouth']/2*w*np.clip(x/mo[0],0,1)*(1-ss(mo[0]+.004,mo[0]+.024,x))
        h=z-mo[2];w=(1-ss(.55*mo[0],1.08*mo[0],x))*(1-ss(mo[1]+.008,mo[1]+.03,y));d[:,2]+=K['lips']*w*np.clip(h/.0075,-1,1)*(1-ss(.0085,.0185,abs(h)));d[:,1]-=.8*K['lips']*w*np.exp(-(h/.0095)**2)
        d[:,0]+=K['cheek']*.55*ss(.022,.050,x)*np.exp(-((z-(mo[2]+.016))/.026)**2)*(1-ss(-.055,.0,y))*f;d[:,1]-=K['cheek']*.5*g((.038,mo[1]+.012,mo[2]+.020),.019,.035,.020);d[:,2]-=K['cheek']*.5*g((.020,bot[1]+.030,bot[2]),.030,.035,.014)
        d[:,2]+=K['brow']*np.exp(-((z-e[2]-.021)/.0125)**2)*ss(.004,.014,x)*(1-ss(.050,.070,x))*fr*ss(1.25,1.75,ne)
        d[:,0]+=K['apart']*(lid+(1-lid)*.55*np.exp(-((z-e[2]-.010)/.024)**2)*ss(.004,.020,x)*(1-ss(.050,.072,x)))*fr
        w=(x>.055)*np.exp(-(np.linalg.norm((q-ec)/[.030,.036,.044],axis=1))**6)*ss(ec[0]-.022,ec[0]-.006,x);d+=(q-(ec-[.006,0,0]))*(K['ear']*w)[:,None]
        up=ss(e[2]+.030,e[2]+.105,z);d[:,2]+=K['crown']*up
        w=ss(e[2]+.000,e[2]+.055,z)*ss(-.085,-.020,y);d[:,0]+=K['skull']*np.maximum(w,np.where(y>-.06,ss(e[2]-.050,e[2]+.020,z),0)*ss(-.06,-.02,y))*np.clip(x/.060,0,1)
        d[:,1]+=K['back']*ss(-.02,.045,y)*ss(e[2]-.045,e[2]+.030,z)
        # the eye itself: larger and tilted about the middle of its ball
        v=q-e;w=1-ss(1.45,2.6,ne);a=math.radians(K['tilt'])*w;k=1+K['eye']*w;r=np.c_[v[:,0]*np.cos(a)-v[:,2]*np.sin(a),v[:,1],v[:,0]*np.sin(a)+v[:,2]*np.cos(a)]*k[:,None];d+=r-v
        d[:,0]*=ss(0,.0015,x);setattr(B,key,(q+d)*np.c_[sd,0*sd+1,0*sd+1])
    B.e=e+[K['apart'],0,0];B.R=R*(1+K['eye']);return B
def wrong(M,man):
    """which real range or proportion this face breaks"""
    return [k for k,r in REAL.items() if not r[0 if man else 1][0]<=M[k]<=r[0 if man else 1][1]]
def someone(rs,man,force=None):
    """two or three parents and a handful of sliders, by chance"""
    P=rs.permutation(6)[:3 if rs.rand()<.4 else 2];w=rs.dirichlet([1.3]*len(P))*.64+.36/len(P);g='m' if man else'f';s={k:rs.normal(0,.7) for k in rs.permutation(list(SLIDERS))[:rs.randint(6,13)]};return {g+str(i+1):float(v) for i,v in zip(P,w)},limited(s)
def light():
    b={};lay=dict(c1=np.load(HERE+'/facecheck/_f2.npz')['c1'])
    for k in NAMES:
        D=np.load(HERE+f'/facecheck/_{k}.npz');e=json.load(open(HERE+f'/facecheck/_{k}.json'))['eye'];b[k]=dict(a1=D['a1'],e=A([e['x'],e['y'],e['z']]),R=e['r'],sk=np.zeros(3))
    return b,lay
if __name__=='__main__':
    import collections
    b,lay=light();c=lay['c1'];rim=np.load(HERE+'/bank/rim1.npy')
    print('the twelve themselves, and then each slider at both ends on an even mix of its sex')
    for k in NAMES:
        M,_=measure(blend(b,{k:1},('a1',)),c,rim);j=json.load(open(HERE+f'/facecheck/_{k}.json'))['mm'];print(k,{q:round(v,2 if v<10 else 1) for q,v in M.items()},'breaks',wrong(M,k[0]=='m'),'| worst against the full measure',max((round(abs(M[q]-j[q]),1),q) for q in M if q in j))
    for g in'fm':
        mix={g+str(i):1 for i in range(1,7)};M0,_=measure(blend(b,mix,('a1',)),c,rim);print(g,'middle',{q:round(v,2 if v<10 else 1) for q,v in M0.items()})
        for k in SLIDERS:
            r=[]
            for t in(-1,1):
                B=slide(blend(b,mix,('a1',)),{k:t},c,('a1',));M,_=measure(B,c,rim);r.append(({q:round(M[q]-M0[q],2) for q in M if abs(M[q]-M0[q])>(.02 if M0[q]<10 else .3)},wrong(M,g=='m')))
            print(' ',k,*r)
    for g in'fm':
        rs=np.random.RandomState(1);n=0;why=collections.Counter();keep=[]
        for _ in range(150):mix,s=someone(rs,g=='m');M,_L=measure(necked(slide(blend(b,mix,('a1',)),s,c,('a1',)),c,g=='m',('a1',)),c,rim);w=wrong(M,g=='m');why.update(w);n+=not w
        print(g,'of 150 by chance',n,'pass; thrown away for',dict(why))
