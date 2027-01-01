"""the robin by itself, measured from side photos of European robins. One length here is 16 cm.
b.sh robin.py grey   : the shape alone, in plain clay"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from quad import *
TILT=math.radians(30);DF=A([0,math.sin(TILT),math.cos(TILT)]);DU=A([0,math.cos(TILT),-math.sin(TILT)]);MID=A([0,.365,-.045])
at=lambda t,u,x=0.:tuple(MID+DF*t+DU*u+[x,0,0])   # along the body, up from its middle, to the side
HD=A([0,.578,.178])
def robin(puff=1.13):
    B=Beast('robin',[('root','',(0,0,0)),('hips','root',(0,.34,-.09)),('chest','hips',(0,.39,.02)),('neck0','chest',(0,.47,.09)),('neck1','neck0',(0,.525,.135)),('head','neck1',(0,.555,.160)),('jaw','head',(0,.560,.215))]+side([('l0','hips',(.046,.300,-.050)),('l1','l0*',(.052,.255,.005)),('l2','l1*',(.054,.180,-.070)),('w0','chest',at(.12,.05,.125))])+[('tail0','hips',at(-.235,.030))])
    B.tube([(*at(-.350,.048),.012,.009),(*at(-.290,.040),.036,.030),(*at(-.235,.026),.062,.056),(*at(-.16,.002),.108*puff,.112*puff),(*at(-.06,-.016),.146*puff,.158*puff),(*at(.04,-.018),.153*puff,.166*puff),(*at(.13,-.006),.134*puff,.146*puff),(*at(.205,.012),.104*puff,.108*puff),(*at(.255,.020),.066,.068),(*at(.285,.028),.028,.028)],[(0,'tail0'),(.10,'hips'),(.52,'chest')],.04,'body',64)
    # breast, throat and nape: round masses that melt into each other, as the feathers hide the neck
    B.ball((0,.452,.062),(.138*puff**.5,.120,.122),'chest',.11,'neck');B.ball((0,.508,.112),(.096,.090,.092),'neck0',.08,'neck');B.ball((0,.545,.138),(.070,.067,.070),'neck1',.06,'neck')
    HF=(A([0,0,0.]),1.,HD,4);B.xf=HF
    B.ball((0,.004,-.004),(.0665,.0640,.0750),'head',.025,'face');B.tube([(0,-.004,.045,.040,.036),(0,-.008,.070,.020,.019)],'head',.018,'face',6)
    B.tube([(0,-.0045,.062,.0135,.0125),(0,-.0055,.088,.0098,.0100),(0,-.0085,.116,.0064,.0070),(0,-.0125,.138,.0018,.0022)],'head',.007,'beak',14);B.tube([(0,-.0150,.058,.0115,.0070),(0,-.0145,.086,.0078,.0055),(0,-.0145,.112,.0048,.0038),(0,-.0140,.131,.0014,.0014)],'jaw',.0018,'beak',10)
    B.carve(B.B_((.0085,-.0010,.080),(.0022,.0020,.0055)),.001)
    B.eye((.0535,.0060,.0250),.0215,(1,.02,.34),(.66,-.64),.70,.05,1.05);B.eyes[-1]['round']=.70;B.xf=None;HX=lambda p:Beast.X(type('q',(),dict(xf=HF,hpre=B.hpre,pre=B.pre))(),p)
    # folded wing: a flat shield along the side
    B.ball(at(-.005,.035,.108*puff),(.046,.098,.175),'w0*',.095,'wing',(-30,-12,0))
    B.ball(at(-.045,.062,.062*puff),(.080,.072,.150),'chest',.10,'mantle',(-30,0,0))   # the shoulder feathers that close the gap between back and wing
    # short feathered thigh, thin shank, long toes
    B.ball((.050,.238,-.045),(.034,.060,.046),'l0*',.035,'thigh',(-25,0,0));B.tube([(.053,.225,-.045,.024,.026),(.054,.186,-.068,.0115,.0125)],'l1*',.020,'thigh',8)
    B.tube([(.054,.190,-.070,.0090,.0100),(.0545,.170,-.064,.0078,.0088),(.055,.095,-.034,.0068,.0078),(.055,.030,-.006,.0072,.0082),(.055,.012,.002,.0085,.0085)],'l2*',.006,'leg',16)
    for an,l in((-.50,.078),(.02,.098),(.50,.074),(math.pi-.10,.062)):
        d=A([math.sin(an),0,math.cos(an)]);q=A([.055,.0098,.002]);B.tube([(*q,.0080,.0078),(*(q+d*l*.33+[0,.0012,0]),.0062,.0062),(*(q+d*l*.40),.0072,.0070),(*(q+d*l*.66+[0,.0010,0]),.0056,.0056),(*(q+d*l*.92+[0,-.0012,0]),.0056,.0054)],'l2*',.005,'leg',14)
        c=1.5 if an>3 else 1.;B.tube([(*(q+d*l*.90),.0044,.0048),(*(q+d*(l+.014*c)+[0,.0030,0]),.0032,.0036),(*(q+d*(l+.030*c)+[0,-.0085,0]),.0007,.0007)],'l2*',.002,'claw',8)
    B.surface(.0072,[(HX(p),A(r),k) for p,r,k in(((0,-.008,.09),(.030,.030,.075),3),((.0535,.006,.025),(.036,.034,.034),4))]+[((.055,.015,.02),(.09,.03,.14),2),((.054,.10,-.035),(.025,.11,.07),1)]);say('skin',len(B.v))
    # where feathers will lie the skin is evened out: no steps between the masses
    E=np.concatenate([B.f[:,[i,(i+1)%4]] for i in range(4)]);E=E[E[:,0]!=E[:,1]];dg=np.bincount(E.ravel(),minlength=len(B.v))[:,None];h=B.Xi(HF,np.c_[abs(B.v[:,0]),B.v[:,1:]]);w=(ss(.070,.130,np.linalg.norm(h-[.03,0,.05],axis=1))*ss(.215,.250,B.v[:,1]))[:,None]
    for _ in range(36):B.v=B.v+w*.6*(np.stack([np.bincount(E[:,0],B.v[E[:,1],c],len(B.v))+np.bincount(E[:,1],B.v[E[:,0],c],len(B.v)) for c in range(3)],1)/dg-B.v)
    B.n=B.n+0;t_=np.cross(B.v[B.f[:,2]]-B.v[B.f[:,0]],B.v[B.f[:,3]]-B.v[B.f[:,1]]);q_=np.zeros_like(B.v);[np.add.at(q_,B.f[:,i],t_) for i in range(4)];q_/=np.linalg.norm(q_,axis=1)[:,None]+1e-12;q_*=np.sign((q_*B.n).sum())
    B.n=B.n*(1-w)+q_*w;B.n/=np.linalg.norm(B.n,axis=1)[:,None]
    B.owners(10)
    B.HF=HF;return B
def lay(B,P,off,only=True):
    """lay feathers on the side of the bird: each point goes out to `off` over the skin, and a feather, being stiff, never dips under the line between its ends"""
    K,n=P.shape[:2];q=P.reshape(-1,3).copy();o=np.broadcast_to(off,(K,n)).reshape(-1);x0=q[:,0].copy();x=np.full(len(q),.24)
    for _ in range(14):
        p=q.copy();p[:,0]=x;x=np.maximum(x-(B.field(p)-o)*.9,x0 if only else .01)
    X=x.reshape(K,n);t=np.linspace(0,1,n);X=np.maximum(X,X[:,:1]*(1-t)+X[:,-1:]*t);X=np.apply_along_axis(lambda r:np.convolve(np.pad(r,2,'edge'),np.ones(5)/5,'valid'),1,X);P=P.copy();P[...,0]=X
    g=B.grad(P.reshape(-1,3),.012).reshape(K,n,3);g[...,0]=np.maximum(g[...,0],.5);g=g+A([.6,.1,0]);return P,g/np.linalg.norm(g,axis=2)[...,None]
def quills(B,m,C,edge=0):
    """the feathers one can count: flight feathers, three rows of coverts, tail"""
    rs=np.random.RandomState(3);LEAF=((0,.40),(.15,.80),(.5,1),(.82,.96),(.94,.62),(1,.10));n=9 if sys.argv[-1]=='save' else 13
    def row(name,K,a,b,w,off,only=True,bow=0,shape=LEAF,rib=.10):
        """a,b: from how far along, up and out to where, for each place 0..1 in the row"""
        for g in(-1,1):
            P=A([curve([at(*a(u)),tuple(A(at(*a(u)))*.5+A(at(*b(u)))*.5+DU*bow),at(*b(u))],n) for u in np.linspace(0,1,K)]);o=A([[off(u)*min(1,t*4)-.012*max(0,1-t*4) for t in np.linspace(0,1,n)] for u in np.linspace(0,1,K)]);P,U=lay(B,P,o,only);U=U+DU*.24;U/=np.linalg.norm(U,axis=2)[...,None];leaves('fur_long_'+name+'LR'[g>0],P*[g,1,1],U*[g,1,1],A([w(u) for u in np.linspace(0,1,K)]),np.tile(C[0] if name!='q3' and name!='q4' and name!='q6' else C[1],(K,1)),m,shape,rs,edge,edgec=tuple(C[2]),rib=rib,root=.12)
    # flight feathers: 0 is the lowest and longest, 1 the innermost, short and broad
    arc=lambda u:.030*(1-(2*u-.9)**2)   # the front of each row is round, not straight
    row('q1',9,lambda u:(-.03-.01*u,-.040+.060*u,.150),lambda u:(-.345+.085*u,.010+.022*u,.030+.032*u),lambda u:.0150,lambda u:.0080+.0110*u)
    row('q2',6,lambda u:(-.02,-.020+.070*u,.150),lambda u:(-.250+.085*u,.018+.050*u,.060+.030*u),lambda u:.0190+.004*u,lambda u:.0140+.0060*u)
    row('q3',9,lambda u:(.035+arc(u)*.6,-.052+.135*u,.150),lambda u:(-.105+.045*u,-.036+.128*u,.150),lambda u:.0168,lambda u:.0215+.001*u,False)
    row('q4',9,lambda u:(.060+arc(u)*.9,-.040+.118*u,.140),lambda u:(-.030+.030*u+arc(u)*.3,-.042+.128*u,.150),lambda u:.0160,lambda u:.0235,False)
    row('q6',7,lambda u:(.082+arc(u),-.022+.092*u,.135),lambda u:(.020+.02*u+arc(u)*.5,-.028+.104*u,.145),lambda u:.0155,lambda u:.0250,False)
    row('q5',2,lambda u:(.030,-.058+.010*u,.150),lambda u:(-.085,-.062+.014*u,.150),lambda u:.0125,lambda u:.0215,False)
    P=[];U=[];W=[]
    for g in(-1,1):
        for i in range(6):
            u=i/5;sp=.015+.115*u;L=.285-.012*u;d=-DF*math.cos(sp)+A([math.sin(sp),0,0]);a0=A(at(-.250,.036-.0025*i,.004+.010*u));P.append(curve([a0,a0+d*L*.5-DU*.004,a0+d*L-DU*.012],n)*[g,1,1]);U.append(np.tile(DU+A([g*.16*(1+u),0,0]),(n,1)));W.append(.0195)
    leaves('fur_long_tail',A(P),A(U),A(W),np.tile(C[0],(12,1)),m,((0,.35),(.2,.75),(.7,1),(.92,.85),(.98,.55),(1,.25)),rs,0,rib=.10,root=0)
def plumage(B):
    """the winter robin's feathers: small soft ones all over, orange on face and breast only, blue-grey along its edge"""
    v=B.v;n=B.n;ax=abs(v[:,0]);x,y,z=v.T;tag=B.tag;h,hd,w_,q,lo,near=frames(B,B.HF);hx,hy,hz=h.T;sg=np.where(x<0,-1,1);r=v-MID;t=r@DF;u=r@DU;wob=np.sin(x*61+y*43)*np.sin(z*57-y*31)
    H=[(*A(at(-.24,.09))[[0,1,2]],.060,.017,0,.0,-1),(*at(-.05,.14),.055,.0175,0,-.45,-1),(*at(-.05,.08,.12),.052,.017,.05,-.5,-1),(*at(.10,.12,.05),.050,.0165,0,-.6,-1),(*at(0,-.17),.066,.019,0,-.25,-1),(*at(0,-.08,.13),.066,.019,.1,-.75,-1),(*at(.14,-.12),.056,.0175,0,-.95,-.5),(*at(.21,-.02,.06),.050,.0165,.05,-1,-.3),(*at(-.20,-.09),.070,.019,0,.15,-1),
       (0,.50,.215,.040,.0145,0,-1,-.05),(.07,.52,.17,.038,.014,.15,-1,-.4),(0,.555,.10,.040,.0145,0,-.7,-1),(0,.64,.18,.024,.0095,0,.05,-1),(.05,.61,.16,.024,.0095,.1,-.25,-1),(.05,.575,.215,.0145,.0068,.3,-.35,-1),(0,.60,.235,.0125,.0060,0,.7,-1),(.02,.555,.235,.016,.0070,.15,-.9,-.5)]
    F=towards(H,v,3.4);ln,wd=F[:,0],F[:,1];fl=F[:,2:5].copy();fl[:,0]*=sg
    C=col;c=np.tile(C('#6f5d43'),(len(v),1));c=lerpc(c,C('#d9d3c6'),ss(-.02,-.11,u+.012*wob));c=lerpc(c,C('#a98a60'),.65*np.exp(-((u+.055+.01*wob)/.040)**2)*ss(.12,.0,t));c=lerpc(c,C('#dcd8ce'),ss(-.14,-.22,t)*ss(.02,-.04,u))
    th=np.interp(y,[.26,.31,.37,.45,.52,.565,.60,.625],[.30,.155,.085,.060,.105,.160,.200,.262]);k=z-.42*ax*ss(.62,.50,y)-.25*ax*ss(.50,.60,y)+.010*wob-th
    c=lerpc(c,C('#8d9294'),.85*np.exp(-((k+.012)/.020)**2)*ss(-.12,-.02,u+.4*t));o=ss(-.006,.010,k);c=lerpc(c,C('#a3481a')*(1+.10*wob)[:,None],o);c=lerpc(c,C('#63523c'),(tag=='wing')*.9)
    bare=np.isin(tag,['leg','claw','beak']);skin=c*.55;L_=(tag=='leg')|(tag=='claw');sc_=.5+.5*np.sin(y*520);skin[L_]=(C('#7b5a49')*(.72+.35*sc_)[:,None])[L_];skin[tag=='claw']=C('#33261f');skin[tag=='beak']=lerpc(np.tile(C('#2b2523'),(len(v),1)),C('#5d4a3e'),ss(.085,.060,hz)*ss(-.004,-.016,hy))[tag=='beak']
    skin=lerpc(skin,C('#2a1c15'),near*ss(.0026,.0008,lo));mo=(tag=='beak')*np.exp(-((hy+.0125)/.0010)**2);skin=lerpc(skin,C('#0f0b0a'),mo*.9)
    ln=ln*(1-.55*near*ss(.016,.002,lo));wd=wd*(1-.45*near*ss(.016,.002,lo));B.length=np.where(bare|(near&(lo<.002)),0,ln);B.longf=.012;m=mat('skin',rough=.45,vc='Col',spec=.4);fm=mat('fur',rough=.70,vc='Col',spec=.2,sheen=.15);B.body(m,skin);ok=~bare&~(near&(lo<.0024))&(B.length>0);wing=tag=='wing'
    soft=((0,.5),(.3,1),(.65,1),(.88,.72),(1,.15));B.feathers('fur_long_b',ok&(~wing|(u>.075)),ln*.80,wd*.52,wd*.40,fl,c,fm,.08,3,edge=.0,shape=soft,rib=.10,root=.22,wild=.16)
    # loose down over the feathers, which hides their edges
    dn=ok&(~wing|(u>.075));B.fur('fur_short_d',np.where(dn,np.where(hd>.5,330000,170000),0),ln*.86,fl,c,fm,rad=.00050,gap=np.clip(ln*.26,.004,.016),lift=.26,clump=.62,n=6,seed=9,rootd=.25,tipl=.22,alone=.45);say('down')
    quills(B,fm,A([C('#4d3d2c'),C('#66543d'),C('#9a8159')]),.40);eyeballs(B,'#1d110b',.70,'#0c0706',1.5);return B
def close(k,B,L,size,rule,w=760,hh=600,smp=16):
    from neutral import neutral
    neutral(size,smp,rule);N=[]
    for i,(a,z,d,l,c,cz) in enumerate(L):turn(a);e=bpy.data.objects['TURN'];r=math.radians(a);e.location=(-math.sin(r)*c,math.cos(r)*c,0);n=f'c_{k}_{i}.png';shot(n,0,z,d,l,w,hh);N.append(n)
    tile(f'c_{k}.jpg',N,2);say('drawn')
if __name__=='__main__' and sys.argv[-1]=='save':
    GAME=True;B=plumage(robin());save(B,'robin');say('saved');sys.exit()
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
    for i,(a,z,d,l,c) in enumerate(((-90,.33,2.6,85,0),(-40,.33,2.6,85,0),(-150,.33,2.6,85,0),(-35,.56,1.25,110,.16),(-90,.56,1.25,110,.16),(0,.33,2.6,85,0))):
        if not FULL and i in(1,3,4):continue
        turn(a);e=bpy.data.objects['TURN'];r=math.radians(a);e.location=(-math.sin(r)*c,math.cos(r)*c,0);n=f'g_robin_{i}.png';shot(n,0,z,d,l,760,600);N.append(n)
    tile('g_robin.jpg',N,3);say('drawn')
