import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from quad import *
def wolfpaint(p):
    x,y,z,n,ax,h,hx,hy,hz,hd,w_,chk,tag,inear,v=p.x,p.y,p.z,p.n,p.ax,p.h,p.hx,p.hy,p.hz,p.hd,p.w,p.chk,p.tag,p.inear,p.v
    dark,grey,pale,cream,tan=map(col,('#2f2e32','#77746f','#b5ab9c','#efe6d6','#a07d55'));wob=np.sin(z*23+y*31)*np.sin(y*17-z*11+ax*30)
    c=np.tile(grey,(len(v),1));sad=y-np.interp(z,[-.6,-.3,0,.35,.55,.75],[.80,.80,.80,.815,.90,1.02])+.035*wob;c=lerpc(c,dark,.88*ss(-.05,.06,sad)*(1-hd));c=lerpc(c,tan,.40*ss(-.02,-.08,sad)*(1-hd))
    low=ss(.71,.60,y+.03*wob)*(z>-.62)*(z<.70);c=lerpc(c,pale,low*.80);legs=ss(.58,.42,y)*(z>-.62);c=lerpc(c,cream,legs*.75);c=lerpc(c,tan,.45*ss(.62,.50,y)*ss(.24,.42,y)*(z>-.62)*ss(.085,.115,ax))
    thr=(n[:,1]<.25)*ss(.45,.60,z)*ss(.105,.045,ax)*(1-hd);c=lerpc(c,cream,thr*.9)
    und=ss(1.150,1.100,hy-.10*np.clip(hx-.05,0,1)*(hz<.97))*chk;C2=lerpc(np.tile(grey*.9,(len(v),1)),tan,.35*ss(1.02,1.12,hz));C2=lerpc(C2,dark,.65*ss(1.19,1.24,hy)*ss(.98,.90,hz));C2=lerpc(C2,cream,und*.95)
    C2=lerpc(C2,cream,.85*np.exp(-(((h-[.040,1.208,.972])/[.020,.013,.030])**2).sum(1)));C2=lerpc(C2,cream,.75*np.exp(-(((h-[.085,1.135,.925])/[.03,.028,.045])**2).sum(1)));C2=lerpc(C2,dark,.60*ss(.018,.006,hx)*ss(1.12,1.14,hy)*ss(1.19,.96,hz)*(hz>.96));C2=lerpc(C2,dark,.55*np.exp(-((hy-1.150)/.012)**2-((hz-1.035)/.035)**2)*(hx>.01))
    C2=lerpc(C2,tan*.75,(tag=='ear')*(~inear)*.6);C2=lerpc(C2,dark,(tag=='ear')*(~inear)*ss(1.275,1.32,hy)*.8);C2=lerpc(C2,cream*.8,inear*.8);c=c*(1-w_)+C2*w_
    tz=ss(-.56,-.64,z);c=lerpc(c,grey*.95,.7*tz);c=lerpc(c,dark*.8,tz*ss(.52,.38,y+.02*wob))
    return c
def cathead(B,m,nw,hv=1.):
    """a cat's own skull: round, short in the face, the nose at the very front above two small pads, a small chin. m: how long and heavy the muzzle is (a house cat 1); hv: how broad and deep"""
    B.ball((0,1.170,.895),(.081,.074,.092),'head',.03,'face');B.ball((.050,1.128,.920),(.040,.044,.055),'head',.035,'face');B.ball((.030,1.188,.946),(.030,.015,.028),'head',.022,'face',(0,0,10))
    z=lambda q:.985+(q-.985)*m
    B.tube([(0,1.176,.950,.044,.040),(0,1.156,.990,.030*hv,.030),(0,1.138,z(1.018),.0205*m**.5*hv,.021*hv),(0,1.126,z(1.034),.0150*m**.5*hv,.015*hv)],'head',.022,'muzzle')
    B.ball((.0165*m**.6*hv,1.1075,z(1.016)-.004*(hv-1)),(.0215*m**.6*hv,.0175*m**.4*hv,.0235*m),'head',.010,'muzzle')
    B.tube([(0,1.090,.930,.048,.030),(0,1.0835-.006*(hv-1),.985,.030*hv,.019*hv),(0,1.0845-.010*(hv-1),z(1.012),.0185*m**.5*hv,.0135*hv)],'jaw',.007,'jaw')
    zn=z(1.034)+.0125*m**.5;w=.0125*nw*m**.5;B.ball((0,1.1275,zn),(w,.0062*nw,.0062),'head',.004,'nose');B.ball((0,1.1205,zn),(w*.50,.0070*nw,.0055),'head',.004,'nose')
    B.carve(B.B_((w*.62,1.1245,zn+.0055),(w*.26,.0018,.0040),(0,25,24)),.0015);B.carve(B.T([(0,1.1165,zn+.0050,.0010,.0016),(0,1.0985,zn-.0010,.0010,.0016)],4),.002)
def canine(name,o):
    tl=curve(o['tail'] if 'tail' in o else [(0,.765,-.60),(0,.70,-.685),(0,.585,-.755),(0,.46,-.80),(0,.36,-.83)],7)
    B=Beast(name,[('root','',(0,0,0)),('hips','root',(0,.75,-.42)),('spine','hips',(0,.75,-.02)),('chest','spine',(0,.75,.36))]+side([('f0','chest',(.105,.67,.46)),('f1','f0*',(.112,.475,.365)),('f2','f1*',(.105,.20,.40)),('h0','hips',(.10,.70,-.43)),('h1','h0*',(.112,.475,-.325)),('h2','h1*',(.10,.265,-.555))])+[('neck0','chest',(0,.83,.50)),('neck1','neck0',(0,.93,.66)),('head','neck1',(0,1.02,.80)),('jaw','head',(0,.995,.89))]+side([('ear','head',(.070,1.165,.850))])+[(f'tail{i}','hips' if i==0 else f'tail{i-1}',tuple(tl[i])) for i in range(6)],o.get('pre'),o.get('hpre'))
    # trunk
    B.tube([(0,.80,.56,.050,.105),(0,.755,.45,.098,.165),(0,.722,.22,.128,.188),(0,.738,-.05,.112,.152),(0,.775,-.28,.092,.112),(0,.775,-.47,.090,.115),(0,.745,-.60,.050,.070)],[(0,'chest'),(.42,'spine'),(.68,'hips')],.03,'coat',20)
    B.tube([(0,.79,.46,.100,.160),(0,.875,.60,.102,.148),(0,.955,.72,.100,.132),(0,1.035,.82,.092,.108)],[(0,'chest'),(.18,'neck0'),(.55,'neck1'),(.88,'head')],.05,'coat')
    # front leg: blade, arm, forearm, wrist, paw
    B.ball((.078,.735,.41),(.042,.145,.085),'chest',.05,'coat',(18,0,0));B.ball((.098,.61,.44),(.038,.095,.062),'f0*',.05,'coat',(-20,0,0))
    B.tube([(.104,.66,.46,.046,.060),(.112,.49,.372,.042,.050),(.109,.36,.385,.035,.040),(.106,.215,.402,.029,.031),(.106,.13,.412,.027,.029),(.106,.06,.440,.031,.030)],[(0,'f0*'),(.38,'f1*'),(.74,'f2*')],.03,'leg',18)
    B.ball((.106,.470,.335),(.018,.024,.020),'f1*',.02,'leg');B.ball((.105,.205,.392),(.024,.028,.026),'f1*',.02,'leg')
    # hind leg: thigh, shin, hock, foot
    B.ball((.076,.665,-.43),(.052,.150,.118),'h0*',.05,'coat',(-14,0,0));B.ball((.094,.555,-.375),(.040,.115,.080),'h0*',.04,'coat',(-30,0,0))
    B.tube([(.105,.52,-.355,.046,.066),(.110,.455,-.365,.041,.056),(.106,.36,-.465,.033,.041),(.101,.275,-.550,.026,.031),(.101,.16,-.548,.025,.028),(.102,.062,-.520,.030,.029)],[(0,'h0*'),(.12,'h1*'),(.58,'h2*')],.03,'leg',18)
    B.ball((.100,.285,-.578),(.013,.032,.017),'h2*',.018,'leg',(20,0,0))
    ps=o.get('paw',1.);ck=o.get('claw',1.);paw(B,.106,.470,'f2*',1.2*ps,ck);paw(B,.103,-.495,'h2*',1.1*ps,ck)
    # head
    HC=np.array([0,1.12,.88]);HN=np.array([0,1.045,.845]);B.xf=(HC,1.36*o.get('head',1.),B.pre.to(HN+[0,.004,.004]),o.get('nod',6))
    mz=o.get('cat',0)
    if mz:cathead(B,mz,o.get('nosew',1.),o.get('heavy',1.))
    else:
        B.ball((0,1.170,.900),(.084,.080,.098),'head',.03,'face');B.ball((.050,1.128,.925),(.044,.050,.062),'head',.035,'face')
        B.tube([(0,1.168,.955,.064,.052),(0,1.142,1.015,.051,.046),(0,1.122,1.075,.043,.040),(0,1.110,1.135,.038,.034),(0,1.106,1.160,.030,.026)],'head',.030,'muzzle')
        B.ball((.020,1.093,1.126),(.025,.024,.038),'head',.018,'muzzle');B.ball((.034,1.188,.978),(.030,.017,.026),'head',.022,'face',(0,0,12))
        B.tube([(0,1.082,.930,.052,.032),(0,1.064,1.00,.041,.025),(0,1.058,1.07,.032,.020),(0,1.062,1.128,.023,.016)],'jaw',.009,'jaw')
        B.ball((0,1.119,1.170),(.0225,.0170,.0170),'head',.006,'nose');B.ball((0,1.106,1.168),(.009,.012,.0125),'head',.006,'nose')
        B.carve(B.B_((.0130,1.1165,1.1835),(.0050,.0038,.0085),(0,30,20)),.003);B.carve(B.T([(0,1.101,1.184,.0011,.0011),(0,1.088,1.170,.0011,.0011)],4),.002)
    # ears: a leaf, hollowed from in front
    ear=o.get('ear','up');es=o.get('ears',1.)
    if ear=='drop':   # hanging beside the cheek from a fold
        B.tube([(.050,1.222,.890,.030,.016),(.082,1.228,.905,.034,.013),(.104,1.190,.925,.034,.011),(.108,1.140,.940,.027,.010),(.104,1.100,.945,.010,.008)],'ear*',.016,'ear',14,(-.1,.25,1))
    else:
        E0=A([.056,1.213,.888]);E1=E0+A([.026,.089,.000])*es+([.02,-.02,.0] if ear=='half' else 0);wq=es**.6;B.tube([(*E0,.040*wq,.030),(*(E0*.6+E1*.4+[.004,0,0]),.037*wq,.017),(*(E0*.25+E1*.75),.022*wq,.010),(*(E1+([.012,-.034,.034] if ear=='half' else [0,0,0])),.007,.005)],'ear*',.018,'ear',12,(.93,-.12,.35))
        B.carve(B.T([(*(E0+[.003,.012,.030]),.024*wq,.018),(*(E0*.58+E1*.42+[.007,0,.020]),.026*wq,.016),(*(E0*.25+E1*.75+[.003,0,.013]),.013*wq,.010),(*(E1+[-.001,-.012,.007]),.003,.003)],12,(.93,-.12,.35)),.006,'inear')
    eo=o.get('eye',(.0225,.46,-.46,.30));B.eye((.0412,1.158,.9665) if mz else (.0525,1.163,.986),eo[0],(.40,.02,1) if mz else (.62,.0,1),eo[1:3],.92,eo[3],1.17);HF=B.xf;HS=B.Z();B.xf=None;HX=lambda p:Beast.X(type('q',(),dict(xf=HF,hpre=B.hpre,pre=B.pre))(),p)
    # tail core
    B.tube(A([(*tl[0],.034,.036),(*tl[2],.030,.030),(*tl[4],.026,.026),(*tl[6],.012,.012)])*[1,1,1,o.get('tailr',1.),o.get('tailr',1.)],[(i/6,f'tail{i}') for i in range(6)],.03,'coat',14)
    B.surface(.0085,[(HX(p),A(r)*HS,1) for p,r in(((.02,1.12,1.03),(.11,.13,.23)),((.03,1.12,1.10),(.075,.10,.16)),((.05,1.163,.99),(.045,.04,.045)),((.08,1.28,.89),(.07,.10,.06)))]+[((.106,.03,.48),(.055,.05,.07),1),((.102,.03,-.48),(.055,.05,.07),1)]);say('skin',len(B.v));B.owners(24);v=B.v;n=B.n;ax=abs(v[:,0]);vb=B.pre.back(np.c_[v]);x,y,z=vb.T;ax=abs(x);tag=B.tag
    N_=[b[0] for b in B.bones];hd=B.W[:,[N_.index(q) for q in('head','jaw','earL','earR')]].sum(1);chk=hd>.5;h=B.Xi(HF,np.c_[abs(v[:,0]),v[:,1:]]);h0=h.copy()
    if mz:h[:,2]=np.interp(h[:,2],[.8,.95,.985,.985+.060*mz],[.8,.95,1.01,1.17])   # hair and paint are told of places on a long face
    hx,hy,hz=h.T
    # --- how long the hair is, and which way it lies: (place), length, direction
    ch=o.get('cheeks',1.);HH=[(0,1.10,1.20,.005,0,.3,-1),(.03,1.10,1.10,.009,.2,-.1,-1),(0,1.16,1.03,.010,0,.5,-1),(.05,1.20,.97,.012,.3,.6,-1),(0,1.25,.91,.024,0,.3,-1),(.085,1.13,.93,.060*ch,.95,-.45,-.8),(.090,1.075,.87,.090*ch,.7,-.75,-1),(0,1.03,.98,.022,0,-.3,-1),(0,1.00,.88,.070,0,-.8,-.9),(0,1.20,.82,.060,0,.05,-1),(.060,1.225,.88,.020,.2,1,-.3),(.085,1.30,.89,.011,.25,1,-.05)]
    H=[(0,1.06,.70,.085,0,.05,-1),(.10,.97,.72,.125,.45,-.6,-.9),(0,.83,.74,.135,0,-1,-.45),(0,.98,.56,.105,0,-.1,-1),(.11,.86,.56,.115,.35,-.7,-.9),(0,.70,.64,.115,0,-1,-.4),(0,.60,.50,.080,0,-.9,-.9),
     (0,.94,.38,.090,0,-.05,-1),(.12,.76,.36,.070,.1,-.45,-1),(.11,.60,.42,.042,0,-.8,-.6),(0,.52,.25,.075,0,-.6,-1),(0,.90,.10,.080,0,-.05,-1),(.12,.74,.05,.065,.05,-.45,-1),(0,.60,-.08,.070,0,-.4,-1),(0,.89,-.25,.070,0,-.05,-1),(.10,.77,-.25,.060,.05,-.5,-1),
     (0,.88,-.48,.070,0,-.2,-1),(.11,.70,-.44,.055,.05,-.8,-.8),(.10,.58,-.50,.085,-.1,-.9,-.7),(.11,.52,-.35,.030,0,-1,-.5),(.10,.45,-.42,.030,0,-1,-.7),
     (.11,.50,.40,.022,0,-1,-.2),(.11,.48,.34,.045,0,-1,-.6),(.105,.34,.40,.013,0,-1,-.1),(.105,.20,.40,.010,0,-1,0),(.105,.08,.44,.008,0,-.6,.6),(.105,.03,.48,.007,0,-.3,1),
     (.10,.34,-.48,.018,0,-1,-.6),(.10,.27,-.56,.011,0,-1,.0),(.10,.15,-.55,.010,0,-1,0),(.10,.05,-.50,.008,0,-.4,1),
     (0,.76,-.62,.085,0,-.7,-.8),(0,.60,-.75,.135,0,-1,-.45),(0,.46,-.80,.140,0,-1,-.25),(0,.36,-.83,.095,0,-1,-.1)]
    T_=tl[1:];H=[q for q in H if q[2]>-.61]+[(*T_[i],f_*o.get('brush',1.),0,*g_) for i,f_,g_ in((0,.085,(-.7,-.8)),(2,.135,(-1,-.5)),(4,.140,(-1,-.25)),(5,.095,(-1,-.1)))] if 'tail' in o else H
    F=towards(H,vb,3.2);w_=ss(.25,.85,hd)[:,None];F=F*(1-w_)+towards(HH,h,3.2)*[HS,1,1,1]*w_;fk=o.get('fur',1.);ln=np.where(F[:,0]>.026,F[:,0]*(fk+(1-fk)*(o.get('ruff',fk)==fk)*0),F[:,0]*max(fk,.75));ln=np.where(z<-.60,F[:,0],ln);fl=F[:,1:4].copy();fl[:,0]*=np.where(x<0,-1,1);bare=np.isin(tag,['nose','claw']);e=B.eyes[0];q=np.c_[abs(v[:,0]),v[:,1:]];lo,lr=B.lids(e,q);nearEye=np.linalg.norm(q-e['c'],axis=1)<e['R']*1.9
    inear=(tag=='ear')&(n[:,2]>.15)&(hy>1.222)
    # --- colours
    P_=type('P',(),dict(v=vb,n=n,x=x,y=y,z=z,ax=ax,h=h,hx=hx,hy=hy,hz=hz,hd=hd,w=w_,chk=chk,tag=tag,inear=inear,wob=np.sin(z*23+y*31)*np.sin(y*17-z*11+ax*30)))
    c=o['paint'](P_);cream=col('#efe6d6')
    skin=c*.55;skin[bare]=col(o.get('nose','#1d1a1c'));line=nearEye*(ss(.0040,.0012,lo) if mz else ss(.0065,.0020,lo));skin=lerpc(skin,col('#17110f'),line);corner=nearEye*np.exp(-(((h0-([.0245,1.150,.986] if mz else [.034,1.149,1.004]))/[.007,.004,.009])**2).sum(1));skin=lerpc(skin,col('#17110f'),corner)
    lips=chk*(hz>.99)*np.exp(-((hy-np.interp(hz,[.95,1.02,1.08,1.16],[1.086,1.077,1.076,1.080]))/.0045)**2)*(hx>.008)
    if mz:lips=chk*(h0[:,2]>.985)*np.exp(-((h0[:,1]-np.interp(h0[:,2],[.985,1.005,1.04],[1.0935,1.0945,1.0965]))/.0022)**2)*(tag!='nose')
    skin=lerpc(skin,col('#1a1416'),lips*.95);skin[inear]=lerpc(skin[inear],col('#6e4f47'),np.full(inear.sum(),.8))
    ln=ln*np.where(bare,0,1)*(1-nearEye*ss(.007,.002,lo));B.length=ln;m=mat('skin',rough=.62,vc='Col',spec=.3);fm=mat('fur',rough=.72,vc='Col',spec=.18);B.body(m,skin);say('body')
    ok=(ln>.003)&~inear&~bare&~(nearEye&(lo<.004))&(lips<.35)
    sh=ln<.034
    d=np.where(ok&sh,70000*np.where(chk,1.6,1.),0);B.fur('fur_short',d,np.maximum(ln*1.5,.012),fl,c,fm,rad=.0015,gap=np.clip(ln*.9,.008,.02),lift=.07,clump=.25,n=6,seed=5,rootd=.18,tipl=.18,alone=.6);say('short')
    d=np.where(ok&(ln>.026),34000,0);B.fur('fur_long',d,ln*1.15,fl,c,fm,rad=.0030,gap=np.clip(ln*.36,.014,.036),lift=.24,clump=.70,n=9,seed=7,rootd=.26,tipl=.30,sway=.30);say('long')
    d=np.where(inear&(hy<1.262),16000,0);fe=np.tile([.5,.75,.2],(len(v),1));fe[:,0]*=np.where(x<0,-1,1);B.fur('fur_ear',d,np.full(len(v),.040),fe,np.tile(cream*.85,(len(v),1)),fm,rad=.0011,gap=.012,lift=.25,clump=.7,n=7,seed=9)
    if o.get('tuft'):T1=HX(E1);P=np.array([curve([T1*[g,1,1]+[r1,-.012,r2],T1*[g,1,1]+[g*.006+r1*.7,.030,r2],T1*[g,1,1]+[g*.012,.075,-.008]],9) for g in(-1,1) for r1,r2 in np.random.RandomState(1).normal(0,.0045,(70,2))]);strands('fur_ear2',P,np.tile([0,0,1.],(len(P),9,1)),np.full((len(P),9),.0016)*np.linspace(1,.1,9),np.tile(col('#241c18'),(len(P),9,1)),fm)
    eyeballs(B,o.get('iris','#8f6426'),o.get('pupil',.36),o.get('white','#4a3a30'),1.35,o.get('slit',1.));B.glow=o.get('glow',0);return B
def headpaint(p,base,muz,brow=None,mask=None,ear=None,blaze=0,cheek=None):
    """the head of a dog or fox: base, a light underside, and what else it has"""
    N=len(p.v);h=p.h;c=np.tile(base,(N,1));c=lerpc(c,muz,.95*ss(1.150,1.100,p.hy-.10*np.clip(p.hx-.05,0,1)*(p.hz<.97)));
    if cheek is not None:c=lerpc(c,cheek,.9*spot(h,[.075,1.120,.955],[.035,.035,.05]))
    if mask is not None:c=lerpc(c,mask,.8*ss(1.03,1.10,p.hz))
    if brow is not None:c=lerpc(c,brow,.85*spot(h,[.036,1.205,.985],[.014,.011,.018]))
    if blaze:c=lerpc(c,muz,blaze*ss(.022,.012,p.hx-.012*ss(1.05,1.12,p.hz))*(p.hy>1.12)*(p.hz>.90))
    c=lerpc(c,ear if ear is not None else base*.7,(p.tag=='ear')*(~p.inear)*.9);return lerpc(c,muz*.8,p.inear*.8)
def foxpaint(p):
    red,deep,white,black=map(col,('#a05a30','#70391f','#f0e8da','#231d1c'));c=np.tile(red,(len(p.v),1));c=lerpc(c,deep,.55*ss(.80,.90,p.y+.03*p.wob));c=lerpc(c,white,.92*ss(.10,.05,p.ax)*ss(.46,.60,p.z)*(p.n[:,1]<.2));c=lerpc(c,white*.85,.6*ss(.62,.56,p.y)*(p.z<.4)*(p.z>-.35));c=lerpc(c,black,.95*ss(.42,.30,p.y+.02*p.wob)*(p.z>-.62))
    t=ss(-.56,-.64,p.z);c=lerpc(c,red*.85,t);c=lerpc(c,white,t*ss(-1.08,-1.14,p.z+.02*p.wob)*.95);return c*(1-p.w)+headpaint(p,red*1.02,white,ear=black)*p.w
def tabby(base,dark,light,tailtip,k=1.,spots=0):
    def f(p):
        a,b,l=col(base),col(dark),col(light);c=np.tile(a,(len(p.v),1));w=p.x*0+np.abs(p.ax)
        # stripes that run down the ribs and round the legs, broken here and there
        s=np.sin((p.z+.10*np.sin(p.y*9))*58+.8*np.sin(p.y*21));leg=np.sin(p.y*62+2*p.ax);m=np.where((p.y<.56)&(p.z>-.62),leg,s);br=ss(-.7,.1,np.sin(p.y*17+p.z*13+3*p.ax))
        if spots:m=np.sin(p.z*46+np.sin(p.y*30)*1.2)*np.sin(p.y*50+p.ax*8);br=1
        c=lerpc(c,b,.80*k*ss(.25,.60,m)*br*(1-p.hd));c=lerpc(c,b,.8*ss(.028,.012,p.ax)*(p.y>.78)*(1-p.hd));c=lerpc(c,l,.85*ss(.63,.54,p.y)*(p.y>.5)*(p.z<.45)*(p.z>-.40)*ss(.13,.09,p.ax));c=lerpc(c,l,.85*ss(.10,.05,p.ax)*ss(.46,.58,p.z)*(p.n[:,1]<.2));c=lerpc(c,l,.8*ss(.12,.07,p.y))
        t=ss(-.56,-.64,p.z);c=c*(1-t[:,None])+(lerpc(np.tile(a,(len(p.v),1)),b,.85*ss(.15,.5,np.sin((p.z*1.0-p.y*.8)*42))))*t[:,None];c=lerpc(c,b,t*tailtip(p))
        H=np.tile(a*1.05,(len(p.v),1));H=lerpc(H,b,.85*ss(.35,.65,np.sin(p.hx*190))*ss(1.185,1.215,p.hy)*(p.hz>.86));H=lerpc(H,b,.7*ss(.3,.6,np.sin((p.hy-.5*p.hx)*210))*ss(.055,.075,p.hx)*(p.hz<.97));H=lerpc(H,l,(.50+.18*p.wob)*ss(1.146,1.106,p.hy+.012*p.wob)*ss(.93,1.0,p.hz));H=lerpc(H,b,.55*ss(.75,.95,np.sin(p.hz*330)*np.sin(p.hy*520))*ss(.010,.016,p.hx)*ss(1.02,1.06,p.hz)*(p.hy<1.135)*(p.hy>1.095));H=lerpc(H,b*.7,.8*ss(.0045,.0015,p.hx)*(p.hz>1.06)*(p.hy<1.128)*(p.tag!='nose'));H=lerpc(H,l,.7*spot(p.h,[.030,1.205,.985],[.016,.010,.02]));H=lerpc(H,l,.5*spot(p.h,[.055,1.135,.985],[.02,.012,.03]));H=lerpc(H,b,.6*(p.tag=='ear')*(~p.inear));H=lerpc(H,l*.85,p.inear*.8);return c*(1-p.w)+H*p.w
    return f
def dogpaint(p):
    tan,brown,white=map(col,('#a9743f','#54331f','#efe7da'));c=np.tile(tan*.9,(len(p.v),1));sad=p.y-np.interp(p.z,[-.6,0,.35,.6],[.72,.70,.72,.86])+.03*p.wob;c=lerpc(c,brown,.9*ss(-.02,.05,sad));c=lerpc(c,white,.95*ss(.40,.52,p.z-.10*p.ax)*(p.n[:,1]<.35)*ss(1.0,.9,p.y));c=lerpc(c,white,.92*ss(.36,.28,p.y+.02*p.wob)*(p.z>-.62));t=ss(-.56,-.64,p.z);c=lerpc(c,brown,t*.8);c=lerpc(c,white,t*ss(-.96,-1.02,p.z)*.95);return c*(1-p.w)+headpaint(p,tan,white,brow=tan*1.4,ear=brown,blaze=.95)*p.w
def straypaint(p):
    g,d,l=map(col,('#8a7355','#4d3f33','#c9b796'));c=np.tile(g,(len(p.v),1));c=lerpc(c,d,.6*ss(.80,.90,p.y+.05*p.wob));c=lerpc(c,d,.35*(p.wob>.35));c=lerpc(c,l,.7*ss(.62,.45,p.y));return c*(1-p.w)+headpaint(p,g,l,mask=d,ear=d)*p.w
def blackpaint(p):
    a,b=map(col,('#1d1b20','#35313a'));c=np.tile(a,(len(p.v),1));c=lerpc(c,b,.6*ss(.62,.48,p.y));return c*(1-p.w)+headpaint(p,a*1.1,b,ear=a*.8)*p.w
Y=lambda *k:((0,.06,.27,.48,.68,.80,.95,1.2),k)
CAT=dict(pre=Shape(y=Y(0,.055,.215,.385,.555,.67,.81,1.03),x=.92,r=.90),cat=1.,hpre=Shape(),head=.98,nod=2,ears=1.0,paw=.92,claw=0,eye=(.0190,.60,-.50,.30),pupil=.50,slit=.55,white='#7a8a3a',nose='#6a3c36')
KINDS=dict(wolf=dict(paint=wolfpaint),
 fox=dict(pre=Shape(y=Y(0,.05,.215,.375,.545,.645,.765,.98),x=.84,r=.86),hpre=Shape(z=((.9,1.0,1.1,1.2),(.9,1.0,1.115,1.225)),x=.93,r=.93),head=.86,ears=1.45,fur=.80,paw=.80,eye=(.0215,.50,-.46,.36),iris='#80561f',tail=[(0,.765,-.60),(0,.71,-.72),(0,.63,-.88),(0,.58,-1.04),(0,.60,-1.20)],tailr=1.25,brush=1.25,paint=foxpaint),
 dog=dict(pre=Shape(y=Y(0,.06,.245,.435,.62,.735,.885,1.13),x=1.0,r=.97),hpre=Shape(z=((.9,1.0,1.1,1.2),(.9,.985,1.075,1.165)),r=1.0),head=.98,nod=4,ear='drop',fur=.55,paw=.95,eye=(.0245,.62,-.58,.10),iris='#6a3c1a',pupil=.46,white='#3a261c',tail=[(0,.775,-.60),(0,.80,-.72),(0,.87,-.84),(0,.98,-.93),(0,1.09,-.96)],tailr=.75,brush=.85,paint=dogpaint),
 stray_dog=dict(pre=Shape(y=Y(0,.06,.265,.47,.67,.775,.905,1.13),x=.84,r=.84),hpre=Shape(r=.94,x=.95),head=.92,ear='half',ears=1.1,fur=.30,paw=.95,eye=(.0235,.52,-.55,.0),iris='#7a4a20',pupil=.44,white='#4a382c',tail=[(0,.765,-.60),(0,.69,-.67),(0,.56,-.71),(0,.44,-.70),(0,.34,-.66)],tailr=.55,brush=.35,paint=straypaint),
 cat=dict(**CAT,paint=tabby('#a07a55','#46301f','#efe4d2',lambda p:0*p.y),iris='#717a34',fur=.42,tail=[(0,.755,-.60),(0,.72,-.72),(0,.68,-.88),(0,.74,-1.05),(0,.88,-1.12)],tailr=.62,brush=.32),
 wildcat=dict(**{**CAT,'head':1.04},paint=tabby('#8a7558','#2e251e','#d9c9ae',lambda p:ss(-1.0,-1.05,p.z)),iris='#7d8038',fur=.75,tail=[(0,.755,-.60),(0,.69,-.70),(0,.58,-.82),(0,.50,-.97),(0,.50,-1.10)],tailr=1.05,brush=.62),
 lynx=dict(**{**CAT,'cat':1.15,'nosew':1.15,'head':1.02,'ears':1.15,'pre':Shape(y=Y(0,.065,.275,.485,.665,.785,.935,1.17),x=1.0,r=1.02),'paw':1.15},paint=tabby('#a88358','#4a3626','#efe5d3',lambda p:ss(-.66,-.70,p.z),.75,1),iris='#8c7434',fur=.95,tuft=1,tail=[(0,.765,-.60),(0,.75,-.64),(0,.72,-.68),(0,.69,-.72),(0,.66,-.75)],tailr=1.0,brush=.5),
 black_dog=dict(pre=Shape(y=Y(0,.06,.27,.48,.685,.81,.975,1.25),x=1.14,r=1.08),hpre=Shape(z=((.9,1.0,1.1,1.2),(.9,.99,1.08,1.17)),x=1.08,r=1.05),head=1.02,ears=1.05,fur=1.0,paw=1.12,eye=(.0225,.40,-.46,.42),iris='#ff3a12',pupil=.16,white='#ff5a20',glow=1,paint=blackpaint))
if __name__=='__main__':
    for k in sys.argv[-1].split(','):
        for q in list(bpy.data.objects):bpy.data.objects.remove(q)
        o=KINDS[k];B=canine(k,o);save(B,k);say('saved',k);look(B,k,.70,6.2,(0,1.03,.95),3.1);say('drawn',k);bpy.ops.wm.read_factory_settings(use_empty=True) if 0 else None
