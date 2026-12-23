# Anime heads: a smooth face with the features drawn on a thin sheet over it (so they can blink and talk), and sculpted hair in big pointed locks.
from mb import *; from PIL import Image
A=np.array; FEAT=(-.074,.074,-.094,.054)                       # the sheet, in head units: x0,x1,z0,z1
def tube(P,W,H,up,n=6):
    P=A(P,float); K=len(P); V=[];T=[];S=[];pu=None
    for j in range(K):
        t=P[min(j+1,K-1)]-P[max(j-1,0)]; t/=np.linalg.norm(t)+1e-9; u=up[j]-t*(up[j]@t); u/=np.linalg.norm(u)+1e-9
        if pu is not None and u@pu<0: u=-u
        pu=u; s=np.cross(u,t)
        for i in range(n):
            a=2*math.pi*i/n+math.pi/2; c,q=math.cos(a),math.sin(a); V.append(P[j]+s*c*W[j]+u*(q*H[j] if q>0 else q*H[j]*.4)); S.append(.5+.5*q)
    for j in range(K-1):
        for i in range(n): a,b=j*n+i,j*n+(i+1)%n; T+=[[a,b+n,a+n],[a,b,b+n]]
    k=len(V); V+=[P[0],P[-1]]; S+=[.5,1]
    for i in range(n): T+=[[k,(i+1)%n,i],[k+1,(K-1)*n+i,(K-1)*n+(i+1)%n]]
    return A(V),A(T),A(S)
class AnimeHead:
    def face(s,n=2600,jaw=1.,chin=1.,nose=1.,ear=1.,cheek=1.,neck=1.,point=1.):
        k=s.k*s.head; zc=s.zc; P=lambda x,y,z:A((x*k,y*k,zc+z*k)); s.P=P; s.hk=k; m=lambda q:q*k
        def skull(p,o=0): return su(m(.03),ell(p,P(0,.014,.036),A((.080,.097,.092))*k+o),ell(p,P(0,-.012,-.014),A((.060,.075,.066))*k+o))
        s.skull=skull
        def f(p):
            q=A(p); q[...,0]=np.abs(q[...,0])
            d=su(m(.024),skull(p),cap(q,P(.041*jaw,-.014,-.036),P(.010*jaw,-.055,-.079),m(.019*cheek),m(.0125)),ell(p,P(0,-.058,-.084-.004*(chin-1)),A((.0125*jaw,.016,.0135*chin))*k))
            d=su(m(.018),d,ell(q,P(.031*cheek,-.050,-.034),A((.025,.028,.027))*k))
            d=sub(m(.020),d,ell(q,P(.038,-.118,.002),A((.026,.030,.021))*k))                    # shallow hollows, so the eyes sit back
            d=su(m(.011),d,cap(p,P(0,-.083,.010),P(0,-.0965-.004*nose,-.030),m(.0022*nose),m(.0040*nose)))
            d=su(m(.005),d,sub(m(.004),ell(q,P(.0785,.010,-.006),A((.009,.019*ear,.028*ear))*k),ell(q,P(.089,.002,-.004),A((.0085,.011*ear,.019*ear))*k)))
            return su(m(.018),d,cap(p,A((0,.016*s.k,s.J['Neck'][2]-.05*s.k)),P(0,.014,-.05),.047*s.g*neck,.043*s.g*neck))
        s.facef=f; s.add(SKIN,f,P(-.1,-.15,-.23),P(.1,.125,.14),m(.0034),n,['Head','Neck','Chest']); s.parts[-1]=(*s.parts[-1],'face')
        x0,x1,z0,z1=FEAT; G=26; X,Z=np.meshgrid(np.linspace(x0,x1,G),np.linspace(z0,z1,G)); p=np.stack([X*k,np.full_like(X,-.16*k),zc+Z*k],-1).reshape(-1,3)
        for _ in range(60): p[:,1]+=np.clip(f(p),-9,.02)*.8
        ok=(p[:,1]<-.020*k)&(np.abs(f(p))<.003*k); g=np.stack([f(p+.002*e)-f(p-.002*e) for e in np.eye(3)],1); g/=np.linalg.norm(g,axis=1,keepdims=True); p=p+g*.0011*k; T=[]
        for j in range(G-1):
            for i in range(G-1): a=j*G+i; q=[a,a+1,a+G+1,a+G]; ok[q].all() and T.extend([[q[0],q[1],q[2]],[q[0],q[2],q[3]]])
        s.parts.append((SKIN,p,A(T),['Head'],-1,None,'feat',np.stack([(X.reshape(-1)-x0)/(x1-x0)*.5,.5+(Z.reshape(-1)-z0)/(z1-z0)*.5],1)))
    def draw(s,name,iris=('#3a6f8f','#8fd0e0'),hair='#6b4524',ew=.0175,eh=.0165,ez=-.006,ex=.0365,tilt=.0,lash=1.,brow=1.,ba=0.,bz=.026,fem=0,age=0,blush=.5,lid=0.,stub=0.):
        """four faces side by side: calm, blinking, smiling with closed eyes, speaking"""
        ew*=1.13; eh*=1.24; ex=.0372; n=1024; x0,x1,z0,z1=FEAT; X,Z=np.meshgrid(x0+(np.arange(n)+.5)/n*(x1-x0),z1-(np.arange(n)+.5)/n*(z1-z0)); px=(x1-x0)/n; hx=lambda h:A([int(h[i:i+2],16)/255 for i in(1,3,5)]); out=np.zeros((2*n,2*n,4)); ax=np.abs(X); st=lambda d,w=1.2:np.clip(.5-d/(px*w),0,1); ss=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1))
        c1,c2,hc=hx(iris[0]),hx(iris[1]),hx(hair)
        for fr in range(4):
            C=np.zeros((n,n,3)); a=np.zeros((n,n))
            def put(col,m):
                nonlocal C,a; m=np.clip(m,0,1); na=m+a*(1-m); C=np.where(na[...,None]>1e-6,(A(col)*m[...,None]+C*(a*(1-m))[...,None])/np.maximum(na,1e-6)[...,None],C); a=na
            # blush: soft, with two or three pen strokes
            put((.96,.45,.40),blush*.50*np.exp(-((ax-.047)/.015)**2-((Z+.032)/.0085)**2))
            for q in range(3): d=np.abs((ax-.041-.006*q)+(Z+.032)*.5)-.0005; put((.86,.36,.33),blush*.55*st(np.maximum(d,np.abs(Z+.032)-.0035),2))
            put((.90,.50,.42),.30*np.exp(-(X/.006)**2-((Z+.028)/.004)**2)); put((.62,.34,.30),.8*st(np.maximum(np.abs(ax*.6-.0008+(Z+.0335)*.2)-.0010,np.abs(Z+.0338)-.0006),2)*(X>-.001))
            t=(ax-ex)/ew; up=lambda t:eh*.60*(1-np.abs(t)**2.4)*(1-lid*.4); lo=lambda t:eh*.46*(1-np.abs(t)**3.2); zz=Z-ez-tilt*(ax-ex); inside=np.abs(t)<1
            if fr in(0,3):
                U=up(t); D=-lo(t); m=st(np.maximum(np.maximum(zz-U,D-zz),(np.abs(t)-1)*ew),1.5); wh=A((.97,.965,.96))*np.ones((n,n,3)); wh=wh*(1-.24*ss((zz-U+.0065)/.0045))[...,None]*A((.98,.98,1.0)); put(wh,m)
                ix=(X-np.sign(X)*(ex-.0008)); rx,ry=ew*.58,eh*.60; iz=zz-.0004; e=np.hypot(ix/rx,iz/ry); g=ss((iz/ry+1)/1.9); col=c2+(c1-c2)*g[...,None]; col=col*(1-.55*ss((iz/ry-.05)/.7))[...,None]; col=col+(c2*1.12-col)*(ss(1-np.hypot(ix/rx/.62,(iz/ry+.60)/.42))*.8)[...,None]; col=col*(1-.62*ss((e-.80)/.12))[...,None]; im=st((e-1)*rx,1.5)*m; put(np.clip(col,0,1),im)
                put(c1*.16,st((np.hypot(ix/rx/.40,(iz/ry-.02)/.46)-1)*rx*.4,2.5)*im*.95)
                put((1,1,1),st((np.hypot((X-np.sign(X)*(ex-.0008)+.0036)/.0031,(iz-.0040)/.0036)-1)*.003,1.5)*m); put((1,1,1),.75*st((np.hypot((X-np.sign(X)*(ex-.0008)-.0040)/.0016,(iz+.0045)/.0017)-1)*.0015,1.5)*im)
                th=(.0013+.0016*np.clip((t+1)/2,0,1)**1.3)*lash; w=1.0+.16*lash; tt=np.clip(t,-1,1); Lu=up(tt)+np.where(t>1,(t-1)*ew*(.55 if fem else .1),0); th2=np.where(t>1,th*np.clip(1-(t-1)/(w-1+1e-6),0,1),th*np.clip((t+1.06)/.35,0,1)**.6); put(A((.13,.08,.08)),st(np.maximum(np.abs(zz-Lu)-th2,(np.abs(t-.0)-w)*ew),1.6))
                if fem>.4:
                    for q,(b,l) in enumerate(((.72,.0052),(.98,.0060))): d=np.abs((ax-(ex+ew*b))-(zz-up(A(min(b,.97)))*1.)*.95)-.0009*np.clip(1-(zz-up(A(min(b,.97))))/l,0,1); put((.13,.08,.08),st(np.maximum(d,np.maximum(-(zz-up(A(min(b,.97)))),zz-up(A(min(b,.97)))-l)),1.6))
                put((.38,.22,.20),.75*st(np.maximum(np.abs(zz+lo(tt))-.00045*np.clip((t+.6),0,1),(np.abs(t)-1)*ew),1.6)); put((.62,.36,.32),.75*st(np.maximum(np.abs(zz-up(tt)*1.0-.0050)-.0005*np.clip(1-t*t,0,1)**.5,(np.abs(t)-.85)*ew),1.8))
            else:
                y=(-.0030*(1-t*t) if fr==1 else .0062*(1-t*t)-.003); th=.0015*lash*np.clip(1.08-np.abs(t)**3,0,1)**.6; put((.13,.08,.08),st(np.maximum(np.abs(zz-y+.001)-th,(np.abs(t)-1.08)*ew),1.6))
            b=(ax-.0125)/.040; bzz=bz+(.003 if fr==2 else .001 if fr==3 else 0)+.0052*np.sin(np.pi*np.clip(b*.75+.12,0,1))+ba*(b-.3)*.012; th=.0029*brow*np.clip(1-b,0,1)**.55*np.clip(b*9+.5,0,1); put(hc*(.62 if not age else .92),st(np.maximum(np.abs(Z-bzz)-th,np.maximum(-b,b-1)*.04),1.6))
            mz=-.0585; mw=.0098 if not fem else .0085
            if fr in(0,1): u=X/mw; d=np.abs(Z-mz-.0016*u*u)-.00075*np.clip(1.2-u*u,0,1); put((.55,.24,.22),st(np.maximum(d,(np.abs(u)-1)*mw),1.6)); put((.80,.42,.38),.45*np.exp(-(X/.0045)**2-((Z-mz+.0042)/.0010)**2))
            else:
                r1,r2=(.0105,.0092) if fr==2 else (.0072,.0078); u=X/r1; top=.0012 if fr==2 else .0030; low=-r2*np.sqrt(np.clip(1-u*u,0,1))*(.80); tp=top*(u*u if fr==2 else (1-u*u)); d=np.maximum(np.maximum(Z-mz-tp,low-(Z-mz)),(np.abs(u)-1)*r1); put((.42,.13,.13),st(d-.0006,1.6)); put((.60,.20,.19),st(d,1.6)); put((.93,.52,.48),st(np.maximum(d,(np.hypot(X/.006,(Z-mz+.0082)/.0040)-1)*.004),2)); fr==2 and put((.98,.97,.95),st(np.maximum(d,-(Z-mz)-.0022),1.6))
            if age:
                for sg in(1,): put((.62,.36,.32),.6*st(np.maximum(np.abs((ax-.020)-(-.036-Z)*.55)-.0005,np.maximum(Z+.036,-.056-Z)),2)); put((.62,.36,.32),.5*st(np.maximum(np.abs(zz+eh*.46+.0050-.0015*t*t)-.0005,(np.abs(t)-.7)*ew),2)); [put((.62,.36,.32),.35*st(np.maximum(np.abs(Z-wz-.0015*np.cos(X*120))-.0004,ax-.022),2)) for wz in(.041,.048)]
            if stub: put((.35,.30,.33),stub*np.clip((-Z-.052)/.02,0,1)*np.clip((.060-ax)/.02,0,1))
            j,i=divmod(fr,2); C[a<=1e-6]=(.8,.6,.55); out[j*n:j*n+n,i*n:i*n+n,:3]=C; out[j*n:j*n+n,i*n:i*n+n,3]=a
        Image.fromarray((np.clip(out,0,1)*255).astype('uint8')).save(f'{HERE}/tex/feat_{name}.png',optimize=True)
    def base(s,o=.014,low=-.045,n=900,bun=None):
        P,k=s.P,s.hk; m=lambda q:q*k
        def f(p):
            d=s.skull(p,m(o)); d=sub(m(.010),d,ell(p,P(0,-.112,-.030),A((.066,.086,.100))*k)); d=np.maximum(d,-(p[...,2]-P(0,0,low)[2]+p[...,1]*.35)); q=A(p); q[...,0]=np.abs(q[...,0]); d=sub(m(.006),d,ell(q,P(.095,-.004,-.012),A((.024,.022,.032))*k))
            if bun: d=su(m(.006),d,ell(p,P(*bun[:3]),A((bun[3],bun[3]*.92,bun[3]))*k))
            return d
        s.hairf=f; s.add(HAIR,f,P(-.14,-.14,-.2),P(.14,.21,.21),m(.0055),n,['Head'],.7)
    def lock(s,a,b,c,d,w,o=.016,h=.42,tone=1.,bones=('Head',),M=9,tipw=.02,free=.6):
        """one pointed lock along a curve; kept outside the head for its first part"""
        P,k=s.P,s.hk; t=np.linspace(0,1,M)[:,None]; q=(1-t)**3*A(a)+3*(1-t)**2*t*A(b)+3*(1-t)*t*t*A(c)+t**3*A(d); p=A([P(*x) for x in q]); f=s.skull; e=np.eye(3)
        def gr(p): g=np.stack([f(p+.003*x)-f(p-.003*x) for x in e],1); return g/(np.linalg.norm(g,axis=1,keepdims=True)+1e-9)
        for _ in range(4): dd=f(p); g=gr(p); p=p+g*np.maximum(0,o*k-dd)[:,None]
        if getattr(s,'capped',0):
            for _ in range(4): dd=f(p); g=gr(p); hi=np.clip((p[:,2]-(s.zc+.040*k))/(.02*k),0,1); p=p-g*(hi*np.maximum(0,dd-.004*k))[:,None]
        fp=s.facef(p) if hasattr(s,'facef') else 1e9; p[:,1]-=np.maximum(0,.007*k-fp)*(p[:,1]<0); g=gr(p); u=t[:,0]; W=w*k*np.sin(math.pi*np.clip(.20+u*.78,0,1))**.75; W[-1]=w*k*tipw
        v,T,S=tube(p,W,W*h,g,6); r=np.concatenate([np.repeat(u,6),[0,1]]); s.parts.append((HAIR,v,T,list(bones),-1,None,'lock',np.clip((.60+.16*r+.24*S)*tone,0,1)))
    def bangs(s,ends,root=(0,-.030,.122),spread=.032,w=.017,seed=0):
        r=np.random.default_rng(seed); n=len(ends)
        for i,(x,z) in enumerate(ends):
            z+=.006+.010*(abs(abs(x)-.037)<.012); x*=1.06
            rx=root[0]+(i/(n-1)-.5)*2*spread; y=-.100+.55*max(0,abs(x)-.03); s.lock((rx,root[1],root[2]),(rx+(x-rx)*.45,-.092,.112),(x*1.12,y-.012,(z+.075)*.5+.012),(x,y-.004,z),w*r.uniform(.9,1.15),tone=.95+.07*(i%2),o=.018)
    def sides(s,z=-.085,w=.012,x=.084,y=-.030):
        for sg in(-1,1): s.lock((sg*.040,-.035,.115),(sg*.088,-.055,.085),(sg*(x+.016),y-.012,.0),(sg*x,y,z),w,tone=1.); s.lock((sg*.050,-.020,.112),(sg*.098,-.030,.075),(sg*(x+.020),y+.022,.01),(sg*(x+.004),y+.020,z*.72+.01),w*.9,tone=.93)
    def crown(s,n=13,low=-.055,w=.024,flick=.018,seed=0,rows=2,a0=-.20,cr=(0,.012,.140),mess=.012):
        """locks falling from the crown all round the back"""
        r=np.random.default_rng(seed)
        for R in range(rows):
            for i in range(n):
                a=math.pi*(a0+(1-2*a0)*(i+.5*(R%2)+.25)/n) ; c,q=math.cos(a),math.sin(a); L=low+(.050*R)+r.uniform(-1,1)*mess; e=.098+flick*r.uniform(.6,1.3)
                s.lock((cr[0]+.012*c,cr[1]+.012*q,cr[2]-.004),(.085*c,.10*q+.014,.150),(.112*c,.128*q+.014,.045+.02*R),(e*c,(e+.012)*q+.012,L),w*r.uniform(.85,1.15),tone=.86+.10*R+r.uniform(-.04,.04),o=.018+.006*R)
    def long_hair(s,n=9,z=-.34,w=.030,wave=.012,seed=0):
        r=np.random.default_rng(seed)
        for R in range(2):
            for i in range(n):
                u=(i+.5*R)/(n-1)*2-1; x=u*.082; zz=z*(1-.10*abs(u))+R*.06+r.uniform(-.015,.015); s.lock((x*.5,.055,.125),(x*1.25,.150,.10),(x*1.3+wave*r.uniform(-1,1),.118-.03*abs(u)+.018*R,z*.4),(x*1.1+wave*r.uniform(-1,1),.105-.02*abs(u)+.016*R,zz),w*r.uniform(.85,1.1),tone=.84+.12*R,bones=('Head','Chest'),M=12,o=.018)
