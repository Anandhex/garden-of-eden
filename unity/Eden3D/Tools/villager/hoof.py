import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from quad import *
def redpaint(p):
    x,y,z,n,ax,h,hx,hy,hz,hd,w_,chk,tag,inear,near,lo,v=p.x,p.y,p.z,p.n,p.ax,p.h,p.hx,p.hy,p.hz,p.hd,p.w,p.chk,p.tag,p.inear,p.near,p.lo,p.v
    red,dark,pale,cream,bone=map(col,('#7c4c30','#33231c','#ae8c68','#eadcc2','#a98a62'));wob=np.sin(z*19+y*23)*np.sin(y*13-z*9+ax*25)
    c=np.tile(red,(len(v),1));c=lerpc(c,dark,.50*ss(1.06,1.14,y+.02*wob)*(z<.5)*(1-hd));c=lerpc(c,pale,.75*ss(.86,.76,y+.02*wob)*(1-ss(.35,.55,z))*(z>-.40));c=lerpc(c,red*.62,ss(.66,.52,y)*.75);mane=ss(.38,.56,z)*(y>.80)*(1-hd);c=lerpc(c,dark*1.25,mane*(.45+.40*ss(1.30,1.00,y)));c=lerpc(c,cream,.92*ss(-.555,-.60,z-.10*(ax-.04))*ss(.76,.84,y)*ss(1.10,1.03,y))
    C2=np.tile(red*.92,(len(v),1));C2=lerpc(C2,dark,.45*ss(.035,.012,hx)*ss(1.47,1.49,hy)*(hz>.84));C2=lerpc(C2,cream,.85*ss(1.448,1.425,hy)*(hz>.84));C2=lerpc(C2,cream,.75*np.exp(-((hz-1.028)/.016)**2));C2=lerpc(C2,cream,.55*(np.exp(-((lo)/.010)**2)*near));C2=lerpc(C2,dark,.6*spot(h,[.03,1.565,.80],[.03,.02,.03]));C2=lerpc(C2,red*.7,(tag=='ear')*.5);C2=lerpc(C2,cream*.9,inear*.85);c=c*(1-w_)+C2*w_
    return c
NECK=[(0,1.00,.44,.095,.165),(0,1.13,.555,.082,.135),(0,1.28,.655,.068,.108),(0,1.41,.735,.060,.086),(0,1.47,.775,.058,.072)]
def hoofed(name,o):
    tl=curve(o.get('tail',[(0,.985,-.625),(0,.93,-.675),(0,.865,-.695)]),o.get('tails',2));nk=o.get('neck',NECK);nt=o.get('tailn',1)
    B=bones(name,(0,.95,-.42),(0,.95,-.02),(0,.95,.34),[(.100,.84,.44),(.105,.615,.345),(.098,.315,.385)],[(.10,.89,-.43),(.110,.60,-.335),(.095,.395,-.575)],tuple((A(nk[0])*.6+A(nk[1])*.4)[:3]),tuple((A(nk[1])*.35+A(nk[2])*.65)[:3]),tuple((A(nk[3])*.4+A(nk[4])*.6)[:3]),tuple(A(nk[4][:3])+[0,-.04,.03]),tuple(A(nk[4][:3])+[.055,.075,-.04]),tl[:nt],o.get('pre'),o.get('hpre'))
    B.tube([(0,1.00,.55,.060,.115),(0,.955,.44,.108,.175),(0,.920,.20,.142,.205),(0,.925,-.08,.142,.190),(0,.965,-.30,.118,.155),(0,.970,-.48,.108,.140),(0,.945,-.62,.050,.075)],[(0,'chest'),(.42,'spine'),(.68,'hips')],.04,'coat',20)
    B.tube(nk,[(0,'chest'),(.18,'neck0'),(.52,'neck1'),(.9,'head')],.06,'coat')
    B.ball((.078,.93,.39),(.046,.165,.095),'chest',.06,'coat',(20,0,0));B.ball(*(((.096,.810,.405),(.034,.125,.050),'f0*',.075,'coat',(-10,0,0)) if o.get('tuck') else ((.098,.775,.43),(.040,.110,.070),'f0*',.05,'coat',(-22,0,0))))
    B.tube([(.102,.83,.44,.042,.060),(.105,.635,.355,.035,.048),(.103,.50,.365,.025,.033),(.099,.335,.385,.0205,.024),(.099,.310,.388,.021,.024),(.098,.20,.390,.0145,.0175),(.098,.115,.395,.018,.020),(.098,.070,.415,.019,.020)],[(0,'f0*'),(.32,'f1*'),(.62,'f2*')],.03,'leg',22)
    B.ball((.105,.62,.322),(.016,.026,.020),'f1*',.02,'leg');B.ball((.099,.322,.388),(.0225,.034,.026),'f1*',.016,'leg')
    B.ball((.076,.855,-.44),(.056,.175,.135),'h0*',.06,'coat',(-14,0,0));B.ball((.098,.715,-.385),(.043,.135,.092),'h0*',.05,'coat',(-32,0,0))
    B.tube([(.108,.66,-.360,.040,.064),(.110,.585,-.375,.034,.052),(.102,.49,-.475,.024,.034),(.096,.405,-.565,.0185,.027),(.095,.29,-.560,.0155,.020),(.096,.17,-.545,.0155,.0185),(.097,.112,-.535,.0185,.020),(.097,.070,-.515,.019,.020)],[(0,'h0*'),(.1,'h1*'),(.5,'h2*')],.03,'leg',22)
    B.ball((.095,.415,-.592),(.012,.036,.016),'h2*',.016,'leg',(18,0,0))
    if o.get('brisket'):B.ball((0,.88,.42),(.085,.135,.12),'chest',.09,'coat')
    hf=o.get('hoof',1.)
    if o.get('solid'):
        for x_,z_,b_ in((.098,.420,'f2*'),(.097,-.510,'h2*')):B.tube([(x_,.075,z_-.004,.0235*hf,.0245*hf),(x_,.045,z_+.006,.0275*hf,.030*hf),(x_,.006,z_+.014,.0325*hf,.037*hf)],b_,.004,'hoof',10)
    else:cloven(B,.098,.420,.052,'f2*',1.05*hf);cloven(B,.097,-.510,.052,'h2*',1.05*hf)
    if o.get('udder'):B.ball((0,.735,-.33),(.075,.060,.095),'hips',.03,'udder');[B.tube([(.026,.70,z_,.011,.011),(.028,.665,z_,.009,.009)],'hips',.008,'udder',5) for z_ in(-.30,-.37)]
    if o.get('hump'):hc_,hr_=o['hump'] if o['hump']!=1 else ((0,1.10,.36),(.060,.075,.17));B.ball(hc_,hr_,o.get('humpb','chest'),.10,'coat')
    if o.get('belly'):B.ball((0,.86,-.05),(.150,.150,.30),'spine',.08,'coat')
    # head, drawn with the middle of the skull at (0,1.52,.80)
    HF=(A([0,1.52,.80]),1.16*o.get('head',1.),B.pre.to(A(nk[4][:3])+[0,.045,.010]),o.get('nod',4));B.xf=HF
    B.ball((0,1.525,.800),(.055,.062,.088),'head',.03,'face');B.ball((.038,1.490,.830),(.028,.040,.062),'head',.03,'face')
    B.tube([(0,1.520,.850,.045,.048),(0,1.490,.920,.036,.043),(0,1.462,.985,.028,.035),(0,1.444,1.035,.027,.030),(0,1.440,1.055,.022,.022)],'head',.03,'muzzle')
    B.ball((.014,1.430,1.035),(.016,.019,.026),'head',.014,'muzzle');B.ball((.034,1.544,.860),(.020,.011,.028),'head',.018,'face',(8,0,14))
    B.tube([(0,1.462,.840,.036,.026),(0,1.437,.910,.025,.020),(0,1.419,.980,.018,.0145),(0,1.413,1.026,.0165,.012)],'jaw',.008,'jaw')
    B.tube([(0,1.462,1.062,.0165,.008),(0,1.446,1.068,.020,.012),(0,1.434,1.062,.012,.008)],'head',.006,'nose',8)
    B.carve(B.B_((.0135,1.450,1.069),(.0045,.0075,.0070),(0,24,18)),.003);B.carve(B.T([(0,1.436,1.076,.001,.001),(0,1.424,1.062,.001,.001)],4),.002)
    # ears: long leaves held out to the side
    E0,E1=A([.044,1.548,.758]),A(o.get('ear',(.158,1.612,.742)));sd=(-.20,.45,.95)
    B.tube([(*E0,.013,.014),(*(E0*.72+E1*.28),.026,.012),(*(E0*.42+E1*.58),.030,.010),(*(E0*.15+E1*.85),.016,.007),(*E1,.004,.004)],'ear*',.014,'ear',14,(-.35,.80,.30))
    B.carve(B.T([(*(E0*.80+E1*.20+[-.002,.002,.013]),.012,.008),(*(E0*.55+E1*.45+[-.002,.003,.013]),.023,.010),(*(E0*.25+E1*.75+[-.002,.003,.010]),.016,.007),(*(E1+[-.006,-.002,.007]),.003,.003)],12,(-.35,.80,.30)),.005,'inear')
    B.eye((.0430,1.524,.866),o.get('eye',.0215),(1,.02,.62),(.60,-.56),1.0,.12,1.17)
    # antlers: a beam that goes back, out and up, with tines in front and a crown
    hr=o.get('horns');ends=[]
    if hr:
        for P in hr:B.tube(P,'head',.010,'antler',max(14,6*len(P)));ends.append(P[-1][:3])
        if o.get('burr',1):B.tube([(.024,1.566,.797,.019,.019),(.027,1.578,.791,.019,.019)],'head',.006,'antler',4)
    if o.get('headx'):o['headx'](B)
    if o.get('beard'):B.ball((0,1.415,.955),(.010,.020,.022),'jaw',.02,'jaw')
    HX=B.X;HS=B.Z();fine=[(HX(p),A(r)*HS,j) for p,r,j in(((.02,1.48,.93),(.09,.13,.21),1),((.02,1.445,1.03),(.05,.05,.07),1),((.045,1.524,.866),(.036,.036,.040),2),((.10,1.58,.75),(.09,.07,.05),1))];B.xf=None
    B.ball(tl[0],(.030,.045,.035),'hips',.03,'coat');tr=o.get('tailr',1.);nl=len(tl);B.tube([(*p,(.026-.010*i/(nl-1))*tr,(.022-.008*i/(nl-1))*tr) for i,p in enumerate(tl)],[(i/nt,f'tail{i}') for i in range(nt)],.02,'tail',14)
    B.surface(.0085,fine+[(B.pre.to(p_),r_,i_) for p_,r_,i_ in [((.098,.04,.42),(.06,.09,.07),1),((.097,.04,-.51),(.06,.09,.07),1)]]);say('skin',len(B.v));B.owners(24);v=B.v;n=B.n;vb=B.pre.back(v);x,y,z=vb.T;ax=abs(x);tag=B.tag;h,hd,w_,q,lo,near=frames(B,HF);hx,hy,hz=h.T;chk=hd>.5
    HH=[(0,1.44,1.05,.005,0,.3,-1),(.02,1.47,.98,.007,.2,.2,-1),(0,1.53,.90,.008,0,.5,-1),(.045,1.49,.86,.009,.3,-.2,-1),(0,1.58,.83,.016,0,.4,-1),(.05,1.48,.79,.018,.3,-.7,-.7),(0,1.41,.92,.012,0,-.4,-1),(0,1.42,.82,.030,0,-.8,-.6),(0,1.55,.74,.030,0,-.2,-1),(.06,1.55,.75,.014,1,.5,-.1),(.15,1.61,.74,.012,1,.5,-.1)]
    H=[(0,1.42,.68,.050,0,-.6,-1),(.07,1.36,.72,.060,.2,-1,-.4),(0,1.29,.78,.105,0,-1,-.15),(0,1.14,.72,.130,0,-1,-.15),(.09,1.18,.60,.090,.15,-1,-.5),(0,1.28,.55,.060,0,-.7,-1),(0,1.00,.66,.105,0,-1,-.3),(.11,1.02,.48,.045,.1,-1,-.7),(0,.80,.52,.045,0,-1,-.7),
     (0,1.14,.36,.030,0,-.1,-1),(.13,.95,.33,.018,.05,-.45,-1),(.10,.78,.42,.014,0,-1,-.4),(0,.72,.20,.026,0,-.4,-1),(0,1.12,0,.020,0,-.05,-1),(.14,.92,0,.016,.05,-.4,-1),(0,.74,-.10,.024,0,-.3,-1),(0,1.12,-.35,.018,0,-.05,-1),(.11,.95,-.35,.016,.05,-.5,-1),(0,1.09,-.55,.020,0,-.4,-1),(.09,.90,-.52,.018,0,-1,-.5),(.03,.90,-.60,.030,.2,-1,-.4),(.11,.70,-.38,.013,0,-1,-.3),(.10,.50,-.47,.011,0,-1,-.6),(.10,.30,-.56,.008,0,-1,0),(.10,.10,-.53,.010,0,-1,.2),(.105,.62,.35,.013,0,-1,0),(.10,.45,.37,.010,0,-1,0),(.10,.2,.39,.008,0,-1,0),(.10,.09,.40,.010,0,-1,.2),(0,.93,-.67,.050,0,-1,-.3)]
    if 'neck' in o:   # the hair along another neck: below, above and at the sides of it
        H=[q for q in H if not(q[2]>.45 and q[1]>1.03)]
        for i in(1,2,3,4):
            c_=A(nk[i][:3]);d_=A(nk[min(i+1,4)][:3])-A(nk[i-1][:3]);d_/=np.linalg.norm(d_);u_=A([0,d_[2],-d_[1]]);wx,hy_=nk[i][3:];bk=-d_
            for p_,L_ in((c_-u_*hy_,.105-.012*i),(c_+u_*hy_,.055),(c_+A([wx,0,0]),.070-.008*i)):H.append((*p_,L_,0,bk[1]-.7,bk[2]))
    mn=o.get('mane',1.);H=[(*q[:3],q[3]*(mn if q[3]>=.045 and q[2]>.4 else o.get('fur',1.) if not o.get('wool') or q[1]>.66 else 1.),*q[4:]) for q in H if not(q[2]<-.66)];H+=[(*tl[i],o.get('brush',(.050,.050))[min(1,int(i>=len(tl)*.6))],0,-1,-.2) for i in range(len(tl))];HH=[(*q[:3],q[3]*o.get('hfur',1.),*q[4:]) for q in HH]
    if o.get('beard'):HH+=[(0,1.41,.955,o['beard'],0,-1,-.25)]
    F0=B.v;B.v=vb;ln,fl=flows(B,H,HH,h,w_,HS);B.v=F0;bare=np.isin(tag,['nose','hoof','antler','udder']);inear=(tag=='ear')&((n@A([0,-.05,1.]))>.35)&(hx>.062)
    red,dark,pale,cream,bone=map(col,('#7c4c30','#33231c','#ae8c68','#eadcc2','#a98a62'));wob=np.sin(z*19+y*23)*np.sin(y*13-z*9+ax*25)
    p=type('P',(),dict(v=vb,n=n,x=x,y=y,z=z,ax=ax,h=h,hx=hx,hy=hy,hz=hz,hd=hd,w=w_,chk=chk,tag=tag,inear=inear,wob=wob,near=near,lo=lo,q=q));c=o['paint'](p)
    skin=c*.60;skin[tag=='nose']=col('#1a1517');skin[tag=='hoof']=col(o.get('hoofc','#221b18'));a=tag=='antler';skin[tag=='udder']=col('#c98d7c')
    if o.get('nosec'):skin[tag=='nose']=col(o['nosec'])
    if a.any():
        hc=[col(q) for q in o.get('hornc',('#5a3f28','#e0c79c','#f0e2c4'))];ha=h[a];gr=.5+.5*np.sin(ha@A([90,25,60]))*np.sin(ha@A([20,60,-80]));tp=np.min([np.linalg.norm(ha-A(t),axis=1) for t in ends],0);cc=lerpc(np.tile(hc[0],(a.sum(),1)),hc[1],ss(0,.9,gr)*.7);cc=lerpc(cc,hc[2],ss(o.get('tipl',.08),.0,tp)*.8)
        if o.get('rings'):cc*=(.78+.30*(.5+.5*np.sin(np.linalg.norm(ha-A([.03,1.57,.79]),axis=1)*o['rings'])))[:,None]
        skin[a]=cc
    line=near*ss(.0050,.0016,lo);skin=lerpc(skin,col('#120d0c'),line);skin=lerpc(skin,col('#120d0c'),near*spot(h,[.0405,1.512,.888],[.006,.004,.008]));lips=chk*(hz>.93)*np.exp(-((hy-np.interp(hz,[.90,.98,1.03,1.06],[1.449,1.432,1.427,1.427]))/.0028)**2)*(hx>.004);skin=lerpc(skin,col('#1a1214'),lips*.9);skin[inear]=lerpc(skin[inear],col('#7d5a50'),np.full(inear.sum(),.6))
    ln=ln*np.where(bare,0,1)*(1-near*ss(.006,.002,lo));ok=(ln>.003)&~bare&~inear&~(near&(lo<.0035))&(lips<.35);fm=coat(B,ln,fl,c,skin,ok,.026,60000,30000,chk,1.,o.get('short',{}),o.get('long',{}))
    if o.get('crest'):   # a mane that falls to one side, and a lock over the brow
        mc=np.tile(col(o['crestc']),(len(v),1));P0=A([q[:3] for q in nk])+[[0,q[4]*.9*math.cos(.9),-q[4]*.9*math.sin(.9)] for q in nk];L0=np.concatenate([np.linspace(P0[i],P0[i+1],9) for i in range(4)]);d_=np.linalg.norm((vb[:,None]-L0[None])*[1.4,1,1],axis=2).min(1);m_=(d_<.055)&(ax<.030)&(hd<.7);f_=np.tile([.75,-.75,.05],(len(v),1));B.fur('fur_long_m',np.where(m_,60000,0),np.full(len(v),o['crest']),f_,mc,fm,rad=.0040,gap=.030,lift=.45,clump=.6,n=9,seed=12,rootd=.25,tipl=.25,sway=.25,curl=o.get('crestw',.0),turns=1.2)
        m_=(hd>.5)&(np.linalg.norm(h-[0,1.585,.770],axis=1)<.042);f_=np.tile([.10,-.35,1.],(len(v),1));B.fur('fur_long_f',np.where(m_,60000,0),np.full(len(v),o['crest']*.62),f_,mc,fm,rad=.0036,gap=.026,lift=.35,clump=.6,n=9,seed=13,rootd=.25,tipl=.25,sway=.30)
        T_=tl;rs=np.random.RandomState(5);P=[];nn_=[];K_=520;ph=rs.uniform(0,6.28,K_)
        for i in range(K_):
            lk=i%26;q0=np.random.RandomState(100+lk);a0=T_[min(len(T_)-1,int(q0.uniform(0,.55)*len(T_)))];an=q0.uniform(0,6.28);l=o['crest']*q0.uniform(1.5,2.4);out=A([math.cos(an)*.055,0,math.sin(an)*.050]);j=rs.normal(0,.011,3)
            P.append(B.pre.to(curve([a0+A([math.cos(an),0,math.sin(an)])*.014+j*.5,a0+out*.8+[0,-l*.25,-.04]+j,a0+out*1.1+[0,-l*.65,-.045]+j*.8,a0+out*.6+[0,-l,-.02]+j*.25],9)));nn_.append(np.tile([math.cos(an),.1,math.sin(an)],(9,1)))
        P=A(P);P[:,:,1]=np.maximum(P[:,:,1],.03);sd=rs.uniform(.80,1.12,K_)[:,None,None]*np.linspace(.75,1.15,9)[None,:,None];strands('fur_long_t',P,A(nn_),.0042*np.interp(np.linspace(0,1,9),[0,.3,.7,1],[.6,1,.85,.08])[None]*rs.uniform(.8,1.3,K_)[:,None],np.tile(col(o['crestc']),(K_,9,1))*sd,fm)
    fe=np.tile([1,.35,.1],(len(v),1)).astype(float);fe[:,0]*=np.where(x<0,-1,1);B.fur('fur_ear',np.where(inear&(hx<.11),16000,0),np.full(len(v),.030),fe,np.tile(cream*.9,(len(v),1)),fm,rad=.0011,gap=.012,lift=.25,clump=.7,n=7,seed=9)
    eyeballs(B,o.get('iris','#5a3218'),o.get('pupil',.50),o.get('white','#1c120e'),1.5);return B

def beamed(P,tines):return [P]+tines
RED=[[(.024,1.572,.795,.0150,.0150),(.050,1.640,.760,.0125,.0125),(.108,1.740,.715,.0118,.0118),(.158,1.850,.715,.0112,.0112),(.176,1.955,.745,.0100,.0100),(.166,2.040,.785,.0055,.0055)],[(.030,1.592,.790,.0100,.0100),(.050,1.605,.860,.0080,.0080),(.066,1.650,.925,.0050,.0050)],[(.046,1.635,.765,.0088,.0088),(.082,1.655,.825,.0070,.0070),(.104,1.705,.870,.0050,.0050)],[(.112,1.750,.715,.0088,.0088),(.166,1.775,.765,.0068,.0068),(.196,1.835,.805,.0050,.0050)],[(.166,1.880,.722,.0090,.0090),(.212,1.940,.710,.0070,.0070),(.232,2.010,.720,.0050,.0050)],[(.174,1.930,.738,.0085,.0085),(.186,1.985,.690,.0062,.0062),(.186,2.050,.665,.0050,.0050)]]
ROE=[[(.022,1.572,.800,.0125,.0125),(.036,1.650,.790,.0100,.0100),(.046,1.725,.780,.0085,.0085),(.050,1.790,.775,.0045,.0045)],[(.040,1.680,.787,.0080,.0080),(.050,1.715,.825,.0062,.0062),(.052,1.750,.848,.0045,.0045)],[(.046,1.735,.780,.0075,.0075),(.052,1.765,.745,.0058,.0058),(.054,1.795,.728,.0045,.0045)]]
FALLOW=[[(.024,1.572,.795,.0145,.0145),(.050,1.640,.755,.0120,.0120),(.105,1.730,.700,.0120,.0120),(.140,1.815,.690,.0130,.028),(.158,1.900,.700,.0130,.055),(.160,1.970,.710,.0100,.060),(.156,2.010,.715,.0060,.040)],[(.030,1.592,.790,.0095,.0095),(.048,1.610,.855,.0075,.0075),(.060,1.660,.905,.0048,.0048)],[(.095,1.720,.708,.0085,.0085),(.118,1.755,.765,.0065,.0065),(.130,1.805,.795,.0045,.0045)]]+[[(.158,1.93+.012*i,.655+.030*i,.0080,.0080),(.158,1.985+.012*i,.628+.040*i,.0055,.0055),(.154,2.035+.008*i,.612+.048*i,.0040,.0040)] for i in range(5)]
def plain(base,back,under,legs=None,muzz=None,rump=None,head=None,spots=0,neck=None,mask=None,ears=None,legy=.52):
    """a coat with a darker back, a lighter underside, and what else it is told"""
    def f(p):
        b,k,u=col(base),col(back),col(under);N=len(p.v);c=np.tile(b,(N,1));c=lerpc(c,k,.8*ss(1.03,1.13,p.y+.02*p.wob)*(p.z<.5));c=lerpc(c,u,.85*ss(.88,.76,p.y+.02*p.wob)*(p.z<.40)*(p.z>-.40)*ss(.15,.11,p.ax))
        if neck:c=lerpc(c,col(neck),.8*ss(.36,.52,p.z)*(p.y>.80))
        if spots:
            rs=np.random.RandomState(4);S=np.c_[rs.uniform(.03,.15,90),rs.uniform(.86,1.12,90),rs.uniform(-.55,.42,90)];d=np.min([np.linalg.norm((p.v*[0,1,1]-s*[0,1,1]),axis=1) for s in S],0);c=lerpc(c,col('#efe2c8'),.9*ss(.019,.012,d)*(p.ax>.03))
        if legs:c=lerpc(c,col(legs),.9*ss(legy+.06,legy-.08,p.y+.02*p.wob))
        if rump:c=lerpc(c,col(rump),.92*ss(-.555,-.60,p.z-.10*(p.ax-.04))*ss(.76,.84,p.y)*ss(1.12,1.05,p.y))
        h=col(head or base);H=np.tile(h,(N,1));H=lerpc(H,k,.4*ss(.035,.012,p.hx)*ss(1.47,1.49,p.hy)*(p.hz>.84));H=lerpc(H,u,.8*ss(1.448,1.425,p.hy)*(p.hz>.84))
        if mask:H=lerpc(H,col(mask),.85*np.exp(-((p.hx-.030)/.012)**2)*(p.hz>.86)*(p.hy>1.44)*(p.hy<1.56))
        if muzz:H=lerpc(H,col(muzz),.85*ss(1.0,1.03,p.hz))
        H=lerpc(H,col(ears) if ears else h*.7,(p.tag=='ear')*.7);H=lerpc(H,u*.85,p.inear*.85);return c*(1-p.w)+H*p.w
    return f
def cowpaint(p):
    white,br,pink=map(col,('#efe6d8','#7a4526','#c99a88'));N=len(p.v);s=np.sin(p.z*7.3+1.2+np.sin(p.y*6+p.x*9))*np.sin(p.y*6.1+p.x*7.5+.6)+.35*np.sin(p.z*17+p.x*21)*np.sin(p.y*15);c=np.tile(br,(N,1));c=lerpc(c,white,ss(.18,.26,s));c=lerpc(c,white,ss(.60,.50,p.y+.03*p.wob));c=lerpc(c,white,ss(.80,.74,p.y)*(p.ax<.09));H=np.tile(br*1.02,(N,1));H=lerpc(H,white,ss(.026,.018,p.hx-.02*ss(.93,1.02,p.hz))*(p.hy>1.43));H=lerpc(H,pink,.85*ss(1.02,1.04,p.hz));H=lerpc(H,br*.7,(p.tag=='ear')*.6);H=lerpc(H,pink,.6*p.inear);return c*(1-p.w)+H*p.w
def aurpaint(p):
    d,b,l=map(col,('#241a17','#4a2f22','#b59a78'));N=len(p.v);c=np.tile(d,(N,1));c=lerpc(c,b,.7*ss(.95,.80,p.y+.03*p.wob));c=lerpc(c,l,.85*ss(.022,.010,p.ax)*(p.y>1.02)*(p.n[:,1]>.3)*(p.z<.35));H=np.tile(d,(N,1));H=lerpc(H,l,.95*ss(1.005,1.02,p.hz)*ss(1.06,1.045,p.hz));H=lerpc(H,b,.7*ss(.02,.01,p.hx)*(p.hy>1.55));return c*(1-p.w)+H*p.w
def sheeppaint(p):
    w,d=map(col,('#e6dcc6','#3a302b'));N=len(p.v);c=np.tile(w,(N,1))*(1+.07*p.wob)[:,None];c=lerpc(c,w*.72,.5*ss(.90,.78,p.y));c=lerpc(c,d,ss(.60,.54,p.y));H=np.tile(d,(N,1));H=lerpc(H,w,ss(1.555,1.575,p.hy)*(p.hz<.86));H=lerpc(H,col('#7a5a50'),.6*p.inear);return c*(1-p.w)+H*p.w
Y=lambda *k:((0,.052,.32,.615,.735,.92,1.13,1.6),k)
LOWN=[(0,.985,.44,.105,.175),(0,1.045,.575,.090,.150),(0,1.105,.70,.076,.125),(0,1.165,.815,.066,.100),(0,1.205,.875,.062,.082)]
MIDN=[(0,.995,.44,.095,.165),(0,1.095,.56,.080,.130),(0,1.205,.665,.066,.104),(0,1.310,.755,.058,.084),(0,1.365,.805,.056,.072)]
def horn(*p):return [list(p)]
HORSE=dict(solid=1,pre=Shape(x=1.42,r=1.10),hoof=1.35,neck=[(0,1.00,.44,.100,.180),(0,1.15,.555,.078,.158),(0,1.30,.655,.062,.130),(0,1.42,.735,.052,.104),(0,1.470,.780,.048,.084)],head=1.30,nod=17,hpre=Shape(x=1.22,r=1.12,z=((.80,.95,1.06),(.80,.955,1.085))),ear=(.074,1.672,.745),eye=.0195,mane=.13,fur=.75,hfur=.8,brush=(.03,.03),tail=[(0,1.06,-.60),(0,1.02,-.68),(0,.88,-.735),(0,.72,-.755),(0,.58,-.765)],tails=7,tailn=6,tailr=.9,nosec='#2a2020',iris='#3e2212')
def horsepaint(base,dark,legs=None,muzz=None,blaze=None):
    def f(p):
        b,d=col(base),col(dark);N=len(p.v);c=np.tile(b,(N,1))*(1+.05*p.wob)[:,None];c=lerpc(c,d,.55*ss(1.06,1.14,p.y)*(p.z<.45));c=lerpc(c,d,.45*ss(.84,.74,p.y)*(p.ax<.12))
        if legs:c=lerpc(c,col(legs),.95*ss(.58,.34,p.y+.02*p.wob))
        H=np.tile(b,(N,1))
        if muzz:H=lerpc(H,col(muzz),.9*ss(.985,1.03,p.hz))
        if blaze:H=lerpc(H,col(blaze),.97*ss(.0165,.0115,p.hx+.004*np.sin(p.hz*60))*(p.hy>1.47)*ss(1.05,1.03,p.hz)*(p.n[:,1]>.0)*ss(1.60,1.575,p.hy))
        H=lerpc(H,d,.6*(p.tag=='ear'));H=lerpc(H,d*.8,p.inear*.8);return c*(1-p.w)+H*p.w
    return f
KINDS=dict(red_deer=dict(horns=RED,paint=redpaint),
 roe_deer=dict(pre=Shape(y=Y(0,.05,.31,.585,.70,.86,1.045,1.42),x=.90,r=.88),head=1.0,horns=ROE,mane=.28,ear=(.150,1.645,.742),eye=.0235,brush=(.02,.02),tail=[(0,.985,-.625),(0,.955,-.655),(0,.93,-.668)],paint=plain('#94613a','#7a4c2c','#d9bd94',rump='#f3ead8',muzz='#2c211d',head='#8a6a4c')),
 deer=dict(pre=Shape(y=Y(0,.05,.31,.59,.71,.88,1.08,1.50),x=.95,r=.93),horns=FALLOW,mane=.32,tail=[(0,.985,-.625),(0,.92,-.68),(0,.82,-.70)],brush=(.040,.055),paint=plain('#a5703f','#5f3c26','#e6d3ae',rump='#f0e6d2',spots=1,head='#96704a')),
 elk=dict(pre=Shape(y=Y(0,.055,.34,.655,.785,1.0,1.27,1.78),z=((-.7,.44,.9),(-.72,.48,.96)),x=1.12,r=1.10),hump=1,head=1.12,nod=8,hpre=Shape(z=((.80,.90,1.06),(.80,.93,1.12)),x=1.05,r=1.08),
  horns=[[(.028,1.560,.785,.0160,.0160),(.085,1.585,.765,.0150,.0150),(.150,1.625,.745,.0170,.030),(.215,1.700,.730,.0160,.060),(.262,1.790,.715,.0130,.070),(.285,1.850,.705,.0070,.040)]]+[[(.165+.032*i,1.645+.055*i,.738-.008*i,.0120,.0120),(.158+.035*i,1.655+.052*i,.785-.006*i,.0095,.0095),(.172+.036*i,1.700+.050*i,.830-.012*i,.0065,.0065),(.178+.036*i,1.755+.048*i,.852-.018*i,.0045,.0045)] for i in range(4)]+[[(.250+.015*i,1.790+.022*i,.715-.004*i,.0120,.0120),(.243+.022*i,1.835+.022*i,.750-.034*i,.0092,.0092),(.255+.022*i,1.885+.022*i,.760-.044*i,.0060,.0060),(.262+.022*i,1.930+.022*i,.760-.05*i,.0045,.0045)] for i in range(3)],
  mane=.75,ear=(.150,1.625,.735),fur=1.6,paint=plain('#5a4334','#3a2a22','#6e5644',legs='#a09080',muzz='#7a6655',legy=.60)),
 cow=dict(pre=Shape(y=Y(0,.055,.245,.455,.55,.79,1.09,1.5),z=((-.7,.44,.9),(-.80,.50,.95)),x=1.72,r=1.05),belly=1,brisket=1,udder=1,hoof=1.30,neck=LOWN,nod=12,head=1.42,hpre=Shape(x=1.42,r=1.12,z=((.80,.95,1.06),(.80,.925,1.015))),ear=(.128,1.560,.742),eye=.0205,horns=horn((.026,1.572,.785,.0125,.014),(.058,1.590,.790,.0110,.012),(.086,1.625,.808,.0085,.009),(.090,1.665,.826,.0045,.005)),hornc=('#cdbd9c','#e8dcc0','#4a3d33'),burr=0,tipl=.05,mane=.25,tail=[(0,1.05,-.625),(0,.95,-.685),(0,.75,-.695),(0,.50,-.69),(0,.36,-.69)],tails=7,tailn=1,tailr=.62,brush=(.016,.085),nosec='#a87868',paint=cowpaint),
 aurochs=dict(pre=Shape(y=Y(0,.055,.27,.50,.60,.86,1.24,1.7),z=((-.7,.44,.9),(-.76,.50,.96)),x=1.80,r=1.24),hump=((0,1.02,.27),(.085,.090,.27)),belly=1,brisket=1,hoof=1.4,neck=LOWN,nod=14,head=1.45,hpre=Shape(x=1.42,r=1.12,z=((.80,.95,1.06),(.80,.93,1.025))),ear=(.120,1.555,.742),eye=.0185,horns=horn((.026,1.572,.785,.0150,.017),(.090,1.590,.785,.0150,.0155),(.150,1.625,.815,.0125,.013),(.170,1.690,.875,.0090,.0095),(.140,1.745,.925,.0045,.0048)),hornc=('#d8caa8','#e8dcc0','#2c2320'),burr=0,tipl=.12,mane=.45,fur=1.3,hfur=1.3,tail=[(0,1.05,-.625),(0,.95,-.685),(0,.75,-.695),(0,.50,-.69),(0,.36,-.69)],tails=7,tailr=.62,brush=(.020,.095),paint=aurpaint),
 goat=dict(pre=Shape(y=Y(0,.050,.235,.435,.53,.73,.96,1.3),z=((-.7,.44,.9),(-.60,.42,.86)),x=1.16,r=1.0),belly=1,udder=1,hoof=1.05,neck=MIDN,head=1.10,hpre=Shape(x=1.05,z=((.80,.95,1.06),(.80,.935,1.03))),ear=(.140,1.520,.765),iris='#b88a30',pupil=.35,horns=horn((.020,1.572,.805,.0125,.017),(.030,1.640,.780,.0110,.015),(.046,1.690,.725,.0095,.012),(.066,1.700,.655,.0050,.006)),hornc=('#8f7d63','#b8a585','#6a5a47'),rings=190,burr=0,beard=.085,fur=1.9,mane=.42,tail=[(0,1.02,-.625),(0,1.06,-.670),(0,1.12,-.69)],brush=(.05,.06),paint=plain('#e2d6c0','#cbb898','#efe6d6',mask='#8a6a4c',head='#dccdb2',ears='#a5825c')),
 wild_goat=dict(pre=Shape(y=Y(0,.052,.245,.455,.555,.77,1.02,1.38),z=((-.7,.44,.9),(-.60,.42,.86)),x=1.22,r=1.08),hoof=1.15,neck=MIDN,head=1.08,hpre=Shape(x=1.05,z=((.80,.95,1.06),(.80,.935,1.03))),ear=(.130,1.560,.745),iris='#b88a30',pupil=.35,horns=horn((.022,1.572,.805,.0165,.024),(.036,1.690,.800,.0160,.023),(.062,1.800,.740,.0145,.020),(.092,1.850,.640,.0120,.016),(.118,1.830,.540,.0085,.011),(.128,1.780,.480,.0050,.006)),hornc=('#5f4f3e','#8a765c','#4a3c30'),rings=120,burr=0,beard=.095,fur=1.4,mane=.40,tail=[(0,1.02,-.625),(0,1.04,-.665),(0,1.03,-.70)],brush=(.05,.06),paint=plain('#8d7355','#4a382a','#d8c6a6',legs='#3a2c23',neck='#5a4534',mask='#4a382a',legy=.44)),
 sheep=dict(pre=Shape(y=Y(0,.050,.225,.405,.50,.70,.93,1.25),z=((-.7,.44,.9),(-.62,.42,.84)),x=1.36,r=1.04),belly=1,hoof=1.0,neck=MIDN,nod=8,head=1.12,hpre=Shape(x=1.12,r=1.04,z=((.80,.95,1.06),(.80,.93,1.015))),ear=(.135,1.530,.750),iris='#b08a40',pupil=.4,fur=3.6,mane=.8,hfur=1.0,wool=1,brisket=1,long=dict(curl=.017,turns=1.7,lift=.55,clump=.85,wild=.25,sway=.9,rad=.0034),tail=[(0,1.0,-.625),(0,.92,-.68),(0,.80,-.695)],brush=(.075,.075),paint=sheeppaint),
 horse=dict(HORSE,crest=.21,crestc='#2a1d18',paint=horsepaint('#7a4a2c','#4e2f1e',legs='#2a1d19',muzz='#3a2822',blaze='#efe6d8')),
 unicorn=dict(HORSE,solid=0,x_=1,crest=.26,crestc='#e9dfd0',beard=.075,horns=horn((0,1.578,.852,.0150,.0150),(0,1.680,.905,.0110,.0110),(0,1.790,.962,.0070,.0070),(0,1.890,1.014,.0022,.0022)),hornc=('#d9b56a','#f4e2b0','#fff6dc'),rings=330,burr=0,iris='#4a5f9a',nosec='#b59a94',paint=horsepaint('#f0ece4','#e2dcd2',legs='#f4f0e8',muzz='#d8c6bc')),
 kelpie=dict(HORSE,crest=.30,crestc='#1f4a38',crestw=.010,iris='#b8f0c8',pupil=.25,white='#9adcb0',nosec='#121a1a',short=dict(rad=.0013,lift=.03,clump=.5),paint=horsepaint('#24383a','#14201f',legs='#101a1a',muzz='#0f1717')))
if __name__=='__main__':
    k=sys.argv[-1];o=KINDS[k];B=hoofed(k,o);save(B,k);say('saved');H_=float(B.v[:,1].max());hc=B.eyes[0]['c'];look(B,k,H_*.5,max(H_,1.35)*4.3,(0,float(hc[1])+(.06 if H_<1.6 else .12),float(hc[2])),4.2 if not k in('red_deer','elk','deer') else 5.0);say('drawn')
