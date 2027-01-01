"""a face that moves: the lids close over the ball, and a small smile lifts the mouth, the cheeks and the lower lids together. The locked face is the starting point and is never changed itself"""
from wear import *
def edges(B,sd):
    """the opening of one eye, read from the lids themselves: for steps across it, how high (as an angle round the ball) the upper and the lower edge lie"""
    q=(B.a*[sd,1,1]-B.e)/B.R;r=np.linalg.norm(q,axis=1);m=(abs(B.rw[:,0]+.5)<.12)&(B.a[:,0]*sd>0)&(r>.97)&(r<1.6)&(q[:,2]>(-.80 if getattr(B,'mixed',0) else -.55))&(q[:,2]<(.85 if getattr(B,'mixed',0) else .45))&(q[:,1]<.0);q=q[m];X=np.linspace(-1.05,.98,42);U=[];L=[]
    for x in X:
        d_=abs(q[:,0]-x);k=q[d_<max(.03,np.sort(d_)[5])];t=np.arctan2(k[:,2],-k[:,1]);U.append(t.max());L.append(t.min())
    X=np.r_[-1.27,X,1.07,1.18,1.32];U=np.array(U);L=np.array(L);c0,c1=(U[0]*.5+L[0]*.5),(U[-1]*.5+L[-1]*.5);h_=(U[-1]-L[-1])/2;U=np.r_[c0,U,c1+h_*.9,c1+h_*.42,c1];L=np.r_[c0,L,c1-h_*.9,c1-h_*.42,c1]   # its outer end is blunt, so the skin just past it draws together too
    for _ in range(1):U[1:-1]=(U[:-2]+2*U[1:-1]+U[2:])/4;L[1:-1]=(L[:-2]+2*L[1:-1]+L[2:])/4
    return X,U,L
LINE=lambda x:.14   # where the shut lids meet: this part of the way up from the lower edge
def lids(B,close,squint=0.):
    """close: how far the upper lid comes down (1 is shut); squint: how far the lower lid rises to meet it. Each point turns round the ball at its own place across the eye, so the nose and the temple stay still"""
    e,R=B.e,B.R;D={sd:edges(B,sd) for sd in(-1,1)};A0,A1=B.a.copy(),B.a1.copy()
    for v_ in('a','a1'):
        p=getattr(B,v_).copy()
        for sd in(-1,1):
            X,U,L=D[sd];q=(p*[sd,1,1]-e)/R;m=(abs(q[:,0])<1.5)&(np.linalg.norm(q,axis=1)<2.6)&(p[:,0]*sd>.002)&(q[:,1]<.45);q=q[m];x=q[:,0];rho=np.hypot(q[:,1],q[:,2]);t=np.arctan2(q[:,2],-q[:,1]);r=np.linalg.norm(q,axis=1);tu=np.interp(x,X,U);tl=np.interp(x,X,L);gap=tu-tl;up=t>(tu+tl)/2;xf=np.linspace(-2.2,2.2,221);gf=np.interp(xf,X,U-L,left=0,right=0);kr=np.exp(-(np.linspace(-.8,.8,41)/.30)**2/2);gs=np.interp(x,xf,np.convolve(np.pad(gf,20),kr/kr.sum(),'valid'))   # above the edge the fold gives way softly, also past the corners
            sm=lambda v:np.interp(x,xf,np.convolve(np.pad(np.interp(xf,X,v,left=0,right=0),20),kr/kr.sum(),'valid'))
            lf=np.interp(xf,X,L+LINE(X)*(U-L),left=L[0],right=L[-1]);kc=np.exp(-(np.linspace(-.8,.8,41)/.24)**2/2);C=np.interp(x,xf,np.convolve(np.pad(lf,20,'edge'),kc/kc.sum(),'valid'))   # the shut lids meet along one smooth line, which runs out past the corners without a step
            rise=(C-tl)*close+gap*squint
            if getattr(B,'mixed',0):w_=ss(.0,.09,tl-t);rise=rise*(1-w_)+w_*sm(LINE(X)*(U-L)*close+(U-L)*squint)   # below the edge the skin follows softly, without a step at the corner
            hi=ss(.0,.40,t-tu);drop=(gap*(1-hi)+gs*hi)*close-rise*(close>0)*(1-hi*.5);k=.30*(1-ss(.26,.60,t-tu))+.70*(1-ss(-.02,.30,t-tu));f_=1-ss(1.6,2.4,r);n_=t+np.where(up,-drop*k,rise*np.clip(1-(tl-t)/.6,0,1)**1.5)*f_
            mi=(tu+tl)/2;tg=C+.10*(t-mi)-.055*up;n_=np.where(close>0,np.where(up,np.maximum(n_,t+(tg-t)*close),np.minimum(n_,t+(tg-t)*close)),n_)
            T=np.sqrt(np.maximum(1.075**2-x**2,.0));cov=close*up*ss(.02,.12,gap)*(1-ss(.30,.70,n_-tl-rise))*(r>1.03);rho=rho+(np.maximum(np.minimum(rho,T+.10*ss(.10,.55,n_-tl-rise)),T*.98)-rho)*cov*.8*(1-ss(.62,1.0,abs(x)))
            p[m]=(np.c_[x,-rho*np.cos(n_),rho*np.sin(n_)]*R+e)*[sd,1,1]
        setattr(B,v_,p)
    if close>0:unfold(B,D,close,A0,A1)
def unfold(B,D,close,A0,A1):
    """the fold above an open eye is spare skin. As the lid comes down that skin is drawn out over the ball, so the fold flattens to a faint line and does not come down as a second lid"""
    def G(A,sg):
        for ax,g in enumerate((sg,sg) if np.isscalar(sg) else sg):h=int(3*g+.5);k=np.exp(-(np.arange(-h,h+1)/g)**2/2);A=np.apply_along_axis(lambda v:np.convolve(np.pad(v,h,'edge'),k/k.sum(),'valid'),ax,A)
        return A
    e,R=B.e,B.R;st=.02;x0,n0=-1.7,-.7;W_,H_=175,115;gx=x0+st*np.arange(W_);gn=n0+st*np.arange(H_)
    def pol(p,sd):q=(p*[sd,1,1]-e)/R;m=(q[:,0]>x0)&(q[:,0]<x0+st*(W_-1))&(p[:,0]*sd>.002)&(q[:,1]<.2)&(np.linalg.norm(q,axis=1)<2.8);q=q[m];return m,q[:,0],np.arctan2(q[:,2],-q[:,1]),np.hypot(q[:,1],q[:,2])
    for sd in(-1,1):
        X,U,L=D[sd];C=np.interp(gx,X,L+.14*(U-L));m,x,n,r=pol(B.a,sd);F=np.zeros((W_,H_));i=((x-x0)/st+.5).astype(int);j=np.round((n-n0)/st).astype(int);ok=(j>=0)&(j<H_);np.maximum.at(F,(i[ok],j[ok]),r[ok])
        
        while (F==0).any():   # empty places take the middle of their neighbours
            P=np.pad(F,1);h=P>0;nb=sum(np.roll(np.roll(P,a,0),b,1) for a,b in((1,0),(-1,0),(0,1),(0,-1)))[1:-1,1:-1];c=sum(np.roll(np.roll(h,a,0),b,1).astype(int) for a,b in((1,0),(-1,0),(0,1),(0,-1)))[1:-1,1:-1];F=np.where((F==0)&(c>0),nb/np.maximum(c,1),F)
        F=np.maximum(F,G(F,2)-.02);M=(gn[None]>C[:,None]+.03).astype(float);S=G(F*M,(6,11))/(G(M,(6,11))+1e-6)
        ball=np.sqrt(np.maximum(1.0-gx**2,.0))[:,None];S=np.maximum(S,(ball+.055)*(abs(gx)<.95)[:,None]);S=G(S,2)
        
        def f(A):
            def at(q):u=np.clip((q[:,0]-x0)/st,0,W_-1.001);v=np.clip((q[:,1]-n0)/st,0,H_-1.001);i,j=u.astype(int),v.astype(int);u,v=u-i,v-j;return (A[i,j]*(1-u)+A[i+1,j]*u)*(1-v)+(A[i,j+1]*(1-u)+A[i+1,j+1]*u)*v
            return at
        fs=f(S)
        # how far each point of the open lid lies from its edge, along the skin and through the fold (the rows of the lid are numbered from the edge up)
        p=B.a;q0=(A0*[sd,1,1]-e)/R;m=(abs(q0[:,0])<1.5)&(p[:,0]*sd>.002)&(q0[:,1]<.2)&(np.linalg.norm(q0,axis=1)<2.6);m=np.nonzero(m)[0];q0=q0[m];x=q0[:,0];t=np.arctan2(q0[:,2],-q0[:,1]);r0=np.hypot(q0[:,1],q0[:,2]);w_=B.rw[m,0];mi=np.interp(x,X,(U+L)/2);out=(np.linalg.norm(q0,axis=1)>1.02)&(t>mi)&(w_>-.02);m,x,t,r0,w_=(k[out] for k in(m,x,t,r0,w_))
        q1=(p[m]*[sd,1,1]-e)/R;n1=np.arctan2(q1[:,2],-q1[:,1]);r1=np.hypot(q1[:,1],q1[:,2]);cx=np.linspace(-1.2,1.3,64);cw=np.arange(0,7.6,.25);T=np.full((3,len(cx),len(cw)),np.nan)
        for a_,c in enumerate(cx):
            k=np.nonzero(abs(x-c)<.035)[0]
            for b_,c2 in enumerate(cw):
                h=k[abs(w_[k]-c2)<.16]
                if len(h):T[:,a_,b_]=t[h].mean(),r0[h].mean(),n1[h].mean()
        for g in T:
            for row in list(g)+list(g.T):
                b_=np.isnan(row)
                if b_.any() and not b_.all():row[b_]=np.interp(np.nonzero(b_)[0],np.nonzero(~b_)[0],row[~b_])
        T=np.array([G(g,(2.2,.5)) for g in T]);P2=np.stack([-T[1]*np.cos(T[0]),T[1]*np.sin(T[0])],-1);sl=np.c_[np.zeros(len(cx)),np.cumsum(np.linalg.norm(np.diff(P2,axis=1),axis=2),1)]
        def tab(A,x_,w2,dw=.25):u=np.clip((x_-cx[0])/(cx[1]-cx[0]),0,len(cx)-1.001);v=np.clip(w2/dw,0,A.shape[1]-1.001);i,j=u.astype(int),v.astype(int);u,v=u-i,v-j;return (A[i,j]*(1-u)+A[i+1,j]*u)*(1-v)+(A[i,j+1]*(1-u)+A[i+1,j+1]*u)*v
        # above the fold the skin runs on, over the bone of the brow, up to a place that stays where it is
        tf=.84;K=48;top=np.full(len(x),7.5);R0=np.full((len(cx),K),np.nan);t7c=np.minimum(T[0][:,-2],tf-.06)
        for a_,c in enumerate(cx):
            k=np.nonzero((abs(x-c)<.05)&(w_>7))[0];g=np.linspace(t7c[a_],tf,K)
            for b_ in range(K):
                h=k[abs(t[k]-g[b_])<.03]
                if len(h):R0[a_,b_]=r0[h].mean()
            b_=np.isnan(R0[a_])
            if b_.all():R0[a_]=T[1][a_,-2]
            elif b_.any():R0[a_,b_]=np.interp(np.nonzero(b_)[0],np.nonzero(~b_)[0],R0[a_,~b_])
        R0=G(R0,(1.5,1.));g=t7c[:,None]+(tf-t7c)[:,None]*np.linspace(0,1,K)[None];arc=lambda r_,g_:np.c_[np.zeros(len(r_)),np.cumsum(np.hypot(np.diff(r_,axis=1),(r_[:,1:]+r_[:,:-1])/2*np.diff(g_,axis=1)),1)];s2=arc(R0,g);s7=sl[:,-2];A_=s7+s2[:,-1]
        ne=T[2][:,0];gt=ne[:,None]+(tf-ne)[:,None]*np.linspace(0,1,160)[None];st_=np.stack([fs(np.c_[np.full(160,c),h]) for c,h in zip(cx,gt)]);an=arc(st_,gt);NU=np.stack([np.interp(np.linspace(0,1,65),a/a[-1],h) for a,h in zip(an,gt)])
        row=lambda v:tab(np.c_[v,v],x,top*0);tq=np.clip((t-row(t7c))/np.maximum(tf-row(t7c),.05),0,1)*(K-1);s_=np.where(w_<=7.5,tab(sl,x,np.minimum(w_,7.5)),row(s7)+tab(s2,x,tq,1.));u=np.clip(s_/row(A_),0,1);n2=np.where(t<tf,tab(NU,x,u*64,1.),n1);wx=ss(-.98,-.50,x)*(1-ss(.72,1.15,x));n2=n1+(n2-n1)*wx*ss(0,.5,w_);q=np.c_[x,n2]
        fd=np.exp(-((s_-tab(sl,x,top*0+3.4)-.16)/.060)**2)*.0075*wx;soft=np.maximum(ss(0,1.3,w_)*(1-ss(.60,.84,n2)),0)*np.maximum(wx,ss(-1.35,-1.0,x)*(1-ss(1.2,1.45,x)));r2=r1+(fs(q)-r1)*soft
        p=B.a.copy();p[m]=(np.c_[x,-r2*np.cos(n2),r2*np.sin(n2)]*R+e)*[sd,1,1];B.a=p
        # small unevenness is drawn smooth over the skin itself; the edge of the lid and the skin further off stay
        q=(p*[sd,1,1]-e)/R;t=np.arctan2(q[:,2],-q[:,1]);rr=np.linalg.norm(q,axis=1);w=np.zeros(len(p));k=np.zeros(len(p),bool);k[m]=True
        w[k]=ss(.15,1.2,B.rw[k,0])*(1-ss(.70,.92,t[k]))*ss(-1.45,-1.15,q[k,0])*(1-ss(1.35,1.6,q[k,0]));wc=np.maximum(ss(1.04,1.22,q[:,0]),ss(.40,1.10,q[:,0])*ss(1.8,4,B.rw[:,0])*(t>-.1))*(1-ss(1.75,2.15,q[:,0]))*ss(-.95,-.55,q[:,2])*(1-ss(.65,1.05,q[:,2]))*(rr>1.10)*(q[:,1]<.75)*(p[:,0]*sd>.002);z=(w>0)|(wc>0)   # wc: the skin just past the outer corner, where the closing lid pushed up a pucker
        for _ in range(5):z[np.unique(B.f[z[B.f].any(1)])]=True
        f=B.f[z[B.f].any(1)];E=np.sort(np.concatenate([f[:,[i,(i+1)%4]] for i in range(4)]),1);E,c=np.unique(E,axis=0,return_counts=True)
        us,iv=np.unique(E,return_inverse=True);iv=iv.reshape(-1,2);P=p[us];wu=w[us][:,None]*.9;wv=np.maximum(wc[us][:,None]*.9,0);dg=np.bincount(iv.ravel(),minlength=len(us))[:,None];hang=[]
        op=iv[c==1];kd=mathutils.kdtree.KDTree(max(len(op),1));oi=np.unique(op)
        Q=A0[us];ln=np.linalg.norm(Q[op[:,0]]-Q[op[:,1]],axis=1)
        for (g,h),l in zip(op,ln):   # points that hang on the long edge of a coarser face go with it
            d=Q[h]-Q[g];tt=(Q[oi]-Q[g])@d/(l*l+1e-18);z=(max(wu[g,0],wu[h,0],wv[g,0],wv[h,0])>0)&(tt>.08)&(tt<.92)&(np.linalg.norm(Q[oi]-Q[g]-tt[:,None]*d,axis=1)<l*.15)
            hang+=[(o,g,h,v_) for o,v_ in zip(oi[z],tt[z])]
        hg=np.array(hang) if hang else np.zeros((0,4));hi=hg[:,:3].astype(int)
        for it in range(640):
            M_=np.stack([np.bincount(iv[:,0],P[iv[:,1],i],len(us))+np.bincount(iv[:,1],P[iv[:,0],i],len(us)) for i in range(3)],1)/dg;P=P+(M_-P)*(wu if it<140 else wv)
            if len(hi):v_=hg[:,3:];P[hi[:,0]]=P[hi[:,1]]*(1-v_)+P[hi[:,2]]*v_
        B.a=p.copy();B.a[us]=P
        g=(B.a[m]*[sd,1,1]-e);B.a[m]-=g/np.linalg.norm(g,axis=1)[:,None]*[sd,1,1]*(fd*R)[:,None]   # what is left of the fold: a faint line
    kt=mathutils.kdtree.KDTree(len(A0));near=np.linalg.norm(np.c_[abs(A0[:,0]),A0[:,1:]]-e,axis=1)<3.2*R;[kt.insert(V(A0[i]),int(i)) for i in np.nonzero(near)[0]];kt.balance();ix=np.nonzero(np.linalg.norm(np.c_[abs(A1[:,0]),A1[:,1:]]-e,axis=1)<2.6*R)[0];B.a1=B.a1.copy()   # the coarse skin follows the fine one
    for i in ix:_,j,_=kt.find(V(A1[i]));B.a1[i]=A1[i]+B.a[j]-A0[j]
def smile(B,t):
    """a small, closed smile"""
    e=B.e
    for v_ in('a','a1'):
        p=getattr(B,v_);x=abs(p[:,0]);sg=np.sign(p[:,0]);y=p[:,1];z=p[:,2]-e[2];fr=1-ss(-.085,-.050,y);g=lambda cx,cz,sx,sz:np.exp(-((x-cx)/sx)**2-((z-cz)/sz)**2)*fr;q=p.copy();mz=-.0705
        c=g(.0250,mz,.0135,.0130);l=np.exp(-((z-mz)/.0105)**2)*(1-ss(.020,.034,x))*fr   # the corners, and the lips drawn out between them
        q[:,0]+=sg*t*(.0034*c+.0016*l*np.clip(x/.020,0,1));q[:,2]+=t*(.0040*c-.0006*l*(1-ss(.0,.014,x)));q[:,1]+=t*(.0024*c+.0010*l)
        ch=g(.0430,-.0400,.0170,.0150);q[:,2]+=t*.0034*ch;q[:,1]-=t*.0024*ch;q[:,0]+=sg*t*.0012*ch                              # the cheeks are pushed up and forward
        fz=-.050-.95*(x-.0215);fold=np.exp(-((z-fz)/.0050)**2)*ss(.019,.027,x)*(1-ss(.033,.040,x))*fr;q[:,1]+=t*.0007*fold          # a soft line from the wing of the nose past the mouth
        dm=np.exp(-((x-.0305)/.0030)**2-((z-mz-.0045)/.0045)**2)*fr;q[:,1]+=t*.0005*dm;setattr(B,v_,q)
    lids(B,0,.16*t)
def live(B,how):
    from body import nrm
    a=B.a.copy()
    if how=='blink':lids(B,1.);B.shut=1
    if how=='half':lids(B,.5)
    if how=='smile':smile(B,1.)
    n0,n1=(np.cross(q[B.f[:,2]]-q[B.f[:,0]],q[B.f[:,3]]-q[B.f[:,1]]) for q in(a,B.a));print('>>',how,'moves the skin by up to',round(float(np.linalg.norm(B.a-a,axis=1).max())*1000,1),'mm; faces turned over',int(((n0*n1).sum(1)<0).sum()));B.n1=nrm(B.a1,B.f1);B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1])
