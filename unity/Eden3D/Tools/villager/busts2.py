"""busts in grey clay with hair, brows and lashes, in the neutral room: b.sh busts2.py wa,wb,wc,orc"""
import os,sys;os.environ['REAL']='1';HERO=os.path.dirname(os.path.abspath(__file__))+'/';sys.path.insert(0,HERO);W=sys.argv[-1].split(',');sys.argv[-1]=W[0]
from folk import *
from neutral import *
from woman import person_
from orc import ORC,tusks
HAIR=1
COL=os.environ.get('COL')
from folk import *
from orc import cap as ironcap,tusks,hidecolour
def IR():m=mat('iron',(.11,.105,.10),.42);m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=1;return m
def pores(o,amt,scale):
    """fine relief of the skin: cells and a little noise"""
    m=o.data.materials[0];n=m.node_tree.nodes;l=m.node_tree.links;g=n.new('ShaderNodeNewGeometry');v=n.new('ShaderNodeTexVoronoi');v.inputs['Scale'].default_value=scale*.45;v.feature='DISTANCE_TO_EDGE';q=n.new('ShaderNodeTexNoise');q.inputs['Scale'].default_value=scale*.22;q.inputs['Detail'].default_value=3;a=n.new('ShaderNodeMath');a.operation='ADD';b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=amt;b.inputs['Distance'].default_value=.0006
    for t in(v,q):l.new(g.outputs['Position'],t.inputs['Vector'])
    l.new(v.outputs[0],a.inputs[0]);l.new(q.outputs[0],a.inputs[1]);l.new(a.outputs[0],b.inputs['Height']);l.new(b.outputs[0],n['Principled BSDF'].inputs['Normal'])
def clear():
    for q in list(bpy.data.objects):bpy.data.objects.remove(q)
N=[]
for k in W:
    clear();sc.camera=None;RULE.clear();sys.argv[-1]=k;orc_=k=='orc';B=make(ORC if orc_ else person_(k[1]))
    g_=lambda n:mat(n,CLAY,.55,spec=.4)
    if COL:
        if orc_:B.o=person(B,'#8a8258',lip='#7a5f4a',hairc='#1d1812',browt=1.5,browh=.6,browtilt=.10,iris=('#1a0f06','#6a3f14','#b07a30'),lash=.3)
        else:B.o=person(B,'#d6a383',lip='#a8443f',hairc='#4a2f1d',browt=dict(a=.95,b=1.15,c=.80)[k[1]],browh=1.0,browtilt=.15,iris=('#1a1711','#4c5340','#8d9470'),lash=1,freck=.22)
        orc_ and hidecolour(B,B.o);pores(B.o,.55 if orc_ else .22,900 if orc_ else 1500)
    else:person(B,'#9a9a9a',hairc='#1c1c1c',browt=1.5 if orc_ else dict(a=.95,b=1.15,c=.80)[k[1]],browh=.6 if orc_ else 1.0,browtilt=.10 if orc_ else .15,iris=('#101010','#4a4a4a','#8a8a8a'),lash=.3 if orc_ else 1)
    for o in list(bpy.data.objects) if not COL else []:
        if o.type=='MESH' and o.name.split('.')[0] in('skin','body','head') or (o.type=='MESH' and o.data.materials and o.data.materials[0] and 'skin' in o.data.materials[0].name.lower()):o.data.materials.clear();o.data.materials.append(g_('clay'));print('>> clay',o.name)
    if orc_:tubes('tusk',tusks(B),mat('ivory',(.55,.53,.49),.4),14);COL and ironcap(B,IR())
    else:(loose if HAIR else bun)(B,hairmat('hm',*(('#2a1a10','#7a5233') if COL else ('#1a1a1a','#4a4a4a'))))
    0 and print('>>',k,[(o.name,len(o.data.vertices)) for o in bpy.data.objects if o.type=='MESH'][:12],flush=True)
    neutral(1.62 if not orc_ else 1.75,28 if COL else 20);z=B.e[2]-(.05 if orc_ else .030)
    for i,a in enumerate((0,-38,-90) if not COL else (0,-38)):
        turn(a);e=bpy.data.objects['TURN'];c=.02;n=f'k_{k}_{i}.png';shot(n,0,z,2.35 if orc_ else 1.95,(165 if orc_ else 170)*(1.35 if COL else 1),760 if COL else 560,760 if COL else 560);N.append(n)
tile('k_col.jpg' if COL else 'k_heads.jpg',N,2 if COL else 3);print('>> done')
