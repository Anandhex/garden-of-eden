import sys,os,time;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from groom import *
from groom import cap,hairmat
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
k=sys.argv[-1];B=make(W_ if k!='maid' else dict(W_,**MAID)) if 'MAID' in globals() else make(W_)
if k=='maid':person(B,'#e8b291',hairc='#6a3214',iris=('#0c1418','#2c5668','#7fb0bd'),browt=.72,browh=.86,freck=.5);tail(B,hairmat('hm','#5a200b','#cf7434'),mat('tie',lin('#2f6a6c'),.8))
else:person(B,'#d9a07c',hairc='#241a26',browt=.86,browh=.80,browtilt=.10);loose(B,hairmat('hm','#15101b','#54436a'))
studio(True,20);sheet('f'+k,(0,35,90),B.sk[2]-.05,1.5,560,640,lens=120)
