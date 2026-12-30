"""the stranger ones: those that walk on two legs, dragons, serpents, spider, frogs, seal, bat. usage: b.sh monster.py troll"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from small import *
import small
def hand(B,p,b,s,claw=1,d=(0,-1,.18)):
    """an open hand that hangs down, its back to the outside"""
    p=A(p,float);d=A(d,float);d/=np.linalg.norm(d);B.tube([(*p,.030*s,.036*s),(*(p+d*.045*s),.026*s,.048*s),(*(p+d*.085*s),.021*s,.045*s)],b,.02*s,'hand',10)
    for i,(z,l) in enumerate(((-.036,.060),(-.012,.074),(.013,.076),(.036,.066))):
        q=p+d*.088*s+A([0,0,z*s]);dd=d+A([-.10,0,z*2.2]);dd/=np.linalg.norm(dd);B.tube([(*q,.0125*s,.0125*s),(*(q+dd*l*.5*s+[.004*s,0,0]),.0120*s,.0120*s),(*(q+dd*l*s),.0095*s,.0095*s)],b,.006*s,'hand',8)
        if claw:B.tube([(*(q+dd*l*.92*s),.0070*s,.0070*s),(*(q+dd*(l+.022*claw)*s+[-.004*s,0,0]),.0050*s,.0050*s),(*(q+dd*(l+.046*claw)*s+[-.013*s,0,0]),.0015,.0015)],b,.002,'claw',6)
    q=p+d*.030*s+A([-.006,0,.034])*s;dd=A([-.25,-.75,.62]);dd/=np.linalg.norm(dd);B.tube([(*q,.0145*s,.0145*s),(*(q+dd*.036*s),.0135*s,.0135*s),(*(q+dd*.064*s),.0100*s,.0100*s)],b,.010*s,'hand',8)
    if claw:B.tube([(*(q+dd*.060*s),.0070*s,.0070*s),(*(q+dd*(.066+.036*claw)*s),.0015,.0015)],b,.002,'claw',5)
def foot(B,x0,z,b,s,claw=1):
    B.tube([(x0,.036*s,z-.055*s,.030*s,.032*s),(x0+.002,.036*s,z-.005*s,.033*s,.034*s),(x0+.005*s,.024*s,z+.060*s,.041*s,.023*s),(x0+.007*s,.019*s,z+.090*s,.041*s,.018*s)],b,.02*s,'foot',12)
    for i in range(4):
        dx=(-.030+.0205*i)*s;l=(.030-.003*i)*s;r=(.0135-.0013*i)*s;q=A([x0+.006*s+dx,.016*s,z+(.098-.004*i)*s]);B.tube([(*q,r,r*1.05),(*(q+[0,0,l]),r*.95,r)],b,.006*s,'foot',6)
        if claw:B.tube([(*(q+[0,.004*s,l*.9]),r*.55,r*.55),(*(q+[0,-.004*s,l+.030*claw*s]),.0015,.0015)],b,.002,'claw',5)
def drape(B,W,colour,K=200,M=46):
    """a worn hide hung round the hips: folds that open toward a torn hem, slit at one side, clear of the legs"""
    rs=np.random.RandomState(len(B.name)*3+1);th=np.arange(K)/K*2*math.pi;t=np.linspace(0,1,M);(y0,z0,x0,d0),(yh,zh,xh,dh),(y1,z1,x1,d1)=W['top'],W['hip'],W['hem'];uh=(y0-yh)/(y0-y1);f=lambda a,b,c:np.interp(t,[0,uh,1],[a,b,c]);ph=rs.uniform(0,6.3,4)
    fo=.55*np.sin(7*th+ph[0]+.8*np.sin(2*th))+.35*np.sin(13*th+ph[1])+.22*np.sin(23*th+ph[2]);am=ss(.05,1,t);L_=y0-y1;tear=np.zeros(K)
    for c in rs.uniform(0,2*math.pi,9):d=abs((th-c+math.pi)%(2*math.pi)-math.pi);tear=np.maximum(tear,rs.uniform(.08,.30)*np.clip(1-d/rs.uniform(.05,.11),0,1))
    slit=abs((th-1.75+math.pi)%(2*math.pi)-math.pi);tear=np.maximum(tear,.62*np.clip(1-slit/.10,0,1));hem=1.06+.05*np.sin(3*th+ph[3])+.03*np.sin(11*th)-tear;P=np.zeros((M,K,3));C=np.zeros((M,K,3));c0=col(colour)
    for i in range(M):
        u=t[i]*hem;y=y0-L_*u;g=lambda a,b,c:np.interp(u,[0,uh,1],[a,b,c]);rx,rz,zc_=g(x0,xh,x1),g(d0,dh,d1),g(z0,zh,z1);k=1+.075*ss(.05,1,u)*fo;P[i]=np.stack([rx*k*np.sin(th),y,zc_+rz*k*np.cos(th)],1);C[i]=c0*(1+.30*ss(0,.7,u)*fo*.6-.25*ss(.80,1.05,u))[:,None]
    for _ in range(4):   # the hide lies on the hips and thighs, never in them
        q=P.reshape(-1,3);h=B.field(q);o_=np.stack([np.tile(np.sin(th),M),np.zeros(M*K),np.tile(np.cos(th),M)],1);P=(q+o_*np.clip(.016-h,0,.022)[:,None]).reshape(M,K,3)
    for _ in range(4):   # and drawn in by the strap it hugs the waist
        q=P.reshape(-1,3);h=B.field(q);P=(q-o_*(np.clip(h-.013,0,.03)*(1-ss(.10,.55,np.repeat(t,K))))[:,None]).reshape(M,K,3)
    for _ in range(3):P[1:-1]=(P[:-2]+2*P[1:-1]+P[2:])/4;P[1:]=(np.roll(P,1,1)+2*P+np.roll(P,-1,1))[1:]/4
    F=[(i*K+j,(i+1)*K+j,(i+1)*K+(j+1)%K,i*K+(j+1)%K) for i in range(M-1) for j in range(K)];me_=mat('kilt',rough=.7,vc='Col',spec=.3);o=obj('hard_skirt',toB(P.reshape(-1,3)),F,me_);a=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.c_[np.clip(C.reshape(-1,3),.004,1),np.ones(M*K)].astype(np.float32).ravel());m=o.modifiers.new('s','SOLIDIFY');m.thickness=.007;m.offset=0;o['tris']=2600
    # a strap that holds it, its loose end hanging at the front
    y_=y0-.012;R=P[int(np.argmin(abs(P[:,0,1]-(y_-.016))))].copy();ce=R.mean(0);ce[1]=0;Q=[];n_=9
    for j in range(n_):u=j/(n_-1)*2-1;q=R.copy();q[:,1]=y_-.016+.020*u;e_=q-ce;e_[:,1]=0;e_/=np.linalg.norm(e_,axis=1)[:,None];q+=e_*(.0055+.0035*(1-u**4));Q.append(q)
    Q=np.array(Q)
    for _ in range(6):Q=(np.roll(Q,1,1)+2*Q+np.roll(Q,-1,1))/4
    F=[(i*K+j,(i+1)*K+j,(i+1)*K+(j+1)%K,i*K+(j+1)%K) for i in range(n_-1) for j in range(K)];cb=np.tile(col('#3a271a'),(n_*K,1))*(1-.35*(abs(np.repeat(np.linspace(-1,1,n_),K))>.8))[:,None]
    fz=Q[:,0].mean(0);N0=len(Q)*K;V_=[Q.reshape(-1,3)];X_=[];nn_=14
    for i in range(nn_):
        u=i/(nn_-1);c=fz+[.030+.010*math.sin(u*2.2),-.012-.150*u,.010+.012*u];w=.0125*(1-.35*max(0,u-.8)/.2);X_+=[c-[w,0,0],c+[w,0,0]]
    F+=[(N0+2*i,N0+2*i+1,N0+2*i+3,N0+2*i+2) for i in range(nn_-1)];V_=np.concatenate([V_[0],np.array(X_)]);cb=np.r_[cb,np.tile(col('#3a271a'),(len(X_),1))];b=obj('hard_skirt_strap',toB(V_),F,me_);a=b.data.color_attributes.new('Col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.c_[cb,np.ones(len(cb))].astype(np.float32).ravel());m=b.modifiers.new('s','SOLIDIFY');m.thickness=.005;m.offset=1;b['tris']=1300;return o
def biped(name,o):
    """o: hips, chest, head heights and how far it stoops; how thick it is everywhere"""
    hy,cy,ny_=o['hips'],o['chest'],o['nb'];st=o.get('stoop',0.);lx=o.get('lx',.09);hp=A(o['at'],float);hs=o['hs'];gx=o.get('g',1.)
    zc=lambda y:st*ss(hy,ny_,y)*1.
    sh=o['arm'][0];el=o['arm'][1];wr=o['arm'][2];ly=o['legs'];tl=o.get('tail')
    if tl is not None:tl=curve([(0,*q[:2]) for q in tl],7)
    e0=A((o.get('ear') or [(.06,.05,-.02)])[0]);dg=o.get('digi')
    LB=[('l0','hips',(lx,hy-.02,0)),('l1','l0*',ly[0])]+([('l2','l1*',ly[1])] if dg else [])
    B=Beast(name,[('root','',(0,0,0)),('hips','root',(0,hy,0))]+side(LB)+[('spine','hips',(0,hy+.06,zc(hy+.06))),('chest','spine',(0,cy,zc(cy)))]+side([('a0','chest',sh),('a1','a0*',el),('a2','a1*',wr)])+[('neck0','chest',(0,ny_,zc(ny_))),('head','neck0',tuple(hp+[0,-.03*hs,-.03*hs])),('jaw','head',tuple(hp+[0,-.055*hs,-.01*hs]))]+side([('ear','head',tuple(hp+e0*hs))])+([(f'tail{i}','hips' if i==0 else f'tail{i-1}',tuple(p)) for i,p in enumerate(tl[:-1])] if tl is not None else []))
    # trunk: hips, waist, chest, shoulders, neck
    B.tube([(0,y,zc(y)+dz,rx,rz) for y,dz,rx,rz in o['trunk']],[(0,'hips'),(.30,'spine'),(.62,'chest')],.04,'coat',22)
    if o.get('belly'):y,dz,rx,ry,rz=o['belly'];B.ball((0,y,zc(y)+dz),(rx,ry,rz),'spine',.07,'coat')
    a0,a1,a2=o['ar'];S,E,W=A(sh,float),A(el,float),A(wr,float)
    zs=zc(S[1]);tr_=o['trunk'][-2];ch_=max(o['trunk'][-3:],key=lambda q:q[2]);cz_=zc(ch_[0])+ch_[1]
    B.ball(tuple(S+[-.004*gx,-.030*gx,0]),(a0*1.02,a0*1.42,a0*1.14),'a0*',.045,'coat',(0,0,14))   # the cap of the shoulder
    B.tube([(.018*gx,ny_+.045*gx,zc(ny_)-.020,.040*gx,.036*gx),(S[0]*.52,S[1]+.052*gx,zs-.026,.052*gx,.034*gx),(S[0]*.96,S[1]+.022*gx,S[2]-.012,.040*gx,.030*gx)],[(0,'neck0'),(.3,'chest')],.045,'coat',10)   # from the neck out to it
    B.ball((abs(S[0])*.44,ch_[0]-.020*gx,cz_+ch_[3]*.66),(abs(S[0])*.47,.060*gx,.040*gx),'chest',.032,'coat',(0,14,-10))   # breast
    B.tube([(S[0]*.70,S[1]-.050*gx,zs-ch_[3]*.42,.050*gx,.044*gx),(ch_[2]*.74,ch_[0]-.11*gx,cz_-ch_[3]*.30,.052*gx,.050*gx),(ch_[2]*.50,(hy+ch_[0])/2-.01,zc((hy+ch_[0])/2)-ch_[3]*.28,.046*gx,.044*gx)],[(0,'chest'),(.8,'spine')],.040,'coat',10)   # the broad muscle of the back
    if not o.get('belly'):
        for q in range(3):   # belly, in rows
            y_=hy+.085*gx+(ch_[0]-.10*gx-hy-.085*gx)*q/2;rz_=np.interp(y_,[w[0] for w in o['trunk']],[w[3] for w in o['trunk']]);B.ball((.030*gx,y_,zc(y_)+rz_*.88),(.030*gx,.026*gx,.020*gx),'spine',.012,'coat')
    m=(S+E)/2;f_=(E+W)/2;B.tube([(*S,a0,a0*1.1),(*(m+[.004,.01,.014*gx]),a0*.90,a0*1.14),(*E,a1*.80,a1*.86),(*(E*.72+W*.28+[.006,0,0]),a1*1.12,a1*1.16),(*W,a2,a2*1.08)],[(0,'a0*'),(.50,'a1*')],.03,'coat',20)
    hand(B,W+A([0,-.012,0]),'a2*',o.get('hand',1.),o.get('claw',1),o.get('hd',(0,-1,.18)))
    b0,b1,b2=o['lr'];K,An=A(ly[0],float),A(ly[1],float);Hp=A([lx,hy-.03,0])
    if dg:
        B.tube([(*Hp,b0,b0*1.15),(*((Hp+K)/2+[.004,0,.01]),b0*.95,b0*1.1),(*(K+[0,0,-.005]),b1,b1*1.1),(*((K+An)/2),b1*.85,b1*.95),(*An,b2,b2*1.1),(An[0],.06*o['ft'],An[2]+.05*o['ft'],b2*.9,b2*.95)],[(0,'l0*'),(.36,'l1*'),(.78,'l2*')],.03,'leg',20);fz=An[2]+.075*o['ft'];(cloven(B,An[0],fz,.055*o['ft'],'l2*',1.25*o['ft']) if dg=='hoof' else paw(B,An[0],fz,'l2*',1.25*o['ft'],1.4))
    else:
        B.tube([(*Hp,b0,b0*1.12),(*((Hp+K)/2+[.004,0,.012*gx]),b0*.92,b0*1.02),(*K,b1,b1*1.05),(*(K*.62+An*.38+[.002,0,-.018*gx]),b1*1.02,b1*1.18),(*An,b2,b2*1.12)],[(0,'l0*'),(.48,'l1*')],.03,'leg',20);B.ball(tuple(K+[0,0,b1*.72]),(b1*.62,b1*.8,b1*.45),'l1*',.02,'leg');foot(B,An[0],An[2],'l1*',o['ft'],o.get('claw',1));fz=An[2]+.05
    # a skirt of hide and a belt
    sk=o.get('skirt')
    if sk:
        y0,y1,r0,r1=sk;rm=max((r0+r1)/2,lx+b0+.014);r1=max(r1,lx+b0*1.02+.026);r0=max(r0,lx+b0*.82);y0+=.012;yh=min(y0-.022,hy+.012);rh=max(lx+b0+.024,r0);ym=min((y0+y1)/2,yh-.05);kz=K[2] if K[1]<y1 else K[2]*.8;ft_=b0*1.15+.030;kz_=kz;X1=max(r1*.93,rh*1.01);Z1=max(r1*.80,ft_+abs(kz)*.50);kilt=dict(top=(y0+.012,zc(y0),r0*.98,r0*.98*o.get('flat',.80)),hip=(yh,zc(yh)*.8,rh+.004,max(rh*.82,b0*1.25+.022)+.004),hem=(y1,kz*.35,X1,Z1));o=dict(o,kilt=(y1,y0,max(X1,rh)+.012))
    if o.get('cuffs'):
        for q in o['cuffs']:P=E*(1-q)+W*q;P2=E*(1-q-.22)+W*(q+.22);r=a1*(1.02-.35*q);B.tube([(*P,r*1.18,r*1.24),(*P2,r*1.05,r*1.12)],'a1*',.004,'belt',8)
    if o.get('strap'):
        r_=o['trunk'];ys=np.linspace(o['skirt'][0]-.01,S[1]+.005,9);xs=np.linspace(-1,1,9);P=[]
    if tl is not None:r0,r1=o.get('tailr',(.05,.012));nt=len(tl)-1;B.tube([(*p,r0+(r1-r0)*i/nt,r0+(r1-r0)*i/nt) for i,p in enumerate(tl)],[(i/nt,f'tail{i}') for i in range(nt)],.04,'tail',14)
    if o.get('extra'):o['extra'](B,tl)
    G=headon(B,o,hp,hs,o.get('nod',0));fine=G['fine']+[(tuple(W+[0,-.09*o.get('hand',1.),.02]),(.07*o.get('hand',1.),.14*o.get('hand',1.),.09*o.get('hand',1.)),1),((An[0],.03,fz+.03),(.07*o['ft'],.06*o['ft'],.14*o['ft']),1)]
    L_=hairs(o);H=[]
    for y,dz,rx,rz in o['trunk']:zz=zc(y)+dz;H+=[(0,y,zz+rz,L_['belly'],0,-1,-.1),(rx,y,zz,L_['side'],.1,-1,-.15),(0,y,zz-rz,L_['top'],0,-1,-.35)]
    H+=[(S[0]*1.2,S[1]+.02,S[2],L_['arm'] if 'arm' in L_ else L_['side'],.3,-1,-.1),(*E,L_.get('arm',L_['side']),0,-1,-.4),(*W,L_['leg']*.8,0,-1,-.1),(*(W+[0,-.12*o.get('hand',1.),0]),L_['foot'],0,-1,0),(*Hp,L_['leg'],.1,-1,0),(*K,L_['leg'],0,-1,-.1),(*An,L_['leg']*.8,0,-1,-.1),(An[0],.03,fz+.05,L_['foot'],0,-.3,1)]
    if sk:H+=[(sk[3]*math.sin(t),(sk[0]+sk[1])/2,sk[3]*.86*math.cos(t),L_.get('cloth',.07),0,-1,0) for t in(0,1,2,3.1)]
    if tl is not None:
        for i in range(1,len(tl)):g=tl[i]-tl[i-1];g/=np.linalg.norm(g);H.append((*tl[i],L_['tail'],0,*(g[1:]+[-.12,0])))
    o=dict(o,bare=list(o.get('bare',[]))+['belt','buckle','cloth']);B2=finish(B,o,G,fine,H+o.get('H',[]),L_,tl);(drape(B,kilt,o.get('skirtc','#5a4230')) if sk else None);return B2
def wearpaint(f,cloth='#6a4a30',belt='#3a2418',buckle='#8a8a86'):
    def g(p):
        c=f(p);gr=(1+.12*np.sin(p.y*90+p.x*60)*np.sin(p.x*110))[:,None];c=np.where((p.tag=='cloth')[:,None],col(cloth)*gr,c);c=np.where((p.tag=='belt')[:,None],col(belt)*1.6*gr,c);return np.where((p.tag=='buckle')[:,None],col(buckle)*1.6,c)
    return g
def hide(base,dark,belly=None,mott=None,head=None,muzz=None,ear=None,crown=None,nose=None,stripes=None,limb=None,face=None):
    """skin or fur of a two-legged or scaled one"""
    def f(p):
        b,d=col(base),col(dark);N=len(p.v);c=np.tile(b,(N,1));c=lerpc(c,d,.7*ss(.2,-.7,p.n[:,2])*(p.hd<.5));c=lerpc(c,d,.35*ss(.0,.6,p.wob))
        if belly:c=lerpc(c,col(belly),.9*ss(.30,.75,p.n[:,2])*ss(.17,.09,p.ax)*(p.hd<.4)*(p.y>.25)*np.isin(p.tag,['coat','']))
        if mott:c=lerpc(c,col(mott),.65*ss(.35,.7,np.sin(p.y*27+3*np.sin(p.x*17))*np.sin(p.z*25+p.x*31+2)))
        if stripes:c=lerpc(c,col(stripes),.75*ss(.35,.7,np.sin(p.y*34+p.z*20+2*np.sin(p.x*20)))*ss(.5,-.3,p.n[:,2]))
        if limb:c=lerpc(c,col(limb),.9*np.maximum(np.isin(p.tag,['hand','foot','paw']),(p.tag=='leg')*ss(.30,.12,p.y)))
        H=np.tile(col(head or base),(N,1));H=lerpc(H,d,.4*ss(.0,.6,p.wob))
        if face:H=lerpc(H,col(face),.9*ss(.0,.05,p.hz)*ss(.06,.03,p.hy))
        if belly:H=lerpc(H,col(belly),.8*ss(-.030,-.055,p.hy))
        if muzz:H=lerpc(H,col(muzz),.9*ss(.08,.12,p.hz))
        if crown:H=lerpc(H,col(crown),.95*ss(.045,.065,p.hy+.3*np.clip(-p.hz,0,.2)))
        H=lerpc(H,col(ear) if ear else d,(p.tag=='ear')*(~p.inear)*.8);return c*(1-p.w)+H*p.w
    return f
# heads used more than once
BULL=dict(skull=(.072,.074,.092),cheek=(.044,-.034,.026,.032,.046,.060),muzzle=[(-.012,.065,.052,.054),(-.036,.120,.044,.046),(-.054,.165,.052,.044),(-.058,.190,.048,.038)],broad=1,jaw=[(-.070,.030,.040,.028),(-.086,.095,.032,.021),(-.092,.155,.030,.017)],nose=.030,ear=((.074,.020,-.012),(1,-.05,-.12),.110,.030,'leaf'),eye=((.052,.016,.056),.0150,(.85,.02,.62),(.52,-.60)),mouth=[(.08,-.076),(.13,-.082),(.18,-.080)],horns=[([(.045,.050,-.006,.024,.024),(.100,.066,-.004,.022,.022),(.150,.100,.014,.017,.017),(.166,.160,.032,.011,.011),(.156,.205,.044,.0035,.0035)],)],brows=1.1)
HYENA=dict(skull=(.080,.078,.092),cheek=(.050,-.030,.018,.038,.046,.056),muzzle=[(-.006,.060,.050,.046),(-.018,.110,.040,.037),(-.024,.155,.035,.032),(-.026,.178,.028,.025)],jaw=[(-.058,.030,.044,.026),(-.064,.095,.032,.019),(-.060,.150,.022,.013)],nose=.0220,ear=((.050,.062,-.016),(.55,1,-.06),.088,.040,'round'),eye=((.042,.018,.068),.0165,(.60,.0,1),(.50,-.52)),mouth=[(.05,-.040),(.11,-.045),(.17,-.040)],brows=.9)
LIZ=dict(skull=(.066,.056,.092),cheek=(.042,-.024,.020,.034,.036,.056),muzzle=[(-.006,.070,.050,.038),(-.012,.120,.043,.031),(-.018,.165,.036,.024),(-.022,.190,.026,.017)],jaw=[(-.048,.030,.046,.020),(-.052,.100,.038,.016),(-.050,.165,.026,.011)],nose=.0095,eye=((.046,.026,.050),.0175,(.88,.10,.55),(.62,-.60)),mouth=[(-.005,-.034),(.05,-.040),(.11,-.040),(.185,-.037)],pupil=.45,slit=.4)
TROLL=dict(skull=(.082,.080,.088),cheek=(.050,-.030,.030,.034,.034,.042),muzzle=[(-.020,.060,.056,.044),(-.032,.082,.050,.036)],jaw=[(-.066,.020,.062,.036),(-.080,.070,.054,.026),(-.080,.092,.038,.019)],nose=.0001,ear=((.074,.006,-.010),(1,.35,-.40),.150,.040,'leaf'),eye=((.034,.020,.066),.0145,(.45,.0,1),(.50,-.50)),mouth=[(.03,-.050),(.08,-.055),(.13,-.052)],brows=1.6)
def trollface(B,tl):pass
def nosed(o,L=.085,R_=.026,drop=.05):
    """a long lump of a nose, with its wings"""
    old=o.get('horns',[]);o=dict(o);o['noses']=(L,R_,drop);return o
def spikes(P,n,h,w,bone,tag='horn',lean=-.5,t0=0,t1=1,both=False):
    """a row of thorns down a line of places (y, z, how high the back is above the line)"""
    def f(B,tl):
        Q=A(P,float);L=np.linspace(t0,t1,n)
        for i,t in enumerate(L):
            u=t*(len(Q)-1);j=min(int(u),len(Q)-2);q=Q[j]+(Q[j+1]-Q[j])*(u-j);k=(.55+.45*math.sin(math.pi*min(1,(i+1)/(n*.6))))*(1-.5*t);y,z=q[0]+q[2],q[1];hh=h*k;bn=bone(t);B.tube([(0,y-.02,z,w*k*.55,w*k*1.3),(0,y+hh*.5,z+lean*hh*.35,w*k*.38,w*k*.8),(0,y+hh,z+lean*hh,.0025,.003)],bn,.008,tag,6)
    return f
def wings(W0,W1,W2,tips,root,bn='chest',arm=.040):
    """arm, forearm, fingers and the skin between them"""
    def f(B,tl):
        w0,w1,w2=[A(q,float) for q in(W0,W1,W2)];T=[A(q,float) for q in tips]
        B.tube([(*w0,arm*1.25,arm*1.35),(*((w0+w1)/2),arm*.85,arm*.95),(*w1,arm*.62,arm*.66)],'w0*',.03,'arm',12);B.tube([(*w1,arm*.62,arm*.66),(*((w1+w2)/2),arm*.52,arm*.55),(*w2,arm*.42,arm*.42)],'w1*',.02,'arm',12);d=(w2-w1)/np.linalg.norm(w2-w1);B.tube([(*w2,arm*.36,arm*.36),(*(w2+d*.05+[0,.05,.02]),arm*.22,arm*.22),(*(w2+d*.05+[0,.11,.05]),.003,.003)],'w2*',.01,'claw',6)
        F=[]
        for i,t in enumerate(T):
            m=(w2+t)/2+A([.03,.05,0]);C=curve([w2,m,t],7);F.append(C);r=arm*(.34-.02*i);B.tube([(*c,r*(1-.75*j/6),r*(1-.75*j/6)) for j,c in enumerate(C)],'w2*',.008,'arm',10)
        F.append(curve([w2,(w2+w1)/2*.6+(A(root[0])+w0)/2*.4,A(root[0],float)],7))
        # the skin: between two fingers, in strips across
        for i in range(len(F)-1):
            a,b=F[i],F[i+1];bone='w2*' if i<len(F)-2 else 'w1*'
            for j in range(1,7):
                p,q=a[j],b[j];m=(p+q)/2;sg=-.028*np.linalg.norm(p-q);n_=np.cross(q-p,a[j]-a[j-1]);n_/=np.linalg.norm(n_)+1e-9
            K=[]
            for t in np.linspace(.04,.93,8):
                p=np.array([np.interp(t*6,range(7),a[:,c]) for c in range(3)]);q=np.array([np.interp(t*6,range(7),b[:,c]) for c in range(3)]);K.append((p,q))
            sd=K[-1][0]-K[-1][1];wd=np.linalg.norm(sd);P_=[(*((p+q)/2),np.linalg.norm(p-q)/2*(1.0 if j_<7 else .90),.0065) for j_,(p,q) in enumerate(K)];B.tube(P_,bone,.006,'web',22,tuple(sd/wd))
        p0,p1=A(root[0],float),A(root[1],float);sd=(w1-p0);P_=[]
        for t in np.linspace(.05,.95,6):
            p=w0+(p1-w0)*t;q=w1+(p0-w1)*t;P_.append((*((p+q)/2),np.linalg.norm(p-q)/2,.0065))
        s_=(w1-w0)+(p0-p1);B.tube(P_,'w0*',.006,'web',14,tuple(s_/np.linalg.norm(s_)))
    return f
def many(*F):
    def f(B,tl):[q(B,tl) for q in F]
    return f
WB=[q for q in side([('w0','chest',(.14,.81,.36)),('w1','w0*',(.46,1.29,.11)),('w2','w1*',(.75,1.69,.60))])]
def wyrmpaint(base,dark,belly,web,horn=None):
    b_=hide(base,dark,None,mott=dark,head=base)
    def f(p):
        c=b_(p);u=col(belly);c=lerpc(c,u,.92*ss(-.35,-.75,p.n[:,1])*np.isin(p.tag,['coat','tail','jaw']));c=lerpc(c,u,.85*ss(.45,.8,p.n[:,2])*(p.tag=='coat')*(p.ax<.09)*(p.y>.4)*(p.hd<.5));w=p.tag=='web';c[w]=(col(web)*(1+.03*p.wob)[:,None])[w];a=p.tag=='arm';c[a]=col(base)*.85;return c
    return f
DR=dict(skull=(.070,.062,.098),cheek=(.046,-.024,.012,.036,.040,.058),muzzle=[(-.004,.070,.052,.044),(-.014,.125,.043,.036),(-.018,.180,.040,.032),(-.020,.215,.034,.026)],jaw=[(-.054,.020,.050,.026),(-.060,.110,.038,.019),(-.056,.190,.029,.014)],nose=.0125,eye=((.044,.024,.062),.0165,(.78,.02,.72),(.46,-.56)),mouth=[(-.01,-.034),(.06,-.044),(.13,-.044),(.21,-.041)],brows=1.5,pupil=.40,slit=.30,iris='#a8741c',horns=[([(.034,.050,-.030,.018,.018),(.052,.088,-.090,.015,.015),(.066,.108,-.165,.010,.010),(.070,.102,-.235,.003,.003)],),([(.054,.004,-.040,.013,.013),(.080,.004,-.085,.009,.009),(.096,.012,-.130,.003,.003)],),([(.018,-.004,.205,.010,.010),(.020,.024,.210,.003,.003)],)],fangs=[([(.026,-.034,.180,.0075,.0075),(.027,-.062,.184,.0015,.0015)],'head'),([(.031,-.036,.140,.0060,.0060),(.032,-.056,.143,.0015,.0015)],'head'),([(.023,-.052,.195,.0055,.0055),(.025,-.026,.202,.0015,.0015)],'jaw')])
def spine_bone(P):
    return lambda t:'chest' if t<.30 else 'spine' if t<.62 else 'hips'
DT=[(.76,-.70),(.66,-.95),(.52,-1.20),(.40,-1.45),(.36,-1.70),(.42,-1.95)]
def tailspikes(n,h,w,r0,r1,t0=.0,t1=.95):
    def f(B,tl):
        L=len(tl)-1
        for i in range(n):
            t=t0+(t1-t0)*i/(n-1);u=t*L;j=min(int(u),L-1);q=tl[j]+(tl[j+1]-tl[j])*(u-j);r=r0+(r1-r0)*t;k=1-.6*t;B.tube([(0,q[1]+r*.6,q[2],w*k*.5,w*k*1.2),(0,q[1]+r+h*k*.5,q[2]-h*k*.25,w*k*.35,w*k*.8),(0,q[1]+r+h*k,q[2]-h*k*.65,.0025,.003)],f'tail{min(j,L-1)}',.008,'horn',6)
    return f
def neckspikes(nk,n,h,w):
    def f(B,tl):
        for i in range(n):
            t=i/(n-1)*.88;u=t*(len(nk)-1);j=min(int(u),len(nk)-2);q=A(nk[j])+(A(nk[j+1])-A(nk[j]))*(u-j);d=A(nk[j+1][:2])-A(nk[j][:2]);d/=np.linalg.norm(d);up=A([d[1],-d[0]]);up*=np.sign(up[0]) if abs(up[0])>.2 else -np.sign(up[1]);b=A([q[0],q[1]])+up*q[3]*.7;e=A([q[0],q[1]])+up*(q[3]+h);m=(b+e)/2;B.tube([(0,b[0],b[1],w*.5,w*1.1),(0,m[0],m[1],w*.36,w*.8),(0,e[0]-.0,e[1]-.02,.0025,.003)],'neck0' if t<.4 else 'neck1',.008,'horn',6)
    return f
KN=dict(two=two)
BIP=dict(
 troll=dict(TROLL,hips=.56,chest=.82,nb=1.00,stoop=.16,lx=.115,g=1.15,trunk=[(.50,0,.13,.105),(.60,.01,.150,.120),(.74,.015,.165,.130),(.88,.01,.205,.145),(.98,-.01,.195,.120),(1.05,-.01,.10,.080)],belly=(.68,.055,.150,.125,.105),arm=[(.270,.955,.13),(.350,.640,.10),(.370,.360,.19)],ar=(.078,.070,.050),hand=1.65,legs=[(.130,.300,.045),(.130,.070,-.005)],lr=(.095,.070,.052),ft=1.45,at=(0,1.145,.255),hs=1.62,nod=4,noses=(.070,.028,.050),skirt=(.555,.330,.158,.190),cuffs=[.25],hair=dict(top=.10,side=.014,belly=.010,arm=.050,leg=.016,foot=.004,neck=.09,face=.004,crown=.085,ruff=.020,cloth=.09,ear=.004),claw=1.1,clawc='#4a4238',iris='#e0a030',pupil=.32,paint=wearpaint(hide('#6f7c5c','#46523f',belly='#97997a',mott='#55634a',crown='#39452f',ear='#7d8465',face='#87906c'),'#5a4230'),nosec='#97906e',fangs=[([(.032,-.066,.094,.0105,.0105),(.045,-.050,.120,.0095,.0095),(.054,-.018,.132,.0070,.0070),(.056,.012,.126,.0018,.0018)],'jaw')],short=dict(rad=.0013),dl=30000),
 minotaur=dict(BULL,under=.84,short=dict(rad=.0013),hips=.66,chest=.96,nb=1.17,stoop=.05,lx=.105,g=1.2,trunk=[(.60,0,.150,.120),(.70,.0,.168,.128),(.82,.0,.182,.134),(1.00,.005,.225,.150),(1.12,-.01,.205,.120),(1.20,0,.110,.090)],arm=[(.275,1.09,.03),(.345,.80,.0),(.360,.55,.075)],ar=(.080,.068,.048),hand=1.35,claw=0,legs=[(.125,.40,.075),(.120,.225,-.065)],digi='hoof',lr=(.108,.072,.044),ft=1.25,at=(0,1.32,.115),hs=1.40,nod=10,skirt=(.665,.40,.170,.208),tail=[(.68,-.10),(.62,-.17),(.46,-.20),(.30,-.19)],tailr=(.020,.012),hair=dict(top=.060,side=.024,belly=.022,arm=.020,leg=.045,foot=.010,neck=.10,face=.010,crown=.065,ruff=.050,tail=.06,cloth=.012),iris='#4a2412',skirtc='#45281f',nosec='#3a2a26',hornc='#cbb890',smooth=['cloth'],paint=wearpaint(hide('#4c372a','#291c16',belly='#5e4838',crown='#201612',limb='#30221a',muzz='#6e5a4c'),'#6e2f26')),
 gnoll=dict(HYENA,under=.84,short=dict(rad=.0013),hips=.60,chest=.86,nb=1.03,stoop=.11,lx=.092,g=1.,trunk=[(.55,0,.116,.098),(.64,.0,.126,.104),(.75,.0,.138,.112),(.90,.0,.165,.125),(1.00,-.01,.150,.100),(1.07,0,.085,.075)],arm=[(.205,.965,.08),(.260,.70,.04),(.275,.46,.115)],ar=(.056,.048,.035),hand=1.10,claw=1,legs=[(.105,.36,.075),(.100,.20,-.065)],digi='paw',lr=(.078,.052,.034),ft=1.05,at=(0,1.17,.17),hs=1.30,nod=6,skirt=(.605,.385,.130,.166),tail=[(.62,-.08),(.56,-.17),(.44,-.23)],tailr=(.022,.014),hair=dict(top=.090,side=.030,belly=.035,arm=.030,leg=.024,foot=.008,neck=.11,face=.010,crown=.055,ruff=.050,tail=.10,cloth=.012),iris='#8e6a1e',pupil=.40,skirtc='#5e3a2a',smooth=['cloth'],paint=wearpaint(hide('#7e6a4e','#46362a',belly='#9c8a6e',mott='#4e3826',crown='#4a3524',limb='#4a382c',muzz='#3a2c26',ear='#4e3a2a'),'#6e3a2c'),fangs=[([(.024,-.040,.160,.0055,.0055),(.025,-.060,.163,.0015,.0015)],'head')]),
 lizardfolk=dict(LIZ,hips=.62,chest=.88,nb=1.06,stoop=.05,lx=.090,trunk=[(.56,0,.108,.092),(.66,.0,.117,.098),(.77,.0,.131,.104),(.93,.0,.168,.118),(1.03,-.01,.150,.095),(1.11,0,.078,.072)],arm=[(.205,1.00,.02),(.260,.73,-.01),(.275,.48,.06)],ar=(.055,.048,.034),hand=1.12,legs=[(.105,.37,.065),(.100,.20,-.065)],digi='paw',lr=(.082,.054,.034),ft=1.1,at=(0,1.215,.09),hs=1.42,nod=3,skirt=(.625,.40,.116,.158),tail=[(.60,-.08),(.46,-.24),(.28,-.42),(.14,-.62),(.09,-.84)],tailr=(.066,.012),scales=.0105,smooth=['cloth'],hair=dict(top=.04,side=.02,belly=.03,leg=.02,foot=.01,neck=.02,face=.01,crown=.012,ruff=.014,tail=.02,cloth=.01),iris='#7c5c1a',nosec='#2a2e22',hornc='#54402e',skirtc='#5a4330',extra=many(lambda B,tl:[B.tube([(0,1.16-.035*i,-.045-.004*i-.01*(i>3),.010,.022),(0,1.185-.035*i,-.095-.006*i,.003,.006)],'neck0' if i<2 else 'chest' if i<7 else 'spine',.008,'horn',6) for i in range(12)],tailspikes(9,.045,.018,.066,.012)),horns=[([(0,.046+.004*(i%2),.030-.030*i,.006,.016),(0,.066-.002*i,.016-.030*i,.0025,.006)],) for i in range(4)],paint=wearpaint(hide('#5a6246','#2f3628',belly='#a39a78',mott='#454c36',stripes='#2b3024'),'#5a4230')),
 kobold=dict(LIZ,skull=(.074,.066,.090),hips=.52,chest=.75,nb=.91,stoop=.08,lx=.088,trunk=[(.46,0,.098,.086),(.55,.0,.108,.095),(.66,.0,.116,.100),(.79,.0,.135,.105),(.88,-.01,.120,.085),(.95,0,.068,.062)],arm=[(.165,.86,.05),(.215,.63,.02),(.230,.42,.09)],ar=(.044,.038,.028),hand=1.05,legs=[(.100,.31,.060),(.098,.165,-.055)],digi='paw',lr=(.070,.044,.028),ft=1.0,at=(0,1.085,.115),hs=1.72,nod=4,eye=((.048,.022,.054),.0178,(.80,.06,.68),(.74,-.70)),skirt=(.525,.34,.110,.150),tail=[(.50,-.07),(.40,-.20),(.26,-.36),(.16,-.54),(.14,-.72)],tailr=(.050,.009),scales=.0105,smooth=['cloth'],hair=dict(top=.03,side=.02,belly=.03,leg=.02,foot=.01,neck=.02,face=.01,crown=.012,ruff=.014,tail=.02,cloth=.01),iris='#80601c',nosec='#33201a',hornc='#a08c68',skirtc='#4c4434',horns=[([(.036,.052,-.024,.013,.013),(.050,.080,-.060,.010,.010),(.056,.098,-.105,.0025,.0025)],),([(.062,.0,-.030,.010,.010),(.088,.004,-.055,.0025,.0025)],)],extra=tailspikes(8,.035,.015,.050,.009),paint=wearpaint(hide('#74503c','#40291f',belly='#a98f6e',mott='#553629'),'#4a4436')))
DN=[(.80,.50,.165,.205),(.98,.70,.120,.145),(1.18,.78,.092,.112),(1.38,.88,.078,.092),(1.47,.98,.072,.080)]
QUAD=dict(
 dragon=dict(DR,f=[(.200,.62,.51),(.225,.36,.40),(.205,.15,.48)],h=[(.200,.66,-.52),(.230,.37,-.36),(.200,.20,-.64)],trunk=[(.80,.66,.13,.17),(.79,.48,.215,.245),(.75,.12,.235,.250),(.76,-.22,.225,.225),(.77,-.50,.195,.205),(.76,-.72,.110,.130)],neck=DN,fr=(.095,.070,.050,.50,1.75),hr=(.130,.080,.050,-.58,1.75),claw=2.2,clawc='#2e2622',at=(0,1.52,1.02),hs=1.85,nod=10,tail=DT,tails=6,tailr=(.130,.018),bones=WB,scales=.0185,smooth=['web'],hair=dict(top=.05,side=.03,belly=.05,neck=.03,leg=.02,foot=.01,face=.012,crown=.016,ruff=.02,tail=.03),hornc='#d8c4a0',nosec='#3a1a16',vox=.0095,
   extra=many(wings((.14,.88,.36),(.46,1.32,.11),(.75,1.74,.60),[(1.32,1.50,-.05),(1.22,1.10,-.62),(.92,.86,-.88),(.55,.80,-.80)],[(.20,.86,-.52),(.16,.92,-.15)],arm=.060),spikes([(.80,.44,.22),(.76,0,.235),(.77,-.45,.19)],9,.10,.040,lambda t:'chest' if t<.3 else 'spine' if t<.65 else 'hips'),tailspikes(12,.085,.034,.130,.018),neckspikes(DN,8,.085,.030)),paint=wyrmpaint('#5e2c24','#2e1614','#a08058','#6e4030')),
 griffon=None)
def bend(B,z0,F):
    """what was drawn straight along z, laid in curves: behind z0 every place goes to the line F gives for how far back it is"""
    S=np.linspace(0,8,1601);an=F(S);dx=np.cumsum(np.sin(an))*(S[1]-S[0]);dz=np.cumsum(np.cos(an))*(S[1]-S[0]);dx-=dx[0];dz-=dz[0]
    def g(p):
        p=A(p,float);s_=np.clip(z0-p[...,2],0,8);X=np.interp(s_,S,dx);Z=np.interp(s_,S,dz);a=np.interp(s_,S,an);b=p[...,2]<z0;return np.stack([np.where(b,X+p[...,0]*np.cos(a),p[...,0]),p[...,1],np.where(b,z0-Z+p[...,0]*np.sin(a),p[...,2])],-1),np.where(b,a,0)
    q,a=g(B.v);n=B.n;B.n=np.stack([n[:,0]*np.cos(a)+n[:,2]*-np.sin(a)*1,n[:,1],n[:,2]*np.cos(a)+n[:,0]*np.sin(a)],-1);B.v=q;B.bones=[(x,y,tuple(g(p)[0])) for x,y,p in B.bones]
    for o in bpy.data.objects:
        if o.type=='MESH' and not o.name.startswith(('bg','eye')):
            c=np.zeros(len(o.data.vertices)*3);o.data.vertices.foreach_get('co',c);c=c.reshape(-1,3);c=g(np.stack([c[:,0],c[:,2],-c[:,1]],-1))[0];o.data.vertices.foreach_set('co',np.stack([c[:,0],-c[:,2],c[:,1]],-1).ravel());o.data.update()
def serpent(name,o):
    """a long body drawn straight, its front raised, then laid in curves"""
    C=curve([(0,*q) for q in o['path']],61);L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))];L/=L[-1];hp=A(o['at'],float);hs=o['hs'];nm=['u4','u3','u2','u1','s0','s1','s2','s3','s4','s5'];tt=np.r_[np.linspace(.03,.24,4),np.linspace(.32,.88,6)] if not o.get('tt') else A(o['tt']);at_=lambda t:tuple(np.interp(t,L,C[:,i]) for i in range(3));pl={n:at_(t) for n,t in zip(nm,tt)}
    par=dict(s0='root',u1='s0',u2='u1',u3='u2',u4='u3',s1='s0',s2='s1',s3='s2',s4='s3',s5='s4');B=Beast(name,[('root','',(0,0,0))]+[(n,par[n],pl[n]) for n in('s0','u1','u2','u3','u4','s1','s2','s3','s4','s5')]+[('head','u4',tuple(hp+[0,-.02*hs,-.04*hs])),('jaw','head',tuple(hp+[0,-.040*hs,-.01*hs]))])
    rr=o['r'];rad=lambda t:np.interp(t,[q[0] for q in rr],[q[1] for q in rr]);tl_=o.get('tall',1.);BN=[(0,'u4')]+[((tt[i]+tt[i-1])/2,nm[i]) for i in range(1,10)];bone=lambda t:[b for a,b in BN if a<=t][-1];B.tube([(*C[i],rad(L[i]),rad(L[i])*tl_) for i in range(61)],BN,.02,'coat',60)
    if o.get('extra'):o['extra'](B,(C,L,rad,bone,tl_))
    G=headon(B,o,hp,hs,o.get('nod',0));H=[];LL=hairs(o)
    for i in range(0,61,2):
        d=C[min(i+1,60)]-C[max(i-1,0)];d/=np.linalg.norm(d);H.append((*C[i],LL['side']*float(np.clip(rad(L[i])/rad(.5),.45,1.2)),*d))
    B.along=lambda v:L[np.argmin(np.linalg.norm(v[:,None]*[0,1,1]-C[None],axis=2),1)];o=dict(o,B=B);finish(B,o,G,G['fine'],H,LL,None);z0=o['bend'][0];bend(B,z0,o['bend'][1]);return B
def fin(n,h,w,t0,t1,web=0,tag='fin',lean=.55):
    """thorns or a sail along the back"""
    def f(B,q):
        C,L,rad,bone,tl_=q;pr=None
        for i in range(n):
            t=t0+(t1-t0)*i/(n-1);c=A([np.interp(t,L,C[:,j]) for j in range(3)]);e=A([np.interp(min(1,t+.02),L,C[:,j]) for j in range(3)])-c;e/=np.linalg.norm(e);up=A([0,-e[2],e[1]]);up*=1 if up[1]>0 or abs(up[1])<.3 and up[2]<0 else -1;r=rad(t)*tl_;k=(.5+.5*min(1,i/3))*(1-.6*max(0,(t-.5)/.5));a=c+up*r*.7;b=c+up*(r+h*k)+e*h*k*lean;B.tube([(*a,w*k*.5,w*k*1.3),(*((a+b)/2),w*k*.36,w*k*.8),(*b,.0028,.0035)],bone(t),.008,tag,6)
            if web and pr is not None:p,q_=pr,(a,b);B.tube([(*(((p[0]+q_[0])*(1-u)+(p[1]+q_[1])*u)/2),.0055,float(np.linalg.norm((p[0]-q_[0])*(1-u)+(p[1]-q_[1])*u))/2) for u in(.02,.3,.55,.74)],bone(t),.006,'web',8)
            pr=(a,b)
    return f
def snakepaint(base,dark,belly,pat=None,patc=None,head=None,collar=None,web=None):
    def f(p):
        t=p.o['B'].along(p.v);N=len(p.v);c=np.tile(col(base),(N,1))*(1+.10*p.wob)[:,None];c=lerpc(c,col(dark),.5*ss(.3,.9,p.n[:,1]));u=ss(-.25,-.6,p.n[:,1])*(p.hd<.6)
        s_=p.z
        if pat=='zig':c=lerpc(c,col(patc),.95*ss(.016,.010,abs(p.x-.022*np.arcsin(np.sin(s_*42))/1.57))*(p.n[:,1]>.0)*(p.hd<.6));c=lerpc(c,col(patc),.8*ss(.012,.006,np.hypot(p.ax-.055,(np.mod(s_,.0748)-.037)*.8))*(p.hd<.6))
        if pat=='bars':c=lerpc(c,col(patc),.85*ss(.45,.75,np.sin(s_*70))*ss(.6,.1,p.n[:,1])*(p.hd<.6))
        if pat=='bands':c=lerpc(c,col(patc),.75*ss(.1,.6,np.sin(s_*11+1.2*np.sin(p.ax*9)))*(p.hd<.6))
        c=lerpc(c,col(belly),.92*u);H=np.tile(col(head or base),(N,1));H=lerpc(H,col(dark),.45*ss(.02,.05,p.hy));H=lerpc(H,col(belly),.85*ss(-.020,-.036,p.hy))
        c=c*(1-p.w)+H*p.w
        if collar:c=lerpc(c,col(collar[0]),.95*np.exp(-((p.hz+.105)/.018)**2)*(p.hd>.2));c=lerpc(c,col(collar[1]),.95*np.exp(-((p.hz+.145)/.018)**2)*(p.hd>.05)*(p.n[:,1]>-.2))
        w=np.isin(p.tag,['web','fin']);c[w]=(col(web or dark)*(1+(.03 if web else .2)*p.wob)[:,None])[w];return c
    return f
wave=lambda a,l:(lambda s:a*np.sin(s*2*np.pi/l)*ss(0,.25,s))
SNK=dict(skull=(.052,.036,.070),cheek=(.030,-.010,-.010,.030,.026,.046),muzzle=[(-.003,.050,.040,.027),(-.006,.085,.031,.022),(-.008,.108,.022,.016)],jaw=[(-.026,.000,.042,.015),(-.028,.060,.034,.012),(-.026,.100,.020,.008)],nose=.0055,ear=None,eye=((.0385,.012,.042),.0135,(.92,.10,.50),(.72,-.70)),mouth=[(-.03,-.018),(.03,-.022),(.08,-.021),(.11,-.018)],pupil=.42,slit=.30,scales=.013,lift=.07,hair=dict(side=.02,face=.008,crown=.009,ruff=.010,neck=.012))
GR=[(.27,.66),(.22,.62),(.12,.56),(.062,.46),(.055,.30),(.055,-.2),(.055,-.8),(.045,-1.4),(.022,-1.95),(.012,-2.2)]
BIGS=dict(DR,scales=.0165,tall=1.05,hair=dict(side=.03,face=.012,crown=.014,ruff=.016,neck=.02),nosec='#1c2420')
SER=dict(
 adder=dict(SNK,path=GR,r=[(0,.034),(.10,.036),(.22,.050),(.5,.060),(.75,.050),(.92,.022),(1,.007)],at=(0,.285,.735),hs=1.28,iris='#d0582a',bend=(.42,wave(1.05,1.15)),paint=snakepaint('#a08a68','#7f6a4e','#6b5a48','zig','#2a1e1a',head='#8f7858')),
 grass_snake=dict(SNK,path=GR,r=[(0,.032),(.10,.034),(.22,.046),(.5,.055),(.75,.045),(.92,.020),(1,.006)],at=(0,.285,.735),hs=1.22,iris='#d8a83a',slit=1.,pupil=.55,bend=(.42,wave(1.10,1.25)),paint=snakepaint('#6d7a48','#55613a','#d8d6b8','bars','#23261e',head='#66713f',collar=('#e8cf5a','#1d1c18'))),
 marsh_serpent=dict(BIGS,path=[(.62,.70),(.52,.66),(.36,.62),(.20,.52),(.125,.34),(.115,.0),(.115,-.6),(.10,-1.3),(.05,-2.0),(.02,-2.4)],r=[(0,.072),(.10,.076),(.25,.105),(.5,.125),(.72,.105),(.9,.050),(1,.014)],at=(0,.66,.80),hs=1.35,nod=6,iris='#8f8a34',horns=DR['horns'][1:2],hornc='#8f9468',bend=(.34,wave(1.0,1.55)),extra=fin(34,.070,.024,.05,.93),paint=snakepaint('#5a6a42','#36432e','#b5ad7c','bands','#3d4a30',web='#77805a')),
 river_wyrm=dict(BIGS,path=[(.80,.70),(.68,.64),(.48,.60),(.27,.50),(.135,.32),(.125,-.1),(.125,-.7),(.105,-1.4),(.05,-2.1),(.02,-2.5)],r=[(0,.080),(.10,.084),(.26,.115),(.5,.135),(.72,.110),(.9,.052),(1,.014)],at=(0,.85,.81),hs=1.50,nod=8,iris='#5a8f84',hornc='#cfd8cc',bend=(.34,wave(.95,1.7)),extra=fin(22,.13,.022,.05,.80,1),paint=snakepaint('#40575a','#22363a','#a8ae98','bands','#2f5660',web='#4c7470')),
 sea_serpent=dict(BIGS,path=[(.92,.86),(.80,.78),(.60,.72),(.36,.62),(.17,.42),(.13,.20),(.24,-.08),(.36,-.34),(.24,-.62),(.12,-.90),(.22,-1.18),(.30,-1.42),(.17,-1.70),(.06,-1.98),(.05,-2.25)],r=[(0,.084),(.10,.088),(.25,.120),(.5,.135),(.72,.105),(.9,.055),(1,.020)],at=(0,.98,.97),hs=1.58,nod=8,iris='#a08030',hornc='#a59f8a',bend=(.40,wave(.70,1.9)),extra=fin(24,.17,.022,.04,.90,1),paint=snakepaint('#33505e','#182c38','#a9b2a8','bands','#1f4358',web='#426e78')),
 basilisk=dict(BIGS,path=[(.60,.70),(.50,.66),(.34,.62),(.19,.52),(.115,.34),(.108,.0),(.108,-.5),(.09,-1.1),(.045,-1.7),(.018,-2.05)],r=[(0,.074),(.10,.078),(.25,.108),(.5,.122),(.72,.098),(.9,.046),(1,.012)],at=(0,.645,.80),hs=1.42,nod=6,iris='#b08c1e',pupil=.30,hornc='#6a3426',horns=[([(0,.050,.060,.010,.012),(0,.095,.075,.003,.004)],),([(0,.054,.020,.011,.014),(0,.115,.022,.003,.004)],),([(0,.050,-.025,.011,.014),(0,.115,-.040,.003,.004)],),([(0,.040,-.065,.010,.013),(0,.095,-.095,.003,.004)],),([(.040,.030,-.040,.009,.010),(.062,.082,-.070,.003,.003)],)],bend=(.34,wave(1.1,1.35)),extra=fin(30,.055,.022,.06,.92),paint=snakepaint('#6a6038','#3c3822','#ab9a70','bands','#48452a',head='#74663a',web='#7a3a28')))
def spider(name,o):
    LP=[((.085,.30,.215),(.25,.545,.44),(.43,.235,.67),(.50,.012,.80)),((.095,.30,.145),(.32,.565,.22),(.55,.24,.29),(.655,.012,.33)),((.095,.30,.060),(.32,.565,-.03),(.55,.24,-.12),(.655,.012,-.17)),((.085,.30,-.015),(.27,.555,-.25),(.45,.24,-.50),(.52,.012,-.63))]
    B=Beast(name,[('root','',(0,0,0)),('chest','root',(0,.30,.10)),('hips','chest',(0,.33,-.05)),('head','chest',(0,.32,.24)),('jaw','head',(0,.28,.28))]+side([q for i,(a,b,c,d) in enumerate(LP) for q in((f'p0_{i}','chest',a),(f'p1_{i}',f'p0*{i}',b),(f'p2_{i}',f'p1*{i}',c))]))
    fix=lambda s:re.sub(r'^(p\d)_(\d)([LR])$',r'\1\3\2',s);B.bones=[(fix(a),b,p) for a,b,p in B.bones]
    B.ball((0,.31,.10),(.125,.085,.150),'chest',.03,'coat');B.ball((0,.385,-.235),(.190,.175,.235),'hips',.02,'coat',(-14,0,0))
    for i,(a,b,c,d) in enumerate(LP):
        a,b,c,d=map(A,(a,b,c,d));m=(a+b)/2+[0,.025,0];k=1-.06*i;B.tube([(*a,.036*k,.036*k),(*m,.040*k,.042*k),(*b,.026*k,.028*k)],f'p0*{i}',.012,'leg',12);B.tube([(*b,.028*k,.030*k),(*((b+c)/2+[0,.012,0]),.030*k,.032*k),(*c,.018*k,.019*k)],f'p1*{i}',.010,'leg',12);B.tube([(*c,.020*k,.021*k),(*((c+d)/2+[0,.01,0]),.0175*k,.018*k),(*d,.0085,.0085)],f'p2*{i}',.010,'leg',12)
    G=headon(B,o,A(o['at'],float),o['hs'],0);LL=hairs(o);H=[(0,.40,.10,.05,0,.1,-1),(0,.55,-.2,.075,0,.2,-1),(.19,.38,-.24,.065,.1,-.3,-1),(0,.38,-.46,.055,0,-.5,-1),(0,.22,-.24,.05,0,-.2,-1),(.12,.31,.1,.04,.3,-.1,-1)]
    for a,b,c,d in LP:a,b,c,d=map(A,(a,b,c,d));H+=[(*((a+b)/2),.040,*(b-a)),(*((b+c)/2),.042,*(c-b)),(*((c+d)/2),.030,*(d-c))]
    return finish(B,o,G,G['fine'],H,LL,None)
import re
def spiderpaint(p):
    d,b,t=map(col,('#231c1c','#4a3830','#b08a4a'));N=len(p.v);c=np.tile(d,(N,1));c=lerpc(c,b,.6*ss(-.2,.6,p.wob));ab=p.z<-.03;c=lerpc(c,t,.85*ss(.030,.018,abs(p.ax-.055-.03*np.sin(p.z*38)))*ss(.2,.6,p.n[:,1])*ab*(p.tag=='coat'));L=p.tag=='leg';c=lerpc(c,t*.8,.75*L*ss(.4,.8,np.sin(np.hypot(p.ax,p.z)*38+p.y*8)));return c
SPIDER=dict(at=(0,.315,.255),hs=1.0,skull=(.080,.062,.062),cheek=(.030,-.020,.030,.030,.030,.030),muzzle=[(-.020,.040,.046,.030),(-.026,.058,.036,.026)],jaw=[(-.045,.030,.026,.018),(-.050,.040,.022,.014)],nose=.0001,ear=None,eye=((.021,.016,.056),.0150,(.25,.10,1),(1.2,-1.2,1.4)),eyes2=[((.052,.020,.044),.0100,(.70,.10,.7),(1.2,-1.2),1.4),((.026,.044,.044),.0080,(.30,.60,.8),(1.2,-1.2),1.4),((.058,.042,.018),.0085,(.85,.50,.2),(1.2,-1.2),1.4)],iris='#120c10',pupil=.8,white='#120c10',fangs=[([(.024,-.040,.066,.016,.018),(.024,-.075,.074,.012,.013),(.018,-.115,.066,.0025,.0025)],'jaw')],short=dict(lift=.22,wild=.2),long=dict(lift=.5,wild=.25,clump=.35),paint=spiderpaint)
def frog(name,o):
    B=Beast(name,[('root','',(0,0,0)),('hips','root',(0,.15,-.10)),('chest','hips',(0,.20,.06)),('head','chest',(0,.265,.14)),('jaw','head',(0,.225,.15))]+side([('f0','chest',(.10,.17,.10)),('h0','hips',(.09,.16,-.16)),('h1','h0*',(.215,.195,.02))]))
    B.tube([(0,.225,.13,.120,.085),(0,.195,.02,.135,.105),(0,.155,-.10,.115,.085),(0,.115,-.20,.060,.050)],[(0,'chest'),(.5,'hips')],.03,'coat',14)
    B.tube([(.095,.17,.10,.034,.038),(.145,.105,.075,.026,.028),(.140,.045,.125,.020,.020),(.140,.018,.140,.018,.014)],'f0*',.02,'leg',12)
    B.tube([(.075,.150,-.16,.055,.060),(.150,.175,-.07,.052,.058),(.215,.185,.025,.034,.036)],'h0*',.03,'leg',12);B.tube([(.215,.180,.025,.032,.034),(.205,.105,-.09,.028,.032),(.185,.045,-.17,.020,.022),(.195,.020,-.11,.018,.015),(.215,.016,-.01,.020,.012)],'h1*',.02,'leg',16)
    for i,(a,l) in enumerate(((-.55,.055),(-.05,.070),(.45,.066),(1.0,.050))):q=A([.142,.013,.145]);d=A([math.sin(a),0,math.cos(a)]);B.tube([(*q,.0095,.009),(*(q+d*l),.0065,.0065),(*(q+d*(l+.006)),.0095,.0075)],'f0*',.008,'leg',6)
    for i,(a,l) in enumerate(((-.45,.075),(-.10,.110),(.25,.125),(.60,.100),(.95,.070))):q=A([.215,.012,-.015]);d=A([math.sin(a),0,math.cos(a)]);B.tube([(*q,.010,.008),(*(q+d*l),.0065,.006),(*(q+d*(l+.006)),.009,.007)],'h1*',.012,'leg',6)
    B.tube([(.215,.010,.0,.012,.004),(.230,.009,.055,.036,.0038),(.240,.008,.085,.044,.0034)],'h1*',.006,'leg',8,(1,0,-.25))
    if o.get('warts'):
        rs=np.random.RandomState(4)
        for i in range(70):z=rs.uniform(-.17,.16);a=rs.uniform(.05,1.35);r=rs.uniform(.007,.014);y0=np.interp(z,[-.2,-.1,.02,.13],[.115,.155,.195,.225]);rx=np.interp(z,[-.2,-.1,.02,.13],[.058,.113,.133,.118]);ry=np.interp(z,[-.2,-.1,.02,.13],[.048,.083,.103,.083]);B.ball((rx*math.sin(a),y0+ry*math.cos(a),z),(r,r*.8,r),'chest' if z>-.04 else 'hips',.008,'coat')
    G=headon(B,o,A(o['at'],float),o['hs'],0);LL=hairs(o);return finish(B,o,G,G['fine']+[((.14,.02,.16),(.07,.03,.08),1),((.22,.02,.05),(.09,.03,.13),1)],[(0,.3,.1,.01,0,0,-1),(0,.2,-.2,.01,0,0,-1)],LL,None)
def frogpaint(base,dark,belly,line=None):
    def f(p):
        N=len(p.v);c=np.tile(col(base),(N,1))*(1+.08*p.wob)[:,None];s=np.sin(p.x*31+1.3*np.sin(p.z*23))*np.sin(p.z*34+p.y*20);s=np.sin(p.ax*31+1.3*np.sin(p.z*23))*np.sin(p.z*34+p.y*20);c=lerpc(c,col(dark),.85*ss(.45,.62,s)*(p.n[:,1]>-.2));L=p.tag=='leg';c=lerpc(c,col(dark),.7*L*ss(.4,.7,np.sin(p.z*60+p.ax*20)));c=lerpc(c,col(belly),.95*ss(-.15,-.55,p.n[:,1])*(~L));c=lerpc(c,col(belly),.9*ss(-.022,-.034,p.hy)*p.w[:,0]*(p.hz>-.05))
        if line:c=lerpc(c,col(line),.8*ss(.012,.006,abs(p.ax-.070))*(p.n[:,1]>.2)*(p.hd<.6))
        return c
    return f
FR=dict(at=(0,.262,.165),hs=1.0,skull=(.112,.062,.085),cheek=(.055,-.010,.010,.045,.040,.055),muzzle=[(-.006,.040,.098,.048),(-.012,.075,.075,.036),(-.016,.095,.050,.024)],jaw=[(-.036,.000,.100,.026),(-.040,.050,.082,.021),(-.036,.088,.050,.013)],nose=.0001,ear=None,eye=((.066,.050,.030),.0265,(.80,.28,.62),(.80,-.72)),mouth=[(-.05,-.020),(.03,-.027),(.09,-.025)],naked=1,vox=.006,pupil=.42,rough=.28)
FROGS=dict(frog=dict(FR,iris='#8f7030',paint=frogpaint('#4d5a30','#262e1b','#b3ad8c','#77804a')),toad=dict(FR,warts=1,rough=.6,iris='#8a5424',eye=((.066,.044,.030),.0245,(.80,.24,.62),(.60,-.66)),paint=frogpaint('#5e4e3a','#35291f','#a3967a')))
def seal(name,o):
    B=Beast(name,[('root','',(0,0,0)),('chest','root',(0,.21,.20)),('hips','chest',(0,.18,-.11)),('tail0','hips',(0,.12,-.50)),('neck0','chest',(0,.23,.24)),('head','neck0',(0,.375,.44)),('jaw','head',(0,.335,.47))]+side([('f0','chest',(.145,.13,.18))]))
    B.tube([(0,.36,.42,.100,.105),(0,.27,.31,.135,.145),(0,.205,.17,.185,.180),(0,.180,-.02,.200,.172),(0,.150,-.24,.160,.140),(0,.110,-.46,.095,.085),(0,.080,-.62,.050,.045)],[(0,'neck0'),(.24,'chest'),(.52,'hips'),(.86,'tail0')],.03,'coat',26)
    B.tube([(.150,.125,.18,.045,.030),(.215,.055,.13,.060,.020),(.265,.022,.06,.062,.013),(.285,.012,.01,.045,.008)],'f0*',.03,'fin',12,(0,.2,1));B.tube([(.020,.080,-.60,.035,.026),(.055,.070,-.72,.050,.016),(.095,.075,-.83,.062,.010),(.115,.080,-.88,.055,.007)],'tail0',.02,'fin',12)
    G=headon(B,o,A(o['at'],float),o['hs'],o.get('nod',0));LL=hairs(o);return finish(B,o,G,G['fine'],[(0,.38,.17,.022,0,-.1,-1),(.2,.2,.1,.022,0,-.1,-1),(0,.03,0,.02,0,0,-1),(0,.2,-.5,.02,0,0,-1),(.25,.03,.06,.010,.7,-.3,-.7),(.1,.08,-.8,.010,.3,0,-1),(0,.3,.45,.022,0,-1,-.4)],LL,None)
def sealpaint(p):
    a,b,l=map(col,('#8b8f94','#3c3e44','#d6d3cb'));N=len(p.v);c=np.tile(a,(N,1));c=lerpc(c,b,.55*ss(.2,.36,p.y)*(p.hd<.5));c=lerpc(c,l,.9*ss(.16,.08,p.y+.02*p.wob)*(p.tag=='coat'));rs=np.random.RandomState(2);S=np.c_[rs.uniform(.0,.2,70),rs.uniform(.08,.38,70),rs.uniform(-.55,.35,70)];d=np.min(np.stack([np.linalg.norm(np.c_[p.ax,p.y,p.z]-q,axis=1) for q in S]),0);c=lerpc(c,b,.8*ss(.034,.020,d));c=lerpc(c,b,.7*(p.tag=='fin'));H=np.tile(a*.9,(N,1));H=lerpc(H,l,.8*ss(-.01,-.04,p.hy));return c*(1-p.w)+H*p.w
SEAL=dict(at=(0,.415,.485),hs=1.15,nod=2,skull=(.082,.074,.088),cheek=(.044,-.020,.030,.040,.038,.046),muzzle=[(-.012,.060,.052,.040),(-.020,.092,.046,.034),(-.022,.112,.034,.026)],jaw=[(-.050,.030,.044,.022),(-.052,.076,.032,.015),(-.048,.102,.020,.010)],nose=.0200,ear=None,eye=((.043,.016,.062),.0235,(.60,.10,1),(.92,-.86)),mouth=[(.05,-.038),(.09,-.040),(.125,-.034)],whisk=.085,iris='#1a1010',pupil=.7,hair=dict(face=.007,crown=.012,ruff=.014,neck=.022),dl=0,paint=sealpaint)
def batty(name,o):
    B=Beast(name,[('root','',(0,0,0)),('hips','root',(0,.23,0)),('chest','hips',(0,.29,.06)),('neck0','chest',(0,.36,.11)),('neck1','neck0',(0,.385,.13)),('head','neck1',(0,.44,.17)),('jaw','head',(0,.41,.20))]+side([('ear','head',(.055,.51,.15)),('l0','hips',(.065,.17,-.01)),('l1','l0*',(.075,.09,.025)),('l2','l1*',(.070,.045,-.015)),('w0','chest',(.09,.33,.06)),('w1','w0*',(.25,.49,.02)),('w2','w1*',(.42,.62,.14))]))
    B.tube([(0,.375,.115,.085,.085),(0,.30,.055,.118,.112),(0,.215,.0,.095,.092),(0,.155,-.03,.050,.050)],[(0,'chest'),(.5,'hips')],.03,'coat',14);B.tube([(.06,.18,-.01,.032,.034),(.075,.095,.02,.018,.019),(.070,.040,-.01,.012,.013),(.070,.014,.0,.012,.010)],[(0,'l0*'),(.45,'l1*'),(.8,'l2*')],.02,'leg',12)
    for a in(-.4,0,.4):d=A([math.sin(a),0,math.cos(a)]);q=A([.07,.012,.0]);B.tube([(*q,.0075,.0075),(*(q+d*.045),.0055,.0055),(*(q+d*.062+[0,-.006,0]),.0014,.0014)],'l2*',.005,'claw',6)
    wings((.075,.335,.055),(.25,.50,.01),(.42,.63,.12),[(.80,.50,-.06),(.68,.26,-.20),(.44,.13,-.22)],[(.075,.18,-.04),(.075,.30,.0)],arm=.024)(B,None);G=headon(B,o,A(o['at'],float),o['hs'],0);LL=hairs(o);return finish(B,o,G,G['fine']+[((.45,.4,0),(.45,.35,.3),1)],[(0,.4,.02,.04,0,-.6,-.6),(.11,.3,.05,.04,.1,-1,-.3),(0,.3,.16,.04,0,-1,.1),(0,.2,.05,.035,0,-1,0),(.07,.1,.02,.012,0,-1,0)],LL,None)
def batpaint(p):
    b,d,w=map(col,('#5e4232','#2e221e','#4a322a'));N=len(p.v);c=np.tile(b,(N,1));c=lerpc(c,b*1.5,.6*ss(.3,.8,p.n[:,2])*(p.tag=='coat'));m=np.isin(p.tag,['web','arm','leg']);c[m]=(w*(1+.2*p.wob)[:,None])[m];H=np.tile(b*1.05,(N,1));H=lerpc(H,d,.8*ss(.05,.08,p.hz));H=lerpc(H,d,.8*(p.tag=='ear'));return c*(1-p.w)+H*p.w
BAT=dict(at=(0,.465,.185),hs=1.05,vox=.0055,skull=(.076,.070,.074),cheek=(.040,-.026,.022,.034,.034,.038),muzzle=[(-.014,.052,.040,.034),(-.020,.076,.032,.028)],jaw=[(-.046,.030,.036,.018),(-.046,.066,.024,.012)],nose=.0150,ear=((.042,.052,-.004),(.45,1,.05),.120,.042,'leaf'),eye=((.040,.012,.056),.0165,(.60,.08,1),(.80,-.75)),mouth=[(.03,-.034),(.06,-.036),(.09,-.032)],fangs=[([(.012,-.030,.082,.0040,.0040),(.012,-.046,.084,.001,.001)],'head')],bare=['web','arm','leg'],under=1.0,iris='#1a0e0a',nosec='#4a2e28',hair=dict(face=.008,crown=.020,ruff=.026,neck=.036),paint=batpaint)
MISC=dict(spider=(spider,SPIDER),frog=(frog,FROGS['frog']),toad=(frog,FROGS['toad']),seal=(seal,SEAL),bat=(batty,BAT))
# --- half bird, half beast
EAGLE=dict(skull=(.070,.070,.084),cheek=(.040,-.020,.014,.034,.040,.050),muzzle=[(.000,.050,.044,.042),(-.004,.072,.036,.035)],jaw=[(-.040,.020,.040,.022),(-.040,.062,.028,.014)],nose=.0001,eye=((.049,.018,.046),.0170,(.82,.02,.65),(.50,-.64)),brows=1.3,iris='#a8741c',pupil=.42,hornc='#d8a63c',
 horns=[([(0,.002,.066,.030,.034),(0,.002,.098,.026,.031),(0,-.012,.130,.018,.024),(0,-.038,.148,.010,.013),(0,-.066,.146,.003,.004)],),([(0,-.036,.056,.024,.014),(0,-.038,.090,.018,.011),(0,-.040,.114,.006,.005)],'jaw')])
def foldwing(c,r,rot,bone='w0*'):
    return lambda B,tl:B.ball(c,r,bone,.02,'wing',rot)
def quills(spec,colour):
    """long feathers by hand: each from a, over b, to c, how wide"""
    def f(B,p,fm):
        P=[];U=[];W=[];C=[]
        for a,b,c,w,u,k in spec():
            for g in(-1,1):P.append(curve([a,b,c],9)*[g,1,1]);U.append(np.tile(A(u)*[g,1,1],(9,1)));W.append(w);C.append(col(colour)*k)
        leaves('fur_long_q',A(P),A(U),A(W),A(C),fm,((0,.35),(.2,.8),(.6,1),(.88,.85),(1,.25)),np.random.RandomState(2),.25,rib=.14,root=.25)
    return f
def gq():
    for i in range(12):
        u=i/11;a=A([.235-.01*u,1.02-.10*u,.18-.10*u]);c=A([.200-.02*u,1.12-.34*u,-.62-.10*math.sin(u*3)]);yield a,(a+c)/2+[.035,.02,0],c,.036,(.95,.3,-.05),.62+.12*(i%2)
def griffpaint(p):
    g,w,l,d=map(col,('#573d28','#c4b79f','#8a6a45','#35251a'));N=len(p.v);c=np.tile(l,(N,1))*(1+.06*p.wob)[:,None];c=lerpc(c,l*1.25,.6*ss(.60,.45,p.y));f=ss(.02,.16,p.z);c=lerpc(c,g,f);c=lerpc(c,w,ss(1.02,1.16,p.y-.0*p.z)*(p.z>.4));c=lerpc(c,d,(p.tag=='wing')*ss(.15,-.25,p.z)*.7);c=lerpc(c,g,(p.tag=='wing')*ss(-.1,.2,p.z));fl_=(np.isin(p.tag,['leg','paw'])&(p.z>.1));c=lerpc(c,col('#a08444'),fl_*ss(.36,.28,p.y));H=np.tile(w,(N,1));H=lerpc(H,l,.4*ss(0,.7,p.wob));return c*(1-p.w)+H*p.w
QUAD['griffon']=dict(EAGLE,f=[(.150,.72,.44),(.165,.40,.35),(.150,.17,.42)],h=[(.150,.74,-.46),(.170,.42,-.32),(.150,.25,-.56)],trunk=[(.84,.62,.12,.17),(.84,.44,.195,.245),(.82,.12,.195,.215),(.83,-.20,.180,.185),(.82,-.46,.165,.180),(.80,-.64,.09,.11)],neck=[(.92,.52,.145,.190),(1.06,.64,.115,.145),(1.20,.71,.095,.112),(1.30,.77,.086,.094)],fr=(.080,.050,.036,.46,1.55),hr=(.110,.066,.042,-.52,1.45),claw=2.2,clawc='#241d1a',at=(0,1.375,.82),hs=1.62,nod=5,tail=[(.86,-.64),(.72,-.86),(.56,-1.08),(.50,-1.30),(.56,-1.48)],tails=6,tailr=(.030,.018),ear=((.044,.056,-.030),(.40,1,-.35),.090,.024,'leaf'),
  bones=side([('w0','chest',(.190,1.00,.28)),('w1','w0*',(.235,1.00,.02)),('w2','w1*',(.225,.98,-.24))]),hair=dict(top=.040,side=.036,belly=.045,neck=.085,leg=.020,foot=.008,face=.022,crown=.045,ruff=.055,tail=.030),H=[(.18,.95,.45,.075,.05,-.6,-1),(0,.72,.58,.080,0,-1,-.5),(.20,1.0,.1,.080,0,-.2,-1),(0,.58,-1.50,.13,0,-.1,-1),(.15,.50,.38,.040,0,-1,-.2)],feath=lambda p:(p.z>.04)&(p.y>.42)|(p.hd>.4)|(p.tag=='wing'),extra=foldwing((.190,.985,.06),(.052,.120,.285),(-8,-4,8)),after=quills(gq,'#4a3424'),paint=griffpaint)
def wyvern(name,o):
    tl=curve([(0,*q) for q in o['tail']],7);LG=[(.150,.66,-.06),(.185,.40,.09),(.165,.20,-.13)];hp=A(o['at'],float)
    B=Beast(name,[('root','',(0,0,0)),('hips','root',(0,.72,-.10)),('chest','hips',(0,.84,.16)),('neck0','chest',(0,.98,.32)),('neck1','neck0',(0,1.22,.38)),('head','neck1',tuple(hp+[0,-.03,-.08])),('jaw','head',tuple(hp+[0,-.08,-.01]))]+side([('ear','head',tuple(hp+[.1,.1,-.05])),('l0','hips',LG[0]),('l1','l0*',LG[1]),('l2','l1*',LG[2]),('w0','chest',(.13,.92,.18)),('w1','w0*',(.48,1.36,-.03)),('w2','w1*',(.84,1.75,.50))])+[(f'tail{i}','hips' if i==0 else f'tail{i-1}',tuple(p)) for i,p in enumerate(tl[:-1])])
    B.tube([(0,.93,.34,.110,.150),(0,.86,.18,.170,.200),(0,.77,-.05,.165,.180),(0,.68,-.26,.125,.135)],[(0,'chest'),(.5,'hips')],.05,'coat',18);nk=[(.96,.28,.125,.150),(1.10,.39,.090,.108),(1.26,.40,.072,.086),(1.40,.44,.064,.074),(1.49,.52,.062,.070)];B.tube([(0,*q) for q in nk],[(0,'chest'),(.15,'neck0'),(.55,'neck1'),(.9,'head')],.06,'coat',18)
    r0,r1=.115,.014;nt=len(tl)-1;B.tube([(*p,r0+(r1-r0)*(i/nt)**.8,r0+(r1-r0)*(i/nt)**.8) for i,p in enumerate(tl)],[(i/nt,f'tail{i}') for i in range(nt)],.05,'tail',14);e=tl[-1];d=tl[-1]-tl[-2];d/=np.linalg.norm(d);B.tube([(*(e-d*.02),.03,.012),(*(e+d*.06),.062,.012),(*(e+d*.17),.003,.003)],f'tail{nt-1}',.01,'horn',8)
    B.ball((.135,.60,-.04),(.085,.160,.130),'l0*',.05,'coat',(-20,0,0));B.tube([(.160,.52,.03,.085,.100),(.185,.41,.085,.056,.062),(.176,.30,-.03,.046,.052),(.165,.205,-.13,.034,.040),(.165,.09,-.05,.034,.036),(.165,.05,.0,.036,.034)],[(0,'l0*'),(.25,'l1*'),(.68,'l2*')],.03,'leg',18);paw(B,.165,.03,'l2*',1.75,2.2)
    wings((.13,.93,.18),(.48,1.36,-.03),(.84,1.75,.42),[(1.42,1.50,-.20),(1.30,1.08,-.72),(.98,.82,-.98),(.55,.74,-.92)],[(.10,.70,-.46),(.13,.86,-.10)],arm=.056)(B,tl)
    many(tailspikes(11,.060,.026,.115,.014,0,.9),neckspikes(nk,8,.070,.026),spikes([(.86,.16,.20),(.77,-.08,.18),(.68,-.28,.13)],5,.075,.032,lambda t:'chest' if t<.4 else 'hips'))(B,tl)
    G=headon(B,o,hp,o['hs'],o['nod']);LL=hairs(o);H=[(0,1.05,.15,.05,0,-.1,-1),(.16,.85,.1,.03,0,-.4,-1),(0,.66,.2,.05,0,-.6,-1),(0,.55,-.1,.05,0,-.1,-1),(0,.8,-.28,.05,0,-.1,-1),(.19,.42,.08,.02,0,-1,-.1),(.165,.2,-.1,.015,0,-1,0),(.165,.04,.05,.01,0,-.3,1)]
    for y,z,a,b in nk:H+=[(a,y,z,.03,0,-1,-.4),(0,y,z+b,.05,0,-1,-.1),(0,y,z-b,.04,0,-1,-.4)]
    for i in range(1,len(tl)):g=tl[i]-tl[i-1];g/=np.linalg.norm(g);H.append((*tl[i],.03,*g))
    return finish(B,o,G,G['fine']+[((.165,.03,.05),(.1,.09,.15),1)],H,LL,tl)
WYV=dict(DR,at=(0,1.545,.60),hs=1.55,nod=8,tail=[(.66,-.28),(.50,-.52),(.32,-.78),(.20,-1.06),(.16,-1.34),(.24,-1.60)],scales=.0175,smooth=['web'],hair=dict(top=.05,side=.03,face=.012,crown=.016,ruff=.02,neck=.03),hornc='#cfc3a6',iris='#a08a2a',vox=.0095,paint=wyrmpaint('#4c5240','#282d24','#98906e','#5c4c30'))
def hq():
    for i in range(9):
        u=i/8;a=A([.36+.14*u,1.02-.03*u,-.10-.04*u]);c=A([.50+.42*u,.36+.16*u,-.26-.02*u]);yield a,(a+c)/2+[.02,0,-.03],c,.040,(.1,.2,-1),.62+.12*(i%2)
    for i in range(6):
        u=i/5;a=A([.14+.20*u,.92+.08*u,-.10]);c=A([.20+.28*u,.40-.02*u,-.22]);yield a,(a+c)/2+[0,0,-.03],c,.044,(.05,.2,-1),.70+.1*(i%2)
    for i in range(4):
        u=i/3;a=A([.01+.03*u,.52,-.11]);c=A([.03+.13*u,.24+.02*u,-.42]);yield a,(a+c)/2,c,.036,(.2,.6,-.7),.55+.1*(i%2)
def harwing(B,tl):
    B.tube([(.06,.92,-.08,.040,.044),(.20,1.00,-.10,.036,.040),(.34,1.06,-.10,.032,.036)],'w0*',.03,'wing',10);B.tube([(.33,1.06,-.10,.032,.036),(.46,1.05,-.13,.028,.034),(.56,1.00,-.15,.022,.026)],'w1*',.03,'wing',10);B.tube([(.55,1.00,-.15,.022,.026),(.66,.90,-.18,.014,.018),(.72,.80,-.20,.006,.008)],'w2*',.02,'wing',8)
def harpaint(p):
    g,w,s,d=map(col,('#4a3e36','#a89884','#a5826c','#231d1a'));N=len(p.v);c=np.tile(g,(N,1));c=lerpc(c,w,.8*ss(.3,.8,p.n[:,2])*(p.ax<.12)*(p.tag=='coat'));c=lerpc(c,d,.6*(p.tag=='wing'));c=lerpc(c,s,np.isin(p.tag,['hand'])*1.);c=lerpc(c,s,(p.ax>.19)*(p.y<.80)*(p.tag=='coat')*ss(.85,.74,p.y));c=lerpc(c,col('#8a6c3c'),np.isin(p.tag,['leg','paw'])*ss(.30,.22,p.y));H=np.tile(s,(N,1));H=lerpc(H,d,ss(.020,.045,p.hy+.55*np.clip(-p.hz,-.03,.2)));return c*(1-p.w)+H*p.w
BIP['harpy']=dict(EAGLE,skull=(.070,.074,.080),hips=.55,chest=.80,nb=.98,stoop=.05,lx=.080,trunk=[(.49,0,.095,.085),(.58,.0,.090,.080),(.70,.0,.098,.085),(.84,.005,.135,.105),(.93,-.01,.120,.085),(1.00,0,.060,.056)],arm=[(.170,.90,.01),(.225,.65,.01),(.245,.42,.09)],ar=(.040,.034,.024),hand=1.0,claw=1.6,legs=[(.092,.32,.075),(.090,.165,-.065)],digi='paw',lr=(.075,.044,.024),ft=1.0,at=(0,1.145,.075),hs=1.32,nod=4,ear=None,horns=[([(0,.004,.066,.024,.024),(0,.002,.092,.019,.021),(0,-.012,.114,.012,.016),(0,-.036,.124,.003,.004)],),([(0,-.030,.056,.020,.010),(0,-.032,.080,.013,.008),(0,-.034,.098,.004,.004)],'jaw')],hornc='#4a3a34',iris='#9a6c1e',hair=dict(top=.075,side=.060,belly=.065,arm=.012,leg=.050,foot=.004,neck=.09,face=.004,crown=.095,ruff=.050),feath=lambda p:(np.isin(p.tag,['coat','wing','leg'])&(p.y>.24)&~((p.ax>.19)&(p.y<.80)&(p.tag=='coat')))|((p.hd>.4)&(p.hy>.03)),extra=harwing,after=quills(hq,'#30271f'),paint=harpaint)
_b=biped
def biped(name,o):
    B=None
    if name=='harpy':
        old=globals()['headon'];ex=o['extra']
        def ex2(B,tl):B.bones+=side([('w0','chest',(.06,.92,-.08)),('w1','w0*',(.33,1.06,-.10)),('w2','w1*',(.55,1.00,-.15))]);ex(B,tl)
        o=dict(o,extra=ex2)
    return _b(name,o)
def bony(name,o):
    """bare bones"""
    B=Beast(name,[('root','',(0,0,0)),('hips','root',(0,.64,0))]+side([('l0','hips',(.085,.61,0)),('l1','l0*',(.095,.34,.015))])+[('spine','hips',(0,.70,0)),('chest','spine',(0,.86,0))]+side([('a0','chest',(.190,1.045,-.01)),('a1','a0*',(.225,.790,-.015)),('a2','a1*',(.240,.560,.035))])+[('neck0','chest',(0,1.08,-.01)),('head','neck0',(0,1.19,.02)),('jaw','head',(0,1.16,.045))])
    T=B.tube;L_=lambda a,b,r,bn,k=1.7:T([(*a,r*k,r*k),(*(A(a)*.86+A(b)*.14),r*1.05,r*1.05),(*((A(a)+A(b))/2),r*.85,r*.85),(*(A(a)*.14+A(b)*.86),r*1.05,r*1.05),(*b,r*k*.95,r*k*.95)],bn,.006,'bone',22)
    for i in range(19):
        t=i/14;y=.655+.43*t;z=-.035+.030*math.sin(min(t,1)*3.1)-.015*min(t,1)+.055*max(t-1,0);b='hips' if y<.69 else 'spine' if y<.85 else 'chest' if y<1.07 else 'neck0';r=.024-.007*min(t,1.);B.ball((0,y,z),(r,.0125,r),b,.004,'bone');T([(0,y,z-.015,.006,.007),(0,y-.008,z-.045,.004,.006)],b,.004,'bone',4);T([(.012,y,z-.010,.005,.006),(.038-.008*t,y+.002,z-.018,.004,.005)],b,.004,'bone',4)
    # pelvis: two bowls
    T([(.012,.655,-.045,.018,.022),(.065,.695,-.035,.015,.034),(.105,.690,.005,.012,.026),(.085,.630,.020,.018,.022),(.045,.595,.030,.013,.013),(.0,.592,.042,.012,.011)],'hips',.010,'bone',24)
    # ribs
    for i in range(9):
        t=i/8;y=1.035-.031*i;w=.070+.052*math.sin(.5+t*2.0);dp=.060+.022*math.sin(.4+t*2.2);zf=.070+.012*math.sin(t*3);dr=.030+.040*t;P=[(.016,y,-.040,.0075,.0075),(w*.75,y+.004,-.052,.0070,.0080),(w,y-dr*.35,-.005,.0066,.0085),(w*.80,y-dr*.8,dp*.75,.0064,.0085)]+([(.020,y-dr,zf+.010,.0060,.0075)] if i<7 else []);T(P,'chest' if i<6 else 'spine',.004,'bone',26)
    T([(0,1.020,.078,.020,.008),(0,.95,.092,.016,.008),(0,.86,.094,.013,.007),(0,.82,.088,.006,.005)],'chest',.006,'bone',10);T([(.012,1.045,.070,.009,.009),(.10,1.070,.035,.0078,.0078),(.185,1.062,-.010,.011,.010)],'chest',.006,'bone',10);T([(.07,1.03,-.062,.040,.007),(.095,.96,-.070,.034,.0065),(.10,.89,-.066,.010,.005)],'chest',.006,'bone',10);T([(.08,1.030,-.070,.008,.008),(.175,1.060,-.030,.012,.011)],'chest',.006,'bone',6)
    L_((.190,1.045,-.01),(.225,.800,-.015),.0135,'a0*');L_((.216,.782,-.018),(.226,.575,.030),.0088,'a1*');L_((.238,.784,-.010),(.248,.572,.036),.0080,'a1*')
    for j in range(6):B.ball((.226+.008*(j%3),.553-.011*(j//3),.024+.012*(j%3)),(.0095,.0085,.0095),'a2*',.003,'bone')
    for i,(z,l) in enumerate(((.012,.070),(.028,.080),(.044,.082),(.060,.072))):
        a=A([.238,.538,z]);d=A([.02,-1,.12+(z-.036)*3]);d/=np.linalg.norm(d);p=a
        for ln_,r in((.055,.0062),(l*.45,.0054),(l*.33,.0048),(l*.24,.0040)):L_(tuple(p),tuple(p+d*(ln_-.004)),r,'a2*',1.35);p=p+d*ln_;d=d+A([-.10,0,0]);d/=np.linalg.norm(d)
    p=A([.226,.548,.052]);d=A([-.2,-.7,.7]);d/=np.linalg.norm(d)
    for ln_,r in((.034,.0066),(.026,.0056),(.020,.0044)):L_(tuple(p),tuple(p+d*(ln_-.003)),r,'a2*',1.35);p=p+d*ln_
    L_((.090,.615,0),(.097,.355,.012),.0175,'l0*');B.ball((.097,.338,.030),(.014,.016,.009),'l1*',.005,'bone');L_((.095,.325,.008),(.098,.075,-.012),.0150,'l1*');L_((.118,.315,.0),(.113,.070,-.014),.0068,'l1*')
    B.ball((.099,.030,-.040),(.016,.022,.026),'l1*',.012,'bone');B.ball((.099,.048,.005),(.018,.016,.028),'l1*',.012,'bone')
    for i in range(5):
        x=.078+.0125*i;L_((.088+.006*i,.036,.022),(x,.016,.092-.004*i),.0062,'l1*',1.3);L_((x,.015,.096-.004*i),(x+.001,.012,.128-.007*i),.0056,'l1*',1.3)
    G=headon(B,o,A(o['at'],float),o['hs'],0)
    B.xf=G['HF']
    B.carve(B.B_((.030,-.004,.082),(.0225,.0205,.034)),.005)      # sockets
    B.carve(B.T([(.0045,-.020,.100,.0035,.010),(.0065,-.036,.100,.0068,.010)],8),.003)   # nose
    B.carve(B.B_((.086,-.012,.028),(.020,.026,.030)),.012)        # temples
    B.tube([(.034,-.024,.066,.010,.009),(.056,-.026,.046,.008,.007),(.066,-.024,.010,.006,.006)],'head',.008,'bone',10)   # cheek bones
    for j in range(5):
        x=.0045+.0088*j;zt=.090-.0011*(j*2.1)**2;B.ball((x,-.063,zt),(.0056,.0100,.0052),'head',.0015,'tooth');B.ball((x,-.0795,zt-.003),(.0054,.0090,.0050),'jaw',.0015,'tooth')
    B.xf=None
    r_=finish(B,o,G,G['fine']+[((.24,.47,.05),(.05,.12,.07),1),((.1,.03,.05),(.06,.05,.12),1)],[(0,1,0,.01,0,-1,0),(0,.3,0,.01,0,-1,0)],hairs(o),None)
    drape(B,dict(top=(.705,0,.120,.076),hip=(.645,0,.136,.092),hem=(.37,.01,.150,.112)),'#4b4137');return r_   # what is left of what it was buried in
def bonepaint(p):
    a,b,d=map(col,('#d9cda8','#a08a62','#3a2e24'));N=len(p.v);c=np.tile(a,(N,1));c=lerpc(c,b,.75*ss(-.1,.8,p.wob));c=lerpc(c,b*.7,.6*ss(.1,-.8,p.n[:,1]));H=lerpc(np.tile(a*1.05,(N,1)),b,.6*ss(.0,.8,p.wob));H=lerpc(H,d*.35,.97*np.maximum(spot(np.c_[abs(p.hx),p.hy,p.hz],[.030,-.004,.066],[.026,.024,.022]),spot(p.h,[.0,-.030,.088],[.009,.013,.012])));H=lerpc(H,a*1.25,.8*(p.tag=='tooth'));H=lerpc(H,d,.9*ss(.0060,.0030,abs(p.hx-.0078*np.round(p.hx/.0078)-.0)*0+abs(np.mod(p.hx+.0039,.0078)-.0039)+.0025)*(abs(p.hy+.063)<.010)*(p.hz>.04)*0);return c*(1-p.w)+H*p.w
SKEL=dict(at=(0,1.265,.015),hs=1.08,vox=.0058,skull=(.073,.074,.088),cheek=(.040,-.032,.044,.026,.018,.022),muzzle=[(-.030,.045,.042,.036),(-.048,.064,.034,.026)],jaw=[(-.080,.000,.046,.016),(-.098,.045,.034,.014),(-.098,.070,.026,.012)],nose=.0001,ear=None,eye=((.030,-.004,.050),.0050,(.10,.0,1),(1.2,-1.2,1.45,0)),brows=.8,mouth=[(.01,-.0715),(.05,-.0715),(.09,-.0715)],naked=1,rough=.6,iris='#8fd0dc',pupil=.10,white='#7fd8f0',paint=bonepaint,extra=lambda B,q:None)
MISC.update(wyvern=(wyvern,WYV),skeleton=(bony,SKEL))
if __name__=='__main__':
    k=sys.argv[-1]
    if k in BIP:o=BIP[k];B=biped(k,o)
    elif k in QUAD:o=QUAD[k];B=animal(k,o)
    elif k in SER:o=SER[k];B=serpent(k,o)
    else:f_,o=MISC[k];B=f_(k,o)
    save(B,k);say('saved');H_=float(B.v[:,1].max());W_=float(np.ptp(B.v,0).max());look(B,k,H_*.5,max(H_*4.2,W_*2.5),(0,o['at'][1],o['at'][2]),2.0*o['hs']);say('drawn')
