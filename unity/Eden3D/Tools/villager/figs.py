"""whole figures in grey, plainly dressed, to judge the build: b.sh figs.py wa | orc"""
import os,sys;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));k=sys.argv[-1]
from pose import *
from groom import loose
from neutral import *
from woman import person_
from orc import ORC,tusks
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
sc.camera=None;orc_=k=='orc';B=make(ORC if orc_ else person_(k[1]));person(B,'#9a9a9a',hairc='#1c1c1c',browt=1.5 if orc_ else .95,browtilt=.07,browh=.6 if orc_ else 1.,iris=('#101010','#4a4a4a','#8a8a8a'),lash=.3 if orc_ else 1);c1=mat('c1',(.20,.20,.20),.8);c2=mat('c2',(.13,.13,.13),.8);dk=mat('dk',(.07,.07,.07),.6)
tr=trousers(B,c2,.335 if orc_ else .40,puff=.010);build(tr,'trousers',c2)
if orc_:tubes('tusk',tusks(B),mat('ivory',(.55,.53,.49),.4),14)
else:
    loose(B,hairmat('hm','#1a1a1a','#4a4a4a'))
    sh=shirt(B,c1,sl=.235,v=.03,puff=.018,grow=-.24);so=build(sh,'blouse',c1);W=Waist(B,[tr.o,so]);tunicskirt(B,W,c2,None,z0=.955,z1=.30,front=(None,None),fl=.16)
for o in list(bpy.data.objects):
    if o.name.split('.')[0]=='body':o.data.materials.clear();o.data.materials.append(mat('clay',CLAY,.55,spec=.4))
pose(B,**(dict(drop=(12,13),elbow=(22,20),head=(6,0,0)) if orc_ else dict(drop=(12,10),elbow=(22,14),head=(2,-3,2))));print('>> posed',flush=True)
if getattr(B,'col',None):bpy.data.objects.remove(B.col)
neutral(1.75,12,(.62,.25,1.9));N=[]
for i,a in enumerate((0,-38,-90)):turn(a);n=f'h_{k}_{i}.png';shot(n,0,.93,6.6,85,560,760);N.append(n)
tile(f'h_{k}.jpg',N,3);print('>> done')
