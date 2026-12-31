"""the grey wolf in cm, the way Tools/measure/WOLF.md measures him, from wolf_grey.npz. python3 wolfmeasure.py"""
import numpy as np
D=np.load('wolf_grey.npz');v=D['v']*100;P=D['at']*100;N=list(D['names']);tag=D['tag'];x,y,z=v.T;K=.876
top=lambda a,b:y[(z>a*K*100)&(z<b*K*100)&(abs(x)<6)].max()
print('withers',round(top(.24,.42),1),' back',round(top(.0,.15),1),' croup',round(top(-.32,-.2),1),' crown',round(y[(abs(x)<2)&(z>60)].max(),1),' nape',round(top(.60,.66),1))
hd=v[(z>60)&(tag!='jaw')];nose=v[tag=='nose'][:,2].max();jaw=v[tag=='jaw'][:,2].max();print('chin behind nose',round(nose-jaw,1))
e=v[(tag=='ear')&(x>0)];tip=e[e[:,1].argmax()];i=v[(tag=='inear')&(x>0)];q=i if len(i) else e;no=q[q[:,1].argmin()];print('ear notch to tip',round(float(np.linalg.norm(tip-no)),1),' ear width front',round(float(np.ptp(e[:,0])),1),' side',round(float(np.ptp(e[:,2])),1))
for n,a,b in(('front',30,50),('hind',-50,-30)):
    f=(np.isin(tag,['paw','pad','claw']))&(z>a)&(z<b)&(x>0);g=(tag=='pad')&(z>a)&(z<b)&(x>0)&(y<1.1);print(n,'foot width',round(float(np.ptp(x[f])),1),' length',round(float(np.ptp(z[f])),1),' pads',round(float(np.ptp(z[g])),1),'by',round(float(np.ptp(x[g])),1))
h=(x>0)&(z<-38)&(y>16)&(y<27);j=np.where(h)[0][z[h].argmin()];hk=v[j];c=v[(tag=='claw')&(z<-30)&(x>0)];c=c[c[:,2].argmax()];m=np.array([hk[0],4.5,-.486*K*100]);print('hock point height',round(hk[1],1),' hock to claws straightened',round(float(np.linalg.norm(hk-m)+np.linalg.norm(m-c)),1))
ck=v[(z>66)&(z<74)&(y<95)&(y>84)];print('cheeks',round(float(np.ptp(ck[:,0])),1))
