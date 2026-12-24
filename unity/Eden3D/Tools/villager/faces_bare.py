import sys,os,time;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from groom import *
from groom import cap,hairmat
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
k=sys.argv[-1];B=make(W_ if k!='maid' else dict(W_,**MAID)) if 'MAID' in globals() else make(W_)
if k=='maid':person(B,'#e8b291',hairc='#6a3214',iris=('#0c1418','#2c5668','#7fb0bd'),browt=1.15,browh=.82,browtilt=.08,freck=.5);tail(B,hairmat('hm','#5a200b','#cf7434'),mat('tie',lin('#2f6a6c'),.8))
elif k=='man':B=make(M_);person(B,'#cf9470',iris=('#0d1216','#2f4c5c','#7c9fae'),hairc='#2b160c',browt=1.9,browh=.58,browtilt=.22,lash=0);quiff(B,hairmat('hm','#2c150a','#8a4f28'))
else:person(B,'#d9a07c',hairc='#241a26',browt=1.35,browh=.72,browtilt=.20);loose(B,hairmat('hm','#15101b','#54436a'))
studio(True,20);sheet('f'+k,(0,35,90),B.sk[2]-.05,1.5,560,640,lens=120)
