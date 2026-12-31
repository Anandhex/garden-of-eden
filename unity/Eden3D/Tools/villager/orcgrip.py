"""the orc's hands closed round his pole, finger by finger as in the finished picture (grip.py), for his light model. Run between the first and the third step of one.sh: b.sh orcgrip.py"""
import os,sys
s=open('stand.py').read();sys.argv[-1]='orc,re';exec(s[:s.index("R.pose(low=")])
with bpy.data.libraries.load(os.path.abspath('game/orcman_low.blend')) as (a_,b_):b_.objects=['LOW']
o=b_.objects[0];sc.collection.objects.link(o);n=len(o.data.vertices);P=np.zeros(n*3);o.data.vertices.foreach_get('co',P);P=P.reshape(-1,3);N0=np.zeros(n*3);o.data.vertices.foreach_get('normal',N0);N0=N0.reshape(-1,3)
pt=np.zeros(n,int);o.data.attributes['part'].data.foreach_get('value',pt);K,W=R.weights(P);kn_=mathutils.kdtree.KDTree(NV:=sum(len(q.data.vertices) for q in bpy.data.objects if q.name.startswith('nail')));i_=0
for q in bpy.data.objects:
    if q.name.startswith('nail'):
        for x_ in q.data.vertices:kn_.insert(q.matrix_world@x_.co,i_);i_+=1
kn_.balance();nail=np.array([kn_.find(V(p))[2] for p in P])<.0015
fe=[j for j,q in enumerate(K) if q!='hd' and isinstance(q[1],int)];hj={sd:K.index((sd,'h')) for sd in(-1,1)}
Q,c=R.clear(R.move(P,K,W));o.data.vertices.foreach_set('co',Q.ravel());o.data.update();N1=np.zeros(n*3);o.data.vertices.foreach_get('normal',N1);N1=N1.reshape(-1,3)
dP,dN=np.zeros((n,3)),np.zeros((n,3));at,u,rp=R.pole;out=dict(n=n)
for sd in(-1,1):   # seen from the wrist, as if the hand itself had not turned
    J,RH,wr=R.M[(sd,'h')];hw=W[:,[j for j in fe if K[j][0]==sd]].sum(1)+W[:,hj[sd]];k=np.clip((hw-.80)/.18,0,1)*(P[:,0]*sd>0)*((pt==0)|nail);dP+=((Q-wr)@RH+J-P)*k[:,None];dN+=(N1@RH-N0)*k[:,None]
    a=at+u*((wr-at)@u);t=.0
    m=np.mean([R.M[(sd,f,0)][2] for f in range(1,5)],0);a=at+u*((m-at)@u);out['mid%d'%(sd>0)]=(a-wr)@RH;out['up%d'%(sd>0)]=u@RH;out['RH%d'%(sd>0)]=RH;out['wr%d'%(sd>0)]=wr
np.savez('game/orcman_grip.npz',dP=dP,dN=dN,at=at,u=u,rp=rp,**out);print('>> moved',int((abs(dP).max(1)>1e-4).sum()),'most',np.linalg.norm(dP,axis=1).max().round(4),'pushed out of the wood',c)
