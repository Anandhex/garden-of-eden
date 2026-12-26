"""the animals of the later lands, on the bodies already made. usage: b.sh lands.py camel ; python3 lands_heads.py first"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from quad import *
import hoof as HO,canine as CA,small as SM,birds as BI,monster as MO
Shp=HO.Shape;HK,CK,SK_,BK=HO.KINDS,CA.KINDS,SM.KINDS,BI.KINDS;horn=HO.horn;plain=HO.plain;Y=HO.Y;CY=CA.Y
# ---------------------------------------------------------------- hoofed
def spiral(c,r0,r1,a0,a1,out,w0,w1,n=11):
    """a horn that winds: about c, from r0 to r1, from angle a0 to a1 (0 is up, going back), moving out"""
    P=[]
    for i in range(n):
        t=i/(n-1);a=math.radians(a0+(a1-a0)*t);r=r0+(r1-r0)*t;w=w0+(w1-w0)*t**1.6;P.append((c[0]+out*t,c[1]+r*math.cos(a),c[2]-r*math.sin(a),w*.85,w))
    return P
def bignose(B):
    B.tube([(0,1.505,.925,.040,.036),(0,1.490,.985,.043,.042),(0,1.455,1.035,.041,.044),(0,1.418,1.058,.034,.034),(0,1.400,1.060,.026,.018)],'head',.020,'muzzle')
def camelpaint(p):
    a,b,l=map(col,('#c29a66','#8d6a42','#dcc096'));N=len(p.v);c=np.tile(a,(N,1))*(1+.06*p.wob)[:,None];c=lerpc(c,b,.75*ss(1.12,1.26,p.y+.02*p.wob)*(p.z<.35));c=lerpc(c,b,.6*ss(.40,.55,p.z)*ss(1.05,.92,p.y));c=lerpc(c,l,.6*ss(.60,.45,p.y));c=lerpc(c,b*.8,.7*(p.z<-.66)*ss(.62,.52,p.y))
    H=np.tile(a*1.05,(N,1));H=lerpc(H,l,.7*ss(.98,1.04,p.hz));H=lerpc(H,b,.7*ss(1.565,1.60,p.hy)*(p.hz<.86));H=lerpc(H,b,.5*(p.tag=='ear'));return c*(1-p.w)+H*p.w
def gazpaint(p):
    t,d,w=map(col,('#c08a54','#4a3022','#f2eadc'));N=len(p.v);c=np.tile(t,(N,1));c=lerpc(c,t*.8,.5*ss(1.05,1.12,p.y));trunk=(p.z<.42)*(p.z>-.55);e=.885+.05*np.clip(p.z,-.5,.5);c=lerpc(c,w,.97*ss(e+.004,e-.012,p.y)*trunk);c=lerpc(c,d,.95*np.exp(-((p.y-e-.026)/.026)**4)*ss(.42,.34,p.z)*ss(-.46,-.36,p.z)*(p.ax>.07));c=lerpc(c,w,.95*ss(-.555,-.60,p.z-.10*(p.ax-.04))*ss(.76,.84,p.y));c=lerpc(c,d,.95*(p.z<-.655));c=lerpc(c,w,.8*ss(.45,.52,p.z)*ss(.055,.035,p.ax)*(p.n[:,1]<.1))
    H=np.tile(t*1.03,(N,1));H=lerpc(H,w,.9*np.exp(-((p.hx-.030)/.009)**2)*(p.hz>.87)*(p.hy>1.45));H=lerpc(H,d,.9*np.exp(-((p.hy-(1.505-.35*(p.hz-.88)))/.008)**2)*(p.hz>.875)*(p.hz<1.03)*(p.hx>.018));H=lerpc(H,w,.9*ss(1.455,1.435,p.hy)*(p.hz>.84));H=lerpc(H,d,.7*ss(.018,.008,p.hx)*(p.hz>1.0)*(p.hy>1.44));H=lerpc(H,w*.9,p.inear*.9);return c*(1-p.w)+H*p.w
def reinpaint(p):
    b,d,w=map(col,('#6d5949','#43352c','#d9cfc0'));N=len(p.v);c=np.tile(b,(N,1))*(1+.10*p.wob)[:,None];c=lerpc(c,d,.55*ss(1.02,1.12,p.y)*(p.z<.4));c=lerpc(c,w,.93*ss(.36,.50,p.z+.04*p.wob)*(p.y>.80));c=lerpc(c,w,.5*ss(.90,.80,p.y)*np.exp(-((p.y-.86)/.04)**2)*(p.z<.4));c=lerpc(c,d,.8*ss(.66,.50,p.y));c=lerpc(c,w,.9*ss(.13,.08,p.y+.01*p.wob));c=lerpc(c,w,.95*ss(-.565,-.61,p.z)*(p.y>.74))
    H=np.tile(b*.95,(N,1));H=lerpc(H,d,.5*ss(.03,.01,p.hx)*(p.hy>1.47));H=lerpc(H,w,.9*ss(1.015,1.04,p.hz));H=lerpc(H,w,.6*p.near*np.exp(-((p.lo-.004)/.010)**2));H=lerpc(H,w*.8,.7*p.inear);return c*(1-p.w)+H*p.w
REIN=[[(.024,1.566,.792,.0145,.0145),(.050,1.640,.720,.0130,.0130),(.110,1.760,.640,.0120,.0125),(.165,1.900,.625,.0115,.0125),(.180,2.030,.690,.0100,.0130),(.165,2.110,.770,.0070,.0080)],
 [(.026,1.585,.800,.0105,.0110),(.026,1.625,.875,.0095,.0170),(.020,1.650,.945,.0070,.0290),(.016,1.690,.985,.0050,.0180)],[(.040,1.625,.735,.0095,.0095),(.090,1.690,.815,.0085,.0100),(.110,1.750,.885,.0070,.0170),(.108,1.810,.910,.0045,.0080)],
 [(.112,1.765,.640,.0080,.0080),(.135,1.800,.555,.0050,.0050)],[(.175,1.980,.660,.0085,.0085),(.205,2.060,.640,.0065,.0065),(.212,2.130,.660,.0040,.0040)],[(.180,2.045,.700,.0080,.0080),(.200,2.130,.735,.0060,.0060),(.200,2.190,.770,.0040,.0040)],[(.108,1.790,.900,.0060,.0060),(.128,1.850,.930,.0040,.0040)]]
HOOF=dict(
 camel=dict(pre=Shp(y=Y(0,.060,.43,.80,.95,1.16,1.43,2.05),z=((-.7,.44,.9),(-.72,.46,.96)),x=1.40,r=1.08),hump=((0,1.085,-.10),(.082,.180,.275)),humpb='spine',hoof=1.75,hoofc='#7d5f42',neck=[(0,.965,.46,.098,.150),(0,.985,.615,.074,.108),(0,1.080,.745,.060,.084),(0,1.225,.810,.053,.072),(0,1.330,.830,.051,.066)],nod=2,head=1.36,hpre=Shp(x=1.10,r=1.06,z=((.80,.95,1.06),(.80,.925,1.000))),ear=(.088,1.600,.748),eye=.0215,mane=.75,fur=1.25,tail=[(0,1.0,-.625),(0,.92,-.68),(0,.78,-.69),(0,.62,-.685)],tails=4,tailr=.7,brush=(.018,.070),nosec='#6a4a3a',iris='#3a2212',paint=camelpaint),
 gazelle=dict(HK['roe_deer'],pre=Shp(y=Y(0,.05,.325,.615,.725,.87,1.045,1.44),x=.80,r=.80),head=.92,horns=horn((.022,1.572,.805,.0120,.0135),(.036,1.650,.770,.0112,.0125),(.062,1.735,.705,.0095,.0110),(.075,1.815,.655,.0070,.0080),(.066,1.880,.655,.0035,.0040)),hornc=('#2e2723','#5a4a3e','#3a302a'),rings=170,burr=0,mane=.16,fur=.8,ear=(.135,1.640,.735),eye=.0245,tail=[(0,.985,-.625),(0,.92,-.665),(0,.84,-.68)],brush=(.022,.045),paint=gazpaint),
 saiga=dict(HK['wild_goat'],pre=Shp(y=Y(0,.050,.255,.475,.575,.77,.985,1.32),z=((-.7,.44,.9),(-.62,.43,.86)),x=1.12,r=.92),hoof=.95,nod=10,head=1.16,headx=bignose,eye=.0225,iris='#5a3418',pupil=.6,horns=horn((.022,1.572,.800,.0125,.0135),(.034,1.660,.775,.0115,.0125),(.052,1.750,.735,.0100,.0110),(.056,1.830,.715,.0075,.0085),(.046,1.895,.725,.0035,.0040)),hornc=('#b08a4e','#e2c184','#4a3626'),rings=200,beard=0,mane=.55,fur=1.7,ear=(.110,1.580,.740),nosec='#8a6a58',paint=plain('#c7a576','#a07c50','#efe6d4',head='#c0a07a',muzz='#a88a6c',rump='#efe6d4',ears='#b08e64')),
 ibex=dict(HK['wild_goat'],pre=Shp(y=Y(0,.052,.235,.44,.54,.765,1.03,1.38),z=((-.7,.44,.9),(-.60,.42,.86)),x=1.30,r=1.14),horns=[spiral((.022,1.462,.575),.240,.300,-64,84,.115,.0310,.0080,12)],hornc=('#5a4a3a','#9a8464','#4a3c30'),rings=78,beard=.060,paint=plain('#94795a','#5c4634','#cdb997',legs='#4a372a',neck='#7c6248',mask='#6a5038',legy=.46)),
 bighorn_sheep=dict(HK['wild_goat'],pre=Shp(y=Y(0,.052,.255,.47,.57,.79,1.04,1.40),z=((-.7,.44,.9),(-.62,.43,.87)),x=1.32,r=1.12),head=1.14,iris='#c0923a',horns=[spiral((.034,1.545,.735),.075,.098,-40,290,.100,.0400,.0080,20)],hornc=('#7c6448','#b89a70','#8a7050'),rings=105,beard=0,mane=.30,fur=1.2,ear=(.105,1.545,.715),tail=[(0,1.0,-.625),(0,.95,-.655),(0,.89,-.665)],brush=(.025,.03),paint=plain('#8b6a4a','#5f4530','#d8c8aa',rump='#f2ead8',muzz='#e8dcc6',legs='#5a4232',legy=.46)),
 reindeer=dict(HK['red_deer'],pre=Shp(y=Y(0,.055,.30,.555,.67,.89,1.12,1.60),x=1.18,r=1.10),hoof=1.45,neck=[(0,.985,.44,.098,.170),(0,1.065,.570,.086,.145),(0,1.150,.690,.072,.118),(0,1.235,.790,.062,.092),(0,1.285,.845,.058,.078)],nod=8,head=1.12,hpre=Shp(x=1.10,r=1.06),ear=(.128,1.590,.735),horns=REIN,hornc=('#5a4636','#a88c6a','#d8c6a4'),burr=0,mane=1.0,fur=1.5,hfur=1.3,tail=[(0,.985,-.625),(0,.94,-.665),(0,.88,-.68)],brush=(.045,.05),paint=reinpaint))
for o in HOOF.values():o['tuck']=1
# ---------------------------------------------------------------- dogs, foxes and cats
def jackalpaint(p):
    t,d,w,b=map(col,('#b58a55','#4a423d','#efe3cc','#2a2320'));N=len(p.v);c=np.tile(t,(N,1));sad=p.y-np.interp(p.z,[-.6,0,.35,.55],[.75,.72,.74,.86])+.03*p.wob;c=lerpc(c,d,.88*ss(-.01,.05,sad));c=lerpc(c,w*.8,.30*ss(.1,.7,np.sin(p.z*60+p.y*45))*ss(.0,.07,sad));c=lerpc(c,w,.75*ss(.62,.55,p.y)*(p.z<.4)*(p.z>-.35));c=lerpc(c,w,.85*ss(.10,.05,p.ax)*ss(.46,.60,p.z)*(p.n[:,1]<.2));t_=ss(-.56,-.64,p.z);c=lerpc(c,t*.85,t_);c=lerpc(c,b,t_*ss(-.92,-1.0,p.z)*.9);return c*(1-p.w)+CA.headpaint(p,t*.98,w,mask=t*.75,ear=t*.8)*p.w
def whitefox(p):
    w,s=map(col,('#f1efea','#cfd3d8'));N=len(p.v);c=np.tile(w,(N,1))*(1+.03*p.wob)[:,None];c=lerpc(c,s,.6*ss(.66,.50,p.y));return c*(1-p.w)+CA.headpaint(p,w,w,ear=s)*p.w
def rosettes(base,back,light,dark,r,gap,tip=None,heart=None,solid=(.47,.60)):
    """rings of dark flecks on the body, whole spots on the legs and head"""
    def f(p):
        a,k,l,d=map(col,(base,back,light,dark));N=len(p.v);c=np.tile(a,(N,1))*(1+.05*p.wob)[:,None];c=lerpc(c,k,.5*ss(.78,.90,p.y));c=lerpc(c,l,.92*ss(.63,.55,p.y)*(p.y>.48)*(p.z<.45)*(p.z>-.40)*ss(.13,.08,p.ax));c=lerpc(c,l,.92*ss(.10,.05,p.ax)*ss(.46,.58,p.z)*(p.n[:,1]<.2));c=lerpc(c,l,.55*ss(.45,.2,p.y))
        rs=np.random.RandomState(6);Q=np.c_[p.ax,p.y,p.z];cand=Q[rs.permutation(np.where(p.hd<.4)[0])[:6000]];S=[]
        for q in cand:
            if not S or np.min(np.linalg.norm(A(S)-q,axis=1))>gap*(.62 if q[1]<solid[0] or q[2]<-.62 else 1):S.append(q)
        S=A(S);D=np.full(N,9.);I=np.zeros(N,int)
        for i,q in enumerate(S):
            e=np.linalg.norm(Q-q,axis=1);m=e<D;D[m]=e[m];I[m]=i
        rr=r*(.85+.3*rs.rand(len(S)))[I];u=Q-S[I];an=np.arctan2(u[:,1],u[:,2]);ring=np.exp(-((D-rr)/(r*.30))**2)*ss(-.75,-.25,np.sin(an*3+I*1.7)+.35*np.sin(an*5+I));dot=ss(rr*.70,rr*.45,D);leg=ss(solid[1],solid[0],p.y)*(p.z>-.62)
        if heart:c=lerpc(c,col(heart),.55*ss(rr*.95,rr*.6,D)*(1-leg)*(1-p.hd))
        c=lerpc(c,d,.93*np.maximum(ring*(1-leg),dot*leg)*(1-p.hd));c=lerpc(c,d,.55*ss(rr*.22,rr*.10,D)*(1-leg)*(1-p.hd)*(1 if heart else 0))
        t=ss(-.60,-.66,p.z);c=lerpc(c,d,.85*t*ss(.2,.6,np.sin((p.z-p.y*.5)*40)))
        if tip is not None:c=lerpc(c,d,.9*t*ss(tip+.03,tip-.03,p.z))
        H=np.tile(a*1.03,(N,1));V_=np.c_[p.hx,p.hy,p.hz];hv=V_[rs.permutation(np.where((p.hd>.5)&(p.hy>1.17)&(p.hz<1.03))[0])[:2500]];T=[]
        for q in hv:
            if not T or np.min(np.linalg.norm(A(T)-q,axis=1))>.030:T.append(q)
        dh=np.min([np.linalg.norm(V_-q,axis=1) for q in T],0);H=lerpc(H,d,.88*ss(.0100,.0060,dh)*(p.hy>1.165));H=lerpc(H,l,.92*ss(1.150,1.120,p.hy)*ss(.93,.98,p.hz));H=lerpc(H,l,.75*spot(p.h,[.030,1.205,.985],[.016,.010,.02]));H=lerpc(H,l,.6*spot(p.h,[.055,1.135,.985],[.02,.012,.03]));wk=p.hy-1.108;H=lerpc(H,d,.6*ss(.4,.8,np.sin(wk*380))*spot(p.h,[.035,1.108,1.10],[.02,.018,.04]));H=lerpc(H,d,.75*(p.tag=='ear')*(~p.inear));H=lerpc(H,l*.85,p.inear*.8);return c*(1-p.w)+H*p.w
    return f
BIG=dict(CA.CAT,slit=1.,pupil=.40,nose='#7a4a42')
CAN=dict(
 jackal=dict(CK['fox'],pre=Shp(y=CY(0,.055,.250,.440,.605,.715,.840,1.05),x=.84,r=.84),head=.86,ears=1.40,fur=.60,tail=[(0,.765,-.60),(0,.69,-.69),(0,.57,-.77),(0,.46,-.83),(0,.38,-.87)],tailr=.9,brush=.70,iris='#c08a34',paint=jackalpaint),
 snow_fox=dict(CK['fox'],pre=Shp(y=CY(0,.05,.185,.315,.475,.590,.730,.95),x=.98,r=.98),hpre=Shp(z=((.9,1.0,1.1,1.2),(.9,.985,1.072,1.150)),x=1.0,r=.96),head=.92,ears=.82,fur=1.15,paw=.92,iris='#8a5a24',nose='#1d1a1c',brush=1.40,paint=whitefox),
 snow_leopard=dict(BIG,pre=Shp(y=CY(0,.065,.235,.415,.60,.735,.89,1.12),z=((-1.52,-.62,0,.46,1.1),(-1.42,-.53,0,.40,1.04)),x=1.20,r=1.14),head=1.20,ears=.72,paw=1.15,fur=.95,iris='#a9b89a',white='#8a9a7a',tail=[(0,.755,-.60),(0,.66,-.74),(0,.52,-.92),(0,.46,-1.16),(0,.52,-1.38),(0,.64,-1.52)],tailr=1.35,brush=.95,paint=rosettes('#c4c0b6','#a7a49c','#f1eee7','#38363a',.036,.098,-1.42)),
 jaguar=dict(BIG,pre=Shp(y=CY(0,.070,.250,.440,.625,.765,.925,1.15),z=((-1.52,-.62,0,.46,1.1),(-1.42,-.53,0,.40,1.04)),x=1.46,r=1.32),hpre=Shp(z=((.88,.96,1.10,1.20),(.885,.958,1.030,1.080)),y=((1.0,1.10,1.17,1.3),(1.00,1.105,1.17,1.29)),x=1.12,r=1.02),head=1.17,ears=.72,paw=1.08,fur=.38,iris='#c8a23a',white='#8a7a30',tail=[(0,.765,-.60),(0,.69,-.72),(0,.56,-.86),(0,.47,-1.02),(0,.50,-1.16)],tailr=.85,brush=.32,paint=rosettes('#c98f45','#a86c2e','#f0e4cc','#241a16',.043,.112,-1.10,'#a66a2c')))
# ---------------------------------------------------------------- others on four legs
QF,QH,two=SM.QF,SM.QH,SM.two
def white(p):
    w,s=map(col,('#efe9da','#cfc4aa'));N=len(p.v);c=np.tile(w,(N,1))*(1+.05*p.wob)[:,None];c=lerpc(c,s,.55*ss(.46,.25,p.y));H=np.tile(w*1.01,(N,1));H=lerpc(H,s,.35*ss(.09,.14,p.hz));H=lerpc(H,s*.85,.6*p.inear);return c*(1-p.w)+H*p.w
def hareWhite(p):
    w,s,b=map(col,('#f3f1ec','#d3d6d9','#2c2726'));N=len(p.v);c=np.tile(w,(N,1))*(1+.03*p.wob)[:,None];c=lerpc(c,s,.5*ss(.42,.30,p.y));H=np.tile(w,(N,1));e=p.tag=='ear';top=p.v[e][:,1].max();H=lerpc(H,b,.95*e*ss(top-.10,top-.065,p.v[:,1]));return c*(1-p.w)+H*p.w
def tapirpaint(p):
    k,w=map(col,('#2b2829','#d8d4cc'));N=len(p.v);c=np.tile(k,(N,1))*(1+.06*p.wob)[:,None];m=ss(.20,.14,p.z+.02*p.wob)*ss(.36,.43,p.y+.05*np.clip(-p.z,0,1));c=lerpc(c,w,.97*m);H=np.tile(k*1.1,(N,1));e=p.tag=='ear';H=lerpc(H,w,.9*e*ss(p.v[e][:,1].max()-.03,p.v[e][:,1].max()-.012,p.v[:,1]));return c*(1-p.w)+H*p.w
def flat(B,tl):   # a beaver's tail
    B.tube([(0,tl[0][1],tl[0][2]+.03,.075,.050),(0,tl[1][1],tl[1][2],.085,.030),(0,tl[3][1],tl[3][2],.120,.022),(0,tl[4][1],tl[4][2],.118,.019),(0,tl[-1][1],tl[-1][2]-.02,.070,.013)],[(0,'tail0'),(.3,'tail2'),(.65,'tail4')],.02,'tail',18)
def cape(p):
    f=two('#8a6d4a','#c9b592',.40,.05,back='#6f5538',legs='#7f6547',head='#8f7350',muzz='#e0a892',ear='#d09a86',tail='#7a6042',ring='#dba590',chest='#cbb795')(p);return lerpc(f,col('#dba48e'),.92*p.w[:,0]*ss(1.,.80,np.hypot(p.hx/.066,(p.hy+.008)/.060))*(p.hz>.035))
SML=dict(
 polar_bear=dict(SK_['bear'],trunk=[(.72,.60,.14,.18),(.72,.42,.215,.260),(.69,.12,.245,.268),(.71,-.18,.258,.275),(.73,-.42,.245,.265),(.70,-.545,.175,.205)],neck=[(.76,.50,.185,.205),(.83,.70,.155,.170),(.88,.86,.132,.142),(.91,.99,.115,.120)],lumps=[],at=(0,.94,1.07),hs=1.50,nod=5,skull=(.076,.070,.096),muzzle=[(-.004,.060,.050,.045),(-.012,.110,.040,.037),(-.017,.155,.033,.030),(-.019,.178,.026,.023)],jaw=[(-.052,.030,.043,.026),(-.055,.090,.032,.019),(-.052,.148,.021,.013)],ear=((.062,.054,-.022),(.62,1,-.05),.032,.023,'round'),mouth=[(.06,-.038),(.12,-.039),(.175,-.034)],clawc='#2a2624',iris='#2a1810',inear='#8a7c70',hair=dict(top=.075,side=.070,belly=.085,neck=.075,leg=.055,foot=.020,face=.011,crown=.022,ruff=.045,tail=.05),paint=white),
 marmot=dict(f=QF(.115,.27,.27),h=QH(.130,.28,-.29),trunk=[(.35,.42,.10,.12),(.35,.29,.170,.175),(.36,.04,.205,.200),(.36,-.20,.215,.205),(.35,-.39,.165,.165),(.32,-.52,.08,.09)],neck=[(.39,.36,.145,.145),(.43,.46,.125,.125),(.47,.54,.108,.108)],fr=(.052,.046,.034,.29,1.05),hr=(.075,.048,.034,-.32,1.10),claw=1.4,at=(0,.525,.60),hs=1.30,nod=5,skull=(.082,.070,.088),cheek=(.050,-.028,.022,.042,.044,.050),muzzle=[(-.010,.056,.050,.042),(-.018,.088,.040,.033),(-.020,.110,.029,.024)],jaw=[(-.050,.030,.044,.024),(-.050,.070,.030,.015),(-.046,.094,.018,.010)],nose=.0175,teeth=(-.042,.098,.011),ear=((.064,.046,-.020),(.75,1,-.05),.028,.024,'round'),k=.9,eye=((.050,.018,.062),.0165,(.80,.10,.80),(.72,-.68)),mouth=[(.05,-.036),(.08,-.037),(.11,-.034)],tail=[(.33,-.50),(.31,-.62),(.28,-.74),(.27,-.84)],tails=6,tailr=(.045,.028),whisk=.070,hair=dict(top=.050,side=.050,belly=.040,neck=.050,leg=.022,foot=.008,face=.009,crown=.018,ruff=.036,tail=.080),iris='#20120c',paint=two('#a0855f','#b88c58',.24,.07,back='#6d5a45',legs='#b48a56',head='#5c4a3a',muzz='#d9cbb2',tail='#8a6c48',tailtip='#2c2420',chest='#bd945e',ear='#7a6248')),
 beaver=dict(f=QF(.125,.25,.30),h=QH(.140,.27,-.30),trunk=[(.34,.46,.11,.13),(.35,.32,.180,.185),(.37,.05,.220,.225),(.38,-.20,.235,.240),(.34,-.42,.180,.180),(.27,-.56,.09,.08)],neck=[(.39,.38,.155,.155),(.44,.48,.135,.132),(.48,.56,.115,.112)],fr=(.052,.044,.032,.32,1.00),hr=(.080,.052,.036,-.33,1.45),claw=1.0,at=(0,.535,.625),hs=1.34,nod=5,skull=(.082,.074,.092),cheek=(.050,-.030,.022,.042,.046,.052),muzzle=[(-.010,.058,.052,.046),(-.018,.094,.043,.038),(-.021,.120,.032,.029)],jaw=[(-.054,.030,.045,.024),(-.056,.074,.031,.016),(-.052,.102,.020,.011)],nose=.0225,teeth=(-.044,.108,.018),ear=((.068,.044,-.028),(.80,.90,-.05),.024,.022,'round'),eye=((.050,.020,.066),.0140,(.75,.10,.85),(.68,-.66)),mouth=[(.05,-.040),(.08,-.041),(.12,-.038)],tail=[(.23,-.50),(.12,-.62),(.055,-.78),(.045,-.98),(.045,-1.10)],tails=6,tailr=(.050,.014),extra=flat,bare=['tail'],tailc='#4a3f3a',whisk=.070,hair=dict(top=.050,side=.050,belly=.040,neck=.050,leg=.018,foot=.006,face=.009,crown=.020,ruff=.034,tail=.004),long=dict(clump=.80,lift=.12),iris='#1c100a',clawc='#3a302a',paint=two('#6f4527','#8f6540',.22,.07,back='#50301c',legs='#3f2a20',head='#77492a',muzz='#8a5f3e',ear='#3e2a1e',tail='#4a3f3a',chest='#87592f')),
 tapir=dict(SK_['pig'],trunk=[(.66,.60,.12,.17),(.67,.44,.195,.235),(.65,.12,.225,.255),(.66,-.18,.232,.258),(.70,-.42,.215,.234),(.69,-.535,.155,.180)],f=QF(.145,.56,.42),h=QH(.150,.60,-.44),neck=[(.73,.50,.165,.205),(.78,.64,.140,.175),(.82,.77,.122,.145),(.84,.86,.108,.122)],at=(0,.865,.92),hs=1.45,nod=8,skull=(.070,.082,.102),cheek=(.042,-.036,.016,.034,.046,.056),muzzle=[(-.008,.070,.046,.052),(-.018,.120,.037,.042),(-.034,.165,.030,.032),(-.062,.196,.026,.025),(-.088,.204,.022,.018)],jaw=[(-.064,.030,.042,.027),(-.070,.085,.030,.019),(-.070,.134,.020,.012)],disc=0,nose=.015,ear=((.054,.062,-.022),(.45,1,-.02),.066,.032,'round'),fold=0,eye=((.047,.016,.066),.0150,(.85,.02,.75),(.62,-.62)),mouth=[(.04,-.046),(.09,-.054),(.14,-.060)],tail=[(.70,-.65),(.66,-.70),(.62,-.71)],tails=2,tailr=(.026,.014),sparse=5200,iris='#2a1810',white='#1c120e',nosec='#4a4242',inear='#6a5a58',paint=tapirpaint),
 monkey=dict(f=QF(.115,.56,.30),h=QH(.115,.53,-.28),trunk=[(.62,.42,.08,.10),(.62,.29,.138,.150),(.59,.06,.132,.142),(.57,-.16,.130,.140),(.55,-.32,.118,.125),(.53,-.42,.06,.07)],neck=[(.67,.34,.108,.112),(.73,.42,.094,.096),(.78,.48,.084,.086)],fr=(.050,.040,.028,.31,1.05),hr=(.066,.042,.028,-.32,1.18),claw=.35,at=(0,.875,.530),hs=1.42,nod=2,skull=(.080,.080,.078),cheek=(.044,-.034,.026,.038,.040,.044),muzzle=[(-.026,.050,.046,.036),(-.034,.078,.038,.030),(-.038,.096,.030,.022)],jaw=[(-.058,.026,.042,.022),(-.060,.060,.032,.016),(-.056,.082,.022,.011)],nose=.0120,ear=((.076,.010,-.004),(1,.45,-.20),.036,.028,'round'),brows=.9,eye=((.0300,.010,.0690),.0165,(.25,.0,1),(.74,-.70)),mouth=[(.04,-.046),(.07,-.049),(.10,-.047)],tail=[(.56,-.40),(.62,-.54),(.66,-.72),(.60,-.92),(.48,-1.06),(.40,-1.16)],tails=6,tailr=(.026,.013),bare=['muzzle'],under=.80,hair=dict(top=.045,side=.042,belly=.032,neck=.050,leg=.024,foot=.006,face=.005,crown=.026,ruff=.048,tail=.030),iris='#7a4a1e',nosec='#a8705e',inear='#c98a78',paint=cape),
 snow_hare=dict(SK_['hare'],ear=((.032,.060,-.030),(.20,1,-.30),.225,.036,'long'),hair=dict(top=.050,side=.048,belly=.048,neck=.052,leg=.026,foot=.022,face=.010,crown=.022,ruff=.034,tail=.060),iris='#5a3a1e',inear='#d8b8ac',nosec='#6a5450',paint=hareWhite))
# ---------------------------------------------------------------- snakes
def rattle(B,q):
    C,L,rad,bone,_=q
    for i in range(7):t=.945+.0088*i;c=A([np.interp(t,L,C[:,j]) for j in range(3)]);r=.0230*(1-.07*i);B.ball(c,(r,r,.0125),bone(.98),.003,'horn')
def patches(base,dark,belly,kind,pc,edge,head,cap=None,tail=None):
    """blotches along the back: diamonds, saddles, or a net"""
    f0=MO.snakepaint(base,dark,belly,head=head)
    def f(p):
        c=f0(p);t=p.o['B'].along(p.v);up=(p.n[:,1]>-.25)*(1-p.hd);u=np.mod(p.z,kind[1])/kind[1]-.5;x=p.ax/kind[2]
        d=np.abs(u)*2+x if kind[0]=='diamond' else np.hypot(u*2.1,x*(1+.35*np.sin(p.z*19)))
        c=lerpc(c,col(edge),.95*ss(1.12,1.0,d)*up);c=lerpc(c,col(pc),.96*ss(.88,.76,d)*up);c=lerpc(c,col(base),.55*ss(.32,.15,d)*up*(kind[0]=='diamond'))
        s=np.hypot((np.mod(p.z+kind[1]/2,kind[1])/kind[1]-.5)*2.4,(p.ax-kind[2]*1.35)/(kind[2]*.42));c=lerpc(c,col(pc),.75*ss(1.,.7,s)*up*(p.n[:,1]<.55))
        H=(p.hd>.5)*1.;c=lerpc(c,col(cap or dark),.85*H*np.exp(-((p.hy-.012+.10*np.clip(.03-p.hz,0,.2))/.010)**2)*(p.hx>.018)*(p.hz<.05))
        if tail:c=lerpc(c,col('#efe8da'),.9*ss(.865,.885,t));c=lerpc(c,col('#1e1a1a'),.95*ss(.865,.885,t)*ss(.0,.4,np.sin(p.z*95)))
        return c
    return f
GR,SNK,wave=MO.GR,MO.SNK,MO.wave
SER=dict(
 sand_viper=dict(SNK,path=GR,r=[(0,.034),(.08,.034),(.20,.056),(.5,.070),(.72,.056),(.88,.022),(1,.006)],at=(0,.285,.735),hs=1.36,skull=(.060,.036,.068),iris='#d8a24a',horns=[([(.030,.034,.034,.0070,.0070),(.034,.066,.030,.0052,.0052),(.036,.092,.018,.0014,.0014)],)],hornc='#c9a878',bend=(.42,wave(1.35,.95)),paint=patches('#d3b183','#b08a5c','#efe2c8',('saddle',.155,.050),'#9a7044','#b98f5e','#cfab7c')),
 rattlesnake=dict(SNK,path=[(.31,.66),(.26,.62),(.15,.56),(.074,.46),(.064,.30),(.064,-.2),(.064,-.8),(.055,-1.35),(.050,-1.75),(.105,-1.92),(.205,-1.98),(.27,-1.99)],r=[(0,.036),(.09,.038),(.22,.060),(.5,.076),(.75,.060),(.90,.030),(.945,.022),(1,.005)],at=(0,.325,.735),hs=1.42,skull=(.060,.038,.070),iris='#c89a3a',hornc='#b89a6c',extra=rattle,bend=(.42,wave(1.15,1.20)),paint=patches('#a58a62','#7d6646','#dccba6',('diamond',.185,.062),'#4a3626','#e6d6b2','#a08660',tail=1)),
 python=dict(SNK,path=[(.36,.68),(.30,.63),(.17,.56),(.105,.44),(.098,.28),(.098,-.25),(.098,-.85),(.080,-1.45),(.040,-2.0),(.018,-2.3)],r=[(0,.044),(.08,.048),(.22,.086),(.5,.108),(.74,.084),(.90,.036),(1,.008)],at=(0,.375,.760),hs=1.55,skull=(.050,.036,.080),scales=.014,iris='#c8a050',bend=(.40,wave(1.10,1.45)),paint=patches('#c79a58','#8a6436','#efe2bd',('saddle',.235,.092),'#4e3420','#23170f','#b98a4c')))
# ---------------------------------------------------------------- birds
BI.BEAK.update(curlew=([(-.002,.038,.0130,.0125),(-.003,.080,.0085,.0085),(-.014,.140,.0062,.0062),(-.038,.200,.0046,.0046),(-.072,.246,.0022,.0024)],[(-.016,.036,.011,.007),(-.016,.080,.0070,.0046),(-.027,.140,.0046,.0034),(-.049,.195,.0028,.0022)]),
 parrot=([(.010,.034,.0200,.0200),(.010,.056,.0175,.0190),(-.002,.078,.0125,.0150),(-.024,.090,.0075,.0090),(-.046,.086,.0022,.0030)],[(-.022,.030,.0160,.0090),(-.027,.046,.0125,.0085),(-.028,.058,.0060,.0050)]))
nk,dye,RAP,PIG,DUCK=BI.nk,BI.dye,BI.RAP,BI.PIG,BI.DUCK
def baldhead(f,skin,upto=.62):
    def g(p):
        c,q,t=f(p);return lerpc(c,col(skin),.95*np.maximum(p.w,ss(upto,upto+.12,p.nt)*(p.nk>.3))),q,t
    return g
def macaw(f):
    def g(p):
        c,q,t=f(p);y,b=col('#e0b030'),col('#2f62a8');c=lerpc(c,y,.95*p.wing*np.exp(-((p.al+.10)/.20)**2));c=lerpc(c,b,.95*p.wing*ss(-.28,-.42,p.al));c=lerpc(c,b,.8*ss(-.60,-.85,p.al)*ss(-.1,.2,p.up)*(~p.wing));return c,(lambda u:y if u<.18 else b*(1.1-.35*u)),(lambda u:col('#b5261e') if u<.6 else b)
    return g
BRD=dict(
 vulture=dict(RAP,leg=.32,body=(.265,.190,.190,46),neck=nk((.60,.10,.165,.155),(.715,.185,.098,.098),(.785,.265,.054,.058),(.830,.315,.047,.049)),head=(0,.862,.352),hs=1.46,nod=6,skull=(.038,.037,.056),crown=.35,beak=('hook',1.25,1.05),beakc=('#6a6258','#2c2826','#8a7c6c'),legc='#9a9186',iris='#8a5a2a',tail=dict(len=.26,spread=.24,n=6,w=.034),wing=1.80,lace=.40,paint=baldhead(dye('#8a6c4a','#a88a64',wing='#8f7250',quills='#3a2e28',tail='#352a25',necks='#e6dac4',head='#d8c0b0',ring=('#eee4d0',.24,.13)),'#cfae9e',.50)),
 golden_eagle=dict(RAP,leg=.31,body=(.255,.185,.180,44),fs=1.12,neck=nk((.585,.09,.150,.145),(.690,.140,.112,.110),(.755,.170,.088,.086)),head=(0,.812,.200),hs=1.70,beak=('hook',1.18,1.12),beakc=('#4c4a50','#18161a','#e0b03a'),thigh=.080,claw=2.4,iris='#c8842a',tail=dict(len=.32,spread=.22,n=6,w=.036),wing=1.75,lace=.32,paint=dye('#4e3524','#432d20',wing='#4a3222',quills='#2e211a',tail='#3a2a20',breast='#4a3122',necks='#a8713a',head='#b07c40',throat='#6a4830',wbar=('#7c5c3e',.0,.16))),
 ptarmigan=dict(BK['partridge'],beakc=('#2a2626','#1c1a1a'),legc='#ece8e0',lt=1.35,paint=dye('#f4f2ee','#f1efea',wing='#f6f4f0',quills='#f2f0ec',tail='#1f1d20',head='#f4f2ee',brow='#c8302a',mask='#2a2627')),
 red_grouse=dict(BK['partridge'],beakc=('#2e2826','#1e1a1a'),legc='#cfc6b8',lt=1.3,body=(.245,.190,.182,22),paint=dye('#6e3420','#5a2a1c',wing='#5c3222',quills='#3a251e',tail='#2a1e1c',head='#7a3a22',necks='#7c3820',brow='#d0342c',barq='#2e1a16',bars='#33201a')),
 bustard=dict(DUCK,leg=.44,lx=.090,lt=1.45,web=0,toe=.85,thigh=.060,fluff=1,body=(.330,.190,.185,12),neck=nk((.71,.24,.125,.125),(.83,.310,.080,.082),(.96,.315,.060,.062),(1.05,.320,.054,.056)),head=(0,1.105,.350),hs=1.46,beak=('dagger',.62,.95),beakc=('#a89c88','#6a6054'),legc='#9a8e74',iris='#4a2c18',tail=dict(len=.22,spread=.42,n=7,w=.036,up=18),wing=1.20,lace=.20,paint=dye('#b5793e','#f1ebdf',wing='#b67c44',quills='#efe6d6',tail='#a8642e',ttip='#efe6d6',breast='#a8562a',necks='#a8abb0',head='#a9adb3',barq='#2f211a',wbar=('#f0e9dc',-.45,.12),bre=(.25,.55))),
 curlew=dict(DUCK,leg=.38,lx=.070,lt=.85,web=0,toe=.85,thigh=.042,body=(.255,.135,.135,20),neck=nk((.59,.17,.095,.096),(.68,.230,.060,.062),(.76,.240,.047,.049)),head=(0,.812,.262),hs=1.28,skull=(.037,.037,.050),beak=('curlew',1.25,.95),beakc=('#a8705c','#2e2422'),legc='#8a929a',iris='#2a1a12',pupil=.6,tail=dict(len=.17,spread=.22),wing=1.40,lace=.30,paint=dye('#9a7c56','#efe6d6',wing='#8d704c',quills='#4e3c2c',tail='#b59c7a',necks='#b89c74',head='#a88a62',barq='#5a4330',lines='#5e4632',spots='#5a4330',throat='#e6d9c2',bre=(.3,.6))),
 crane=dict(BK['heron'],leg=.70,drum=1,lt=1.05,plume=0,body=(.300,.150,.150,22),neck=nk((.95,.21,.108,.108),(1.09,.285,.062,.064),(1.24,.290,.045,.047),(1.38,.260,.040,.042),(1.47,.280,.040,.041)),head=(0,1.515,.330),hs=1.30,beak=('heron',.72,1.0),beakc=('#8f8a70','#b5a874'),legc='#2c2a2c',iris='#c8502a',tail=dict(len=.34,spread=.34,n=8,w=.036,droop=.42),wing=1.35,paint=dye('#a3a9b1','#a9aeb5',wing='#a0a6af',quills='#4a4d55',tail='#5c6068',necks='#2b2b30',head='#26262b',cap='#b83226',cheek='#eceae6',throat='#2b2b30')),
 parrot=dict(PIG,leg=.20,body=(.240,.135,.140,52),neck=nk((.49,.07,.122,.118),(.585,.110,.098,.096),(.640,.130,.084,.082)),head=(0,.695,.150),hs=1.66,skull=(.046,.046,.052),beak=('parrot',1.0,1.0),beakc=('#ece2cc','#d8c8a8'),legc='#4a4446',claw=1.5,iris='#ecd890',pupil=.40,tail=dict(len=.62,spread=.060,n=6,w=.030,grad=.55,droop=.02,point=1),wing=1.60,lace=.15,paint=macaw(dye('#c42a20','#bd281e',wing='#c42a20',head='#cc2c22',tail='#b5261e',face='#ede4d8'))))
# whose kind of body, whose way of moving, how tall in metres to the top
LIKE=dict(camel=('horse',2.15),gazelle=('roe_deer',1.12),saiga=('wild_goat',1.05),ibex=('wild_goat',1.38),bighorn_sheep=('wild_goat',1.22),reindeer=('red_deer',1.80),polar_bear=('bear',1.62),snow_leopard=('lynx',.80),jaguar=('lynx',.92),jackal=('fox',.72),snow_fox=('fox',.55),snow_hare=('hare',.56),marmot=('badger',.31),beaver=('otter',.40),tapir=('pig',1.05),monkey=('squirrel',.66),sand_viper=('adder',.12),rattlesnake=('adder',.18),python=('grass_snake',.34),vulture=('buzzard',.95),golden_eagle=('buzzard',.86),ptarmigan=('partridge',.33),red_grouse=('partridge',.36),bustard=('goose',.98),curlew=('heron',.56),crane=('heron',1.28),parrot=('pigeon',.44))
def make(k):
    for T,f in((HOOF,HO.hoofed),(CAN,CA.canine),(SML,SM.animal),(SER,MO.serpent),(BRD,BI.bird)):
        if k in T:return f(k,T[k]),T[k]
if __name__=='__main__':
    for k in sys.argv[-1].split(','):
        for q in list(bpy.data.objects):bpy.data.objects.remove(q)
        B,o=make(k);save(B,k);say('saved',k);H_=float(B.v[:,1].max());W_=float(np.ptp(B.v,0).max());hd=B.X((0,0,0)) if 0 else B.eyes[0]['c'];look(B,k,H_*.5,max(H_*4.3,W_*2.6),(0,float(hd[1]),float(hd[2])),2.4 if k in BRD or k in SER else 3.4,(0,1),6);say('drawn',k)
