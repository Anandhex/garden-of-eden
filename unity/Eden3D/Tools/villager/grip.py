"""stands a finished, dressed figure in a real pose: both hands closed round a pole, the back bent, the weight on one leg. Every joint is solved from where the hands and feet have to be, finger by finger, until the skin touches the wood"""
from pose import *
from wear import arm_s
FG=((359,285,284),(278,283,282),(277,279,272),(280,274,275),(281,286,276))
un=lambda v:np.asarray(v,float)/(np.linalg.norm(v)+1e-12)
def rotv(a,b):
    """the shortest turn from a to b"""
    return np.array(V(un(a)).rotation_difference(V(un(b))).to_matrix())
def rot(ax,t):return np.array(mathutils.Matrix.Rotation(t,3,V(un(ax))))
def twist(X,ax,t):
    """each point turned about ax by its own angle"""
    k=un(ax);c,s=np.cos(t)[:,None],np.sin(t)[:,None];return X*c+np.cross(k,X)*s+k*(X@k)[:,None]*(1-c)
def ang(a,b,ax):
    k=un(ax);a=un(a-(a@k)*k);b=un(b-(b@k)*k);return math.atan2(np.cross(a,b)@k,a@b)
def two(a,l1,l2,t,hint):
    """where the elbow or knee goes between a and t"""
    d=t-a;D=np.linalg.norm(d);D2=min(D,(l1+l2)*.998);u=d/D;x=(l1*l1-l2*l2+D2*D2)/(2*D2);h=math.sqrt(max(0,l1*l1-x*x));p=un(hint-(hint@u)*u);D>D2 and print('>> too far by',round(D-D2,3));return a+u*x+p*h,a+u*D2
class Rig:
    def __init__(s,B):
        s.B=B;c,b,f,fs=B.c1,B.a1,B.f1,B.fs1;s.c=c;s.b=b;ax=abs(c[:,0]);S=arm_s(c);fv=np.zeros(len(c),bool);fv[np.unique(f[np.isin(fs,[262,263])])]=1
        bod=np.zeros(len(c),bool);bod[np.unique(f[np.isin(fs,[259,6,258,46,256,257,288])])]=1;wa=ss(-.012,.050,S)*ss(.098,.135,ax);wa=np.where(bod&~fv&(c[:,2]<1.10),0,wa);wa[ax>.24]=1;wa[c[:,2]<.60]=0
        for _ in range(4):wa=nbmean(wa,B)
        s.wa=wa;s.we=ss(.190,.255,S)*wa;s.wh=ss(.388,.416,S)*wa;s.S=S;W=s.W={};cen=lambda m:b[m].mean(0)
        s.J={}
        for sd in(-1,1):
            q=(c[:,0]*sd>0)&(ax>.118)&(c[:,2]>.95);side=b[f][:,:,0].mean(1)*sd>0;st=np.stack;H=dict(sh=cen(q&(abs(S-.02)<.02)&(c[:,2]>1.15)),el=cen(q&fv&(abs(S-.222)<.02)),wr=cen((c[:,0]*sd>0)&(ax>.2)&(abs(S-.402)<.012)),fi=[]);pal=np.unique(f[(fs==273)&side])
            for fi,rs in enumerate(FG):
                P=[np.unique(f[(fs==r)&side]) for r in rs];ce=lambda a,b_:b[np.intersect1d(a,b_)].mean(0);j1=ce(P[0],pal);j2=ce(P[0],P[1]);j3=ce(P[1],P[2]);d=un(j3-j2);e=b[P[2]];tip=j3+d*((e-j3)@d).max();J=np.array([j1,j2,j3,tip]);own=np.unique(np.concatenate(P));L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(J,axis=0),axis=1))]
                X=b[own][:,None]-J[:-1][None];E=np.diff(J,axis=0);u=np.clip((X*E).sum(2)/(E**2).sum(1),[0,0,0],[1,1,1.2]);dd=np.linalg.norm(X-u[...,None]*E,axis=2);k=dd.argmin(1);n=np.arange(len(own));t=L[k]+u[n,k]*(L[k+1]-L[k]);rr=[float(np.median(dd[n,k][k==i])) for i in range(3)]
                g=.0085;w1=ss(-.2*g,g,t);w2=ss(L[1]-g,L[1]+g,t);w3=ss(L[2]-g*.8,L[2]+g*.8,t);q3=np.zeros((3,len(c)));q3[0,own],q3[1,own],q3[2,own]=w1-w2,w2-w3,w3
                for i in range(3):
                    for _ in range(2):q3[i]=nbmean(q3[i],B)
                    W[(sd,fi,i)]=q3[i]
                H['fi'].append(dict(J=J,r=rr))
            fw=sum(W[(sd,a,i)] for a in range(5) for i in range(3));over=np.maximum(1,fw);
            for a in range(5):
                for i in range(3):W[(sd,a,i)]=W[(sd,a,i)]/over
            fw=np.minimum(fw,1);m=c[:,0]*sd>0;W[(sd,'h')]=np.maximum(0,np.where(m,s.wh,0)-fw);W[(sd,'f')]=np.maximum(0,np.where(m,s.we-s.wh,0)*(1-fw));W[(sd,'u')]=np.maximum(0,np.where(m,s.wa-s.we,0)*(1-fw))
            m1=[H['fi'][i]['J'][0] for i in range(1,5)];mc=np.mean(m1,0);H['d']=un(mc-H['wr']);K=m1[0]-m1[3];H['K']=un(K-(K@H['d'])*H['d']);N=np.cross(H['d'],H['K']);bk=np.array([sd*1.,0,0]);H['N']=N*-np.sign(N@bk);H['mc']=mc
            h=B.bvh.ray_cast(V(mc-H['d']*.012),V(H['N']),.10);H['tp']=h[3] if h[0] is not None else .02
            lg=(c[:,2]<.99)&~(wa>.02);sg=ss(-.012,.012,c[:,0]*sd);z=c[:,2];th=(1-ss(.80,.96,z))*sg*lg;shn=(1-ss(.455,.525,z))*sg*lg;ft=(1-ss(.075,.125,z))*sg*lg;W[(sd,'t')]=th-np.minimum(th,shn);W[(sd,'s')]=shn-np.minimum(shn,ft);W[(sd,'o')]=ft
            q=lambda z0:b[(abs(c[:,2]-z0)<.012)&(c[:,0]*sd>0)&(ax<.2)].mean(0);H['hip'],H['kn'],H['an']=q(.90)*[1,1,1],q(.485),q(.095);H['hip'][0]=sd*abs(q(.70)[0]);s.J[sd]=H
        s.nk=b[(abs(c[:,2]-1.315)<.02)&(ax<.08)].mean(0);W['hd']=np.maximum(ss(s.nk[2]-.035,s.nk[2]+.055,b[:,2]),ss(-.015,-.050,b[:,1]-s.nk[1])*ss(s.nk[2]-.015,s.nk[2]+.020,b[:,2]))*(1-wa);[W.__setitem__('hd',nbmean(W['hd'],B)) for _ in range(12)]
        T=sum(W.values());s.W['b']=np.maximum(0,1-T);s.kd=mathutils.kdtree.KDTree(len(b));[s.kd.insert(V(p),i) for i,p in enumerate(b)];s.kd.balance()
    def solve(s,axis,at,hands,feet,hips=(0,0,0),lean=14,roll=0,yaw=0,head=(0,0,0),rp=.026,tilt=0,heel={}):
        """axis: which way the pole runs; at: a point on it; hands {side:(height along it, the way the forearm comes in, elbow hint)}; feet {side:(moved by, turned out)}; tilt: how far one hip drops, in degrees, the other way from the shoulders"""
        u=un(axis);at=np.array(at,float);s.pole=(at,u,rp);s.M={};lg_=math.radians;z0=s.B.zm(.92);z1=s.B.zm(1.30);zt=np.linspace(z0-.02,z0+1.4,240);th=lg_(lean)*ss(z0,z1,zt);ro=lg_(tilt)*(1-ss(z0,z0+(z1-z0)*.75,zt))+lg_(roll)*ss(z0,z1,zt);dz=zt[1]-zt[0];cy=-np.r_[0,np.cumsum(np.sin(th[:-1])*dz)];cx=np.r_[0,np.cumsum(np.sin(ro[:-1])*dz)];cz=zt[0]+np.r_[0,np.cumsum((np.cos(th[:-1])*np.cos(ro[:-1]))*dz)];hp=np.array(hips,float)
        def spine(X):
            ya=lg_(yaw)*ss(z0,z1,X[:,2]);X=np.c_[X[:,0]*np.cos(ya)-X[:,1]*np.sin(ya),X[:,0]*np.sin(ya)+X[:,1]*np.cos(ya),X[:,2]];h=np.clip(X[:,2],zt[0],zt[-1]);T=np.interp(h,zt,th);R_=np.interp(h,zt,ro);r=X[:,2]-h;y=X[:,1];x=X[:,0];out=np.c_[np.interp(h,zt,cx)+np.cos(R_)*x+np.sin(R_)*r,np.interp(h,zt,cy)-np.sin(T)*r+np.cos(T)*y,np.interp(h,zt,cz)+np.cos(T)*r+np.sin(T)*y-np.sin(R_)*x];return out+hp
        s.spine=spine;s.head=(s.nk,np.array(mathutils.Matrix.Rotation(lg_(head[0]),3,'Z')@mathutils.Matrix.Rotation(lg_(head[1]),3,'X')@mathutils.Matrix.Rotation(lg_(head[2]),3,'Y')))
        dist=lambda P:np.linalg.norm(np.cross(P-at,u),axis=1)
        for sd,(h,come,hint) in hands.items():
            H=s.J[sd];d=np.array(come,float);d=un(d-(d@u)*u);N=np.cross(d,u)*(1 if sd>0 else -1);K=u;tl=lg_(9);R0=np.stack([H['d'],H['N'],H['K']],1);RH=np.stack([d,N,K],1)@R0.T;RH=rot(N,tl*(1 if sd>0 else -1)*-1)@RH;c0=H['mc']-H['d']*.027+H['N']*H['tp'];ax=at+u*((h-at[2])/u[2]);PH=ax-N*(rp-.0015);wr=PH+RH@(H['wr']-c0)
            s.arm(sd,spine,wr,RH,hint)
            for fi in range(1,5):   # each finger closes joint by joint until it lies on the wood
                F=H['fi'][fi];J=F['J'];p=wr+RH@(J[0]-H['wr']);a=0.;kx=RH@H['K'];sg=1 if np.cross(kx,RH@H['d'])@N>0 else -1;L=[]
                for i in range(3):
                    v=RH@(J[i+1]-J[i]);lim=rp+F['r'][i]*(.98 if i else .96);best=a
                    for q in np.radians(np.arange(0,112,1.)):
                        w=rot(kx,sg*(a+q))@v;ok=dist(p+w*np.linspace(.35 if i==0 else .15,1,9)[:,None]).min()>=lim
                        if ok:best=a+q
                        elif q>0.02:break
                    R=rot(kx,sg*best)@RH;s.M[(sd,fi,i)]=(J[i],R,p.copy());p=p+R@(J[i+1]-J[i]);L.append(round(math.degrees(best-a)));a=best
                print('>> finger',sd,fi,L,end=' ')
            # the thumb goes round the other way and closes over the ends of the fingers: of many ways to bend it, the one that lies on the wood without cutting into a finger
            F=H['fi'][0];J=F['J'];p=wr+RH@(J[0]-H['wr']);l=np.linalg.norm(np.diff(J,axis=0),axis=1);rs=np.random.RandomState(3);m=160000;A1=rs.uniform(-100,40,m);A2=A1+rs.uniform(0,75,m);A3=A2+rs.uniform(0,96,m);U=[rs.uniform(-.75,.60,m)];U.append(U[0]+rs.uniform(-.6,.12,m));U.append(U[1]+rs.uniform(-.5,.12,m));Q=[np.tile(p,(m,1))];Wd=[]
            for al,uu,ll in zip((A1,A2,A3),U,l):
                q=np.radians(al)[:,None];w=np.cos(q)*N+np.sin(q)*d+uu[:,None]*u;w/=np.linalg.norm(w,axis=1)[:,None];Wd.append(w);Q.append(Q[-1]+w*ll)
            seg=[]
            for fi in range(1,5):
                for i in range(3):o=s.M[(sd,fi,i)];e_=o[2]+o[1]@(H['fi'][fi]['J'][i+1]-H['fi'][fi]['J'][i]);seg+=[(o[2]+(e_-o[2])*t,H['fi'][fi]['r'][i]) for t in(.15,.4,.65,.9)]
            SP=np.array([q[0] for q in seg]);SR=np.array([q[1] for q in seg]);cost=np.zeros(m)
            for i in range(3):
                for t in((.6,1.) if i==0 else (.35,.7,1.)):
                    X=Q[i]+(Q[i+1]-Q[i])*t;g=dist(X)-(rp+F['r'][i]*(.90,.86,.80)[i]);k_=(np.linalg.norm(X[:,None]-SP[None],axis=2)-SR-F['r'][i]*.96).min(1);cost+=(np.minimum(g,0)/.0012)**2+(np.minimum(k_,0)/(.0016,.0030,.0045)[i])**2+(np.maximum(np.minimum(g,k_),0)/.0035)**2*(.2,1.2,2.)[i]+(i==2)*(np.maximum(g,0)/.006)**2*t*1.5   # its end bends in to the wood; it lies on the wood or on the fingers, never inside either
            tip=Q[3]-at;az=np.degrees(np.arctan2(tip@d,tip@N));cost+=np.maximum(0,18-az)**2/14**2+(U[1]/.30)**2*.3*0+(np.maximum(U[2]-.08,0)/.10)**2+(np.maximum(U[1]-.15,0)/.12)**2   # its end comes over the far side of the pole to meet the fingers, and does not point up
            o=s.M[(sd,1,2)];fe=H['fi'][1];p0=o[2]+o[1]@((fe['J'][3]-fe['J'][2])*.45);ra=p0-at;ra=ra-u*(ra@u);ra/=np.linalg.norm(ra);aim=p0+ra*(fe['r'][2]+F['r'][2])*.97+u*fe['r'][2]*.55;cost+=((np.linalg.norm(Q[2]+(Q[3]-Q[2])*.75-aim,axis=1))/.010)**2*.02   # it closes over the end of the first finger, as a real grip does
            cost+=((A2-A1)/60)**2*.15+((A3-A2)/60)**2*.05+(U[0]/.30)**2*.5;b_=cost.argmin();print('>> thumb end from the finger it should close over, mm',round(float(np.linalg.norm((Q[2]+(Q[3]-Q[2])*.75-aim)[b_]))*1000,1),'best possible',round(float(np.linalg.norm(Q[2]+(Q[3]-Q[2])*.75-aim,axis=1).min())*1000,1));LT=[A1[b_],A2[b_],A3[b_],U[0][b_],U[1][b_],U[2][b_]]
            for i in range(3):
                w=Wd[i][b_];p=Q[i][b_];v0=J[i+1]-J[i];R=rotv(RH@v0,w)@RH;mid=p+w*l[i]*.5;rad=mid-at-((mid-at)@u)*u;D0=np.array([sd*.70,-.70,0]);t_=ang(R@D0,rad,w);t_=max(-1.0,min(1.0,t_));s.M[(sd,0,i)]=(J[i],rot(w,t_*(.4,.8,1)[i])@R,p.copy())
            print('>> thumb',sd,np.round(LT,2),'cost',round(float(cost[b_]),2),flush=True);s.fr=getattr(s,'fr',{});s.fr[sd]=(N,d)
        for sd,(mv,out_) in feet.items():
            H=s.J[sd];hp_=spine(H['hip'][None])[0];an=H['an']+np.array(mv,float);l1=np.linalg.norm(H['kn']-H['hip']);l2=np.linalg.norm(H['an']-H['kn']);kn,a2=two(hp_,l1,l2,an,np.array([sd*.25,-1.,0]));Rz=rot((0,0,1),lg_(out_)*sd)@rot((1,0,0),lg_(heel.get(sd,0)));s.M[(sd,'t')]=(H['hip'],rotv(H['kn']-H['hip'],kn-hp_),hp_);s.M[(sd,'s')]=(H['kn'],rot((0,0,1),lg_(out_)*sd*.5)@rotv(H['an']-H['kn'],a2-kn),kn);s.M[(sd,'o')]=(H['an'],Rz,an);print('>> knee',sd,np.round(kn,3))
    def arm(s,sd,spine,wr,RH,hint,give=.045):
        """upper arm and forearm, bent and turned so that the wrist arrives at wr with the hand turned as RH says"""
        H=s.J[sd]
        sh=spine(H['sh'][None])[0];g_=wr-sh;sh=sh+un(g_)*np.clip(np.linalg.norm(g_)-.44,0,give);l1=np.linalg.norm(H['el']-H['sh']);l2=np.linalg.norm(H['wr']-H['el']);el,w2=two(sh,l1,l2,wr,np.array(hint,float));print('>> reach',sd,np.round(sh,3),np.round(wr,3),'miss',round(float(np.linalg.norm(w2-wr)),4))
        d0=H['el']-H['sh'];d1=el-sh;RU=rotv(d0,d1);bk0=np.array([0,1.,0]);bend=el-(sh+wr)/2;tu=ang(RU@bk0,bend,d1);e0=H['wr']-H['el'];e1=wr-el;RF=rotv(e0,e1);tf0=ang(RF@bk0,bend,e1);tf1=ang(RF@H['N'],RH@H['N'],e1);tf1=tf0+((tf1-tf0+math.pi)%(2*math.pi)-math.pi);print('>> twist',sd,[round(math.degrees(q)) for q in(tu,tf0,tf1)])
        s.M[(sd,'u')]=(H['sh'],RU,sh,d1,0.,tu,d0);s.M[(sd,'f')]=(H['el'],RF,el,e1,tf0,tf1,e0);s.M[(sd,'h')]=(H['wr'],RH,wr)
    def hang(s,sd,way,d,N,hint,curl=(14,20,10),more=4,reach=.985,thumb=(8,10)):
        """an arm that hangs or bends at rest: way: from the shoulder to the wrist; d: where the hand points; N: where the palm faces; the fingers curl a little more from the first to the last, as they do when nobody thinks of them"""
        H=s.J[sd];sh=s.spine(H['sh'][None])[0];l=np.linalg.norm(H['el']-H['sh'])+np.linalg.norm(H['wr']-H['el']);wr=sh+un(way)*l*reach;d=un(d);N=np.array(N,float);N=un(N-(N@d)*d);R0=np.stack([H['d'],H['N'],H['K']],1);K=np.cross(d,N)*np.sign(np.linalg.det(R0));RH=np.stack([d,N,K],1)@np.linalg.inv(R0);u_,_,v_=np.linalg.svd(RH);RH=u_@v_;s.arm(sd,s.spine,wr,RH,hint,0)
        kx=RH@H['K'];sg=1 if np.cross(kx,RH@H['d'])@N>0 else -1
        for fi in range(1,5):
            J=H['fi'][fi]['J'];p=wr+RH@(J[0]-H['wr']);a=0.
            for i in range(3):a+=math.radians(curl[i]+more*(fi-1)*(1,1.1,.6)[i]);R=rot(kx,sg*a)@RH;s.M[(sd,fi,i)]=(J[i],R,p.copy());p=p+R@(J[i+1]-J[i])
        J=H['fi'][0]['J'];p=wr+RH@(J[0]-H['wr']);v=RH@(J[2]-J[0]);ax=np.cross(v,un(d*.8+N*.6));a=0.
        for i in range(3):a+=math.radians((thumb[0],thumb[1],thumb[1])[i]);R=rot(ax,a)@RH;s.M[(sd,0,i)]=(J[i],R,p.copy());p=p+R@(J[i+1]-J[i])
    def weights(s,P,arms=True,legs=1.,k=4,blur=0):
        K=[q for q in s.W if q!='b'];A=np.stack([s.W[q] for q in K],1);out=np.zeros((len(P),len(K)))
        for i,p in enumerate(P):
            h=s.kd.find_n(V(p),k);d=1/(np.array([q[2] for q in h])+(1e-4 if k<6 else .02))**2;out[i]=(d/d.sum())@A[[q[1] for q in h]]
        for j,q in enumerate(K):
            if not arms and q!='hd' and q[1] not in('t','s','o'):out[:,j]=0
            if q!='hd' and q[1] in('t','s','o'):out[:,j]*=legs
        return K,out
    def own(s,K,W):
        """on the skin itself: no finger borrows from the one beside it, and the change from bone to bone runs evenly over the finest faces"""
        from fine import fsof
        f=s.B.f;fs=fsof(s.B);x=s.B.a[:,0];W=W.copy()
        for sd in(-1,1):
            for fi,rs in enumerate(FG):
                v=np.unique(f[np.isin(fs,rs)]);v=v[x[v]*sd>0]
                if not len(v):continue
                J=s.J[sd]['fi'][fi]['J'];L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(J,axis=0),axis=1))];Xq=s.B.a[v][:,None]-J[:-1][None];Eb=np.diff(J,axis=0);uu=np.clip((Xq*Eb).sum(2)/(Eb**2).sum(1),0,1);dd=np.linalg.norm(Xq-uu[...,None]*Eb,axis=2);wd=np.exp(-((dd-dd.min(1)[:,None])/.0022)**2);t=((L[:-1]+uu*(L[1:]-L[:-1]))*wd).sum(1)/wd.sum(1);t=np.where(uu[:,0]<=0,((s.B.a[v]-J[0])@(Eb[0]/L[1])).clip(-.03,0),t)   # how far along its own bones each spot lies
                g=.0115;w1,w2,w3=ss(-.35*g,g,t),ss(L[1]-g,L[1]+g,t),ss(L[2]-g*.85,L[2]+g*.85,t);W[v]=0
                for a_,w_ in((0,w1-w2),(1,w2-w3),(2,w3)):W[v,K.index((sd,fi,a_))]=w_
                W[v,K.index((sd,'h'))]=1-w1
        E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];n=len(W);dg=np.maximum(np.bincount(E.ravel(),minlength=n),1)
        for _ in range(10):
            for j in range(len(K)):
                w=W[:,j]
                if w.any():W[:,j]=.4*w+.6*(np.bincount(E[:,0],w[E[:,1]],n)+np.bincount(E[:,1],w[E[:,0]],n))/dg
        return W
    def move(s,P,K,W):
        Q=s.spine(P);n,Rh=s.head;base=1-W.sum(1);out=Q*np.maximum(base,0)[:,None]
        hd=s.spine((P-n)@Rh.T+n)
        for j,q in enumerate(K):
            w=W[:,j];m=w>1e-5
            if not m.any():continue
            if q=='hd':out[m]+=w[m,None]*hd[m];continue
            M=s.M.get(q)
            if M is None:out[m]+=w[m,None]*Q[m];continue
            X=(P[m]-M[0])@M[1].T
            if len(M)>3:l=np.linalg.norm(M[6]);t=np.clip((P[m]-M[0])@M[6]/l**2,0,1);X=twist(X,M[3],M[4]+(M[5]-M[4])*t)
            out[m]+=w[m,None]*(X+M[2])
        return out/np.maximum(np.maximum(base,0)+W.sum(1),1e-6)[:,None]
    def part(s,P,sets,gap=.00025):
        """where two fingers lie side by side each gives way: they press flat against one another along the line between them, and neither runs into the other"""
        at,u,rp=s.pole;P=P.copy();n=0
        for sd in(-1,1):
            N,d=s.fr[sd];cy=lambda X:(np.arctan2((X-at)@d,(X-at)@N),(X-at)@u);C=[]
            for fi in range(1,5):
                F=s.J[sd]['fi'][fi];L=[]
                for i in range(3):o=s.M[(sd,fi,i)];e_=o[2]+o[1]@(F['J'][i+1]-F['J'][i]);L+=[(o[2]+(e_-o[2])*t,F['r'][i]) for t in np.linspace(0,1,28)]
                C.append((np.array([q[0] for q in L]),np.array([q[1] for q in L])))
            f=s.B.f;E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]]
            for turn_ in range(4):
                M=[]
                for a in range(4):
                    v=sets[(sd,a+1)]
                    if not len(v):M.append((v,None));continue
                    X=P[v];X0=X.copy();ka=np.linalg.norm(X[:,None]-C[a][0][None],axis=2).argmin(1);fade=ss(4,24,ka)
                    for b_ in(a-1,a+1):
                        if not 0<=b_<4:continue
                        ca,ra=C[a][0][ka],C[a][1][ka];kb=np.linalg.norm(ca[:,None]-C[b_][0][None],axis=2).argmin(1);cb,rb=C[b_][0][kb],C[b_][1][kb];dv=cb-ca;D=np.linalg.norm(dv,axis=1);w=dv/np.maximum(D,1e-6)[:,None];h=((X-ca-w*(D*ra/(ra+rb))[:,None])*w).sum(1)+gap;q=D/(ra+rb);near=1-ss(1.02,1.40,q);k=.0009;X=X-w*(np.where(h>-4*k,k*np.logaddexp(0,h/k),0)*fade*near)[:,None]
                    M.append((v,X-X0))
                for v,m_ in M:   # the push spreads through the skin, so no edge of it can stand up
                    if m_ is None:continue
                    G=np.zeros((len(P),3));G[v]=m_;on=np.zeros(len(P),bool);on[v]=1;e=E[on[E].all(1)];dg=np.maximum(np.bincount(e.ravel(),minlength=len(P)),1);n+=int((np.linalg.norm(m_,axis=1)>.0003).sum()) if not turn_ else 0
                    for _ in range((60,30,14,8)[turn_]):G=.3*G+.7*np.stack([np.bincount(e[:,0],G[e[:,1],c],len(P))+np.bincount(e[:,1],G[e[:,0],c],len(P)) for c in range(3)],1)/dg[:,None]
                    P[v]+=G[v]
        return P,n
    def rest_on(s,P,sets,lift=.0002):
        """skin that would sink into the wood is pressed back towards its own finger, never through to the far side, and the push spreads softly round about"""
        at,u,rp=s.pole;P=P.copy();f=s.B.f;E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];n=len(P);fl=lambda q:q-(q@u)[:,None]*u;cnt=0
        for sd in(-1,1):
            N,d=s.fr[sd];w=np.zeros((n,3));wr=s.M[(sd,'h')][2];m=(np.linalg.norm(P-wr,axis=1)<.30)&(s.B.a[:,0]*sd>0);w[m]=-N
            for fi in range(5):
                F=s.J[sd]['fi'][fi];v=sets[(sd,fi)];C=np.concatenate([[o[2]+(o[1]@(F['J'][i+1]-F['J'][i]))*t for t in np.linspace(0,1,20)] for i in range(3) for o in(s.M[(sd,fi,i)],)]);k=np.linalg.norm(P[v][:,None]-C[None],axis=2).argmin(1);g=fl(C-at);g/=np.linalg.norm(g,axis=1)[:,None];w[v]=g[k]
            e=E[m[E].all(1)];dg=np.maximum(np.bincount(e.ravel(),minlength=n),1);av=lambda G:np.stack([np.bincount(e[:,0],G[e[:,1],c],n)+np.bincount(e[:,1],G[e[:,0],c],n) for c in range(3)],1)/dg[:,None]
            for _ in range(20):w=np.where(m[:,None],.4*w+.6*av(w),0)
            w/=np.maximum(np.linalg.norm(w,axis=1),1e-6)[:,None]
            for it in(24,10,4,0):
                q=fl(P-at);b=(q*w).sum(1);c=(q*q).sum(1)-(rp+lift)**2;in_=m&(c<0);G=np.zeros((n,3));G[in_]=w[in_]*(-b[in_]+np.sqrt(np.maximum(b[in_]**2-c[in_],0)))[:,None];cnt=max(cnt,int(in_.sum()))
                for _ in range(it):G=np.where(m[:,None],np.where(in_[:,None],.5,.35)*G+np.where(in_[:,None],.5,.65)*av(G),0)
                P=P+G
        return P,cnt
    def clear(s,P,lift=.0002):
        """no skin inside the wood"""
        at,u,rp=s.pole;v=P-at;v=v-(v@u)[:,None]*u;l=np.linalg.norm(v,axis=1);m=l<rp+lift;P=P.copy();P[m]+=v[m]/np.maximum(l[m],1e-6)[:,None]*(rp+lift-l[m])[:,None];return P,int(m.sum())
    def pose(s,low=(),skip=('bg','COL')):
        bpy.context.view_layer.update()
        for o in list(bpy.data.objects):
            nm=o.name.split('.')[0]
            if o.type=='MESH' and not nm.startswith(skip):
                n=len(o.data.vertices);P=np.zeros(n*3);o.data.vertices.foreach_get('co',P);P=P.reshape(-1,3);M=np.array(o.matrix_world);P=P@M[:3,:3].T+M[:3,3]
                if nm.startswith(HEADN):K,W=['hd'],np.ones((n,1))
                elif nm.startswith(low):K,W=s.weights(P,False,getattr(s,'lowk',.8),14)
                else:K,W=s.weights(P)
                if nm=='body' and n==len(s.B.a):W=s.own(K,W)
                Q=s.move(P,K,W)
                if nm=='body' and n==len(s.B.a) and getattr(s,'fr',None):
                    from fine import fsof
                    f=s.B.f;fs=fsof(s.B);st={}
                    for sd in(-1,1):
                        for fi in range(5):v=np.unique(f[np.isin(fs,FG[fi])]);st[(sd,fi)]=v[s.B.a[v,0]*sd>0]
                    Q,c=s.part(Q,st);print('>> skin pressed between the fingers',c);Q,c=s.rest_on(Q,st);print('>> skin resting on the wood',c)
                if nm=='body':Q,c=s.clear(Q);print('>> skin pressed flat on the wood',c)
                if nm=='body' and n==len(s.B.a) and getattr(s.B,'join',None):   # where fine skin meets coarse, the points between two corners stay on the line
                    J=np.array(s.B.join)
                    for i,t in enumerate((.25,.5,.75)):Q[J[:,2+i]]=Q[J[:,0]]*(1-t)+Q[J[:,1]]*t
                if nm=='nail':Q,_=s.clear(Q,.0010)
                Q=(Q-M[:3,3])@np.linalg.inv(M[:3,:3]).T;o.data.vertices.foreach_set('co',Q.ravel());o.data.update()
            elif o.type=='CURVES':
                c=o.data.position_data;n=len(o.data.points);P=np.zeros(n*3,np.float32);c.foreach_get('vector',P);P=P.reshape(-1,3).astype(float);C=o.data.curves;k=np.zeros(len(C),np.int32);C.foreach_get('points_length',k);R=P[np.r_[0,np.cumsum(k)[:-1]]];K,W=(['hd'],np.ones((len(R),1))) if nm.startswith(('hair','bun','brow','lash')) else s.weights(R,k=6);W=np.repeat(W,k,0);c.foreach_set('vector',s.move(P,K,W).astype(np.float32).ravel());o.data.update_tag()
