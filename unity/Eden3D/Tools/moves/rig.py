# The people's skeleton, posed by where the hands and feet are to be, and the writing of moves for Unity.
# Unity's directions: x to a person's own right, y up, z ahead. A turn is (pitch, yaw, roll) in degrees: + bends ahead, turns right, leans left.
# A hand is given as (out to its own side, up, ahead) in metres on a grown man standing straight, and goes with the chest when that bends;
# with 'w' in its name (Lw, Rw) it stays where it is in the world; Lg and Rg turn the hand itself, whatever the arm does. A foot is (out, up, ahead, pitch, yaw) from where it stands at rest.
import gzip,json,os,numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); MODELS=HERE+'/../../Assets/Eden/Resources/Eden/Models/'
A=np.array
def qm(q): x,y,z,w=q/np.linalg.norm(q); return A([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def mq(m):
    t=np.trace(m)
    if t>0: s=np.sqrt(t+1)*2; q=A([(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s,s/4])
    else:
        i=int(np.argmax(np.diag(m))); j,k=(i+1)%3,(i+2)%3; s=np.sqrt(max(1e-12,1+m[i,i]-m[j,j]-m[k,k]))*2; q=np.zeros(4); q[i]=s/4; q[j]=(m[j,i]+m[i,j])/s; q[k]=(m[k,i]+m[i,k])/s; q[3]=(m[k,j]-m[j,k])/s
    return q/np.linalg.norm(q)
def E(a):
    p,y,r=np.radians(np.asarray(a,float)); cp,sp,cy,sy,cr,sr=np.cos(p),np.sin(p),np.cos(y),np.sin(y),np.cos(r),np.sin(r)
    return A([[cy,0,sy],[0,1,0],[-sy,0,cy]])@A([[1,0,0],[0,cp,-sp],[0,sp,cp]])@A([[cr,-sr,0],[sr,cr,0],[0,0,1]])
N=lambda v:v/max(1e-9,np.linalg.norm(v))
def load(f): r=gzip.open(MODELS+f).read(); n=int.from_bytes(r[4:8],'little'); return json.loads(r[8:8+n]),r[8+n:]
class Rig:
    def __init__(s,f='person_player.bytes'):
        B=load(f)[0]['bones']; s.n=[b['n'] for b in B]; s.par=[b['par'] for b in B]; s.q=[qm(A(b['q'],float)) for b in B]; s.p=[A(b['p'],float) for b in B]; s.W=[];s.P=[]
        for i,j in enumerate(s.par): s.W.append(s.q[i] if j<0 else s.W[j]@s.q[i]); s.P.append(s.p[i] if j<0 else s.P[j]+s.W[j]@s.p[i])
        s.i={n:k for k,n in enumerate(s.n)}; s.hip=s.P[s.i['Hips']][1]
    def rest(s,n): return s.P[s.i[n]]
    def limb(s,a,b,c,S,T,pole,ahead):
        # two bones from S to T, the joint pushed towards the pole; returns the two turns from rest
        ra,rb,rc=s.rest(a),s.rest(b),s.rest(c); la,lb=np.linalg.norm(rb-ra),np.linalg.norm(rc-rb); d=T-S; L=np.clip(np.linalg.norm(d),abs(la-lb)+.02,(la+lb)*.998); u=N(d); p=N(pole-u*(pole@u)); x=(la*la-lb*lb+L*L)/(2*L); h=np.sqrt(max(0,la*la-x*x)); J=S+u*x+p*h; e=S+u*L
        def F(v,n): n=N(n-v*(v@n)); return np.stack([v,n,np.cross(v,n)],1)
        u0,l0=N(rb-ra),N(rc-rb); n0=np.cross(u0,ahead); n=np.cross(u,-p)
        return F(N(J-S),n)@F(u0,n0).T,F(N(e-J),n)@F(l0,n0).T,e
    def pose(s,k):
        G={}; P={}; R=s.rest
        G['Hips']=E(k['hr']); P['Hips']=R('Hips')+A(k['h'],float); go=lambda n,par:P[par]+G[par]@(R(n)-R(par))
        sp=A(k['sp'],float); hd=A(k['hd'],float)
        P['Spine']=go('Spine','Hips'); G['Spine']=G['Hips']@E(sp*.5); P['Chest']=go('Chest','Spine'); G['Chest']=G['Spine']@E(sp*.5); P['Neck']=go('Neck','Chest'); G['Neck']=G['Chest']@E(hd*.4); P['Head']=go('Head','Neck'); G['Head']=G['Neck']@E(hd*.6)
        for sd,g in(('Left',-1),('Right',1)):
            c=sd[0]; t=A(k[c],float); t=A([t[0]*g,t[1],t[2]]); w=k[c+'w']; sh,ua,la,ha=sd+'Shoulder',sd+'UpperArm',sd+'LowerArm',sd+'Hand'
            T=(1-w)*(P['Chest']+G['Chest']@(t-R('Chest')))+w*t; P[sh]=go(sh,'Chest'); loc=G['Chest'].T@(T-P['Chest'])+R('Chest'); up=np.clip((loc[1]-R(ua)[1]+.05)/.45,0,1); fw=np.clip((loc[2]-.25)/.3,0,1)
            G[sh]=G['Chest']@E((0,-g*fw*14,g*up*24)); P[ua]=go(ua,sh); e=A(k[c+'e'],float); po=G['Chest']@A([e[0]*g,e[1],e[2]])
            U,Lo,_=s.limb(ua,la,ha,P[ua],T,po,A([0,0,1.])); G[ua]=U; r=A(k[c+'r'],float); tw=E((0,0,0)); ax=N(R(ha)-R(la)); a=np.radians(r[2]*g); K=A([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); rot=lambda a:np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
            G[la]=Lo@rot(a*.5); G[ha]=G[la]@rot(a*.5)@E((r[0],r[1]*g,0)); P[la]=go(la,ua); P[ha]=go(ha,la)
            if c+'g' in k:   # the hand is turned as it must be to close round something, and the forearm goes along by half
                g_=E(k[c+'g']); d=Lo.T@g_; tw=np.arctan2(ax@A([d[2,1]-d[1,2],d[0,2]-d[2,0],d[1,0]-d[0,1]]),1+np.trace(d))*2; G[la]=Lo@rot(tw*.5); G[ha]=g_
            f=A(k['f'+c],float); ul,ll,fo='%sUpperLeg'%sd,'%sLowerLeg'%sd,'%sFoot'%sd; P[ul]=go(ul,'Hips'); T=R(fo)+A([f[0]*g,f[1],f[2]]); kn=A(k['k'+c],float); po=A([kn[0]*g,kn[1],kn[2]])
            U,Lo,_=s.limb(ul,ll,fo,P[ul],T,po,A([0,0,-1.])); G[ul]=U; G[ll]=Lo; G[fo]=E((f[3],f[4]*g,0)); P[ll]=go(ll,ul); P[fo]=go(fo,ll)
        out=[]
        for i,n in enumerate(s.n):
            D=G[n] if s.par[i]<0 else G[s.n[s.par[i]]].T@G[n]; out.append(mq(s.q[i]@s.W[i].T@D@s.W[i]))
        s.last=(G,P); return A(out),P['Hips']-R('Hips')
STAND=dict(h=(0,-.012,0),hr=(0,0,0),sp=(0,0,0),hd=(0,0,0),L=(.255,.905,.05),R=(.255,.905,.05),Lw=0.,Rw=0.,Le=(.5,-.2,-1),Re=(.5,-.2,-1),Lr=(0,0,0),Rr=(0,0,0),fL=(.015,0,0,0,8),fR=(.015,0,0,0,8),kL=(.12,0,1),kR=(.12,0,1))
def mix(a,b,f): return {k:(np.asarray(a[k],float)*(1-f)+np.asarray(b[k],float)*f) for k in a}
EASE=dict(s=lambda f:f*f*(3-2*f),a=lambda f:f*f*f,o=lambda f:1-(1-f)**3,l=lambda f:f)
class Clip:
    # keys: (time, pose, how it is come to); 'more' adds to the pose at every moment
    def __init__(s,name,dur,keys=None,loop=True,base=None,more=None,at=None,rig=None): s.rig=rig; s.name,s.dur,s.loop,s.more,s.at=name,dur,loop,more,at; b={**STAND,**(base or {})}; s.keys=[(k[0],{**b,**k[1]},(k[2] if len(k)>2 else 's')) for k in keys or [(0,{})]]
    def pose(s,t):
        if s.at: k={**STAND,**s.at(t/s.dur)}
        else:
            K=s.keys
            if s.loop: K=K+[(K[0][0]+s.dur,K[0][1],K[0][2])]
            if t<=K[0][0]: k=K[0][1] if not s.loop else None
            elif t>=K[-1][0]: k=K[-1][1]
            else: k=None
            if k is None:
                for a,b in zip(K,K[1:]):
                    if a[0]<=t<=b[0]: k=mix(a[1],b[1],EASE[b[2]]((t-a[0])/max(1e-6,b[0]-a[0]))); break
                else: k=K[0][1]
        k=dict(k)
        for n,v in (s.more(t/s.dur*2*np.pi) if s.more else {}).items(): k[n]=np.asarray(k[n],float)+A(v,float)
        return k
def write(clips,rig,path,fps=30):
    data=b''; H=[]
    for c in clips:
        k=max(2,round(c.dur*fps))+1; r=c.rig or rig; Q=np.zeros((k,len(rig.n),4)); O=np.zeros((k,3),np.float32)
        for i in range(k): Q[i],O[i]=r.pose(c.pose(c.dur*i/(k-1)))
        for i in range(1,k): Q[i]*=np.where((Q[i]*Q[i-1]).sum(-1,keepdims=True)<0,-1,1)
        O/=r.hip; a=len(data); data+=np.round(Q*32767).astype('<i2').tobytes(); b=len(data); data+=O.astype('<f4').tobytes(); H.append(dict(n=c.name,dur=round(c.dur,4),k=k,once=not c.loop,q=a,hip=b))
    h=json.dumps(dict(kind='moves',fps=fps,bones=rig.n,clips=H),separators=(',',':')).encode(); h+=b' '*(-len(h)%4)
    open(path,'wb').write(gzip.compress(b'\x45\x44\x4e\x31'+len(h).to_bytes(4,'little')+h+data,9,mtime=0)); print(len(clips),'moves',os.path.getsize(path)//1024,'KB')
