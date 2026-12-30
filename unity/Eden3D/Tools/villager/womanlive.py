"""a face that moves: the lids close over the ball, and a small smile lifts the mouth, the cheeks and the lower lids together. The locked face is the starting point and is never changed itself"""
from wear import *
def edges(B,sd):
    """the opening of one eye, read from the lids themselves: for steps across it, how high (as an angle round the ball) the upper and the lower edge lie"""
    q=(B.a*[sd,1,1]-B.e)/B.R;r=np.linalg.norm(q,axis=1);m=(abs(B.rw[:,0]+.5)<.12)&(B.a[:,0]*sd>0)&(r>.97)&(r<1.6)&(q[:,2]>-.55)&(q[:,2]<.45)&(q[:,1]<.0);q=q[m];X=np.linspace(-1.05,.98,42);U=[];L=[]
    for x in X:
        d_=abs(q[:,0]-x);k=q[d_<max(.03,np.sort(d_)[5])];t=np.arctan2(k[:,2],-k[:,1]);U.append(t.max());L.append(t.min())
    X=np.r_[-1.27,X,1.07,1.18,1.32];U=np.array(U);L=np.array(L);c0,c1=(U[0]*.5+L[0]*.5),(U[-1]*.5+L[-1]*.5);h_=(U[-1]-L[-1])/2;U=np.r_[c0,U,c1+h_*.9,c1+h_*.42,c1];L=np.r_[c0,L,c1-h_*.9,c1-h_*.42,c1]   # its outer end is blunt, so the skin just past it draws together too
    for _ in range(1):U[1:-1]=(U[:-2]+2*U[1:-1]+U[2:])/4;L[1:-1]=(L[:-2]+2*L[1:-1]+L[2:])/4
    return X,U,L
def lids(B,close,squint=0.):
    """close: how far the upper lid comes down (1 is shut); squint: how far the lower lid rises to meet it. Each point turns round the ball at its own place across the eye, so the nose and the temple stay still"""
    e,R=B.e,B.R;D={sd:edges(B,sd) for sd in(-1,1)}
    for v_ in('a','a1'):
        p=getattr(B,v_).copy()
        for sd in(-1,1):
            X,U,L=D[sd];q=(p*[sd,1,1]-e)/R;m=(abs(q[:,0])<1.5)&(np.linalg.norm(q,axis=1)<2.6)&(p[:,0]*sd>.002)&(q[:,1]<.45);q=q[m];x=q[:,0];rho=np.hypot(q[:,1],q[:,2]);t=np.arctan2(q[:,2],-q[:,1]);r=np.linalg.norm(q,axis=1);tu=np.interp(x,X,U);tl=np.interp(x,X,L);gap=tu-tl;up=t>(tu+tl)/2;xf=np.linspace(-2.2,2.2,221);gf=np.interp(xf,X,U-L,left=0,right=0);kr=np.exp(-(np.linspace(-.8,.8,41)/.30)**2/2);gs=np.interp(x,xf,np.convolve(np.pad(gf,20),kr/kr.sum(),'valid'))   # above the edge the fold gives way softly, also past the corners
            lf=np.interp(xf,X,L+.14*(U-L),left=L[0],right=L[-1]);kc=np.exp(-(np.linspace(-.8,.8,41)/.24)**2/2);C=np.interp(x,xf,np.convolve(np.pad(lf,20,'edge'),kc/kc.sum(),'valid'))   # the shut lids meet along one smooth line, which runs out past the corners without a step
            rise=(C-tl)*close+gap*squint;hi=ss(.0,.40,t-tu);drop=(gap*(1-hi)+gs*hi)*close-rise*(close>0)*(1-hi*.5);k=np.clip((tu+.85-t)/.85,0,1);k=k*k*(3-2*k)*.5+k*.5;f_=1-ss(1.6,2.4,r);n_=t+np.where(up,-drop*k,rise*np.clip(1-(tl-t)/.6,0,1)**1.5)*f_
            mi=(tu+tl)/2;tg=C+.10*(t-mi);n_=np.where(close>0,np.where(up,np.maximum(n_,t+(tg-t)*close),np.minimum(n_,t+(tg-t)*close)),n_)
            T=np.sqrt(np.maximum(1.075**2-x**2,.0));cov=close*up*ss(.02,.12,gap)*(1-ss(.30,.70,n_-tl-rise))*(r>1.03);rho=rho+(np.maximum(np.minimum(rho,T+.10*ss(.10,.55,n_-tl-rise)),T*.98)-rho)*cov*.8*(1-ss(.62,1.0,abs(x)))
            p[m]=(np.c_[x,-rho*np.cos(n_),rho*np.sin(n_)]*R+e)*[sd,1,1]
        setattr(B,v_,p)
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
