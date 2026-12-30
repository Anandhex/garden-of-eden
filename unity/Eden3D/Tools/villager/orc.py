"""the orc's own skull: low braincase under a heavy brow, broad cheekbones, short wide nose, deep jaw with tusks (after gorilla and boar skulls), on a thick neck with sloping shoulders"""
from folk import *
def orcish(o):
    sg=np.where(CV[:,0]<0,-1.,1.);q=np.c_[o[:,0]*sg,o[:,1:]];X=CX;x,y,z=X.T;notear=1-EAR*ss(.078,.092,x)
    def mv(c,r,d,p=1.):w=np.exp(-((((X-np.array(c))/np.array(r))**2).sum(1))**p);q[:]=q+w[:,None]*np.array(d)*(1 if c[0] else [0,1,1])
    def sc(c,r,k,p=1.):i=np.linalg.norm(X-np.array(c),axis=1).argmin();C=q[i].copy();C[0]=C[0] if c[0] else 0;w=np.exp(-((((X-np.array(c))/np.array(r))**2).sum(1))**p);q[:]=q+w[:,None]*(q-C)*(np.array(k)-1)
    # braincase lower, sloping back from the brow
    w=ss(1.480,1.640,z)*notear;q[:,2]-=.034*w;q[:,1]+=.016*ss(1.505,1.58,z)*ss(-.02,-.10,y);mv((.080,-.010,1.540),(.050,.090,.045),(-.0070,0,-.0040))
    mv((.036,-.136,1.497),(.050,.036,.024),(.002,-.0085,-.0015));mv((0,-.142,1.492),(.026,.034,.030),(0,-.0095,-.0020));mv((0,-.148,1.462),(.016,.034,.024),(0,-.0070,0));mv((.017,-.138,1.474),(.014,.028,.018),(0,-.0055,0));mv((.080,-.095,1.488),(.030,.040,.024),(.0050,-.0020,0))   # one thick rounded ridge over both eyes, running down into the nose without a step
    # cheekbones broad and forward, hollow under them
    mv((.080,-.082,1.434),(.026,.040,.015),(.0110,-.0060,.0010));mv((.070,-.088,1.396),(.022,.036,.018),(-.0040,.0040,0))
    # the whole mouth part comes forward and is wide
    w=np.exp(-((x/.062)**4+((z-1.376)/.044)**4))*ss(-.06,-.11,y);q[:,1]-=.0260*w;q[:,0]*=1+.14*w
    # nose: short, wide, flat, nostrils turned forward
    nc=(0,-.139,1.421);sc(nc,(.034,.045,.024),(1.28,.70,.90));mv((0,-.156,1.416),(.016,.026,.012),(0,.0040,.0050));mv((.019,-.140,1.413),(.012,.022,.011),(.0040,-.0010,.0015));mv((0,-.148,1.444),(.013,.030,.012),(0,-.0010,0))
    # jaw: deep, square, wider than the brow; the under lip pushed out where the tusks stand
    mv((.074,-.040,1.362),(.034,.060,.032),(.0060,-.002,-.0080));mv((.040,-.105,1.340),(.034,.045,.022),(.0080,-.0060,-.0060));mv((0,-.126,1.336),(.036,.040,.022),(0,-.0220,-.0035));mv((.050,-.090,1.342),(.030,.044,.024),(.0010,-.0120,-.0010))
    mv((.024,-.142,1.366),(.012,.022,.012),(.0010,-.0050,.0010));mv((.026,-.140,1.388),(.012,.022,.010),(.0010,-.0030,.0022));mv((0,-.148,1.367),(.022,.024,.009),(0,-.0030,.0010))
    # both lower tusks stand up out of the jaw: the under lip is pushed out round their roots, the upper lip is lifted over them
    mv((.0245,-.146,1.3650),(.0155,.026,.0120),(.0008,-.0135,.0030));mv((.0245,-.142,1.3880),(.0110,.022,.0085),(0,.0030,.0046));mv((.0245,-.135,1.350),(.012,.024,.012),(0,-.0040,0))
    # age: what was firm hangs. Bags under the eyes, a hooded brow, cheeks that slide into jowls, a loose throat, hollow temples, long ear lobes
    mv((.042,-.128,1.441),(.019,.024,.0065),(0,-.0042,-.0016));mv((.060,-.122,1.482),(.020,.028,.011),(.001,-.0008,-.0012));mv((.060,-.098,1.394),(.026,.036,.018),(.0020,-.0050,-.0070));mv((.056,-.086,1.336),(.026,.040,.018),(.0070,-.0020,-.0110))
    mv((0,-.080,1.306),(.026,.044,.022),(0,-.0070,-.0110));mv((.020,-.085,1.300),(.012,.040,.026),(.0010,-.0050,-.0040));mv((.086,-.075,1.500),(.022,.040,.022),(-.0055,.0020,0));mv((.100,-.010,1.412),(.016,.024,.014),(.0020,0,-.0060));mv((0,-.157,1.412),(.018,.024,.012),(0,-.0020,-.0034))
    # neck and the slope from it to the shoulders
    t=np.exp(-(((X-[.085,.030,1.255])/[.075,.080,.060])**2).sum(1));q[:,2]+=.030*t;q[:,1]+=.004*t;mv((.070,.030,1.300),(.050,.070,.050),(.016,.004,.004));mv((0,.060,1.300),(.050,.060,.060),(0,.016,0))
    # the head carried forward and low
    h=ss(1.265,1.345,z)*(x<.16)
    q[:,0]*=sg
    F_=np.concatenate([FQ[:,[0,1]],FQ[:,[1,2]],FQ[:,[2,3]],FQ[:,[3,0]]]);dg=np.bincount(F_.ravel(),minlength=len(q)).astype(float);wn=np.exp(-((z-1.285)/.040)**4)*(x<.15)*notear
    for _ in range(10):
        a=np.zeros_like(q);np.add.at(a,F_[:,0],q[F_[:,1]]);np.add.at(a,F_[:,1],q[F_[:,0]]);q+=(.6*wn)[:,None]*(a/np.maximum(dg,1)[:,None]-q)
    # one slope of muscle from the back of the skull over the neck to the shoulders and the upper back
    w=np.exp(-(((np.c_[x,y,z]-[0,.075,1.300])/[.075,.050,.070])**2).sum(1));q[:,1]+=.014*w;q[:,2]+=.006*w;wt=np.exp(-(((X-[.030,.075,1.285])/[.150,.085,.095])**2).sum(1)**2)*ss(-.015,.020,y)*notear
    for _ in range(170):
        a=np.zeros_like(q);np.add.at(a,F_[:,0],q[F_[:,1]]);np.add.at(a,F_[:,1],q[F_[:,0]]);q+=(.6*wt)[:,None]*(a/np.maximum(dg,1)[:,None]-q)
    return point(q,.012,.020,.012,front=-.022)
def thick(o):
    """heavy limbs: calves, ankles, wrists, hands and fingers all grow outwards from their own skin, and the waist with them"""
    from body import nrm,nb
    n=nrm(o,FQ);x,y,z=CX.T;G=lambda v,c,r:np.exp(-((v-c)/r)**2);s=arm_s(CV);arm=(x>.19)&(z<1.25)&(z>.60);leg=(z<.62)&~arm
    k=leg*((.0105-.0125*np.clip(n[:,1],0,1))*G(z,.35,.10)+.0060*G(z,.225,.075)+.0125*G(z,.105,.060)+.004*(z<.06))+arm*(.0045*ss(.24,.32,s)+.0080*G(s,.380,.040)+.0016*ss(.40,.44,s))+(~arm&~leg)*.016*G(z,1.02,.10)*(x<.19)
    for _ in range(4):k=.5*k+.5*nb(k[:,None])[:,0]
    return o+n*k[:,None]
def orcbody2(o):return orcish(thick(arms(bull(broad(o,.22,.20,.018),.52),.18)))
ORC=dict(M_,after=orcbody2,head=.98,eye=.80,elh=.86,tilt=.02,almond=(.06,-.05),nose=(1.05,.86,.95),noseup=.002,jaw=.05,chin=(0,-.004,-.006),cheek=.003,brow=-.010,bone=1.2,mouth=(1.16,1.05,.95),smile=-.0010,ear=.86,lidtop=.16,uneven=2.2,crooked=1.6,ek=.92,eyedx=-.0008,azwide=.06,hand=.86)
def tusks(B):
    """two lower tusks. Each grows from the gum behind the under lip, comes out between the lips and stands up before the upper one. The one on his right broke off long ago"""
    L=[]
    for sd,k,n,w_ in((-1,.88,14,.90),(1,1.,18,1.)):
        x=sd*.0265;s0=slit(B,x);P=spline([s0+[-sd*.0015,.0085,-.0190],s0+[-sd*.0008,.0045,-.0095],s0+[0,-.0012,.0010],s0+[sd*.0024,-.0046,.0110],s0+[sd*.0056*k,-.0060,.0215*k],s0+[sd*.0088*k,-.0036,.0320*k]],18);t=np.linspace(0,1,18);r=.0092*w_*np.interp(t,[0,.2,.38,.55,.75,.9,1],[1.0,1.02,.98,.84,.60 if sd>0 else .74,.30 if sd>0 else .6,.05]);L.append((P[:n],r[:n],r[:n]*.94,np.tile([0,-1.,0],(n,1))))
    return L
def slit(B,x):
    """where the lips meet, at this distance from the middle of the mouth"""
    z=B.z;m=np.nonzero((abs(z[:,2]-1.3768)<.0022)&(z[:,1]<-.10)&(abs(B.a[:,0]-x)<.0025))[0];p=B.a[m];p=p[p[:,1]<np.percentile(p[:,1],60)];return np.array([x,p[:,1].mean()+.0015,p[:,2].mean()])
def seat(B):
    """the under lip is stretched forward over the root of each tusk and stands up before it; the upper lip is pushed back and lifted where the tusk passes it"""
    z=B.z;E_=np.unique(np.sort(np.concatenate([B.f[:,[i,(i+1)%4]] for i in range(4)]),1),axis=0);q=np.nonzero((z[:,2]>1.325)&(z[:,2]<1.415)&(z[:,1]<-.085))[0];k_=-np.ones(len(z),int);k_[q]=np.arange(len(q));e=k_[E_];e=e[(e>=0).all(1)];dg=np.maximum(np.bincount(e.ravel(),minlength=len(q)),1)[:,None];zq=z[q];low=zq[:,2]<1.3768;p=B.a[q].copy();rim=np.linalg.norm(zq-zq.mean(0),axis=1)<9
    T=[(P,r) for P,r,_,_ in tusks(B)];mid=np.exp(-((zq[:,2]-1.3768)/.012)**2)
    def push(p):
        O=np.zeros_like(p)
        for P,r in T:
            h=p[:,2];c=np.c_[np.interp(h,P[:,2],P[:,0]),np.interp(h,P[:,2],P[:,1])];R_=np.interp(h,P[:,2],r);d=p[:,:2]-c;l=np.hypot(d[:,0],d[:,1])+1e-6;front=low&(d[:,1]<.25*R_);th=np.where(front,np.interp(h,[P[0,2],P[6,2],P[8,2]],[.0060,.0042,.0026]),.0006);ok=(h>P[0,2]-.004)&(h<P[-1,2]+.002);g=np.maximum(0,R_+th-l)*ok
            u=np.where(front[:,None],np.c_[d[:,0]*.55,-abs(d[:,1])-.35*R_],np.c_[d[:,0]*.4,abs(d[:,1])+.5*R_]);u/=np.linalg.norm(u,axis=1)[:,None];O[:,:2]=np.where((g>abs(O).max(1))[:,None],u*g[:,None],O[:,:2])
        return O
    tot=np.zeros_like(p)
    for it in range(26):
        o=push(p+tot);tot=tot+o
        for _ in range(3):
            a=np.zeros_like(tot);np.add.at(a,e[:,0],tot[e[:,1]]);np.add.at(a,e[:,1],tot[e[:,0]]);tot=.55*tot+.45*a/dg
        tot[(zq[:,2]<1.329)|(zq[:,2]>1.411)|(zq[:,1]>-.088)]=0
    p=p+tot+push(p+tot)*.9;B.a[q]=p
def rings(name,rows,m,n=40,flat=()):
    """a closed skin over rings of points; at the rings named in flat the edge stays hard"""
    Vv=[];F=[];b=None
    for i,r in enumerate(rows):
        Vv.append(r);a=(len(Vv)-1)*n
        if b is not None:F+=[(b+j,b+(j+1)%n,a+(j+1)%n,a+j) for j in range(n)]
        if i in flat:Vv.append(r);a+=n
        b=a
    F.append(tuple(b+j for j in range(n)));return obj(name,np.concatenate(Vv),F,m)
def tuskset(B,ivory,iron,gum=None):
    """the whole tusk; and the broken one, thick, its end snapped off in splinters with a hollow inside, held together by a band of iron hammered round it"""
    T=tusks(B);tubes('tusk',T[1:],ivory,18);P,r,_,_=T[0];n=40;a=np.arange(n)/n*2*math.pi;d=np.gradient(P,axis=0);d/=np.linalg.norm(d,axis=1)[:,None];rs=np.random.RandomState(3)
    def ring(i,k,up=0.):
        f=float(i);c=np.array([np.interp(f,np.arange(len(P)),P[:,j]) for j in range(3)]);t=np.array([np.interp(f,np.arange(len(P)),d[:,j]) for j in range(3)]);t/=np.linalg.norm(t);s_=np.cross(t,[0,-1,0]);s_/=np.linalg.norm(s_);u=np.cross(s_,t);q=np.interp(f,np.arange(len(P)),r)*k
        q=q*(1+.018*np.sin(3*a+1)+.012*np.sin(7*a));return c+np.cos(a)[:,None]*s_*np.asarray(q)[:,None]+np.sin(a)[:,None]*u*np.asarray(q)[:,None]*.95+np.asarray(up)[...,None]*t if np.ndim(up) else c+np.cos(a)[:,None]*s_*q[:,None]+np.sin(a)[:,None]*u*q[:,None]*.95
    E=len(P)-1;j=.0030*np.sin(a+2.4)+.0030*np.abs(np.sin(a*2.5+1))-.0012+rs.uniform(-.0007,.0007,n);j=np.maximum(j,-.0026);rows=[ring(i,1) for i in np.linspace(0,E,16)]+[ring(E,1,.0010+j),ring(E,.80,.0006+j*.75),ring(E,.52,-.0016+j*.4),ring(E,.25,-.0036+0*j)]
    rings('tusk_broken',rows,ivory,n,(16,17));b0,b1=E-2.9,E-1.0;w=1.0;R_=lambda i,k:ring(i,k)
    rings('tuskcap',[R_(b0,1.0),R_(b0,1.15),R_(b0+.12,1.19),R_(b1-.12,1.20),R_(b1,1.16),R_(b1,1.0)],iron,n,(1,2,3,4))
    c=ring((b0+b1)/2,1.21);t=c-c.mean(0)
    for P_,r_,_,_ in T:   # the gum rises round the root of each in an uneven collar
        i0=5.6;c0=np.array([np.interp(i0,np.arange(len(P_)),P_[:,j]) for j in range(3)]);r0=np.interp(i0,np.arange(len(P_)),r_);an=np.arange(48)/48*2*math.pi;w_=1+.10*np.sin(3*an+P_[0,0]*90)+.05*np.sin(7*an);wb=ss(-.45,.45,np.sin(an));R_=lambda k,h:c0+np.c_[np.cos(an)*r0*k*(1+.30*wb*(k>1.05)),np.sin(an)*r0*k*.97*(1+.30*wb*(k>1.05)),(h*w_ if h>0 else h+0*an)]
        rings('tusk_gum',[R_(1.12,-.0120),R_(1.22,-.0060),R_(1.27,-.0010),R_(1.23,.0022),R_(1.10,.0040),R_(.97,.0040),R_(.90,.0010)],gum or mat('gumc',(.30,.27,.265),.25),48)
    A,B_=T[0][0][5],T[1][0][5];q=np.linspace(-.04,1.04,24);mid=np.sin(np.clip(q,0,1)*math.pi);Q=A+(B_-A)*q[:,None]+np.c_[0*q,.0010-.0048*mid,-.0030-.0025*mid+.0006*np.sin(q*31)]
    tubes('tusk_gumline',[(Q,.0062*np.ones(24)*(1-.75*ss(.0,.06,-q)-.75*ss(.0,.06,q-1)),(.0080+.0050*np.exp(-((q-.17)/.10)**2)+.0040*np.exp(-((q-.84)/.09)**2))*(1-.75*ss(.0,.06,-q)-.75*ss(.0,.06,q-1)),np.tile([0,0,1.],(24,1)))],gum or mat('gumc',(.30,.27,.265),.25),16)
    for g_ in(.62,.88):   # two small rivets where its ends overlap
        k=int(g_*n)%n;o=c[k];q=t[k]/np.linalg.norm(t[k]);tubes('tuskcap_r',[(np.array([o-q*.0008,o+q*.0007,o+q*.0012]),np.array([.0013,.0013,.0006]),np.array([.0013,.0013,.0006]),np.tile([0,0,1.],(3,1)))],iron,10)
FINGERS=((359,285,284),(278,283,282),(277,279,272),(280,274,275),(281,286,276))   # thumb to little finger: root, middle, end
def evenr(t,r,o,L):
    """what makes a finger one even, slowly narrowing form instead of a row of beads"""
    b=np.linspace(.004,L[3]*.90,12);m=np.array([np.median(r[(o>0)&(abs(t-k)<.0042)]) if ((o>0)&(abs(t-k)<.0042)).sum()>8 else np.nan for k in b]);k=np.isfinite(m);c=np.polyfit(b[k],m[k],1);return 1+(np.polyval(c,np.clip(t,0,b[-1]))/np.interp(t,b[k],m[k])-1)*ss(L[3]*1.0,L[3]*.80,t) if k.sum()>3 else np.ones(len(t))
def handwork(B):
    """knuckles, tapered fingers and creases over the joints; B.nails: where a nail lies on each"""
    B.nails=[];B.knuckles=[]
    for v_,f_,rep in(('a1','f1',4),('a','f',16)):
        p=getattr(B,v_).copy();f=getattr(B,f_)
        if len(f)==rep*len(FS):fs=np.repeat(FS,rep)
        else:from fine import fsof;fs=fsof(B)
        for sd in(-1,1):
            side=p[f][:,:,0].mean(1)*sd>0
            for fi,(r0,r1,r2) in enumerate(FINGERS):
                S_=[np.unique(f[(fs==q)&side]) for q in(r0,r1,r2)];pal=np.unique(f[(fs==273)&side]);cen=lambda a,b:p[np.intersect1d(a,b)].mean(0)
                j1=cen(S_[0],pal);v_=='a' and B.knuckles.append((sd,fi,B.z[np.intersect1d(S_[0],pal)].mean(0)));j2=cen(S_[0],S_[1]);j3=cen(S_[1],S_[2]);d=j3-j2;d/=np.linalg.norm(d);e=p[S_[2]];tip=j3+d*((e-j3)@d).max();ax=np.array([j1,j2,j3,tip]);L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(ax,axis=0),axis=1))]
                near=np.nonzero((np.linalg.norm(p-j1,axis=1)<.055))[0];ix=np.unique(np.r_[S_[0],S_[1],S_[2]]);own=np.zeros(len(p));own[ix]=1;ix=np.unique(np.r_[ix,near]);q=p[ix]
                A=ax[:-1];E=np.diff(ax,axis=0);X=q[:,None]-A[None];u=(X*E).sum(2)/(E**2).sum(1);u=np.c_[u[:,0],np.clip(u[:,1],0,1),np.maximum(u[:,2],0)];u[:,0]=np.minimum(u[:,0],1);u[:,2]=np.minimum(u[:,2],1);dd=np.linalg.norm(X-u[...,None]*E,axis=2);k=dd.argmin(1);n_=np.arange(len(q));t=L[k]+u[n_,k]*(L[k+1]-L[k]);c=A[k]+u[n_,k][:,None]*E[k];rv=q-c;r=np.linalg.norm(rv,axis=1)+1e-9;o=own[ix]
                bk=np.array([sd*1.,0,0]) if fi else np.array([sd*.70,-.70,0]);D=bk-(bk@d)*d;D/=np.linalg.norm(D)
                if not fi:C_=e-e.mean(0);C_=C_-(C_@d)[:,None]*d;vv=np.linalg.svd(C_,full_matrices=False)[2][1];D=vv*np.sign(vv@D)   # the thumb is flat: its nail lies on the broad side
                up=np.clip((rv@D)/r,-1,1);w=ss(-.1,.75,up);T_=t/L[3];h=1. if fi else 1.1;R_=float(np.median(r[(o>0)&(abs(t-L[1])<.010)]))
                g=lambda at,wd:np.exp(-((t-at)/wd)**2);G=np.zeros(len(q));z_=o*(1-.10*ss(.15,1.0,T_))*(1+(evenr(t,r,o,L)-1)*ss(.10*L[1],.60*L[1],t))+(1-o);nr=q-c+(z_-1)[:,None]*rv
                G+=o*(.0009*g(L[1],.0095)+.0004*g(L[2],.0080))*w*h*np.exp(-(np.linalg.norm(rv-(rv@D)[:,None]*D,axis=1)/(.75*R_))**4)                                    # the joints stand out on the back only
                if fi:lat=np.linalg.norm(rv-(rv@D)[:,None]*D,axis=1);G+=.0078*g(0,.0125)*np.exp(-(lat/(.85*R_))**2)*ss(.1,.6,up)+.0016*ss(-.050,-.008,t-0*L[0])*0
                for a_ in(-.0045,-.0008,.0036):G-=o*.00045*(g(L[1]+a_*(1+.3*math.sin(fi*2.1+a_*900)),.0012))*w*ss(.35,.95,up)                                        # creases over the middle joint
                for a_ in(-.0024,.0024):G-=o*.0004*g(L[2]+a_,.0011)*w*ss(.35,.95,up)
                G-=o*(.0009*g(L[1],.0018)+.0008*g(L[2],.0016)+.0008*g(L[1]*.35,.002))*ss(.3,.9,-up)
                p[ix]=c+nr*(1+G/r)[:,None] if 0 else c+nr+rv/r[:,None]*G[:,None]
                if v_=='a':
                    m=ix[(o>0)&(t>L[2])];B.nails.append((sd,fi,j3,tip,d,D,m))
        setattr(B,v_,p)
    from body import nrm;B.n1=nrm(B.a1,B.f1);return B
def aging(B):
    """sixty hard winters on the body: bone close under the skin at the shins, knees, ankles and elbows, sinews and veins on the arms and hands, slack skin and old wounds on the chest"""
    from body import nrm;from wear import AS,AD,arm_s
    AS_,AD_=np.array(AS),np.array(AD);u1=np.array([0,-1.,0]);u1=u1-(u1@AD_)*AD_;u1/=np.linalg.norm(u1);u2=np.cross(AD_,u1)   # u1: to the front, u2: out from the body
    if u2[0]<0:u2=-u2
    z=B.z;X=np.c_[abs(z[:,0]),z[:,1:]];n=nrm(B.a,B.f);sx=np.where(z[:,0]<0,-1.,1.);hand=(arm_s(z)>.10)&(X[:,0]>.19);leg=(z[:,2]<.66)&~hand;D=np.zeros(len(z));rs=np.random.RandomState(12)
    def blob(c,r,a,m=True):D[:]+=a*np.exp(-(((X-np.array(c))/np.array(r))**2).sum(1))*m
    def line(P,w,a,on,near=.030,fade=True):
        P=np.array(P,float);A=P[:-1];E=P[1:]-A;q=np.nonzero(on&(((z-P.mean(0))**2).sum(1)<(np.linalg.norm(P[-1]-P[0])+near)**2))[0]
        if not len(q):return
        Y=z[q][:,None]-A[None];u=np.clip((Y*E).sum(2)/((E**2).sum(1)+1e-12),0,1);dd=np.linalg.norm(Y-u[...,None]*E,axis=2);k=dd.argmin(1);m=dd.min(1);al=(k+u[np.arange(len(q)),k])/len(A);f=np.sin(np.clip(al,.02,.98)*math.pi)**.5 if fade else 1;D[q]+=a*f*np.exp(-(m/w)**2);return q,m,al,f
    snap=lambda P,on:np.array([z[np.nonzero(on)[0][((z[on]-p)**2).sum(1).argmin()]] for p in P])
    curve=lambda P,k=26:spline([np.array(p,float) for p in P],k)
    # legs: kneecap, the edge of the shin, the ankle bones and the cord above the heel
    front=leg&(n[:,1]<.2);blob((.078,-.078,.482),(.020,.030,.022),.0060,front);blob((.104,-.060,.476),(.012,.030,.024),-.0040,leg);blob((.054,-.060,.476),(.012,.030,.024),-.0040,leg);blob((.077,-.060,.432),(.017,.040,.022),.0038,front)
    for sd in(-1,1):
        L_=leg&(z[:,0]*sd>0);line(curve([(sd*.077,-.060,.436),(sd*.072,-.050,.36),(sd*.068,-.038,.26),(sd*.066,-.026,.17),(sd*.062,-.024,.115)]),.0100,.0066,L_,fade=False);line(curve([(sd*.052,-.030,.40),(sd*.050,-.026,.30),(sd*.050,-.014,.18)]),.0150,-.0046,L_);line(curve([(sd*.094,-.030,.40),(sd*.090,-.026,.30),(sd*.084,-.016,.18)]),.0110,-.0024,L_)
        line(curve([(sd*.050,.016,.21),(sd*.049,.010,.14),(sd*.050,.008,.085)]),.0095,-.0050,L_);line(curve([(sd*.088,.016,.21),(sd*.086,.010,.14),(sd*.085,.008,.085)]),.0095,-.0050,L_);line(curve([(sd*.068,.036,.20),(sd*.067,.027,.13),(sd*.066,.024,.07)]),.0090,.0030,L_)
    blob((.042,-.012,.084),(.013,.013,.013),.0070,leg);blob((.094,.000,.074),(.013,.013,.014),.0070,leg)
    # elbow: the point of the bone behind, a hollow on each side of it; the round end of the forearm bone at the wrist
    at=lambda s_,a,b:AS_+AD_*s_+u1*a+u2*b
    blob(at(.215,0,0),(.075,.075,.065),.0060,hand);blob(at(.222,-.045,.004),(.015,.018,.017),.0062,hand);blob(at(.212,-.032,-.024),(.012,.014,.014),-.0034,hand);blob(at(.212,-.030,.030),(.012,.014,.014),-.0034,hand);blob(at(.400,-.022,.022),(.011,.011,.011),.0045,hand)
    for sd in(-1,1):
        H_=hand&(z[:,0]*sd>0);m_=np.array([sd,1,1])
        # sinews from the wrist to each knuckle, with hollows between them
        ks=[k for s_,f_,k in B.knuckles if s_==sd and f_];w0=(AS_+AD_*.415+u2*.020)*m_
        for i,k in enumerate(ks):out=u2*m_*.014;P=snap([w0+(k-w0)*t+out for t in(.12,.4,.7,.96)],H_);line(curve(P),.0034,.0021,H_)
        for p,q in zip(ks[:-1],ks[1:]):k=(p+q)/2;P=snap([w0+(k-w0)*t+u2*m_*.014 for t in(.45,.7,.92)],H_);line(curve(P),.0052,-.0021,H_)
        # veins on the back of the hand and up the forearm
        for a0,a1,a2,s0,s1 in((.9,.5,1.1,.40,.27),(1.7,1.3,1.8,.41,.24),(.2,.35,-.1,.38,.22)):
            P=[];
            for t in np.linspace(0,1,9):s_=s0+(s1-s0)*t;an=np.interp(t,[0,.5,1],[a0,a1,a2])+.16*math.sin(t*11+a0*5+sd);P.append((AS_+AD_*s_+(u1*math.cos(an)+u2*math.sin(an))*.045)*m_)
            line(curve(snap(P,H_),40),.0026,.0017,H_)
        # skin that has come loose on the inside of the elbow and the upper arm: shallow slanting folds
        for i in range(7):
            s_=.200+.011*i;an=rs.uniform(-.5,.5);P=[(AS_+AD_*(s_+.010*t)+(u1*math.cos(an+t)+u2*math.sin(an+t))*.045)*m_ for t in np.linspace(-.7,.7,7)];line(curve(snap(P,H_)),.0030,-.0012,H_)
    tor=(~hand)&(~leg)&(X[:,0]<.21)
    # the chest hangs: a fold under it, folds running from the armpit, the notch and the collarbones, slack rings over the breastbone
    for sd in(-1,1):
        T_=tor&(z[:,0]*sd>0);f_=T_&(z[:,1]<.02)
        line(curve(snap([(sd*.030,-.12,1.105),(sd*.070,-.12,1.090),(sd*.110,-.10,1.100),(sd*.135,-.07,1.125)],f_)),.0130,-.0042,f_);line(curve(snap([(sd*.035,-.13,1.122),(sd*.075,-.13,1.110),(sd*.112,-.11,1.120)],f_)),.0140,.0040,f_)
        for i in range(5):
            y0=1.185-.013*i+rs.uniform(-.004,.004);P=snap([(sd*(.155-.004*i),-.06,y0+.012),(sd*.135,-.09,y0),(sd*(.108-.004*i),-.11,y0-.004)],f_);line(curve(P),rs.uniform(.0030,.0048),-.0017*rs.uniform(.4,1.1),f_)
        for i in range(4):h=1.222-.024*i+rs.uniform(-.007,.007);l=rs.uniform(.028,.062);a0=rs.uniform(.002,.016);P=snap([(sd*a0,-.12,h),(sd*(a0+l*.5),-.12,h+rs.uniform(.002,.009)),(sd*(a0+l),-.12,h+rs.uniform(.010,.022))],f_);line(curve(P),rs.uniform(.0032,.0050),-.0012*rs.uniform(.4,1.2),f_)
    # old wounds: long cuts over the chest and the arms, each a groove with drawn, raised edges
    def cut(P,w,a,on):
        w=w*1.35;a=a*1.6;c_=curve(snap(P,on),30);B.cutlines.append((c_,w));o=line(c_,w,0,on)
        if o:q,m,al,f=o;pk=np.maximum(0,np.sin(al*46+.8*np.sin(al*13)));D[q]+=f*(-a*np.exp(-(m/w)**2)+(.45+.5*pk)*a*np.exp(-((m-2.0*w)/w)**2));B.cuts.append((q,m,al,f,w))
    B.cuts=[];B.cutlines=[];fr=tor&(z[:,1]<0)
    cut([(.012,-.13,1.222),(.062,-.13,1.176),(.118,-.12,1.132)],.0030,.0026,fr);cut([(-.105,-.12,1.195),(-.092,-.12,1.150),(-.060,-.13,1.120)],.0028,.0022,fr);cut([(-.030,-.13,1.060),(.005,-.13,1.035),(.030,-.13,1.030)],.0030,.0020,fr)
    for sd,s0,s1,a0,a1 in((-1,.27,.34,.5,1.3),(1,.30,.35,1.9,1.0),(1,.10,.16,.9,1.5)):cut([(AS_+AD_*(s0+(s1-s0)*t)+(u1*math.cos(a0+(a1-a0)*t)+u2*math.sin(a0+(a1-a0)*t))*.05)*[sd,1,1] for t in(0,.5,1)],.0028,.0022,hand&(z[:,0]*sd>0))
    bk_=tor&(z[:,1]>.0);cut([(-.110,.05,1.200),(-.040,.09,1.150),(.030,.09,1.085)],.0032,.0024,bk_);cut([(.050,.09,1.215),(.085,.08,1.160),(.105,.07,1.110)],.0028,.0020,bk_);cut([(.060,-.13,1.055),(.095,-.12,1.020),(.120,-.10,.990)],.0030,.0022,fr)
    B.a=B.a+n*D[:,None];sg=np.where(z[:,0]<0,-1.,1.);g=lambda c,r:np.exp(-(((X-np.array(c))/np.array(r))**2).sum(1))*tor   # the weight of the chest has slid down and lies on the ribs
    m=g((.075,-.125,1.135),(.055,.07,.036));B.a+=np.c_[0*m,-.0150*m,-.0300*m];m=g((.075,-.12,1.080),(.060,.07,.014));B.a[:,1]+=.0120*m;m=g((.080,-.115,1.195),(.055,.07,.030));B.a[:,1]+=.0100*m;m=g((0,-.13,.985),(.12,.09,.045));B.a[:,2]-=.0080*m;return B
def nailbeds(B):
    """thick, ridged old nails, set into the ends of the fingers: the skin sinks under each and swells in a fold round its root and sides"""
    from fine import dense,fsof,rejoin
    dense(B,np.isin(fsof(B),[q[2] for q in FINGERS]),2);bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);rs=np.random.RandomState(2);B.plates=[];M=np.zeros_like(B.a);so=getattr(B,'soft',1.)   # soft: below 1 for young, smooth nails that lie flatter in the skin
    for sd,fi,j3,tip,d,D,ix in B.nails:
        S_=np.cross(D,d);l=np.linalg.norm(tip-j3);e=B.a[ix];wd=np.ptp((e-j3)@S_)*(.355 if fi else .29);a0=j3+d*l*(.30 if fi else .34);ln=l*(.60 if fi else .50 if so<1 else .62);nu,nv=15,15;P=np.zeros((nu,nv,3));wf=lambda u:wd*(1-.06*u)*(1-.42*(1-np.clip(u,0,1))**4)
        for i,u in enumerate(np.linspace(0,1,nu)):
            for j,v in enumerate(np.linspace(-1,1,nv)):
                o=a0+d*ln*(u-.12*(1-u)**2*(1-v*v)+.05*(1-v*v)*u)+S_*v*wf(u);h=bv.ray_cast(V(o+D*.05),V(-D),.10);P[i,j]=np.array(h[0]) if h[0] is not None and (np.array(h[0])-j3)@D>-.25*wd else np.array(bv.find_nearest(V(j3+d*np.clip((o-j3)@d,0,.97*l)+S_*np.clip((o-j3)@S_,-.8*wd,.8*wd)+D*wd))[0])
        if fi==0:   # the thumb is flat and turned, so its nail is laid round it from the bone outwards
            c0=e.mean(0);c0=j3+d*((c0-j3)@d)+S_*((c0-j3)@S_)+D*((c0-j3)@D)
            for i,u in enumerate(np.linspace(0,1,nu)):
                for j,v in enumerate(np.linspace(-1,1,nv)):
                    g_=math.radians(50)*v*wf(u)/wd;o=c0+d*((a0-c0)@d+ln*(u-.12*(1-u)**2*(1-v*v)+.05*(1-v*v)*u));r_=D*math.cos(g_)+S_*math.sin(g_);h=bv.ray_cast(V(o+r_*.06),V(-r_),.06);P[i,j]=np.array(h[0]) if h[0] is not None else o+r_*wd
        for _ in range(8):P[1:-1]=(P[:-2]+2*P[1:-1]+P[2:])/4;P[:,1:-1]=(P[:,:-2]+2*P[:,1:-1]+P[:,2:])/4
        u=np.linspace(0,1,nu)[:,None];v=np.linspace(-1,1,nv)[None];H_=.0007*np.ones_like(u*v)-.0013*(1-ss(0,.14,u))-.0011*abs(v)**5+so**3*(.00012*np.sin(v*17+rs.uniform(0,6))+.0002*np.sin(u*9+rs.uniform(0,6)))+.0004*ss(.80,1.,u);P=P+D*so*(H_+.0005*ss(.75,1.,u))[...,None]-d*(.0002*ss(.88,1.,u)*np.sin(v*3+rs.uniform(0,6)))[...,None];B.plates.append((P,D))
        q=np.nonzero(np.linalg.norm(B.a-(j3+tip)/2,axis=1)<l*1.1)[0];p=B.a[q];U=((p-a0)@d)/ln;X=abs((p-a0)@S_) if fi else abs(np.arctan2((p-c0)@S_,(p-c0)@D))/math.radians(50)*wd;up=ss(-.45,.0,((p-j3)@D)/wd);out=np.hypot(np.maximum(-(U+.10*np.clip(1-(X/wd)**2,0,1))*ln,0),np.maximum(X-wf(U),0));side=1-ss(.70,1.05,U);inn=(out<1e-9)&(U<1.12)
        M[q]+=D*(up*(np.where(inn,-.0006,0)+.0012*np.exp(-((out-.0009)/.0016)**2)*side*(out>1e-9)-.0003*np.exp(-((out-.0050)/.0012)**2)*side*(U<.2)))[:,None]
    f=B.f;E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];on=(np.linalg.norm(M[E],axis=2)>0).any(1);E=E[on];dg=np.maximum(np.bincount(E.ravel(),minlength=len(M)),1)
    for _ in range(3):q=np.zeros_like(M);np.add.at(q,E[:,0],M[E[:,1]]);np.add.at(q,E[:,1],M[E[:,0]]);M=.5*M+.5*q/dg[:,None]
    B.a=B.a+M*so;rejoin(B)
def nails(B,m,thick=.0024):
    for ni,(P,D) in enumerate(B.plates):
        P=np.array([[np.interp(np.linspace(0,1,41),np.linspace(0,1,P.shape[1]),r[:,k]) for k in range(3)] for r in P]).transpose(0,2,1);P=np.array([[np.interp(np.linspace(0,1,41),np.linspace(0,1,P.shape[0]),P[:,j,k]) for k in range(3)] for j in range(41)]).transpose(2,0,1)
        for _ in range(6):P[1:-1]=(P[:-2]+2*P[1:-1]+P[2:])/4;P[:,1:-1]=(P[:,:-2]+2*P[:,1:-1]+P[:,2:])/4
        nu,nv=P.shape[:2];bt=P-D*thick;idx=lambda i,j:i*nv+j;F=[(idx(i,j),idx(i+1,j),idx(i+1,j+1),idx(i,j+1)) for i in range(nu-1) for j in range(nv-1)];N=nu*nv;F+=[tuple(N+q for q in f[::-1]) for f in F];rim=[(0,j) for j in range(nv)]+[(i,nv-1) for i in range(1,nu)]+[(nu-1,j) for j in range(nv-2,-1,-1)]+[(i,0) for i in range(nu-2,0,-1)];R_=[idx(*q) for q in rim];F+=[(R_[k],R_[(k+1)%len(R_)],N+R_[(k+1)%len(R_)],N+R_[k]) for k in range(len(R_))]
        o=obj('nail',np.r_[P.reshape(-1,3),bt.reshape(-1,3)],F,m);uu,vv=np.meshgrid(np.linspace(0,1,nu),np.linspace(0,1,nv),indexing='ij');q=np.c_[uu.ravel(),vv.ravel(),np.full(N,ni/10)];vcol(o,np.r_[q,np.c_[np.ones(N),q[:,1:]]],'Kind')
def lipwrap(B):
    """the under lip is soft and uneven: it hangs lower round each tusk, so a little gum shows, stands higher between them, and runs out into the cheek without a step"""
    from fine import dense,soften,rejoin,fsof
    c=B.z[B.f].mean(1);dense(B,(c[:,2]>1.330)&(c[:,2]<1.402)&(abs(c[:,0])<.060)&(c[:,1]<-.080),1 and 2);z=B.z;x=abs(z[:,0]);T=[(P,r) for P,r,_,_ in tusks(B)];low=z[:,2]<1.3768;fr=(z[:,1]<-.100)
    reg=lambda c_,r_,k=2:np.exp(-(((np.c_[x,z[:,2]]-c_)/r_)**2).sum(1)**k)
    soften(B,fr*np.maximum(reg([.036,1.3768],[.0130,.0120]),low*reg([0,1.366],[.040,.0085])),260)
    n=lambda f_,s_:np.sin(z[:,0]*f_+s_);p=B.a.copy();fall=low*np.exp(-((1.3768-z[:,2])/.0120)**2)*fr*(1-ss(.034,.044,x));dip=sum(np.exp(-((p[:,0]-P[6,0])/(1.35*r[6]))**2)*k for (P,r),k in zip(T,(.0050,.0062)))
    p[:,2]+=fall*(-dip+.0016*np.exp(-(z[:,0]/.013)**2)+.0007*n(210,1.)+.0005*n(470,.4));p[:,1]+=fall*(.0006*n(330,2.)+.0004*n(760,.7));B.a=p
    # behind the lip nothing stands up beside the root
    inn=np.zeros(len(z),bool);inn[np.unique(B.f[np.isin(fsof(B),(48,49))])]=1;inn&=low
    for P,r in T:l=np.hypot(B.a[:,0]-P[6,0],(B.a[:,1]-P[6,1]));k=inn*np.exp(-(l/(1.9*r[6]))**6);B.a[:,2]-=.0060*k;B.a[:,1]+=.0075*k
    # it lies close round the front of each tusk
    for it in range(5):
        p=B.a;O=np.zeros_like(p)
        for P,r in T:
            h=p[:,2];c_=np.c_[np.interp(h,P[:,2],P[:,0]),np.interp(h,P[:,2],P[:,1])];R_=np.interp(h,P[:,2],r);d=p[:,:2]-c_;l=np.hypot(*d.T)+1e-9;bk=low*fr*ss(-.45,.05,d[:,1]/R_)*(1-ss(1.25,1.75,l/R_))*(p[:,2]>P[3,2]);p[:,2]-=bk*np.maximum(p[:,2]-(P[6,2]-.0060),0);p[:,1]+=.0015*bk;ok=(h>P[1,2])&(h<P[-1,2])&(l<R_*1.6)&fr;g=np.where(ok,np.maximum(0,R_+.0022*low+.0004-l),0);u=np.c_[d[:,0]*.7,np.where(low,-abs(d[:,1])-.3*R_,abs(d[:,1])+.3*R_)];u/=np.linalg.norm(u,axis=1)[:,None];O[:,:2]+=u*g[:,None]
        B.a=p+O;it<4 and soften(B,fr*np.maximum(low*reg([.026,1.3700],[.018,.0085]),reg([.041,1.3768],[.0085,.0100])),14)
    soften(B,fr*np.exp(-(((np.c_[abs(B.a[:,0]),B.a[:,2]]-[abs(T[1][0][6,0])+.0150,T[1][0][6,2]-.004])/[.0085,.0120])**2).sum(1)**2),90);[soften(B,np.exp(-((np.linalg.norm(B.z-[sg*.0557,-.0810,1.3553],axis=1)/.0055)**4)),80) for sg in(-1,1)];q=np.array([0,B.e[1]+.0690,B.e[2]-.0540]);soften(B,np.exp(-((np.linalg.norm((B.a-q)[:,1:],axis=1)/.0085)**4))*(abs(B.a[:,0])>.055),140);rejoin(B)
    # where the root stands there is gum, not skin
    p=B.a;cut=np.zeros(len(p),bool)
    for P,r in T:l=np.hypot(p[:,0]-P[6,0],p[:,1]-P[6,1])/r[6];d=(p[:,1]-P[6,1])/r[6];cut|=low&(p[:,2]>P[3,2])&(l<np.interp(d,[-.25,.8],[1.14,1.36]))
    k=~cut[B.f].any(1);B.f=B.f[k];B.fs=fsof(B)[k]
    # the edge of the skin there is one soft line
    f=B.f;E=np.sort(np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]],1);U,c=np.unique(E,axis=0,return_counts=True);U=U[c==1];q=z[U].mean(1);U=U[(abs(q[:,0])<.060)&(abs(q[:,2]-1.374)<.022)&(q[:,1]<-.080)]
    dg=np.maximum(np.bincount(U.ravel(),minlength=len(p)),1)[:,None];on=np.bincount(U.ravel(),minlength=len(p))==2;a=B.a.copy()
    for _ in range(40):s=np.zeros_like(a);np.add.at(s,U[:,0],a[U[:,1]]);np.add.at(s,U[:,1],a[U[:,0]]);a[on]=.5*a[on]+.5*(s/dg)[on]
    d=a-B.a;w=on.astype(float);EE=np.r_[E,E[:,::-1]];g=np.maximum(np.bincount(EE[:,0],minlength=len(p)),1)[:,None]   # and the skin beside it follows
    for _ in range(10):s=np.zeros_like(d);np.add.at(s,EE[:,0],d[EE[:,1]]);d=np.where(on[:,None],d,s/g)
    B.a=B.a+d;print('>> edge',len(U),on.sum(),abs(d).max(),np.bincount(np.bincount(U.ravel())),flush=True)
def slack(P,sd=5):
    """old trousers: the waist sags unevenly, and the cloth lies in folds of different length and direction instead of even pleats"""
    c=P.c;p=P.p;E=np.unique(np.sort(np.concatenate([P.F[:,[i,(i+1)%4]] for i in range(4)]),1),axis=0);n=np.bincount(E.ravel(),minlength=len(p));z=c[:,2];w=ss(.50,.58,z)*(1-ss(.93,.96,z))
    for _ in range(14):q=np.zeros_like(p);np.add.at(q,E[:,0],p[E[:,1]]);np.add.at(q,E[:,1],p[E[:,0]]);p=p+(.55*w)[:,None]*(q/n[:,None]-p)
    x,y=c[:,0],c[:,1];th=np.arctan2(x,-y);g=ss(.78,.955,z);p[:,2]-=g*(.016+.013*np.cos(th-.35)+.007*np.sin(2*th+.8)+.004*np.sin(5*th)+.011*np.sin(th+.3))
    leg=np.where(abs(x)>.02,np.sign(x),0);cx=np.where(z<.80,leg*np.interp(z,[.45,.80],[.10,.085]),0)*(1-ss(.76,.84,z));r=np.c_[x-cx,y,0*x];r/=np.linalg.norm(r,axis=1)[:,None]+1e-9;a=np.arctan2(r[:,0],-r[:,1]);rs=np.random.RandomState(sd);D=np.zeros(len(p))
    for i in range(48):   # each fold: a ridge with a valley beside it, starting at the waist, the crotch or the knee
        s_=rs.choice([-1,1]);k=i%3;a0=rs.uniform(-3.1,3.1);z0=[rs.uniform(.84,.95),rs.uniform(.70,.82),rs.uniform(.48,.58)][k];L=[rs.uniform(.08,.20),rs.uniform(.08,.18),rs.uniform(.04,.09)][k];sl=[rs.normal(0,3),rs.normal(0,5),rs.normal(0,14)][k];wd=[.13,.15,.17][k]*rs.uniform(.8,1.3);u=(z0-z)/L;da=np.angle(np.exp(1j*(a-a0-sl*(z0-z))));f=np.where((u>-.2)&(u<1.1),np.sin(np.clip((u+.2)/1.3,0,1)*math.pi)**1.2,0)*((x*s_>-.01)|(z>.82))
        D+=f*rs.uniform(.0060,.0115)*(np.exp(-(da/wd)**2)-.6*np.exp(-((da-1.7*wd)/wd)**2))
    D=np.maximum(D,-.0030);p=p+r*D[:,None]*(ss(.45,.50,z))[:,None];P.p=p;return P
def hidecolour(B,o):
    import orcskin;orcskin.hidecolour(B,o)
SCAR=np.array([(.0285,1.530),(.0325,1.512),(.0365,1.495),(.0400,1.479),(.0440,1.461),(.0475,1.445),(.0535,1.426),(.0565,1.410)])
def finish(B):
    """an old hide: folds that run where the face has moved for sixty winters, each a groove with soft swellings beside it, and scars with real depth and raised edges"""
    from woman import eased
    eased(B,[((.070,-.080,1.404),(.026,.040,.026),.7,180),((.072,-.088,1.455),(.018,.040,.020),.6,50),((.094,-.050,1.484),(.034,.044,.034),.7,320)]);rs=np.random.RandomState(8);L=[];z=B.z
    def ln(P,w,a,both=True):
        for sg in((-1,1) if both else (1,)):
            q=np.array(P,float)*[sg,1];n=14;t=np.linspace(0,1,len(q));u=np.linspace(0,1,n);r=np.c_[[np.interp(u,t,q[:,i]) for i in(0,1)]].T
            for _ in range(3):r[1:-1]=(r[:-2]+2*r[1:-1]+r[2:])/4
            r+=np.cumsum(rs.normal(0,.00022,(n,2)),0);L.append((r,w*rs.uniform(.85,1.15),a*rs.uniform(.8,1.2)))
    for i,h in enumerate((1.513,1.526,1.539,1.553)):ln([(-.058+.004*i,h-.004),(-.030,h+.003),(0,h-.002),(.030,h+.003),(.058-.004*i,h-.004)],.0019,.0021-.00025*i,False)
    ln([(.007,1.474),(.0085,1.492),(.0065,1.508)],.0016,.0017)
    for e_ in((.088,1.486),(.092,1.470),(.089,1.452),(.082,1.438)):ln([(.063,1.460),((.063+e_[0])/2,(1.460+e_[1])/2+.001),e_],.0013,.0010)
    for d_ in(0,.0065,.0125):ln([(.021,1.448-d_),(.036,1.4405-d_*1.15),(.054,1.445-d_*1.1)],.0013,.0011)
    # the cheek hangs: one fold from the wing of the nose round the mouth, one under the pad of the cheek, one where the jowl lies on the jaw
    ln([(.021,1.424),(.033,1.411),(.042,1.398)],.0040,.0016);ln([(.039,1.404),(.047,1.388),(.050,1.374)],.0052,.0011);ln([(.047,1.376),(.049,1.362),(.043,1.349)],.0036,.0013);ln([(.056,1.392),(.063,1.379),(.074,1.377),(.083,1.387)],.0050,.0008);ln([(.037,1.352),(.045,1.336),(.058,1.331),(.072,1.339)],.0034,.0020)
    for i in range(46):   # and finer wrinkles between them, broken and never two alike, lying the way the skin sags
        x_=rs.uniform(.050,.088);h=rs.uniform(1.345,1.432);skip=abs(x_-.070)<.016 and abs(h-1.404)<.020;l=rs.uniform(.004,.011);sl=np.interp(x_,[.050,.066,.088],[-1.1,-.1,.8])+rs.normal(0,.25);u=np.array([1,sl])/math.hypot(1,sl)*l;b=rs.normal(0,.0010);ln([(x_-u[0]/2,h-u[1]/2),(x_,h-abs(b)),(x_+u[0]/2,h+u[1]/2)],.0010,.00050*(1-.8*skip),False) if rs.rand()<.5 else ln([(-x_-u[0]/2,h+u[1]/2),(-x_,h-abs(b)),(-x_+u[0]/2,h-u[1]/2)],.0010,.00050*(1-.8*skip),False)
    for a in(.004,.011,.034):ln([(a,1.396),(a*1.05,1.388)],.0010,.0008)
    ln([(0,1.352),(.012,1.3505),(.022,1.346)],.0016,.0013)
    for h,a,b in((1.316,-.052,.040),(1.297,-.030,.058),(1.272,-.050,.022)):ln([(a,h+.010),((a+b)/2-.012,h-.003),((a+b)/2+.012,h-.004),(b,h+.009)],.0024,.0015,False)
    ln([(.016,1.322),(.019,1.300),(.013,1.272)],.0034,.0022)
    nv=np.zeros(len(z)*3);t=obj('t',B.a,B.f);t.data.vertices.foreach_get('normal',nv);bpy.data.objects.remove(t);nv=nv.reshape(-1,3);front=ss(-.030,-.055,z[:,1]);D=np.zeros(len(z));eye=ss(1.25,1.5,np.linalg.norm(np.c_[abs(B.a[:,0]),B.a[:,1:]]-B.e,axis=1)/B.R);G=np.zeros(len(z))
    def near(r):
        q=np.nonzero((front>0)&(z[:,2]>r[:,1].min()-.02)&(z[:,2]<r[:,1].max()+.02))[0];A=r[:-1];E=r[1:]-A;X=z[q][:,[0,2]][:,None]-A[None];u=np.clip((X*E).sum(2)/((E**2).sum(1)+1e-12),0,1);dd=np.linalg.norm(X-u[...,None]*E,axis=2);j=dd.argmin(1);return q,dd.min(1),(j+u[np.arange(len(q)),j])/len(A)
    for r,w,a in L:q,m,al=near(r);f=np.sin(np.clip(al,.03,.97)*math.pi)**.6*(1-.42*np.sin(al*9.4+r[0,0]*900)**2*(w>.0025));G[q]=np.maximum(G[q],a*f*np.exp(-(m/w)**2));D[q]+=.40*a*f*np.exp(-((m-2.3*w)/(1.5*w))**2)
    D=np.minimum(D,.0012)-G
    q,m,al=near(SCAR);al=al;f=ss(0,.07,al)*ss(1,.90,al);wd=.00125*(1+.35*np.sin(al*23)+.2*np.sin(al*51+1));side=np.sign(z[q,0]-np.interp(z[q,2],SCAR[::-1,1],SCAR[::-1,0]));pk=np.maximum(0,np.sin(al*62+side*1.1+.7*np.sin(al*17)))   # the skin on both sides is drawn together in small puckers
    D[q]=D[q]*(1-.8*f*np.exp(-(m/.0045)**2));SC=np.zeros(len(z));SC[q]=f*(-.0019*np.exp(-(m/wd)**2)+(.0009+.0009*pk)*np.exp(-((m-2.1*wd)/(1.0*wd))**2)-.0007*pk*np.exp(-((m-.0050)/.0022)**2));SC*=.30+.70*eye;B.scar=(q,m,al,f)
    B.fold=G;B.a=B.a+nv*((D*eye+SC)*front)[:,None];handwork(B);knees=[((.078,-.030,.505),(.060,.075,.045),.7,260)]
    seat(B)
    from woman import eased as e_;from wear import AS,AD;el=lambda s_,o:tuple(np.array(AS)+np.array(AD)*s_+o);e_(B,knees+[(el(.215,[0,.0,0]),(.062,.062,.070),.75,330),(el(.400,[0,0,0]),(.045,.050,.040),.7,300),((.0245,-.146,1.366),(.019,.030,.0105),.0,1)])
    aging(B);lipwrap(B);nailbeds(B);return B
def wet(B,m,tone=None,step=.00013,duct=.72):
    """the wet pink skin that fills the corners of the eye and the gap between the ball and the lids"""
    bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);out=[]
    def ext(A,k,f):
        for ax in(0,1):
            Z=[np.roll(A,i,ax) for i in range(-k,k+1)];A=f(np.stack(Z),0)
        return A
    for sd in(-1,1):
        c=B.e*[sd,1,1];R=B.R;d=np.array([-sd*.34,1,0]);d/=np.linalg.norm(d);u=np.array([d[1],-d[0],0.]);xs=np.arange(-1.9*R,1.9*R,step);zs=np.arange(-1.0*R,1.0*R,step);X,Z=np.meshgrid(xs,zs,indexing='ij');H=np.zeros(X.shape)
        for i in range(X.shape[0]):
            for j in range(X.shape[1]):
                o=c+u*X[i,j]+[0,0,Z[i,j]]-d*.05;h=bv.ray_cast(V(o),V(d),.10);H[i,j]=-(h[3] if h[0] is not None else .10)
        s2=R*R-X**2-Z**2;S_=np.where(s2>0,-.05+np.sqrt(np.maximum(s2,0)),-9);T=np.maximum(H,S_);k=int(.0013/step);C=ext(ext(T,k,np.max),k,np.min);op=(H<S_+.0002)|((C-H>.0012)&(abs(X)>duct*R)&(abs(Z+.10*R)<.42*R));on=np.zeros(op.shape,bool);on[(np.hypot(X,Z)<.25*R)]=True;on&=op
        for _ in range(400):
            q=on|((np.roll(on,1,0)|np.roll(on,-1,0)|np.roll(on,1,1)|np.roll(on,-1,1))&op)
            if (q==on).all():break
            on=q
        
        for _ in range(8):on=sum(np.roll(np.roll(on,i,0),j,1).astype(int) for i in(-3,-1,0,1,3) for j in(-3,-1,0,1,3))>12
        pit=(C-T>.00012)&on;print('>> wet',sd,int(on.sum()),int(pit.sum()))
        F_=C.copy()
        for _ in range(160):   # a soft hollow between lid and ball, not a flat plug
            F_=np.where(pit,.25*(np.roll(F_,1,0)+np.roll(F_,-1,0)+np.roll(F_,1,1)+np.roll(F_,-1,1))-.0000035,F_)
        near=(~pit)&(S_>H)&(s2>0);D_=np.where(near,0.,99.)   # how far each spot lies from the ball: only the thin line beside it is pink
        for _ in range(26):D_=np.minimum(D_,1+np.min([np.roll(D_,1,0),np.roll(D_,-1,0),np.roll(D_,1,1),np.roll(D_,-1,1)],0))
        g=ext(pit.astype(float),3,np.max)>0;inn=X*(-sd)*np.sign(u[0])   # towards the nose
        w_=pit.astype(float)
        for _ in range(14):w_=.25*(np.roll(w_,1,0)+np.roll(w_,-1,0)+np.roll(w_,1,1)+np.roll(w_,-1,1))
        ball=(S_>H)&(s2>0);F_=np.where(pit,np.maximum(F_,T+.00005),F_-.0004);F_=np.where(ball,np.minimum(np.where(pit,F_,9),S_+(w_-.5)*.0030),F_);g=ext(pit.astype(float),6,np.max)>0;P=c+u*X[...,None]+np.stack([0*X,0*X,Z],-1)+d*(-.05-F_)[...,None]
        idx=np.arange(X.size).reshape(X.shape);ok=g[:-1,:-1]&g[1:,:-1]&g[1:,1:]&g[:-1,1:];a=idx[:-1,:-1][ok];b=idx[1:,:-1][ok];c_=idx[1:,1:][ok];e=idx[:-1,1:][ok];f=np.c_[a,b,c_,e];U,iv=np.unique(f,return_inverse=True)
        if len(U):
            out.append(obj('wet',P.reshape(-1,3)[U],iv.reshape(-1,4),m))
            if tone:q=ss(.00190,.00100,D_*step)[...,None];cn=ss(.70*R,.95*R,inn)[...,None];q=np.maximum(q,.75*cn);nb_=near.astype(float)
            if tone:
                for _ in range(16):nb_=.25*(np.roll(nb_,1,0)+np.roll(nb_,-1,0)+np.roll(nb_,1,1)+np.roll(nb_,-1,1))
                q=np.maximum(q*ss(.02,.11,nb_)[...,None],.75*cn);cw=np.array(lin(tone[1]))*(1-q)+np.array(lin(tone[0]))*q;cw=cw if len(tone)<3 else cw+(np.array(lin(tone[2]))-cw)*cn;vcol(out[-1],cw.reshape(-1,3)[U]);vcol(out[-1],np.repeat(.55-.40*q,3,2).reshape(-1,3)[U],'Kind')
    return out

def fit(B,P,lo=.88,hi=.93,off=.0035):
    """what is worn round the waist lies on the belly all the way round, and no skin comes through it lower down"""
    bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);w=ss(lo,hi,P.c[:,2])
    for i,p in enumerate(P.p):
        h=bv.find_nearest(V(p));q=np.array(h[0]);n=np.array(h[1]);d=(p-q)@n;t=max(d,off);t=t+(min(t,off)-t)*w[i];P.p[i]=p+n*(t-d) if d<off or w[i]>0 else p
    return P
