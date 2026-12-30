"""the two leads in plain grey, front, three-quarter and side, bald, so that only the shape is judged: b.sh greyheads.py wd,we,wf,orc (add ,full for clean pictures; _was after a name draws the version before, from a copy kept as woman_was.py or orc_was.py; body draws the whole orc)"""
import os,sys;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));A_=sys.argv[-1].split(',');W=[q for q in A_ if q not in('full','body')];FULL='full' in A_;BODY='body' in A_
sys.argv[-1]=W[0].split('_')[0]
from pose import *
from folk import *
from neutral import *
import woman,orc,time
try:import woman_was,orc_was   # only there while two versions are compared
except ImportError:pass
T0=time.time();PX=900 if FULL else 560
for K in W:
    for q in list(bpy.data.objects):bpy.data.objects.remove(q)
    k,_,was=K.partition('_');sc.camera=None;RULE.clear();sys.argv[-1]=k if was or k=='orc' else 'wc';o_=k=='orc';M=(orc_was if o_ else woman_was) if was else (orc if o_ else woman);B=make(M.ORC if o_ else M.person_(k[1]))
    if not was:M.finish(B)
    L=dict(browt=1.5 if was else 2.3,browh=.6,browtilt=.10,lash=.3) if o_ else dict(browt=.8,browtilt=.15,lash=1) if was else dict(woman.LOOK[k[1]],lash=1.2)
    person(B,'#9a9a9a',hairc='#8c8c8c' if o_ and not was else '#2c2c2c',iris=('#101010','#4a4a4a','#8a8a8a'),**L);o=bpy.data.objects['body'];o.data.materials.clear();o.data.materials.append(mat('clay',CLAY,.55,spec=.4))
    if o_:
        tubes('tusk',M.tusks(B),mat('ivory',(.55,.53,.49),.4),14)
        if not was:M.cap(B,mat('capm',(.10,.10,.10),.4),'tuskcap')
    bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);u,_l=H.lids(bv,1,B.R);xs=B.e[0]+B.R*np.sin(u[[0,-1],0]);print('>>',K,'eye width',round(float(xs[1]-xs[0])*1e3,1),'mm, between them',round(float(xs[0])*2e3,1),'mm, ball',round(float(B.R)*1e3,2))
    if BODY:
        c2=mat('c2',(.13,.13,.13),.8);tr=trousers(B,c2,.46,puff=.004);build(tr,'trousers',c2);pose(B,**(dict(drop=(12,13),elbow=(22,20),head=(6,0,0)) if was else dict(drop=(9,12),elbow=(26,16),head=(5,-13,0),lean=20,sway=.018)))
        if getattr(B,'col',None):bpy.data.objects.remove(B.col)
    neutral(1.75 if o_ else 1.62,40 if FULL else 12);z=B.e[2]-(.045 if o_ else .028);N=[]
    for i,a in enumerate((0,-38,-90)):turn(a);n=f'h_{K}{"b" if BODY else ""}_{i}.png';shot(n,0,.93 if BODY else z,*((5.0,85) if BODY else (2.35,195) if o_ else (1.95,250)),PX,int(PX*1.3) if BODY else PX,x=0 if BODY or i<2 else -.05 if o_ else -.035);N.append(n)
    tile(f'h_{K}{"b" if BODY else ""}.jpg',N,3);print('>> drawn',K,round(time.time()-T0,1),flush=True)
