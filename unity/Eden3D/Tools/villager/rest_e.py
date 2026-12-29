import os,sys,time;sys.path.insert(0,__import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from more import *
"""four more children, each with a face, hair and clothes of their own"""
T0=time.time();tk=lambda s:print('>>',s,round(time.time()-T0,1),flush=True)
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
k=sys.argv[-1]
BOYB=dict(BOY,jaw=.05,cheek=.017,nose=(.88,.60,.76),mouth=(.82,1.05,.80),eye=1.05,elh=1.02,smile=.0085,ear=.76,brow=.001)
BOYC=dict(BOY,jaw=-.06,cheek=.006,nose=(.60,.74,.88),noseup=.004,mouth=(.76,.9,.70),eye=.97,elh=.96,tilt=-.03,ear=1.00,smile=.0050,chin=(0,.001,.001))
LASSB=dict(CHILD,tilt=.17,nose=(.56,.50,.62),eye=1.03,elh=.95,jaw=.01,cheek=.016,mouth=(.66,1.05,.80),smile=.0060,lidtop=.06,ear=.68)
LASSC=dict(CHILD,tilt=.02,nose=(.66,.70,.80),noseup=.004,eye=1.08,elh=1.08,jaw=-.06,cheek=.008,mouth=(.80,1,.74),smile=.0095,ear=.80)
def curls(B,m,big=1.,seed=3,line=ML,N=170,low=0):
    """short springy curls all over"""
    g=Gr(B,seed);cap(B.a,B.f,B.z,m,line);rs=g.rs;fur(B,m,line,lambda c:np.c_[c[:,0]*3,c[:,1]*3+.3,.4+0*c[:,0]],(.012,.022),.004,N=6000);c=B.c1;hair=(c[:,2]-line(c[:,1],c[:,0])>.004)&~((abs(c[:,0])>.070)&(c[:,1]>-.045)&(c[:,1]<.050)&(c[:,2]<1.500))
    for n_,j in enumerate(g.root(hair,int(N*1.7),.0128*g.k)):
        g.grp=None;p0=B.a1[j];nv=B.n1[j];up=np.array([0,0,1.])-nv*nv[2];t1=np.cross(nv,[.2,.1,1.]);t1/=np.linalg.norm(t1);t2=np.cross(nv,t1);L=.034*big*rs.uniform(.8,1.2)*g.k;t=np.linspace(0,1,22);ph=rs.uniform(0,6.3);sg=rs.choice([-1,1]);r=(.0075+.004*t)*big*g.k;an=ph+sg*t*2*math.pi*1.45
        ctr=p0+nv*(L*np.sin(t*1.75))[:,None]+np.array([0,0,-1.])*(.018*big*t**2)[:,None];g.add(ctr+t1*(np.cos(an)*r)[:,None]+t2*(np.sin(an)*r)[:,None]-nv*.004,.0068*big,.0058*big,((0,.7),(.2,1),(.8,.9),(1,.25)))
    return g.done('hair_curls',m)
def basin(B,m,ze=1.480,seed=5,part=0.,girl=False):
    """straight hair from the crown: a fringe to the brows, and the rest to one length all round"""
    g=Gr(B,seed);H0=FL if girl else ML;cap(B.a,B.f,B.z,m,H0);rs=g.rs;fur(B,m,H0,lambda c:np.c_[c[:,0]*2,c[:,1]*2,-.8+0*c[:,0]],(.035,.05),.0035)
    for lay in(0,1):
        g.grp=('round',lay);K=49-lay*4
        for i in range(K):
            a_=math.radians(36+288*(i+.5*lay)/(K-.5));s,c=math.sin(a_),-math.cos(a_);w=rs.uniform(-.003,.003);e=rs.uniform(-.006,.006);h=.004*lay-.007*max(0,1-min(math.degrees(a_)-36,324-math.degrees(a_))/26)
            A=g.path([g.d((s*.014+part,c*.014+.012,1.63)),g.d((s*.080,c*.085+.004,1.600)),g.d((s*.100,c*.108,1.540)),g.d((s*.103,c*.106,1.505))],[.010+h,.022+h,.021+h,.019+h],18)
            if ze>1.47:p=np.r_[A[:-1],g.free([A[-1],g.rel((s*.113+w,c*.112,(1.505+ze)/2)),g.rel((s*.108+w,c*.107,ze+e))],.012,8,0)]
            else:
                n_=max(0,1-abs(math.degrees(a_)-180)/60);p=np.r_[A[:-1],g.free([A[-1],g.rel((s*.117,c*.106-.004*n_,1.455)),g.rel((s*.116+w,c*.100-.010*n_,1.41)),g.rel((s*.104+w,c*.094-.014*n_,ze+e))],.014,16,1)]
            g.add(sm(p,3),.0150*rs.uniform(.88,1.12),.0088,((0,.4),(.15,1),(.8,1.05),(1,.35)))
    for lay in(0,1):
        g.grp=('fringe',lay);K=18-lay
        for i in range(K):
            x=-.098+.196*(i+.5*lay)/(K-.5);e=rs.uniform(-.004,.004);z1=1.491-2.2*x*x+e-(.004 if girl else 0);p=g.path([g.d((x*.35+part,-.010,1.632)),g.d((x*.80+part*.4,-.080,1.612)),g.d((x*1.0,-.118+3.*x*x,1.572)),g.d((x*1.03+.003,-.124+3.6*x*x,1.530)),g.d((x*1.04+.005,-.124+3.8*x*x,z1))],[.012,.026+.003*lay,.026+.003*lay,.021+.003*lay,.015+.003*lay],22);g.add(p,.0142*rs.uniform(.88,1.12),.0080,((0,.4),(.2,1),(.75,1),(1,.22)))
    LINE['fringe']=np.ones(1);o_=g.done('hair_basin',m);o_['fringe']=1;return o_
lea=leather('lea','#6a4026');dk=leather('dk','#3f2619','#8f6a48');tan=leather('tan','#94673f','#d0a778');st=steel();gd=gold();thr=cloth_('thr','#d8bf8c');sole=leather('sole','#2a1c15','#5a4334');cream=cloth_('cream','#e2d4b6')
def boots(top=.35,cuff=.05,a=dk,b=lea,fl=.004):bootfoot(B,a,sole,b);bootleg(B,a,b,top,cuff,flare=fl)
if k=='boyb':
    B=make(BOYB);person(B,'#9c6440',iris=('#120a06','#3e2412','#7a4c28'),hairc='#17100c',browt=1.35,browh=.72,lash=0,lip='#8f5241');curls(B,hairmat('hm','#15100d','#54402f'),1.05);tk('body')
    och=cloth_('och','#a9773a');br=cloth_('br','#54463a');tr=trousers(B,br,.335,puff=.013);build(tr,'trousers',br)
    sh=shirt(B,cream,sl=.235,v=.03,puff=.018,grow=-.20);vs=vest(B,och,dk,gd,arm=.008,bottom=.920,neckv=.085,gap=.007);stitch(vs,'st1',thr);cover(sh,vs,.008);so=build(sh,'shirt',cream);tk('top')
    W=Waist(B,[tr.o,vs.o]);P,N=beltk(W,.972,.0125,tan,gd,.011,(0,.003),riv=0);pouch(P,N,24,lea,gd,.8);boots(.26,.045)
elif k=='boyc':
    B=make(BOYC);person(B,'#edbb99',iris=('#0e1a20','#3f6f86','#9cc4d0'),hairc='#8d6a35',browt=1.1,browh=.82,freck=.9,lash=0,lip='#cf8874');basin(B,hairmat('hm','#8a5f28','#dcb468'),1.482);tk('body')
    slate=cloth_('slate','#546a78');gr=cloth_('gr','#5d5548');wine=cloth_('wine','#7c3c38');tr=trousers(B,gr,.335,puff=.012);build(tr,'trousers',gr)
    sh=shirt(B,slate,sl=.300,v=.03,puff=.013,grow=-.14,bottom=.90);so=build(sh,'tunic',slate);trim(sh,'tunicedge',cream,.0030);tk('top')
    W=Waist(B,[tr.o,so]);tunicskirt(B,W,slate,cream,z0=.965,z1=.62,fl=.07,seed=3);W=Waist(B,[so]);P,N=beltk(W,.978,.0125,dk,gd,.012,(0,.004),riv=0);pouch(P,N,-24,tan,gd,.8);cowl(B,wine,Waist(B,[so]),.92,3);boots(.34,.055,lea,tan)
elif k=='lassb':
    B=make(LASSB);person(B,'#dba27e',iris=('#0c0a08','#2f2018','#6a4a34'),hairc='#17110f',browt=.85,browh=.90,lip='#c4786c');basin(B,hairmat('hm','#15100f','#4b3b38'),1.388,6,0,True);tk('body')
    teal=cloth_('teal','#3f7470');sash=cloth_('sash','#c08a3c');sh=shirt(B,teal,sl=.285,v=.0,puff=.018,grow=-.20,bottom=.90);so=build(sh,'tunic',teal);trim(sh,'tunicedge',sash,.0032);tk('top')
    W=Waist(B,[so]);G=skirt(B,W,teal,sash,z0=.955,z1=.40,fl=.13,folds=13,seed=4);P,N=beltk(W,.955,.0150,sash,gd,.018,(0,.003),riv=0,bk=112);boots(.31,.045,lea,tan)
else:
    B=make(LASSC);person(B,'#b9774f',iris=('#14100a','#5a4420','#a88a4a'),hairc='#3a1f12',browt=.9,browh=.92,freck=.35,lip='#a85e4c');curls(B,hairmat('hm','#3a1d10','#94562e'),1.42,8,FL,190);tk('body')
    lil=cloth_('lil','#7a6288');sh=shirt(B,cream,sl=.20,v=.0,puff=.020,grow=-.25);vs=vest(B,lil,cream,st,arm=-.004,bottom=.945,neckv=.05,gap=.0,closed=True,off=.015);stitch(vs,'st1',thr);cover(sh,vs,.009);so=build(sh,'blouse',cream);trim(sh,'neck',tan,.0024);tk('top')
    W=Waist(B,[vs.o]);G=skirt(B,W,lil,cream,z0=.955,z1=.32,fl=.15,folds=17,seed=6);P,N=beltk(W,.952,.0115,lea,gd,.018,(0,.003),riv=0,bk=112);pouch(P,N,24,tan,gd,.75);boots(.27,.04)
tk('dressed')
if getattr(B,'col',None):bpy.data.objects.remove(B.col)
studio(True,20);bpy.ops.wm.save_as_mainfile(filepath=OUT+'game/'+k+'.blend',compress=True)
import strands as ST_
if ST_.FLOW:np.savez(OUT+'game/'+k+'_flow.npz',*ST_.FLOW)
np.savez(OUT+'game/'+k+'.npz',a1=B.a1,f1=B.f1,c1=B.c1,fs1=B.fs1,a=B.a,z=B.z,f=B.f,e=B.e,R=B.R,hs=B.hs,m=B.m,**locks())
