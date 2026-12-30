"""the wolf by itself, measured from a side photo of a standing grey wolf and a mounted skeleton (shoulder .92 high).
b.sh wolf.py grey   : the shape alone, in plain clay"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from quad import *
def wolf():
    tl=curve([(0,.815,-.405),(0,.735,-.470),(0,.600,-.515),(0,.455,-.530),(0,.335,-.520)],7)
    B=Beast('wolf',[('root','',(0,0,0)),('hips','root',(0,.79,-.30)),('spine','hips',(0,.79,-.02)),('chest','spine',(0,.79,.28))]+side([('f0','chest',(.092,.665,.475)),('f1','f0*',(.104,.495,.375)),('f2','f1*',(.104,.170,.405)),('h0','hips',(.085,.735,-.300)),('h1','h0*',(.106,.510,-.235)),('h2','h1*',(.100,.285,-.525))])+[('neck0','chest',(0,.86,.44)),('neck1','neck0',(0,.945,.58)),('head','neck1',(0,1.02,.715)),('jaw','head',(0,.985,.80))]+side([('ear','head',(.045,1.085,.765))])+[(f'tail{i}','hips' if i==0 else f'tail{i-1}',tuple(tl[i])) for i in range(6)])
    # trunk: a deep narrow chest, level back, the belly drawn up before the thighs
    B.tube([(0,.765,.525,.060,.100),(0,.750,.455,.098,.160),(0,.735,.34,.122,.196),(0,.720,.18,.130,.198),(0,.735,.01,.120,.176),(0,.768,-.14,.104,.144),(0,.790,-.27,.098,.126),(0,.780,-.37,.080,.108),(0,.765,-.425,.045,.065)],[(0,'chest'),(.42,'spine'),(.66,'hips')],.03,'coat',64)
    B.ball((0,.675,.500),(.070,.110,.075),'chest',.07,'coat',(25,0,0))   # breastbone and the hair on it
    B.tube([(0,.815,.36,.096,.145),(0,.862,.49,.112,.162),(0,.935,.61,.112,.150),(0,1.000,.70,.094,.118)],[(0,'chest'),(.20,'neck0'),(.58,'neck1'),(.93,'head')],.06,'coat',48)
    # shoulder blade leans back, the arm comes forward to the point of the shoulder and back to the elbow
    B.ball((.078,.775,.375),(.044,.165,.078),'chest',.04,'coat',(-27,0,6));B.ball((.092,.590,.420),(.040,.110,.062),'f0*',.04,'coat',(32,0,0));B.ball((.092,.545,.350),(.032,.070,.050),'f0*',.04,'coat',(-15,0,0))
    B.tube([(.102,.545,.385,.043,.058),(.105,.455,.392,.038,.049),(.105,.340,.398,.031,.037),(.104,.225,.402,.0275,.031),(.104,.170,.407,.0305,.034),(.104,.115,.414,.027,.029),(.104,.060,.436,.031,.031)],[(0,'f0*'),(.16,'f1*'),(.72,'f2*')],.025,'leg',22)
    B.ball((.103,.505,.338),(.016,.026,.018),'f1*',.022,'leg');B.ball((.104,.150,.380),(.012,.014,.011),'f2*',.014,'leg')
    # thigh, knee, shin, point of the hock, foot
    B.ball((.072,.700,-.305),(.060,.165,.125),'h0*',.05,'coat',(12,0,0));B.ball((.092,.590,-.245),(.043,.115,.088),'h0*',.045,'coat',(28,0,0));B.ball((.080,.590,-.355),(.042,.115,.060),'h0*',.05,'coat',(12,0,0))
    B.tube([(.104,.535,-.255,.044,.074),(.107,.460,-.325,.039,.060),(.104,.375,-.425,.031,.041),(.101,.300,-.500,.0255,.031),(.100,.235,-.518,.025,.030),(.100,.150,-.512,.0245,.0275),(.101,.065,-.488,.030,.029)],[(0,'h0*'),(.10,'h1*'),(.54,'h2*')],.028,'leg',22)
    B.ball((.100,.305,-.538),(.012,.030,.014),'h2*',.016,'leg',(18,0,0))
    paw(B,.106,.465,'f2*',1.30,.9);paw(B,.103,-.458,'h2*',1.14,.9)
    # head, in lengths of its own: 0 lies between the eyes, forward is +z, tipped a little down
    HF=(A([0,0,0.]),1.,A([0,1.025,.800]),13);B.xf=HF
    B.ball((0,.022,-.045),(.066,.056,.084),'head',.03,'face');B.ball((.047,-.022,-.022),(.034,.043,.056),'head',.03,'face')
    B.tube([(0,.020,.010,.050,.044),(0,.004,.050,.043,.043),(0,-.011,.092,.0345,.0370),(0,-.0185,.132,.0300,.0320),(0,-.0235,.166,.0255,.0270),(0,-.026,.178,.020,.020)],'head',.022,'muzzle',18)
    B.ball((.0135,-.0425,.146),(.0165,.0165,.034),'head',.014,'muzzle');B.ball((.027,.031,.030),(.022,.012,.021),'head',.018,'face',(0,0,12))
    B.tube([(0,-.050,-.020,.044,.030),(0,-.0555,.045,.0315,.0195),(0,-.0580,.105,.0245,.0150),(0,-.0560,.154,.0175,.0120)],'jaw',.0035,'jaw')
    B.ball((0,-.0175,.1850),(.0175,.0118,.0110),'head',.005,'nose');B.ball((0,-.0300,.1840),(.0070,.0095,.0085),'head',.005,'nose')
    B.carve(B.B_((.0108,-.0195,.1925),(.0030,.0024,.0070),(0,38,25)),.002);B.carve(B.T([(0,-.0320,.1935,.0009,.0009),(0,-.0400,.1885,.0009,.0009)],4),.0015)
    # ears: short, thick, rounded at the tip
    E0=A([.040,.060,-.052]);E1=E0+[.021,.071,-.004];B.tube([(*E0,.033,.026),(*(E0*.6+E1*.4+[.003,0,0]),.031,.015),(*(E0*.22+E1*.78),.0225,.0105),(*E1,.0085,.0065)],'ear*',.018,'ear',14,(.90,-.12,.45))
    B.carve(B.T([(*(E0+[.004,.014,.028]),.020,.017),(*(E0*.58+E1*.42+[.007,0,.018]),.0220,.0145),(*(E0*.30+E1*.70+[.004,0,.013]),.0135,.0088),(*(E0*.12+E1*.88+[.002,0,.009]),.003,.003)],12,(.90,-.12,.45)),.005,'inear')
    # winter cheeks: the hair stands out behind the jaw and runs into the neck
    B.ball((.066,-.040,-.085),(.042,.078,.055),'head',.05,'coat',(-20,0,10));B.ball((0,-.100,-.075),(.065,.055,.080),'head',.06,'coat');B.ball((0,.880,.570),(.095,.120,.110),'neck1',.06,'coat') if 0 else None
    B.eye((.0385,.0135,.0450),.0150,(.52,.0,1),(.36,-.40),.80,.42,1.18);B.xf=None;HX=lambda p:Beast.X(type('q',(),dict(xf=HF,hpre=B.hpre,pre=B.pre))(),p)
    r=[.034,.044,.056,.063,.062,.048,.014];B.tube([(*p,q*.92,q) for p,q in zip(tl,r)],[(i/6,f'tail{i}') for i in range(6)],.045,'coat',18)
    B.surface(.0080,[(HX(p),A(r),k) for p,r,k in(((.02,-.02,.10),(.07,.075,.14),2),((.0385,.0135,.045),(.028,.026,.030),3),((.05,.10,-.05),(.05,.080,.05),2),((.012,-.024,.180),(.030,.030,.030),1))]+[((.106,.03,.47),(.06,.05,.08),1),((.103,.03,-.45),(.055,.05,.075),1)]);say('skin',len(B.v));B.owners(24);B.HF=HF;return B
def old(v):
    """where a point of this wolf lay on the first one, whose directions and colours of hair are known"""
    I=np.interp;y,z=v[:,1],v[:,2];return np.c_[v[:,0]*1.08,I(y,[-1,0,.17,.50,.79,.86,.945,1.02,2],[-1,0,.20,.475,.75,.83,.93,1.02,2]),I(z,[-.60,-.53,-.42,-.30,-.02,.28,.475,.58,.715,1.0],[-.90,-.83,-.60,-.42,-.02,.36,.50,.66,.80,1.1])]
def pelt_(B,quick=False):
    """an old pack leader's winter coat: short on face and legs, layered on neck, back, belly and tail; grey muzzle, one torn ear"""
    import canine
    # the torn ear: a bite out of the outer edge, healed bare
    v=B.v;nt=A([.112,1.170,.735])
    v0=v.copy();ERN=[b[0] for b in B.bones].index('earR');er=B.W[:,ERN]>.5;ct=v[er].mean(0);top=v[er][:,1].max();out=er&(v[:,0]>ct[0]);yn=top-.030;w=np.exp(-((v[:,1]-yn)/.0085)**2)*er*ss(ct[0]-.002,ct[0]+.012,v[:,0]);v[:,0]-=w*.015;torn=w>.25
    n=B.n;vb=old(v);TL=B.W[:,[i for i,b in enumerate(B.bones) if b[0].startswith('tail')]].sum(1)>.5;vb[:,2]=np.where(~TL,np.maximum(vb[:,2],-.57),vb[:,2]);ax=abs(vb[:,0]);x,y,z=vb.T;tag=B.tag;h,hd,w_,q,lo,near=frames(B,B.HF);N_=[b[0] for b in B.bones];chk=hd>.5
    I=np.interp;h0=h.copy();h=np.c_[h[:,0]*1.36,I(h[:,1],[-.2,-.075,-.058,-.0425,-.0175,.0135,.06,.131],[.90,1.04,1.058,1.093,1.119,1.163,1.213,1.302]),I(h[:,2],[-.25,-.10,-.052,.045,.185],[.62,.82,.888,.986,1.170])];hx,hy,hz=h.T
    HH=[(0,1.10,1.20,.005,0,.3,-1),(.03,1.10,1.10,.008,.2,-.1,-1),(0,1.16,1.03,.009,0,.5,-1),(.05,1.20,.97,.011,.3,.6,-1),(0,1.25,.91,.022,0,.3,-1),(.085,1.13,.93,.046,.80,-.45,-1),(.090,1.075,.87,.075,.6,-.75,-1),(0,1.03,.98,.018,0,-.3,-1),(0,1.00,.88,.060,0,-.8,-.9),(0,1.20,.82,.052,0,.05,-1),(.060,1.225,.88,.011,.2,1,-.3),(.085,1.30,.89,.0055,.25,1,-.05),(.075,1.26,.86,.0065,.2,1,-.2)]
    H=[(0,1.06,.70,.070,0,.05,-1),(.10,.97,.72,.095,.30,-.6,-1),(0,.83,.74,.105,0,-1,-.45),(0,.98,.56,.090,0,-.1,-1),(.11,.86,.56,.090,.2,-.7,-1),(0,.70,.64,.090,0,-1,-.4),(0,.60,.50,.065,0,-.9,-.9),(0,.94,.38,.080,0,-.05,-1),(.12,.76,.36,.055,.05,-.45,-1),(.11,.60,.42,.036,0,-.8,-.6),(0,.52,.25,.060,0,-.6,-1),(0,.90,.10,.068,0,-.05,-1),(.12,.74,.05,.052,.0,-.45,-1),(0,.60,-.08,.058,0,-.4,-1),(0,.89,-.25,.060,0,-.05,-1),(.10,.77,-.25,.050,.0,-.5,-1),
     (0,.88,-.48,.060,0,-.2,-1),(.11,.70,-.44,.046,.0,-.8,-.8),(.10,.58,-.50,.065,-.1,-.9,-.7),(.11,.52,-.35,.026,0,-1,-.5),(.10,.45,-.42,.024,0,-1,-.7),(.11,.50,.40,.018,0,-1,-.2),(.11,.48,.34,.034,0,-1,-.6),(.105,.34,.40,.0115,0,-1,-.1),(.105,.20,.40,.009,0,-1,0),(.105,.08,.44,.008,0,-.6,.6),(.105,.03,.48,.007,0,-.3,1),(.10,.34,-.48,.016,0,-1,-.6),(.10,.27,-.56,.010,0,-1,0),(.10,.15,-.55,.009,0,-1,0),(.10,.05,-.50,.008,0,-.4,1),(0,.76,-.62,.065,0,-.7,-.8),(0,.60,-.75,.095,0,-1,-.45),(0,.46,-.80,.100,0,-1,-.25),(0,.36,-.83,.075,0,-1,-.1)]
    F=towards(H,vb,3.2)*(1-w_)+towards(HH,h,3.2)*[.80,1,1,1]*w_;ln=F[:,0];fl=F[:,1:4].copy();fl[:,0]*=np.where(x<0,-1,1);bare=np.isin(tag,['nose','claw'])
    E0=A([.040,.060,-.052]);inear=(tag=='ear')&(n[:,2]>.15)&(h0[:,1]>.066)
    P_=type('P',(),dict(v=vb,n=n,x=x,y=y,z=z,ax=ax,h=h,hx=hx,hy=hy,hz=hz,hd=hd,w=w_,chk=chk,tag=tag,inear=inear,wob=np.sin(z*23+y*31)*np.sin(y*17-z*11+ax*30)));c=canine.wolfpaint(P_)
    white=col('#d8d2c8');c=lerpc(c,white,.40*w_[:,0]*ss(1.03,1.12,hz)*(tag!='nose'));c=lerpc(c,white,.45*w_[:,0]*np.exp(-(((h-[.040,1.200,.975])/[.030,.018,.035])**2).sum(1)))   # an old muzzle, grey over the eyes
    # legs the colour of dry grass, darker down the front, so that they do not shine white in the sun
    leg=(1-w_[:,0])*ss(.62,.42,y)*(~TL);c=lerpc(c,col('#8a7257'),.62*leg);c=lerpc(c,col('#4c4138'),.45*leg*ss(.1,.7,n[:,2])*ss(.10,.22,y));c=c*(1-.14*(1-w_[:,0]))[:,None]
    # lips: where the upper and the lower jaw meet
    lipm=chk&np.isin(tag,['jaw','muzzle'])&(h0[:,2]>.035)&(tag!='nose');E=np.concatenate([B.f[:,[i,(i+1)%4]] for i in range(4)]);E=E[(tag[E[:,0]]=='jaw')!=(tag[E[:,1]]=='jaw')];l=np.zeros(len(v));l[E.ravel()]=1;l*=lipm;EA=np.concatenate([B.f[:,[i,(i+1)%4]] for i in range(4)]);dg=np.bincount(EA.ravel(),minlength=len(v))
    for _ in range(3):l=np.maximum(l,.9*np.minimum(1,2.2*(np.bincount(EA[:,0],l[EA[:,1]],len(v))+np.bincount(EA[:,1],l[EA[:,0]],len(v)))/dg)*lipm)
    skin=c*.55;skin[bare]=col('#1d1a1c');line=near*ss(.0042,.0014,lo);skin=lerpc(skin,col('#15100e'),line);skin=lerpc(skin,col('#15100e'),near*np.exp(-(((h0-[.0245,.0075,.0545])/[.0055,.0030,.0070])**2).sum(1)));skin=lerpc(skin,col('#1a1416'),l*.95);skin[inear]=lerpc(skin[inear],col('#6e4f47'),np.full(inear.sum(),.8));skin[torn]=col('#5a4038')
    nn_=np.min(np.linalg.norm(h0[:,None]-A([[.0,-.0175,.190],[.012,-.0175,.188],[.0,-.030,.188]])[None],axis=2),1);ln=ln*(.40+.60*ss(.010,.032,nn_));ln=ln*np.where(bare|torn,0,1)*(1-near*ss(.0050,.0015,lo));B.length=ln;m=mat('skin',rough=.62,vc='Col',spec=.3);fm=mat('fur',rough=.70,vc='Col',spec=.20);B.body(m,skin);ok=(ln>.0014)&~inear&~bare&~torn&~(near&(lo<.0030))&(l<.35);sh=ln<.030
    B.fur('fur_short',np.where(ok&sh,np.where(chk,330000,130000),0)*(.6 if quick else 1),np.maximum(ln*1.5,.0085),fl,c,fm,rad=.00070,gap=np.clip(ln*.9,.006,.018),lift=.07,clump=.22,n=6,seed=5,rootd=.18,tipl=.16,alone=.6);say('short')
    B.fur('fur_long',np.where(ok&(ln>.024),110000,0)*(.6 if quick else 1),ln*1.12,fl,c,fm,rad=.00115,gap=np.clip(ln*.34,.012,.028),lift=.17,clump=.62,n=9,seed=7,rootd=.30,tipl=.30,sway=.24);say('long')
    # long dark guard hairs along the back, few and fine
    B.fur('fur_long_g',np.where(ok&(ln>.05)&(n[:,1]>.1),5200,0),ln*1.40,fl,c*.55,fm,rad=.0009,gap=.02,lift=.20,clump=.35,n=9,seed=11,rootd=.1,tipl=.05,sway=.2,alone=.7)
    fe=np.tile([.5,.75,.2],(len(v),1));fe[:,0]*=np.where(x<0,-1,1);B.fur('fur_ear',np.where(inear&~torn,170000,0),np.full(len(v),.012),fe,np.tile(col('#cfc4b2')*.85,(len(v),1)),fm,rad=.0005,gap=.007,lift=.12,clump=.7,n=7,seed=9)
    eyeballs(B,'#b5802f',.30,'#3a2a20',1.45);return B
if __name__=='__main__' and sys.argv[-1]=='save':
    B=pelt_(wolf(),True);save(B,'wolf');say('saved',sum(len(o.data.vertices) for o in bpy.data.objects if o.type=='MESH'));sys.exit()
if __name__=='__main__' and sys.argv[-1].startswith('coat'):
    from robin import close
    B=pelt_(wolf(),sys.argv[-1]=='coatq');close('wolf',B,((-32,1.02,1.75,110,.84,0),(0,1.02,1.75,110,.84,0)) if sys.argv[-1]=='coatq' else ((-90,.62,5.4,85,0,0),(-40,.62,5.4,85,0,0),(-32,1.02,1.75,110,.84,0),(0,1.02,1.75,110,.84,0)),1.1,(0,.9,1.2));sys.exit()
if __name__=='__main__':
    from neutral import *
    FULL=sys.argv[-1]=='full';B=wolf();B.body(mat('clay',CLAY,.62,spec=.35),np.zeros((len(B.v),3))+.36);eyeballs(B,'#8a6224',.34,'#2a201a',1.35);np.savez(OUT+'wolf_grey.npz',v=B.v,f=B.f);neutral(1.1,24 if FULL else 8,(0,.9,1.2));N=[]
    for i,(a,z,d,l,c) in enumerate(((-90,.62,5.4,85,0),(-40,.62,5.4,85,0),(-150,.62,5.4,85,0),(-30,1.0,2.1,110,.82),(-90,1.0,2.1,110,.82),(0,1.0,2.1,110,.82))):
        if not FULL and i in(1,2,4):continue
        turn(a);e=bpy.data.objects['TURN'];r=math.radians(a);e.location=(-math.sin(r)*c,math.cos(r)*c,0);n=f'g_wolf_{i}.png';shot(n,0,z,d,l,760,600);N.append(n)
    tile('g_wolf.jpg',N,3);say('drawn')
