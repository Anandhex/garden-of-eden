"""four-legged animals from a table: trunk, legs, head, ears, tail, hair and paint. usage: b.sh small.py bear"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from quad import *
def headon(B,o,hp,z,nod):
    """the head, drawn round its own middle"""
    d=pt=w=0
    HF=(A([0,0,0.]),z,hp,nod);B.xf=HF;s=A(o.get('skull',(.084,.080,.095)));B.ball((0,0,0),s,'head',.03,'face');ck=o.get('cheek',(.046,-.036,.030,.042,.046,.058));B.ball(ck[:3],ck[3:],'head',.035,'face')
    mz=o['muzzle'];B.tube([(0,*q) for q in mz],'head',.030,'muzzle');B.tube([(0,*q) for q in o['jaw']],'jaw',.009,'jaw')
    ny,nz=mz[-1][:2];nw=o.get('nose',.021)
    if o.get('disc'):
        B.tube([(0,ny,nz-.012,nw*.92,nw*.80),(0,ny+.001,nz+.012,nw*1.06,nw*.92),(0,ny+.002,nz+.020,nw*.96,nw*.82)],'head',.006,'nose',8);B.carve(B.B_((0,ny+.004,nz+.020+.30),(.30,.30,.30)),.006);B.carve(B.B_((nw*.40,ny+.003,nz+.020),(nw*.18,nw*.30,.012)),.004)
    elif o.get('broad'):   # a bull's: a wide wet pad with nostrils set far apart
        B.ball((0,ny+nw*.20,nz+nw*.62),(nw*1.28,nw*.80,nw*.52),'head',.010,'nose');B.ball((nw*.86,ny+nw*.36,nz+nw*.50),(nw*.52,nw*.60,nw*.52),'head',.008,'nose');B.carve(B.B_((nw*.98,ny+nw*.42,nz+nw*.98),(nw*.24,nw*.32,nw*.36),(0,38,24)),nw*.12)
    else:B.ball((0,ny+nw*.42,nz+nw*.72),(nw,nw*.76,nw*.78),'head',.006,'nose');B.ball((0,ny-nw*.20,nz+nw*.66),(nw*.42,nw*.55,nw*.55),'head',.006,'nose');B.carve(B.B_((nw*.56,ny+nw*.31,nz+nw*1.32),(nw*.22,nw*.17,nw*.38),(0,30,20)),nw*.13)
    if o.get('tusk'):t_=o['tusk'];B.tube([(t_[0],t_[1],t_[2],.0085,.0085),(t_[0]+.016,t_[1]+.018,t_[2]+.010,.0075,.0075),(t_[0]+.020,t_[1]+.045,t_[2]+.002,.0025,.0025)],'jaw',.004,'tusk',8)
    if o.get('teeth'):t_=o['teeth'];B.tube([(.005,t_[0],t_[1],.0052,.0035),(.005,t_[0]-t_[2],t_[1]-.002,.0050,.0028)],'head',.002,'tusk',4)
    if o.get('noses'):   # a great lump of a nose
        l_,r_,dr=o['noses'];y0=.004;z0=s[2]*.86;B.tube([(0,y0+.022,z0-.010,r_*.55,r_*.6),(0,y0,z0+l_*.45,r_*.72,r_*.75),(0,y0-dr*.8,z0+l_*.95,r_*1.05,r_*1.0),(0,y0-dr*1.05,z0+l_,r_*.8,r_*.8)],'head',.018,'snout');B.ball((r_*.85,y0-dr*.92,z0+l_*.74),(r_*.52,r_*.50,r_*.62),'head',.010,'snout')
    ears=[]
    if o.get('ear'):
        # ears: where, which way, how long, how wide, what kind
        (_,d,L,w,kind)=o['ear'];d=A(d,float);d/=np.linalg.norm(d);sd=np.cross(d,[0,0,1.]);sd/=np.linalg.norm(sd);fc=np.cross(sd,d);fc*=np.sign(fc[2]);sd=tuple(sd)
        if kind=='round':
            pr=((-.25,.62,.030),(.25,1.0,.017),(.62,.98,.013),(.88,.66,.011),(1.0,.30,.008));ho=((.18,.66),(.50,.74),(.78,.52),(.88,.25))
        elif kind=='long':pr=((-.10,.72,.028),(.12,.86,.020),(.45,1.0,.014),(.75,.82,.011),(.93,.45,.008),(1.,.15,.006));ho=((.10,.55),(.45,.74),(.75,.56),(.92,.18))
        else:pr=((-.15,.95,.030),(.25,1.0,.018),(.60,.74,.012),(1.,.18,.006));ho=((.10,.70),(.40,.72),(.68,.44),(.88,.12))
        sw=o.get('fold',0);pt=lambda t:A(o['ear'][0])+d*L*t+A([0,-1,.9])*sw*max(0,t-.45)**1.5*L
        B.tube([(*pt(t),w*a,b) for t,a,b in pr],'ear*',.014,'ear',14,sd);B.carve(B.T([(*(pt(t)+fc*.017),w*a,.014) for t,a in ho],14,sd),.006,'inear')
        ears=[(tuple(pt(.45)),(max(w*1.4,.05),L*.75+.02,max(.05,w)))]
    ec,eR,aim,op=o['eye'];pass
    for t_ in o.get('horns',[]):B.tube(t_[0],t_[1] if len(t_)>1 else 'head',.008,'horn',max(12,5*len(t_[0])))
    for t_ in o.get('fangs',[]):B.tube(t_[0],t_[1],.003,'tusk',6)
    if o.get('brows'):b_=o['brows'];B.tube([(ec[0]*.60,ec[1]+eR*.95,ec[2]+eR*1.25,.012*b_,.008*b_),(ec[0]*1.02,ec[1]+eR*1.20,ec[2]+eR*.35,.013*b_,.009*b_),(ec[0]*1.02,ec[1]+eR*1.05,ec[2]-eR*1.6,.008*b_,.006*b_)],'head',.010,'face',8)
    B.eye(ec,eR,aim,op[:2],op[2] if len(op)>2 else .92,op[3] if len(op)>3 else .15,1.17);[B.eye(*e_) for e_ in o.get('eyes2',[])];HX=B.X;HS=B.Z();B.xf=None
    fine=[(HX(p),A(r)*HS,1) for p,r in [((.02,ny,nz-.02),(.10,.10,.12)),(ec,(.045,.045,.045))]+[(e_[0],(.03,.03,.03)) for e_ in o.get('eyes2',[])]+ears]
    return dict(HF=HF,HS=HS,HX=HX,fine=fine,s=s,ck=ck,mz=mz,ny=ny,nz=nz,nw=nw,ec=ec,eR=eR,d=d,pt=pt)
def hairs(o):L_=dict(top=.06,side=.05,belly=.05,neck=.07,leg=.02,foot=.008,tail=.07,face=.010,crown=.022,ruff=.045);L_.update(o.get('hair',{}));return L_
def finish(B,o,G,fine,H,L_,tl,x0=.1):
    """skin, colours, hair (or scales) and eyes"""
    HF,HS,HX,s,ck,mz,ny,nz,nw,ec,eR,d,pt=[G[q] for q in('HF','HS','HX','s','ck','mz','ny','nz','nw','ec','eR','d','pt')];z=HF[1]
    B.surface(o.get('vox',.0085),fine);say('skin',len(B.v));B.owners(24);v=B.v;n=B.n;x,y,zz=v.T;ax=abs(x);tag=B.tag;h,hd,w_,q,lo,near=frames(B,HF);hx,hy,hz=h.T;inear=(tag=='ear')&(n[:,2]>.15)
    sk=s;mzm=mz[len(mz)//2];HH=[(0,ny+.01,nz,L_['face']*.6,0,.3,-1),(.03,mzm[0],mzm[1],L_['face'],.2,-.1,-1),(0,mzm[0]+mzm[3],mzm[1],L_['face'],0,.4,-1),(ec[0],ec[1]+.04,ec[2],L_['face']*1.4,.2,.6,-1),(0,sk[1],.01,L_['crown'],0,.2,-1),(ck[0]+ck[3],ck[1],ck[2],L_['ruff'],.8,-.35,-.9),(ck[0]+.02,ck[1]-ck[4],ck[2]-.04,L_['ruff']*1.3,.5,-.8,-1),(0,o['jaw'][1][0]-.03,o['jaw'][1][1],L_['face']*1.4,0,-.3,-1),(0,ck[1]-ck[4]-.02,-.02,L_['ruff']*1.2,0,-.8,-.9),(0,.05,-.09,L_['neck']/z,0,.05,-1)]+([(*pt(.4),L_['face']*1.4,*(d+[.1,0,-.25])),(*pt(.95),L_['face'],*(d+[0,0,-.1]))] if pt else [])
    ln,fl=flows(B,H,HH,h,w_,HS)
    p=type('P',(),dict(v=v,n=n,x=x,y=y,z=zz,ax=ax,h=h,hx=hx,hy=hy,hz=hz,hd=hd,w=w_,tag=tag,inear=inear,near=near,lo=lo,o=o,tl=tl,wob=np.sin(zz*23+y*31)*np.sin(y*17-zz*11+ax*30)));c=o['paint'](p)
    bare=np.isin(tag,['nose','claw','hoof','tusk','horn'])|np.isin(tag,o.get('bare',[]))
    skin=c*o.get('under',.60)
    for t_,c_ in(('nose',o.get('nosec','#1d1a1c')),('claw',o.get('clawc','#2a2420')),('hoof','#2a2321'),('tusk','#e8dcc0'),('horn',o.get('hornc','#cbb58e'))):skin[tag==t_]=col(c_)
    if 'tail' in o.get('bare',[]):m_=tag=='tail';skin[m_]=(col(o['tailc'])*(.80+.28*np.sin((zz*1.0+y*.5)*260))[:,None])[m_]
    line=near*ss(.0065,.0020,lo);skin=lerpc(skin,col('#17110f'),line);mo=o.get('mouth')
    lips=ln*0
    if mo:
        mo=A(mo);lips=(hd>.5)*(hz>mo[0,0])*(hz<mo[-1,0]+.01)*np.exp(-((hy-np.interp(hz,mo[:,0],mo[:,1]))/.0034)**2)*(hx>.005);skin=lerpc(skin,col('#1a1416'),lips*.95)
    skin[inear]=lerpc(skin[inear],col(o.get('inear','#74534a')),np.full(inear.sum(),.8));ln=ln*np.where(bare,0,1)*(1-near*ss(.011,.003,lo))*(1-w_[:,0]*ss(1.55,1.15,np.linalg.norm(h-A([0,ny+nw*.35,nz+nw*.7]),axis=1)/max(nw,.006)));ok=(ln>.003)&~inear&~bare&~(near&(lo<.004))&(lips<.35)
    for e_ in B.eyes[1:]:l2_,_r=B.lids(e_,q);n2=(np.linalg.norm(q-e_['c'],axis=1)<e_['R']*1.9);ln=ln*(1-n2*ss(.007,.002,l2_));ok=ok&~(n2&(l2_<.004));skin=lerpc(skin,col('#17110f'),n2*ss(.0055,.0015,l2_))
    if o.get('kilt'):ln=ln*(1-((y>o['kilt'][0]+.03)&(y<o['kilt'][1])&(ax<o['kilt'][2])))   # nothing grows through what is worn
    ok=ok&(ln>.003);fz_=o['feath'](p) if o.get('feath') else None
    if fz_ is not None:ok_=ok&fz_;ok=ok&~fz_
    ks=o.get('k',1.)
    if o.get('naked'):
        B.length=ln*0;B.longf=.05;m=mat('skin',rough=o.get('rough',.5),vc='Col',spec=.4);fm=mat('fur',rough=.6,vc='Col',spec=.2);B.body(m,np.where((bare|inear|(line>.3)|(lips>.3))[:,None],skin,c))
    elif o.get('scales'):
        sc_=o['scales'];B.length=np.where(ok,.012,0);B.longf=.05;m=mat('skin',rough=.5,vc='Col',spec=.4);fm=mat('fur',rough=.45,vc='Col',spec=.45);B.body(m,lerpc(c*.62,skin,np.clip(bare+line+lips+inear,0,1)));no=np.isin(tag,o.get('smooth',[]));w0_=sc_*np.interp(ln,[0,.02,.06],[.5,1,1.5])*np.where(hd>.5,.62*max(1,z*.7),1);B.feathers('fur_short_s',ok&~no,w0_*2.1,w0_,w0_*.92,fl,c,fm,o.get('lift',.10),3,edge=.35,shape=((0,.6),(.2,.95),(.5,1),(.8,.72),(1,.10)),wild=.05,rib=.10)
    elif o.get('sparse'):   # a skin with a few bristles
        B.length=ln*.0;B.longf=.026;m=mat('skin',rough=.55,vc='Col',spec=.35);fm=mat('fur',rough=.6,vc='Col',spec=.2);skin=np.where(bare[:,None]|inear[:,None]|(line>.3)[:,None]|(lips>.3)[:,None],skin,c);B.body(m,skin);B.fur('fur_short',np.where(ok,o['sparse'],0),np.maximum(ln,.012),fl,c*1.12,fm,rad=.0011,gap=.018,lift=.16,clump=.2,n=6,seed=5,rootd=.05,tipl=.1,alone=.8)
    else:fm=coat(B,ln,fl,c,skin,ok,.026,70000,o.get('dl',34000),hd>.5,ks,o.get('short',{}),o.get('long',{}))
    if fz_ is not None:wd_=np.clip(ln*.34,.010,.034);B.length=np.where(ok_,np.maximum(B.length,.05),B.length);B.feathers('fur_long_x',ok_,ln*1.05,wd_,wd_*.74,fl,c,fm,.07,3,edge=.30)
    if o.get('after'):o['after'](B,p,fm)
    if o.get('spines'):
        m_=o['spines'](p);B.length=np.where(m_,.055,B.length);B.fur('fur_long_s',np.where(m_,26000,0),np.full(len(v),.105),fl+n*.55,np.tile(col('#6a5138'),(len(v),1)),fm,rad=.0036,gap=.02,lift=.75,clump=.10,n=9,seed=11,wild=.35,rootd=.35,tipl=.9,alone=.9,sway=.0)
    if o.get('whisk'):   # whiskers, a few fine ones each side
        rs=np.random.RandomState(3);P=[]
        for g in(-1,1):
            for i in range(9):a=A([.024+.006*(i%3),ny-.006+.006*(i//3),nz-.022-.008*(i%3)]);d2=A([1.,-.15+.16*(i//3)+rs.normal(0,.05),-.35-.2*(i%3)]);l=o['whisk'];P.append(np.stack([Beast.X(type('q',(),dict(xf=HF,hpre=B.hpre,pre=B.pre))(),a+d2*l*t+[0,-.03*t*t,0]) for t in np.linspace(0,1,9)])*[g,1,1])
        P=A(P);strands('hair_w',P,np.tile([0,1.,0],(len(P),9,1)),np.full((len(P),9),.0010)*np.linspace(1,.2,9),np.tile(col(o.get('whiskc','#e8e0d4')),(len(P),9,1)),fm)
    eyeballs(B,o.get('iris','#3a2012'),o.get('pupil',.55),o.get('white','#1c120e'),1.45);return B
def animal(name,o):
    f=[tuple(q) for q in o['f']];h_=[tuple(q) for q in o['h']];hp=A(o['at'],float);z=o.get('hs',1.);nod=o.get('nod',0);tr=o['trunk'];nk=o['neck'];tl=o.get('tail')
    if tl is not None:n=o.get('tails',1);tl=curve([(0,*q[:2]) for q in tl],n+1)
    e0=A((o.get('ear') or [(.06,.06,-.02)])[0]);tb=[tuple(p) for p in tl[:-1]] if tl is not None else []
    B=bones(name,(0,h_[0][1]+.03,h_[0][2]),(0,(f[0][1]+h_[0][1])/2+.05,0),(0,f[0][1]+.03,f[0][2]),f[:3],h_[:3],(0,*nk[0][:2]),(0,*nk[len(nk)//2][:2]),tuple(hp+[0,-.02,-.05*z]),tuple(hp+[0,-.045*z,.01*z]),tuple(hp+e0*z),tb)
    if o.get('bones'):B.bones+=o['bones']
    zc,zs,zh=f[0][2],0,h_[0][2];z0,z1=tr[0][1],tr[-1][1];T=lambda q:(z0-q)/(z0-z1)
    B.tube([(0,*q) for q in tr],[(0,'chest'),(T((zc+zs)/2),'spine'),(T((zs+zh)/2),'hips')],.04,'coat',22);B.tube([(0,*q) for q in nk],[(0,'chest'),(.12,'neck0'),(.55,'neck1'),(.9,'head')],o.get('kn',.06),'coat',16)
    for q in o.get('lumps',[]):B.ball(q[0],q[1],q[2],q[3] if len(q)>3 else .06,'coat')
    a0,a1,a2,az,ar=o['fr'];x0=f[0][0]
    B.ball((x0*.86,f[0][1]+.02,f[0][2]),(a0*1.0,a0*1.7,a0*1.35),'f0*',.05,'coat',(-14,0,0));B.tube([(x0,f[0][1]-.02,f[0][2],a0*.95,a0*1.2),(f[1][0],f[1][1],f[1][2]+.01,a1,a1*1.12),(f[2][0],f[2][1],f[2][2],a2,a2*1.05),(f[2][0],ar*.045+.01,az-.01,a2*1.05,a2*1.05)],[(0,'f0*'),(.36,'f1*'),(.76,'f2*')],.03,'leg',18)
    b0,b1,b2,bz,br=o['hr'];x1=h_[0][0]
    B.ball((x1*.80,h_[0][1]-.03,h_[0][2]+.02),(b0*.95,b0*2.0,b0*1.7),'h0*',.05,'coat',(-22,0,0));B.tube([(x1,h_[0][1]-.09,h_[0][2]+.05,b0*.95,b0*1.35),(h_[1][0],h_[1][1],h_[1][2]-.01,b1,b1*1.3),(h_[2][0],h_[2][1],h_[2][2],b2,b2*1.15),(h_[2][0],br*.045+.01,bz-.02,b2,b2)],[(0,'h0*'),(.22,'h1*'),(.70,'h2*')],.03,'leg',18)
    if o.get('hoof'):cloven(B,f[2][0],az,.052*ar,'f2*',ar);cloven(B,h_[2][0],bz,.052*br,'h2*',br)
    else:
        ck=o.get('claw',1.);paw(B,f[2][0],az,'f2*',ar,ck)
        if o.get('longfoot'):lf=o['longfoot'];B.tube([(h_[2][0],.030*br,h_[2][2]-.01,.028*br,.026*br),(h_[2][0]+.004,.026*br,h_[2][2]+lf*.5,.030*br,.022*br),(h_[2][0]+.008,.022*br,h_[2][2]+lf,.026*br,.018*br)],'h2*',.02,'paw',12)
        else:paw(B,h_[2][0],bz,'h2*',br,ck)
    if tl is not None:r0,r1=o.get('tailr',(.03,.015));nt=len(tl)-1;B.tube([(*p,r0+(r1-r0)*i/nt,r0+(r1-r0)*i/nt) for i,p in enumerate(tl)],[(i/nt,f'tail{i}') for i in range(nt)],.03,'tail',14)
    if o.get('extra'):o['extra'](B,tl)
    G=headon(B,o,hp,z,nod)
    fine=G['fine']+[((f[2][0],.03,az),(.055*ar,.05*ar,.08*ar),1),((h_[2][0],.03,bz+(o.get('longfoot',0))*.3),(.055*br,.05*br,.08*br+o.get('longfoot',0)),1)]
    H=[]
    L_=hairs(o)
    # --- hair: how long and which way, read off the shape itself
    for i,(yy,z_,rx,ry) in enumerate(tr):H+=[(0,yy+ry,z_,L_['top'],0,-.05,-1),(rx,yy,z_,L_['side'],.05,-.45,-1),(0,yy-ry,z_,L_['belly'],0,-.45,-1)]
    for i,(yy,z_,rx,ry) in enumerate(nk[1:]):H+=[(0,yy+ry,z_-.03,L_['neck'],0,-.05,-1),(rx,yy,z_,L_['neck'],.3,-.5,-1),(0,yy-ry,z_+.03,L_['neck'],0,-.8,-.6)]
    for P_,r in((f,(az,ar)),(h_,(bz,br))):
        H+=[(P_[0][0]*1.25,P_[0][1]-.02,P_[0][2],(L_['side']+L_['leg'])/2,.05,-.8,-.7),(*P_[1],L_['leg'],0,-1,-.35),(*P_[2],L_['leg']*.6,0,-1,-.1),(P_[2][0],.05*r[1],r[0],L_['foot'],0,-.5,.8)]
    if tl is not None:
        for i in range(1,len(tl)):g=tl[i]-tl[i-1];g/=np.linalg.norm(g);H.append((*tl[i],L_['tail'],0,*(g[1:]*.9+[-.12,0])))
    H+=o.get('H',[]);return finish(B,o,G,fine,H,L_,tl,f[2][0])
def two(top,under,at,soft=.05,back=None,legs=None,head=None,ear=None,tail=None,tailtip=None,muzz=None,ring=None,chest=None):
    """a darker top and a lighter underside; at: where they meet"""
    def f(p):
        t,u=col(top),col(under);N=len(p.v);c=np.tile(t,(N,1));c=lerpc(c,col(back) if back else t*.72,.6*ss(at+.18,at+.32,p.y+.03*p.wob));c=lerpc(c,u,.95*ss(at+soft,at-soft,p.y+.02*p.wob+.35*np.clip(p.ax-.08,0,1)*(p.y<at+.1)))
        if chest:c=lerpc(c,col(chest),.9*ss(.35,.55,p.z)*(p.n[:,1]<.1)*ss(.13,.07,p.ax))
        if legs:c=lerpc(c,col(legs),.95*np.isin(p.tag,['leg','paw'])*ss(at*.95,at*.55,p.y))
        if p.tl is not None and tail:
            m=(p.tag=='tail');c=np.where(m[:,None],lerpc(np.tile(col(tail),(N,1)),col(tailtip or tail),ss(.55,.75,((p.v-p.tl[0])@(p.tl[-1]-p.tl[0]))/((p.tl[-1]-p.tl[0])**2).sum())),c)
        h=col(head or top);H=np.tile(h,(N,1));H=lerpc(H,u,.95*ss(-.012,-.036,p.hy-.18*np.clip(p.hx-.05,0,1)*(p.hz<.05)));H=lerpc(H,h*.8,.5*ss(.03,.06,p.hy))
        if muzz:H=lerpc(H,col(muzz),.9*ss(.085,.115,p.hz))
        if ring:H=lerpc(H,col(ring),.85*ss(2.1,1.3,np.linalg.norm(p.h-A(p.o['eye'][0]),axis=1)/p.o['eye'][1]))
        H=lerpc(H,col(ear) if ear else h*.75,(p.tag=='ear')*(~p.inear)*.9);H=lerpc(H,u*.8,p.inear*.7);return c*(1-p.w)+H*p.w
    return f
def badgerpaint(p):
    g,d,w=map(col,('#8d8781','#1d191a','#efe9de'));N=len(p.v);c=np.tile(g,(N,1))*(1+.16*p.wob)[:,None];c=lerpc(c,d,.95*ss(.34,.26,p.y+.02*p.wob));H=np.tile(w,(N,1));s=np.exp(-((p.hx-(.050-.10*np.clip(p.hz-.02,0,.2)))/.017)**6)*(p.hy>-.034)*(p.hz<.150);H=lerpc(H,d,.97*np.clip(s,0,1));H=lerpc(H,d,.95*ss(-.040,-.055,p.hy)*(p.hz<.06));H=lerpc(H,d,(p.tag=='ear')*(p.v[:,1]<p.v[p.tag=='ear'][:,1].max()-.028));return c*(1-p.w)+H*p.w
def hogpaint(p):
    d,l,f=map(col,('#5a4431','#a98a66','#c9ab85'));N=len(p.v);c=np.tile(l,(N,1));c=lerpc(c,d,ss(.24,.34,p.y));H=np.tile(f,(N,1));H=lerpc(H,l*.6,.7*ss(.02,.06,p.hy));H=lerpc(H,l*.45,.7*ss(.07,.12,p.hz));return c*(1-p.w)+H*p.w
def pigpaint(p):
    a,b,s=map(col,('#dba08c','#c47f70','#3a2c2a'));N=len(p.v);c=np.tile(a,(N,1))*(1+.05*p.wob)[:,None];c=lerpc(c,b,.5*ss(.35,.2,p.y));q=np.sin(p.z*6.1+2.2+p.x*3)*np.sin(p.y*7+p.x*8+1);c=lerpc(c,s,.85*ss(.52,.62,q)*(p.z<.30));H=np.tile(a*1.02,(N,1));H=lerpc(H,b,.6*ss(.10,.15,p.hz));H=lerpc(H,b*.9,.6*(p.tag=='ear'));return c*(1-p.w)+H*p.w
QF=lambda x,y,z:[(x,y,z),(x*1.06,y*.55,z-.07),(x,y*.25,z-.015)];QH=lambda x,y,z:[(x,y,z),(x*1.08,y*.56,z+.12),(x,y*.30,z-.075)]
SK=dict
KINDS=dict(
 bear=dict(f=QF(.170,.60,.43),h=QH(.170,.62,-.45),trunk=[(.70,.60,.15,.20),(.71,.42,.235,.275),(.67,.12,.255,.270),(.68,-.18,.262,.272),(.70,-.44,.235,.255),(.66,-.66,.12,.15)],neck=[(.76,.50,.20,.23),(.84,.68,.175,.195),(.90,.80,.155,.165),(.94,.90,.135,.140)],lumps=[((0,.93,.36),(.13,.12,.18),'chest',.10)],fr=(.105,.090,.074,.45,1.95),hr=(.125,.092,.070,-.48,1.95),claw=1.9,clawc='#3a322a',at=(0,.97,.97),hs=1.62,nod=4,skull=(.086,.080,.092),cheek=(.050,-.030,.014,.040,.046,.055),muzzle=[(-.008,.055,.052,.044),(-.016,.095,.040,.036),(-.020,.130,.034,.030),(-.022,.148,.027,.023)],jaw=[(-.058,.030,.046,.028),(-.060,.080,.033,.020),(-.056,.122,.022,.014)],nose=.021,ear=((.066,.062,-.014),(.62,1,-.05),.040,.027,'round'),eye=((.038,.018,.070),.0155,(.50,.02,1),(.62,-.62)),mouth=[(.06,-.040),(.10,-.041),(.15,-.036)],tail=[(.74,-.66),(.70,-.72)],tailr=(.04,.03),hair=dict(top=.085,side=.080,belly=.085,neck=.10,leg=.045,foot=.014,face=.012,crown=.030,ruff=.060,tail=.05),iris='#5a3214',inear='#5a4034',paint=two('#4c382a','#3f2f25',.30,.10,back='#5e4734',legs='#2f231b',head='#5c4433',muzz='#b08d63',ear='#4a3223',tail='#4a3324')),
 boar=dict(f=QF(.125,.60,.41),h=QH(.130,.62,-.44),hoof=1,trunk=[(.70,.60,.10,.17),(.73,.42,.170,.275),(.71,.12,.178,.255),(.70,-.16,.170,.225),(.70,-.42,.150,.200),(.68,-.60,.07,.10)],neck=[(.77,.50,.155,.22),(.80,.64,.140,.200),(.81,.76,.122,.165),(.80,.86,.105,.135)],lumps=[((0,.93,.34),(.07,.10,.20),'chest',.09)],fr=(.070,.052,.034,.42,1.15),hr=(.088,.056,.034,-.49,1.15),at=(0,.80,.88),hs=1.30,nod=12,skull=(.078,.086,.100),cheek=(.046,-.034,.010,.034,.050,.060),muzzle=[(-.004,.070,.056,.056),(-.018,.130,.043,.044),(-.030,.190,.035,.036),(-.036,.235,.031,.031)],jaw=[(-.066,.030,.046,.030),(-.072,.110,.034,.022),(-.072,.180,.025,.015)],disc=1,nose=.033,tusk=(.030,-.058,.160),ear=((.054,.066,-.020),(.45,1,-.10),.095,.034,'leaf'),inear='#4e3a30',eye=((.0575,.024,.066),.0165,(.80,.04,.75),(.66,-.64)),mouth=[(.05,-.050),(.12,-.055),(.19,-.056),(.23,-.058)],tail=[(.76,-.62),(.72,-.68),(.58,-.71),(.46,-.70)],tails=6,tailr=(.018,.010),hair=dict(top=.105,side=.060,belly=.050,neck=.085,leg=.020,foot=.008,face=.012,crown=.050,ruff=.055,tail=.045),iris='#4a2612',nosec='#54403a',short=dict(clump=.35),paint=two('#4e3d31','#6a5442',.44,.08,back='#2d2420',legs='#241c1a',head='#55443a',muzz='#7a6553',tail='#2c2320')),
 pig=dict(f=QF(.150,.50,.42),h=QH(.150,.52,-.44),hoof=1,trunk=[(.58,.62,.13,.17),(.58,.44,.215,.235),(.55,.12,.240,.250),(.55,-.18,.240,.245),(.59,-.44,.215,.215),(.58,-.63,.11,.13)],neck=[(.63,.50,.19,.20),(.66,.62,.165,.180),(.69,.73,.140,.150),(.70,.80,.120,.125)],fr=(.080,.062,.044,.43,1.35),hr=(.105,.068,.044,-.49,1.35),at=(0,.73,.84),hs=1.52,nod=6,skull=(.084,.084,.090),cheek=(.050,-.036,.018,.036,.046,.050),muzzle=[(-.008,.060,.052,.050),(-.018,.100,.041,.040),(-.022,.135,.035,.034)],jaw=[(-.062,.030,.050,.028),(-.064,.080,.035,.019),(-.060,.118,.026,.012)],disc=1,nose=.036,ear=((.056,.062,-.006),(.60,1,.25),.105,.046,'leaf'),fold=1.1,eye=((.050,.020,.062),.0145,(.72,.02,.85),(.60,-.60)),mouth=[(.03,-.036),(.07,-.046),(.13,-.050)],tail=[(.64,-.66),(.68,-.71),(.74,-.70),(.75,-.66),(.71,-.66),(.68,-.72)],tails=6,tailr=(.016,.008),sparse=3600,hair=dict(top=.030,side=.024,belly=.02,neck=.028,leg=.014,foot=.004,face=.010,crown=.022,ruff=.018,tail=.012),iris='#4c6a7a',white='#e8d8d0',nosec='#c98577',inear='#c98577',paint=pigpaint),
 badger=dict(f=QF(.150,.33,.47),h=QH(.150,.34,-.47),trunk=[(.40,.62,.10,.12),(.40,.46,.170,.165),(.39,.12,.205,.180),(.40,-.20,.225,.190),(.41,-.48,.190,.170),(.40,-.66,.09,.10)],neck=[(.43,.54,.130,.135),(.46,.66,.112,.115),(.48,.76,.095,.095)],fr=(.066,.058,.044,.49,1.30),hr=(.085,.058,.042,-.51,1.25),claw=2.0,at=(0,.50,.86),hs=1.20,nod=5,skull=(.080,.072,.095),cheek=(.044,-.028,.010,.036,.040,.055),muzzle=[(-.006,.060,.048,.042),(-.014,.105,.036,.033),(-.020,.150,.028,.025),(-.022,.170,.022,.019)],jaw=[(-.050,.030,.042,.024),(-.054,.090,.028,.017),(-.050,.140,.018,.012)],nose=0.0230,ear=((.064,.050,-.022),(.65,1,-.1),.036,.026,'round'),eye=((.044,.016,.072),.0130,(.62,.05,.9),(.60,-.60)),mouth=[(.06,-.034),(.11,-.036),(.17,-.032)],tail=[(.44,-.64),(.41,-.74),(.37,-.84)],tails=6,tailr=(.035,.020),hair=dict(top=.085,side=.100,belly=.05,neck=.065,leg=.020,foot=.008,face=.009,crown=.016,ruff=.045,tail=.095),iris='#2a1610',paint=badgerpaint),
 otter=dict(f=QF(.105,.32,.50),h=QH(.110,.32,-.50),trunk=[(.38,.64,.085,.10),(.37,.48,.125,.135),(.37,.14,.135,.140),(.38,-.20,.142,.145),(.36,-.50,.120,.125),(.33,-.68,.075,.08)],neck=[(.42,.54,.108,.115),(.48,.68,.098,.100),(.54,.80,.090,.090)],fr=(.052,.044,.036,.52,1.25),hr=(.070,.048,.036,-.54,1.35),claw=.6,at=(0,.59,.90),hs=1.22,nod=3,skull=(.084,.066,.090),cheek=(.050,-.022,.030,.040,.038,.050),muzzle=[(-.008,.060,.054,.040),(-.014,.090,.046,.034),(-.016,.112,.036,.027)],jaw=[(-.046,.030,.048,.022),(-.048,.075,.034,.016),(-.044,.102,.022,.010)],nose=0.0242,ear=((.070,.030,-.024),(1,.55,-.1),.026,.020,'round'),eye=((.045,.020,.062),.0165,(.55,.10,1),(.72,-.66)),mouth=[(.05,-.032),(.08,-.034),(.12,-.028)],tail=[(.35,-.62),(.30,-.80),(.24,-1.0),(.20,-1.20),(.20,-1.32)],tails=6,tailr=(.075,.018),whisk=.085,hair=dict(top=.030,side=.028,belly=.028,neck=.030,leg=.014,foot=.007,face=.008,crown=.014,ruff=.020,tail=.026),iris='#2a1610',long=dict(clump=.85,lift=.10),paint=two('#5e4230','#c7ab86',.36,.05,back='#4a3325',legs='#4e3627',tail='#54392a',head='#644733',chest='#cdb28c')),
 weasel=dict(f=QF(.070,.30,.52),h=QH(.074,.30,-.54),trunk=[(.38,.66,.062,.075),(.38,.50,.090,.098),(.40,.16,.092,.098),(.41,-.20,.096,.102),(.36,-.54,.090,.095),(.33,-.68,.050,.055)],neck=[(.42,.58,.080,.088),(.52,.70,.074,.078),(.63,.79,.070,.072),(.68,.84,.068,.068)],fr=(.036,.030,.023,.54,.85),hr=(.052,.033,.023,-.58,.85),at=(0,.735,.90),hs=1.02,nod=2,skull=(.078,.066,.088),cheek=(.044,-.022,.026,.036,.036,.048),muzzle=[(-.008,.060,.046,.038),(-.014,.090,.036,.030),(-.016,.112,.026,.022)],jaw=[(-.044,.030,.042,.022),(-.046,.072,.030,.015),(-.042,.100,.018,.010)],nose=0.0195,ear=((.062,.036,-.016),(.80,.9,0),.040,.036,'round'),k=.8,eye=((.043,.018,.063),.0185,(.55,.08,1),(.74,-.68)),mouth=[(.05,-.030),(.08,-.032),(.12,-.026)],tail=[(.34,-.64),(.28,-.80),(.23,-1.0),(.21,-1.14)],tails=6,tailr=(.028,.014),whisk=.070,hair=dict(top=.028,side=.026,belly=.026,neck=.028,leg=.013,foot=.006,face=.007,crown=.012,ruff=.018,tail=.034),iris='#20120e',paint=two('#99592f','#f1e8d8',.36,.03,legs='#99592f',tail='#99592f',head='#99592f',chest='#f1e8d8')),
 rat=dict(f=QF(.105,.32,.32),h=QH(.115,.33,-.33),trunk=[(.40,.46,.09,.10),(.40,.32,.140,.145),(.42,.05,.165,.170),(.43,-.20,.185,.190),(.40,-.42,.140,.145),(.37,-.55,.06,.07)],neck=[(.44,.38,.120,.125),(.48,.50,.105,.108),(.52,.60,.092,.092)],fr=(.046,.036,.026,.34,.90),hr=(.072,.042,.026,-.34,1.0),longfoot=.13,at=(0,.55,.68),hs=1.12,nod=6,skull=(.076,.070,.092),cheek=(.042,-.026,.020,.034,.038,.050),muzzle=[(-.006,.060,.044,.040),(-.014,.105,.032,.030),(-.018,.145,.020,.020)],jaw=[(-.046,.030,.038,.022),(-.048,.080,.024,.015),(-.044,.118,.013,.009)],nose=0.0159,teeth=(-.036,.136,.014),ear=((.058,.050,-.018),(.70,1,-.1),.066,.046,'round'),k=.85,eye=((.046,.018,.067),.0180,(.75,.12,.8),(.80,-.75)),mouth=[(.07,-.032),(.10,-.034),(.14,-.030)],tail=[(.40,-.54),(.30,-.70),(.19,-.90),(.10,-1.12),(.07,-1.32)],tails=6,tailr=(.026,.007),bare=['tail','paw'],tailc='#b98a7e',whisk=.10,hair=dict(top=.045,side=.040,belly=.036,neck=.040,leg=.018,foot=.006,face=.008,crown=.016,ruff=.026,tail=.0),iris='#160c0a',nosec='#b77a70',inear='#c0897c',paint=two('#6c5a4b','#b3a18c',.32,.06,legs='#a88f7c',head='#735f4e',ear='#b98a7e',back='#4a3d33')),
 squirrel=dict(f=QF(.100,.37,.31),h=QH(.115,.38,-.32),trunk=[(.45,.44,.08,.10),(.46,.31,.125,.135),(.47,.05,.138,.145),(.46,-.20,.155,.165),(.42,-.38,.125,.135),(.40,-.50,.06,.07)],neck=[(.50,.36,.105,.115),(.55,.47,.096,.100),(.60,.56,.088,.088)],fr=(.044,.034,.025,.33,.92),hr=(.075,.042,.026,-.34,1.0),longfoot=.13,at=(0,.645,.635),hs=1.16,nod=3,skull=(.078,.074,.084),cheek=(.044,-.028,.026,.036,.038,.046),muzzle=[(-.012,.055,.044,.038),(-.020,.082,.034,.029),(-.022,.102,.022,.020)],jaw=[(-.050,.030,.038,.020),(-.050,.065,.024,.013),(-.046,.088,.014,.008)],nose=0.0159,teeth=(-.040,.092,.010),ear=((.050,.056,-.010),(.45,1,-.05),.078,.028,'leaf'),k=.8,eye=((.050,.016,.058),.0215,(.85,.10,.75),(.85,-.78)),mouth=[(.05,-.036),(.08,-.037),(.10,-.034)],tail=[(.45,-.46),(.50,-.60),(.68,-.70),(.92,-.72),(1.14,-.74),(1.30,-.84)],tails=6,tailr=(.050,.030),whisk=.075,hair=dict(top=.036,side=.034,belly=.034,neck=.036,leg=.016,foot=.007,face=.008,crown=.014,ruff=.024,tail=.150),iris='#20120c',nosec='#8a5a4a',long=dict(lift=.34),paint=two('#94502f','#f0e4d0',.41,.03,legs='#9a4e28',tail='#7d4026',tailtip='#a85a30',head='#94502f',chest='#f0e4d0',ring='#e8cfae',ear='#7a3a1f')),
 rabbit=dict(f=QF(.105,.35,.33),h=QH(.125,.37,-.31),trunk=[(.42,.46,.09,.11),(.42,.33,.145,.155),(.45,.06,.170,.180),(.47,-.18,.195,.210),(.43,-.40,.150,.165),(.39,-.52,.07,.08)],neck=[(.47,.38,.120,.130),(.53,.49,.106,.110),(.58,.57,.095,.095)],fr=(.050,.038,.029,.34,1.0),hr=(.095,.050,.030,-.33,1.15),longfoot=.19,claw=.5,at=(0,.635,.645),hs=1.22,nod=5,skull=(.076,.078,.092),cheek=(.044,-.028,.026,.036,.044,.052),muzzle=[(-.010,.060,.046,.044),(-.020,.094,.036,.035),(-.022,.116,.027,.026)],jaw=[(-.054,.030,.038,.022),(-.056,.074,.026,.015),(-.050,.100,.016,.009)],nose=0.0165,ear=((.036,.062,-.028),(.22,1,-.22),.215,.036,'long'),k=.8,eye=((.0545,.018,.056),.0240,(1,.08,.42),(.80,-.72)),mouth=[(.07,-.042),(.10,-.043),(.12,-.040)],tail=[(.50,-.52),(.55,-.57)],tailr=(.045,.040),whisk=.075,hair=dict(top=.045,side=.043,belly=.043,neck=.045,leg=.022,foot=.012,face=.010,crown=.020,ruff=.030,tail=.055),iris='#3c2214',nosec='#a8786c',inear='#c49a88',paint=two('#8c7258','#e6dac6',.33,.05,legs='#9d8267',tail='#f2ebdf',head='#8f755a',ring='#d6c4a8',chest='#a8855f')),
 hare=dict(f=QF(.095,.48,.38),h=QH(.115,.49,-.37),trunk=[(.53,.50,.08,.11),(.53,.38,.128,.155),(.56,.08,.140,.160),(.58,-.20,.155,.185),(.54,-.43,.130,.160),(.50,-.56,.06,.08)],neck=[(.58,.42,.108,.125),(.65,.52,.095,.105),(.71,.60,.086,.090)],fr=(.045,.034,.026,.39,1.0),hr=(.092,.048,.028,-.39,1.15),longfoot=.21,claw=.5,at=(0,.765,.675),hs=1.18,nod=6,skull=(.070,.074,.094),cheek=(.040,-.026,.026,.032,.042,.054),muzzle=[(-.010,.064,.043,.043),(-.020,.104,.034,.034),(-.024,.132,.026,.026)],jaw=[(-.052,.030,.035,.022),(-.056,.082,.024,.015),(-.052,.112,.015,.009)],nose=0.0165,ear=((.032,.060,-.030),(.20,1,-.30),.290,.036,'long'),k=.8,eye=((.0515,.020,.058),.0235,(1,.08,.40),(.72,-.66)),mouth=[(.08,-.043),(.11,-.045),(.135,-.042)],tail=[(.58,-.56),(.60,-.63)],tailr=(.040,.034),whisk=.080,hair=dict(top=.042,side=.038,belly=.040,neck=.042,leg=.018,foot=.010,face=.009,crown=.018,ruff=.026,tail=.055),iris='#c08a34',pupil=.50,nosec='#8a6256',inear='#c49a88',paint=two('#9a7249','#efe5d2',.42,.04,back='#5f452f',legs='#ab8053',tail='#efe8dc',head='#9d764c',ring='#dcc8a4',chest='#b07f4e',ear='#6a4c32')),
 hedgehog=dict(f=QF(.120,.24,.28),h=QH(.130,.24,-.30),trunk=[(.34,.44,.13,.14),(.35,.30,.215,.215),(.38,.05,.262,.265),(.38,-.20,.262,.262),(.35,-.40,.190,.200),(.31,-.52,.09,.10)],neck=[(.36,.38,.165,.165),(.37,.48,.130,.130),(.38,.56,.105,.105)],fr=(.045,.040,.030,.30,.95),hr=(.062,.042,.030,-.33,.95),claw=1.4,at=(0,.385,.60),hs=1.12,nod=6,skull=(.080,.072,.086),cheek=(.044,-.026,.020,.038,.038,.046),muzzle=[(-.008,.056,.044,.040),(-.012,.100,.028,.026),(-.008,.145,.016,.016)],jaw=[(-.046,.030,.040,.022),(-.046,.076,.024,.014),(-.036,.115,.012,.008)],nose=0.0201,ear=((.064,.040,-.008),(.80,.8,.1),.038,.030,'round'),eye=((.042,.016,.060),.0165,(.62,.12,.95),(.78,-.72)),mouth=[(.05,-.032),(.09,-.032),(.14,-.022)],hair=dict(top=.030,side=.036,belly=.040,neck=.036,leg=.018,foot=.007,face=.010,crown=.020,ruff=.034),iris='#160c0a',spines=lambda p:(p.y>.22+.25*np.clip(p.z,0,1))&(p.hd<.35)&(p.n[:,1]>-.45)|((p.hd>=.35)&(p.hy>.030)&(p.hz<-.005)),paint=hogpaint))
if __name__=='__main__':
    k=sys.argv[-1];o=KINDS[k];B=animal(k,o);save(B,k);say('saved');H_=float(B.v[:,1].max());look(B,k,H_*.5,max(H_*3.9,5.6) if H_>.9 else 5.2,(0,o['at'][1]+(.06 if o['ear'][4]=='long' else 0),o['at'][2]),1.95*o['hs']+(.7 if o['ear'][4]=='long' else 0));say('drawn')
