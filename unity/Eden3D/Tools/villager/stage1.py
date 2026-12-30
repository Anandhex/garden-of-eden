"""stage one of the two leads: plain grey, head to waist, from the front, three-quarter, side and back: b.sh stage1.py orc|orc_was|wg|wg_was[,head][,col][,full] (col: in their own colours)"""
import os,sys;os.environ['REAL']='1';sys.path.insert(0,os.getcwd());A_=sys.argv[-1].split(',');HEAD='head' in A_;COL='col' in A_;A_=[q for q in A_ if q not in('head','col')];FULL='full' in A_;W=[q for q in A_ if q!='full'];sys.argv[-1]=W[0].split('_')[0] if W[0].startswith('orc') else 'wc'
from pose import *
from folk import *
from neutral import *
import woman,orc,orcskin,womanskin
try:import woman_was,orc_was   # copies of the version before, kept by hand, only for pictures side by side
except ImportError:woman_was=orc_was=None
def oldcol(M,B):
    iron=mat('capm',lin('#37332f'),.5);o=person(B,'#8a8258',lip='#7a5f4a',hairc='#1d1812',browt=1.5,browh=.6,browtilt=.10,iris=('#1a0f06','#6a3f14','#b07a30'),lash=.3);M.hidecolour(B,o);M.tuskset(B,mat('ivory',lin('#b9a680'),.42,spec=.4),iron);M.nails(B,mat('nail',lin('#6b5b44'),.4));M.wet(B,mat('wetm',lin('#93564a'),.2))
HD=('c' if COL else '')+('h' if HEAD else '');PX=900 if FULL else 520
for K in W:
    for q in list(bpy.data.objects):bpy.data.objects.remove(q)
    k,_,was=K.partition('_');sc.camera=None;RULE.clear();o_=k=='orc';sys.argv[-1]='orc' if o_ else 'wc';M=(orc_was if o_ else woman_was) if was else (orc if o_ else woman);B=make(M.ORC if o_ else M.person_(k[1]));M.finish(B)
    L=dict(browt=2.3,browh=.6,browtilt=.10,lash=.3) if o_ else dict(M.LOOK[k[1]],lash=1.2)
    if COL and was:oldcol(M,B)
    elif COL and not o_:womanskin.coloured(B);sc.cycles_curves.shape='RIBBONS'
    elif COL:orcskin.coloured(B,mat('capm',lin('#37332f'),.5))
    else:
     person(B,'#9a9a9a',hairc='#8c8c8c' if o_ else '#4d4d4d',iris=('#101010','#4a4a4a','#8a8a8a'),**L);o=bpy.data.objects['body'];o.data.materials.clear();o.data.materials.append(mat('clay',CLAY,.55,spec=.4))
    if hasattr(M,'wet') and not COL:M.wet(B,mat('wetm',(.30,.27,.265),.25))
    if o_ and not COL:M.tuskset(B,mat('ivory',(.55,.53,.49),.4),mat('capm',(.10,.10,.10),.4));M.nails(B,mat('nail',(.36,.345,.32),.35))
    if o_:c2=mat('c2',(.13,.13,.13),.8);tr=trousers(B,c2,.46,puff=.004);M.slack(tr);was or M.fit(B,tr);build(tr,'trousers',c2);pose(B,drop=(9,12),elbow=(26,16),head=(5,-7,0),lean=14,sway=.018)
    else:
        c2=mat('c2',(.16,.16,.165),.85);import wear;P=wear.trousers(B,c2,frames=0,puff=.002,top=.98);build(P,'trousers',c2);P=wear.shirt(B,c2,sl=.10,bottom=.955,puff=.002,frames=0);orc.fit(B,P,1.15,1.20,.0025);build(P,'shirt',c2);pose(B,drop=(6,8),elbow=(14,18),head=(2,-3,0),lean=0,sway=.010)
    if getattr(B,'col',None):bpy.data.objects.remove(B.col)
    neutral(1.75 if o_ else 1.62,(56 if COL else 24) if FULL else 10,soft=True);bpy.context.view_layer.update();N=[];COL and eyelight();z,lens=((B.e[2]-(.085 if o_ else .075),250 if o_ else 300) if HEAD else (1.33,116) if o_ else (1.29,160))
    for i,a in enumerate((0,-38,-90,180)):turn(a);n=f's1_{K}{HD}_{i}.png';shot(n,0,z,3.3,lens,PX,int(PX*(1 if HEAD else 1.15)),x=(0,0,-.075 if o_ else -.02,0)[i] if HEAD else 0);N.append(n)
    tile(f's1_{K}{HD}.jpg',N,4);print('>> drawn',K,flush=True)
