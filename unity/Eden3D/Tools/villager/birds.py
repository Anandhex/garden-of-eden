"""birds from a table: body, neck, beak, legs, tail, feathers and paint. usage: b.sh birds.py crow"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from quad import *
BEAK=dict(  # the upper beak, the lower beak: height, how far forward, half width, half height
 dagger=([(-.002,.040,.020,.018),(-.004,.075,.014,.0135),(-.010,.112,.008,.0085),(-.018,.142,.0025,.0030)],[(-.021,.036,.016,.009),(-.021,.075,.011,.007),(-.021,.128,.003,.003)]),
 thin=([(0,.040,.011,.010),(-.002,.062,.0075,.0070),(-.006,.092,.0020,.0022)],[(-.011,.038,.009,.005),(-.010,.062,.0055,.0040),(-.009,.086,.0016,.0016)]),
 seed=([(-.002,.036,.014,.013),(-.005,.055,.010,.0095),(-.013,.078,.0030,.0034)],[(-.017,.034,.012,.006),(-.016,.054,.0075,.0045),(-.016,.070,.0020,.0020)]),
 pigeon=([(0,.038,.0125,.013),(-.003,.060,.009,.0085),(-.009,.080,.0075,.0075),(-.017,.092,.0025,.003)],[(-.014,.036,.010,.005),(-.014,.060,.007,.004),(-.015,.080,.003,.002)]),
 hook=([(.002,.036,.0190,.0180),(.000,.056,.0150,.0150),(-.010,.073,.0095,.0110),(-.026,.079,.0045,.0060),(-.036,.076,.0014,.0018)],[(-.019,.032,.0150,.007),(-.020,.050,.0100,.0055),(-.021,.062,.003,.003)]),
 flat=([(.006,.038,.020,.022),(-.006,.066,.0205,.0135),(-.013,.096,.0225,.0085),(-.017,.122,.0205,.0062),(-.019,.134,.011,.004)],[(-.019,.036,.017,.007),(-.023,.080,.0185,.0045),(-.023,.118,.0165,.0035)]),
 heron=([(-.002,.040,.0155,.015),(-.006,.100,.0110,.0110),(-.012,.165,.0065,.0065),(-.017,.215,.0018,.0018)],[(-.018,.036,.013,.008),(-.019,.100,.0085,.006),(-.019,.205,.002,.002)]),
 cormorant=([(0,.040,.0130,.013),(-.003,.080,.0095,.0095),(-.006,.115,.0085,.0085),(-.017,.129,.0045,.006),(-.026,.127,.0014,.002)],[(-.015,.036,.012,.007),(-.015,.080,.008,.005),(-.017,.116,.003,.003)]))
def bird(name,o):
    L=o.get('leg',.36);a,rx,ry,tilt=o.get('body',(.26,.155,.150,18));by=L+.10+ry*.35;co,si=math.cos(math.radians(tilt)),math.sin(math.radians(tilt));at=lambda y,z:(0,by+y*co+z*si,z*co-y*si)  # a place given along and across the body
    hp=A(o['head'],float);hs=o.get('hs',1.);lt=o.get('lt',1.);nk=[tuple(q) for q in o['neck']];lx=o.get('lx',.082);Hy=L+.02
    LG=[(lx,Hy,-.02),(lx*1.12,L*.62+.05,.045),(lx*1.08,max(.05,L*.47),-.035)];tz=at(.0,-a*1.02)
    B=Beast(name,[('root','',(0,0,0)),('hips','root',(0,by-.03,-.05)),('chest','hips',(0,by+.02,.08)),('neck0','chest',nk[0][:3]),('neck1','neck0',nk[len(nk)//2][:3]),('head','neck1',tuple(hp+[0,-.02*hs,-.02*hs])),('jaw','head',tuple(hp+[0,-.022*hs,.030*hs]))]+side([('l0','hips',LG[0]),('l1','l0*',LG[1]),('l2','l1*',LG[2]),('w0','chest',(rx*.92,)+tuple(at(ry*.45,a*.50)[1:]))])+[('tail0','hips',tz)])
    B.ball(at(0,0),(rx,ry,a),'hips',.06,'body',(-tilt,0,0));B.ball(at(-.005,a*.40),(rx*.92,ry*.98,a*.60),'chest',.08,'body',(-tilt,0,0));B.tube([(*at(0,-a*.55),rx*.78,ry*.70),(*at(.01,-a*.98),rx*.48,ry*.42),(*at(.02,-a*1.30),rx*.22,ry*.20)],[(0,'hips'),(.55,'tail0')],.06,'body')
    n0,n1=A(nk[0]),A(nk[1]);nkt=[tuple(np.r_[n0[:3]*.45+A(at(0,a*.20))*.55,n0[3:]*.62]),tuple(np.r_[n0[:3],n0[3:]*.93])]+nk[1:]   # it begins deep in the breast, or its end would stand out as a shelf
    B.tube(nkt,[(0,'chest'),(.36,'neck0'),(.63,'neck1'),(.94,'head')],.07,'neck',22)
    B.ball((rx*.90,)+tuple(at(ry*.18,-a*.02)[1:]),(rx*.27,ry*.66,a*.88),'w0*',.012,'wing',(-tilt+2,-4,8))
    th=o.get('thigh',.05);
    if o.get('drum'):B.tube([(lx,L+.02,.0,th*1.15,th*1.45),(lx,L*.90,.0,th*1.02,th*1.30),((lx+LG[1][0])/2,(L*.86+.03+LG[1][1])/2-.01,LG[1][2]*.5,th*.86,th*1.02),(LG[1][0],LG[1][1],LG[1][2],th*.66,th*.76)],[(0,'l0*'),(.85,'l1*')],.03,'thigh',12)   # long legs: thigh and shank in one
    B.ball((lx,L*.86+.03,.0),(th*.95,th*1.5,th*1.25),'l0*',.04,'thigh',(-15,0,0));B.tube([(LG[1][0],LG[1][1]+.02,LG[1][2]-.01,th*.62,th*.72),(LG[2][0],LG[2][1]+.03,LG[2][2]+.012,.020*lt+th*.10,.022*lt+th*.10)],'l1*',.03,'thigh' if o.get('fluff',1) else 'leg',10)
    x2=LG[2][0];B.tube([(x2,LG[2][1]+.01,LG[2][2],.0150*lt,.0160*lt),(x2,LG[2][1]*.6,LG[2][2]*.6,.0115*lt,.0125*lt),(x2,.030,-.008,.0130*lt,.0140*lt),(x2,.018*lt,0,.0150*lt,.012*lt)],'l2*',.010,'leg',14)
    tl_=o.get('toe',1.)
    for an,l in((-.42,.095),(0,.115),(.42,.095),(math.pi-.2,.055)):
        d=A([math.sin(an),0,math.cos(an)]);q=A([x2,.013*lt,0]);l=l*tl_;B.tube([(*q,.0115*lt,.0110*lt),(*(q+d*l*.5),.0092*lt,.0092*lt),(*(q+d*l*.88+[0,-.002,0]),.0080*lt,.0076*lt)],'l2*',.008,'leg',8);cw=o.get('claw',1.);B.tube([(*(q+d*l*.86),.0062*lt,.0064*lt),(*(q+d*(l+.012*cw)+[0,.002*cw,0]),.0046*lt,.0048*lt),(*(q+d*(l+.026*cw)+[0,-.010*lt,0]),.0013,.0013)],'l2*',.003,'claw',7)
    if o.get('web'):
        for s_ in(-1,1):B.tube([(x2+s_*.006,.010,.012,.006,.0045),(x2+s_*.021*tl_,.008,.055*tl_,.018*tl_,.0040),(x2+s_*.029*tl_,.007,.088*tl_,.023*tl_,.0036)],'l2*',.006,'leg',8)
    HF=(A([0,0,0.]),hs,hp,o.get('nod',0));B.xf=HF;s=A(o.get('skull',(.043,.043,.052)));B.ball((0,0,0),s,'head',.02,'face');U,D=BEAK[o['beak'][0]];bl,bt=o['beak'][1:]
    U=[(0,y*bt,.036+(z-.036)*bl,w*bt,q*bt) for y,z,w,q in U];D=[(0,y*bt,.036+(z-.036)*bl,w*bt,q*bt) for y,z,w,q in D];B.tube(U,'head',.008,'beak',12);B.tube(D,'jaw',.003,'beak',8)
    if o['beak'][0]!='thin':u1=A(U[1]);B.carve(B.B_((u1[3]*.72,u1[1]+u1[4]*.45,u1[2]-.004),(.0030*bt,.0026*bt,.0060*bt)),.001)
    if o.get('knob'):B.ball((0,.016,.050),(.010,.013,.012),'head',.006,'knob')
    ec,eR,aim,op=o.get('eye',((.0325,.008,.018),.0140,(1,.04,.55),(.74,-.70)));B.eye(ec,eR,aim,op,1.0,0,1.15)
    if o.get('brow'):B.tube([(ec[0]*.70,ec[1]+eR*1.05,ec[2]+eR*1.1,.008,.005),(ec[0]*1.06,ec[1]+eR*1.12,ec[2]-.002,.009,.006),(ec[0]*1.0,ec[1]+eR*.75,ec[2]-eR*1.6,.005,.004)],'head',.007,'face',8)
    HX=B.X;HS=B.Z();B.xf=None
    B.surface(o.get('vox',.0062),[(HX(p),A(r)*HS,1) for p,r in(((0,-.004,.05),(.055,.06,.10+.05*bl)),(ec,(.035,.035,.035)))]+[((x2,.02,.03),(.07*tl_+.01,.04,.13*tl_),1)]);say('skin',len(B.v));B.owners(10);v=B.v;n=B.n;x,y,z=v.T;ax=abs(x);tag=B.tag;h,hd,w_,q,lo,near=frames(B,HF);hx,hy,hz=h.T;sg=np.where(x<0,-1,1)
    # along and across the body, and how far up the neck
    dz=z;dy=y-by;al=(dy*si+dz*co)/a;up=(dy*co-dz*si)/ry;NP=A([q[:3] for q in nk]+[hp]);fine=np.concatenate([np.linspace(NP[i],NP[i+1],9)[:-1] for i in range(len(NP)-1)]+[NP[-1:]]);dn=np.linalg.norm(v[:,None]*[0,1,1]-fine[None]*[0,1,1],axis=2);nt=dn.argmin(1)/(len(fine)-1.)
    nkn=ss(.10,.40,nt)*np.isin(tag,['neck','face','body','beak'])*np.maximum(ss(.6,1.0,al),(tag!='body')*1.);fs=o.get('fs',1.);ff=o.get('fine',.58);H=[]
    H+=[(0,*at(ry,.35*a)[1:],.085*fs,.026*fs,0,-.1,-1),(0,*at(ry,-.3*a)[1:],.095*fs,.027*fs,0,-si*.8,-1),(0,*at(ry*.5,-a)[1:],.110*fs,.024*fs,0,-si*.8,-1),(rx*.8,*at(ry*.4,-a*.9)[1:],.100*fs,.023*fs,0,-si,-1),(rx,*at(ry*.2,.3*a)[1:],.055*fs,.022*fs,0,-.35,-1),(rx,*at(ry*.2,0)[1:],.075*fs,.024*fs,0,-.3,-1),(rx,*at(ry*.1,-.6*a)[1:],.095*fs,.025*fs,0,-si*.8,-1),(0,*at(-.1*ry,a)[1:],.070*fs,.024*fs,0,-1,-.25),(rx*.7,*at(-.3*ry,.8*a)[1:],.070*fs,.024*fs,.1,-.8,-.7),(0,*at(-ry,.4*a)[1:],.070*fs,.024*fs,0,-.5,-1),(0,*at(-ry,-.3*a)[1:],.075*fs,.026*fs,0,-.1,-1),(rx*.7,*at(-.7*ry,0)[1:],.070*fs,.024*fs,0,-.5,-1),(lx*1.2,L*.8,.02,.050*fs,.018*fs,0,-1,-.4),(LG[2][0],LG[2][1]+.05,-.01,.030*fs,.011*fs,0,-1,-.3)]
    for i in range(1,len(NP)):
        g=NP[i-1]-NP[i];g/=np.linalg.norm(g);t=i/(len(NP)-1);wr=nk[min(i,len(nk)-1)][3];lf=(.075*(1-t)+.030*t)*fs*min(1,.45+wr*8);wf=(.022*(1-t)+.0085*t)*fs*min(1,.45+wr*8)
        for off in([wr,0,0],[0,wr,wr*.3],[0,-wr*.3,wr]):H.append((*(NP[i]*(1 if i<len(NP)-1 else .7)+(NP[i-1]*.3 if i==len(NP)-1 else 0)+off),lf,wf,.05,g[1],g[2]-.25))
    HH=[(0,.03,.045,.014,.0055,0,.3,-1),(.035,.03,.02,.013,.005,.15,.4,-1),(0,s[1],0,.024*o.get('crown',1.),.0085,0,.15,-1),(s[0],-.005,-.02,.024,.0085,.1,-.15,-1),(s[0]*.6,-.03,.02,.020,.0075,.1,-.6,-1),(0,-s[1],0,.030,.0095,0,-.7,-1),(0,0,-s[2],.034,.011,0,-.7,-1)]
    F=towards(H,v,3.2);G_=towards(HH,h,3.2)*[HS*.9,HS*.9,1,1,1];F=F*(1-w_)+G_*w_;ln,wd=F[:,0]*(1-.72*near*ss(.030,.006,lo)),F[:,1]*(1-.45*near*ss(.030,.006,lo));ln=ln*ff;wd=wd*ff;fl=F[:,2:5].copy();fl[:,0]*=sg
    p=type('P',(),dict(v=v,n=n,x=x,y=y,z=z,ax=ax,al=al,up=up,nt=nt,nk=nkn,h=h,hx=hx,hy=hy,hz=hz,hd=hd,w=w_[:,0],tag=tag,o=o,wing=tag=='wing',wob=np.sin(z*40+y*33)*np.sin(y*37-z*21+ax*50)));c,quill,tcol=o['paint'](p);c=c*(1+.10*p.wob)[:,None]
    bare=np.isin(tag,['leg','claw','beak','knob']);skin=c*.6;l_=(tag=='leg')|(tag=='claw');skin[l_]=(col(o['legc'])*(.70+.42*(.5+.5*np.sin(y*330/lt)))[:,None])[l_];skin[tag=='claw']=col('#2e2622');bc=[col(q) for q in o['beakc']];bk=np.tile(bc[0],(len(v),1));zz_=ss(.45,.75,(hz-.036)/(U[-1][2]-.036));bk=lerpc(bk,bc[1],zz_)
    if o['beak'][0] in('hook',) and len(bc)>2:bk=lerpc(bk,bc[2],ss(.052,.046,hz))
    skin[tag=='beak']=bk[tag=='beak'];skin[tag=='knob']=col(o.get('knobc','#1d1a1c'))
    if o.get('eyering'):skin=lerpc(skin,col(o['eyering']),near*ss(.012,.008,lo));
    line=near*ss(.0036,.0012,lo);skin=lerpc(skin,col('#120e0c'),line);bare=bare|(near&(lo<(.010 if o.get('eyering') else .0065)))
    B.length=np.where(bare,0,ln);B.longf=.009;m=mat('skin',rough=.55,vc='Col',spec=.35);fm=mat('fur',rough=.58,vc='Col',spec=.3,sheen=.1);B.body(m,skin);ok=~bare;wing=p.wing;ns=(hd>.5)|(p.nk>.6);lace=o.get('lace',.25)
    nb=np.clip(np.maximum(ss(.3,.7,hd),p.nk),0,1);B.feathers('fur_long_b',ok&~wing,ln*(1+.1*nb),wd*(1-.1*nb),wd*(.66-.04*nb),fl,c,fm,.030,3,edge=lace*.75,wild=.07,rib=.13)   # one set from head to tail: where two met there was a ridge
    B.feathers('fur_long_w',ok&wing,ln,wd,wd*.72,fl,c,fm,.035,5,edge=lace,wild=.04,rib=.14);say('feathers')
    # the long feathers: wing, then tail
    rs=np.random.RandomState(2);P=[];U_=[];W=[];CC=[];wl=o.get('wing',1.15);T=o['tail'];tn=T.get('n',6)
    for g in(-1,1):
        for i in range(10):
            u=i/9;a0=A([rx*1.13-.008*u,*at(ry*(.10-.34*u),-a*.05-.05*u)[1:]]);b0=A([rx*(.66-.10*u),*at(ry*(.26-.30*u),-a*(wl-.05*u*2))[1:]]);md=(a0+b0)/2+[.014,0,0];P.append(curve([a0,md,b0],9)*[g,1,1]);U_.append(np.tile([g*.95,.30-.1*u,-.05],(9,1)));W.append(.021*fs*(a/.26)**.5);CC.append(quill(u))
        for i in range(tn):
            u=i/max(1,tn-1);an=math.radians(T.get('up',0)+tilt*-1);sp=T.get('spread',.30)*(.12+.88*u);r=T['len']*(1+T.get('fork',0)*(u-.5)*2 if T.get('fork') else 1-T.get('grad',.12)*u);d=A([math.sin(sp),math.sin(an)*math.cos(sp),-math.cos(an)*math.cos(sp)]);a0=A(at(.010-.012*u,-a*1.02))+[.010+.012*u,0,0]
            dr=T.get('droop',.0)*r;P.append(curve([a0,a0+d*r*.55+[0,dr*.3,0],a0+d*r+[0,-dr,0]],9)*[g,1,1]);U_.append(np.tile(A([g*(.22+.2*u),math.cos(an),math.sin(an)]),(9,1)));W.append(T.get('w',.026));CC.append(tcol(u))
    if T.get('curl'):
        for g in(-1,1):a0=A(at(.03,-a*1.05))+[g*.010,0,0];P.append(curve([a0,a0+[0,.03,-.05],a0+[0,.075,-.055],a0+[0,.080,-.020]],9));U_.append(np.tile([0,.4,1.],(9,1)));W.append(.014);CC.append(col('#14161a'))
    leaves('fur_long_q',A(P),A(U_),A(W),A(CC),fm,((0,.35),(.2,.8),(.6,1),(.88,.85),(1,.25)) if not T.get('point') else ((0,.5),(.2,1),(.6,.8),(.88,.4),(1,.08)),rs,o.get('qedge',.15),rib=.14,root=.25);say('quills')
    if o.get('plume'):   # long thin feathers: heron's crest and breast
        P=[]
        for g in(-1,1):
            for i in range(3):a0=HX((.008*g,.028,-.042));P.append(curve([a0,a0+A([.006*g,-.01-.012*i,-.10])*hs,a0+A([.012*g,-.07-.02*i,-.20-.02*i])*hs],9))
        P=A(P);leaves('fur_long_p',P,np.tile([0,1.,.2],(len(P),9,1)),np.full(len(P),.0075*hs),np.tile(col('#1c1d22'),(len(P),1)),fm,((0,1),(.5,.8),(1,.1)),rs,0)
    eyeballs(B,o.get('iris','#2a1810'),o.get('pupil',.60),o.get('white','#120c0a'),1.5);return B
# --- paint
def dye(back,belly,wing=None,quills=None,tail=None,head=None,breast=None,throat=None,cap=None,cheek=None,brow=None,ring=None,bars=None,barq=None,spots=None,wbar=None,gloss=None,mask=None,vent=None,lines=None,qtip=None,ttip=None,necks=None,face=None,crown=None,rim=None,bl=(-.25,.10),bre=(.35,.75)):
    def f(p):
        C=lambda q:col(q);N=len(p.v);c=np.tile(C(back),(N,1));c=lerpc(c,C(belly),ss(bl[1],bl[0],p.up+.10*p.wob)*(~p.wing))
        if breast:c=lerpc(c,C(breast),ss(bre[0],bre[1],p.al)*ss(.75,.45,p.up)*(~p.wing))
        if vent:c=lerpc(c,C(vent),ss(-.55,-.80,p.al)*ss(.0,-.2,p.up)*(~p.wing))
        if wing:c=lerpc(c,C(wing),p.wing*1.)
        if necks:c=lerpc(c,C(necks),p.nk)
        if gloss:c=lerpc(c,C(gloss),.75*p.nk*(.55+.45*np.sin(p.nt*14+p.n[:,0]*2))*(p.hd<.5))
        if head:c=lerpc(c,C(head),p.w)
        if throat:c=lerpc(c,C(throat),np.maximum(p.w*ss(-.010,-.024,p.hy),p.nk*(p.hd<.6)*ss(.0,.35,p.n[:,2])*ss(.45,.60,p.nt)))
        if cap:c=lerpc(c,C(cap),p.w*ss(.012,.022,p.hy))
        if face:c=lerpc(c,C(face),p.w*ss(1.05,.90,np.hypot(p.hx/.052,(p.hy+.002)/.050))*(p.hz>.0));
        if crown:c=lerpc(c,C(crown),p.w*ss(.012,.020,p.hy+.25*p.hz))
        if rim:c=lerpc(c,C(rim),p.w*np.exp(-((np.hypot(p.hx/.052,(p.hy+.002)/.050)-1.08)/.10)**2)*(p.hz>-.012))
        if cheek:c=lerpc(c,C(cheek),p.w*spot(p.h,[.040,-.014,-.004],[.02,.013,.017]))
        if brow:c=lerpc(c,C(brow),p.w*np.exp(-((p.hy-.0245-.10*np.clip(-p.hz,0,.1))/.0055)**2)*(p.hx>.012))
        if mask:c=lerpc(c,C(mask),p.w*np.exp(-((p.hy-.008)/.0085)**2)*(p.hx>.012))
        if ring:c=lerpc(c,C(ring[0]),(p.nk>.2)*np.exp(-((p.nt-ring[1])/ring[2])**2)*(1 if len(ring)<4 else (p.hx>ring[3])))
        if lines:c=lerpc(c,C(lines),.75*ss(.35,.7,np.sin(p.ax*210+np.sin(p.y*40)))*ss(.1,.5,p.al)*ss(.5,.2,p.up)*(~p.wing)*(p.hd<.5))
        if bars:c=lerpc(c,C(bars),.80*ss(.2,.6,np.sin(p.y*150+np.cos(p.ax*30)*1.5))*(~p.wing)*ss(.35,.05,p.up)*(p.hd<.5))
        if barq:c=lerpc(c,C(barq),.7*ss(.3,.7,np.sin(p.al*46+np.cos(p.y*40)))*ss(-.1,.2,p.up)*(p.hd<.5))
        if spots:
            rs=np.random.RandomState(8);i=rs.choice(N,150,replace=False);S=p.v[i];d=np.min(np.stack([np.linalg.norm(p.v-q,axis=1) for q in S]),0);c=lerpc(c,C(spots),.9*ss(.016,.009,d)*(p.hd<.7))
        if wbar:c=lerpc(c,C(wbar[0]),p.wing*np.exp(-((p.al-wbar[1])/wbar[2])**2))
        q0=C(quills or wing or back);t0=C(tail or back)
        return c,(lambda u:lerpc(q0,C(qtip),float(u>.45)) if qtip else q0*(1.05 if int(u*9)%2 else .85)),(lambda u:lerpc(t0,C(ttip),float(u>.7)) if ttip else t0*(1+.12*(int(u*5)%2)))
    return f
def nk(*q):return [(0,*r) for r in q]
CROW=dict(leg=.33,body=(.265,.140,.140,24),neck=nk((.52,.16,.112,.118),(.61,.225,.080,.084),(.685,.265,.060,.064)),head=(0,.725,.300),hs=1.42,beak=('dagger',.95,1.0),beakc=('#1b1a1d','#26242a'),legc='#1f1c1f',tail=dict(len=.24,spread=.22),wing=1.55,lace=.35)
SONG=dict(leg=.34,body=(.225,.165,.165,30),fs=1.15,neck=nk((.53,.10,.135,.135),(.62,.150,.112,.110),(.68,.175,.096,.092)),head=(0,.735,.190),hs=2.25,skull=(.045,.043,.050),beak=('thin',.80,.95),lt=.72,toe=.85,thigh=.040,eye=((.0335,.007,.020),.0135,(1,.05,.50),(.85,-.82)),tail=dict(len=.24,spread=.16,n=5,w=.024),wing=1.25,lace=.10)
PIG=dict(leg=.24,body=(.270,.165,.160,20),neck=nk((.46,.16,.130,.130),(.565,.205,.088,.086),(.640,.225,.062,.062)),head=(0,.690,.250),hs=1.28,beak=('pigeon',1.0,.95),beakc=('#8a7a72','#3a3230'),legc='#b0483c',tail=dict(len=.24,spread=.18),wing=1.45,iris='#d8782a',pupil=.42,lt=1.0)
RAP=dict(leg=.30,body=(.235,.160,.165,42),fs=1.05,neck=nk((.56,.08,.135,.130),(.66,.125,.102,.100),(.72,.150,.084,.082)),head=(0,.770,.175),hs=1.72,skull=(.045,.041,.050),beak=('hook',.92,.92),beakc=('#4a4a52','#1c1a1e','#e0b03a'),legc='#dcae38',claw=2.0,lt=1.15,thigh=.066,brow=1,eye=((.0315,.006,.020),.0145,(.90,.02,.70),(.55,-.70)),iris='#e8a42a',pupil=.40,tail=dict(len=.30,spread=.20,n=6,w=.030),wing=1.65,lace=.35)
DUCK=dict(leg=.17,lx=.095,lt=1.15,web=1,toe=1.05,thigh=.046,body=(.330,.185,.165,8),neck=nk((.33,.25,.125,.125),(.42,.325,.080,.082),(.51,.345,.062,.064)),head=(0,.575,.375),hs=1.52,beak=('flat',1.0,1.0),beakc=('#c9b13c','#a88f2c'),legc='#d6742a',tail=dict(len=.13,spread=.40,n=5),wing=1.10,lace=.25)
KINDS=dict(
 crow=dict(CROW,paint=dye('#1b1a21','#17161b',wing='#1d1d28',quills='#17171f',tail='#17171e',gloss='#262a40')),
 raven=dict(CROW,hs=1.50,beak=('dagger',1.12,1.25),fs=1.15,tail=dict(len=.29,spread=.24,grad=.35),paint=dye('#17161c','#141318',wing='#191a26',quills='#13131b',tail='#13131a',gloss='#1f2740')),
 rook=dict(CROW,beak=('dagger',1.10,.95),beakc=('#a39c98','#77706e'),paint=dye('#1c1a24','#18161c',wing='#1f1d2c',quills='#181722',tail='#181720',gloss='#33264a',mask=None,cheek=None)),
 robin=dict(SONG,beakc=('#3a2f2a','#2a2220'),legc='#7a5a48',paint=dye('#7a6248','#efe8dc',wing='#6e5740',quills='#5c4835',tail='#66503a',breast='#a3450f',head='#74603f',throat='#a3450f',face='#a64a12',crown='#74603f',bre=(.30,.62))),
 wren=dict(SONG,body=(.215,.170,.165,26),tail=dict(len=.15,spread=.14,n=5,w=.022,up=92),wing=1.05,beakc=('#4a382c','#2e221c'),legc='#a07a5a',paint=dye('#7e5230','#b8936a',wing='#784c2c',quills='#6a4226',tail='#6e4528',brow='#e2ccaa',barq='#4a2e1c',throat='#cdb08a')),
 nightingale=dict(SONG,body=(.235,.150,.150,30),beakc=('#6a5040','#3e2e26'),legc='#a07a62',tail=dict(len=.29,spread=.17,n=5,w=.025),paint=dye('#8a5a36','#dfd2bf',wing='#84522f',quills='#744628',tail='#9a4c26',throat='#ece2d2',head='#8a5a36')),
 lark=dict(SONG,body=(.245,.152,.150,24),beak=('seed',.95,.95),crown=1.9,beakc=('#9a8468','#5c4a3a'),legc='#b08868',paint=dye('#9a7a54','#efe4d0',wing='#8f6f4b',quills='#5e4630',tail='#54402e',ttip='#efe6d6',brow='#e6d4b4',lines='#5a4330',throat='#ecdcc0',spots='#5c4430',head='#977650')),
 pigeon=dict(PIG,paint=dye('#8b94a6','#8f98aa',wing='#a7aebb',quills='#4b4f5c',tail='#5b6070',necks='#5f6a7c',gloss='#3f8a6c',head='#626b7e',wbar=('#30323c',-.35,.10))),
 wood_pigeon=dict(PIG,fs=1.08,beakc=('#d0804a','#e0b45a'),iris='#e8dca0',paint=dye('#8a8e98','#b8a8ac',wing='#8d8f96',quills='#4e5058',tail='#50525c',breast='#c19a9c',necks='#7f8a9a',gloss='#5c9484',head='#7c8696',ring=('#f2efe9',.52,.10,.02),wbar=('#efece6',.38,.07),bre=(.1,.5))),
 buzzard=dict(RAP,paint=dye('#5e432f','#dcc8a8',wing='#573d2b',quills='#3c2a20',tail='#7c6148',head='#6a4c36',breast='#7a5a40',bars='#6b4c34',throat='#8d6c4e',qtip='#33241c')),
 hawk=dict(RAP,body=(.225,.140,.150,46),legc='#e0b53c',tail=dict(len=.36,spread=.14,n=6,w=.028),iris='#f0b028',paint=dye('#5f6b7a','#efe6da',wing='#5a6675',quills='#48525f',tail='#66717f',head='#56616f',bars='#a8623c',throat='#efe4d4',cheek='#b8704a',bl=(-.05,.35))),
 owl=dict(leg=.24,body=(.235,.195,.200,48),fs=1.15,neck=nk((.52,.05,.180,.165),(.60,.080,.165,.150)),head=(0,.735,.115),hs=2.55,skull=(.055,.049,.044),beak=('hook',.55,.70),beakc=('#c9b27a','#8a7448','#c9b27a'),legc='#c8b08a',lt=1.15,claw=1.7,thigh=.075,nod=2,eye=((.0205,.004,.0325),.0122,(.30,.0,1),(.56,-.74)),iris='#94641f',pupil=.56,tail=dict(len=.20,spread=.24,n=6,w=.034),wing=1.45,lace=.30,paint=dye('#7f6243','#d8c4a2',wing='#785b3d',quills='#5d452e',tail='#6d5237',head='#80623f',face='#e2cfae',rim='#4a3524',lines='#5e452e',spots='#e4d3b2',bl=(-.1,.4))),
 gull=dict(DUCK,leg=.25,lt=.95,body=(.300,.150,.150,12),neck=nk((.42,.20,.120,.120),(.50,.265,.088,.088),(.565,.290,.070,.070)),head=(0,.615,.310),hs=1.45,beak=('cormorant',.72,1.15),beakc=('#e8b838','#d86a30'),legc='#d8a08c',iris='#ecd488',pupil=.36,tail=dict(len=.18,spread=.22),wing=1.70,paint=dye('#f0eeea','#f4f2ee',wing='#a4acb6',quills='#8f98a4',tail='#f2f0ec',qtip='#23242a',head='#f4f2ee',necks='#f4f2ee')),
 cormorant=dict(DUCK,leg=.21,body=(.290,.140,.145,38),neck=nk((.55,.14,.105,.105),(.68,.160,.066,.070),(.80,.130,.052,.056),(.885,.155,.048,.050)),head=(0,.935,.205),hs=1.30,skull=(.038,.036,.054),beak=('cormorant',1.05,1.0),beakc=('#c8a860','#6a5a3c'),legc='#22201f',iris='#2fa07a',tail=dict(len=.26,spread=.20,w=.026),wing=1.35,lace=.55,paint=dye('#24262a','#1c1d22',wing='#3a342e',quills='#23211f',tail='#1d1e22',gloss='#1f3440',throat='#e8e0d0')),
 mallard=dict(DUCK,tail=dict(len=.13,spread=.40,n=5,curl=1),paint=dye('#8d8478','#bdb8b0',wing='#8c7e6e',quills='#4c4038',tail='#e6e2da',breast='#5f3526',necks='#1f6b48',head='#1f6b48',gloss='#2a8a5c',ring=('#f2efe8',.30,.055),vent='#1b1a1e',wbar=('#3454a0',-.55,.10),bre=(.40,.65),bl=(.0,.6))),
 goose=dict(DUCK,leg=.24,lx=.10,lt=1.35,toe=1.15,body=(.360,.195,.185,8),neck=nk((.45,.27,.130,.130),(.58,.355,.078,.080),(.72,.365,.060,.062),(.83,.370,.056,.058)),head=(0,.885,.400),hs=1.62,beak=('flat',.92,1.12),beakc=('#e0843a','#e8a878'),legc='#dc8a4a',tail=dict(len=.14,spread=.38,n=5),paint=dye('#a09688','#d9d3c8',wing='#8c8274',quills='#5c5348',tail='#cfc8bc',necks='#a89c8c',head='#9c8f7e',vent='#f0ede6',lace=None) if 0 else dye('#a09688','#d9d3c8',wing='#8c8274',quills='#5c5348',tail='#cfc8bc',necks='#a89c8c',head='#9c8f7e',vent='#f0ede6'),lace=.12),
 swan=dict(DUCK,leg=.17,lx=.10,lt=1.35,toe=1.2,body=(.400,.215,.190,8),neck=nk((.40,.31,.130,.130),(.52,.400,.078,.080),(.66,.365,.058,.060),(.80,.330,.050,.052),(.90,.365,.047,.049)),head=(0,.935,.420),hs=1.45,skull=(.040,.038,.056),beak=('flat',1.05,1.0),knob=1,beakc=('#e07a2c','#d9702a'),legc='#2a2626',tail=dict(len=.15,spread=.34,n=5),wing=1.15,lace=.04,qedge=.04,iris='#20140e',paint=dye('#f4f1ea','#f1ede4',wing='#f6f3ed',quills='#f0ece4',tail='#f2eee6')),
 heron=dict(leg=.68,drum=1,lx=.072,lt=.95,toe=1.25,thigh=.045,body=(.275,.128,.135,26),neck=nk((.92,.17,.098,.100),(1.05,.235,.056,.058),(1.18,.175,.042,.044),(1.31,.135,.038,.040),(1.40,.190,.040,.041)),head=(0,1.445,.260),hs=1.30,skull=(.036,.034,.058),beak=('heron',1.05,1.05),beakc=('#dcae4a','#b98a34'),legc='#8a7a52',iris='#ecc83a',pupil=.36,plume=1,tail=dict(len=.17,spread=.20),wing=1.30,lace=.12,paint=dye('#8792a2','#e6e4e0',wing='#8b96a6',quills='#3e434e',tail='#7c8694',necks='#e4e2de',head='#f0eeea',mask='#1e1f25',lines='#33353d',breast='#eceae6')),
 partridge=dict(PIG,leg=.23,body=(.235,.185,.175,22),fs=1.10,neck=nk((.48,.12,.150,.145),(.575,.165,.100,.098),(.64,.190,.074,.072)),head=(0,.690,.210),hs=1.45,beak=('seed',1.0,1.15),beakc=('#a89a80','#8a7a60'),legc='#a08a78',iris='#3a2216',pupil=.6,tail=dict(len=.13,spread=.30,n=6),wing=1.10,paint=dye('#96805e','#a09a90',wing='#8a6c48',quills='#6b5036',tail='#a05a30',head='#a0785a',face='#d07a40',necks='#9a968e',barq='#6e4c32',breast='#9c988f',bars='#8a5a38')),
 pheasant=dict(PIG,leg=.30,lt=1.25,body=(.290,.165,.165,20),neck=nk((.54,.18,.122,.125),(.65,.240,.076,.078),(.75,.265,.058,.060),(.80,.275,.054,.054)),head=(0,.845,.300),hs=1.36,beak=('seed',1.05,1.25),beakc=('#d8cba8','#b8a880'),legc='#8a7a6a',iris='#e0a030',eyering='#c02a22',tail=dict(len=.82,spread=.055,n=5,w=.034,grad=.55,droop=.10,up=22,point=1),wing=1.10,paint=dye('#a8602c','#6a3a22',wing='#b07a48',quills='#8a6a48',tail='#b08a58',breast='#a04a22',necks='#1f5a50',head='#1f5a48',gloss='#2c4a86',ring=('#f0ece2',.40,.06),spots='#2a1a16',bre=(.2,.6))))
if __name__=='__main__':
    k=sys.argv[-1];o=KINDS[k];B=bird(k,o);save(B,k);say('saved');H_=float(B.v[:,1].max());look(B,k,H_*.5,max(H_*4.6,4.3),(0,o['head'][1],o['head'][2]),1.55*o['hs']**.8);say('drawn')
