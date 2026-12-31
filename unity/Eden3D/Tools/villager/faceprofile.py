"""the middle line of each face from the side, in mm from the pupil: height up (+), distance ahead of the front of the eyeball (+). python3 profile.py"""
import numpy as np,json
def line(k):
    D=np.load(f'facecheck/_{k}.npz');j=json.load(open(f'facecheck/_{k}.json'));a,c=D['a1'],D['c1'];e=j['eye'];m=(abs(c[:,0])<1e-4)&(c[:,1]<-.05);p=a[m]*1e3;p=p[(p[:,2]>e['z']*1e3-110)&(p[:,2]<e['z']*1e3+75)];z=p[:,2]-e['z']*1e3;y=(e['y']-e['r'])*1e3-p[:,1]
    Z=np.arange(-105,70,.5);Y=np.array([y[abs(z-q)<1.6].max() if (abs(z-q)<1.6).any() else np.nan for q in Z]);return Z,Y
if __name__=='__main__':
    for k in[g+str(i) for g in'fm' for i in range(1,7)]:
        Z,Y=line(k);w=lambda a,b:(Z>=a)&(Z<=b);t=np.nanargmax(np.where(w(-55,-18),Y,-99));b=np.nanargmax(np.where(w(12,28),Y,-99));r=np.nanargmin(np.where(w(-6,Z[b]-1),Y,99));s=np.nanargmin(np.where(w(Z[t]-20,Z[t]-5),Y,99));q_=np.nanargmax(np.where(w(-100,-74),Y,-99));u_=np.array([Y[b]-Y[s],Z[b]-Z[s]]);v_=np.array([Y[q_]-Y[s],Z[q_]-Z[s]]);an=np.degrees(np.arccos(u_@v_/np.linalg.norm(u_)/np.linalg.norm(v_)));f=lambda i:f'{Z[i]:.0f}/{Y[i]:.1f}'
        print(k,'brow',f(b),'root',f(r),'tip',f(t),'base',f(s),'| tip ahead',round(Y[t]-Y[r],1),'dip',round(Y[b]-Y[r],1),'depth',round(Y[t]-Y[s],1),'| chin',f(q_),'straight',round(an),'| line',' '.join(f'{Y[np.argmin(abs(Z-q))]:.0f}' for q in(60,50,40,30,20,10,5,0,-10,-20,-30)))
