"""the wolf by itself, measured from a side photo of a standing grey wolf and a mounted skeleton (shoulder .92 high).
b.sh wolf.py grey   : the shape alone, in plain clay"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from quad import *
def foot(B,x0,z,b,s=1.,first=False):
    """a wolf's foot: four short arched toes pressed together, the two in the middle ahead, flat pads and a three-lobed main pad under them, blunt claws"""
    B.ball((x0,.040*s,z-.014*s),(.0305*s,.024*s,.040*s),b,.018*s,'paw')
    for dx,dz,rx in((0,-.004,.0165),(-.0155,-.018,.0115),(.0155,-.018,.0115)):B.ball((x0+dx*s,.0100*s,z+dz*s),(rx*s,.0100*s,.0150*s),b,.012*s,'pad')
    for dx,dz,o in((-.0250,.008,-1),(-.0090,.025,-.3),(.0090,.025,.3),(.0250,.008,1)):
        X=lambda f:x0+(dx+o*.0012*f)*s
        B.tube([(X(-.6),.044*s,z+(dz-.018)*s,.0115*s,.0140*s),(X(0),.0415*s,z+(dz+.004)*s,.0122*s,.0140*s),(X(.6),.031*s,z+(dz+.020)*s,.0118*s,.0130*s),(X(1),.0190*s,z+(dz+.029)*s,.0100*s,.0105*s)],b,.0105*s,'paw',14)
        B.ball((X(.8),.0085*s,z+(dz+.019)*s),(.0098*s,.0085*s,.0135*s),b,.0080*s,'pad')
        B.tube([(X(1),.0225*s,z+(dz+.022)*s,.0060*s,.0072*s),(X(1),.0165*s,z+(dz+.0385)*s,.0044*s,.0054*s),(X(1),.0100*s,z+(dz+.0435)*s,.0028*s,.0032*s)] if first else [(X(1),.0225*s,z+(dz+.022)*s,.0060*s,.0072*s),(X(1),.0195*s,z+(dz+.0400)*s,.0046*s,.0056*s),(X(1),.0135*s,z+(dz+.0490)*s,.0035*s,.0041*s),(X(1),.0070*s,z+(dz+.0535)*s,.0021*s,.0024*s)],b,.0055*s,'claw',8)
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
def wolf(first=False):
    """first: the grey shape as it was approved, with wider, rounder eyes and upright ears"""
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
    foot(B,.106,.456,'f2*',1.16,first);foot(B,.103,-.462,'h2*',1.04,first)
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
    E0=A([.041,.050,-.052]);E1=E0+([.029,.098,-.004] if first else [.056,.0855,-.004]);U=(.64,-.16,.78);at=lambda t,*o:E0+(E1-E0)*t+A(o or(0,0,0),float)
    B.tube([(*at(t),w,d) for t,w,d in((0,.0350,.0240),(.18,.0355,.0190),(.36,.0325,.0145),(.54,.0285,.0112),(.68,.0232,.0088),(.79,.0184,.0072),(.87,.0142,.0060),(.925,.0102,.0050),(.955,.0066,.0040),(.97,.0030,.0028))],'ear*',.018,'ear',26,U)
    B.carve(B.T([(*at(t,-.004,0,.010),w,d) for t,w,d in((.26,.0190,.0110),(.38,.0245,.0115),(.50,.0220,.0096),(.66,.0178,.0074),(.78,.0124,.0055),(.86,.0070,.0032))],24,U),.007,'inear')
    B.ball((0,-.070,-.080),(.050,.050,.070),'head',.05,'coat');B.ball((0,-.008,-.105),(.044,.040,.055),'head',.05,'coat')
    B.eye(*((.0372,.0165,.0475),.0160,(.56,.0,1),(.44,-.42),.92,.30,1.16,.70) if first else ((.0300,.0190,.0625),.0150,(.34,-.02,1),(.30,-.42),.94,.28,1.16,.78));B.eyes[-1]['inup']=.0 if first else .90
    B.ball((.0360,.0350,.0360),(.0190,.0080,.0200),'head',.034,'face',(0,-30,-4));B.xf=None;HX=lambda p:Beast.X(type('q',(),dict(xf=HF,hpre=B.hpre,pre=B.pre))(),p)
    B.ball((0,.775,-.425),(.046,.052,.062),'hips',.07,'coat',(-35,0,0));r=[.050,.050,.056,.063,.062,.048,.014];B.tube([(*p,q*.92,q) for p,q in zip(tl,r)],[(i/6,f'tail{i}') for i in range(6)],.045,'coat',18)
    B.surface(.0080,[(HX(p),A(r),k) for p,r,k in(((.02,-.02,.10),(.07,.075,.14),2),((.0355,.0170,.048),(.030,.028,.032),3),((.05,.10,-.05),(.05,.080,.05),2),((.010,-.008,.182),(.026,.028,.026),2),((.010,-.042,.160),(.032,.022,.036),2),((.058,.112,-.054),(.055,.075,.050),2),((0,.068,-.050),(.030,.026,.080),1))]+[((.106,.03,.48),(.07,.075,.09),2),((.103,.03,-.44),(.065,.07,.085),2),((.106,.015,.525),(.055,.030,.040),1),((.103,.015,-.400),(.050,.028,.038),1)]);whole(B);holes(B,HF);say('skin',len(B.v));B.owners(24);B.HF=HF;return sized(B,SIZE)
def old(v):
    """where a point of this wolf lay on the first one, whose directions and colours of hair are known"""
    I=np.interp;y,z=v[:,1],v[:,2];return np.c_[v[:,0]*1.08,I(y,[-1,0,.17,.50,.79,.86,.945,1.02,2],[-1,0,.20,.475,.75,.83,.93,1.02,2]),I(z,[-.60,-.53,-.42,-.30,-.02,.28,.475,.58,.715,1.0],[-.90,-.83,-.60,-.42,-.02,.36,.50,.66,.80,1.1])]
def wetskin(m):
    """where the skin is bare and moist it shines, and the nose is pebbled"""
    T=m.node_tree;N=T.nodes;L=T.links;b=N['Principled BSDF'];a=N.new('ShaderNodeAttribute');a.attribute_name='Wet';r=N.new('ShaderNodeMapRange');r.inputs['To Min'].default_value=.62;r.inputs['To Max'].default_value=.24;L.new(a.outputs['Fac'],r.inputs['Value']);L.new(r.outputs[0],b.inputs['Roughness'])
    c=N.new('ShaderNodeTexCoord');w=N.new('ShaderNodeTexVoronoi');w.inputs['Scale'].default_value=620;L.new(c.outputs['Object'],w.inputs['Vector']);u=N.new('ShaderNodeBump');u.invert=True;u.inputs['Distance'].default_value=.0005;L.new(a.outputs['Fac'],u.inputs['Strength']);L.new(w.outputs['Distance'],u.inputs['Height']);L.new(u.outputs[0],b.inputs['Normal'])
# the coat's thickness under the long hair, in metres, and how far the hair stands out: at places on the drawing (head places in the head's own lengths)
WOOLH=[(0,.075,.000,.036,.07),(0,.078,-.045,.040,.07),(.040,.060,-.030,.026,.11),(.062,.040,-.030,.020,.16),(.064,.020,-.020,.018,.22),(0,.060,-.095,.046,.07),(.040,.040,.000,.016,.12),(.035,.050,.030,.011,.10),(0,.046,.040,.012,.09),(0,.030,.080,.0,.05),(0,.020,.140,.0,.05),(.030,-.010,.100,.0,.06),(.034,-.030,.060,.004,.10),(.060,-.018,.006,.024,.40),(.062,-.030,-.040,.046,.58),(.056,.005,-.085,.054,.48),(0,-.070,.110,.0,.08),(0,-.075,.050,.006,.20),(0,-.075,0,.028,.35),(.030,-.080,-.060,.054,.50),(.032,.020,.064,.0,.05),(.055,.018,.025,.008,.18)]
WOOL=[(0,.99,.560,.038,.10),(.09,.91,.555,.060,.36),(.10,.83,.465,.050,.26),(0,.80,.630,.056,.40),(0,.71,.545,.036,.30),(0,.91,.450,.036,.07),(0,.945,.320,.019,.06),(.12,.74,.360,.020,.14),(0,.64,.560,.022,.25),(0,.54,.300,.008,.16),(0,.91,.15,.021,.07),(0,.91,0,.017,.10),(.11,.73,0,.014,.10),(.125,.69,-.190,.026,.09),(0,.58,0,.014,.30),(0,.64,-.200,.016,.30),(0,.91,-.300,.017,.14),(.09,.74,-.360,.018,.12),(.11,.60,-.270,.014,.10),
 (.10,.50,.380,.012,.10),(.104,.35,.396,.011,.10),(.104,.20,.402,.009,.10),(.104,.10,.420,.005,.08),(.106,.03,.490,0,.05),(.107,.46,-.330,.013,.10),(.100,.36,-.420,.011,.10),(.100,.23,-.510,.008,.09),(.100,.10,-.492,.005,.08),(.103,.03,-.440,0,.05),(0,.60,-.510,.012,.20),(0,.40,-.530,.010,.20)]
def below(y,z):return ss(.016,.042,np.interp(z,[-.276,-.229,-.183,-.137,-.099,-.062],[-.099,-.053,-.008,.039,.065,.085])-y)   # 0 along the top of the neck, 1 well below it: the back of the neck stays as it is
def hem(k,y,z):return below(y,z)*ss(.036,.050,k)*ss(-.072,-.034,y)*ss(.046,.004,y)*ss(.012,-.030,z)*ss(-.250,-.190,z)   # where the dark fur of the temple and the nape runs out among the cheek and the mane
def temple(k,y,z,y0=-.022,z0=-.145,z1=-.065):return ss(.034,.054,k)*ss(y0,.014,y)*ss(.070,.028,y)*ss(z0,z1,z)*ss(.032,-.014,z)   # the sides of the head between the ear's outer foot and the cheek, where the fur fills out
def wool(B):
    """the thickness of the underwool, for any place near the skin"""
    X=lambda p:A(Beast.X(type('q',(),dict(xf=(A([0,0,0.]),1.25,A([0,1.030,.802]),12),hpre=B.hpre,pre=B.pre))(),p),float);K=A([(*X(p[:3]),*p[3:],.032) for p in WOOLH]+[(*p,.080) for p in WOOL]);eye=A([.0300,.0190,.0625])
    def soft(p):
        d=((np.c_[abs(p[:,0]),p[:,1:]][:,None]-K[None,:,:3])**2).sum(2);w=(1+d/K[None,:,5]**2)**-2.;return (w/w.sum(1,keepdims=True))@K[:,3:5]
    def f(q):
        p=A(q)/SIZE;r=np.concatenate([soft(p[i:i+60000]) for i in range(0,len(p),60000)]);h=B.Xi(B.HF,np.c_[abs(A(q)[:,0]),A(q)[:,1:]]);t=np.clip((h[:,1]-.050)/.0855,0,1.2);e=np.linalg.norm(h-(A([.041,.050,-.052])+t[:,None]*A([.056,.0855,-.004])),axis=1);k=abs(h[:,0]);r[:,0]*=1-ss(.060,.024,e)*(.72*(1-.62*ss(.048,.030,k)*ss(.075,.058,h[:,1]))+.28*ss(.060,.090,h[:,1]));r[:,0]*=ss(.020,.074,np.linalg.norm(np.c_[k,h[:,1:]]-eye,axis=1))*(1-ss(.066,.100,h[:,2]));m=ss(-.046,.032,h[:,1])*ss(-.240,-.090,h[:,2]);r[:,0]=r[:,0]*(1-m)+np.minimum(r[:,0],.012-.0095*ss(.030,.050,h[:,1])*ss(-.015,-.045,h[:,2])*ss(.200,.095,-h[:,2])+(.012+.0085*ss(.030,.050,h[:,1])*ss(-.015,-.045,h[:,2]))*np.exp(-(k/.031)**2)*ss(-.150,-.080,h[:,2])*ss(.030,-.015,h[:,2]))*m;r[:,0]*=1-ss(.018,.048,k)*ss(.047-.015*ss(.040,.055,k),.072,h[:,1])*ss(-.125,-.090,h[:,2]);r[:,0]+=.0150*np.maximum(temple(k,h[:,1],h[:,2]),temple(k,h[:,1],h[:,2],-.050,-.245,-.110)*below(h[:,1],h[:,2]));r[:,0]*=ss(.0006,.0030,r[:,0]);return r   # none on the muzzle: the nostrils and the lips stay as they were cut
    return f
WZ=np.linspace(-.10,.70,161);_z=np.arange(.04,.57,.04)   # along the back, from behind the shoulders to the neck
_was=A([.812,.815,.819,.822,.829,.841,.855,.862,.868,.880,.899,.924,.946,.970]);_to=A([.812,.8145,.8165,.8175,.8195,.8225,.8270,.8345,.8470,.8655,.8900,.9180,.9445,.970])
def _even(y):
    for _ in range(40):y=np.r_[y[0],(y[:-2]+2*y[1:-1]+y[2:])/4,y[-1]]
    return y
WT=_even(np.interp(WZ,_z,_to,_to[0],.970+.14*.7));WD=_even(np.interp(WZ,_z,_was-_to,0,0))
def withers(q):
    """how far the coat is laid lower at the withers, so that the neck runs into the back in one line: most along the top, nothing a hand's breadth and a half below"""
    q=A(q,float);z=q[:,2]/SIZE;o=np.zeros_like(q);o[:,1]=np.interp(z,WZ,WD)*ss(.160,.0,np.interp(z,WZ,WT)-q[:,1]);return o
def lowered(B):
    f=B.field;B.field=lambda q,*o:f(A(q,float)+withers(q),*o);v=B.v.copy();u=v.copy();B.plot=v
    for _ in range(12):u=v-withers(u)
    d=abs(u-v)[:,1];k=ss(.0003,.003,d)[:,None];B.v=u;n=B.n*(1-k)+B.grad(u)*k;B.n=n/np.linalg.norm(n,axis=1)[:,None];return d
def wooled(B):
    """the skin moved out to the top of the underwool, where the long hair is rooted; everything that asks how far it is from the skin now asks from there"""
    w=wool(B);f0=B.field;B.field=lambda q,*o:f0(q,*o)-w(q)[:,0];B.grad=lambda q,e=.004:(lambda g:g/(np.linalg.norm(g,axis=1)[:,None]+1e-9))(np.stack([B.field(A(q)+d)-B.field(A(q)-d) for d in np.eye(3)*e],-1))
    k=ss(.0004,.0025,w(B.v)[:,0])[:,None]
    E=np.concatenate([B.f[:,[i,(i+1)%4]] for i in range(4)]);N=len(B.v);dg=np.bincount(E.ravel(),minlength=N)[:,None]
    def even(a):return np.stack([np.bincount(E[:,0],a[E[:,1],i],N)+np.bincount(E[:,1],a[E[:,0],i],N) for i in range(3)],1)/dg
    # out in small steps; after each the way moved is evened out between neighbours, so that the net neither folds nor tears where hollows fill up. (Evening out the places themselves would spread the fine net of the head over the coarse one beside it.)
    a0=B.v.copy()
    for i in range(9):
        if i%3==0:g=B.grad(B.v)
        B.v=B.v-g*np.clip(B.field(B.v),-.010,.010)[:,None]*k
        u=B.v-a0
        for _ in range(8):u=u+(even(u)-u)*k*.7
        B.v=a0+u
    # the last of the way, only where the net still lies under the coat (around the feet of the ears): hair rooted too deep would be pushed straight up
    for i in range(8):
        o=B.field(B.v)*(k[:,0]>.02);far=np.nonzero(abs(o)>.0004)[0]
        if i in(0,7):print('>> off the coat',len(far),'deepest %.1f mm'%(-o.min()*1000))
        if not len(far) or i==7:break
        q=B.v[far];e=.003;g=np.stack([B.field(q+d)-B.field(q-d) for d in np.eye(3)*e],-1)/(2*e);l_=np.linalg.norm(g,axis=1);st=np.zeros((N,3));st[far]=-g/(l_[:,None]+1e-9)*np.clip(o[far]/np.maximum(l_,.35),-.006,.006)[:,None]*k[far];B.v=B.v+st
        if i<5:
            mv=np.zeros(N);mv[far]=1;mv=np.maximum(mv,np.minimum(1,even(np.repeat(mv[:,None],3,1))[:,0]*2))[:,None];u=B.v-a0;B.v=a0+u+(even(u)-u)*k*.5*mv
    n=B.n*(1-k)+B.grad(B.v)*k;B.n=n/np.linalg.norm(n,axis=1)[:,None];return w(B.v)[:,1]
def paint(B,v,h,n,tag,hd,tail):
    """a grey wolf in winter: dark grizzled back that melts into buff and cream, dark cap, white cheeks, tan bridge, a pale spot over each eye. v: on the drawing; h: in the head's own lengths"""
    x,y,z=v.T;ax=abs(x);hx=abs(h[:,0]);hy,hz=h[:,1],h[:,2];I=np.interp;g=lambda c,m,s:np.exp(-(((np.c_[hx,hy,hz]-m)/s)**2).sum(1));mix=lerpc
    wob=.45*np.sin(z*23+y*31)*np.sin(y*17-z*11+ax*30)+.35*np.sin(z*53-y*41+x*37)*np.sin(y*61+z*19)+.20*np.sin(z*131+y*97+x*89)
    dark,smoke,grey,buff,cream,white,tan=[A(col(q)) for q in('#35322e','#5f5a52','#8a8377','#ab9a7f','#cfc3ae','#e4ddd0','#94795a')]
    top=I(z,[-.50,-.43,-.30,0,.33,.50,.66,.75],[.80,.84,.91,.915,.945,.99,1.10,1.13]);t=np.clip((top-y)/.34+.16*wob,0,1.3);ramp=A([dark*.45+smoke*.55,smoke,grey,buff*.75+grey*.25,cream*.6+buff*.4,cream,cream])
    c=np.stack([I(t,[0,.16,.36,.60,.82,1.05,1.3],ramp[:,k]) for k in range(3)],1)
    bz=z-(.235+.28*(y-.75));bd=bz+.030*wob;c=mix(c,dark,.50*np.exp(-(bd/np.where(bd>0,.045,.150))**2)*ss(.64,.82,y)*(1-hd)*(.80+.25*wob));c=mix(c,cream,.42*np.exp(-((bz-.085)/.045)**2)*ss(.62,.74,y)*ss(.90,.82,y)*(1-hd))   # a pale patch on the shoulder, a dark band behind it
    c=mix(c,cream,.75*ss(.47,.58,z)*ss(.10,.05,ax)*ss(.98,.86,y)*(1-hd));c=mix(c,cream,.45*np.exp(-((z+.44)/.05)**2)*ss(.55,.65,y)*ss(.84,.74,y))
    leg=ss(.60,.48,y)*(~tail);c=mix(c,buff*.55+cream*.45,leg*.9);c=mix(c,cream,leg*ss(.36,.10,y)*.8);c=mix(c,smoke,.30*leg*ss(.2,.8,n[:,2])*ss(.14,.24,y)*ss(.50,.42,y)*(z>0))
    c=mix(c,mix(np.tile(buff*.6+grey*.4,(len(v),1)),smoke,ss(.1,-.5,n[:,2])*.8),tail*.85);c=mix(c,A(col('#191817')),tail*ss(.45,.385,y+.015*wob))
    for x0,z0,k in((.106,.456,1.16),(.103,-.462,1.04)):   # dark lines where the toes are pressed together
        d=(ax-x0)/k;q=np.maximum.reduce([np.exp(-((d-o)/.0030)**2) for o in(-.0172,0,.0172)]);c=mix(c,dark*.35,1.*q*ss(.000,.012,z-z0)*ss(.060,.046,y)*(abs(z-z0)<.09))
    # the head
    H=np.tile(grey*.8+buff*.2,(len(v),1));nz=.006*wob;H=mix(H,smoke*.7+dark*.3,.85*ss(.012,.056,hy+nz+.10*np.clip(hx-.05,0,1))*ss(.060,.030,hz));H=mix(H,grey,.18*ss(.064,.082,hy)*(.5+.5*np.sin(hx*310+hz*240)))
    H=mix(H,tan*.55+grey*.45,.80*ss(.026,.014,hx+nz)*ss(-.008,.008,hy)*ss(.030,.060,hz));H=mix(H,smoke,.35*ss(.010,.003,hx)*ss(.01,.03,hy)*ss(.09,.03,hz))
    low=ss(.018,-.018,hy+nz-.35*np.clip(.060-hz,0,.05));H=mix(H,white,.95*low*ss(-.075,-.030,hz));H=mix(H,white,.85*ss(.017,.025,hx)*ss(.014,.002,hy)*ss(.050,.080,hz));H=mix(H,white,.92*g(0,[.052,.000,.022],[.020,.016,.030]))
    hm_=hem(hx,hy,hz)*(tag!='ear');rj=np.random.RandomState(21);hy0=hy;hy=hy+hm_*rj.normal(0,.027,len(v));hz0=hz;hz=hz+hm_*rj.normal(0,.016,len(v))   # the dark ends hair by hair, at no one height
    H=mix(H,buff*.35+smoke*.25+grey*.40,.70*ss(-.040,-.085,hz)*ss(-.06,-.02,hy)*ss(.020,-.020,hy));H=mix(H,smoke*.8+grey*.2,.75*ss(-.015,.030,hy)*ss(-.020,-.050,hz)*ss(-.020,-.050,hz)*(tag!='ear'));H=mix(H,smoke*.45+dark*.55,.80*ss(-.030,.010,hy)*ss(-.065,-.125,hz)*(tag!='ear'));H=mix(H,smoke*.6+dark*.4,.60*g(0,[.064,-.008,-.050],[.030,.024,.018]))   # the dark line behind the white cheek
    H=mix(H,smoke*.75+dark*.25,.80*temple(hx,hy-.005,hz)*(tag!='ear'))
    hy,hz=hy0,hz0
    H=mix(H,cream,.85*g(0,[.0250,.0480,.0500],[.0095,.0080,.0150]));H=mix(H,dark,.85*g(0,[.0520,.0270,.0350],[.0120,.0060,.0180]));H=mix(H,dark,.50*g(0,[.0190,.0120,.0780],[.0040,.0050,.0110]))
    ear=tag=='ear';H=mix(H,tan*.50+smoke*.25+grey*.25,ear*.85*ss(.050,.085,hy));et=np.clip((hy-.050)/.0855,0,1.1);em=abs(hx-(.041+.056*et))/I(et,[0,.36,.68,.87,.97],[.0350,.0325,.0232,.0142,.0060]);H=mix(H,dark*.7,ear*.9*ss(.66,.92,em)*ss(.10,.25,et));H=mix(H,dark,ear*np.maximum(ss(.112,.140,hy)*.8,.65*ss(-.25,.10,n[:,2])*ss(.070,.090,hy)))
    return c*(1-hd)[:,None]+H*hd[:,None]
def pelt_(B,quick=False):
    """an old pack leader's winter coat: short on face and legs, layered on neck, back, belly and tail; grey muzzle, one torn ear"""
    import canine
    # the torn ear: a bite out of the outer edge, healed bare
    v=B.v;nt=A([.112,1.170,.735])
    v0=v.copy();ERN=[b[0] for b in B.bones].index('earR');er=B.W[:,ERN]>.5;ct=v[er].mean(0);top=v[er][:,1].max();out=er&(v[:,0]>ct[0]);yn=top-.026;ex=v[er&(abs(v[:,1]-yn)<.006)][:,0].max();w=np.exp(-((v[:,1]-yn)/.0045)**2)*er*ss(ex-.0080,ex-.0030,v[:,0]);v[:,0]-=w*.0055;torn=w>.80
    n=B.n;vb=old(v/SIZE);TL=B.W[:,[i for i,b in enumerate(B.bones) if b[0].startswith('tail')]].sum(1)>.5;vb[:,2]=np.where(~TL,np.maximum(vb[:,2],-.57),vb[:,2]);ax=abs(vb[:,0]);x,y,z=vb.T;tag=np.where((B.tag=='ear')&(wool(B)(v0)[:,0]>.0075),'face',B.tag);h,hd,w_,q,lo,near=frames(B,B.HF);N_=[b[0] for b in B.bones];chk=hd>.5
    I=np.interp;h0=h.copy();h=np.c_[h[:,0]*1.36,I(h[:,1],[-.2,-.075,-.058,-.0425,-.0175,.0135,.06,.131],[.90,1.04,1.058,1.093,1.119,1.163,1.213,1.302]),I(h[:,2],[-.25,-.10,-.052,.045,.185],[.62,.82,.888,.986,1.170])];hx,hy,hz=h.T
    HH=[(0,1.10,1.20,.005,0,.3,-1),(.03,1.10,1.10,.008,.2,-.1,-1),(0,1.16,1.03,.009,0,.5,-1),(.05,1.20,.97,.014,.3,.4,-1),(0,1.25,.91,.017,0,-.1,-1),(.085,1.13,.93,.062,.95,-.40,-1),(.090,1.075,.87,.098,.85,-.70,-1),(0,1.03,.98,.018,0,-.3,-1),(0,1.00,.88,.060,0,-.8,-.9),(0,1.20,.82,.026,0,-.35,-1),(.060,1.225,.88,.011,.2,1,-.3),(.085,1.30,.89,.0055,.25,1,-.05),(.075,1.26,.86,.0065,.2,1,-.2)]
    H=[(0,1.06,.70,.070,0,.05,-1),(.10,.97,.72,.120,.50,-.6,-1),(0,.83,.74,.120,0,-1,-.45),(0,.98,.56,.088,0,-.05,-1),(.11,.86,.56,.110,.35,-.7,-1),(0,.70,.64,.090,0,-1,-.4),(0,.60,.50,.065,0,-.9,-.9),(0,.94,.38,.058,0,-.05,-1),(0,.92,.25,.054,0,-.05,-1),(.12,.76,.36,.055,.05,-.45,-1),(.11,.60,.42,.036,0,-.8,-.6),(0,.52,.25,.060,0,-.6,-1),(0,.90,.10,.056,0,-.05,-1),(.12,.74,.05,.052,.0,-.45,-1),(0,.60,-.08,.058,0,-.4,-1),(0,.89,-.25,.060,0,-.05,-1),(.10,.77,-.25,.050,.0,-.5,-1),(.12,.67,-.19,.046,.0,-.55,-1),
     (0,.88,-.48,.060,0,-.2,-1),(.11,.70,-.44,.046,.0,-.8,-.8),(.10,.58,-.50,.065,-.1,-.9,-.7),(.11,.52,-.35,.026,0,-1,-.5),(.10,.45,-.42,.024,0,-1,-.7),(.11,.50,.40,.018,0,-1,-.2),(.11,.48,.34,.034,0,-1,-.6),(.105,.34,.40,.019,0,-1,-.1),(.105,.20,.40,.014,0,-1,0),(.105,.08,.44,.009,0,-.6,.6),(.105,.03,.48,.0045,0,-.3,1),(.10,.34,-.48,.020,0,-1,-.6),(.10,.27,-.56,.014,0,-1,0),(.10,.15,-.55,.012,0,-1,0),(.10,.05,-.50,.0055,0,-.4,1),(0,.76,-.62,.065,0,-.7,-.8),(0,.60,-.75,.095,0,-1,-.45),(0,.46,-.80,.100,0,-1,-.25),(0,.36,-.83,.075,0,-1,-.1)]
    F=towards(H,vb,3.2)*(1-w_)+towards(HH,h,3.2)*[.80,1,1,1]*w_;ln=F[:,0];fl=F[:,1:4].copy();fl[:,0]*=np.where(x<0,-1,1);ax0=abs(h0[:,0]);pad=chk&(tag=='muzzle')&(h0[:,2]>.172)&((h0[:,1]>-.0165+.35*np.maximum(ax0-.008,0))&(ax0<.0185)&(h0[:,1]<.004)|(ax0<.0016)&(h0[:,1]<0)&(h0[:,1]>-.034));tag=np.where(pad,'nose',tag);bare=np.isin(tag,['nose','claw'])
    # crown and temples: the hair lies back in one direction, with no parting along the middle and none of the ears' upright hair beside them
    cr=chk*(tag!='ear')*np.maximum(ss(.022,.046,h0[:,1]),ss(-.020,.012,h0[:,1])*ss(.046,.060,ax0))*ss(.030,-.005,h0[:,2]);tg=np.c_[np.where(x<0,-1,1)*.30*ss(.008,.040,ax0)*(1-.9*ss(.044,.062,ax0)),-.16-.60*ss(.030,.066,ax0),-np.ones(len(v))];fl=fl*(1-cr[:,None])+tg*cr[:,None];ln=np.minimum(np.maximum(ln,cr*(.015+.015*ss(.0,-.060,h0[:,2]))),np.where(cr>.5,.034,1));ln=np.where((B.tag=='ear')&(tag!='ear'),np.minimum(ln,.008),ln);rim=chk*(tag!='ear')*ss(.074,.036,np.linalg.norm((np.c_[ax0,h0[:,1:]]-[.052,.045,-.056])*[1,.85,1],axis=1));tw=temple(ax0,h0[:,1],h0[:,2])*(tag!='ear');rim=rim*(1-.85*tw);ln=ln*(1-rim)+np.minimum(ln,.011)*rim;rise=I(-h0[:,2],[.05,.19],[.020,.064]);top_=ss(-.055,.000,h0[:,1])*ss(-.020,-.060,h0[:,2])*ss(-.235,-.185,h0[:,2])*(tag!='ear')*(1-rim);ln=ln*(1-top_)+rise*top_;ln=ln*(1-tw)+np.maximum(ln,.027)*tw;fl=fl*(1-tw[:,None])+np.c_[np.where(x<0,-1,1)*.50,-.80*np.ones(len(v)),-.55*np.ones(len(v))]*tw[:,None];hm_=hem(ax0,h0[:,1],h0[:,2])*(tag!='ear');ln=ln*(1-hm_*(.12+.50*np.random.RandomState(22).rand(len(v))));fl=fl*(1-.6*hm_[:,None])+.6*hm_[:,None]*np.c_[np.where(x<0,-1,1)*.16,-.62*np.ones(len(v)),-.80*np.ones(len(v))];nap=(~chk)*ss(.06,.02,ax)*ss(.80,.86,v0[:,1]/SIZE)*ss(.30,.45,v0[:,2]/SIZE);fl[:,0]*=1-.8*nap*ss(.05,.0,ax)
    E0=A([.040,.060,-.052]);inear=(tag=='ear')&(n[:,2]>.15)&(h0[:,1]>.075)
    c=paint(B,v0/SIZE,h0,n,tag,w_[:,0],TL)
    # lips: where the upper and the lower jaw meet
    lipm=chk&np.isin(tag,['jaw','muzzle'])&(h0[:,2]>.035)&(tag!='nose');E=np.concatenate([B.f[:,[i,(i+1)%4]] for i in range(4)]);E=E[(tag[E[:,0]]=='jaw')!=(tag[E[:,1]]=='jaw')];l=np.zeros(len(v));l[E.ravel()]=1;l*=lipm;EA=np.concatenate([B.f[:,[i,(i+1)%4]] for i in range(4)]);dg=np.bincount(EA.ravel(),minlength=len(v))
    for _ in range(3):l=np.maximum(l,.9*np.minimum(1,2.2*(np.bincount(EA[:,0],l[EA[:,1]],len(v))+np.bincount(EA[:,1],l[EA[:,0]],len(v)))/dg)*lipm)
    pk=(tag=='nose')*1.   # the edge of the bare nose, rounded off
    for _ in range(7):pk=.4*pk+.6*(np.bincount(EA[:,0],pk[EA[:,1]],len(v))+np.bincount(EA[:,1],pk[EA[:,0]],len(v)))/dg
    pk=np.maximum(ss(.34,.62,pk),(tag=='nose')*(ax0<.0016)*(h0[:,1]<-.0165));bare=(pk>.55)|(tag=='claw');skin=c*.55;skin=lerpc(skin,col('#1d1a1c'),np.maximum(pk,tag=='claw'));line=near*ss(.0042,.0014,lo);skin=lerpc(skin,col('#15100e'),line);skin=lerpc(skin,col('#15100e'),near*np.exp(-(((h0-[.0245,.0075,.0545])/[.0055,.0030,.0070])**2).sum(1)));skin=lerpc(skin,col('#1a1416'),l*.95);skin[inear]=lerpc(skin[inear],col('#54493e'),np.full(inear.sum(),.90));skin[torn]=col('#2e2723')
    nn_=np.min(np.linalg.norm(h0[:,None]-A([[.0,-.0175,.190],[.012,-.0175,.188],[.0,-.030,.188]])[None],axis=2),1);tip=chk*ss(.060,.016,nn_);lipn=l.copy()
    for _ in range(4):lipn=np.maximum(lipn,.85*(np.bincount(EA[:,0],lipn[EA[:,1]],len(v))+np.bincount(EA[:,1],lipn[EA[:,0]],len(v)))/dg)
    lipn=lipn*chk;away=h0-A([0,.006,.184]);away=away+[0,-.014,-.022];fl=fl*(1-tip[:,None])+tip[:,None]*away/(np.linalg.norm(away,axis=1)[:,None]+1e-9);ln=ln*(.30+.70*ss(.010,.050,nn_))*(1-.45*lipn);ln=np.maximum(ln,.0030*(tip>.05));ln=ln*np.where(bare|torn,0,1)*(1-near*ss(.0050,.0015,lo));B.length=ln;B.length=ln=ln*np.where(tag=='ear',1-.45*ss(.110,.130,h0[:,1]),1)*(1-.42*np.random.RandomState(4).rand(len(v))**1.6*(ln>.03));lift_=wooled(B);dn=lowered(B);say('withers lowered %.1f mm at most'%(dn.max()*1000));lift_=lift_*(1-.45*ss(.002,.014,dn));lie=ss(-.060,.000,h0[:,1])*ss(-.300,-.100,h0[:,2])*(tag!='ear')*np.maximum(w_[:,0],h0[:,2]<-.06);lift_=lift_*(1-lie)+np.minimum(lift_,.07+.13*tw)*lie;v=B.v;say('wool');wet=np.maximum.reduce([pk,l*.75,line*.8]);m=mat('skin',rough=.62,vc='Col',spec=.3);wetskin(m);fm=mat('fur',rough=.70,vc='Col',spec=.20);fh=mat('furh',rough=.95,vc='Col',spec=.0);B.body(m,skin);a=B.o.data.attributes.new('Wet','FLOAT','POINT');a.data.foreach_set('value',wet.astype(np.float32));ok=(ln>.0014)&~inear&~bare&~torn&~(near&(lo<.0030))&(l<.35);sh=ln<.030
    sl=np.maximum(ln*1.35,.0062-.0036*np.maximum.reduce([tip,lipn,ss(.060,.045,v0[:,1]/SIZE)]));sg=np.clip(ln*.8,.005,.014);hq=.6 if quick else 1
    if os.environ.get('DUMPW'):np.savez('dumpw.npz',v=B.v,v0=v0,n=B.n,f=B.f,c=c,ln=ln,fl=fl,lift=lift_,lie=lie,tw=tw,hm=hm_,h0=h0,w=w_,hd=hd,tag=tag.astype('U6'),btag=B.tag.astype('U6'),rim=rim,top=top_);say('dumped');sys.exit()
    B.fur('fur_short',np.where(ok&sh&~chk,300000,0)*hq,sl,fl,c,fm,rad=.00040,gap=sg,lift=.045,clump=.14,n=6,seed=5,rootd=.18,tipl=.16,alone=.6)
    B.fur('fur_face',np.where(ok&sh&chk,1150000,0)*(.75 if quick else 1),sl*1.12,fl,c,fh,rad=.00027,gap=sg,lift=.045,clump=.14,n=6,seed=6,rootd=.18,tipl=.16,alone=.6);say('short')
    nk=ss(.20,.40,lift_)*(1-lie);rl=np.random.RandomState(24);rg=ss(.120,.080,ax)*ss(.25,.55,n[:,1])*ss(.17,.24,v0[:,2]/SIZE)*ss(.66,.58,v0[:,2]/SIZE)*(~chk);lie_=np.maximum(lie+hm_*rl.normal(0,.30,len(v)),rg);dl=np.where(ok&((ln>.024)|(hm_>.02)&(ln>.007)),330000,0)*(1-.50*hm_)*(1+.7*rg)*(.5 if quick else 1);B.fur('fur_long',dl*(lie_<=.3),ln*1.12,fl,c,fm,rad=.00055 if not quick else .00075,gap=np.clip(ln*.22,.007,.016),lift=lift_,clump=.16+.30*nk,n=9,seed=7,rootd=.22,tipl=.22,sway=.13);B.fur('fur_long_h',dl*(lie_>.3),ln*1.12,fl,c,fh,rad=.00055 if not quick else .00075,gap=np.clip(ln*.22,.007,.016),lift=lift_,clump=.16+.30*nk,n=9,seed=17,rootd=.22,tipl=.22,sway=.13);say('long')
    # single dark, grey and white hairs of every length across the end of the temple fur, so that it has no edge
    rm=np.random.RandomState(23);qk=rm.rand(len(v));mc=np.where((qk<.34)[:,None],A(col('#4a423b')),np.where((qk<.66)[:,None],A(col('#8d8376')),A(col('#cdc5b6'))));B.fur('fur_long_m',np.where(ok,1,0)*hm_*ss(.034,.014,h0[:,1])*220000,.016+.026*rm.rand(len(v)),fl,mc,fh,rad=.00042,gap=.010,lift=np.full(len(v),.13),clump=.10,n=8,seed=19,rootd=.20,tipl=.15,sway=.16,alone=.8)
    # guard hairs with black tips, scattered over back, shoulders and nape, and a few pale ones that soften the change from dark to light
    d_=v0/SIZE;bk=ss(.55,.72,d_[:,1])*(1-.8*ss(.0,-.05,h0[:,1])*w_[:,0]);B.fur('fur_long_g',np.where(ok&(ln>.045),1,0)*bk*(26000 if not quick else 14000),ln*1.30,fl,c*.25,fm,rad=.00050,gap=.014,lift=lift_*1.15,clump=.12,n=9,seed=11,rootd=.0,tipl=.0,sway=.10,alone=.7);B.fur('fur_long_p',np.where(ok&(ln>.040),1,0)*(1-w_[:,0])*16000,ln*1.16,fl,np.tile(A(col('#b9ad98')),(len(v),1)),fm,rad=.00045,gap=.014,lift=lift_,clump=.12,n=9,seed=12,rootd=.3,tipl=.1,sway=.12,alone=.7)
    # the ear: short, dense, pale fur inside, a dark rim, and longer soft tufts along its front edge only
    fe=np.tile([.38,.90,.12],(len(v),1));fe[:,0]*=np.where(x<0,-1,1);et=np.clip((h0[:,1]-.050)/.0855,0,1.1);ms=(abs(h0[:,0])-(.041+.056*et))/I(et,[0,.36,.68,.87,.97],[.0350,.0325,.0232,.0142,.0060]);inner=ss(-.20,-.62,ms);ec=lerpc(lerpc(np.tile(A(col('#64584a')),(len(v),1)),A(col('#b8ab95')),inner),A(col('#3f362e')),ss(.62,.92,abs(ms))*(1-.6*inner))
    B.fur('fur_ear',np.where(inear&~torn,1500000 if not quick else 1000000,0),.0055+.0060*inner,fe,ec,fm,rad=.00026,gap=.005,lift=.10,clump=.08,n=6,seed=9,rootd=.45,tipl=.15,alone=.7,sway=.12)
    B.fur('fur_ear_t',np.where(inear&~torn&(ms<-.42)&(et<.62)&(et>.15),260000,0),np.full(len(v),.020),fe*[1.5,.75,1.3],np.tile(col('#cabfab'),(len(v),1)),fm,rad=.00024,gap=.007,lift=.22,clump=.30,n=8,seed=13,rootd=.30,tipl=.2,sway=.14,alone=.5)
    # a soft fringe under the belly and the breast
    d_=v0/SIZE;bl=(w_[:,0]<.1)*ss(-.45,-.80,n[:,1])*ss(.72,.66,d_[:,1])*ss(.50,.55,d_[:,1])*ss(-.30,-.24,d_[:,2])*ss(.50,.42,d_[:,2]);dw=fl*[1,.35,1]+[0,-.75,0]
    B.fur('fur_long_b',np.where(bl>.05,120000,0)*bl,.022+.030*bl,dw,lerpc(c,A(col('#cfc3ae')),.45),fm,rad=.00050,gap=.012,lift=1.15,clump=.30,n=8,seed=15,rootd=.25,tipl=.2,sway=.18,alone=.5)
    B.dbg=dict(v=B.v,v0=v0,n=B.n,f=B.f,tag=tag,h0=h0,ln=ln,fl=fl,lift=lift_)
    eyeballs(B,'#7d6430',.23,'#1c1512',1.75)
    q=next(x for x in bpy.data.materials['eye'].node_tree.nodes if x.type=='BSDF_PRINCIPLED').inputs;q['Coat Weight'].default_value=.30;q['Specular IOR Level'].default_value=.20;return B
if __name__=='__main__' and sys.argv[-1] in('save','wolf'):
    B=pelt_(wolf(),True);save(B,'wolf');say('saved',sum(len(o.data.vertices) for o in bpy.data.objects if o.type=='MESH'));sys.exit()
if __name__=='__main__' and sys.argv[-1]=='wool':   # the coat's thickness alone, in grey: quick, for the outline
    from neutral import *
    from robin import close
    B=wolf();m=mat('clay',CLAY,.62,spec=.35);a=B.v.copy();wooled(B);print('>> thickest',np.linalg.norm(B.v-a,axis=1).max());np.savez('woolcache.npz',v0=a,v=B.v,n=B.n,f=B.f,tag=B.tag,off=B.field(B.v),h=frames(B,B.HF)[0],hd=frames(B,B.HF)[1]);B.body(m,np.zeros((len(B.v),3))+.36);eyeballs(B,'#8a6224',.34,'#2a201a',1.35);close('woolw',B,((0,.92,1.35,110,.70,0),(-35,.92,1.35,110,.68,0),(-90,.92,1.9,85,.40,0),(-150,.95,1.6,110,.55,0)),1.1,(0,.9,1.2),smp=6);sys.exit()
if __name__=='__main__' and sys.argv[-1]=='dump':
    NM=[];f_=Beast.fur
    def fur(s,name,*a_,**k_):NM.append(name);return f_(s,name,*a_,**k_)
    Beast.fur=fur;B=pelt_(wolf(),True);D=dict(B.dbg)
    for n_,P in zip(NM,B.furs):
        k=(P[:,0,1]>.95)&(P[:,0,2]>.5);D['P_'+n_]=P[k].astype(np.float32)
    np.savez('dump.npz',names=NM,**D);say('dumped');sys.exit()
if __name__=='__main__' and sys.argv[-1]=='coatf':
    from robin import close
    B=pelt_(wolf(),True);np.savez('dumpf.npz',**B.dbg);close('wolff',B,((0,.92,1.35,110,.70,0),(-35,.92,1.35,110,.68,0)),1.1,(0,.9,1.2),smp=12);sys.exit()
if __name__=='__main__' and sys.argv[-1]=='coatt':
    from robin import close
    B=pelt_(wolf(),True);close('wolft',B,((0,.92,1.35,110,.70,0),(-35,.90,1.35,110,.66,0),(-90,.50,4.7,85,0,0),(-150,.72,3.0,85,.30,0)),1.1,(0,.9,1.2),smp=10);sys.exit()
if __name__=='__main__' and sys.argv[-1]=='coatu':   # under the ear: from the side, from behind, and the two views it must not spoil
    from robin import close
    B=pelt_(wolf(),True);close('wolfu',B,((-90,.90,1.5,110,.60,0),(-150,.90,1.5,110,.56,0),(-35,.92,1.35,110,.68,0),(-40,.84,2.4,110,.40,0)),1.1,(0,.9,1.2),smp=14);sys.exit()
if __name__=='__main__' and sys.argv[-1]=='coatn':
    from robin import close
    B=pelt_(wolf(),True);close('wolfn',B,((-32,.90,.95,110,.80,0),(0,.90,.95,110,.80,0),(-90,.90,.95,110,.80,0),(-20,.865,.48,110,.88,0)),1.1,(0,.9,1.2),smp=24);sys.exit()
if __name__=='__main__' and sys.argv[-1].startswith('coat'):
    from robin import close
    B=pelt_(wolf(),True);close('wolf',B,((-32,1.02,1.75,110,.84,0),(0,1.02,1.75,110,.84,0)) if sys.argv[-1]=='coatq' else ((-90,.50,4.7,85,0,0),(-40,.50,4.7,85,0,0),(-150,.50,4.7,85,0,0),(0,.50,4.7,85,0,0),(-30,.90,1.15,110,.74,0),(-35,.10,1.3,85,.41,0),(0,.92,1.35,110,.70,0),(-35,.92,1.35,110,.68,0),(-90,.90,1.5,110,.60,0),(-150,.90,1.5,110,.56,0)),1.1,(0,.9,1.2));sys.exit()
if __name__=='__main__':
    from neutral import *
    FULL=sys.argv[-1]=='full';B=wolf();B.body(mat('clay',CLAY,.62,spec=.35),np.zeros((len(B.v),3))+.36);eyeballs(B,'#8a6224',.34,'#2a201a',1.35);ey=[o for o in bpy.data.objects if o.name.split('.')[0]=='eye'];EV=[];EF=[];k_=0
    for o in ey:q=np.array([p.co[:] for p in o.data.vertices]);EV.append(np.c_[q[:,0],q[:,2],-q[:,1]]);EF.append(np.array([p.vertices[:] for p in o.data.polygons])+k_);k_+=len(q)
    np.savez(OUT+'wolf_grey.npz',eye_v=np.concatenate(EV),eye_f=np.concatenate(EF),v=B.v,f=B.f,tag=B.tag.astype('U6'),names=[b[0] for b in B.bones],at=A([b[2] for b in B.bones],float));neutral(1.1,24 if FULL else 8,(0,.8,1.05));N=[]
    for i,(a,z,d,l,c) in enumerate(((-90,.62,5.4,85,0),(-40,.62,5.4,85,0),(-150,.62,5.4,85,0),(-30,1.0,2.1,110,.82),(-90,1.0,2.1,110,.82),(0,1.0,2.1,110,.82),(-38,.09,1.3,85,.47),(-30,1.03,1.15,110,.90),(0,1.02,1.15,110,.90),(-35,1.04,.62,110,.93),(180,.72,2.6,110,-.42))):
        if not FULL and i in(1,3,5):continue
        turn(a);e=bpy.data.objects['TURN'];r=math.radians(a);c=c*SIZE;z=z*SIZE;l=l/SIZE;e.location=(-math.sin(r)*c,math.cos(r)*c,0);n=f'g_wolf_{i}.png';shot(n,0,z,d,l,760,600);N.append(n)
    tile('g_wolf.jpg',N,3 if FULL else 2);say('drawn')
