"""the eyes of some people of a list close up, with their colours, before and after the line of tears: b.sh tearshot.py live,91,1"""
import sys,os;os.environ['REAL']='1';sys.path.insert(0,os.getcwd());A0=sys.argv[-1].split(',')
import fine
from newfaces import *
N=[]
for i in map(int,A0[1:]):
    for on in(0,1):
        for q in list(bpy.data.objects):bpy.data.objects.remove(q)
        sc.camera=None;RULE.clear();B=whole(J[i]);
        lk=mixed(LOOKS,B.mix,max(B.mix,key=B.mix.get));person(B,'#9a9a9a',hairc='#4d4d4d',iris=('#101010','#4a4a4a','#8a8a8a'),lash=.5 if B.m else 1.2,**lk);[fine.tearline(B) for _ in range(on)]
        [turned(o,B) for o in bpy.data.objects if o.name.split('.')[0]=='eye'];o=bpy.data.objects['body'];o.data.materials.clear();o.data.materials.append(mat('clay',CLAY,.55,spec=.4));neutral(1.62,24,soft=True);n=f'z_{i}_{on}.png';shot(n,0,B.e[2]-.001,3.3,2600,760,420,x=B.e[0]);N.append(n);print('>> drawn',i,on,[ (q.name,len(q.data.vertices)) for q in bpy.data.objects if q.name.startswith('wet')],flush=True)
tile('tear.jpg',N,2)
