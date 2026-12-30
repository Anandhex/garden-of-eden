"""the two leads in plain grey, front, three-quarter and side, bald, so that only the shape is judged: b.sh greyheads.py wd,we,wf,orc (add ,full for clean pictures; _was after a name draws the version before, from a copy kept as woman_was.py or orc_was.py; body draws the whole orc; col: a simple colour test of skin, eyes and hair)"""
import os,sys;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));A_=sys.argv[-1].split(',');W=[q for q in A_ if q not in('full','body','col')];COL='col' in A_;FULL='full' in A_;BODY='body' in A_
sys.argv[-1]=W[0].split('_')[0]
from pose import *
from folk import *
from neutral import *
import woman,orc,time
try:import woman_was,orc_was   # only there while two versions are compared
except ImportError:pass
def IR():m=mat('iron',(.11,.105,.10),.42);m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=1;return m
def pores(o,amt,scale):
    """fine relief of the skin: cells and a little noise"""
    m=o.data.materials[0];n=m.node_tree.nodes;l=m.node_tree.links;g=n.new('ShaderNodeNewGeometry');v=n.new('ShaderNodeTexVoronoi');v.inputs['Scale'].default_value=scale*.45;v.feature='DISTANCE_TO_EDGE';q=n.new('ShaderNodeTexNoise');q.inputs['Scale'].default_value=scale*.22;q.inputs['Detail'].default_value=3;a=n.new('ShaderNodeMath');a.operation='ADD';b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=amt;b.inputs['Distance'].default_value=.0006
    for t in(v,q):l.new(g.outputs['Position'],t.inputs['Vector'])
    l.new(v.outputs[0],a.inputs[0]);l.new(q.outputs[0],a.inputs[1]);l.new(a.outputs[0],b.inputs['Height']);l.new(b.outputs[0],n['Principled BSDF'].inputs['Normal'])
T0=time.time();PX=900 if FULL else 560
for K in W:
    for q in list(bpy.data.objects):bpy.data.objects.remove(q)
    k,_,was=K.partition('_');sc.camera=None;RULE.clear();sys.argv[-1]=k if was or k=='orc' else 'wc';o_=k=='orc';M=(orc_was if o_ else woman_was) if was else (orc if o_ else woman);B=make(M.ORC if o_ else M.person_(k[1]))
    M.finish(B)
    L=dict(browt=2.3,browh=.6,browtilt=.10,lash=.3) if o_ else dict(M.LOOK[k[1]],lash=1.2)
    if COL:
        if o_:o=person(B,'#8a8258',lip='#7a5f4a',hairc='#8d8a84',iris=('#1a0f06','#6a3f14','#b07a30'),**L);M.hidecolour(B,o);M.tuskset(B,mat('ivory',lin('#b9a680'),.42,spec=.4),IR());M.nails(B,mat('nail',lin('#6b5b44'),.4))
        else:o=person(B,'#d6a383',lip='#a8504a',hairc='#5a3d28',iris=('#1a1711','#4c5340','#8d9470'),freck=.22,**L);M.combed(B,hairmat('hm','#2a1a10','#7a5233'))
        pores(o,.55 if o_ else .22,900 if o_ else 1500)
    else:person(B,'#9a9a9a',hairc='#8c8c8c' if o_ else '#2c2c2c' if was else '#4d4d4d',iris=('#101010','#4a4a4a','#8a8a8a'),**L)
    o=bpy.data.objects['body'];COL or (o.data.materials.clear(),o.data.materials.append(mat('clay',CLAY,.55,spec=.4)))
    if o_ and not COL:
        iv,ir=mat('ivory',(.55,.53,.49),.4),mat('capm',(.10,.10,.10),.4)
        if not hasattr(M,'tuskset'):tubes('tusk',M.tusks(B),iv,14);M.cap(B,ir,'tuskcap')
        else:M.tuskset(B,iv,ir);M.nails(B,mat('nail',(.36,.345,.32),.35))
    bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);u,_l=H.lids(bv,1,B.R);xs=B.e[0]+B.R*np.sin(u[[0,-1],0]);print('>>',K,'eye width',round(float(xs[1]-xs[0])*1e3,1),'mm, between them',round(float(xs[0])*2e3,1),'mm, ball',round(float(B.R)*1e3,2))
    if BODY:
        c2=mat('c2',(.13,.13,.13),.8);tr=trousers(B,c2,.46,puff=.004);was or M.slack(tr);build(tr,'trousers',c2);pose(B,**(dict(drop=(9,12),elbow=(26,16),head=(5,-13,0),lean=20,sway=.018) if was else dict(drop=(9,12),elbow=(26,16),head=(5,-7,0),lean=14,sway=.018)))
        if getattr(B,'col',None):bpy.data.objects.remove(B.col)
    neutral(1.75 if o_ else 1.62,40 if FULL else 12);z=B.e[2]-(.095 if o_ else .105);N=[]
    for i,a in enumerate((0,-38,-90)):turn(a);n=f'h_{K}{"b" if BODY else "c" if COL else ""}_{i}.png';shot(n,0,.93 if BODY else z,*((5.0,85) if BODY else (2.9,185) if o_ else (2.3,185)),PX,int(PX*1.3) if BODY else PX,x=0 if BODY or i<2 else -.05 if o_ else -.035);N.append(n)
    tile(f'h_{K}{"b" if BODY else "c" if COL else ""}.jpg',N,3);print('>> drawn',K,round(time.time()-T0,1),flush=True)
