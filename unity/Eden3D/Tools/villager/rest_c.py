import os,sys,time;sys.path.insert(0,__import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from more import *
T0=time.time();tk=lambda s:print('>>',s,round(time.time()-T0,1),flush=True)
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
k=sys.argv[-1]
lea=leather('lea','#6a4026');dk=leather('dk','#3f2619','#8f6a48');tan=leather('tan','#94673f','#d0a778');st=steel();gd=gold();thr=cloth_('thr','#d8bf8c');sole=leather('sole','#2a1c15','#5a4334');cream=cloth_('cream','#e2d4b6')
def boots(top=.35,cuff=.05,a=dk,b=lea,fl=.004):bootfoot(B,a,sole,b);bootleg(B,a,b,top,cuff,flare=fl)
if k=='boy':
    B=make(BOY);person(B,'#e3a67f',iris=('#14100a','#4a3a1e','#94713a'),hairc='#4a2a14',browt=1.45,browh=.74,freck=.6,lash=0,lip='#cf8468');quiff(B,hairmat('hm','#4a2812','#a06a34'));tk('body')
    gr=cloth_('gr','#5b5347');moss=cloth_('moss','#6d7a3e');tr=trousers(B,gr,.335,puff=.012);build(tr,'trousers',gr)
    sh=shirt(B,moss,sl=.20,v=.05,puff=.014,grow=-.14,bottom=.90);so=build(sh,'tunic',moss);trim(sh,'tunicedge',cream,.0030);tk('top')
    W=Waist(B,[tr.o,so]);tunicskirt(B,W,moss,cream,z0=.965,z1=.66,fl=.07);W=Waist(B,[so]);P,N=beltk(W,.980,.0140,lea,gd,.012,(0,.004),riv=0);pouch(P,N,-24,tan,gd,.8);boots(.33,.05)
elif k=='lass':
    B=make(CHILD);person(B,'#e9b594',iris=('#0c1418','#33586a','#86b0bb'),hairc='#5a3218',browt=.8,browh=.90,freck=.6,lip='#d58a78');tie=cloth_('tie','#a63f3a');plaits(B,hairmat('hm','#54290f','#c08040'),tie);tk('body')
    rose=cloth_('rose','#a8595a');sh=shirt(B,cream,sl=.20,v=.0,puff=.022,grow=-.25);vs=vest(B,rose,cream,st,arm=-.004,bottom=.945,neckv=.03,gap=.0,closed=True,off=.015);stitch(vs,'st1',thr);cover(sh,vs,.009);so=build(sh,'blouse',cream);trim(sh,'neck',tan,.0024);tk('top')
    W=Waist(B,[vs.o]);G=skirt(B,W,rose,cream,z0=.955,z1=.36,fl=.13,folds=15);apron(G,cream,rose,.74,.60,shape=.12);P,N=beltk(W,.952,.0115,tan,gd,.018,(0,.003),riv=0,bk=112);boots(.30,.04)
elif k=='gaffer':
    B=make(OLDM);age(B,1.0);o=person(B,'#d9a689',iris=('#12181c','#48606c','#93a9b0'),hairc='#b9b2a6',browt=2.1,browh=.60,browtilt=-.06,lash=0,lip='#a96f62');agepaint(B,o);hm=hairmat('hm','#8d867c','#efeae0');swept(B,hm);beard(B,hm,.070,1.25);tk('body')
    gr=cloth_('gr','#54504a');slate=cloth_('slate','#5c6a72');wine=cloth_('wine','#6d3a3a');tr=trousers(B,gr,.335,puff=.012);build(tr,'trousers',gr)
    sh=shirt(B,slate,sl=.305,v=.04,puff=.012,grow=-.12,bottom=.90);so=build(sh,'tunic',slate);trim(sh,'tunicedge',tan,.0030);tk('top')
    W=Waist(B,[tr.o,so]);tunicskirt(B,W,slate,tan,z0=.965,z1=.42,fl=.09,lift=.014);W=Waist(B,[so]);P,N=beltk(W,.975,.0135,lea,gd,.013,(0,.004),riv=0);pouch(P,N,26,tan,gd,.9);shawl(B,wine,Waist(B,[so]));boots(.32,.05)
elif k=='granny':
    B=make(OLDW);age(B,.85);o=person(B,'#e2b096',iris=('#14120c','#5a5030','#a09460'),hairc='#a8a096',browt=.8,browh=.80,lip='#b06a60');agepaint(B,o,.35);bun(B,hairmat('hm','#8f887e','#e9e4da'));tk('body')
    plum=cloth_('plum','#5f4458');sage=cloth_('sage','#7d8468');lin_=cloth_('lin','#d6c7a4');sh=shirt(B,cream,sl=.30,v=.0,puff=.016,grow=-.20);vs=vest(B,plum,dk,st,arm=-.004,bottom=.945,neckv=.04,gap=.0,closed=True);cover(sh,vs);so=build(sh,'blouse',cream);tk('top')
    W=Waist(B,[vs.o]);G=skirt(B,W,plum,dk,z0=.955,z1=.15,fl=.12);apron(G,lin_,sage,.70,.62,shape=.08);P,N=beltk(W,.952,.0115,lea,gd,.018,(0,.003),riv=0,bk=112);pouch(P,N,24,tan,gd,.8);shawl(B,sage,Waist(B,[vs.o,so]));boots(.30,.04)
elif k=='guard':
    B=make(GUARD);person(B,'#cf9470',iris=('#0f0d0a','#3c3a2c','#7a7458'),hairc='#2b1a10',browt=1.7,browh=.56,browtilt=.12,lash=0,stub=.5);crop(B,hairmat('hm','#2a180d','#6a452a'));helm(B,st,dk,gd);tk('body')
    char=cloth_('char','#46423f');blue=cloth_('blue','#35507a');ml=mail();tr=trousers(B,char,.335,puff=.010);build(tr,'trousers',char)
    sh=shirt(B,ml,sl=.215,v=.0,puff=.008,grow=-.12,bottom=.90);vs=vest(B,blue,gd,st,arm=-.012,bottom=.945,neckv=.03,gap=.0,closed=True);cover(sh,vs);so=build(sh,'mailshirt',ml);trim(sh,'mailedge',st,.0036);tk('top')
    W=Waist(B,[tr.o]);tunicskirt(B,W,ml,st,z0=.955,z1=.60,front=(-1.45,1.45),fl=.045,lift=.006,name='mailskirt',seed=4)
    W=Waist(B,[tr.o,vs.o]+[o for o in bpy.data.objects if o.name.startswith('mailskirt') and 'hem' not in o.name]);tunicskirt(B,W,blue,gd,z0=.965,z1=.52,front=(-.62,.62),fl=.03,lift=.006);W=Waist(B,[vs.o]);P,N=beltk(W,.980,.0180,dk,gd,.014,(0,.003),riv=6);pouch(P,N,28,lea,gd,.9)
    pauldron(B,st,dk,gd,1,3,(sh.p,sh.F));pauldron(B,st,dk,gd,-1,3,(sh.p,sh.F));glove(B,dk,tan,cuff=0);bracer(B,lea,dk,gd,.275,.372,(-1,1),st);bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.38,.055);straps(B,(-.26,-.18),lea,gd);ankle(B,lea,gd)
else:
    B=make(PRIEST);person(B,'#dba384',iris=('#0f1216','#3c4c58','#8297a2'),hairc='#3c2a1c',browt=1.4,browh=.66,browtilt=.0,lash=0);hm=hairmat('hm','#33241a','#7d6048');quiff(B,hm);beard(B,hm,.014,.8);tk('body')
    robe=cloth_('robe','#6b4f3c');ivory=cloth_('ivory','#e6dcc2');sh=shirt(B,robe,sl=.330,v=.0,puff=.022,grow=-.10,bottom=.90)
    vs=vest(B,ivory,gd,st,arm=-.035,bottom=.945,neckv=.03,gap=.0,closed=True,off=.021);cover(sh,vs,.008);so=build(sh,'tunic',robe);trim(sh,'tunicedge',gd,.0034);tk('top');W=Waist(B,[vs.o,so]);G=skirt(B,W,robe,gd,z0=.955,z1=.09,fl=.085,folds=13);apron(G,ivory,gd,.80,.52);P,N=beltk(W,.955,.0125,tan,gd,.018,(0,.003),riv=0);cowl(B,robe,Waist(B,[so,vs.o]),1.12,4);pendant(B,Waist(B,[vs.o,so]),dk,gd,1.10);boots(.28,.04)
tk('dressed')
if getattr(B,'col',None):bpy.data.objects.remove(B.col)
studio(True,20);bpy.ops.wm.save_as_mainfile(filepath=OUT+'game/'+k+'.blend',compress=True)
import strands as ST_
if ST_.FLOW:np.savez(OUT+'game/'+k+'_flow.npz',*ST_.FLOW)
np.savez(OUT+'game/'+k+'.npz',a1=B.a1,f1=B.f1,c1=B.c1,fs1=B.fs1,a=B.a,z=B.z,f=B.f,e=B.e,R=B.R,hs=B.hs,m=B.m,**locks())
print('>> saved',k)
