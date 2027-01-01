"""the robin in mm against real birds. python3 measure.py"""
import numpy as np
D=np.load('robin.npz');K=100.;v=D['v']/K;t=D['tag'];q=D['quill_v']/K;N=[str(x) for x in D['quill_names']];p=D['quill_part'];al=np.radians(30);F=np.array([0,np.sin(al),np.cos(al)]);U=np.array([0,np.cos(al),-np.sin(al)])
part=lambda k:q[np.isin(p,[i for i,n in enumerate(N) if k in n])]
tail=part('tail');bill=v[t=='beak'];tip=bill[bill[:,2].argmax()];a=v@F;e=D['eye_v']/K;e=e[e[:,0]>0];ec=e.mean(0);end=tail[(tail@F).argmin()]
body=v[~np.isin(t,['leg','claw','thigh'])];wt=np.concatenate([part('q1'),part('q2')]);R=lambda n,x,lo,hi:print('%-34s %6.1f   real %s to %s %s'%(n,x,lo,hi,'' if lo<=x<=hi else '<<'))
R('bill tip to tail tip',np.linalg.norm(tip-end),125,140);wt=part('_q');wt=wt[wt[:,0]>0];wb=wt[(wt@F).argmax()];we=wt[(wt@F).argmin()];R('folded wing, bend to tip',np.linalg.norm(wb-we),70,77);R('bend behind the bill tip',tip[2]-wb[2],31,37);R('bend below the bill tip',tip[1]-wb[1],7,13);ax_=(we-wb)/np.linalg.norm(we-wb);ax_[0]=0;ax_/=np.linalg.norm(ax_);pr=np.cross([1,0,0],ax_);s_=(wt-wb)@ax_;R('wing at its widest, from the side',max(np.ptp(((wt-wb)@pr)[abs(s_-c)<1.5]) for c in range(8,60,3) if (abs(s_-c)<1.5).any()),17,20)
R('tail past the wing tips',(wt@F).min()-(tail@F).min(),32,40)
bt=v[np.isin(t,['body','wing','mantle','neck','flank'])];R('body width',max(np.ptp(bt[abs(bt@F-s)<1,0]) for s in np.arange((bt@F).min()+5,(bt@F).max()-5,2)),43,49);m=abs(bt[:,0])<3;R('body depth',max(np.ptp((bt@U)[m&(abs(bt@F-s)<1.2)]) for s in np.arange((bt@F).min()+12,(bt@F).max()-25,2)),45,51)
R('eye centre to bill tip',np.linalg.norm((ec-tip)[1:]),20,22);R('eyeballs apart',e[:,0].min()+e[:,0].max(),17,19)
fa=v[t=='face'];R('crown 5 above the eyes',np.ptp(fa[abs(fa[:,1]-ec[1]-5)<.5,0]),18.5,21);R('crown 8 above the eyes',np.ptp(fa[abs(fa[:,1]-ec[1]-8)<.5,0]),15.5,18.5)
b0=bill[:,2].min();R('bill',tip[2]-b0,8,9);z=bill[abs(bill[:,2]-b0-1.)<.5];R('bill depth at the feathers',np.ptp(z[:,1]),2.4,2.9);R('eye above the bill',ec[1]-z[:,1].mean(),3.,4.)
leg=v[(t=='leg')&(v[:,0]>0)];m=abs(leg[:,1]-15)<1;R('lower leg thick',np.ptp(leg[m,0]),1.4,2.);cl=part('claw');cl=cl[cl[:,0]>0];R('foot, claw to claw',np.ptp(np.r_[cl[:,2],leg[leg[:,1]<2,2]]),31,36)
from math import inf
import itertools
w=part('_q');R('wing stands off the body, widest',np.ptp(w[:,0])-max(np.ptp(bt[abs(bt@F-s)<1,0]) for s in np.arange(-60,60,2) if (abs(bt@F-s)<1).any()),0,4)
bw=v[np.isin(t,['body','wing','mantle','neck','flank'])];W=lambda z,y=0:np.ptp(bw[(abs(bw[:,2]-z)<.8)&(bw[:,1]>28),0]);R('body wide at z -25, from above',W(-25),35,40);R('body wide at z -34, from above',W(-34),25,31)
r_=np.hypot(v[:,1]-ec[1],v[:,2]-ec[2]);b_=(v[:,0]>0)&(r_>3.)&(r_<4.5)&(v[:,2]<ec[2]-1);R('skin behind the eye, past the ball',v[b_,0].max()-e[:,0].max(),-.5,.5)
gr=[];
for z in np.arange(-32,8,4.):
    k=bw[abs(bw[:,2]-z)<.9];top=lambda a,b:k[(abs(k[:,0])>=a)&(abs(k[:,0])<b),1].max();gr.append(max(top(3,14)-top(0,2.2),0))
R('groove along the back, deepest',max(gr),0,.25)
