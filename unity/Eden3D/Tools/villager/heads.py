import os
import sys,time;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from groom import *
from groom import cap,hairmat
T0=time.time()
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
k=sys.argv[-1];tie=mat('tie',lin('#2f6a6c'),.8)
if k=='man':
    B=make(M_);person(B,'#cf9470',iris=('#0d1216','#2f4c5c','#7c9fae'),hairc='#2b160c',browt=1.7,browh=.58,browtilt=.16,lash=0);hm=hairmat('hm','#2c150a','#8a4f28');quiff(B,hm);beard(B,hm,.022)
if k=='smith':B=make(M_);person(B,'#a8694a',iris=('#1a0d07','#4a2c16','#8a5a30'),hairc='#15100e',browt=1.9,browh=.56,browtilt=.10,lash=0,lip='#8a4c3c');hm=hairmat('hm','#120d0b','#4a3a31');swept(B,hm);beard(B,hm,.034)
if k=='trader':B=make(dict(M_,nose=(.70,.86,.90),jaw=-.05,eye=.97));person(B,'#e0ab88',iris=('#14100a','#4a4a22','#90934a'),hairc='#7a5426',browt=1.45,browh=.62,browtilt=.08,lash=0);swept(B,hairmat('hm','#6b431a','#dcae62'))
if k=='maid':B=make(dict(W_,eye=1.10,cheek=.009,nose=(.56,.70,.76),smile=.006));person(B,'#e8b291',hairc='#6a3214',iris=('#0c1418','#2c5668','#7fb0bd'),browt=.95,freck=.5);tail(B,hairmat('hm','#5a200b','#cf7434'),tie)
if k=='girl':B=make(W_);person(B,'#d9a07c',hairc='#1c1210',browt=1.15,browtilt=.10);loose(B,hairmat('hm','#15101b','#54436a'))
print('>> built',round(time.time()-T0,1),flush=True);studio(True,20);sheet('h'+k,(0,40,100,180),B.sk[2]-.06,1.35,460,600);print('>>',round(time.time()-T0,1))
