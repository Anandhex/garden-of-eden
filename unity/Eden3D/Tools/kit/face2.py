# The stylised head: big clear shapes, sculpted locks, painted skin. Mixed into Body by folk.py
from mb import *; from scipy import ndimage as N; from scipy.interpolate import griddata; from PIL import Image
A=np.array
def tube(P,W,H,up,n=6,tip=True,sharp=.5):
    """a tapering, slightly ridged strip swept along P; W half-widths, H half-heights, up = outward normals"""
    P=A(P,float); K=len(P); V=[];T=[];S=[]
    for j in range(K):
        t=P[min(j+1,K-1)]-P[max(j-1,0)]; t/=np.linalg.norm(t)+1e-9; u=up[j]-t*(up[j]@t); u/=np.linalg.norm(u)+1e-9; s=np.cross(u,t)
        for i in range(n):
            a=2*math.pi*i/n+math.pi/2; c,q=math.cos(a),math.sin(a); V.append(P[j]+s*c*W[j]+u*(q*H[j] if q>0 else q*H[j]*.5)); S.append(.5+.5*q)
    for j in range(K-1):
        for i in range(n): a,b=j*n+i,j*n+(i+1)%n; T+=[[a,a+n,b+n],[a,b+n,b]]
    k=len(V); V+=[P[0],P[-1]]; S+=[.5,1]
    for i in range(n): T+=[[k,i,(i+1)%n],[k+1,(K-1)*n+(i+1)%n,(K-1)*n+i]]
    return A(V),A(T),A(S)
class Head2:
    def face(s,n=7000,fem=0,age=0,jaw=1.,chin=1.,nose=1.,nw=1.,hook=0.,cheek=1.,brow=1.,eye=1.,mouth=1.,smile=.0015,tilt=0.,ear=1.,lip=1.,neck=1.):
        k=s.k*s.head; zc=s.zc; P=lambda x,y,z:A((x*k,y*k,zc+z*k)); s.P=P; s.hk=k; m=lambda q:q*k; s.F=dict(fem=fem,age=age,eye=eye,mouth=mouth,smile=smile,tilt=tilt,jaw=jaw,lip=lip)
        def skull(p,o=0): return su(m(.03),ell(p,P(0,.014,.036),A((.079,.099,.094))*k+o),ell(p,P(0,-.010,-.020),A((.067,.079,.086))*k+o))
        s.skull=skull; E=(.0345,-.0705,.004); R=.0212*eye; s.E=E; s.R=R; ny=-.086-.035*nose; nz=-.027-.006*(nose-1)
        ow,ou,ol=.0190*eye,(.0112+.0012*fem-.0030*age)*eye,.0070*eye; s.open=(ow,ou,ol)
        def f(p):
            q=A(p); q[...,0]=np.abs(q[...,0])
            d=su(m(.026),skull(p),ell(p,P(0,-.026,-.078),A((.050*jaw,.056,.036))*k),cap(q,P(.046*jaw,-.022,-.082),P(.064,.012,-.040),m(.016)))
            d=su(m(.013),d,ell(p,P(0,-.073,-.103-.007*(chin-1)),A((.024*jaw,.018*chin,.017*chin))*k))
            d=su(m(.013),d,ell(q,P(.047,-.057,-.024),A((.022*cheek,.020,.0155*cheek))*k)); d=su(m(.018),d,ell(q,P(.038,-.052,-.050),A((.026*cheek,.028*cheek,.030))*k),ell(p,P(0,-.071,-.066),A((.031*mouth,.025,.026))*k))
            d=su(m(.009),d,cap(q,P(.012,-.090,.0325),P(.050,-.070,.0355),m(.0125*brow),m(.0095*brow)))
            d=sub(m(.010),d,ell(q,P(.034,-.107,.006),A((.021,.018,.0145))*k))
            nb=[cap(p,P(0,-.090,.024),P(0,ny,nz),m(.0082*nw),m(.0135*nw)),ell(q,P(.0130*nw,ny+.015,nz-.0025),A((.0098*nw,.0130,.0090))*k)]
            if hook: nb.append(ell(p,P(0,-.097-.014*nose,.004),A((.0085*nw,.011+.006*hook,.013))*k))
            d=su(m(.007),d,*nb); d=sub(m(.003),d,ell(q,P(.0068*nw,ny+.012,nz-.0128),A((.0040*nw,.0070,.0038))*k))
            mw=.0245*mouth; d=su(m(.0045),d,cap(q,P(.002,-.0985,-.0605),P(mw,-.0835,-.0645+smile),m(.0058*lip),m(.0024)),cap(q,P(0,-.0968,-.0735),P(mw*.78,-.0850,-.0700+smile),m(.0078*lip),m(.0035)))
            d=sub(m(.0025),d,cap(q,P(0,-.1070,-.0668),P(mw*1.12,-.0880,-.0655+smile*1.6),m(.0030),m(.0019)))
            r=np.linalg.norm(q-P(*E),axis=-1); d=su(m(.0032),d,r-m(R+.0030))
            x=(q[...,0]-E[0]*k)/k; z=(p[...,2]-zc)/k-E[2]-tilt*x; w=np.sqrt(np.clip(1-(x/ow)**2,0,1)); al=np.where(z>0,z-ou*w**(.8),-z-ol*w**1.1); al=np.maximum(al,np.abs(x)-ow)
            d=np.maximum(d,-np.maximum(al*k*.8,p[...,1]-m(-.076)))
            d=su(m(.006),d,sub(m(.005),ell(q,P(.0815,.014,-.004),A((.010,.0215*ear,.033*ear))*k),ell(q,P(.0925,.006,-.001),A((.0095,.0135*ear,.0225*ear))*k)))
            if age: d=sub(m(.006),d,cap(q,P(.026,-.094,-.034),P(.040,-.080,-.070),m(.0032))); d=su(m(.006),d,cap(q,P(.026,-.090,-.016),P(.044,-.076,-.012),m(.0050)))
            return su(m(.026),d,cap(p,A((0,.018*s.k,s.J['Neck'][2]-.05*s.k)),P(0,.012,-.05),.060*s.g*neck,.050*s.g*neck*(1-.12*s.fem)))
        s.facef=f; s.add(SKIN,f,P(-.1,-.15,-.21),P(.1,.125,.14),m(.0030),n,['Head','Neck','Chest']); s.parts[-1]=(*s.parts[-1],'face')
        for sg in(-1,1):
            c=P(sg*E[0],E[1],E[2]); r=m(R); M=16; vs=[];ts=[];uv=[]
            for i in range(8):
                for j in range(M): a=math.pi*.62*i/7; q=2*math.pi*j/M; vs.append(c+r*A((math.sin(a)*math.cos(q),-math.cos(a),math.sin(a)*math.sin(q)))); uv.append((.5+.5*a*math.cos(q),.5+.5*a*math.sin(q)))
            for i in range(7):
                for j in range(M): a,b_,c_,d_=i*M+j,i*M+(j+1)%M,(i+1)*M+(j+1)%M,(i+1)*M+j; ts+=[[a,b_,c_],[a,c_,d_]]
            s.parts.append((LINEN,A(vs),A(ts),['Head'],-1,None,'eye',A(uv)))
            pts=[];nr=[];wd=[];hh=[]                                       # the dark line of the upper lid
            for t in np.linspace(-1,1.0+.12*fem,10):
                x=t*ow*1.0; w=max(0,1-min(1,abs(t))**2)**.5; z=ou*w**.8+tilt*x+(.0035*fem*max(0,t-.6)); rr=R+.0040; y=E[1]-math.sqrt(max(1e-9,rr**2-min(rr*.95,math.hypot(x,z))**2)); pts.append(P(sg*(E[0]+x),y-.0004,E[2]+z)); nr.append(A((sg*x,y-E[1],z))/rr); wd.append(m(.0010+.0013*(1+t)/2+.0007*fem)); hh.append(m(.0012))
            v,t_,_=tube(pts,wd,hh,nr,5); s.parts.append((DARK,v,t_ if sg>0 else t_,['Head'],-1,None,'lock',np.ones(len(v))))
    def brows(s,th=1.,arch=.004,ang=0.,z0=.0355,len_=1.):
        P,k=s.P,s.hk
        for sg in(-1,1):
            pts=[];nr=[];W=[];H=[]
            for t in np.linspace(0,1,8):
                p=P(sg*(.0115+.0455*len_*t),-.12,z0+arch*math.sin(math.pi*min(1,t*.8+.1))+ang*(t-.4)*.02-.004*t*t); 
                for _ in range(24): p=p+A((0,1,0))*s.facef(p[None])[0]*.8
                g=A([s.facef((p+.002*e)[None])[0]-s.facef((p-.002*e)[None])[0] for e in np.eye(3)]); g/=np.linalg.norm(g)+1e-9; pts.append(p+g*.0012*k); nr.append(g); a=th*(.0052*(1-t)**.55+.0006)*(1 if t>0 else .7); W.append(a*k); H.append(a*k*.75)
            v,t_,S=tube(pts,W,H,nr,6); s.parts.append((HAIR,v,t_,['Head'],-1,None,'lock',.62+.2*S))
    def locks(s,style,n=60,w=.013,seed=0,zmax=1.,lift=1.,L=1.):
        """thick locks laid over the scalp along the way the hair is combed"""
        P,k=s.P,s.hk; r=np.random.default_rng(seed); o=.013; f=lambda p:s.skull(p,o*k)
        def gr(p): g=A([f((p+.003*e)[None])[0]-f((p-.003*e)[None])[0] for e in np.eye(3)]); return g/(np.linalg.norm(g)+1e-9)
        def field(q,j):
            x,y,z=q
            if style=='back': return A((x*4,1.,-.15-1.6*max(0,y+.02)*8))
            if style=='bun': return A((0,.112,.030))-q
            if style=='braid': return A((-x*3 if y>.04 else x*1.5,1.,-.5-7*max(0,y)))
            if style=='part': return A((1.2 if x>.022 else -1.2,.55,-.25-14*abs(x-.022)))*A((1 if abs(x)<.07 else .15,1,1))
            if style=='mop': return A((x*8,(y-.03)*8,-.35-.6*j))
            if style=='sides': return A((0,.7,-1.))
        ok=[]; tries=0
        while len(ok)<n and tries<n*30:
            tries+=1; a=r.uniform(0,2*math.pi); el=r.uniform(-.25,1.) 
            d=A((math.sqrt(1-el*el)*math.cos(a),math.sqrt(1-el*el)*math.sin(a),el)); p=P(*(A((0,.012,.03))+d*.12))
            for _ in range(6): p=p-gr(p)*f(p[None])[0]
            q=(p-A((0,0,s.zc)))/k
            hl=.074 if style in('back','bun','braid','part') else .070                       # hair line over the brow, in front of the ear
            if q[2]>zmax or (q[1]<-.045 and q[2]<hl) or (q[1]<.0 and q[2]<.020) or q[2]<-.045: continue
            if style=='sides' and not(-.03<q[2]<.040 and q[1]>-.012): continue
            if any(np.linalg.norm(p-z)<.0165*k*(60/n)**.5 for z in ok): continue
            ok.append(p)
        ok.sort(key=lambda p:p[2])
        for i,p in enumerate(ok):
            LL=L*r.uniform(.085,.125)*(1.15 if style in('mop','part') else 1); M=8; q=p.copy(); pts=[];nr=[]; ph=r.uniform(-1,1)
            for j in range(M):
                g=gr(q); u=(q-A((0,0,s.zc)))/k; t=j/(M-1); 
                if j>2 and ((u[1]<-.040 and u[2]<(.047 if style=='mop' else .060)) or u[2]<-.085): break
                pts.append(q+g*k*(.002+lift*(.010*t**2.2+.0035*math.sin(math.pi*t)))); nr.append(g); tg=field(u,t)+A((ph*.12*np.linalg.norm(field(u,t)),0,0)); tg=tg-g*(tg@g); tg/=np.linalg.norm(tg)+1e-9; q=q+tg*LL*k/(M-1); q=q-gr(q)*f(q[None])[0]
            if len(pts)<4: continue
            K=len(pts); t=np.linspace(0,1,K); ww=w*r.uniform(.8,1.25)*k; W=ww*np.sin(math.pi*np.clip(.18+t*.80,0,1))**.7; W[-1]=ww*.06; v,t_,S=tube(pts,W,W*.62,nr,6); rt=np.concatenate([np.repeat(t,6),[0,1]]); s.parts.append((HAIR,v,t_,['Head'],-1,None,'lock',np.clip((.52+.30*rt+.24*S)*r.uniform(.88,1.06),0,1)))
    def whiskers(s,L=.06,n=26,w=.012,seed=0,must=1.):
        P,k=s.P,s.hk; r=np.random.default_rng(seed); f=s.facef
        def gr(p): g=A([f((p+.003*e)[None])[0]-f((p-.003*e)[None])[0] for e in np.eye(3)]); return g/(np.linalg.norm(g)+1e-9)
        for i in range(n):
            u=(i+.5)/n*2-1; row=i%3; a=u*1.35; p=P(math.sin(a)*.085,-math.cos(a)*.13+.01,-.052-.050*(1-abs(u))**.6-.012*row*(1-abs(u))+ .030*max(0,abs(u)-.6)); 
            for _ in range(8): p=p-gr(p)*f(p[None])[0]
            ll=L*(1-.62*abs(u))*r.uniform(.85,1.1)+.018; pts=[];nr=[]; q=p.copy(); g0=gr(p); M=7
            for j in range(M):
                t=j/(M-1); pts.append(q+g0*k*(.004+.004*math.sin(math.pi*t))); nr.append(g0*(1-t*.3)+A((0,-.3*t,0))); d=A((-u*.55*t-.0*u,-.10+.25*t,-1.)); d=d-g0*min(0,(d@g0))*(1-t); d/=np.linalg.norm(d); q=q+d*ll*k/(M-1)
            t=np.linspace(0,1,M); W=w*k*np.sin(math.pi*np.clip(.25+t*.73,0,1))**.7; W[-1]*=.2; v,t_,S=tube(pts,W,W*.7,nr,6); s.parts.append((HAIR,v,t_,['Head'],-1,None,'lock',np.clip(.55+.22*np.concatenate([np.repeat(t,6),[0,1]])+.22*S,0,1)))
        if must:
            for sg in(-1,1):
                for b in range(2):
                    pts=[];nr=[]
                    for t in np.linspace(0,1,7):
                        p=P(sg*(.003+.034*t),-.13,-.0500-.003*b-.016*t**1.8-.004*b*t); 
                        for _ in range(20): p=p+A((0,1,0))*f(p[None])[0]*.8
                        g=gr(p); pts.append(p+g*.0025*k); nr.append(g)
                    t=np.linspace(0,1,7); W=.0068*must*k*np.sin(math.pi*np.clip(.3+t*.68,0,1))**.8; v,t_,S=tube(pts,W,W*.8,nr,6); s.parts.append((HAIR,v,t_,['Head'],-1,None,'lock',.66+.24*S))
    def cap2(s,style,n=1100,zmax=9):
        """the plain under-shape the locks lie on"""
        P,k=s.P,s.hk; m=lambda q:q*k
        def f(p):
            d=s.skull(p,m(.0125)); face=ell(p,P(0,-.108,-.026),A((.069,.084,.098))*k); d=sub(m(.012),d,face); d=np.maximum(d,-(p[...,2]-P(0,0,-.050)[2]+p[...,1]*.30)); q=A(p); q[...,0]=np.abs(q[...,0]); d=sub(m(.006),d,ell(q,P(.090,-.004,-.010),A((.026,.026,.036))*k))
            if style=='sides': d=np.maximum(d,p[...,2]-P(0,0,.036)[2]); 
            if style in('part','mop'): d=su(m(.02),d,ell(p,P(0,.045,-.035),A((.078,.056,.062))*k)); d=sub(m(.010),d,face)
            if style=='bun': d=su(m(.008),d,ell(p,P(0,.120,.040),A((.046,.040,.044))*k))
            if style=='braid': d=su(m(.006),d,*[ell(p,P(.010*(-1)**i,.098+.004*math.sin(i),-.055-.036*i),A((.032-.0022*i,.026-.0018*i,.030-.001*i))*k) for i in range(7)],ell(p,P(0,.09,-.318),A((.014,.012,.030))*k))
            return d
        s.hairf=f; s.add(HAIR,f,P(-.13,-.14,-.38 if style=='braid' else -.24),P(.13,.18,.16),m(.0055),n,['Head','Head','Chest'] if style=='braid' else ['Head'],.7)
    def paint(s,name,stubble=0.,seed=0,red=1.,frk=0.):
        F=s.F; fem,age=F['fem'],F['age']; k=s.hk; v,_t=mesh(s.facef,s.P(-.1,-.15,-.21),s.P(.1,.125,.14),.004*k,10**9); uv=s.fuv(v); Wd,Hd=1024,768; gy,gx=np.mgrid[0:Hd:4,0:Wd:4]; q=griddata(uv,(v-A((0,0,s.zc)))/k,((gx+.5)/Wd,1-(gy+.5)/Hd),method='nearest'); q=np.stack([N.zoom(N.gaussian_filter(q[...,i],1.),4,order=1)[:Hd,:Wd] for i in range(3)],-1); x,y,z=q[...,0],q[...,1],q[...,2]; ax=np.abs(x); r=np.random.default_rng(seed); front=1/(1+np.exp((y+.035)/.008))
        G=lambda cx,cz,sx,sz:np.exp(-((ax-cx)/sx)**2-((z-cz)/sz)**2)*front; c=np.ones((Hd,Wd,3))*A((.90,.875,.86))
        def tint(m,t,a): nonlocal c; c=c*(1-(m*a)[...,None])+c*A(t)*(m*a)[...,None]
        def noise(sx,sy): n=N.gaussian_filter(r.normal(size=(Hd,Wd)),(sy,sx)); return n/n.std()
        b1,b2,b3=noise(26,10),noise(9,20),noise(60,50); br=lambda b:np.clip(.5+b*.9,0,1)                 # broad brush marks, two ways
        tint(br(b1),(1.05,.985,.93),.55); tint(br(b2),(.955,.94,.965),.5); tint(np.clip(b3*.4+.4,0,1),(1.02,.95,.93),.6)
        tint(np.clip((z-.040)/.03,0,1)*front,(1.05,1.01,.90),.6); tint(np.clip((-z-.055)/.04,0,1)*front,(.93,.95,1.0),.5+.2*(not fem))
        ez=G(.0345,.006,.027,.019); tint(ez,(.84,.70,.72),.62); tint(G(.034,-.0155,.018,.005),(.84,.78,.86),.35+.3*age)
        tint(G(.050,-.030,.021,.017),(1.06,.68,.60),.62*red); ny=-.027; tint(G(0,ny,.017,.014),(1.05,.68,.60),.62*red); tint(np.exp(-((ax-.083)/.012)**2)*(np.abs(z)<.05),(1.04,.66,.60),.6)
        tint(G(0,-.079,.018,.004),(.78,.68,.70),.5); tint(G(.021,-.044,.006,.016),(.84,.70,.70),.3+.4*age); tint(G(0,-.092,.016,.007),(.86,.80,.84),.4)
        mw=.0245*F['mouth']; sm=F['smile']; zz=z+.0668-sm*np.clip(ax/mw,0,1.2)**2*1.3; w=np.clip(1-(ax/mw)**2,0,1); up=(.0088*w**.7*(1-.22*np.exp(-(ax/.004)**2)))*F['lip']; lo=.0125*w**.7*F['lip']; lp=np.clip(np.minimum((up-zz)/.0011,(zz+lo)/.0013)+.5,0,1)*(ax<mw)*front; lp=N.gaussian_filter(lp,1.5); tint(lp,(.90,.50,.47) if fem else (.90,.62,.57),.95 if fem else .8); tint(lp*(zz<-.003)*np.exp(-((ax-.004)/.010)**2),(1.12,1.1,1.1),.5); tint(np.exp(-(zz/.0016)**2)*(ax<mw*1.06)*front,(.40,.24,.24),.9)
        if stubble:
            j=np.clip((-z-.026)/.016,0,1)*np.clip((.045-y)/.03,0,1)*np.clip((.10+z+.03)/.02,0,1)*np.clip((.075-ax)/.01+1,0,1); j*=1-np.exp(-((ax-.050)/.022)**2-((z+.034)/.018)**2); j=np.clip(np.maximum(j,G(0,-.047,.030,.007))*(1-lp),0,1); j=np.clip(j*(1+.25*b2),0,1); tint(j,(.66,.68,.76),stubble)
        if age:
            for wz in(.050,.062,.074): w_=np.exp(-((z-wz-.003*np.sin(x*55+wz*300))/.0014)**2)*(ax<.042)*front; tint(w_,(.66,.52,.50),.75)
            for a_ in(-.4,0,.4): w_=np.exp(-(((z-.004)-(ax-.055)*a_)/.0012)**2)*((ax>.056)&(ax<.070))*front; tint(w_,(.68,.54,.52),.7)
        for i in range(int(60*frk)): 
            fx,fz=r.normal(0,.030),r.normal(-.018,.012); tint(np.exp(-((x-fx)/.0013)**2-((z-fz)/.0013)**2)*front,(.74,.56,.46),.7)
        c=np.clip(c,0,1); Image.fromarray((c*255).astype('uint8')).save(f'{HERE}/tex/face_{name}.jpg',quality=90); h=N.gaussian_filter(b1*.5+b2*.5,1.2); dx=(np.roll(h,-1,1)-np.roll(h,1,1))*1.6; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*1.6; nn=np.stack([-dx,dy,np.ones_like(h)],-1); nn/=np.linalg.norm(nn,axis=-1,keepdims=True); Image.fromarray(((nn*.5+.5)*255).astype('uint8')).resize((512,384)).save(f'{HERE}/tex/face_{name}_n.jpg',quality=88)
def eye_tex():
    n=384; g=(np.arange(n)+.5)/n*2-1; X,Y=np.meshgrid(g,-g); r=np.hypot(X,Y); a=np.arctan2(Y,X); st=lambda x,e0,e1:(lambda t:t*t*(3-2*t))(np.clip((x-e0)/(e1-e0),0,1))
    c=np.ones((n,n,3))*A((.93,.905,.87)); c*=(1-.36*st(Y,.10,.62))[...,None]; c*=(1-.22*st(np.abs(X),.55,1.))[...,None]
    R=.56; ir=A((.36,.23,.11))+(A((.74,.52,.24))-A((.36,.23,.11)))*st(-Y+.15*np.sin(a*9),-.25,.5)[...,None]; ir=ir*(1-.62*st(r/R,.80,1.))[...,None]; m=st(-r,-R-.02,-R+.02)[...,None]; c=c*(1-m)+ir*(1-.30*st(Y,-.05,.45))[...,None]*m; m=st(-r,-.26,-.23)[...,None]; c=c*(1-m)+.035*m
    for hx,hy,hr,h in((-.18,.20,.11,1.),(.20,-.22,.06,.35)): m=st(-np.hypot(X-hx,Y-hy),-hr-.02,-hr+.02)[...,None]*h; c=c*(1-m)+m
    Image.fromarray((np.clip(c,0,1)*255).astype('uint8')).save(HERE+'/tex/eye.jpg',quality=92)
