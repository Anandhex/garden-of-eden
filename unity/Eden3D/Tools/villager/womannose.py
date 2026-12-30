"""the woman's nose shaped anew on her finished face: an even bridge, a round tip, soft wings, and a smooth run into the brows. Length, width and the openings stay as they are"""
from wear import *
def front(B,X,Z):
    """how far forward the skin stands at each place of a grid laid over the nose, both sides taken together"""
    bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);e=B.e;H=np.zeros((len(X),len(Z)))
    for i,x in enumerate(X):
        for j,z in enumerate(Z):H[i,j]=np.mean([(lambda h:h[0][1] if h[0] is not None else -.10)(bv.ray_cast(V((s*x,-.30,e[2]+z)),V((0,1,0)))) for s in(-1,1)])
    return H
def blur(A,n):
    for _ in range(n):
        A=np.vstack([A[1:2],A,A[-2:-1]]);A=(A[:-2]+2*A[1:-1]+A[2:])/4;A=np.hstack([A[:,1:2],A,A[:,-2:-1]]);A=(A[:,:-2]+2*A[:,1:-1]+A[:,2:])/4
    return A
def nose(B,t=1.):
    mm=.001;e=B.e;X=np.arange(0,34.01,.3)*mm;Z=np.arange(-56,30.01,.3)*mm;H=front(B,X,Z);x,z=np.meshgrid(X/mm,Z/mm,indexing='ij');h=H/mm;sm=lambda a,b,k:-k*np.logaddexp(-a/k,-b/k)
    # the line of the nose from the side: a soft hollow at the root, then nearly straight to the tip; a fifth of the hump stays
    zk=[30,16,12,8,4,0,-4,-8,-12,-16,-20,-24,-28,-31,-33,-36,-39,-42,-56];now=np.interp(Z/mm,Z/mm,blur(H,1)[0]/mm);y0=np.interp(5,Z/mm,now)-.9;y1=np.interp(-31,Z/mm,now);line=y0+(y1-y0)*(5-Z/mm)/36;hump=np.maximum(line-now,0)*((Z/mm<5)&(Z/mm>-31));mid=now+.80*hump-.8*np.maximum(now-line,0)*((Z/mm<5)&(Z/mm>-12))-.9*(1-ss(5,13,Z/mm))*(Z/mm>=5)
    m=mid.copy()
    for _ in range(70):m[1:-1]=(m[:-2]+2*m[1:-1]+m[2:])/4
    w=ss(-33,-28,Z/mm);mid=mid*(1-w)+m*w
    # across: one rounded form with sides that run nearly parallel, a little wider at the tip
    w5=np.interp(z,[-40,-33,-28,-20,-10,-2,3,7,12,20],[8.3,8.5,8.0,7.2,7.0,7.3,8.8,10.6,14.5,22.]);u=x/w5;fl=.42-.17*(1-ss(-32,-24,z));D=5*(fl*u**2+(1-fl)*u**3.0);now_d=h-mid[None]
    T=sm(D,now_d,.8)   # beside the bridge the skin runs out into the cheek, never deeper than it lay
    want=mid[None]+np.where(x<w5*1.35,D*(1-ss(.95,1.35,u))+T*ss(.95,1.35,u),T)
    rr=np.hypot(x-e[0]/mm,z)/(B.R/mm);eye=np.maximum(ss(1.33,1.72,rr),1-ss(8.0,13.6,x))   # up to the inner corner of the eye, which stays
    top=1-ss(4,15,z);low=ss(-40.6,-36.2,z);wing=1-(1-ss(-33,-24,z))*ss(9.0,12.5,x);side=1-ss(15,21,x);W=eye*top*low*wing*side;d=(want-h)*W
    d=blur(d,14)*t;S=blur(h+d,5);Wn=blur(np.maximum(W,0),10)*t;say=lambda n,v:print('>>',n,v)
    prof=now+d[0];ln=lambda P:float(np.max((line-P)[(Z/mm<2)&(Z/mm>-28)]));say('hump before and after, mm',(round(ln(now),2),round(ln(prof),2)));say('tip moved, mm',round(float(prof.min()-now.min()),2))
    for v_ in('a','a1'):
        p=getattr(B,v_).copy();ax=abs(p[:,0])/mm;zz=(p[:,2]-e[2])/mm;m_=(p[:,1]<-.085)&(ax<33)&(zz>-55)&(zz<29);i=ax[m_]/.3;j=(zz[m_]+56)/.3;a,b=i.astype(int),j.astype(int);f,g=i-a,j-b;L=lambda A:A[a,b]*(1-f)*(1-g)+A[a+1,b]*f*(1-g)+A[a,b+1]*(1-f)*g+A[a+1,b+1]*f*g
        deep=p[m_,1]/mm-L(h);lo_=1-ss(-34,-30,zz[m_]);in_=(1-ss(6,16,deep))*(1-lo_)+(1-ss(.8,2.2,deep))*lo_;g_=ss(.35,.8,L(Wn))*in_;p[m_,1]=(p[m_,1]+L(d)*mm*in_)*(1-g_)+L(S)*mm*g_;setattr(B,v_,p)   # where the form is new the skin lies on it exactly
    from womanface import even
    def w(Q):
        x_,z_=abs(Q[:,0])/mm,(Q[:,2]-e[2])/mm;return (1-ss(11,13,x_))*ss(-35,-31,z_)*(1-ss(6,12,z_))*(Q[:,1]<-.105)*.8
    k_=B.z,B.c1;B.z,B.c1=B.a.copy(),B.a1.copy();even(B,w,40);B.z,B.c1=k_
    from body import nrm
    # the wings stand round and meet the cheek in a soft, clear crease: pushed straight out of the skin, or into it, so it works on their steep sides too
    for v_,f_ in(('a','f'),('a1','f1')):
        p=getattr(B,v_).copy();n=nrm(p,getattr(B,f_));sg=np.sign(p[:,0]);x_=abs(p[:,0])/mm;z_=(p[:,2]-e[2])/mm;y_=p[:,1]/mm;q=np.hypot((x_-9.3)/8.1,(z_+37.2)/8.8);skin=(n[:,0]*sg>-.15)*(y_<-128)*(y_>-160)*(n[:,1]<.35)
        push=.62*np.exp(-((x_-13.)/3.0)**2-((z_+37.6)/3.6)**2)*ss(-43.2,-41.0,z_)-.60*np.exp(-((q-1.02)/.16)**2)*ss(10.,14.5,x_)*ss(-49,-41,z_)*(1-ss(-35,-28,z_));go=n*(push*skin*t*mm)[:,None];go[:,0]=np.where(push>0,0,go[:,0]);p+=go;setattr(B,v_,p)   # rounder to the front, not wider
    if getattr(B,'join',None):   # the seam between coarse and fine skin stays shut
        J=np.array(B.join)
        for i_,t_ in enumerate((.25,.5,.75)):B.a[J[:,2+i_]]=B.a[J[:,0]]*(1-t_)+B.a[J[:,1]]*t_
    from body import nrm
    B.n1=nrm(B.a1,B.f1);B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1]);B.browthin=.74;B.browsoft=1
