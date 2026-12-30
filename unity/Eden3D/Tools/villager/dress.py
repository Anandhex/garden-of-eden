"""the village woman (a dyer) and the orc (an old standard-bearer), dressed, in the neutral room: b.sh dress.py wb | orc"""
import os,sys;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));k=sys.argv[-1].split(',')[0];FULL=sys.argv[-1].endswith(',full');SAVE=sys.argv[-1].endswith(',save');GAME=[float(q) for q in os.environ['GAME'].split(',')] if 'GAME' in os.environ else None
sys.argv[-1]=k
from pose import *
from folk import *
from more import *
from groom import loose,tail
from neutral import *
from woman import person_
from orc import ORC,tuskset,nails,finish as orcfinish,hidecolour
steel_=lambda n,c,r:wearmat(n,c,r,'#a49c90',.55,.25,90,.85,'#17120f',.7,blotch=.35)
import time;T0=time.time();tk=lambda s:print('>>',s,round(time.time()-T0,1),flush=True)
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
sc.camera=None;orc_=k=='orc';B=make(ORC if orc_ else person_(k[1]));st=steel_('st','#6a665f',.42);iron=steel_('iron','#37332f',.50);dk=leather('dk','#33241b','#6a4c36');lea=leather('lea','#5c4028','#8a6846');tan=leather('tan','#7e5c3c','#a88560');sole=leather('sole','#2a1c15','#4a382c')
def bristle():
    """the loose locks of a fur, drawn as fine tapering hairs"""
    from strands import LOCKS
    rs=np.random.RandomState(4);C=[]
    for P,U,w,_ in LOCKS:
        for i in range(len(P)):
            d=P[i,-1]-P[i,0];s_=np.cross(d,U[i,0]);s_/=np.linalg.norm(s_)+1e-9
            for j in range(5):
                t=np.linspace(0,1,6);o=(rs.normal(0,.55)*(1-.45*t))[:,None]*s_*w[i];q=P[i]+o+U[i]*(rs.uniform(0,.35)*w[i]*(1-t))[:,None];r=.00085*(1-t**2)+.0001;C.append((q,r,r*.8,U[i]))
    m=[mat('hair%d'%i,lin(c),.62,spec=.25) for i,c in enumerate(('#2a2019','#43352a','#6a5846'))];pick=rs.choice(3,len(C),p=(.45,.4,.15))
    for i in range(3):tubes('furhair',[c for c,q in zip(C,pick) if q==i],m[i],4)
if orc_:
    orcfinish(B);o=person(B,'#8a8258',lip='#7a5f4a',hairc='#1d1812',browt=1.5,browh=.6,browtilt=.10,iris=('#1a0f06','#6a3f14','#b07a30'),lash=.3);hidecolour(B,o);tuskset(B,mat('ivory',lin('#b9a680'),.42,spec=.4),iron);nails(B,mat('nail',lin('#6b5b44'),.4));tk('body')
    char=cloth_('char','#3f3a34');hide=leather('hide','#4a3b2c','#74604a');furd=wearmat('furd','#3b2e25',.56,grain=.5,gscale=420,sheen=.2,crease='#120c08',creaseamt=.6,blotch=.18);bone=mat('bone',lin('#b8a988'),.55,spec=.3)
    tr=trousers(B,char,.335,puff=.012);build(tr,'trousers',char);W=Waist(B,[tr.o]);tunicskirt(B,W,hide,None,z0=.975,z1=.60,fl=.05,lift=.008,rag=.022,name='hidekilt');P,N=beltk(W,.985,.0260,dk,iron,.010,(0,.006),riv=7);pouch(P,N,-28,tan,iron,1.0);tk('kilt')
    baldric(B,Waist(B,[tr.o]),dk,iron,.0150,sd=1,off=.0015);mantle(B,furd,Waist(B,[tr.o]),1.22,5,.016,2200 if SAVE else 5200 if FULL else 3600,.062);SAVE or bristle();teeth(B,Waist(B,[q for q in bpy.data.objects if q.name.startswith('cowl')]),bone,dk,9,.030)
    bracer(B,lea,dk,iron,.270,.372,(-1,1),iron);bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.36,.06);straps(B,(-.25,-.17),lea,iron);tk('dressed')
else:
    if k=='wg':import woman,womanskin;woman.finish(B);womanskin.coloured(B);sc.cycles_curves.shape='RIBBONS';o=bpy.data.objects['body']
    else:o=person(B,'#d6a383',lip='#a8443f',hairc='#4a2f1d',browt=1.15,browh=1.0,browtilt=.15,iris=('#1a1711','#4c5340','#8d9470'),lash=1,freck=.22)
    # a dyer's hands and forearms: blue that never washes out, deepest in the folds and at the nails
    at_=o.data.attributes['Col'];c=np.zeros(len(at_.data)*4,np.float32);at_.data.foreach_get('color',c);c=c.reshape(-1,4);s=arm_s(B.z);w_=np.sin(B.z[:,0]*170+B.z[:,2]*90)*np.sin(B.z[:,1]*150-B.z[:,2]*60);w=ss(.225,.330,s+.016*w_)*(abs(B.z[:,0])>.2)*(.80+.12*w_);c[:,:3]=c[:,:3]*(1-w[:,None])+np.array(lin('#1d4166'))*w[:,None];at_.data.foreach_set('color',c.ravel())
    if k!='wg':tail(B,hairmat('hm','#2a1a10','#7a5233'),cloth_('tie','#3c5a72'));tk('body')
    linen=cloth_('linen','#cfc3a8');woad=cloth_('woad','#4d6474');wool=cloth_('wool','#6d5842');apr=cloth_('apr','#a99c84');hem=cloth_('hem','#57462f')
    sh=shirt(B,linen,sl=.165,v=.03,puff=.012,grow=-.24);vs=vest(B,woad,hem,st,arm=-.004,bottom=.945,neckv=.085,gap=.006);cover(sh,vs);so=build(sh,'blouse',linen);tk('top')
    W=Waist(B,[vs.o]);G=skirt(B,W,wool,None,z0=.955,z1=.155,fl=.045,folds=11,seed=4,grow=1.7);apron(G,apr,apr,.74,.60,shape=.12);P,N=beltk(W,.952,.0105,lea,st,.018,(0,.003),riv=0,bk=112);pouch(P,N,26,tan,st,.8);bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.30,.04,flare=.004);tk('dressed')
if SAVE:   # for the game: standing with the arms out, before any pose
    if getattr(B,'col',None):bpy.data.objects.remove(B.col)
    import strands as ST_;g=OUT+'game/'+('orcman' if orc_ else 'maid');studio(True,20);bpy.ops.wm.save_as_mainfile(filepath=g+'.blend',compress=True)
    if ST_.FLOW:np.savez(g+'_flow.npz',*ST_.FLOW)
    np.savez(g+'.npz',a1=B.a1,f1=B.f1,c1=B.c1,fs1=B.fs1,a=B.a,z=B.z,f=B.f,e=B.e,R=B.R,hs=B.hs,m=B.m,**locks());print('>> saved',k);sys.exit()
pose(B,**(dict(drop=(12,13),elbow=(22,28),head=(7,0,0)) if orc_ else dict(drop=(10,7),elbow=(30,14),head=(2,-5,4))))
if getattr(B,'col',None):bpy.data.objects.remove(B.col)
tk('posed')
if 'game' in sys.argv[-1] or GAME:
    from neutral import eyelight
    neutral(1.75,48,soft=True);bpy.context.view_layer.update();eyelight();turn(-24);shot('game_wg.png',0,GAME[1],GAME[0],GAME[2],1600,900,up=GAME[3]);print('>> game',flush=True);sys.exit()
neutral(1.75,28 if FULL else 14,(.62,.25,1.9));N=[]
for i,(a,z,d,l) in enumerate(((0,.93,6.2,85),(-38,.93,6.2,85),(180,.93,6.2,85),(-24,B.sk[2]-.20,2.9,110))):
    if not FULL and i==2:continue
    turn(a);n=f'd_{k}_{i}.png';shot(n,0,z,d,l,620 if i<3 else 900,900);N.append(n)
tile(f'd_{k}.jpg',N,len(N));tk('drawn')
