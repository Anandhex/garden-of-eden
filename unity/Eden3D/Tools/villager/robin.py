"""the robin by itself, measured from side photos of European robins. One length here is 16 cm.
b.sh robin.py grey   : the shape alone, in plain clay"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from quad import *
TILT=math.radians(30);DF=A([0,math.sin(TILT),math.cos(TILT)]);DU=A([0,math.cos(TILT),-math.sin(TILT)]);MID=A([0,.315,-.030])
at=lambda t,u,x=0.:tuple(MID+DF*t+DU*u+[x,0,0])   # along the body, up from its middle, to the side
HD=A(at(.218,.084));CLAWS=[]
BEND=A([.133,.039]);TIP=A([-.306,-.045]);UPW=A([-(TIP-BEND)[1],(TIP-BEND)[0]]);UPW=UPW/np.linalg.norm(UPW)*np.sign(UPW[1])   # the folded wing: 72 mm from its bend, beside the neck, to its one narrow tip beside the root of the tail
wing=lambda s,v:BEND+(TIP-BEND)*s+UPW*v   # s: along the wing's straight lower edge, v: up from it
def robin():
    """sizes from bird ringing and 13 photos: 133 mm from bill to tail as he stands, body 46 wide and 48 deep under the feathers, wing 73, tail feathers 60, lower leg 25, bill 8.5"""
    B=Beast('robin',[('root','',(0,0,0)),('hips','root',at(-.08,-.01)),('chest','hips',at(.05,0)),('neck0','chest',at(.13,.03)),('neck1','neck0',at(.185,.055)),('head','neck1',tuple(HD-[0,.022,.018])),('jaw','head',tuple(HD+[0,-.016,.045]))]+side([('l0','hips',(.040,.250,-.040)),('l1','l0*',(.043,.212,.002)),('l2','l1*',(.044,.157,-.056)),('w0','chest',at(.12,.04,.095))])+[('tail0','hips',at(-.20,.030))])
    B.tube([(*at(-.285,.036),.014,.010),(*at(-.240,.030),.034,.028),(*at(-.20,.021),.073,.054),(*at(-.13,.004),.093,.101),(*at(-.05,-.010),.117,.136),(*at(.03,-.014),.124,.145),(*at(.10,-.006),.116,.135),(*at(.165,.008),.100,.106),(*at(.21,.02),.064,.066),(*at(.235,.03),.028,.028)],[(0,'tail0'),(.10,'hips'),(.52,'chest')],.03,'body',64)
    # breast, throat and nape: round masses that melt into each other, as the feathers hide the neck
    B.ball(at(.115,.010),(.118,.112,.112),'chest',.07,'neck');B.ball(at(.150,.050),(.0865,.090,.090),'neck0',.05,'neck');B.ball(at(.172,.080),(.066,.072,.082),'neck1',.05,'neck');B.ball(at(.200,.046),(.053,.062,.064),'neck1',.055,'neck')
    HF=(A([0,0,0.]),1.,HD,4);B.xf=HF
    B.ball((0,.006,-.006),(.0712,.0750,.0780),'head',.022,'face');B.tube([(0,.000,.045,.046,.046),(0,-.003,.074,.029,.026),(0,-.0055,.1005,.0122,.0102)],'head',.022,'face',8);B.ball((0,.0250,.035),(.040,.0435,.044),'head',.020,'face');B.ball((0,.0175,.051),(.043,.035,.037),'head',.020,'face')   # a round, steep forehead
    # the bill: two halves that meet in one line, the lower a hair shorter
    Z=[.084,.114,.140,.154,.163];YU=[-.0015,-.0022,-.0035,-.0049,-.0064];HU=[.0058,.0047,.0035,.0026,.0019];HL=[.0038,.0032,.0023,.0016,.0012];WU=[.0100,.0074,.0047,.0031,.0020]
    B.tube([(0,y,z,w_,h_) for z,y,h_,w_ in zip(Z,YU,HU,WU)],'head',.008,'beak',20);B.tube([(0,np.interp(z,Z,YU)-np.interp(z,Z,HU)-np.interp(z,Z,HL)+.0007,z,np.interp(z,Z,WU)*.95,np.interp(z,Z,HL)) for z in(.084,.114,.140,.154,.1620)],'jaw',.0010,'beak',20)
    B.carve(B.B_((.0074,.0000,.108),(.0011,.0010,.0034)),.0006)
    B.eye((.0535,.0125,.0250),.0215,(1,.10,.36),(.66,-.64),.70,.05,1.005);B.eyes[-1]['round']=.772;B.xf=None;HX=lambda p:Beast.X(type('q',(),dict(xf=HF,hpre=B.hpre,pre=B.pre))(),p)
    # folded wing: a flat shield against the side, and the shoulder feathers between it and the back
    B.ball(at(*wing(.32,.050),.0812),(.036,.056,.125),'w0*',.06,'wing',(-41,-14,0));B.ball(at(-.030,.052,.018),(.084,.074,.125),'chest',.06,'mantle',(-30,0,0));B.ball(at(-.060,.066,0),(.050,.070,.150),'chest',.06,'mantle',(-30,0,0))
    B.ball(at(.085,-.012,.077),(.050,.092,.080),'chest',.05,'flank')   # breast feathers that cover the wing's front edge
    # short feathered thigh, thin shank, long toes with their joints, hooked claws
    B.ball((.040,.205,-.040),(.029,.052,.040),'l0*',.035,'thigh',(-25,0,0));B.tube([(.042,.192,-.046,.022,.024),(.0435,.163,-.055,.0085,.0095)],'l1*',.016,'thigh',8)
    B.tube([(.0438,.166,-.056,.0066,.0074),(.0440,.152,-.053,.0058,.0066),(.0442,.090,-.029,.0050,.0058),(.0445,.030,-.005,.0054,.0062),(.0445,.014,.002,.0068,.0070)],'l2*',.005,'leg',16)
    CLAWS.clear()
    for an,l in((-.46,.073),(.02,.094),(.46,.069),(math.pi-.10,.060)):
        d=A([math.sin(an),0,math.cos(an)]);q=A([.0445,.0085,.002]);J=(.36,.66) if an<3 else(.5,);P=[(0,.0066,.0066)]
        for g in J:P+=[(g-.10,.0050,.0050),(g,.0062,.0058),(g+.10,.0048,.0048)]
        P+=[(.92,.0052,.0050),(1.,.0044,.0044)];B.tube([(*(q+d*l*g+[0,-.0012 if g in J else .0008,0]),a,b) for g,a,b in P],'l2*',.004,'leg',26)
        c=1.2 if an>3 else 1.;CLAWS.append([tuple(q+d*(l+f*c)+[0,y-.0085,0]) for f,y in((-.006,.0092),(.004,.0125),(.0125,.0128),(.0195,.0085),(.0230,.0012))])
    B.surface(.0042,[(HX(p),A(r),k) for p,r,k in(((0,-.006,.128),(.020,.020,.042),3),((.056,.0125,.027),(.036,.034,.034),3))]+[((.0445,.008,.014),(.066,.026,.118),2),((.044,.09,-.030),(.022,.09,.05),1)]);say('skin',len(B.v))
    # the eye lies level with the feathers behind it, not in a pocket: the skin there comes in to the ball
    a0=B.v.copy();ec_=HX((.0535,.0125,.0250));r_=np.hypot(B.v[:,1]-ec_[1],B.v[:,2]-ec_[2]);lim=ec_[0]+.0215+.0006+.24*np.maximum(r_-.030,0);B.v[:,0]-=np.sign(B.v[:,0])*(lambda d:.5*(d+np.sqrt(d*d+.000036)))(abs(B.v[:,0])-lim)*ss(.150,.032,r_)*ss(.030,.045,abs(B.v[:,0]))
    # where feathers will lie the skin is evened out: no steps between the masses
    E=np.concatenate([B.f[:,[i,(i+1)%4]] for i in range(4)]);E=E[E[:,0]!=E[:,1]];dg=np.bincount(E.ravel(),minlength=len(B.v))[:,None];h=B.Xi(HF,np.c_[abs(B.v[:,0]),B.v[:,1:]]);w=(ss(.080,.135,np.linalg.norm(h-[.03,.022,.064],axis=1))*ss(.185,.215,B.v[:,1]))[:,None]
    we=(ss(.026,.040,r_)*ss(.190,.120,r_)*ss(.028,.042,abs(B.v[:,0])))[:,None]   # and no crease where the cheek meets the neck
    u=B.v[:,:1]-a0[:,:1]   # only the way moved is evened out: the head keeps its width
    for _ in range(300):u=u+we*.7*((np.bincount(E[:,0],u[E[:,1],0],len(u))+np.bincount(E[:,1],u[E[:,0],0],len(u)))[:,None]/dg-u)
    B.v=a0+u*[1,0,0]
    for _ in range(36):B.v=B.v+w*.6*(np.stack([np.bincount(E[:,0],B.v[E[:,1],c],len(B.v))+np.bincount(E[:,1],B.v[E[:,0],c],len(B.v)) for c in range(3)],1)/dg-B.v)
    B.n=B.n+0;t_=np.cross(B.v[B.f[:,2]]-B.v[B.f[:,0]],B.v[B.f[:,3]]-B.v[B.f[:,1]]);q_=np.zeros_like(B.v);[np.add.at(q_,B.f[:,i],t_) for i in range(4)];q_/=np.linalg.norm(q_,axis=1)[:,None]+1e-12;q_*=np.sign((q_*B.n).sum())
    w=np.maximum(w,np.minimum(1,we*2));B.n=B.n*(1-w)+q_*w;B.n/=np.linalg.norm(B.n,axis=1)[:,None]
    B.owners(10)
    B.HF=HF;return B
def rim(B,t,phi):
    """a place on the skin: t along the body, phi degrees up from straight sideways"""
    c,d=A(at(t,0)),DU*math.sin(math.radians(phi))+A([math.cos(math.radians(phi)),0,0]);r=np.linspace(.02,.24,111);f=B.field(c+d*r[:,None]);k=np.nonzero(f>0)[0];return c+d*(r[k[0]] if len(k) else .1)
def flank(B,t,u):
    """the place on his side at t along the body and u up from its middle"""
    x=np.linspace(.20,.012,95);f=B.field(A(at(t,u))+x[:,None]*A([1,0,0]));k=np.nonzero(f<0)[0];return A(at(t,u,max(x[k[0]] if len(k) else .03,.045-.1*min(0,t+.30))))
GAME=sys.argv[-1] in('save','robin')   # made for the game: every feather is nine rings of four, as gameb.py wants them
def vanes(name,Q,N,C,m,under=False):
    """thin vanes. Q: feather, place along it, place across it, xyz; N: which side is out; C: a colour for each point"""
    K,n,c=Q.shape[:3];L=[Q.reshape(-1,3)]+([(Q-N[:,:,None]*.0012).reshape(-1,3)] if under else []);I=np.arange(K*n*c).reshape(K,n,c);F=np.stack([I[:,:-1,:-1],I[:,1:,:-1],I[:,1:,1:],I[:,:-1,1:]],-1).reshape(-1,4)
    if GAME:
        X=np.stack([Q[:,:,6],Q[:,:,3]+N*.0010,Q[:,:,0],Q[:,:,3]-N*.0012],2);I=np.arange(K*n*4).reshape(K,n,4);J=np.roll(I,-1,2);F=np.stack([I[:,:-1],J[:,:-1],J[:,1:],I[:,1:]],-1);p=X.reshape(-1,3);fn=np.cross(p[F[...,1]]-p[F[...,0]],p[F[...,3]]-p[F[...,0]]);flip=(fn[:,:,0]*N[:,:-1]).sum((1,2))+(fn[:,:,1]*N[:,:-1]).sum((1,2))<0;F[flip]=F[flip][...,::-1]
        o=obj(name,toB(p),F.reshape(-1,4).tolist(),m);cc=np.stack([C[:,:,6],C[:,:,3],C[:,:,0],C[:,:,3]*.8],2).reshape(-1,3);t=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT');t.data.foreach_set('color',np.c_[np.clip(cc,0,1),np.ones(len(cc))].astype(np.float32).ravel());return o
    a=L[0][F];w=(np.cross(a[:,1]-a[:,0],a[:,3]-a[:,0])*N.repeat(c,1).reshape(-1,3)[F[:,0]]).sum(1)<0;F[w]=F[w][:,::-1]
    if under:F=np.concatenate([F,F[:,::-1]+K*n*c])
    o=obj(name,toB(np.concatenate(L)),F.tolist(),m);cc=np.concatenate([C.reshape(-1,3)]*len(L));t=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT');t.data.foreach_set('color',np.c_[np.clip(cc,0,1),np.ones(len(cc))].astype(np.float32).ravel());return o
ACROSS=A([-1,-.62,-.12,0,.12,.62,1.])
def dyed(W,C,edge,pale,rs):
    """a vane's colour: dark along the shaft and at the root, a pale line along its lower, open edge"""
    K,n=W.shape;T=np.linspace(0,1,n)[None,:,None];s=ACROSS[None,None];k=(.80+.20*ss(0,.4,T))*rs.uniform(.90,1.10,K)[:,None,None]*(1-.16*np.exp(-(s/.10)**2))*(1-.20*ss(.2,1,s));c=C*k[...,None]
    return lerpc(c,A(pale),edge*(ss(-.55,-.97,s)*ss(.02,.15,T)+.6*ss(.94,1,T)).clip(0,1)*np.ones((K,1,1)))
def lay(B,P,W,base,lift,uu,sink=.25):
    """lay vanes on the bird, `base` over the skin; past the rump they run free. Each has its lower edge raised, so it lies over the one below it, like tiles"""
    K,n=P.shape[:2];T=np.linspace(0,1,n)[None,:,None];rise=np.clip(T/sink,0,1);rise=rise*rise*(3-2*rise);o=(base+.008)*rise-.008
    def onto(q,o,k=10):
        sh=q.shape;q=q.reshape(-1,3).copy();o=np.broadcast_to(o,sh[:-1]).reshape(-1);hold=ss(-.235,-.165,(q-MID)@DF)
        for _ in range(k):f=B.field(q)-o;g=B.grad(q,.005);q=q-g*(np.where(f>0,f*hold,f)*.8)[:,None]
        q[:,0]=np.maximum(q[:,0],.003);return q.reshape(sh)
    P=onto(P,o[...,0]+lift*.5)
    for _ in range(4):P[:,1:-1]=.25*P[:,:-2]+.5*P[:,1:-1]+.25*P[:,2:]
    g=B.grad(P.reshape(-1,3),.014).reshape(K,n,3);D=np.gradient(P,axis=1);D/=np.linalg.norm(D,axis=2)[...,None];fr=ss(-.14,-.24,(P-MID)@DF)[...,None];out=A([.86,0,0])+DU*.50;g=g*(1-fr)+out*fr;g-=(g*D).sum(2)[...,None]*D;g/=np.linalg.norm(g,axis=2)[...,None];up=np.cross(g,D);up*=np.sign((up@(DU+A([-.5,0,0]))))[...,None]
    s=ACROSS[None,None,:];e_=np.asarray(uu)[:,None,None];tuck=1-.85*(ss(.2,1,s)*ss(.55,1,e_)+ss(.2,1,-s)*ss(.30,0,e_)).clip(0,1);h=lift*(.5-.5*s)*ss(0,.22,e_)*rise;o=(base*tuck+.008)*rise-.008;Q=P[:,:,None]+up[:,:,None]*(s*W[...,None])[...,None]+g[:,:,None]*(h-lift*.5)[...,None];Q=onto(Q,o+h,6)
    for _ in range(2):Q[:,1:-1]=.25*Q[:,:-2]+.5*Q[:,1:-1]+.25*Q[:,2:]
    Q[:,:,3]+=g*.0005;return Q,g
def quills(B,m,C,edge=0):
    """the feathers one can count: long flight feathers almost side by side, one clear row of covers, a soft small row above it, tail"""
    B.under=[];rs=np.random.RandomState(3);ROUND=((0,.45),(.15,.85),(.5,1),(.80,.95),(.92,.72),(.975,.42),(1,.10));LONG=((0,.5),(.2,.9),(.5,1),(.75,.80),(.90,.52),(.97,.28),(1,.06));n=9 if GAME else 25;T=np.linspace(0,1,n)
    def row(name,K,pts,w,base,lift=.0022,c=0,shape=ROUND):
        """pts: for a place 0..1 in the row, from the lowest feather to the innermost, three places the feather runs through"""
        uu=np.linspace(0,1,K);P=A([curve([flank(B,*wing(*p)) for p in pts(u)],n) for u in uu]);W=A([w(u) for u in uu])[:,None]*np.interp(T,*zip(*shape))[None];Q,N=lay(B,P,W,base,lift,uu);cc=dyed(W,C[c],edge,C[2],rs)
        B.under.append(Q[:,T>.22].reshape(-1,3))
        for g in(-1,1):vanes('fur_long_'+name+'LR'[g>0],Q*[g,1,1],N*[g,1,1],cc,m)
    nc,nr=(9,4) if GAME else (14,10);Z=A([curve(p,nc) for p in CLAWS]);Z=np.concatenate([Z,Z*[-1,1,1]]);strands('fur_long_claw',Z,np.tile(A([0,1.,.01]),Z.shape[:2]+(1,)),np.tile(np.interp(np.linspace(0,1,nc),[0,.2,.6,.9,1],[.0040,.0036,.0026,.0012,.0003]),(len(Z),1)),np.tile(col('#2a201b'),Z.shape[:2]+(1,)),m,nr)
    # all of them run along the wing: places are (along it, up from its lower edge)
    row('q1',7,lambda u:((.25,.006+.036*u),(.62,.003+.033*u),(1-.17*u,.000+.014*u)),lambda u:.0100,.0015,shape=LONG)
    row('q2',7,lambda u:((.22,.038+.042*u),(.48,.033+.046*u),(.81-.17*u,.020+.046*u)),lambda u:.0112,.0032)
    row('q7',3,lambda u:((.17,.080+.012*u),(.36,.080+.018*u),(.63-.13*u,.066+.027*u)),lambda u:.0155,.0044)
    row('q3',9,lambda u:((.13-.02*u,.006+.076*u),(.25-.02*u,.003+.086*u),(.385-.05*u,.001+.091*u)),lambda u:.0104,(.0056-.0034*ss(.40,.0,np.linspace(0,1,9)))[:,None,None],.0018,c=1)
    row('q4',9,lambda u:((.015+.075*u*u,.004+.056*u),(.10+.015*u,.003+.070*u),(.21-.02*u,.002+.084*u)),lambda u:.0094,(.0068-.0024*ss(.40,.0,np.linspace(0,1,9)))[:,None,None],.0015,c=1)
    P=[];U=[];W=[]
    for g in(-1,1):
        for i in range(6):
            u=i/5;sp=.008+.060*u;L=.397-.010*u;d=-DF*math.cos(sp)+A([math.sin(sp),0,0]);a0=A(at(-.118,.034-.0016*i,.004+.014*u));P.append(curve([a0,a0+d*L*.5-DU*.002,a0+d*L-DU*.012],n)*[g,1,1]);U.append(np.tile(DU+A([g*.14*(1+u),0,0]),(n,1)));W.append(.0150)
    P=A(P);U=A(U);U/=np.linalg.norm(U,axis=2)[...,None];W=A(W)[:,None]*np.interp(T,*zip(*((0,.35),(.2,.75),(.7,1),(.92,.85),(.98,.55),(1,.25))))[None];D=np.gradient(P,axis=1);D/=np.linalg.norm(D,axis=2)[...,None];S=np.cross(D,U);S*=np.sign(S[...,:1])*np.sign(P[...,:1])*-1
    Q=P[:,:,None]+S[:,:,None]*(ACROSS*W[...,None])[...,None]-U[:,:,None]*(.10*ACROSS**2*W[...,None])[...,None];vanes('fur_long_tail',Q,U,dyed(W,C[0],edge*.15,C[2],rs),m,True)
def plumage(B):
    """the winter robin's feathers: small soft ones all over, orange on face and breast only, blue-grey along its edge"""
    v=B.v;n=B.n;ax=abs(v[:,0]);x,y,z=v.T;tag=B.tag;h,hd,w_,q,lo,near=frames(B,B.HF);hx,hy,hz=h.T;sg=np.where(x<0,-1,1);r=v-MID;t=r@DF;u=r@DU;wob=np.sin(x*61+y*43)*np.sin(z*57-y*31)
    hd_=lambda x,y,z:tuple(HD+[x,y,z]);ln_=.58   # places, length and width of a feather there, and which way it lies
    H=[(*at(-.24,.05),.034,.013,0,-.56,-1),(*at(-.05,.13),.055,.0175,0,-.45,-1),(*at(-.05,.08,.10),.052,.017,.05,-.5,-1),(*at(.10,.11,.05),.050,.0165,0,-.6,-1),(*at(0,-.15),.066,.019,0,-.25,-1),(*at(0,-.08,.11),.066,.019,.1,-.75,-1),(*at(.14,-.10),.056,.0175,0,-.95,-.5),(*at(.20,-.02,.06),.050,.0165,.05,-1,-.3),(*at(-.20,-.07),.070,.019,0,.15,-1),
       (*hd_(0,-.078,.037),.040,.0145,0,-1,-.05),(*hd_(.07,-.058,-.008),.038,.014,.15,-1,-.4),(*hd_(0,-.02,-.080),.040,.0145,0,-.7,-1),(*hd_(0,.075,0),.024,.0095,0,.05,-1),(*hd_(.05,.040,-.018),.024,.0095,.1,-.25,-1),(*hd_(.05,-.003,.037),.0145,.0068,.3,-.35,-1),(*hd_(0,.030,.062),.0125,.0060,0,.7,-1),(*hd_(.02,-.023,.066),.016,.0070,.15,-.9,-.5)]
    F=towards(H,v,3.4);ln,wd=F[:,0]*ln_,F[:,1]*.46;fl=F[:,2:5].copy();fl[:,0]*=sg
    C=col;c=np.tile(C('#6f5d43'),(len(v),1));c=lerpc(c,C('#d9d3c6'),ss(-.02,-.11,u+.012*wob));c=lerpc(c,C('#a98a60'),.65*np.exp(-((u+.055+.01*wob)/.040)**2)*ss(.12,.0,t));c=lerpc(c,C('#dcd8ce'),ss(-.14,-.22,t)*ss(.02,-.04,u))
    th=np.interp(y,[.215,.262,.320,.385,.417,.446,.462,.476,.488,.498,.532],[.26,.125,.066,.034,.050,.050,.050,.055,.078,.099,.104]);k=z-.42*ax*ss(.53,.42,y)-.25*ax*ss(.42,.52,y)+.010*wob-th
    high=ss(.030,.050,hy);c=lerpc(c,C('#83868a'),.68*np.exp(-((k+.018)/.024)**2)*ss(-.12,-.02,u+.4*t)*(1-.75*high));o=ss(-.009,.011,k)*ss(.0505,.0395,hy+.006*wob+.16*np.maximum(.045-hz,0));c=lerpc(c,C('#b0571b')*(1+.10*wob)[:,None],o);c=lerpc(c,C('#a97a50'),.8*near*ss(.0062,.0034,lo));c=lerpc(c,C('#63523c'),(tag=='wing')*.9)
    bare=np.isin(tag,['leg','claw','beak']);skin=c*.55;L_=(tag=='leg')|(tag=='claw');sc_=.5+.5*np.sin(y*520);skin[L_]=(C('#7b5a49')*(.72+.35*sc_)[:,None])[L_];skin[tag=='claw']=C('#33261f');skin[tag=='beak']=lerpc(np.tile(C('#2b2523'),(len(v),1)),C('#5d4a3e'),ss(.085,.060,hz)*ss(-.004,-.016,hy))[tag=='beak']
    skin=lerpc(skin,C('#a07850'),near*ss(.0060,.0040,lo));skin=lerpc(skin,C('#2a1c15'),near*ss(.0014,.0005,lo));mo=(tag=='beak')*np.exp(-((hy+.0067)/.0008)**2);skin=lerpc(skin,C('#0f0b0a'),mo*.9)
    ln=ln*(1-.55*near*ss(.016,.002,lo));wd=wd*(1-.45*near*ss(.016,.002,lo));B.length=np.where(bare|(near&(lo<.0007)),0,ln);B.longf=.012;m=mat('skin',rough=.45,vc='Col',spec=.4);fm=mat('fur',rough=.70,vc='Col',spec=.2,sheen=.15);B.body(m,skin);ok=~bare&~(near&(lo<.0021))&(B.length>0)
    quills(B,mat('fur_t',rough=.95,vc='Col',spec=.0),A([C('#45362a'),C('#594838'),C('#93795a')]),.30)
    # no body feathers under the wing: they would stick through it
    U_=np.concatenate(B.under);kt=mathutils.kdtree.KDTree(len(U_));[kt.insert(V(p),i) for i,p in enumerate(U_)];kt.balance();cov=np.array([kt.find(V((abs(p[0]),p[1],p[2])))[2] for p in v]);gp=np.min([np.linalg.norm(np.c_[ax,v[:,1:]]-flank(B,*wing(*q_)),axis=1) for q_ in((.31,.000),(.35,.002),(.39,.006))],axis=0);dn=ok&(cov>np.where(gp<.020,.0025,.0085))
    soft=((0,.5),(.3,1),(.65,1),(.88,.72),(1,.15));B.feathers('fur_long_b',dn,ln*.80,wd*.52,wd*.34,fl,c*.97,fm,.05,3,edge=.0,shape=soft,rib=.04,root=.14,wild=.14)
    # fine down over the feathers, which melts them into one soft surface
    B.fur('fur_short_d',np.where(dn,np.where(hd>.5,1000000,760000),0),ln*1.30,fl,c,fm,rad=.00034,gap=np.clip(ln*.20,.0035,.010),lift=.17,clump=.40,n=6,seed=9,rootd=.22,tipl=.16,alone=.55,sway=.14);say('down')
    eyeballs(B,'#070404',.70,'#050303',1.5)
    for e in bpy.data.materials:   # nearly black, and the ground hardly shows in them
        if e.name.split('.')[0]=='eye':p=e.node_tree.nodes['Principled BSDF'].inputs;p['Coat Weight'].default_value=.30;p['Specular IOR Level'].default_value=.20
    return B
def close(k,B,L,size,rule,w=760,hh=600,smp=16):
    from neutral import neutral,eyelight
    neutral(size,smp,rule);eyelight();N=[]
    for i,(a,z,d,l,c,cz) in enumerate(L):turn(a);e=bpy.data.objects['TURN'];r=math.radians(a);e.location=(-math.sin(r)*c,math.cos(r)*c,0);n=f'c_{k}_{i}.png';shot(n,0,z,d,l,w,hh);N.append(n)
    tile(f'c_{k}.jpg',N,2);say('drawn')
if __name__=='__main__' and GAME:
    B=plumage(robin());save(B,'robin');say('saved');sys.exit()
if __name__=='__main__' and sys.argv[-1].startswith('coat'):
    B=plumage(robin());close('robin',B,((-90,.36,2.6,85,0,0),(-35,.36,2.6,85,0,0),(-150,.36,2.6,85,0,0),(-55,.565,1.0,110,.17,0)) if sys.argv[-1]=='coat' else ((-55,.565,1.0,110,.17,0),(-90,.565,1.0,110,.17,0)),.62,(0,.5,.75,.125));sys.exit()
if __name__=='__main__':
    from neutral import *
    FULL=sys.argv[-1]=='full';B=robin();m=mat('clay',CLAY,.62,spec=.35);B.body(m,np.zeros((len(B.v),3))+.36);quills(B,m,A([[.3,.3,.3]]*3));eyeballs(B,'#241610',.62,'#120c0a',1.5);
    # for the check against real birds: skin, wing and tail feathers, and eyes, in the same coordinates (x to the side, y up, z forwards; one unit is 16 cm)
    G={'quill':[],'eye':[]}
    for o in bpy.data.objects:
        k='eye' if o.name.split('.')[0]=='eye' else 'quill' if o.name.startswith('fur_long') else ''
        if k:w=np.array([p.co[:] for p in o.data.vertices]);G[k].append((np.c_[w[:,0],w[:,2],-w[:,1]],np.array([(tuple(p.vertices)+tuple(p.vertices)[-1:])[:4] for p in o.data.polygons]),o.name))
    Z={}
    for k,L in G.items():
        n=np.cumsum([0]+[len(a[0]) for a in L]);Z[k+'_v']=np.round(np.concatenate([a[0] for a in L])*16000).astype(np.int16);Z[k+'_f']=np.concatenate([a[1]+b for a,b in zip(L,n)]).astype(np.int32);Z[k+'_part']=np.concatenate([[i]*len(a[0]) for i,a in enumerate(L)]).astype(np.int8);Z[k+'_names']=[a[2] for a in L]
    np.savez_compressed(OUT+'robin_grey.npz',v=np.round(B.v*16000).astype(np.int16),f=B.f.astype(np.int32),tag=B.tag.astype('U6'),names=[b[0] for b in B.bones],at=A([b[2] for b in B.bones],float),**Z)   # whole hundredths of a millimetre
    neutral(.62,24 if FULL else 8,(0,.5,.75,.125));N=[]
    for i,(a,z,d,l,c) in enumerate(((-90,.33,2.6,85,0),(-40,.33,2.6,85,0),(-150,.33,2.6,85,0),(-35,.56,1.25,110,.16),(-90,.56,1.25,110,.16),(0,.33,2.6,85,0),(-60,.045,.95,85,.03),(-90,.33,1.5,110,0),(180,.33,2.6,85,0))):
        if not FULL and i in(1,3,4):continue
        turn(a);e=bpy.data.objects['TURN'];r=math.radians(a);e.location=(-math.sin(r)*c,math.cos(r)*c,0);n=f'g_robin_{i}.png';shot(n,0,z,d,l,760,600);N.append(n)
    tile('g_robin.jpg',N,3);say('drawn')
