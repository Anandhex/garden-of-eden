"""the clan's standard as a thing to hold in the game: the pole, the yoke, its lashings and the torn cloth of banner.py, light, with one picture for all of it. Holes and frayed edges are cut out of the picture. Its middle is the foot of the pole, up along the pole, ahead where the cloth faces. b.sh standard.py"""
import os,sys,json,gzip
HERE=os.path.dirname(os.path.abspath(__file__))+'/';UN=os.environ.get('EDEN_UNITY',HERE+'../..')+'/'
s=open(HERE+'stand.py').read();sys.argv[-1]='orc,re';exec(s[:s.index("# ---- he stands")]);sys.argv[-1]='x'
SZ=.79;RP=.0205/SZ;top,foot=np.array([-.215,-.300,2.60]),np.array([-.085,-.530,0.])/SZ;ax=un(top-np.array([-.085,-.530,0.]))
TB=[]
def tubes(name,L,m,ns=6,cap=True):TB.append((name,[tuple(np.asarray(q,float) for q in c) for c in L]))
def curves(*a,**k):pass
exec(open(HERE+'banner.py').read());rs=np.random.RandomState(9)
K=SZ*1.0555/1.014   # from the banner as it was made to the game's grown man, whose hands and tools the game makes larger for an orc by itself
s_=un(np.cross(u_,[0,1,0]));FR=un(np.cross(s_,u_));FR=FR if FR[1]<0 else -FR;RT=np.cross(u_,FR);RT=RT if RT[0]<0 else -RT   # the bearer's own right is at -x
loc=lambda P:((np.asarray(P)-foot)@np.stack([RT,u_,FR],1))*K
S=1024;W_=.74;P_=(np.array([.755,.865]),np.array([.88,.935]),np.array([.95,.995]))   # where the wood, the rope and the iron lie in the picture
pos,uv,sw,F=[],[],[],[]
# ---- the cloth
cn,rn=44,60;ci,ri=np.linspace(0,kx-1,cn).round().astype(int),np.linspace(0,ky-1,rn).round().astype(int);C0=loc(G)
def soft(A,n):
    for _ in range(n):A=(A+np.roll(A,1,0)*(np.arange(ky)>0)[:,None,None]+A*(np.arange(ky)==0)[:,None,None]+np.roll(A,-1,0)*(np.arange(ky)<ky-1)[:,None,None]+A*(np.arange(ky)==ky-1)[:,None,None])/3
    return A
C1=soft(C0,4);g=C1[ri][:,ci];mk=keep.astype(float);n0=0
grow=np.zeros((ky+1,kx+1));grow[1:,1:]=mk.cumsum(0).cumsum(1);b=len(g.reshape(-1,3));free=np.clip(ss(.10,.75,Vv)*(1-on_pole)+.10*ss(.3,.9,Vv),0,1)
pos.append(g.reshape(-1,3));uv.append(np.stack([.01+(U+1)/2*(W_-.02),.99-Vv*.98],-1)[ri][:,ci].reshape(-1,2));sw.append(free[ri][:,ci].ravel())
for i in range(rn-1):
    for j in range(cn-1):
        a,b_,c,d=ri[i],ri[i+1]+1,ci[j],ci[j+1]+1
        if grow[b_,d]-grow[a,d]-grow[b_,c]+grow[a,c]>0:q=i*cn+j;F+=[(q,q+1,q+cn+1),(q,q+cn+1,q+cn)]
n0=len(pos[0])
# ---- what is round
def tube(P,r,up,ns,cols,vv):
    global n0
    P=np.asarray(P);d=np.gradient(P,axis=0);d/=np.linalg.norm(d,axis=1)[:,None]+1e-9;up=up-(up*d).sum(1)[:,None]*d;up/=np.linalg.norm(up,axis=1)[:,None]+1e-9;e=np.cross(d,up);a=np.arange(ns+1)/ns*2*math.pi;m=len(P)
    X=P[:,None]+(e[:,None]*np.cos(a)[None,:,None]+up[:,None]*np.sin(a)[None,:,None])*r[:,None,None];pos.append(loc(X.reshape(-1,3)));uv.append(np.stack([np.tile(cols[0]+(cols[1]-cols[0])*np.arange(ns+1)/ns,(m,1)),np.tile(np.asarray(vv)[:,None],(1,ns+1))],-1).reshape(-1,2));sw.append(np.zeros(m*(ns+1)))
    for i in range(m-1):
        for j in range(ns):q=n0+i*(ns+1)+j;F.extend([(q,q+1,q+ns+2),(q,q+ns+2,q+ns+1)])
    n0+=m*(ns+1)
for nm,L in TB:
    for c in L:
        P,r,_,up=c;k=len(P)
        if nm=='pole':i=np.unique(np.linspace(0,k-1,26).round().astype(int));tube(P[i],r[i],up[i],10,P_[0],i/(k-1))
        elif nm=='yoke':i=np.unique(np.linspace(0,k-1,11).round().astype(int));tube(P[i],r[i],up[i],8,P_[0],.45+.35*i/(k-1))
        elif nm=='lashing':i=np.linspace(0,k-1,14).round().astype(int);tube(P[i],r[i],up[i],4,P_[1],i/(k-1)*.35)
        elif nm=='lace':i=np.linspace(0,k-1,8).round().astype(int);tube(P[i],r[i],up[i],3,P_[1],.4+i/(k-1)*.2)
        else:tube(P,r,up,10,P_[2],np.linspace(.1,.9,k))
P=np.concatenate(pos);Q=np.concatenate(uv);W=np.concatenate(sw);F=np.array(F)
fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);N=np.zeros_like(P);[np.add.at(N,F[:,i],fn) for i in range(3)]
# round things face away from their own middle, the cloth ahead; seams share their direction
nc=rn*cn;fl=N[:nc,2].mean()<0
if fl:N[:nc]*=-1
o=nc
for nm,L in TB:
    pass
key={}
for i,p in enumerate(np.round(P[nc:],5).tolist()):key.setdefault(tuple(p),[]).append(i+nc)
for v in key.values():
    if len(v)>1:N[v]=N[v].sum(0)
N/=np.linalg.norm(N,axis=1)[:,None]+1e-12
used=np.zeros(len(P),bool);used[F.ravel()]=1;ren=np.cumsum(used)-1;P,Q,W,N,F=P[used],Q[used],W[used],N[used],ren[F]
# ---- the picture: rgb colour and cut-out or pressed shade; bumps, metal, roughness
def noise(h,w,fy,fx,seed):
    r=np.random.RandomState(seed);y=np.linspace(0,fy,h,endpoint=False);x=np.linspace(0,fx,w,endpoint=False);g=r.rand(int(fy)+2,int(fx)+2);i,j=y.astype(int),x.astype(int);u,v=y-i,x-j;u=(u*u*(3-2*u))[:,None];v=(v*v*(3-2*v))[None];return (g[i][:,j]*(1-v)+g[i][:,j+1]*v)*(1-u)+(g[i+1][:,j]*(1-v)+g[i+1][:,j+1]*v)*u
im=np.zeros((S,S,4));nm_=np.zeros((S,S,4));nm_[...,:2]=.5;nm_[...,3]=.8;H=np.zeros((S,S));T=lambda y,x:(np.clip(y,0,ky-1).astype(int),np.clip(x,0,kx-1).astype(int))
yy,xx=np.mgrid[0:S,0:S];u=(xx+.5)/S;v=(yy+.5)/S;cx,cy_=((u-.01)/(W_-.02)*(kx-1)),((.99-v)/.98*(ky-1));inn=(u<W_)&(cx>=0)&(cx<=kx-1)&(cy_>=0)&(cy_<=ky-1);i,j=T(cy_,cx);cl=np.clip(.68*Cc,0,1);al=np.where(inn,keep[i,j],0).astype(float)
# loose threads: fine ends that hang from every torn edge, and a few still across a tear
E_=(al>0)&(np.roll(al,1,0)==0)&inn;ey,ex=np.nonzero(E_)   # rows run upwards, so the free side is the row before
for q in rs.choice(len(ey),min(len(ey),900),False):
    x=float(ex[q]);l=int(rs.uniform(4,26));dx=rs.normal(0,.22)
    for h in range(1,l):
        y_=ey[q]-h;x+=dx+rs.normal(0,.12);xi=int(round(x))
        if 0<=y_<S and 0<=xi<int(W_*S)-2:al[y_,xi]=max(al[y_,xi],1.);E_[y_,xi]=1
thr=(al>0)&~np.where(inn,keep[i,j],False);im[...,:3]=np.where(inn[...,None],cl[i,j],0);im[thr,:3]=np.array(lin('#5a3428'))[None]*.8
fo=np.where(inn,fold[i,j],0);sh=np.clip(1-(fo-fo[inn].mean())/.12*-.0,.6,1);im[...,3]=np.where(al>0,1.,0);H+=np.where(inn,.35*noise(S,S,180,180,1)+.6*noise(S,S,60,60,2),0)
# holes take the colour of the cloth round them, so no dark rim shows from further off
c_=im[...,:3].copy();a_=(al>0).astype(float);A_=a_.copy();c_*=a_[...,None]
for _ in range(24):
    c2=sum(np.roll(c_,d,ax_) for d in(1,-1) for ax_ in(0,1));a2=sum(np.roll(A_,d,ax_) for d in(1,-1) for ax_ in(0,1));m=(A_==0)&(a2>0);c_[m]=c2[m]/a2[m][:,None];A_[m]=1
im[...,:3]=np.where(inn[...,None],c_,0)
L=lambda h:np.array(lin(h))
def strip(c0,c1):return int(c0*S)-6,int(c1*S)+6
def mix2(k,a,b):return a*(1-k[...,None])+b*k[...,None]
x0,x1=strip(*P_[0]);w=x1-x0;h=np.linspace(0,3.3,S)[:,None]*np.ones((1,w));gr=.6*noise(S,w,60,46,3)+.4*noise(S,w,150,80,4);md=noise(S,w,70,8,5);cr=np.clip(1-abs(noise(S,w,16,30,6)-.5)/.022,0,1)*ss(.50,.62,noise(S,w,30,7,7));hand=ss(.82,.95,h)*(1-ss(1.60,1.90,h))
c=mix2(ss(.3,.7,gr),L('#8a6d49'),L('#5d4429'));c=mix2(ss(.45,.7,noise(S,w,40,12,8))*.5,c,L('#4a341f'));c=mix2(hand*.62,c,L('#2c1c10'));c=mix2(cr*.85,c,L('#160d07'));c=mix2((1-ss(.12,.30,h+md*.2))*.7,c,L('#5f5241'))
im[:,x0:x1,:3]=c*.8;im[:,x0:x1,3]=1-.5*cr;H[:,x0:x1]=gr*.9-cr*1.6;nm_[:,x0:x1,3]=.66-hand*.2
x0,x1=strip(*P_[1]);w=x1-x0;yy_,xx_=np.mgrid[0:S,0:w];tw=np.sin((yy_*.55+xx_*.35));c=mix2(ss(-1,1,tw),L('#54452d'),L('#8f7a54'));im[:,x0:x1,:3]=c*(.8+.4*noise(S,w,90,6,9))[...,None];im[:,x0:x1,3]=ss(-1.6,.3,tw);H[:,x0:x1]=tw*1.4;nm_[:,x0:x1,3]=.92
x0,x1=strip(*P_[2]);x1=S;w=x1-x0;r1=ss(.45,.7,noise(S,w,60,6,10));c=mix2(r1,L('#5a5753'),L('#4b2f1d'));im[:,x0:x1,:3]=c;im[:,x0:x1,3]=1;H[:,x0:x1]=noise(S,w,120,12,11);nm_[:,x0:x1,2]=.85*(1-r1);nm_[:,x0:x1,3]=.5+.35*r1
nm_[...,0]=.5-np.clip((np.roll(H,-1,1)-np.roll(H,1,1))*.22,-.45,.45);nm_[...,1]=.5-np.clip((np.roll(H,-1,0)-np.roll(H,1,0))*.22,-.45,.45)
def srgb(c):c=np.clip(c,0,1);return np.where(c<.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def png(name,A):
    g=bpy.data.images.new(name,S,S,alpha=True,is_data=True);g.alpha_mode='CHANNEL_PACKED';g.pixels.foreach_set(np.clip(A,0,1).astype(np.float32).ravel());g.filepath_raw=UN+'Assets/Eden/Resources/Eden/Textures/'+name+'.png';g.file_format='PNG';g.save()
png('standard_c',np.concatenate([srgb(im[...,:3]),im[...,3:]],2));png('standard_n',nm_)
data=bytearray()
def add(a):
    o=len(data);data.extend(a.tobytes());data.extend(b'\0'*(-len(data)%4));return o
n=len(P);big=n>65535;m=dict(name='standard',n=n,i=int(F.size),big=big,skin=False,pos=add(P.astype('<f4')),nor=add(np.c_[np.round(N*127),np.zeros(n)].astype(np.int8)),ch=[dict(k='uv',c=3,o=add(np.c_[Q,np.ones(n)].astype('<f4'))),dict(k='sway',c=2,o=add(np.c_[W,W].astype('<f4')))],idx=add(F.astype('<i4' if big else '<u2')))
h=json.dumps(dict(kind='thing',meshes=[m]),separators=(',',':')).encode();h+=b' '*(-len(h)%4);open(UN+'Assets/Eden/Resources/Eden/Models/standard.bytes','wb').write(gzip.compress(b'\x45\x44\x4e\x31'+len(h).to_bytes(4,'little')+h+bytes(data),9,mtime=0))
print('>> points',n,'triangles',len(F),'cloth',int((W>0).sum()),'high',P.min(0).round(3),P.max(0).round(3),'cloth faces',N[:300].mean(0).round(2))
