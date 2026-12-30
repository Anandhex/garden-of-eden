"""busts in grey clay with hair, brows and lashes, in the neutral room: b.sh busts2.py wa,wb,wc,orc"""
import os,sys;os.environ['REAL']='1';HERO=os.path.dirname(os.path.abspath(__file__))+'/';sys.path.insert(0,HERO);W=sys.argv[-1].split(',');sys.argv[-1]=W[0]
from folk import *
from neutral import *
from woman import person_
from orc import ORC,tusks
HAIR=1
def clear():
    for q in list(bpy.data.objects):bpy.data.objects.remove(q)
N=[]
for k in W:
    clear();sc.camera=None;RULE.clear();sys.argv[-1]=k;orc_=k=='orc';B=make(ORC if orc_ else person_(k[1]))
    g_=lambda n:mat(n,CLAY,.55,spec=.4)
    person(B,'#9a9a9a',hairc='#1c1c1c',browt=1.5 if orc_ else dict(a=.95,b=1.15,c=.80)[k[1]],browh=.6 if orc_ else 1.0,browtilt=.10 if orc_ else .15,iris=('#101010','#4a4a4a','#8a8a8a'),lash=.3 if orc_ else 1)
    for o in list(bpy.data.objects):
        if o.type=='MESH' and o.name.split('.')[0] in('skin','body','head') or (o.type=='MESH' and o.data.materials and o.data.materials[0] and 'skin' in o.data.materials[0].name.lower()):o.data.materials.clear();o.data.materials.append(g_('clay'));print('>> clay',o.name)
    if orc_:tubes('tusk',tusks(B),mat('ivory',(.55,.53,.49),.4),14)
    else:(loose if HAIR else bun)(B,hairmat('hm','#1a1a1a','#4a4a4a'))
    0 and print('>>',k,[(o.name,len(o.data.vertices)) for o in bpy.data.objects if o.type=='MESH'][:12],flush=True)
    neutral(1.62 if not orc_ else 1.75,20);z=B.e[2]-(.05 if orc_ else .030)
    for i,a in enumerate((0,-38,-90)):
        turn(a);e=bpy.data.objects['TURN'];c=.02;n=f'k_{k}_{i}.png';shot(n,0,z,2.35 if orc_ else 1.95,165 if orc_ else 170,560,560);N.append(n)
tile('k_heads.jpg',N,3);print('>> done')
