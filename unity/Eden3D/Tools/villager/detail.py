"""step 2c: what only shows close by, put into the pictures dot by dot: fine lines, lips, stubble, veins and spots in the skin, the threads of the iris and the
veins of the white, wear and pulled threads in the cloth. usage: python3 detail.py man"""
import os,sys,time,numpy as np
from scipy.spatial import cKDTree as KD
from scipy.ndimage import gaussian_filter as blur,map_coordinates
k=sys.argv[1];O=os.path.dirname(os.path.abspath(__file__))+'/game/';t0=time.time()
AGE=dict(gaffer=1.,granny=1.,man=.42,smith=.6,priest=.6,guard=.45,trader=.4,dwarfman=.8,dwarfwoman=.35,orcman=.55,orcwoman=.3,ogre=.8,troll=.9,hillgiant=1.05,frostgiant=1.05,stonegiant=1.1,elfman=.04,elfwoman=.0,halfman=.3,halfwoman=.12,ghoul=.9,wight=.8,dryad=.0).get(k,.0 if k in('boy','boyb','boyc','lass','lassb','lassc') else .22);KID=k in('boy','boyb','boyc','lass','lassb','lassc')
RAW=O+k+'_raw.npz'
if '--again' not in sys.argv:__import__('shutil').copy(O+k+'_maps.npz',RAW)   # as painted, so that this step can be done over
M=dict(np.load(RAW));C=np.load(O+k+'_corners.npz');D=np.load(O+k+'.npz');S=M['m'].shape[0];P=C['p'].reshape(-1,3,3);U=C['uv'].reshape(-1,3,2)*S;pt=C['part'].reshape(-1,3)[:,0];MAN=bool(D['m']);FINE='fine' in D.files and k!='dyer';e=D['e'];R=float(D['R'])
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
BARE=('elfman','orcman','ogre','frostgiant','stonegiant','goblin','hobgoblin','ghoul','wight','troll')
HIDE=dict(orcman=.7,orcwoman=.7,goblin=.9,hobgoblin=1.,ogre=1.9,troll=2.3,hillgiant=1.5,frostgiant=1.6,stonegiant=2.6,ghoul=1.4,wight=.8,dryad=.3)   # how rough the skin is
SCAR=dict(orcman=0,orcwoman=3,ogre=5,troll=4,hillgiant=6,frostgiant=5,stonegiant=4,dwarfman=3,hobgoblin=4,goblin=2)
VEIN=dict(orcman=.7,ogre=.8,troll=.6,hillgiant=1.,frostgiant=1.,stonegiant=.6,dwarfman=.35,hobgoblin=.4,ghoul=.8)
SILK=('elfman','elfwoman');SEWN=dict(elfman=('#d9b45c',.0125),elfwoman=('#e0bd68',.0135),dwarfwoman=('#c98a3c',.0110),halfman=('#e0d0a0',.0085),halfwoman=('#efe3bd',.0095))   # thread and half width of the embroidered band
rs=np.random.RandomState(sum(ord(c)*(i+3) for i,c in enumerate(k)))
def lay(ts):
    X=[];Q=[];TT=[]
    for t in ts:
        a,b,c=U[t];d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(d)<1e-9:continue
        x0,y0=np.maximum(np.floor(U[t].min(0)).astype(int)-1,0);x1,y1=np.minimum(np.ceil(U[t].max(0)).astype(int)+1,S-1);x,y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));x=x.ravel();y=y.ravel();px,py=x+.5,y+.5
        v=((px-a[0])*(c[1]-a[1])-(py-a[1])*(c[0]-a[0]))/d;w=((b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0]))/d;i=(v>-.02)&(w>-.02)&(v+w<1.02);TT.append(t);X.append(np.c_[y,x][i]);Q.append(P[t][0]+np.outer(v[i],P[t][1]-P[t][0])+np.outer(w[i],P[t][2]-P[t][0]))
    global TI
    TI=np.repeat(TT,[len(q) for q in X]);X=np.concatenate(X);Q=np.concatenate(Q);_,i=np.unique(X[:,0]*S+X[:,1],return_index=True);TI=TI[i];return X[i],Q[i]
col=M['col'].astype(np.float32);nor=M['nor'].astype(np.float32);mr=M['mr'].astype(np.float32)
# numbers that hang together in space, the same on both sides of a seam
G=rs.rand(64,64,64).astype(np.float32)
def noise(p,cell):return map_coordinates(G,(p/cell).T%64,order=1,mode='grid-wrap')*2-1
def press(y,x,h,k_=1.):
    """h: how high each dot stands, in metres; what it leans by goes into the bumps"""
    H=np.zeros((S,S),np.float32);W=np.zeros((S,S),np.float32);H[y,x]=h;W[y,x]=1;Pz=np.zeros((S,S,3),np.float32);Pz[y,x]=Qq
    for ax,i in((1,0),(0,1)):
        a=np.roll(H,-1,ax)[y,x];b=np.roll(H,1,ax)[y,x];ok=(np.roll(W,-1,ax)[y,x]>0)&(np.roll(W,1,ax)[y,x]>0);d=np.linalg.norm(np.roll(Pz,-1,ax)[y,x]-np.roll(Pz,1,ax)[y,x],axis=1);g=np.where(ok&(d>1e-5)&(d<.012),(a-b)/np.maximum(d,1e-4),0);nor[y,x,i]=np.clip(nor[y,x,i]-.5*k_*np.clip(g,-.9,.9),.05,.95)
def spot(p,c,r):return np.exp(-(np.linalg.norm(p-c,axis=1)/r)**2)
lin=lambda h:np.array([((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in(1,3,5)])
# ---- skin
Xs,Qq=lay(np.nonzero(pt==0)[0]);y,x=Xs.T;d_,j=KD(D['a1']).query(Qq,4,workers=4);w=1/(d_+4e-4);c=(D['c1'][j]*w[...,None]).sum(1)/w.sum(1)[:,None];cx,cy,cz=c.T;ax=abs(cx);head=ss(1.30,1.34,cz);face=head*ss(.02,-.04,cy)
a=col[y,x];lit=a.sum(1)>.02;own=np.median(a[lit&(head>.5)],0)
low=(head>.3)&(cz<1.357)&(a.mean(1)<.80*own.mean());a[low]=own;lit=lit|low;print('patches cleared',int(low.sum()))   # chin and neck: places the painting missed
q=Qq*np.array([1,1,1]);n1=noise(q,.011);n2=noise(q+3.1,.0042);n3=noise(q+7.7,.0016);n4=noise(q+1.3,.030)
f=1+(.060*n4+.066*n1+.055*n2+.040*n3)[:,None]*np.array([.50,1.,1.08]);a=a*f
# blood near the surface: cheeks, nose, ears, knuckles; a cooler shade beneath the eyes and where the beard grows
red=np.clip(face*(1.0*np.exp(-(((ax-.062)/.026)**2+((cz-1.415)/.020)**2))+.9*np.exp(-((ax/.020)**2+((cz-1.415)/.016)**2))*(cy<-.13)),0,1)*(.6+.5*n2+.4*n1)
a=a*(1+np.clip(red,0,1)[:,None]*np.array([.04,-.09,-.08])*(1 if not KID else 1.3))
el=np.c_[ax,cy,cz]-np.array([.0473,-.0785,1.4633]);er=np.linalg.norm(el[:,[0,2]],axis=1)/.0384;ang=np.arctan2(el[:,2],el[:,0])
bag=face*np.exp(-((er-1.02)/.13)**2)*ss(.1,.8,-np.sin(ang));a=a*(1-(.16+.18*AGE)*bag[:,None]*np.array([.75,1,.80]))
# small veins in cheek and nose: thin lines where a noise crosses its middle
v=np.exp(-(noise(q*[1,1,1.6]+5,.0052)/.05)**2)*np.clip(red,0,1);a=a*(1-(.05+.12*AGE)*v[:,None]*np.array([.2,1,.9]))
# who works outdoors is browned and reddened where the sun stands: brow, bridge, cheekbones, the backs of the hands; pale in the folds
SUN=dict(man=.7,smith=.45,trader=.75,guard=.9,priest=.25,gaffer=.8,granny=.6,girl=.35,maid=.35,dwarfman=.7,dwarfwoman=.4,halfman=.6,halfwoman=.4,orcman=.5,orcwoman=.4).get(k,.0 if k.startswith('elf') else .2)
top_=np.clip(face*(np.exp(-((cz-1.535)/.030)**2)*.8+np.exp(-((ax/.016)**2+((cz-1.440)/.026)**2))+np.exp(-(((ax-.060)/.024)**2+((cz-1.432)/.014)**2))),0,1)+.6*ss(.27,.31,ax)*(cz<1.0);tan_=SUN*np.clip(top_,0,1)*(.75+.5*n1+.3*n4)
a=a*(1-tan_[:,None]*np.array([.05,.19,.25]))
# spots of sun, and a mole or two
sp=np.zeros(len(a));face_i=np.nonzero(face>.9)[0]
for i in rs.choice(face_i,int((16 if MAN else 6)+50*AGE*(1 if MAN else .7))):sp=np.maximum(sp,spot(Qq,Qq[i],rs.uniform(.0005,.0013))*rs.uniform(.12,.40))
for i in rs.choice(face_i[(ax[face_i]>.030)&(ax[face_i]<.075)],1 if KID or not MAN else 2):s_=spot(Qq,Qq[i],rs.uniform(.0009,.0014))**.6*.8;sp=sp if FINE else np.maximum(sp,s_)   # where many people share one skin, each has moles of their own (otherfaces.py)
a=a*(1-sp[:,None]*np.array([.45,.62,.66]))
h=np.zeros(len(a))
def line(d,wd):return np.exp(-(d/wd)**2)
wob=.0035*n4+.0010*n1
# lines: brow, corners of the eyes, under them, from the nose past the mouth, neck
for i,zz in enumerate((1.528,1.545,1.562,1.579)):h-=line(cz-(zz+.006*np.cos(cx*34+i)+wob*1.4),.0013)*(.00020+.00042*AGE)*face*(1-ss(.045,.075,ax))*(.55+.45*noise(q+i*9,.016))*(.35 if KID else 1)
for i in range(5):
    t=-.50+.26*i;h-=line(((ang-t-.10*n4)*er*.0384),.0010)*ss(1.02,1.18,er)*(1-ss(1.22,1.45,er))*(.00005+.00046*AGE)*face*(0 if KID else 1)
for i,rr in enumerate((1.02,1.09)):h-=line((er-rr-.05*np.sin(ang*2+i)-.03*n1)*.0384,.0012)*ss(.25,.8,-np.sin(ang))*(.00005+.00022*AGE)*face*(.5 if KID else 1)
nl=np.interp(cz,[1.350,1.375,1.400,1.424],[.049,.047,.038,.024]);fold=(.55 if FINE else 1)*line(ax-nl,.0044 if FINE else .0030)*ss(1.345,1.375,cz)*(1-ss(1.415,1.428,cz))*face;h-=fold*(.00022+.00090*AGE)*(0 if KID else 1);a=a*(1-.10*fold[:,None]*(.4+AGE))
for zz in(1.262,1.283,1.302):h-=line(cz-(zz+.010*ax+wob*1.6),.0014)*(.00022+.0003*AGE)*(cy<.0)*(ax<.07)
# lips: small upright furrows, drier and paler toward the edge
q_=np.clip(ax/.0315,0,1);mz=1.3762+2.5*cx**2;top=mz+.0165*(1-q_**2.4);bot=mz-.0150*(1-q_**2.2);lip=ss(-.0004,.0016,top-cz)*ss(-.0004,.0016,cz-bot)*(ax<.032)*(cy<-.10)
fur=noise(np.c_[Qq[:,0]/.00085,Qq[:,1]*0+2,Qq[:,2]/.007],1.)+.6*noise(np.c_[Qq[:,0]/.0017,Qq[:,1]*0+9,Qq[:,2]/.010],1.);h+=lip*.00013*fur;a=a*(1+lip*(.13*fur+.10*n2))[:,None]
a=a*(1-lip*line(cz-mz,.0022)*.35)[:,None]
# goose-skin and pores as big as these dots can show
h+=(.000060*n3+.000085*n2+.00011*n1*(.4+AGE))*(1-lip)*(1 if not KID else .4);pore=np.clip(n3-.45,0,1)*face*np.exp(-(((ax-.03)/.035)**2+((cz-1.425)/.035)**2))*(0 if KID else 1);h-=.00016*pore;a=a*(1-.30*pore)[:,None]
# the shadow of a beard, and short hairs that did not make it into one
if MAN and not KID:
    bz=(1-ss(1.392,1.418,cz-.30*np.clip(ax-.03,0,.04)-.45*np.maximum(ax-.07,0)))*ss(1.285,1.325,cz)*(1-ss(-.02,-.005,cy))*(1-lip)*face
    bz=bz*(0 if k in BARE else 1);dot=ss(.42,.62,noise(q+11,.00060))*ss(-.3,.3,n2+.4)*ss(.25,.9,bz);a=a*(1-bz[:,None]*(.10*np.array([1.,.7,.5])+.24*dot[:,None]*np.array([.9,1,1])))
# rough hides, old scars, veins under the skin
if k in HIDE:
    g_=HIDE[k];q2=np.clip(1-abs(noise(q+21,.0075))*3.2,0,1);h+=g_*(.00011*n2+.00010*n1-.00022*q2*(1-lip)+.00007*n3);a=a*(1+g_*(.055*n4+.045*noise(q+33,.055)+.030*n1-.060*q2))[:,None]
    if k=='goblin':   # uneven green: yellower here, darker there
        m1=ss(-.1,.6,noise(q+71,.030)+.4*n2)[:,None];m2=ss(.0,.7,noise(q+77,.018)+.5*n4)[:,None];a=a*(1-.55*m1)+a*np.array([1.30,1.08,.72])*.55*m1;a=a*(1-.50*m2)+a*np.array([.62,.72,.66])*.50*m2
    for i in range(dict(goblin=46,ogre=26,troll=34,hobgoblin=8).get(k,0)):   # warts, each a small dome with a paler top
        p0=Qq[rs.randint(len(Qq))];
        if i%2:pw=np.nonzero(face>.8)[0];p0=Qq[rs.choice(pw)]
        r_=rs.uniform(.0014,.0034);d_=np.linalg.norm(Qq-p0,axis=1)/r_;w_=np.clip(1-d_**2,0,1);h+=r_*.42*w_*(1+.25*n3);a=a*(1+.22*w_[:,None]*np.array([1.2,.8,.6]))*(1-.22*np.exp(-((d_-1.12)/.18)**2))[:,None]
    if k=='ogre':fo_=np.clip(1-abs(noise(q*[.6,.6,1.8]+61,.034))*7,0,1)*ss(-.3,.3,n4);h-=.0008*fo_;a=a*(1-.18*fo_)[:,None]   # deep folds
    if k=='troll':   # a hide cracked like dry mud, and moss where rain stays: on the back, the shoulders and the crown
        cr=np.clip(1-abs(noise(q*[1,1,.7]+41,.019))*10,0,1)*ss(-.3,.3,n4);h-=.0009*cr;a=a*(1-.42*cr)[:,None];wet=np.clip(ss(1.06,1.24,cz)*(1-.75*face)*(.45+.55*ss(-.04,.05,cy))+.40*ss(.15,.20,ax)*ss(.95,1.15,cz)+.18,0,1);mo=ss(.05,.45,noise(q+81,.036)+.5*noise(q+83,.011)-.55+.85*wet);mc=np.array(lin('#46512a'))*(1+.35*n3+.25*n2)[:,None];a=a*(1-.80*mo[:,None])+mc*.80*mo[:,None];h+=.00055*mo*(1+.7*n3)
    if k=='ghoul':   # rotting: grey, with dark sunken places and raw ones
        a=a*.55+a.mean(1,keepdims=True)*np.array([1.02,1.0,.90])*.45;r1=ss(-.05,.55,noise(q+91,.026)+.5*n2)[:,None];r2=ss(.42,1.0,noise(q+97,.031)+.35*n1+.25*n2)[:,None];a=a*(1-.55*r1)+a*np.array([.50,.46,.40])*.55*r1;a=a*(1-.85*r2)+np.array(lin('#44261f'))*(1+.4*n3)[:,None]*.85*r2;h-=.0007*r1[:,0]+.0009*r2[:,0]*(1+.6*n3)
    if k=='wight':   # dry and drawn, with dark veins and a bloom of frost
        a=a*.6+a.mean(1,keepdims=True)*np.array([.94,1.0,1.06])*.4;ve=np.exp(-(noise(q*[1,1,.5]+51,.015)/.075)**2)*ss(-.2,.35,noise(q+57,.032));a=a*(1-.42*ve[:,None]*np.array([1.,.8,.55]));h+=.0003*ve;fr=ss(.35,.9,noise(q+93,.022)+.5*n3)[:,None];a=a*(1-.35*fr)+np.array(lin('#c4ced4'))*.35*fr
    if k=='dryad':   # bark that grows up the arms, over the shoulders and at the edge of the face
        w_=np.clip(ss(.17,.24,ax)+.8*ss(1.20,1.27,cz)*(1-ss(1.29,1.33,cz))+face*ss(.066,.090,ax)*.9+(1-ss(.45,.75,cz)),0,1);bk=ss(.0,.35,noise(q*[1,1,.45]+99,.024)+1.15*w_-.75);gv=np.clip(1-abs(noise(q*[1.6,1.6,.28]+95,.0075))*2.6,0,1);bc=np.array(lin('#5a4a30'))*(1.15+.3*n2-.75*gv)[:,None];a=a*(1-.88*bk[:,None])+bc*.88*bk[:,None];h+=bk*(.0008-.0013*gv)
    if k=='stonegiant':cr=np.clip(1-abs(noise(q*[1,1,.7]+41,.021))*11,0,1)*ss(-.2,.3,n4);h-=.0009*cr;a=a*(1-.40*cr[:,None])
if k in VEIN:
    arm_=ss(.17,.22,ax)*ss(.85,.88,cz)+.7*face*ss(1.50,1.53,cz)+.6*ss(1.25,1.27,cz)*(1-ss(1.31,1.33,cz));ve=np.exp(-(noise(q*[1,1,.42]+51,.017)/.10)**2)*ss(-.25,.25,noise(q+57,.030))*np.clip(arm_,0,1);h+=VEIN[k]*.00085*ve;a=a*(1-VEIN[k]*ve[:,None]*np.array([.16,.05,.02]))
for i in range(SCAR.get(k,0)):
    pool=np.nonzero((face>.8)&(cz>1.33) if i%2==0 else (ax>.17)&(cz>.90))[0]
    if len(pool)<50:continue
    p0=Qq[rs.choice(pool)];nb_=np.argsort(((Qq[pool]-p0)**2).sum(1))[:300];ax3=np.linalg.svd(Qq[pool][nb_]-Qq[pool][nb_].mean(0),full_matrices=False)[2];w=rs.uniform(0,6.3);dv=ax3[0]*np.cos(w)+ax3[1]*np.sin(w);ln_=rs.uniform(.016,.036) if i%2==0 else rs.uniform(.03,.07);r_=Qq-p0;t_=r_@dv;of=np.linalg.norm(r_-np.outer(t_,dv)-0,axis=1);s_=np.clip(1-(t_/ln_)**4,0,1)*(of<.02);sd_=(r_@np.cross(dv,ax3[2]))-.0035*np.sin(t_/ln_*2.2);wd=.0014*(1+.5*n2)
    core=s_*np.exp(-(sd_/wd)**2);rim_=s_*np.exp(-((abs(sd_)-2.1*wd)/wd)**2);h+=.00055*core-.00045*rim_;pale=own*np.array([1.22,1.05,1.0]);a=a*(1-.60*core[:,None])+pale*.60*core[:,None];a=a*(1-.20*rim_[:,None])
col[y,x]=np.where(lit[:,None],np.clip(a,.002,1),col[y,x])
if FINE:   # a line no wider than one dot of the picture would be a row of beads: it is drawn as softly as the dots can show
    Hh=np.zeros((S,S),np.float32);Hw=Hh.copy();Hh[y,x]=h;Hw[y,x]=1;h=(blur(Hh,1.5)/np.maximum(blur(Hw,1.5),1e-3))[y,x]
press(y,x,h)
rgh=.53+.075*n2+.075*n1+.04*n3-.10*face*np.exp(-((ax/.028)**2))*(cz>1.40)+.05*AGE*face-.12*lip;mr[y,x,1]=np.clip(rgh,.32,.74);mr[y,x,0]=0
print('skin',len(y),round(time.time()-t0,1))
# ---- eyes: threads of the iris, a dark ring, veins that creep in from the corners, a wet pink corner
Xe,Qq=lay(np.nonzero(pt==4)[0]);y,x=Xe.T;sd=np.sign(Qq[:,0]);v=(np.c_[abs(Qq[:,0]),Qq[:,1:]]-e)/R;v/=np.linalg.norm(v,axis=1)[:,None]
a=col[y,x];r=np.arccos(np.clip(-v[:,1],-1,1))/.485;th=np.arctan2(v[:,2],v[:,0])+sd*.7;lum=a.mean(1)
ir=(r<1.0)&(r>.36);mid=np.median(a[ir&(r>.5)&(r<.8)],0) if (ir&(r>.5)&(r<.8)).any() else a.mean(0)
n=lambda f_,s_:sum(rs.uniform(.4,1)*np.sin(th*kk+rs.uniform(0,6)+2*np.sin(r*3+kk)) for kk in rs.randint(f_*.6,f_*1.5,5))/s_
fib=.55*n(34,3)+.45*n(70,3);coll=np.exp(-((r-.50-.03*n(12,3))/.055)**2)
I=mid*(1.15+.55*fib[:,None]*ss(.36,.5,r)[:,None]+.55*coll[:,None]*np.array([1.25,1.0,.7]));I*=(1-.80*ss(.80,1.0,r))[:,None];I*=(1-.45*ss(.1,.8,v[:,2]/.5))[:,None];I=np.where((r<.36+.012*n(9,3))[:,None],.004,I)
W=np.array(lin('#d9cdc2'))*(1+.03*noise(Qq,.002))[:,None];side=ss(.9,2.1,r);W=W*(1-side[:,None]*np.array([.10,.24,.24]))
vein=np.exp(-(noise(np.c_[v[:,0]*2.0,v[:,2]*7,sd*3+v[:,1]],.55)/.045)**2)*ss(1.15,1.9,r)*(.5+.5*noise(Qq,.0015));W=W*(1-np.clip(vein,0,1)[:,None]*np.array([.10,.52,.50]));cor=ss(.72,.92,-v[:,0]);W=W*(1-cor[:,None])+cor[:,None]*lin('#b5736a')
t=ss(.965,1.06,r)[:,None];col[y,x]=np.clip(I*(1-t)+W*t,.002,1);nor[y,x]=(.5,.5,1);print('eyes',len(y),round(time.time()-t0,1))
# ---- eyebrows: their hairs are finer than the painting can catch, so each takes the colour of those it did
tb=np.nonzero((pt==5)&(P[...,2].mean(1)>e[2]+R*1.12))[0]
if len(tb):Xb,Qq=lay(tb);y,x=Xb.T;c=col[y,x];l_=c.mean(1)
if len(tb) and (l_>.004).any():   # (painted brows leave only a stray lash here)
    good=l_>.45*np.percentile(l_[l_>.004],80);col[y,x]=np.clip(np.median(c[good],0)*((1+.22*noise(Qq,.0011)) if not FINE or np.median(l_[good])<.14 else .74*np.clip(1+.75*noise(Qq,.0008),.3,1.5))[:,None],.002,1);nor[y,x]=(.5,.5,1);mr[y,x]=(0,.62);AB=M['ao'].astype(np.float32);AB[y,x]=np.maximum(AB[y,x],.8);M['ao']=AB.astype(np.float16);print('eyebrows',int((~good).sum()),'of',len(y),'dots filled')
# ---- cloth and leather: uneven dye, rubbed where it stands out, darker in the folds, a pulled thread here and there
Xc,Qq=lay(np.nonzero(pt==1)[0]);y,x=Xc.T;a=col[y,x];met=mr[y,x,0]>.4;n1=noise(Qq,.028);n2=noise(Qq+5,.0075);n3=noise(Qq+2,.0030);n4=noise(Qq+8,.085)
A=M['ao'].astype(np.float32);L=blur(A,7);N_=blur(M['m'].astype(np.float32),7)+1e-3;out=np.clip((A-L/N_)[y,x]*6,-1,1);out=ss(.0,.5,out)
A[y,x]=.42+.58*A[y,x];M['ao']=A.astype(np.float16)   # where a rim or a strap sinks into the cloth it is shaded, never black
f=1+.06*n4+.055*n1+.045*n2+.05*n3;f+=.16*out*np.clip(.5+n2,0,1);f-=.13*np.clip(n1+n4-.55,0,1)
slub=ss(.80,.92,noise(np.c_[Qq[:,0]/.030,Qq[:,1]/.030,Qq[:,2]/.0016],1.))+ss(.84,.94,noise(np.c_[Qq[:,0]/.0016,Qq[:,1]/.030,Qq[:,2]/.034]+4,1.));f+=.10*slub
a2=a*f[:,None];g=a2.mean(1,keepdims=True);a2=a2+(g-a2)*(.12*out+.08*np.clip(n4,0,1))[:,None];col[y,x]=np.where(met[:,None],a,np.clip(a2,0,1));press(y,x,np.where(met,0,.00016*slub+.00016*n3+.0003*n2));mr[y,x,1]=np.where(met,mr[y,x,1],np.clip(mr[y,x,1]+.08*n2-.05*out,.3,.98))
# ---- hand work: linen and wool, stitches along the edges, a scroll cut into steel or pressed into leather
a=col[y,x];hi=a.max(1);lo=a.min(1);linen=(blur(M['m']*col.min(2),9)/(blur(M['m'].astype(np.float32),9)+1e-3))[y,x]>.24;eng=C['eng'].reshape(-1,3)[:,0] if 'eng' in C.files else np.zeros(len(pt),int);en=eng[TI]
mr[y,x,1]=np.where(met|(mr[y,x,1]<.66),mr[y,x,1],np.where(linen,np.minimum(mr[y,x,1],.78),np.maximum(mr[y,x,1],.88)))
if k in SILK:mr[y,x,1]=np.where(met|(mr[y,x,1]<.66),mr[y,x,1],.60)
ct=np.nonzero(pt==1)[0];_,vi=np.unique(np.round(P[ct].reshape(-1,3)*20000).astype(int),axis=0,return_inverse=True);vi=vi.reshape(-1,3);V_=np.zeros((vi.max()+1,3));V_[vi.ravel()]=P[ct].reshape(-1,3)
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
E_=np.concatenate([vi[:,[0,1]],vi[:,[1,2]],vi[:,[2,0]]]);comp=connected_components(coo_matrix((np.ones(len(E_)),E_.T),(len(V_),)*2),False)[1];tc=np.full(len(pt),-1);tc[ct]=comp[vi[:,0]];dc=tc[TI]
u_,n_=np.unique(np.sort(E_,1),axis=0,return_counts=True);rim=u_[n_==1];nb={}
for i,j in rim:nb.setdefault(i,[]).append(j);nb.setdefault(j,[]).append(i)
def scroll(u,v,hw):
    """a winding stem with a curl in each bend, between two lines; 1 in the cut"""
    pr=4.4*hw;s_=u/pr;i=np.floor(2*s_);sg=1-2*(i%2);x_=u-(i+.5)*pr/2;v_=v*sg;cut=np.exp(-((v_-.70*hw*np.cos(x_/pr*2*np.pi))/(.11*hw))**2);r=np.hypot(x_,v_+.08*hw);t=np.arctan2(v_+.08*hw,x_);w=(r/(.34*hw)-t/(2*np.pi))%1
    cur=np.exp(-((w-.5)/.24)**2)*(1-ss(.50*hw,.60*hw,r));cut=np.maximum(cut,cur);cut=np.maximum(cut*(abs(v)<.86*hw),np.exp(-((abs(v)-hw)/(.075*hw))**2));return np.where(abs(v)<1.12*hw,cut,0)
# what they wear shows how they live: the poor in patched cloth, grime at hem and cuff, the rich in clean
POOR=dict(smith=2,gaffer=4,granny=3,boy=3,boyb=3,boyc=2,lass=2,lassb=2,lassc=3,man=1,maid=1,halfman=2,orcman=3,orcwoman=2,goblin=4,ogre=3,troll=3).get(k,0);DIRT=dict(priest=.25,trader=.3,elfman=.0,elfwoman=.0,girl=.5,guard=.6).get(k,.45+.12*POOR)
hide_=(mr[y,x,1]<.66)&~met;low_=(1-ss(.10,.75,Qq[:,2]-P[...,2].min()))
gr=np.clip(DIRT*(low_*(.55+.6*n1+.4*n4)+.35*np.clip(n4+.5*n1-.35,0,1)),0,.7)*~met;a=a*(1-gr[:,None])+a.mean(1,keepdims=True)*lin('#8a7355')/lin('#8a7355').mean()*.72*gr[:,None]
patch=np.zeros(len(y))
for i in range(POOR):
    pool=np.nonzero(~met&~hide_&(en==0)&(abs(Qq[:,0])<.24)&(Qq[:,1]<.02)&((abs(Qq[:,0])>.07)|(Qq[:,2]>.97)))[0] if i%3<2 else np.nonzero(~met&~hide_&(en==0)&((abs(Qq[:,0])>.07)|(Qq[:,2]>.97)))[0]
    if len(pool)<4000:break
    p0=Qq[rs.choice(pool)];r_=Qq-p0;near_=np.linalg.norm(r_,axis=1)<.012;near_&=~met&~hide_
    if near_.sum()<60:continue
    ax3=np.linalg.svd(Qq[near_][:4000]-Qq[near_][:4000].mean(0),full_matrices=False)[2];t_=rs.uniform(-.35,.35);u=r_@(ax3[0]*np.cos(t_)+ax3[1]*np.sin(t_));v=r_@(ax3[1]*np.cos(t_)-ax3[0]*np.sin(t_));w_=abs(r_@ax3[2])<.018;hu,hv=rs.uniform(.017,.030),rs.uniform(.015,.024)
    in_=np.minimum(hu-abs(u+.0015*n1),hv-abs(v+.0015*n2));m_=w_&~met&~hide_&(in_>0)&(patch==0)&(dc==np.bincount(dc[near_]-dc.min()).argmax()+dc.min())
    if m_.sum()<200:continue
    tint=lin(('#8f7a58','#6b5a48','#7f8074','#94805f')[rs.randint(4)])*rs.uniform(.75,1.1);g_=a[m_].mean(1,keepdims=True)/max(a[m_].mean(),.01);patch[m_]=1;a[m_]=a[m_]*.35+tint*g_*.65
    s1=m_&(abs(in_-.0036)<.0012);run=np.where(hu-abs(u)<hv-abs(v),v,u);s1&=((run/.0085)%1)<.58;a[s1]=a[s1]*.25+lin('#cbb890')*.6;patch[s1]=1.6;sh_=m_&(in_<.0009);a[sh_]*=.55
if (patch>0).any():print('patches',int((patch>0).sum()),'dots')
worn=np.zeros(len(y))
bad=set(vi[eng[ct]>0].ravel());seen=set();h=np.zeros(len(y));sew=np.zeros(len(y));rows=0
for s0 in nb:
    if s0 in seen or s0 in bad:continue
    ch=[s0];seen.add(s0)
    while True:
        w=[j for j in nb[ch[-1]] if j not in seen]
        if not w:break
        ch.append(w[0]);seen.add(w[0])
    if len(ch)<6:continue
    p=V_[ch];p=np.r_[p,p[:1]] if s0 in nb[ch[-1]] else p;sl=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    if sl[-1]<.16:continue
    sa=np.arange(0,sl[-1],.0008);ps=np.stack([np.interp(sa,sl,p[:,i]) for i in range(3)],1);sm_=lambda z:np.minimum(1,np.linalg.norm(ps[np.minimum(np.arange(len(ps))+z,len(ps)-1)]-ps[np.maximum(np.arange(len(ps))-z,0)],axis=1)/(.0008*(np.minimum(np.arange(len(ps))+z,len(ps)-1)-np.maximum(np.arange(len(ps))-z,0))+1e-9));even=blur(((sm_(14)>.955)&(sm_(40)>.90)).astype(float),14)>.80;e_=np.flatnonzero(np.diff(np.r_[0,even.astype(int),0]));[even.__setitem__(slice(i_,j_),False) for i_,j_ in zip(e_[::2],e_[1::2]) if j_-i_<100];w=np.nonzero((dc==comp[s0])&~met&(en==0))[0]
    if len(w)==0:continue
    d,j=KD(ps).query(Qq[w],distance_upper_bound=.016);o=d<.016;w=w[o];d=d[o];j=j[o];f=(sa[j]/.0078)%1;q=np.exp(-((d-.0088)/.0011)**2)*ss(.0,.12,f)*(1-ss(.58,.72,f))*even[j]*~((abs(ps[j,0])<.08)&(ps[j,1]<0)&(ps[j,2]<.93)&(abs(np.gradient(ps[:,2]))[j]>.00045));sew[w]=np.maximum(sew[w],q)
    if k in SEWN and sl[-1]>.35:   # a winding branch in coloured thread along the hem
        hw=SEWN[k][1];w2=np.nonzero((dc==comp[s0])&~met&(en==0))[0];d2,j2=KD(ps).query(Qq[w2],distance_upper_bound=.013+2.3*hw);o=np.isfinite(d2);w2=w2[o];d2=d2[o];j2=j2[o];em=scroll(sa[j2],d2-.014-1.1*hw,hw)*ss(.5,.9,blur(even.astype(float),20)[j2])*((ps[j2,2]>1.15)|((Qq[w2,2]>ps[j2,2])&(abs(np.gradient(ps[:,2]))[j2]<.00045)));c_=lin(SEWN[k][0])*(.80+.35*noise(Qq[w2],.0016)[:,None]);a[w2]=a[w2]*(1-.88*em[:,None])+c_*.88*em[:,None];h[w2]+=.0005*em
    worn[w]=np.maximum(worn[w],np.exp(-(d/.0032)**2)*even[j]);h[w]+=.00045*q-even[j]*(.00022*np.exp(-((d-.0088)/.0032)**2)+.00025*np.exp(-((d-.0128)/.0012)**2));rows+=1
rub=worn*np.clip(.55+.8*n2+.5*n3,0,1)*~met;a=a*(1+(rub*np.where(hide_,.75,.28))[:,None])+(rub*hide_*.035)[:,None]*np.array([1.2,.9,.6]);h+=np.where(patch>0,.0006*np.minimum(patch,1.5),0)
thr=np.where((a.mean(1)>.30)[:,None],a*np.array([.62,.55,.45]),a*.45+lin('#c9b48a')*.42);col[y,x]=a*(1-.8*sew[:,None])+thr*.8*sew[:,None]
g=np.zeros(len(y));c1=Qq[en==1]
if len(c1):
    i=np.nonzero(en==1)[0];q=c1-[0,(c1[:,1].max()+c1[:,1].min())/2,0];r=np.hypot(q[:,0],q[:,1]);z0=np.percentile(q[:,2],[1,99]);an=np.arctan2(q[:,0],-q[:,1]);n=14;top=q[:,2]-(z0[1]-.100)
    crown=(top>.012);nw=lambda R_,hw:round(2*np.pi*R_/(4.4*hw))*4.4*hw/(2*np.pi)
    g[i]=np.where(crown,scroll(an*nw(.125,.015),top-.036,.015),scroll(an*nw(.165,.011),r-np.median(r[~crown]) if (~crown).any() else r,.011))
arm=(en==2)|(en==3)
for c_ in np.unique(dc[arm]):
    i=np.nonzero((dc==c_)&arm)[0]
    if len(i)<200:continue
    q=Qq[i]-Qq[i].mean(0);ax_=np.linalg.svd(q[::max(1,len(q)//2000)],full_matrices=False)[2];u=q@ax_[0];v=q@ax_[1];hw=np.clip(np.percentile(abs(v),96)*.62,.007,.018);g[i]=scroll(u,v,hw)
if g.any():col[y,x]=col[y,x]*(1-np.where(met,.80,.45)*g)[:,None];mr[y,x,1]=np.clip(mr[y,x,1]+.16*g,0,1);h-=.0008*g
# hammered and scratched steel: shallow dents, fine lines every way, darker where hands and rain have been
if met.any():
    i=np.nonzero(met)[0];p=Qq[i];hue=(hi-lo)[i]<.10*hi[i]+.02;big=(en[i]==1)|arm[i];s2=np.zeros(len(i))
    for j in range(5):
        v3=rs.normal(size=3);v3/=np.linalg.norm(v3);w3=np.cross(v3,[.3,.5,.8]);w3/=np.linalg.norm(w3);s2+=ss(.90,.97,noise(np.c_[p@v3/.0011,p@w3/.022,p@np.cross(v3,w3)/.022]+j*7,1.))
    spot_=ss(.15,.75,noise(p+3,.022)+.6*noise(p+9,.007));col[y[i],x[i]]*=((1-.30*spot_)*(1+.22*s2))[:,None]*np.where(hue[:,None],np.array([1.05,1.0,.92]),1.);mr[y[i],x[i],1]=np.clip(mr[y[i],x[i],1]+.05+.20*spot_+.10*s2,.30,.8);h[i]+=np.where(big,.0010*noise(p,.0105),0)-.00010*s2
press(y,x,h);print('hand work',rows,'rows of stitches,',int((sew>.5).sum()),'dots;',int((g>.5).sum()),'dots cut')
M['col']=col.astype(np.float16);M['nor']=nor.astype(np.float16);M['mr']=mr.astype(np.float16);np.savez(O+k+'_maps.npz',**M);print('cloth',len(y),round(time.time()-t0,1))
