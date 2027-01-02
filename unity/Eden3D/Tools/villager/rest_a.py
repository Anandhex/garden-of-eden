import os,sys,time;sys.path.insert(0,__import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from pose import *
from gamefaces import own,person,real,beard
T0=time.time();tk=lambda s:print('>>',s,round(time.time()-T0,1),flush=True)
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
k=sys.argv[-1];views=(0,38,180)
lea=leather('lea','#6a4026');dk=leather('dk','#3f2619','#8f6a48');tan=leather('tan','#94673f','#d0a778');st=steel();gd=gold();thr=cloth_('thr','#d8bf8c');sole=leather('sole','#2a1c15','#5a4334')
if k=='man':
    B=own(k,lambda:make(M_));real(B,'#bd8e70',('#0b0e11','#26383f','#58707a'),('#4a3220','#8c6644'),.38,.45,'crop');hm=hairmat('hm','#4a3220','#8c6644');beard(B,hm,.018,.35)
    tk('body')
    navy=cloth_('navy','#3a4356');sand=cloth_('sand','#b89a6c');rust=cloth_('rust','#96452f')
    tr=trousers(B,navy,.335,puff=.013);build(tr,'trousers',navy);tk('trousers')
    sh=shirt(B,sand,sl=.085,v=.045,puff=0,grow=-.10,bottom=.90);so=build(sh,'tunic',sand);trim(sh,'tunicedge',tan,.0028);tk('tunic')
    W=Waist(B,[tr.o,so]);tunicskirt(B,W,sand,None);W=Waist(B,[so]);P,N=beltk(W,.985,.0165,lea,gd,.012,(0,.004),riv=5,edge=dk);P2,N2=beltk(W,.952,.0105,tan,gd,.019,(.020,.0),riv=0);pouch(P,N,-22,lea,gd);pouch(P,N,-33,tan,gd,.72,.026);tk('belts')
    cowl(B,rust,Waist(B,[so]));tk('cowl')
    bracer(B,lea,dk,gd,.275,.372,(-1,1),st)
    ov=(tr.p,tr.F);bootfoot(B,dk,sole,lea);bootleg(B,lea,dk,.36,.06);straps(B,(-.27,-.20,-.135),tan,gd,None,.0075,.0145);ankle(B,tan if B.m else lea,gd);tk('boots')
else:
    B=own(k,lambda:make(dict(W_,ear=.40)));real(B,'#bf9072',('#0c0906','#33230f','#5e4524'),('#15100d','#43332a'),.82,.35);tk('body')
    linen=cloth_('linen','#d9c9a8');brown=cloth_('brown','#5d4a38');teal=cloth_('teal','#2f6a6c');red=cloth_('red','#9b3b34')
    tr=trousers(B,brown,.40,-.07,puff=.004);build(tr,'trousers',brown);tk('trousers')
    sh=shirt(B,linen,sl=.235,v=.03,puff=.018,grow=-.24);vs=vest(B,lea,gd,st,arm=.004,bottom=.945,neckv=.10,gap=.014);cover(sh,vs);so=build(sh,'blouse',linen);trim(sh,'neck',red,.0026);tk('top')
    W=Waist(B,[tr.o,vs.o]);tunicskirt(B,W,teal,gd,z0=.955,z1=.66,front=(None,None),fl=.10);P,N=beltk(W,.962,.0135,dk,gd,.012,(0,.003),riv=6);P2,N2=beltk(W,.925,.0095,lea,gd,.017,(-.028,.0),riv=0);pouch(P2,N2,24,tan,gd,.85);tk('belts')
    baldric(B,Waist(B,[vs.o]),dk,gd,.0105,off=.011,sd=-1);bracer(B,dk,gd,gd,.270,.365);pauldron(B,lea,gd,gd,1,3,(sh.p,sh.F))
    bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.44,.05,flare=.006);straps(B,(-.30,-.20),lea,gd,None,.007,.012);ankle(B,tan if B.m else lea,gd);stitch(vs,'st1',thr);tk('boots')
PO=dict(man=dict(drop=(15,12),elbow=(10,24),head=(10,-2,-2)),girl=dict(drop=(14,13),elbow=(24,14),head=(-10,-3,3)),smith=dict(drop=(12,13),elbow=(26,26),head=(7,0,0)),maid=dict(drop=(3,3),elbow=(26,30),head=(9,-2,4)),trader=dict(drop=(14,13),elbow=(12,20),head=(-9,-3,2)));
tk('unposed')
if getattr(B,'col',None):bpy.data.objects.remove(B.col)
studio(True,20);H_=1.80 if B.m else 1.62;bpy.ops.wm.save_as_mainfile(filepath=OUT+'game/'+k+'.blend',compress=True)


import strands as ST_
if ST_.FLOW:np.savez(OUT+'game/'+k+'_flow.npz',*ST_.FLOW)
np.savez(OUT+'game/'+k+'.npz',a1=B.a1,f1=B.f1,c1=B.c1,fs1=B.fs1,a=B.a,z=B.z,f=B.f,e=B.e,R=B.R,hs=B.hs,m=B.m,**locks(),**getattr(B,'extra',{}))
print('>> saved',k)
