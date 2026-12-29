import os,sys,time;sys.path.insert(0,__import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from pose import *
T0=time.time();tk=lambda s:print('>>',s,round(time.time()-T0,1),flush=True)
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
k=sys.argv[-1];views=(0,38,180)
lea=leather('lea','#6a4026');dk=leather('dk','#3f2619','#8f6a48');tan=leather('tan','#94673f','#d0a778');st=steel();gd=gold();thr=cloth_('thr','#d8bf8c');sole=leather('sole','#2a1c15','#5a4334')
if k=='smith':
    B=make(M_);person(B,'#a8694a',iris=('#1a0d07','#4a2c16','#8a5a30'),hairc='#15100e',browt=1.9,browh=.56,browtilt=.10,lash=0,lip='#8a4c3c');hm=hairmat('hm','#120d0b','#4a3a31');swept(B,hm);beard(B,hm,.034);tk('body')
    char=cloth_('char','#4a4240');wool=cloth_('wool','#8d8672')
    tr=trousers(B,char,.335,puff=.012);build(tr,'trousers',char)
    sh=shirt(B,wool,sl=.15,v=.05,puff=.008,grow=-.12,bottom=.90);bb=bib(B,lea,dk,gd);stitch(bb,'st1',thr);cover(sh,bb,.006);so=build(sh,'shirt',wool);bibstraps(B,Waist(B,[so,bb.o]),dk,gd);trim(sh,'hem',dk,.0030);tk('top')
    W=Waist(B,[tr.o,so,bb.o]);
    P0=tunicskirt(B,W,lea,dk,z0=.965,z1=.50,front=(-1.0,1.0),fl=.045,lift=.006,name='apronlow');W=Waist(B,[so,bb.o]);P,N=beltk(W,.975,.0175,dk,gd,.013,(0,.004),riv=6);pouch(P,N,-26,tan,gd,.9);tk('apron')
    glove(B,dk,tan);bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.35,.055);straps(B,(-.24,-.17),lea,gd);ankle(B,lea,gd)
elif k=='maid':
    B=make(dict(W_,**MAID));person(B,'#e8b291',hairc='#6a3214',iris=('#0c1418','#2c5668','#7fb0bd'),browt=.72,browh=.86,freck=.5);tie=cloth_('tie','#2f6a6c');tail(B,hairmat('hm','#5a200b','#cf7434'),tie);tk('body')
    cream=cloth_('cream','#e2d4b6');moss=cloth_('moss','#5d6b38');plum=cloth_('plum','#7a3b46');lin_=cloth_('lin','#cdb890')
    sh=shirt(B,cream,sl=.20,v=.0,puff=.020,grow=-.25);vs=vest(B,plum,gd,st,arm=-.004,bottom=.945,neckv=.085,gap=.010);stitch(vs,'st1',thr);cover(sh,vs);so=build(sh,'blouse',cream);trim(sh,'neck',tan,.0024)
    pi=[]
    for i in range(6):
        for sd in(-1,1):h=BVHTree.FromPolygons([V(x) for x in vs.p],[tuple(map(int,x)) for x in vs.F]).ray_cast(V((sd*.022,-.4,B.zm(.985+.026*i))),V((0,1,0)));pi.append((h[0],h[1]))
    pi=[(np.array(a)+np.array(b)*.006,np.array(b)) for a,b in pi if a];L=[]
    for i in range(0,len(pi)-2,2):
        for a,b in((i,i+3),(i+1,i+2)):p0,p1=pi[a][0],pi[b][0];m_=(p0+p1)/2+[0,-.003,0];L.append((spline([p0,m_,p1],8),np.full(8,.0021),np.full(8,.0018),np.tile([0,-1.,0],(8,1))))
    tubes('lacing',L,tan,8);rivets([p-n*.002 for p,n in pi],[n for p,n in pi],gd,.0034,'eyelet');tk('top')
    W=Waist(B,[vs.o]);G=skirt(B,W,moss,tan,z0=.955,z1=.17,fl=.13);apron(G,lin_,plum,.72,.66,shape=.10);P,N=beltk(W,.952,.0120,lea,gd,.018,(0,.003),riv=0,bk=112);pouch(P,N,26,tan,gd,.8)
    bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.30,.04,flare=.004)
else:
    B=make(dict(M_,nose=(.70,.86,.90),jaw=-.05,eye=.97));person(B,'#e0ab88',iris=('#14100a','#4a4a22','#90934a'),hairc='#7a5426',browt=1.45,browh=.62,browtilt=.08,lash=0,stub=.35);hm=hairmat('hm','#6b431a','#dcae62');swept(B,hm);tk('body')
    white=cloth_('white','#ddd0b4');wine=cloth_('wine','#7c2f37');green=cloth_('green','#41583a');gr=cloth_('gr','#5b5347')
    tr=trousers(B,gr,.335,puff=.010);build(tr,'trousers',gr);sh=shirt(B,white,sl=.305,v=.03,puff=.014,grow=-.20);vs=vest(B,green,gd,st,arm=.010,neckv=.075,gap=.007);stitch(vs,'st1',thr);cover(sh,vs);so=build(sh,'shirt',white);tk('top')
    W=Waist(B,[tr.o,vs.o]);tunicskirt(B,W,green,gd,z0=.965,z1=.60,front=(-1.15,1.15),fl=.07);W=Waist(B,[vs.o]);P,N=beltk(W,.980,.0155,dk,gd,.012,(0,.003),riv=5);pouch(P,N,28,lea,gd);cowl(B,wine,Waist(B,[vs.o,so]))
    baldric(B,Waist(B,[vs.o]),lea,gd,.0125,sd=1,off=.003,under=1.17);bracer(B,lea,dk,gd,.308,.374);bootfoot(B,lea,sole,dk);bootleg(B,lea,dk,.38,.07);straps(B,(-.25,-.18),dk,gd);ankle(B,dk,gd)
tk('dressed')
PO=dict(man=dict(drop=(15,12),elbow=(10,24),head=(10,-2,-2)),girl=dict(drop=(14,13),elbow=(24,14),head=(-10,-3,3)),smith=dict(drop=(12,13),elbow=(26,26),head=(7,0,0)),maid=dict(drop=(3,3),elbow=(26,30),head=(9,-2,4)),trader=dict(drop=(14,13),elbow=(12,20),head=(-9,-3,2)));
tk('unposed')
if getattr(B,'col',None):bpy.data.objects.remove(B.col)
studio(True,20);H_=1.80 if B.m else 1.62;bpy.ops.wm.save_as_mainfile(filepath=OUT+'game/'+k+'.blend',compress=True)


import strands as ST_
if ST_.FLOW:np.savez(OUT+'game/'+k+'_flow.npz',*ST_.FLOW)
np.savez(OUT+'game/'+k+'.npz',a1=B.a1,f1=B.f1,c1=B.c1,fs1=B.fs1,a=B.a,z=B.z,f=B.f,e=B.e,R=B.R,hs=B.hs,m=B.m,**locks())
print('>> saved',k)
