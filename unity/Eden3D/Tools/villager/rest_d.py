import os,sys,time;sys.path.insert(0,__import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from folk import *
T0=time.time();tk=lambda s:print('>>',s,round(time.time()-T0,1),flush=True)
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
k=sys.argv[-1]
lea=leather('lea','#6a4026');dk=leather('dk','#3f2619','#8f6a48');tan=leather('tan','#94673f','#d0a778');st=steel();gd=gold();thr=cloth_('thr','#d8bf8c');sole=leather('sole','#2a1c15','#5a4334');cream=cloth_('cream','#e2d4b6')
def boots(top=.35,cuff=.05,a=dk,b=lea,fl=.004):bootfoot(B,a,sole,b);bootleg(B,a,b,top,cuff,flare=fl)
if k=='elfman':
    B=tucked(ELFM,lambda o:broad(o,-.045,-.03));person(B,'#ecc4a4',iris=('#0c1814','#2f6a58','#86c0a2'),hairc='#8a6c3c',browt=1.0,browh=.74,browtilt=.20,lash=0,lip='#c08068');hairon(B,swept,hairmat('hm','#9a7c48','#f0dca6'));circlet(B,st);tk('body')
    leaf=cloth_('leaf','#4d6b48');gr=cloth_('gr','#4b5148');tr=trousers(B,gr,.335,puff=.008);build(tr,'trousers',gr)
    sh=shirt(B,cream,sl=.290,v=.0,puff=.008,grow=-.12);vs=vest(B,leaf,gd,st,arm=.010,bottom=.945,neckv=.055,gap=.0,closed=True);cover(sh,vs);so=build(sh,'shirt',cream);tk('top')
    W=Waist(B,[tr.o,vs.o]);tunicskirt(B,W,leaf,gd,z0=.965,z1=.46,fl=.075,lift=.010);W=Waist(B,[vs.o]);P,N=beltk(W,.980,.0125,lea,gd,.012,(0,.003),riv=0);pouch(P,N,28,tan,gd,.8)
    baldric(B,Waist(B,[vs.o]),lea,gd,.0110,sd=1,off=.003);bracer(B,lea,dk,gd,.280,.372);boots(.40,.035,lea,dk)
elif k=='elfwoman':
    B=tucked(ELFW,lambda o:broad(o,-.03,-.02));person(B,'#efc8ae',iris=('#10141c','#465c8a','#9fb6dc'),hairc='#8a6844',browt=.66,browh=.92,browtilt=.10,lip='#c67a70');hairon(B,loose,hairmat('hm','#a08258','#f3e2b8'));circlet(B,gd);tk('body')
    teal=cloth_('teal','#3f6a70');sh=shirt(B,cream,sl=.33,v=.0,puff=.010,grow=-.20);vs=vest(B,teal,gd,st,arm=-.004,bottom=.945,neckv=.075,gap=.0,closed=True);stitch(vs,'st1',thr);cover(sh,vs);so=build(sh,'blouse',cream);trim(sh,'neck',gd,.0020);tk('top')
    W=Waist(B,[vs.o]);skirt(B,W,teal,gd,z0=.955,z1=.10,fl=.12,folds=15);beltk(W,.952,.0105,gd,gd,.016,(0,.004),riv=0);boots(.30,.03,tan,lea)
elif k=='dwarfman':
    B=make(DWM);person(B,'#dc9f7c',iris=('#14100a','#4a3a20','#957246'),hairc='#5a2412',browt=2.2,browh=.58,browtilt=.02,lash=0,lip='#ac6a56');hm=hairmat('hm','#58200d','#c8682e');swept(B,hm);beard(B,hm,.115,1.35);braids(B,hm,gd,(-1,1),.13);tk('body')
    char=cloth_('char','#4a4240');rust=cloth_('rust','#7a4a30');tr=trousers(B,char,.335,puff=.014);build(tr,'trousers',char)
    sh=shirt(B,rust,sl=.235,v=.0,puff=.006,grow=-.06,bottom=.93);vs=vest(B,lea,gd,st,arm=.004,bottom=.945,neckv=.03,gap=.0,closed=True,off=.016);cover(sh,vs,.010);so=build(sh,'tunic',rust);trim(sh,'tunicedge',gd,.0034);tk('top')
    W=Waist(B,[tr.o,so,vs.o]);tunicskirt(B,W,rust,gd,z0=.965,z1=.55,fl=.06,lift=.012);W=Waist(B,[so,vs.o]);P,N=beltk(W,.975,.0230,dk,gd,.014,(0,.003),riv=6);pouch(P,N,-26,tan,gd,1.0)
    bracer(B,lea,dk,gd,.275,.372,(-1,1),st);bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.34,.06);straps(B,(-.24,-.17),lea,gd);ankle(B,lea,gd)
elif k=='dwarfwoman':
    B=make(DWW);person(B,'#e3a985',iris=('#10160d','#3c5a34','#8fae68'),hairc='#6a3416',browt=1.15,browh=.84,freck=.6,lip='#c0705e');plaits(B,hairmat('hm','#6a2c10','#d8843c'),gd);tk('body')
    ochre=cloth_('ochre','#94672f');brown=cloth_('brown','#5a4234');sh=shirt(B,cream,sl=.24,v=.0,puff=.018,grow=-.22);vs=vest(B,brown,gd,st,arm=-.004,bottom=.945,neckv=.05,gap=.0,closed=True,off=.013);stitch(vs,'st1',thr);cover(sh,vs,.008);so=build(sh,'blouse',cream);trim(sh,'neck',tan,.0024);tk('top')
    W=Waist(B,[vs.o]);G=skirt(B,W,ochre,brown,z0=.955,z1=.20,fl=.12);apron(G,lea,dk,.74,.60,shape=.06);P,N=beltk(W,.955,.0170,dk,gd,.018,(0,.003),riv=6);pouch(P,N,26,tan,gd,.9);bracer(B,lea,dk,gd,.300,.372);boots(.30,.05)
elif k=='halfman':
    B=make(HAM);person(B,'#e6ae88',iris=('#14100a','#543c1e','#a47c44'),hairc='#5a3416',browt=1.35,browh=.80,browtilt=.02,lash=0,freck=.4,lip='#bf735c');quiff(B,hairmat('hm','#5c3012','#c0803a'),12);tk('body')
    must=cloth_('must','#a8813a');gr=cloth_('gr','#5d5140');tr=trousers(B,gr,.335,puff=.014);build(tr,'trousers',gr)
    sh=shirt(B,cream,sl=.24,v=.03,puff=.016,grow=-.18);vs=vest(B,must,dk,gd,arm=.010,bottom=.925,neckv=.085,gap=.007);stitch(vs,'st1',thr);cover(sh,vs);so=build(sh,'shirt',cream);tk('top')
    W=Waist(B,[tr.o,vs.o]);P,N=beltk(W,.975,.0135,lea,gd,.010,(0,.003),riv=0);pouch(P,N,26,tan,gd,.9)
elif k=='halfwoman':
    B=make(HAW);person(B,'#e9b594',iris=('#0c1418','#3a5c50','#8ab8a0'),hairc='#5a3014',browt=.85,browh=.92,freck=.7,lip='#cf7c6c');tie=cloth_('tie','#b08a34');tail(B,hairmat('hm','#4a2410','#b46c34'),tie);tk('body')
    sky=cloth_('sky','#5c7c94');lin_=cloth_('lin','#d9caa6');sh=shirt(B,cream,sl=.20,v=.0,puff=.022,grow=-.25);vs=vest(B,sky,cream,st,arm=-.004,bottom=.945,neckv=.07,gap=.0,closed=True,off=.013);stitch(vs,'st1',thr);cover(sh,vs,.008);so=build(sh,'blouse',cream);trim(sh,'neck',tan,.0024);tk('top')
    W=Waist(B,[vs.o]);G=skirt(B,W,sky,cream,z0=.955,z1=.30,fl=.14);apron(G,lin_,sky,.72,.64,shape=.12);P,N=beltk(W,.952,.0115,tan,gd,.018,(0,.003),riv=0,bk=112);pouch(P,N,24,tan,gd,.8)
elif k=='orcman':
    B=make(ORM);person(B,'#7f8c55',iris=('#1a0d05','#7a3c10','#d08a2c'),hairc='#17120e',browt=1.9,browh=.50,browtilt=.20,lash=0,stub=.0,lip='#66613f');ivory=mat('tusk',lin('#e6d8b4'),.45,spec=.4);tusks(B,ivory,1.25);swept(B,hairmat('hm','#120d0b','#4a3a31'));tk('body')
    char=cloth_('char','#46403a');ox=cloth_('ox','#6b3328');tr=trousers(B,char,.335,puff=.010);build(tr,'trousers',char)
    sh=shirt(B,ox,sl=.13,v=.05,puff=.006,grow=-.12,bottom=.90);so=build(sh,'tunic',ox);trim(sh,'tunicedge',dk,.0034);tk('top')
    W=Waist(B,[tr.o,so]);tunicskirt(B,W,lea,dk,z0=.965,z1=.56,fl=.05,lift=.010,name='mailskirt');W=Waist(B,[so]);P,N=beltk(W,.975,.0220,dk,st,.013,(0,.004),riv=7);pouch(P,N,-26,tan,st,1.0)
    pauldron(B,lea,dk,st,1,3,(sh.p,sh.F));baldric(B,Waist(B,[so]),dk,st,.0140,sd=1,off=.003,under=1.17);bracer(B,lea,dk,st,.275,.372);bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.36,.06);straps(B,(-.25,-.17),lea,st);ankle(B,lea,st)
else:
    B=make(ORW);person(B,'#8c995f',iris=('#1a0d05','#7a4a10','#d6a03a'),hairc='#1c1410',browt=1.0,browh=.74,browtilt=.16,lip='#7d6448');ivory=mat('tusk',lin('#e6d8b4'),.45,spec=.4);tusks(B,ivory,.75);tie=cloth_('tie','#8a3c2a');tail(B,hairmat('hm','#17100d','#54433a'),tie);tk('body')
    char=cloth_('char','#4a433c');ox=cloth_('ox','#7a4030');sh=shirt(B,cream,sl=.13,v=.0,puff=.010,grow=-.22);vs=vest(B,lea,dk,st,arm=-.004,bottom=.945,neckv=.07,gap=.0,closed=True);stitch(vs,'st1',thr);cover(sh,vs);so=build(sh,'blouse',cream);tk('top')
    W=Waist(B,[vs.o]);G=skirt(B,W,ox,dk,z0=.955,z1=.26,fl=.11,folds=15);P,N=beltk(W,.952,.0170,dk,st,.018,(0,.004),riv=6);pouch(P,N,26,tan,st,.9);bracer(B,lea,dk,st,.290,.372);bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.32,.05);straps(B,(-.23,-.16),lea,st)
tk('dressed')
if getattr(B,'col',None):bpy.data.objects.remove(B.col)
studio(True,20);bpy.ops.wm.save_as_mainfile(filepath=OUT+'game/'+k+'.blend',compress=True)
np.savez(OUT+'game/'+k+'.npz',a1=B.a1,f1=B.f1,c1=B.c1,fs1=B.fs1,a=B.a,z=B.z,f=B.f,e=B.e,R=B.R,hs=B.hs,m=B.m)
print('>> saved',k)
