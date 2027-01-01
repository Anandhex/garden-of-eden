"""the wolf by itself, measured from a side photo of a standing grey wolf and a mounted skeleton (shoulder .92 high).
b.sh wolf.py grey   : the shape alone, in plain clay"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from quad import *
def foot(B,x0,z,b,s=1.):
    """a wolf's foot: four short arched toes pressed together, the two in the middle ahead, flat pads and a three-lobed main pad under them, blunt claws"""
    B.ball((x0,.040*s,z-.014*s),(.0305*s,.024*s,.040*s),b,.018*s,'paw')
    for dx,dz,rx in((0,-.004,.0165),(-.0155,-.018,.0115),(.0155,-.018,.0115)):B.ball((x0+dx*s,.0100*s,z+dz*s),(rx*s,.0100*s,.0150*s),b,.012*s,'pad')
    for dx,dz,o in((-.0250,.008,-1),(-.0090,.025,-.3),(.0090,.025,.3),(.0250,.008,1)):
        X=lambda f:x0+(dx+o*.0012*f)*s
        B.tube([(X(-.6),.044*s,z+(dz-.018)*s,.0115*s,.0140*s),(X(0),.0415*s,z+(dz+.004)*s,.0122*s,.0140*s),(X(.6),.031*s,z+(dz+.020)*s,.0118*s,.0130*s),(X(1),.0190*s,z+(dz+.029)*s,.0100*s,.0105*s)],b,.0105*s,'paw',14)
        B.ball((X(.8),.0085*s,z+(dz+.019)*s),(.0098*s,.0085*s,.0135*s),b,.0080*s,'pad')
        B.tube([(X(1),.0225*s,z+(dz+.022)*s,.0060*s,.0072*s),(X(1),.0165*s,z+(dz+.0385)*s,.0044*s,.0054*s),(X(1),.0100*s,z+(dz+.0435)*s,.0028*s,.0032*s)],b,.0055*s,'claw',8)
def whole(B,least=.02):
    """only the one skin: loose crumbs, such as those shut inside the mouth, are left out"""
    f=B.f;l=np.arange(len(B.v));E=np.concatenate([f[:,[i,(i+1)%4]] for i in range(4)])
    while 1:
        o=l.copy();m=np.minimum(l[E[:,0]],l[E[:,1]]);np.minimum.at(l,E[:,0],m);np.minimum.at(l,E[:,1],m);l=l[l]
        if (o==l).all():break
    u,c=np.unique(l,return_counts=True);good=np.isin(l,u[c>least*len(l)]);ix=np.cumsum(good)-1;say('pieces',len(u),sorted(c.tolist())[-4:]);n_=len(B.v)
    for k,q in list(vars(B).items()):
        if isinstance(q,np.ndarray) and len(q)==n_ and k!='f':setattr(B,k,q[good])
    B.f=ix[f[good[f].all(1)]]
SIZE=.876   # one very large male, 84 cm at the bare shoulder; everything above is drawn before this
def sized(B,k):
    B.v=B.v*k;B.bones=[(b[0],b[1],tuple(A(b[2],float)*k),*b[3:]) for b in B.bones];h=B.HF;B.HF=(h[0]*k,h[1]*k,h[2]*k,h[3])
    for e in B.eyes:e['c']=e['c']*k;e['R']=e['R']*k
    f0,g0=B.field,B.grad;B.field=lambda q,*o:f0(A(q)/k,*o)*k;B.grad=lambda q,*o:g0(A(q)/k,*o)   # hair is kept off the skin of this size, not of the size he was drawn at
    return B
def holes(B,HF):
    """nostrils like commas and the groove below the nose, pressed into the finished skin: too narrow for the net it is drawn from"""
    v=B.v;h=B.Xi(HF,v);x=abs(h[:,0]);front=h[:,2]>.170
    def far(P):
        q=np.c_[x,h[:,1],h[:,2]*.35];P=A(P)*[1,1,.35];d=np.full(len(v),9.)
        for a,b in zip(P[:-1],P[1:]):t=np.clip(((q-a)@(b-a))/((b-a)@(b-a)),0,1);d=np.minimum(d,np.linalg.norm(q-a-t[:,None]*(b-a),axis=1))
        return d
    hole=ss(.0044,.0024,np.hypot((x-.0088)/1.0,(h[:,1]+.0020)/.92))*front;tail_=ss(.0026,.0010,far([(.0105,-.0040,.190),(.0150,-.0066,.186),(.0190,-.0080,.178)]))*(h[:,2]>.166);gr=ss(.0017,.0004,x)*ss(.004,-.004,h[:,1])*ss(-.036,-.030,h[:,1])*(h[:,2]>.165)
    back=A([0,-math.sin(math.radians(HF[3])),-math.cos(math.radians(HF[3]))]);back=back*[1,-1,1] if 0 else back;w=np.maximum(hole*.0085,np.maximum(tail_*.0032,gr*.0018));B.v=v+(-B.n*.35+(np.array([[0,0,-1.]])*.9))*w[:,None];B.hole=np.maximum(hole,tail_*.7)
def wolf():
    tl=curve([(0,.815,-.405),(0,.735,-.470),(0,.600,-.515),(0,.455,-.530),(0,.335,-.520)],7)
    B=Beast('wolf',[('root','',(0,0,0)),('hips','root',(0,.79,-.30)),('spine','hips',(0,.79,-.02)),('chest','spine',(0,.79,.28))]+side([('f0','chest',(.092,.665,.475)),('f1','f0*',(.104,.495,.375)),('f2','f1*',(.104,.170,.405)),('h0','hips',(.085,.735,-.300)),('h1','h0*',(.106,.510,-.235)),('h2','h1*',(.100,.245,-.520))])+[('neck0','chest',(0,.86,.44)),('neck1','neck0',(0,.945,.58)),('head','neck1',(0,1.02,.715)),('jaw','head',(0,.985,.80))]+side([('ear','head',(.045,1.085,.765))])+[(f'tail{i}','hips' if i==0 else f'tail{i-1}',tuple(tl[i])) for i in range(6)])
    # trunk: a deep narrow chest, level back, the belly drawn up before the thighs
    B.tube([(0,.765,.520,.058,.098),(0,.750,.455,.092,.156),(0,.735,.34,.116,.194),(0,.722,.18,.122,.194),(0,.738,.01,.114,.170),(0,.770,-.14,.098,.138),(0,.790,-.27,.094,.122),(0,.780,-.37,.078,.106),(0,.765,-.425,.045,.065)],[(0,'chest'),(.42,'spine'),(.66,'hips')],.03,'coat',64)
    B.ball((.022,.862,.330),(.036,.082,.085),'chest',.060,'coat',(-20,0,0))   # tops of the shoulder blades: the highest place of the back, with a dip before and behind
    B.ball((0,.680,.505),(.056,.100,.062),'chest',.06,'coat',(25,0,0))   # breastbone
    B.tube([(0,.806,.36,.088,.122),(0,.862,.49,.088,.128),(0,.938,.60,.082,.122),(0,1.000,.675,.072,.100),(0,1.022,.72,.062,.082)],[(0,'chest'),(.18,'neck0'),(.52,'neck1'),(.84,'head')],.06,'coat',48)
    B.tube([(.050,.965,.665,.026,.034),(.064,.880,.545,.028,.040),(.076,.770,.470,.026,.034)],[(0,'neck1'),(.4,'neck0'),(.8,'chest')],.05,'coat')   # the long muscle from behind the ear to the arm
    # shoulder blade leans back, the arm comes forward to the point of the shoulder and back to the elbow
    B.ball((.076,.785,.365),(.040,.160,.070),'chest',.035,'coat',(-27,0,6));B.ball((.090,.645,.448),(.032,.060,.040),'f0*',.055,'coat');B.ball((.094,.590,.420),(.036,.095,.050),'f0*',.035,'coat',(32,0,0));B.ball((.094,.575,.345),(.030,.082,.046),'f0*',.035,'coat',(-22,0,0))
    # fore leg: muscle high on the forearm, only bone and cord below, a broad wrist and a leaning foot
    B.tube([(.100,.545,.380,.040,.052),(.103,.460,.388,.034,.044),(.104,.360,.396,.0265,.032),(.104,.265,.401,.0225,.0255),(.104,.205,.404,.0245,.0270),(.104,.170,.407,.0285,.0300),(.104,.135,.410,.0255,.0265),(.105,.090,.422,.0245,.0245),(.105,.058,.438,.030,.026)],[(0,'f0*'),(.16,'f1*'),(.72,'f2*')],.034,'leg',30)
    B.ball((.112,.445,.406),(.021,.100,.024),'f1*',.040,'leg',(-4,0,0));B.ball((.106,.425,.371),(.020,.120,.018),'f1*',.045,'leg',(3,0,0))   # the two bellies of the forearm
    B.ball((.103,.525,.336),(.017,.038,.020),'f1*',.050,'leg',(-14,0,0));B.ball((.106,.150,.381),(.009,.014,.006),'f2*',.018,'leg');B.ball((.080,.120,.402),(.009,.015,.010),'f2*',.008,'leg',(20,0,0))   # elbow, the pad behind the wrist, the small inner toe
    # thigh, knee, shin, cord down to the point of the hock, foot
    B.ball((.072,.705,-.300),(.058,.160,.118),'h0*',.045,'coat',(12,0,0));B.ball((.092,.600,-.235),(.041,.115,.076),'h0*',.040,'coat',(28,0,0));B.ball((.084,.605,-.345),(.038,.135,.052),'h0*',.075,'coat',(12,0,0));B.ball((.102,.520,-.232),(.024,.042,.026),'h1*',.050,'coat')
    B.tube([(.104,.535,-.262,.040,.064),(.107,.465,-.325,.034,.050),(.105,.372,-.400,.0255,.034),(.102,.292,-.470,.0210,.0255),(.100,.232,-.508,.0218,.0270),(.100,.186,-.511,.0210,.0240),(.100,.132,-.504,.0210,.0230),(.101,.088,-.494,.0225,.0235),(.101,.056,-.480,.0265,.0245)],[(0,'h0*'),(.10,'h1*'),(.54,'h2*')],.024,'leg',30)
    B.tube([(.094,.550,-.365,.026,.034),(.099,.460,-.402,.0165,.0205),(.100,.360,-.468,.0100,.0125),(.100,.276,-.532,.0100,.0110)],[(0,'h1*'),(.8,'h2*')],.028,'leg');B.ball((.100,.266,-.532),(.0125,.030,.0125),'h2*',.024,'leg',(22,0,0))
    foot(B,.106,.456,'f2*',1.16);foot(B,.103,-.462,'h2*',1.04)
    # head, in lengths of its own: 0 lies between the eyes, forward is +z, tipped a little down
    HF=(A([0,0,0.]),1.25,A([0,1.030,.802]),12);B.xf=HF
    B.ball((0,.020,-.046),(.054,.050,.076),'head',.02,'face');B.ball((.030,.036,-.044),(.031,.031,.056),'head',.022,'face')   # brain case and the muscle over it
    B.tube([(0,.061,.000,.012,.008),(0,.065,-.048,.010,.008),(0,.048,-.088,.010,.009)],'head',.030,'face')
    B.ball((.015,.036,.018),(.026,.022,.034),'head',.022,'face',(18,0,0))   # brow, rising from the nose in one soft step
    B.tube([(.034,-.012,.056,.012,.014),(.050,-.014,.024,.014,.016),(.057,-.012,-.018,.013,.016),(.050,-.004,-.060,.012,.016)],'head',.032,'face');B.ball((.036,-.034,.030),(.018,.022,.036),'head',.026,'face')   # cheekbone
    B.ball((.044,-.038,-.022),(.022,.036,.044),'head',.030,'face',(-18,0,0))   # chewing muscle
    B.tube([(0,.016,.024,.041,.042),(0,.005,.062,.0335,.0385),(0,-.004,.100,.0315,.0345),(0,-.0085,.135,.0290,.0310),(0,-.0110,.160,.0265,.0275),(0,-.0125,.176,.0200,.0215)],'head',.018,'muzzle',24)
    B.ball((.0152,-.0305,.138),(.0125,.0145,.036),'head',.014,'muzzle');B.ball((.0205,-.0280,.092),(.0132,.0155,.038),'head',.014,'muzzle')   # lips over the big teeth
    B.tube([(.030,-.052,-.030,.020,.024),(.026,-.054,.020,.017,.019)],'jaw',.020,'face')
    B.tube([(0,-.0520,.010,.032,.020),(0,-.0525,.055,.0245,.0160),(0,-.0510,.114,.0195,.0135),(0,-.0455,.148,.0168,.0112),(0,-.0402,.1712,.0128,.0086)],'jaw',.0028,'jaw')
    B.ball((0,.0010,.1790),(.0185,.0100,.0135),'head',.006,'nose',(-8,0,0));B.ball((.0095,-.0055,.1800),(.0098,.0095,.0110),'head',.005,'nose',(0,20,0));B.ball((0,-.0170,.1810),(.0075,.0110,.0075),'head',.005,'nose')
    # ears: broad at the foot, rounded at the tip, open to the front and a little out
    E0=A([.041,.050,-.052]);E1=E0+[.029,.098,-.004];U=(.64,-.16,.78);at=lambda t,*o:E0+(E1-E0)*t+A(o or(0,0,0),float)
    B.tube([(*at(t),w,d) for t,w,d in((0,.0350,.0240),(.18,.0355,.0190),(.36,.0325,.0145),(.54,.0265,.0112),(.70,.0195,.0086),(.84,.0128,.0068),(.92,.0082,.0054),(.97,.0050,.0040),(.995,.0024,.0024))],'ear*',.018,'ear',26,U)
    B.carve(B.T([(*at(t,-.004,0,.010),w,d) for t,w,d in((.26,.0190,.0110),(.38,.0245,.0115),(.50,.0220,.0096),(.66,.0160,.0074),(.78,.0098,.0055),(.86,.0050,.0032))],24,U),.007,'inear')
    B.ball((0,-.070,-.080),(.050,.050,.070),'head',.05,'coat');B.ball((0,-.008,-.105),(.044,.040,.055),'head',.05,'coat')
    B.eye((.0372,.0165,.0475),.0160,(.56,.0,1),(.44,-.42),.92,.30,1.16,.70)
    B.ball((.0360,.0350,.0360),(.0190,.0080,.0200),'head',.034,'face',(0,-30,-4));B.xf=None;HX=lambda p:Beast.X(type('q',(),dict(xf=HF,hpre=B.hpre,pre=B.pre))(),p)
    B.ball((0,.775,-.425),(.046,.052,.062),'hips',.07,'coat',(-35,0,0));r=[.050,.050,.056,.063,.062,.048,.014];B.tube([(*p,q*.92,q) for p,q in zip(tl,r)],[(i/6,f'tail{i}') for i in range(6)],.045,'coat',18)
    B.surface(.0080,[(HX(p),A(r),k) for p,r,k in(((.02,-.02,.10),(.07,.075,.14),2),((.0355,.0170,.048),(.030,.028,.032),3),((.05,.10,-.05),(.05,.080,.05),2),((.010,-.008,.182),(.026,.028,.026),2),((.010,-.042,.160),(.032,.022,.036),2),((.058,.112,-.054),(.055,.075,.050),2))]+[((.106,.03,.48),(.07,.075,.09),2),((.103,.03,-.44),(.065,.07,.085),2),((.106,.015,.525),(.055,.030,.040),1),((.103,.015,-.400),(.050,.028,.038),1)]);whole(B);holes(B,HF);say('skin',len(B.v));B.owners(24);B.HF=HF;return sized(B,SIZE)
def old(v):
    """where a point of this wolf lay on the first one, whose directions and colours of hair are known"""
    I=np.interp;y,z=v[:,1],v[:,2];return np.c_[v[:,0]*1.08,I(y,[-1,0,.17,.50,.79,.86,.945,1.02,2],[-1,0,.20,.475,.75,.83,.93,1.02,2]),I(z,[-.60,-.53,-.42,-.30,-.02,.28,.475,.58,.715,1.0],[-.90,-.83,-.60,-.42,-.02,.36,.50,.66,.80,1.1])]
def wetskin(m):
    """where the skin is bare and moist it shines, and the nose is pebbled"""
    T=m.node_tree;N=T.nodes;L=T.links;b=N['Principled BSDF'];a=N.new('ShaderNodeAttribute');a.attribute_name='Wet';r=N.new('ShaderNodeMapRange');r.inputs['To Min'].default_value=.62;r.inputs['To Max'].default_value=.24;L.new(a.outputs['Fac'],r.inputs['Value']);L.new(r.outputs[0],b.inputs['Roughness'])
    c=N.new('ShaderNodeTexCoord');w=N.new('ShaderNodeTexVoronoi');w.inputs['Scale'].default_value=620;L.new(c.outputs['Object'],w.inputs['Vector']);u=N.new('ShaderNodeBump');u.invert=True;u.inputs['Distance'].default_value=.0005;L.new(a.outputs['Fac'],u.inputs['Strength']);L.new(w.outputs['Distance'],u.inputs['Height']);L.new(u.outputs[0],b.inputs['Normal'])
def pelt_(B,quick=False):
    """an old pack leader's winter coat: short on face and legs, layered on neck, back, belly and tail; grey muzzle, one torn ear"""
    import canine
    # the torn ear: a bite out of the outer edge, healed bare
    v=B.v;nt=A([.112,1.170,.735])
    v0=v.copy();ERN=[b[0] for b in B.bones].index('earR');er=B.W[:,ERN]>.5;ct=v[er].mean(0);top=v[er][:,1].max();out=er&(v[:,0]>ct[0]);yn=top-.026;w=np.exp(-((v[:,1]-yn)/.0045)**2)*er*ss(ct[0]+.002,ct[0]+.014,v[:,0]);v[:,0]-=w*.0055;torn=w>.80
    n=B.n;vb=old(v/SIZE);TL=B.W[:,[i for i,b in enumerate(B.bones) if b[0].startswith('tail')]].sum(1)>.5;vb[:,2]=np.where(~TL,np.maximum(vb[:,2],-.57),vb[:,2]);ax=abs(vb[:,0]);x,y,z=vb.T;tag=B.tag;h,hd,w_,q,lo,near=frames(B,B.HF);N_=[b[0] for b in B.bones];chk=hd>.5
    I=np.interp;h0=h.copy();h=np.c_[h[:,0]*1.36,I(h[:,1],[-.2,-.075,-.058,-.0425,-.0175,.0135,.06,.131],[.90,1.04,1.058,1.093,1.119,1.163,1.213,1.302]),I(h[:,2],[-.25,-.10,-.052,.045,.185],[.62,.82,.888,.986,1.170])];hx,hy,hz=h.T
    HH=[(0,1.10,1.20,.005,0,.3,-1),(.03,1.10,1.10,.008,.2,-.1,-1),(0,1.16,1.03,.009,0,.5,-1),(.05,1.20,.97,.011,.3,.6,-1),(0,1.25,.91,.022,0,.3,-1),(.085,1.13,.93,.062,.95,-.40,-1),(.090,1.075,.87,.098,.85,-.70,-1),(0,1.03,.98,.018,0,-.3,-1),(0,1.00,.88,.060,0,-.8,-.9),(0,1.20,.82,.052,0,.05,-1),(.060,1.225,.88,.011,.2,1,-.3),(.085,1.30,.89,.0055,.25,1,-.05),(.075,1.26,.86,.0065,.2,1,-.2)]
    H=[(0,1.06,.70,.070,0,.05,-1),(.10,.97,.72,.120,.50,-.6,-1),(0,.83,.74,.120,0,-1,-.45),(0,.98,.56,.105,0,-.05,-1),(.11,.86,.56,.110,.35,-.7,-1),(0,.70,.64,.090,0,-1,-.4),(0,.60,.50,.065,0,-.9,-.9),(0,.94,.38,.080,0,-.05,-1),(.12,.76,.36,.055,.05,-.45,-1),(.11,.60,.42,.036,0,-.8,-.6),(0,.52,.25,.060,0,-.6,-1),(0,.90,.10,.068,0,-.05,-1),(.12,.74,.05,.052,.0,-.45,-1),(0,.60,-.08,.058,0,-.4,-1),(0,.89,-.25,.060,0,-.05,-1),(.10,.77,-.25,.050,.0,-.5,-1),
     (0,.88,-.48,.060,0,-.2,-1),(.11,.70,-.44,.046,.0,-.8,-.8),(.10,.58,-.50,.065,-.1,-.9,-.7),(.11,.52,-.35,.026,0,-1,-.5),(.10,.45,-.42,.024,0,-1,-.7),(.11,.50,.40,.018,0,-1,-.2),(.11,.48,.34,.034,0,-1,-.6),(.105,.34,.40,.0115,0,-1,-.1),(.105,.20,.40,.009,0,-1,0),(.105,.08,.44,.008,0,-.6,.6),(.105,.03,.48,.007,0,-.3,1),(.10,.34,-.48,.016,0,-1,-.6),(.10,.27,-.56,.010,0,-1,0),(.10,.15,-.55,.009,0,-1,0),(.10,.05,-.50,.008,0,-.4,1),(0,.76,-.62,.065,0,-.7,-.8),(0,.60,-.75,.095,0,-1,-.45),(0,.46,-.80,.100,0,-1,-.25),(0,.36,-.83,.075,0,-1,-.1)]
    F=towards(H,vb,3.2)*(1-w_)+towards(HH,h,3.2)*[.80,1,1,1]*w_;ln=F[:,0];fl=F[:,1:4].copy();fl[:,0]*=np.where(x<0,-1,1);ax0=abs(h0[:,0]);pad=chk&(tag=='muzzle')&(h0[:,2]>.172)&((h0[:,1]>-.0165+.35*np.maximum(ax0-.008,0))&(ax0<.0185)&(h0[:,1]<.004)|(ax0<.0016)&(h0[:,1]<0)&(h0[:,1]>-.034));tag=np.where(pad,'nose',tag);bare=np.isin(tag,['nose','claw'])
    E0=A([.040,.060,-.052]);inear=(tag=='ear')&(n[:,2]>.15)&(h0[:,1]>.066)
    P_=type('P',(),dict(v=vb,n=n,x=x,y=y,z=z,ax=ax,h=h,hx=hx,hy=hy,hz=hz,hd=hd,w=w_,chk=chk,tag=tag,inear=inear,wob=np.sin(z*23+y*31)*np.sin(y*17-z*11+ax*30)));c=canine.wolfpaint(P_)
    white=col('#d8d2c8');c=lerpc(c,white,.40*w_[:,0]*ss(1.03,1.12,hz)*(tag!='nose'));c=lerpc(c,col('#7d766d'),.82*w_[:,0]*ss(1.180,1.215,hy)*ss(1.05,.98,hz)*ss(.86,.92,hz));c=lerpc(c,white,.35*w_[:,0]*np.exp(-(((h-[.045,1.178,1.000])/[.020,.011,.022])**2).sum(1)))   # an old muzzle, grey over the eyes
    # legs the colour of dry grass, darker down the front, so that they do not shine white in the sun
    leg=(1-w_[:,0])*ss(.62,.42,y)*(~TL);c=lerpc(c,col('#8a7257'),.62*leg);c=lerpc(c,col('#4c4138'),.45*leg*ss(.1,.7,n[:,2])*ss(.10,.22,y));c=c*(1-.14*(1-w_[:,0]))[:,None]
    # lips: where the upper and the lower jaw meet
    lipm=chk&np.isin(tag,['jaw','muzzle'])&(h0[:,2]>.035)&(tag!='nose');E=np.concatenate([B.f[:,[i,(i+1)%4]] for i in range(4)]);E=E[(tag[E[:,0]]=='jaw')!=(tag[E[:,1]]=='jaw')];l=np.zeros(len(v));l[E.ravel()]=1;l*=lipm;EA=np.concatenate([B.f[:,[i,(i+1)%4]] for i in range(4)]);dg=np.bincount(EA.ravel(),minlength=len(v))
    for _ in range(3):l=np.maximum(l,.9*np.minimum(1,2.2*(np.bincount(EA[:,0],l[EA[:,1]],len(v))+np.bincount(EA[:,1],l[EA[:,0]],len(v)))/dg)*lipm)
    skin=c*.55;skin[bare]=col('#1d1a1c');line=near*ss(.0042,.0014,lo);skin=lerpc(skin,col('#15100e'),line);skin=lerpc(skin,col('#15100e'),near*np.exp(-(((h0-[.0245,.0075,.0545])/[.0055,.0030,.0070])**2).sum(1)));skin=lerpc(skin,col('#1a1416'),l*.95);skin[inear]=lerpc(skin[inear],col('#6e4f47'),np.full(inear.sum(),.8));skin[torn]=col('#4a3a33')
    nn_=np.min(np.linalg.norm(h0[:,None]-A([[.0,-.0175,.190],[.012,-.0175,.188],[.0,-.030,.188]])[None],axis=2),1);tip=chk*ss(.060,.016,nn_);lipn=l.copy()
    for _ in range(4):lipn=np.maximum(lipn,.85*(np.bincount(EA[:,0],lipn[EA[:,1]],len(v))+np.bincount(EA[:,1],lipn[EA[:,0]],len(v)))/dg)
    lipn=lipn*chk;away=h0-A([0,.006,.184]);away=away+[0,-.014,-.022];fl=fl*(1-tip[:,None])+tip[:,None]*away/(np.linalg.norm(away,axis=1)[:,None]+1e-9);ln=ln*(.30+.70*ss(.010,.050,nn_))*(1-.45*lipn);ln=np.maximum(ln,.0030*(tip>.05));ln=ln*np.where(bare|torn,0,1)*(1-near*ss(.0050,.0015,lo));B.length=ln;wet=np.maximum.reduce([(tag=='nose')*1.,l*.75,line*.8]);m=mat('skin',rough=.62,vc='Col',spec=.3);wetskin(m);fm=mat('fur',rough=.70,vc='Col',spec=.20);B.body(m,skin);a=B.o.data.attributes.new('Wet','FLOAT','POINT');a.data.foreach_set('value',wet.astype(np.float32));ok=(ln>.0014)&~inear&~bare&~torn&~(near&(lo<.0030))&(l<.35);sh=ln<.030
    B.fur('fur_short',np.where(ok&sh,np.where(chk,620000,260000),0)*(.6 if quick else 1),np.maximum(ln*1.35,.0062-.0036*np.maximum(tip,lipn)),fl,c,fm,rad=.00042,gap=np.clip(ln*.8,.005,.014),lift=.045,clump=.14,n=6,seed=5,rootd=.18,tipl=.16,alone=.6);say('short')
    B.fur('fur_long',np.where(ok&(ln>.024),230000,0)*(.6 if quick else 1),ln*1.12,fl,c,fm,rad=.00068,gap=np.clip(ln*.30,.010,.022),lift=.14,clump=.46,n=9,seed=7,rootd=.30,tipl=.30,sway=.24);say('long')
    # long dark guard hairs along the back, few and fine
    B.fur('fur_long_g',np.where(ok&(ln>.05)&(n[:,1]>.1),5200,0),ln*1.40,fl,c*.55,fm,rad=.0009,gap=.02,lift=.20,clump=.35,n=9,seed=11,rootd=.1,tipl=.05,sway=.2,alone=.7)
    fe=np.tile([.5,.75,.2],(len(v),1));fe[:,0]*=np.where(x<0,-1,1);B.fur('fur_ear',np.where(inear&~torn,420000,0),np.full(len(v),.011),fe,np.tile(col('#a89a86')*.80,(len(v),1)),fm,rad=.00028,gap=.006,lift=.10,clump=.25,n=7,seed=9,rootd=.35,tipl=.25,alone=.6)
    eyeballs(B,'#7d6430',.23,'#1c1512',1.62);return B
if __name__=='__main__' and sys.argv[-1]=='save':
    B=pelt_(wolf(),True);save(B,'wolf');say('saved',sum(len(o.data.vertices) for o in bpy.data.objects if o.type=='MESH'));sys.exit()
if __name__=='__main__' and sys.argv[-1]=='coatn':
    from robin import close
    B=pelt_(wolf(),True);close('wolfn',B,((-32,.90,.95,110,.80,0),(0,.90,.95,110,.80,0),(-90,.90,.95,110,.80,0),(-20,.865,.48,110,.88,0)),1.1,(0,.9,1.2),smp=24);sys.exit()
if __name__=='__main__' and sys.argv[-1].startswith('coat'):
    from robin import close
    B=pelt_(wolf(),sys.argv[-1]=='coatq');close('wolf',B,((-32,1.02,1.75,110,.84,0),(0,1.02,1.75,110,.84,0)) if sys.argv[-1]=='coatq' else ((-90,.50,4.7,85,0,0),(-40,.50,4.7,85,0,0),(-150,.50,4.7,85,0,0),(0,.50,4.7,85,0,0),(-30,.90,1.15,110,.74,0),(-35,.10,1.3,85,.41,0)),1.1,(0,.9,1.2));sys.exit()
if __name__=='__main__':
    from neutral import *
    FULL=sys.argv[-1]=='full';B=wolf();B.body(mat('clay',CLAY,.62,spec=.35),np.zeros((len(B.v),3))+.36);eyeballs(B,'#8a6224',.34,'#2a201a',1.35);ey=[o for o in bpy.data.objects if o.name.split('.')[0]=='eye'];EV=[];EF=[];k_=0
    for o in ey:q=np.array([p.co[:] for p in o.data.vertices]);EV.append(np.c_[q[:,0],q[:,2],-q[:,1]]);EF.append(np.array([p.vertices[:] for p in o.data.polygons])+k_);k_+=len(q)
    np.savez(OUT+'wolf_grey.npz',eye_v=np.concatenate(EV),eye_f=np.concatenate(EF),v=B.v,f=B.f,tag=B.tag.astype('U6'),names=[b[0] for b in B.bones],at=A([b[2] for b in B.bones],float));neutral(1.1,24 if FULL else 8,(0,.8,1.05));N=[]
    for i,(a,z,d,l,c) in enumerate(((-90,.62,5.4,85,0),(-40,.62,5.4,85,0),(-150,.62,5.4,85,0),(-30,1.0,2.1,110,.82),(-90,1.0,2.1,110,.82),(0,1.0,2.1,110,.82),(-38,.09,1.3,85,.47),(-30,1.03,1.15,110,.90),(0,1.02,1.15,110,.90),(-35,1.04,.62,110,.93),(180,.72,2.6,110,-.42))):
        if not FULL and i in(1,3,5):continue
        turn(a);e=bpy.data.objects['TURN'];r=math.radians(a);c=c*SIZE;z=z*SIZE;l=l/SIZE;e.location=(-math.sin(r)*c,math.cos(r)*c,0);n=f'g_wolf_{i}.png';shot(n,0,z,d,l,760,600);N.append(n)
    tile('g_wolf.jpg',N,3 if FULL else 2);say('drawn')
