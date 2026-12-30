"""the robin by itself, measured from side photos of European robins. One length here is 16 cm.
b.sh robin.py grey   : the shape alone, in plain clay"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from quad import *
TILT=math.radians(30);DF=A([0,math.sin(TILT),math.cos(TILT)]);DU=A([0,math.cos(TILT),-math.sin(TILT)]);MID=A([0,.365,-.045])
at=lambda t,u,x=0.:tuple(MID+DF*t+DU*u+[x,0,0])   # along the body, up from its middle, to the side
HD=A([0,.578,.178])
def robin():
    B=Beast('robin',[('root','',(0,0,0)),('hips','root',(0,.34,-.09)),('chest','hips',(0,.39,.02)),('neck0','chest',(0,.47,.09)),('neck1','neck0',(0,.525,.135)),('head','neck1',(0,.555,.160)),('jaw','head',(0,.560,.215))]+side([('l0','hips',(.046,.300,-.050)),('l1','l0*',(.052,.255,.005)),('l2','l1*',(.054,.180,-.070)),('w0','chest',at(.12,.05,.125))])+[('tail0','hips',at(-.235,.030))])
    B.tube([(*at(-.285,.040),.030,.026),(*at(-.235,.026),.062,.056),(*at(-.16,.006),.108,.108),(*at(-.06,-.008),.146,.152),(*at(.04,-.010),.153,.160),(*at(.13,-.002),.134,.140),(*at(.205,.012),.100,.104)],[(0,'tail0'),(.10,'hips'),(.52,'chest')],.04,'body',64)
    B.tube([(0,.430,.040,.140,.140),(0,.500,.110,.114,.112),(0,.545,.155,.082,.080),(0,.572,.172,.064,.062)],[(0,'chest'),(.35,'neck0'),(.68,'neck1'),(.95,'head')],.09,'neck',48)
    HF=(A([0,0,0.]),1.,HD,4);B.xf=HF
    B.ball((0,.004,-.004),(.0655,.0620,.0740),'head',.025,'face');B.tube([(0,-.004,.045,.040,.036),(0,-.008,.070,.020,.019)],'head',.018,'face',6)
    B.tube([(0,-.0045,.062,.0135,.0125),(0,-.0055,.088,.0098,.0100),(0,-.0085,.116,.0064,.0070),(0,-.0125,.138,.0018,.0022)],'head',.007,'beak',14);B.tube([(0,-.0150,.058,.0115,.0070),(0,-.0145,.086,.0078,.0055),(0,-.0145,.112,.0048,.0038),(0,-.0140,.131,.0014,.0014)],'jaw',.0018,'beak',10)
    B.carve(B.B_((.0085,-.0010,.080),(.0022,.0020,.0055)),.001)
    B.eye((.0430,.0060,.0240),.0215,(1,.02,.42),(.74,-.72),.86,.05,1.10);B.xf=None;HX=lambda p:Beast.X(type('q',(),dict(xf=HF,hpre=B.hpre,pre=B.pre))(),p)
    # folded wing: a flat shield along the side
    B.ball(at(-.005,.035,.112),(.046,.092,.165),'w0*',.05,'wing',(-30,-12,0))
    # short feathered thigh, thin shank, long toes
    B.ball((.050,.238,-.045),(.034,.060,.046),'l0*',.035,'thigh',(-25,0,0));B.tube([(.053,.225,-.045,.024,.026),(.054,.186,-.068,.0115,.0125)],'l1*',.020,'thigh',8)
    B.tube([(.054,.190,-.070,.0090,.0100),(.0545,.170,-.064,.0078,.0088),(.055,.095,-.034,.0068,.0078),(.055,.030,-.006,.0072,.0082),(.055,.012,.002,.0085,.0085)],'l2*',.006,'leg',16)
    for an,l in((-.50,.078),(.02,.098),(.50,.074),(math.pi-.10,.062)):
        d=A([math.sin(an),0,math.cos(an)]);q=A([.055,.0098,.002]);B.tube([(*q,.0080,.0078),(*(q+d*l*.33+[0,.0012,0]),.0062,.0062),(*(q+d*l*.40),.0072,.0070),(*(q+d*l*.66+[0,.0010,0]),.0056,.0056),(*(q+d*l*.92+[0,-.0012,0]),.0056,.0054)],'l2*',.005,'leg',14)
        c=1.5 if an>3 else 1.;B.tube([(*(q+d*l*.90),.0044,.0048),(*(q+d*(l+.014*c)+[0,.0030,0]),.0032,.0036),(*(q+d*(l+.030*c)+[0,-.0085,0]),.0007,.0007)],'l2*',.002,'claw',8)
    B.surface(.0072,[(HX(p),A(r),k) for p,r,k in(((0,-.008,.09),(.030,.030,.075),2),((.043,.006,.024),(.036,.036,.036),2))]+[((.055,.015,.02),(.09,.03,.14),2),((.054,.10,-.035),(.025,.11,.07),1)]);say('skin',len(B.v));B.owners(10)
    return B
def lay(B,P,off,only=True):
    """lay feathers on the side of the bird: each point goes out to `off` over the skin, and a feather, being stiff, never dips under the line between its ends"""
    K,n=P.shape[:2];q=P.reshape(-1,3).copy();o=np.broadcast_to(off,(K,n)).reshape(-1);x0=q[:,0].copy();x=np.full(len(q),.24)
    for _ in range(14):
        p=q.copy();p[:,0]=x;x=np.maximum(x-(B.field(p)-o)*.9,x0 if only else .01)
    X=x.reshape(K,n);t=np.linspace(0,1,n);X=np.maximum(X,X[:,:1]*(1-t)+X[:,-1:]*t);X=np.apply_along_axis(lambda r:np.convolve(np.pad(r,2,'edge'),np.ones(5)/5,'valid'),1,X);P=P.copy();P[...,0]=X
    g=B.grad(P.reshape(-1,3),.012).reshape(K,n,3);g[...,0]=np.maximum(g[...,0],.5);g=g+A([.6,.1,0]);return P,g/np.linalg.norm(g,axis=2)[...,None]
def quills(B,m,C):
    """the feathers one can count: flight feathers, three rows of coverts, tail"""
    rs=np.random.RandomState(3);LEAF=((0,.40),(.15,.80),(.5,1),(.82,.96),(.94,.62),(1,.10));n=13
    def row(name,K,a,b,w,off,only=True,bow=0,shape=LEAF,rib=.10):
        """a,b: from how far along, up and out to where, for each place 0..1 in the row"""
        for g in(-1,1):
            P=A([curve([at(*a(u)),tuple(A(at(*a(u)))*.5+A(at(*b(u)))*.5+DU*bow),at(*b(u))],n) for u in np.linspace(0,1,K)]);o=A([[off(u)*min(1,t*4)-.012*max(0,1-t*4) for t in np.linspace(0,1,n)] for u in np.linspace(0,1,K)]);P,U=lay(B,P,o,only);leaves(name+'LR'[g>0],P*[g,1,1],U*[g,1,1],A([w(u) for u in np.linspace(0,1,K)]),np.tile(C,(K,1)),m,shape,rs,0,rib=rib,root=0)
    # flight feathers: 0 is the lowest and longest, 1 the innermost, short and broad
    row('q1',9,lambda u:(-.03-.01*u,-.040+.060*u,.150),lambda u:(-.345+.085*u,.010+.022*u,.030+.032*u),lambda u:.0150,lambda u:.0030+.0110*u)
    row('q2',6,lambda u:(-.02,-.020+.070*u,.150),lambda u:(-.245+.075*u,.022+.045*u,.060+.030*u),lambda u:.0190+.003*u,lambda u:.0140+.0060*u)
    row('q3',9,lambda u:(.045-.01*u,-.052+.135*u,.150),lambda u:(-.085+.01*u,-.040+.130*u,.150),lambda u:.0165,lambda u:.0185+.002*u,False)
    row('q4',9,lambda u:(.085-.01*u,-.040+.120*u,.140),lambda u:(-.010,-.044+.130*u,.150),lambda u:.0165,lambda u:.0205,False)
    row('q6',8,lambda u:(.115-.01*u,-.025+.100*u,.135),lambda u:(.045,-.030+.110*u,.145),lambda u:.0155,lambda u:.0215,False)
    row('q5',2,lambda u:(.035,-.058+.010*u,.150),lambda u:(-.075,-.066+.014*u,.150),lambda u:.0125,lambda u:.0190,False)
    P=[];U=[];W=[]
    for g in(-1,1):
        for i in range(6):
            u=i/5;sp=.015+.115*u;L=.285-.012*u;d=-DF*math.cos(sp)+A([math.sin(sp),0,0]);a0=A(at(-.250,.036-.0025*i,.004+.010*u));P.append(curve([a0,a0+d*L*.5-DU*.004,a0+d*L-DU*.012],n)*[g,1,1]);U.append(np.tile(DU+A([g*.16*(1+u),0,0]),(n,1)));W.append(.0195)
    leaves('tail',A(P),A(U),A(W),np.tile(C,(12,1)),m,((0,.35),(.2,.75),(.7,1),(.92,.85),(.98,.55),(1,.25)),rs,0,rib=.10,root=0)
if __name__=='__main__':
    from neutral import *
    FULL=sys.argv[-1]=='full';B=robin();m=mat('clay',CLAY,.62,spec=.35);B.body(m,np.zeros((len(B.v),3))+.36);quills(B,m,A([.3,.3,.3]));eyeballs(B,'#241610',.62,'#120c0a',1.5);neutral(.62,24 if FULL else 8,(0,.5,.75,.125));N=[]
    for i,(a,z,d,l,c) in enumerate(((-90,.33,2.6,85,0),(-40,.33,2.6,85,0),(-150,.33,2.6,85,0),(-35,.56,1.25,110,.16),(-90,.56,1.25,110,.16),(0,.33,2.6,85,0))):
        if not FULL and i in(1,3,4):continue
        turn(a);e=bpy.data.objects['TURN'];r=math.radians(a);e.location=(-math.sin(r)*c,math.cos(r)*c,0);n=f'g_robin_{i}.png';shot(n,0,z,d,l,760,600);N.append(n)
    tile('g_robin.jpg',N,3);say('drawn')
