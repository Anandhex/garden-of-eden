import os,sys,time;sys.path.insert(0,__import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from folk import *
T0=time.time();tk=lambda s:print('>>',s,round(time.time()-T0,1),flush=True)
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
k=sys.argv[-1]
lea=leather('lea','#6a4026');dk=leather('dk','#3f2619','#8f6a48');tan=leather('tan','#94673f','#d0a778');st=steel();gd=gold();thr=cloth_('thr','#d8bf8c');sole=leather('sole','#2a1c15','#5a4334');cream=cloth_('cream','#e2d4b6')
silver=steel('silver','#c2c6cc');iron=steel('iron','#5c5a58');furb=wearmat('furb','#3d2e22',.56,grain=.5,gscale=420,sheen=.2,crease='#120c08',creaseamt=.6,blotch=.18);furg=wearmat('furg','#6d6860',.56,grain=.5,gscale=420,sheen=.2,crease='#120c08',creaseamt=.6,blotch=.18);furd=wearmat('furd','#3b2e25',.56,grain=.5,gscale=420,sheen=.2,crease='#120c08',creaseamt=.6,blotch=.18);bone=mat('bone',lin('#d9cba6'),.55,spec=.35);sh_=lambda B,p,e,g,s,n=3:[pauldron(B,p,e,g,sd,n,(s.p,s.F)) for sd in(-1,1)]
def boots(top=.35,cuff=.05,a=dk,b=lea,fl=.004):bootfoot(B,a,sole,b);bootleg(B,a,b,top,cuff,flare=fl)
if k=='elfman':
    B=tucked(ELFM,lambda o:slim(facet(broad(o,-.115,-.10),True),.045,.11,.0075));person(B,'#dcb092',iris=('#0c1a20','#3f7fa0','#a6d8e6'),hairc='#a08656',browt=.85,browh=.86,browtilt=.12,lash=0,lip='#cc8a78');hairon(B,parted,hairmat('hm','#d9b672','#fff0c8'));circlet(B,mat('silver',lin('#dfe4ea'),.30,spec=.6));tk('body')
    leaf=cloth_('leaf','#4d6b48');gr=cloth_('gr','#4b5148');tr=trousers(B,gr,.335,puff=.008);build(tr,'trousers',gr)
    sh=shirt(B,cream,sl=.290,v=.0,puff=.008,grow=-.12);vs=vest(B,leaf,gd,st,arm=.010,bottom=.945,neckv=.055,gap=.0,closed=True);cover(sh,vs);so=build(sh,'shirt',cream);tk('top')
    W=Waist(B,[tr.o,vs.o]);tunicskirt(B,W,cream,gd,z0=.960,z1=.40,fl=.060,lift=.003,name='mailskirt',seed=6);W=Waist(B,[tr.o,vs.o]+[o for o in bpy.data.objects if o.name.startswith('mailskirt')]);tunicskirt(B,W,leaf,gd,z0=.965,z1=.50,fl=.080,lift=.010);W=Waist(B,[vs.o]);P,N=beltk(W,.980,.0125,lea,gd,.012,(0,.003),riv=0);pouch(P,N,28,tan,gd,.8)
    baldric(B,Waist(B,[vs.o]),lea,gd,.0110,sd=1,off=.003);sh_(B,silver,gd,gd,sh,2);pendant(B,Waist(B,[vs.o]),lea,gd,1.13);bracer(B,lea,gd,gd,.275,.372,(-1,1),silver);boots(.40,.035,lea,dk)
elif k=='elfwoman':
    B=tucked(ELFW,lambda o:slim(facet(broad(o,-.055,-.035),False),.04,.07,.0045));person(B,'#e4b89c',iris=('#0c1c16','#2f8a68','#9fe0bc'),hairc='#9a7244',browt=.72,browh=1.0,browtilt=.05,lip='#cf7a72');hairon(B,parted,hairmat('hm','#cf9a50','#ffe0a0'),True);circlet(B,mat('goldc',lin('#e8c878'),.30,spec=.6));tk('body')
    teal=cloth_('teal','#3f6a70');sh=shirt(B,cream,sl=.33,v=.0,puff=.010,grow=-.20);vs=vest(B,teal,gd,st,arm=-.004,bottom=.945,neckv=.075,gap=.0,closed=True);stitch(vs,'st1',thr);cover(sh,vs);so=build(sh,'blouse',cream);trim(sh,'neck',gd,.0020);tk('top')
    W=Waist(B,[vs.o]);skirt(B,W,teal,gd,z0=.955,z1=.10,fl=.12,folds=15);beltk(W,.952,.0105,gd,gd,.016,(0,.004),riv=0);pendant(B,Waist(B,[vs.o]),gd,silver,1.12);bracer(B,silver,gd,gd,.300,.368);boots(.30,.03,tan,lea)
elif k=='dwarfman':
    B=make(DWM);person(B,'#dc9f7c',iris=('#14100a','#4a3a20','#957246'),hairc='#5a2412',browt=2.2,browh=.58,browtilt=.02,lash=0,lip='#ac6a56');hm=hairmat('hm','#58200d','#8f4a24');swept(B,hm);beard(B,hm,.115,1.35);braids(B,hm,gd,(-1,1),.13);tk('body')
    char=cloth_('char','#4a4240');rust=cloth_('rust','#7a4a30');tr=trousers(B,char,.335,puff=.014);build(tr,'trousers',char)
    sh=shirt(B,rust,sl=.235,v=.0,puff=.006,grow=-.06,bottom=.93);vs=vest(B,lea,gd,st,arm=.004,bottom=.945,neckv=.03,gap=.0,closed=True,off=.016);cover(sh,vs,.010);so=build(sh,'tunic',rust);trim(sh,'tunicedge',gd,.0034);tk('top')
    W=Waist(B,[tr.o,so,vs.o]);tunicskirt(B,W,rust,gd,z0=.965,z1=.55,fl=.06,lift=.012);W=Waist(B,[so,vs.o]);P,N=beltk(W,.975,.0265,dk,gd,.014,(0,.003),riv=8);pouch(P,N,-26,tan,gd,1.0);sh_(B,st,dk,gd,sh);mantle(B,furb,Waist(B,[so,vs.o]),.72,3,.012,2300,.026)
    bracer(B,lea,dk,gd,.275,.372,(-1,1),st);bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.34,.06);straps(B,(-.24,-.17),lea,gd);ankle(B,lea,gd)
elif k=='dwarfwoman':
    B=make(DWW);person(B,'#e3a985',iris=('#10160d','#3c5a34','#8fae68'),hairc='#6a3416',browt=1.15,browh=.84,freck=.6,lip='#c0705e');plaits(B,hairmat('hm','#6a2c10','#d8843c'),gd);tk('body')
    ochre=cloth_('ochre','#94672f');brown=cloth_('brown','#5a4234');sh=shirt(B,cream,sl=.24,v=.0,puff=.018,grow=-.22);vs=vest(B,brown,gd,st,arm=-.004,bottom=.945,neckv=.05,gap=.0,closed=True,off=.013);stitch(vs,'st1',thr);cover(sh,vs,.008);so=build(sh,'blouse',cream);trim(sh,'neck',tan,.0024);tk('top')
    W=Waist(B,[vs.o]);G=skirt(B,W,ochre,brown,z0=.955,z1=.20,fl=.12);apron(G,lea,dk,.74,.60,shape=.06);P,N=beltk(W,.955,.0200,dk,gd,.018,(0,.003),riv=8);pouch(P,N,26,tan,gd,.9);bracer(B,lea,dk,gd,.285,.372,(-1,1),st);mantle(B,furb,Waist(B,[so,vs.o]),.66,4,.010,2000,.024);boots(.30,.05)
elif k=='halfman':
    B=make(HAM);person(B,'#e6ae88',iris=('#14100a','#543c1e','#a47c44'),hairc='#5a3416',browt=1.35,browh=.80,browtilt=.02,lash=0,freck=.4,lip='#bf735c');quiff(B,hairmat('hm','#5c3012','#c0803a'),12);tk('body')
    must=cloth_('must','#a8813a');gr=cloth_('gr','#5d5140');tr=trousers(B,gr,.335,puff=.014);build(tr,'trousers',gr)
    sh=shirt(B,cream,sl=.24,v=.03,puff=.016,grow=-.18);vs=vest(B,must,dk,gd,arm=.010,bottom=.925,neckv=.085,gap=.007);stitch(vs,'st1',thr);cover(sh,vs);so=build(sh,'shirt',cream);tk('top')
    W=Waist(B,[tr.o,vs.o]);P,N=beltk(W,.975,.0135,lea,gd,.010,(0,.003),riv=0);pouch(P,N,26,tan,gd,.9);pouch(P,N,-24,lea,gd,.75);baldric(B,Waist(B,[vs.o,so]),tan,gd,.0085,sd=1,off=.003);boots(.17,.030,tan,lea)
elif k=='halfwoman':
    B=make(HAW);person(B,'#e9b594',iris=('#0c1418','#3a5c50','#8ab8a0'),hairc='#5a3014',browt=.85,browh=.92,freck=.7,lip='#cf7c6c');tie=cloth_('tie','#b08a34');tail(B,hairmat('hm','#4a2410','#b46c34'),tie);tk('body')
    sky=cloth_('sky','#5c7c94');lin_=cloth_('lin','#d9caa6');sh=shirt(B,cream,sl=.20,v=.0,puff=.022,grow=-.25);vs=vest(B,sky,cream,st,arm=-.004,bottom=.945,neckv=.07,gap=.0,closed=True,off=.013);stitch(vs,'st1',thr);cover(sh,vs,.008);so=build(sh,'blouse',cream);trim(sh,'neck',tan,.0024);tk('top')
    W=Waist(B,[vs.o]);G=skirt(B,W,sky,cream,z0=.955,z1=.30,fl=.14);apron(G,lin_,sky,.72,.64,shape=.12);P,N=beltk(W,.952,.0115,tan,gd,.018,(0,.003),riv=0,bk=112);pouch(P,N,24,tan,gd,.8);pouch(P,N,-26,lea,gd,.65);boots(.15,.028,tan,lea)
elif k=='goblin':
    B=tucked(GOB,lambda o:feet(broad(childbody(o),-.02,.04,.030),1.30));person(B,'#7f8458',iris=('#2a1204','#9a5c12','#d8a030'),hairc='#1c1610',browt=1.7,browh=.60,browtilt=.22,lash=0,stub=.0,lip='#665a40');ivory=mat('tusk',lin('#b59f74'),.45,spec=.4);tusks(B,ivory,.62);hairon(B,crop,hairmat('hm','#17110d','#4c3a2c'));tk('body')
    rag=cloth_('rag','#675a46');och=cloth_('och','#5f4a36');tr=trousers(B,rag,.40,puff=.010);build(tr,'trousers',rag)
    sh=shirt(B,rag,sl=.17,v=.0,puff=.008,grow=-.14,bottom=.93);vs=vest(B,lea,dk,st,arm=.010,bottom=.945,neckv=.08,gap=.018);stitch(vs,'st1',thr);cover(sh,vs);so=build(sh,'shirt',rag);tk('top')
    W=Waist(B,[tr.o,vs.o]);tunicskirt(B,W,och,dk,z0=.965,z1=.70,fl=.060,lift=.010,rag=.030);W=Waist(B,[vs.o]);P,N=beltk(W,.978,.0170,dk,st,.013,(0,.004),riv=3);pouch(P,N,-26,tan,st,1.1);pouch(P,N,24,lea,st,.8);mantle(B,furd,Waist(B,[so,vs.o]),.55,5,.010,900,.026);teeth(B,Waist(B,[so,vs.o]+[o for o in bpy.data.objects if o.name.startswith('cowl')]),bone,dk,7,.024);baldric(B,Waist(B,[vs.o]),tan,st,.0100,sd=1,off=.003);bracer(B,lea,dk,st,.290,.372)
elif k=='hobgoblin':
    B=tucked(HOB,lambda o:broad(o,.07,.07));person(B,'#8a5844',iris=('#1a0d05','#7a5010','#cf9a30'),hairc='#17120e',browt=1.7,browh=.52,browtilt=.24,lash=0,stub=.0,lip='#663a30');ivory=mat('tusk',lin('#b59f74'),.45,spec=.4);tusks(B,ivory,.9);hairon(B,swept,hairmat('hm','#120d0b','#4a3a31'));tk('body')
    char=cloth_('char','#3a3a3c');ind=cloth_('ind','#4e3a36');tr=trousers(B,char,.335,puff=.008);build(tr,'trousers',char)
    sh=shirt(B,ind,sl=.20,v=.0,puff=.006,grow=-.12,bottom=.90);vs=vest(B,dk,st,st,arm=.010,bottom=.945,neckv=.04,gap=.0,closed=True);cover(sh,vs);so=build(sh,'tunic',ind);trim(sh,'tunicedge',st,.0028);tk('top')
    W=Waist(B,[tr.o,so,vs.o]);tunicskirt(B,W,dk,st,z0=.965,z1=.60,fl=.05,lift=.010,name='mailskirt');W=Waist(B,[so,vs.o]);P,N=beltk(W,.975,.0200,lea,st,.013,(0,.004),riv=7);pouch(P,N,-26,tan,st,.9)
    sh_(B,iron,dk,st,sh);baldric(B,Waist(B,[so,vs.o]),dk,st,.0130,sd=1,off=.003);bracer(B,dk,lea,st,.270,.372,(-1,1),iron);boots(.38,.05);straps(B,(-.25,-.17),lea,st)
elif k=='troll':
    B=make(TRO);age(B,.8);o=person(B,'#7f8170',iris=('#140d05','#8a5a14','#d8a03a'),hairc='#2c2e20',browt=1.7,browh=.46,browtilt=.14,lash=0,stub=.0,lip='#5f5a48');agepaint(B,o);tusks(B,mat('tusk',lin('#a8946a'),.5,spec=.4),1.0);loose(B,hairmat('hm','#23251a','#59603c'));tk('body')
    hi=cloth_('hide','#54432f');rk=cloth_('rk','#4a4436');tr=trousers(B,rk,.42,puff=.012);build(tr,'trousers',rk);W=Waist(B,[tr.o]);tunicskirt(B,W,hi,dk,z0=.965,z1=.56,fl=.060,lift=.012,rag=.055);W=Waist(B,[tr.o]);P,N=beltk(W,.975,.0240,dk,st,.013,(0,.004),riv=5);pouch(P,N,-26,tan,st,1.1)
    bracer(B,lea,dk,st,.270,.350,(1,),iron);teeth(B,W,bone,dk,7,.040) if 0 else None
elif k in('ogre','hillgiant','frostgiant','stonegiant'):
    P_=dict(ogre=OGR,hillgiant=HIL,frostgiant=FRO,stonegiant=STO)[k];B=make(P_);ivory=mat('tusk',lin('#b59f74'),.45,spec=.4)
    if k=='ogre':person(B,'#a88c72',iris=('#1a0d05','#5a3a14','#a8783a'),hairc='#2a1c12',browt=2.2,browh=.50,browtilt=.10,lash=0,stub=.35,lip='#8f6a4a');tusks(B,ivory,1.35);hairon_=crop(B,hairmat('hm','#1c130d','#5a4430'));c1,c2=('hide','#6b5038'),('sack','#5c5040')
    if k=='hillgiant':person(B,'#d09470',iris=('#14100a','#4a3a20','#8c7246'),hairc='#5a3014',browt=2.4,browh=.54,browtilt=.06,lash=0,lip='#a0604c');hm=hairmat('hm','#4a230f','#a8652e');loose(B,hm);beard(B,hm,.095,1.45);c1,c2=('hide','#6e5236'),('sack','#7a4a34')
    if k=='frostgiant':person(B,'#9db8d2',iris=('#0c1828','#4f8ec0','#d2ecfa'),hairc='#c8d6e0',browt=2.0,browh=.52,browtilt=.14,lash=0,lip='#7690b0');hm=hairmat('hm','#8ea6ba','#f0f6fa');swept(B,hm);beard(B,hm,.115,1.35);braids(B,hm,st,(-1,1),.13);c1,c2=('hide','#c6c8c8'),('sack','#3c5474')
    if k=='stonegiant':person(B,'#9a948a',iris=('#14140f','#6a6450','#b8ae8a'),hairc='#5c5850',browt=2.2,browh=.48,browtilt=.04,lash=0,lip='#77716a');crop(B,hairmat('hm','#4a4640','#8c877e'));c1,c2=('hide','#5e5a52'),('sack','#6c6456')
    tk('body');hi=cloth_(*c1);sa=cloth_(*c2);tr=trousers(B,sa,.36,puff=.012);build(tr,'trousers',sa);sh=shirt(B,sa,sl=.10,v=.07,puff=.008,grow=-.16,bottom=.90);so=build(sh,'tunic',sa);trim(sh,'tunicedge',dk,.0040);tk('top')
    W=Waist(B,[tr.o,so]);tunicskirt(B,W,hi,dk,z0=.965,z1=.58,fl=.060,lift=.012,rag=.035);W=Waist(B,[so]);P,N=beltk(W,.975,.0270,dk,st if k!='hillgiant' else gd,.013,(0,.004),riv=6);pouch(P,N,-26,tan,st,1.1)
    baldric(B,Waist(B,[so]),dk,st,.0200,sd=1,off=.003,under=1.17);bracer(B,lea,dk,st,.255,.372,(-1,1),iron)
    f_=dict(ogre=furd,hillgiant=furb,frostgiant=cloth_('furw','#b9bcbc'),stonegiant=furg)[k];mantle(B,f_,Waist(B,[so]),1.12,7,.030,1500,.056)
    if k!='ogre':pendant(B,Waist(B,[so]+[o for o in bpy.data.objects if o.name.startswith('cowl')]),dk,gd if k=='hillgiant' else iron,1.09)
    else:teeth(B,Waist(B,[so]+[o for o in bpy.data.objects if o.name.startswith('cowl')]),bone,dk,9,.036)
    if k in('frostgiant','hillgiant'):bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.34,.06);straps(B,(-.24,-.17),lea,st)
    if k in('frostgiant','ogre'):sh_(B,iron,dk,st,sh)
elif k=='ghoul':
    B=make(GHO);age(B,1.25);o=person(B,'#9c9c84',iris=('#101008','#c0b040','#fff6a8'),hairc='#4a463c',browt=.25,browh=.40,browtilt=.16,lash=0,stub=.0,lip='#4a403a');agepaint(B,o);tusks(B,mat('tusk',lin('#d8caa0'),.45,spec=.4),.62);tk('body')
    rg=cloth_('rg','#5e564a');rk=cloth_('rk','#473f38');tr=trousers(B,rk,.42,puff=.010);build(tr,'trousers',rk);sh=shirt(B,rg,sl=.15,v=.06,puff=.012,grow=-.10,bottom=.90);so=build(sh,'tunic',rg);tk('top')
    W=Waist(B,[tr.o,so]);tunicskirt(B,W,rg,rk,z0=.965,z1=.66,fl=.05,lift=.010,rag=.05);W=Waist(B,[so]);beltk(W,.975,.0110,tan,dk,.013,(0,.003),riv=0)
elif k=='wight':
    B=make(WIG);age(B,1.0);o=person(B,'#a9b4ba',iris=('#0c2030','#58b0d8','#d8f6ff'),hairc='#b8b8b0',browt=1.2,browh=.50,browtilt=.10,lash=0,stub=.0,lip='#6f7a84');agepaint(B,o);loose(B,hairmat('hm','#8a8a84','#eceae2'));circlet(B,st);tk('body')
    nv=cloth_('nv','#2f3844');gy=cloth_('gy','#4a4c50');tr=trousers(B,gy,.335,puff=.006);build(tr,'trousers',gy);sh=shirt(B,nv,sl=.30,v=.0,puff=.012,grow=-.12,bottom=.90);vs=vest(B,dk,st,st,arm=.010,bottom=.945,neckv=.03,gap=.0,closed=True);cover(sh,vs);so=build(sh,'tunic',nv);tk('top')
    W=Waist(B,[tr.o,so,vs.o]);tunicskirt(B,W,nv,st,z0=.965,z1=.22,fl=.09,lift=.010,rag=.05);W=Waist(B,[so,vs.o]);beltk(W,.975,.0180,dk,st,.013,(0,.004),riv=7);[pauldron(B,dk,lea,st,g,3,(sh.p,sh.F)) for g in(-1,1)];bracer(B,dk,lea,st,.285,.372);boots(.36,.05)
elif k=='dryad':
    B=tucked(DRY,lambda o:broad(o,-.06,-.04));person(B,'#a9b878',iris=('#14200c','#4f8a34','#c6e07a'),hairc='#3f5a26',browt=.66,browh=.92,browtilt=.12,lip='#8a7a4a');hairon(B,loose,hairmat('hm','#2f4a1c','#8fae48'));circlet(B,lea);tk('body')
    leaf=cloth_('leaf','#4d6b34');bark=leather('bark','#5c4630');sh=shirt(B,leaf,sl=.10,v=.0,puff=.006,grow=-.20);vs=vest(B,bark,leaf,st,arm=-.004,bottom=.945,neckv=.075,gap=.0,closed=True);cover(sh,vs);so=build(sh,'blouse',leaf);tk('top')
    W=Waist(B,[vs.o]);skirt(B,W,leaf,bark,z0=.955,z1=.30,fl=.12,folds=17);beltk(W,.952,.0120,tan,gd,.016,(0,.004),riv=0);bracer(B,bark,lea,gd,.300,.372)
elif k=='orcman':
    B=make(ORM);person(B,'#7b7a50',iris=('#1a0d05','#7a3c10','#d08a2c'),hairc='#17120e',browt=1.9,browh=.50,browtilt=.20,lash=0,stub=.0,lip='#66613f');ivory=mat('tusk',lin('#b59f74'),.45,spec=.4);tusks(B,ivory,1.65);swept(B,hairmat('hm','#120d0b','#4a3a31'));tk('body')
    char=cloth_('char','#46403a');ox=cloth_('ox','#6b3328');tr=trousers(B,char,.335,puff=.010);build(tr,'trousers',char)
    sh=shirt(B,ox,sl=.13,v=.05,puff=.006,grow=-.12,bottom=.90);so=build(sh,'tunic',ox);trim(sh,'tunicedge',dk,.0034);tk('top')
    W=Waist(B,[tr.o,so]);tunicskirt(B,W,lea,dk,z0=.965,z1=.56,fl=.05,lift=.010,name='mailskirt');W=Waist(B,[so]);P,N=beltk(W,.975,.0220,dk,st,.013,(0,.004),riv=7);pouch(P,N,-26,tan,st,1.0)
    sh_(B,iron,dk,st,sh);baldric(B,Waist(B,[so]),dk,st,.0140,sd=1,off=.003,under=1.17);mantle(B,furd,Waist(B,[so]),.80,5,.016,1100,.044);teeth(B,Waist(B,[so]+[o for o in bpy.data.objects if o.name.startswith('cowl')]),bone,dk,11,.030);bracer(B,lea,dk,st,.270,.372,(-1,1),iron);bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.36,.06);straps(B,(-.25,-.17),lea,st);ankle(B,lea,st)
else:
    B=make(ORW);person(B,'#85825a',iris=('#1a0d05','#7a4a10','#d6a03a'),hairc='#1c1410',browt=1.0,browh=.74,browtilt=.16,lip='#7d6448');ivory=mat('tusk',lin('#b59f74'),.45,spec=.4);tusks(B,ivory,.95);tie=cloth_('tie','#8a3c2a');tail(B,hairmat('hm','#17100d','#54433a'),tie);tk('body')
    char=cloth_('char','#4a433c');ox=cloth_('ox','#7a4030');sh=shirt(B,cream,sl=.13,v=.0,puff=.010,grow=-.22);vs=vest(B,lea,dk,st,arm=-.004,bottom=.945,neckv=.07,gap=.0,closed=True);stitch(vs,'st1',thr);cover(sh,vs);so=build(sh,'blouse',cream);tk('top')
    W=Waist(B,[vs.o]);G=skirt(B,W,ox,dk,z0=.955,z1=.26,fl=.11,folds=15);P,N=beltk(W,.952,.0170,dk,st,.018,(0,.004),riv=6);pouch(P,N,26,tan,st,.9);bracer(B,lea,dk,st,.285,.372,(-1,1),iron);mantle(B,furd,Waist(B,[so,vs.o]),.62,6,.010,800,.036);teeth(B,Waist(B,[so,vs.o]+[o for o in bpy.data.objects if o.name.startswith('cowl')]),bone,dk,9,.024);bootfoot(B,dk,sole,lea);bootleg(B,dk,lea,.32,.05);straps(B,(-.23,-.16),lea,st)
tk('dressed')
if getattr(B,'col',None):bpy.data.objects.remove(B.col)
studio(True,20);bpy.ops.wm.save_as_mainfile(filepath=OUT+'game/'+k+'.blend',compress=True)
import strands as ST_
if ST_.FLOW:np.savez(OUT+'game/'+k+'_flow.npz',*ST_.FLOW)
np.savez(OUT+'game/'+k+'.npz',a1=B.a1,f1=B.f1,c1=B.c1,fs1=B.fs1,a=B.a,z=B.z,f=B.f,e=B.e,R=B.R,hs=B.hs,m=B.m,**locks())
print('>> saved',k)
