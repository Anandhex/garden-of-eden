# People, from nothing: each layer (skin, cloth, leather, hair...) is a sum of soft shapes, meshed, thinned, weighted to one skeleton.
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from mb import *; from skimage.measure import marching_cubes; import json
from scipy.spatial import cKDTree
reset(); A=np.array
SKIN,MAIN,SECOND,LEATHER,HAIR,LINEN,DARK,METAL=range(8)
def cap(p,a,b,r0,r1=None):
    a,b=A(a,float),A(b,float); r1=r0 if r1 is None else r1; d=b-a; t=np.clip(((p-a)@d)/(d@d),0,1); return np.linalg.norm(p-a-t[...,None]*d,axis=-1)-(r0+(r1-r0)*t)
def ell(p,c,r): r=A(r,float); q=(p-A(c))/r; k=np.linalg.norm(q,axis=-1); k2=np.linalg.norm(q/r,axis=-1)+1e-9; return k*(k-1)/k2
def su(k,*d):
    o=d[0]
    for e in d[1:]: h=np.clip(.5+.5*(e-o)/k,0,1); o=e*(1-h)+o*h-k*h*(1-h)
    return o
def sub(k,a,b): h=np.clip(.5-.5*(a+b)/k,0,1); return a*(1-h)-b*h+k*h*(1-h)
def skirt(p,z0,z1,r0,r1,folds=9,amp=.12,cy=0.,ph=0.,hollow=True):
    """cone from z0 (top) to z1 (hem), radii (x,y) at each"""
    t=np.clip((z0-p[...,2])/(z0-z1),0,1); e=t**.8; th=np.arctan2(p[...,1]-cy,p[...,0]); w=1+amp*t**1.4*(np.cos(folds*th+ph+1.5*t)*.7+.3*np.cos((folds-4)*th+2)); rx_=(r0[0]+(r1[0]-r0[0])*e)*w; ry_=(r0[1]+(r1[1]-r0[1])*e)*w
    q=np.hypot(p[...,0]/rx_,(p[...,1]-cy)/ry_); d=(q-1)*np.minimum(rx_,ry_)*.9; o=np.maximum(np.maximum(d,p[...,2]-z0),z1-p[...,2])
    if hollow: o=np.maximum(o,-np.maximum(d+.028,p[...,2]-(z1+.10)))
    return o
def mesh(f,lo,hi,h,target):
    lo,hi=A(lo,float),A(hi,float); n=np.ceil((hi-lo)/h).astype(int)+1; g=np.stack(np.meshgrid(*[lo[i]+h*np.arange(n[i]) for i in range(3)],indexing='ij'),-1); d=f(g)
    v,t,_,_=marching_cubes(d,0,spacing=(h,)*3,gradient_direction='descent'); v=v+lo
    me=bpy.data.meshes.new('t'); me.from_pydata(v.tolist(),[],t.tolist()); o=bpy.data.objects.new('t',me); bpy.context.scene.collection.objects.link(o)
    m=o.modifiers.new('s','SMOOTH'); m.factor=.5; m.iterations=1
    m=o.modifiers.new('d','DECIMATE'); m.ratio=min(1,target/len(t)); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    V=np.array([x.co[:] for x in e.vertices]); T=np.array([list(q.vertices) for q in e.polygons]); bpy.data.objects.remove(o); return V,T
class Body:
    def __init__(s,H=1.76,sh=.185,hip=.10,girth=1.,head=1.,chest=1.,fem=0.):
        k=H/1.76; s.k=k; s.fem=fem; s.head=head; s.H=H; Z=lambda z:z*k
        s.sh=sh*k; hx=hip*k; a=math.radians(47); D=A((math.cos(a),0,-math.sin(a))); 
        J=dict(Hips=(0,0,Z(.96)),Spine=(0,.005,Z(1.08)),Chest=(0,.01,Z(1.25)),Neck=(0,.012,Z(1.475)),Head=(0,.0,Z(1.555)),Top=(0,0,Z(1.76)))
        up=A((s.sh,.01*k,Z(1.400))); el=up+D*.275*k; wr=el+D*.245*k+A((0,-.02*k,0)); fi=wr+D*.16*k
        for sd,sg in(('Left',1),('Right',-1)):
            m=A((sg,1,1.)); J[sd+'Shoulder']=A((.035*sg*k,.01,Z(1.43))); J[sd+'UpperArm']=up*m; J[sd+'LowerArm']=el*m; J[sd+'Hand']=wr*m; J[sd+'HandEnd']=fi*m
            J[sd+'UpperLeg']=A((hx*sg,0,Z(.91))); J[sd+'LowerLeg']=A((hx*sg*1.02,-.012*k,Z(.49))); J[sd+'Foot']=A((hx*sg*1.05,.022*k,Z(.085))); J[sd+'FootEnd']=A((hx*sg*1.12,-.13*k,Z(.03)))
        s.J={a:A(b,float) for a,b in J.items()}; s.g=girth*k; s.ch=chest; s.hx=hx; s.zc=Z(1.555)+.095*k*head-(.022 if H<1.4 else 0); s.parts=[]
    def torso(s,p,o=0.):
        J,g,k,f=s.J,s.g,s.k,s.fem; z=lambda q:q*k
        d=su(.07*k, ell(p,(0,.012,z(1.31)),(s.sh*.86*s.ch+o,.112*g+o,.19*k+o)), ell(p,(0,.0,z(1.09)),((.128-.022*f)*g+o,(.098-.008*f)*g+o,.17*k+o)), ell(p,(0,.012,z(.945)),((.145+.018*f)*g+o,(.112+.012*f)*g+o,.13*k+o)), cap(p,J['LeftUpperArm']*A((.86,1,1)),J['RightUpperArm']*A((.86,1,1)),.054*g+o), cap(p,(0,.018,z(1.40)),(0,.012,z(1.49)),.075*g+o,.058*g+o),*[cap(p,(sx*.045*k,.02,z(1.455)),(sx*s.sh*.86,.014,z(1.415)),.040*g+o,.045*g+o) for sx in(-1,1)])
        if f: d=su(.035*k,d,*[ell(p,(sx*.066*k,-.082*g,z(1.30)),(.062*g+o,.052*g+o,.062*g+o)) for sx in(-1,1)])
        return d
    def arm(s,p,o=0.,a=0.,b=1.,cuff=0.):
        J,g=s.J,s.g; e=[]
        for sd in('Left','Right'):
            U,E,W=J[sd+'UpperArm'],J[sd+'LowerArm'],J[sd+'Hand']; e.append(su(.03,cap(p,U,E,.047*g+o,.038*g+o),cap(p,E,E+(W-E)*b,.038*g+o,(.028+.010*(1-b))*g+o+cuff)))
        return np.minimum(*e)
    def leg(s,p,o=0.,z0=0.,lo=1.):
        J,g=s.J,s.g; e=[]
        for sd in('Left','Right'):
            U,K,F=J[sd+'UpperLeg'],J[sd+'LowerLeg'],J[sd+'Foot']; e.append(su(.035,cap(p,U,K,.083*g+o,.054*g+o),cap(p,K,K+(F-K)*lo,.052*g+o,.036*g+o),ell(p,K*.62+F*.38+A((0,.018,0)),(.05*g+o,.055*g+o,.11*s.k+o))))
        return np.minimum(*e)
    def add(s,reg,f,lo,hi,h,n,bones=None,ao=1.): 
        V,T=mesh(f,lo,hi,h,n); s.parts.append((reg,V,T,bones,ao,f))
    def hands(s,n=420):
        J,g=s.J,s.g
        def f(p):
            e=[]
            for sd,sg in(('Left',1),('Right',-1)):
                W,F=J[sd+'Hand'],J[sd+'HandEnd']; d=(F-W); L=np.linalg.norm(d); d=d/L; y=A((0,1,0.)); 
                q=[cap(p,W-d*.03,W+d*.03,.027*g,.026*g),cap(p,W+d*.035+y*.018,W+d*.075+y*.02,.02*g,.018*g),cap(p,W+d*.035-y*.012,W+d*.078-y*.018,.021*g,.018*g)]
                n_=np.cross(d,y)*sg
                for i in range(4): yy=(-.028+.0185*i)*g; l=[.066,.078,.072,.055][i]*g; q.append(cap(p,W+d*.078*g+y*yy,W+d*(.078*g+l)+y*yy*1.1+A((-.012*sg,0,-.004)),.0098*g,.0078*g))
                q.append(cap(p,W+d*.03-y*.022,W+d*.075-y*.052,.0125*g,.0095*g)); e.append(su(.010,*q))
            return np.minimum(*e)
        W=J['LeftHand']; F=J['LeftHandEnd']
        for sd,sg in(('Left',1),('Right',-1)): 
            a,b=J[sd+'Hand'],J[sd+'HandEnd']; s.add(SKIN,f,np.minimum(a,b)-.06,np.maximum(a,b)+.06,.0055,n,[sd+'Hand',sd+'LowerArm'])
    def fuv(s,v): k=s.hk; return np.stack([.5+np.arctan2(v[:,0],-(v[:,1]-.004*k))/(2*math.pi),(v[:,2]-(s.zc-.21*k))/(.345*k)],1)
    def paint(s,name,fem=0,age=0,stubble=0.,brow=1.,seed=0,red=1.):
        """the skin itself: worked out for every point of the face from where it lies, not drawn"""
        from scipy.interpolate import griddata; from scipy import ndimage as N; from PIL import Image
        part=[q for q in s.parts if len(q)>6 and q[6]=='face'][0]; k=s.hk; v,_t=mesh(s.facef,s.P(-.1,-.135,-.21),s.P(.1,.125,.135),.004*k,10**9); uv=s.fuv(v); Wd,Hd=1024,768; gy,gx=np.mgrid[0:Hd:4,0:Wd:4]; q=griddata(uv,(v-A((0,0,s.zc)))/k,((gx+.5)/Wd,1-(gy+.5)/Hd),method='nearest'); q=np.stack([N.zoom(N.gaussian_filter(q[...,i],1.),4,order=1)[:Hd,:Wd] for i in range(3)],-1); x,y,z=q[...,0],q[...,1],q[...,2]; ax=np.abs(x); r=np.random.default_rng(seed); front=1/(1+np.exp((y+.035)/.008))
        n1=N.gaussian_filter(r.normal(size=(Hd,Wd)),1.1); n1/=n1.std(); n2=N.gaussian_filter(r.normal(size=(Hd,Wd)),9); n2/=n2.std(); n3=N.gaussian_filter(r.normal(size=(Hd,Wd)),30); n3/=n3.std(); G=lambda cx,cz,sx,sz:np.exp(-((ax-cx)/sx)**2-((z-cz)/sz)**2)*front
        c=np.ones((Hd,Wd,3))*A((.86,.84,.83)); h=-.10*n1
        def tint(m,t,a): nonlocal c; c=c*(1-(m*a)[...,None])+c*A(t)*(m*a)[...,None]
        tint(np.clip(.5+n3*.3,0,1),(1.03,.95,.92),.8); tint(np.clip(.5+n2*.3,0,1),(.97,.95,.95),.7); tint(np.clip(n1*.25+.4,0,1),(.93,.91,.90),.6)
        tint(G(.044,-.030,.022,.020),(1.04,.74,.68),.42*red); tint(G(0,-.024,.015,.016),(1.03,.76,.70),.45*red); tint(G(.078,-.004,.014,.03)+0*z,(1.02,.76,.70),.6); tint(G(0,-.098,.02,.012),(1.02,.86,.82),.5)
        tint(G(.0305,.004,.024,.013),(.90,.76,.73),.45); tint(G(.029,-.010,.015,.005),(.90,.80,.80),.25); lash=np.exp(-((z-.006-.0052*np.sqrt(np.clip(1-((ax-.0305)/.0155)**2,0,1)))/.0014)**2)*(np.abs(ax-.0305)<.0165)*front; tint(lash,(.18,.14,.13),.85+.1*fem)
        up=.0050*np.clip(1-(ax/.024)**2,0,1)**.6*(1+.45*np.exp(-((ax-.006)/.005)**2)-.30*np.exp(-(ax/.0025)**2)); lo=.0082*np.clip(1-(ax/.022)**2,0,1)**.6; zz=z+.0592; lp=np.clip(np.minimum((up-zz)/.0012,(zz+lo)/.0014)+.5,0,1)*(ax<.0245)*front; lp=N.gaussian_filter(lp,1.6); tint(lp,(.95,.58,.55) if fem else (.93,.68,.64),.9); lines=np.sin(x*2600+n2*1.5); h=h-lp*.10*(lines>.4); tint(np.exp(-(zz/.0013)**2)*(ax<.025)*front,(.42,.30,.30),.85)
        if stubble:
            j=np.clip((-z-.030)/.018,0,1)*np.clip((.10-(-z-.03))/.03,0,1)*np.clip((.030-y)/.03,0,1); j=np.maximum(j*np.clip(1.4-(np.exp(-((ax-.045)/.02)**2-((z+.035)/.018)**2)*2),0,1),G(0,-.046,.030,.007)); j=j*(1-lp); sp=(N.gaussian_filter(r.normal(size=(Hd,Wd)),.8)>.33); tint(np.clip(j,0,1),(.80,.80,.84),stubble*.8); tint(np.clip(j,0,1)*sp,(.52,.48,.47),stubble*.8)
        im=np.zeros((Hd,Wd)); from PIL import ImageDraw; I=Image.new('L',(Wd*2,Hd*2),0); D_=ImageDraw.Draw(I)            # brow hairs, one stroke each
        for sg in(-1,1):
            for i in range(int(230*brow)):
                t=r.random(); bx=.010+.043*t; bz=.0285+.0075*math.sin(math.pi*min(1,t*.86+.05))-.0045*max(0,t-.7)/.3+r.normal(0,.0019*(1-.55*t)*brow); pt=A([[sg*bx*k,-.093*k+.42*k*max(0,bx-.02)**1.35,s.zc+bz*k],[sg*(bx+.0065)*k,-.093*k+.42*k*max(0,bx-.014)**1.35,s.zc+(bz+.0042*(1-1.5*t))*k]]); u_=s.fuv(pt); D_.line([(u_[0,0]*Wd*2,(1-u_[0,1])*Hd*2),(u_[1,0]*Wd*2,(1-u_[1,1])*Hd*2)],fill=int(r.uniform(150,255)),width=2)
        im=np.array(I.resize((Wd,Hd),Image.LANCZOS))/255.; tint(im,(.24,.18,.15) if not age else (.8,.8,.8),.95)
        if age:
            for wz in(.052,.064,.076): w_=np.exp(-((z-wz-.003*np.sin(x*60+wz*300))/.0016)**2)*(ax<.045)*front; h-=w_*1.6; tint(w_,(.80,.70,.68),.6)
            for a_ in(-.35,0,.35): dd=(z-.004)-(ax-.049)*a_*1.2; w_=np.exp(-(dd/.0012)**2)*((ax>.049)&(ax<.066))*front; h-=w_*1.2; tint(w_,(.82,.72,.70),.5)
        nl=np.exp(-((ax-.021-.5*(-.028-z))/.0022)**2)*((z<-.026)&(z>-.056))*front; tint(nl,(.86,.72,.70),.35+.5*age); h-=nl*(.3+1.2*age)
        for i in range(r.integers(1,5)): tint(np.exp(-((x-r.uniform(-.05,.05))/.0011)**2-((z-r.uniform(-.09,.07))/.0011)**2)*front,(.45,.34,.30),.8)
        c=np.clip(c,0,1); Image.fromarray(np.clip(c*255,0,255).astype('uint8')).save(f'{HERE}/tex/face_{name}.jpg',quality=88); h=N.gaussian_filter(h,.6); kx=1.3; dx=(np.roll(h,-1,1)-np.roll(h,1,1))*kx; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*kx; nn=np.stack([-dx,dy,np.ones_like(h)],-1); nn/=np.linalg.norm(nn,axis=-1,keepdims=True); Image.fromarray(((nn*.5+.5)*255).astype('uint8')).resize((512,384)).save(f'{HERE}/tex/face_{name}_n.jpg',quality=88)
    def cards(s,n,L,w=.017,seed=0,mode='down',lift=.002,back=0.):
        """locks of hair laid along the hair's own surface"""
        r=np.random.default_rng(seed); f=s.hairf; k=s.hk; P=s.P; V=[];T=[];U=[]; h=.004
        def gr(p): g=A([f((p+h*e)[None])[0]-f((p-h*e)[None])[0] for e in np.eye(3)]); return g/(np.linalg.norm(g)+1e-9)
        crown=P(.012,.045,.118)
        for i in range(int(n*1.8)):
            a=r.uniform(0,2*math.pi); el=math.asin(r.uniform(-.15 if mode!='bun' else -.4,1)); d=A((math.cos(el)*math.cos(a),math.cos(el)*math.sin(a),math.sin(el))); p=P(0,.015,.03)+d*.12*k
            for _ in range(5): p=p-gr(p)*f(p[None])[0]
            if abs(f(p[None])[0])>.004 : continue
            pts=[];LL=L*r.uniform(.65,1.15)*k; sN=6; q=p.copy()
            for j in range(sN+1):
                rel=(q-A((0,0,s.zc)))/k
                if rel[1]<-.058 and rel[2]<.062: break
                nr=gr(q); pts.append((q+nr*(lift*k+.0035*k*(j/sN)**2*r.uniform(0,1.6)),nr)); 
                if mode=='bun': tg=P(0,.112,.035)-q
                else: tg=(q-crown); tg=tg/(np.linalg.norm(tg)+1e-6)+A((0,back,-.55-.9*(j/sN)))
                tg=tg-nr*(tg@nr); tg/=np.linalg.norm(tg)+1e-9; q=q+tg*LL/sN; q=q-gr(q)*f(q[None])[0]*.9
            if len(pts)<4: continue
            sN=len(pts)-1; k0=len(V); ww=w*k*r.uniform(.7,1.3); fl=r.random()<.5
            for j,(q,nr) in enumerate(pts):
                t=pts[min(j+1,sN)][0]-pts[max(j-1,0)][0]; t/=np.linalg.norm(t)+1e-9; sd=np.cross(nr,t); e=ww*(.55+.45*math.sin(math.pi*min(1,.25+j/sN*.8)))
                for m_ in(-1,1): V.append(q+sd*m_*e*.5-nr*.0012*k); U.append((.5+m_*.5*(-1 if fl else 1),j/sN))
            for j in range(sN): a_=k0+j*2; T+=[[a_,a_+1,a_+3],[a_,a_+3,a_+2]]
        s.parts.append((HAIR,A(V),A(T),['Head'] if L<.2 else ['Head','Chest'],.95,s.hairf,'hair',A(U)))
    def forearm(s,n=300):
        for sd in('Left','Right'):
            a,b=s.J[sd+'LowerArm'],s.J[sd+'Hand']; s.add(SKIN,lambda p,a=a,b=b:cap(p,a,b,.038*s.g,.026*s.g),np.minimum(a,b)-.06,np.maximum(a,b)+.06,.009,n,[sd+'Hand',sd+'LowerArm',sd+'UpperArm'])
    def boots(s,top=.30,n=700):
        J,g,k=s.J,s.g,s.k
        for sd in('Left','Right'):
            K,F,E=J[sd+'LowerLeg'],J[sd+'Foot'],J[sd+'FootEnd']; tp=K+(F-K)*(1-(top*k-F[2])/(K[2]-F[2]))
            def f(p):
                d=su(.03,cap(p,F+A((0,.012,-.03*k)),E+A((0,.02,.014*k)),.046*g,.038*g),cap(p,F,tp,.047*g,.062*g),cap(p,E+A((0,.05,.03*k)),F,.042*g,.045*g)); d=np.maximum(d,.0-p[...,2]); d=np.maximum(d,p[...,2]-tp[2]); 
                return np.minimum(np.minimum(d,np.maximum(d-.007,p[...,2]-.022*k)),np.maximum(d-.008,np.abs(p[...,2]-tp[2]+.02)-.018))
            s.add(LEATHER,f,A((min(F[0],E[0])-.09,E[1]-.07,-.01)),A((max(F[0],E[0])+.09,.13,tp[2]+.03)),.008,n,[sd+'Foot',sd+'LowerLeg'])
    def face(s,n=6500,fem=0,age=0,jaw=1.,nose=1.):
        k=s.k*s.head; zc=s.zc; P=lambda x,y,z:A((x*k,y*k,zc+z*k)); s.P=P; s.hk=k; m=lambda q:q*k
        def skull(p,o=0): return su(m(.03),ell(p,P(0,.014,.032),A((.076,.096,.093))*k+o),ell(p,P(0,-.012,-.025),A((.065,.074,.088))*k+o))
        s.skull=skull
        def f(p):
            q=A(p); q[...,0]=np.abs(q[...,0]); E=(.0305,-.0785,.006)
            d=su(m(.03),skull(p),ell(p,P(0,-.030,-.080),A((.046*jaw,.050,.034))*k))
            d=su(m(.016),d,ell(p,P(0,-.070,-.099),A((.019*jaw,.015,.014))*k),cap(q,P(.040*jaw,-.020,-.082),P(.060,.012,-.045),m(.018)))
            d=su(m(.020),d,ell(q,P(.040,-.058,-.026),A((.022,.020,.020))*k),ell(q,P(.040,-.042,-.052),A((.027,.030,.036))*k))
            d=su(m(.012),d,cap(q,P(.012,-.088,.031),P(.046,-.070,.029),m(.0125-.003*fem),m(.010)))
            d=sub(m(.014),d,ell(q,P(.032,-.099,.004),A((.019,.017,.0125))*k))
            d=su(m(.010),d,cap(p,P(0,-.088,.018),P(0,-.109,-.022),m(.0078*nose),m(.0112*nose)),ell(q,P(.0105*nose,-.098,-.027),A((.0085,.0105,.0075))*k))
            d=su(m(.006),d,cap(q,P(0,-.0925,-.0535),P(.021,-.082,-.0555),m(.0066),m(.003)),cap(q,P(0,-.0915,-.0655),P(.017,-.083,-.0635),m(.0076+.001*fem),m(.0035)))
            d=sub(m(.004),d,cap(q,P(0,-.1005,-.0595),P(.024,-.0865,-.0585),m(.0026),m(.0015)))
            e=np.linalg.norm(q-P(*E),axis=-1)-m(.0166); d=su(m(.0035),d,e)
            open_=np.maximum(np.maximum(np.linalg.norm(q-P(E[0],-.0785,E[2]-.0100),axis=-1)-m(.0166+.0006*fem),np.linalg.norm(q-P(E[0]+.0005,-.0785,E[2]+.0112),axis=-1)-m(.0172)),p[...,1]-P(0,-.084,0)[1]); q2=(q-P(E[0],0,E[2]-.0004))/k; al=np.abs(q2[...,2])-(.0045+.0008*fem-.0006*age)*np.sqrt(np.clip(1-(q2[...,0]/.0150)**2,0,1))*(np.where(q2[...,2]>0,1.,.72)); d=np.maximum(d,-np.maximum(al*k,p[...,1]-P(0,-.083,0)[1]))
            d=su(m(.006),d,sub(m(.006),ell(q,P(.0785,.012,-.004),A((.010,.018,.030))*k),ell(q,P(.090,.004,-.002),A((.010,.011,.019))*k)))
            if age: d=sub(m(.008),d,cap(q,P(.024,-.092,-.030),P(.036,-.082,-.062),m(.0035)))
            return su(m(.03),d,cap(p,A((0,.018*s.k,s.J['Neck'][2]-.05*s.k)),P(0,.012,-.05),.056*s.g,.050*s.g*(1-.1*s.fem)))
        s.facef=f; s.add(SKIN,f,P(-.1,-.135,-.21),P(.1,.125,.135),m(.0030),n,['Head','Neck','Chest']); s.parts[-1]=(*s.parts[-1],'face')
        for sg in(-1,1):                                          # eyeballs, textured from the front
            c=P(sg*.0305,-.0785,.006); r=m(.0152); N=16; vs=[];ts=[];uv=[]
            for i in range(8):
                for j in range(N): a=math.pi*.62*i/7; q=2*math.pi*j/N; b=.045*(1-(i/2.2)**2 if i<2.2 else 0); vs.append(c+r*A((math.sin(a)*math.cos(q),-math.cos(a)*(1+b),math.sin(a)*math.sin(q)))); uv.append((.5+.5*(a/1.0)*math.cos(q),.5+.5*(a/1.0)*math.sin(q)))
            for i in range(7):
                for j in range(N): a,b_,c_,d_=i*N+j,i*N+(j+1)%N,(i+1)*N+(j+1)%N,(i+1)*N+j; ts+=[[a,b_,c_],[a,c_,d_]]
            s.parts.append((LINEN,A(vs),A(ts),['Head'],-1,None,'eye',A(uv)))
        s.add(HAIR,lambda p:np.minimum(cap(p,P(.014,-.0985,.0265),P(.034,-.0945,.0325),m(.0026),m(.0030)),cap(p,P(.034,-.0945,.0325),P(.052,-.075,.026),m(.0030),m(.0014))),P(.004,-.12,.01),P(.066,-.06,.05),m(.0024),90,['Head'],-1)
        V,T=s.parts[-1][1:3]; s.parts.append((HAIR,V*A((-1,1,1)),T[:,::-1],['Head'],-1,None))
    def hair(s,style,n=1300):
        P,k=s.P,s.hk; m=lambda q:q*k
        def strands(p,f=34,a=.0035): 
            th=np.arctan2(p[...,1]-.03*k,p[...,0]); return m(a)*(np.sin(f*th+ (p[...,2]-s.zc)*40/k)+.6*np.sin(17*th+2-(p[...,2]-s.zc)*25/k))
        def f(p):
            q=A(p); q[...,0]=np.abs(q[...,0]); d=s.skull(p,m(.015 if style!='shaved' else .006)); face=ell(p,P(0,-.105,-.030),A((.066,.080,.095))*k); d=sub(m(.022),d,face); d=np.maximum(d,-(p[...,2]-P(0,0,-.055 if style!='short' else -.035)[2]+ (p[...,1])*.25))
            if style=='bald': d=np.maximum(d,p[...,2]-P(0,0,.045)[2])
            if style in('long','braid'): d=su(m(.03),d,ell(p,P(0,.055,-.06),A((.078,.050,.125))*k)); d=sub(m(.02),d,cap(p,P(0,-.02,-.13),P(0,-.0,-.3),m(.055)))
            if style=='bob': d=su(m(.02),d,ell(p,P(0,.04,-.035),A((.086,.062,.075))*k)); d=sub(m(.012),d,face)
            if style=='bun': d=su(m(.012),d,ell(p,P(0,.112,.035),A((.042,.036,.040))*k))
            if style=='braid': d=su(m(.012),d,*[ell(p,P(0,.090+.006*math.sin(i),-.13-.034*i),A((.026-.0015*i,.023-.0015*i,.026))*k) for i in range(7)])
            if style=='short' and not getattr(s,'capped',0): d=su(m(.02),d,ell(p,P(.012,-.062,.108),A((.050,.040,.022))*k))
            return d+strands(p)
        s.hairf=f; s.add(HAIR,f,P(-.13,-.14,-.40 if style=='braid' else -.24),P(.13,.18,.16),m(.0055),n,['Head'] if style!='long' and style!='braid' else ['Head','Head','Chest'],.9)
    def beard(s,L=.05,n=600):
        P,k=s.P,s.hk; m=lambda q:q*k
        def f(p):
            q=A(p); q[...,0]=np.abs(q[...,0]); d=su(m(.018),cap(q,P(.066,-.004,-.03),P(.045,-.045,-.085),m(.013),m(.018)),cap(q,P(0,-.068,-.100),P(.045,-.045,-.085),m(.021),m(.018)),ell(p,P(0,-.060,-.105-L*.5),A((.036,.026,.022+L*.62))*k)); d=su(m(.006),d,cap(q,P(.004,-.1035,-.0445),P(.030,-.087,-.063),m(.0070),m(.0045)))
            return d+m(.0024)*np.sin(p[...,0]*420/k+p[...,2]*60/k)
        s.add(HAIR,f,P(-.095,-.14,-.17-L*1.2),P(.095,.04,.02),m(.0045),n,['Head'],.9)
    def tunic(s,hem,sleeve=1.,flare=1.35,o=.014,n=4600,folds=9,amp=.12,reg=MAIN,collar=True,belt=True):
        J,g,k=s.J,s.g,s.k; zw=1.04*k; r0=((.137-.02*s.fem)*g+o,(.106-.006*s.fem)*g+o); hr=(.165+.02*s.fem)*g; r1=(hr*flare,hr*flare*.86)
        def f(p):
            t=s.torso(p,o); t=np.maximum(t,(zw-.06*k)-p[...,2]); a=s.arm(p,o+.004,b=sleeve,cuff=.012); d=su(.035*k,t,a); d=su(.03*k,d,skirt(p,zw+.01,hem*k,r0,r1,folds,amp))
            if hem>.4: d=su(.03*k,d,np.maximum(np.maximum(s.leg(p,.024+o*.5),hem*k+.012-p[...,2]),p[...,2]-.92*k))
            z=p[...,2]; x,y=p[...,0],p[...,1]; d=d+.010*np.exp(-((z-zw-.01)/(.022*k))**2)-.007*np.exp(-((z-zw-.055*k)/(.030*k))**2)+.0040*np.sin(z*64/k+np.sin(x*22+y*9)*2.2+y*14)*np.exp(-((z-zw-.05)/(.09*k))**2)+.0026*np.sin(x*38+z*31+np.sin(z*17+y*30)*1.5); ex=np.abs(x)-J['LeftLowerArm'][0]; d=d+.0045*np.sin((np.abs(x)-z)*78/k)*np.exp(-(ex/(.075*k))**2)*(np.abs(x)>.25*k)
            d=sub(.014*k,d,cap(p,(0,-.030,1.515*k),(0,.01,1.64*k),.056*g)); 
            return d
        W=J['LeftHand']; s.add(reg,f,(-W[0]-.08,-.45*k,hem*k-.02),(W[0]+.08,.45*k,1.53*k),.0105,n)
        s.hem=hem; 0
        if belt:
            def b(p): return np.maximum(skirt(p,zw+.04*k,zw-.02*k,(r0[0]+.006,r0[1]+.006),(r0[0]+.010,r0[1]+.010),hollow=False,amp=0),-9)
            s.add(LEATHER,b,(-.24,-.2,zw-.05),(.24,.2,zw+.06),.0085,420,['Hips','Spine'])
            s.add(METAL,lambda p:ell(p,(0,-r0[1]-.009,zw+.01),(.021,.007,.021)),(-.05,-r0[1]-.05,zw-.04),(.05,-r0[1]+.02,zw+.06),.004,90,['Hips','Spine'])
    def trousers(s,n=1500,reg=SECOND,bt=.30): 
        z=s.k*1.0; s.add(reg,lambda p:np.maximum(s.leg(p,.010)+.004*np.sin(p[...,2]*55/s.k+p[...,0]*30),np.maximum(p[...,2]-.93*s.k,bt*s.k-p[...,2])),(-.3,-.2,.1*s.k),(.3,.2,z),.0095,n)
    def apron(s,z1,o=.03,n=900):
        k,g=s.k,s.g; zw=1.04*k; r0=((.137-.02*s.fem)*g+o,(.106-.006*s.fem)*g+o); hr=(.185)*g*1.66
        def f(p): return np.maximum(np.maximum(skirt(p,zw+.02,z1*k,r0,(hr*1.04,hr*.9),9,.12,hollow=False)-.004,-skirt(p,zw+.05,z1*k-.05,(r0[0]-.012,r0[1]-.012),(hr*1.04-.012,hr*.9-.012),9,.12,hollow=False)),np.maximum(p[...,1]+.03,np.abs(p[...,0])-.17*k))
        s.add(LINEN,f,(-.26,-.36,z1*k-.02),(.26,0,zw+.06),.0085,n)
    def build(s,name,lod=1.):
        NN=[];MI=[];V=[];T=[];R=[];W=[];C=[];U=[]; k0=0; J=s.J; B=[b for b in BONES]
        for part in s.parts:
            reg,v,t,bones,ao,f=part[:6]; tag=part[6] if len(part)>6 else ''
            if lod<1:
                if ao==-1 and tag!='eye': continue
                tg=max(24,int(len(t)*lod)); me=bpy.data.meshes.new('t'); me.from_pydata(v.tolist(),[],t.tolist()); o=bpy.data.objects.new('t',me); bpy.context.scene.collection.objects.link(o); q=o.modifiers.new('d','DECIMATE'); q.ratio=tg/len(t); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; v=A([x.co[:] for x in e.vertices]); t=A([list(x.vertices) for x in e.polygons]); bpy.data.objects.remove(o)
            fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); vn=np.zeros_like(v); [np.add.at(vn,t[:,i],fn) for i in range(3)]; vn/=np.linalg.norm(vn,axis=1,keepdims=True)+1e-12
            c=np.ones(len(v))
            if f is not None and lod>.5:                            # shading straight from the shape itself
                h_=.0016 if tag=='face' else .003; gr=np.stack([f(v+h_*A(e_))-f(v-h_*A(e_)) for e_ in np.eye(3)],1); gr/=np.linalg.norm(gr,axis=1,keepdims=True)+1e-12; ok_=(gr*vn).sum(1)>.35; vn=gr if tag=='hair' else np.where(ok_[:,None],gr,vn)
            if f is not None:                                     # shade creases: how open is the space just outside?
                c=np.clip(.45+.55*np.minimum(f(v+vn*.03)/.03,f(v+vn*.09)/.09),.4,1)
                for r2,_,_,b2,a2,f2,*_x in s.parts:
                    if f2 is not None and f2 is not f and a2!=-1: c=np.minimum(c,np.clip(.5+.5*f2(v+vn*.045)/.045,.42,1))
            if tag=='face': c=.55+.45*c
            if tag=='eye': c=c*.82
            nm=[b for b in(bones or B)]; D=np.stack([cap(v,J[b],J[E[b]],0.) for b in B],1); ok=A([b in nm for b in B]); D=np.where(ok[None],D,9)
            if bones is None and reg in(MAIN,LINEN,SECOND):        # sleeves near the ribs belong to the ribs, not the arm
                pass
            D-=D.min(1,keepdims=True); w=np.exp(-(D/.022/s.k)**1.15)
            if hasattr(s,'hem') and bones is None and reg in(MAIN,LINEN):
                z=v[:,2]; zw=.98*s.k; q=np.clip((zw-z)/(.34*s.k),0,1); q=q*q*(3-2*q); arm=(np.abs(v[:,0])>.33*s.k)&(z>.78*s.k); q[arm]=0; L=np.clip(.5+v[:,0]/(.16*s.k),0,1); L=L*L*(3-2*L); low=np.clip((.52*s.k-z)/(.35*s.k),0,1)
                sk=np.zeros_like(w); g=lambda b:B.index(b); lg=.80*q; lw=.42*low
                sk[:,g('Hips')]=1-lg; sk[:,g('LeftUpperLeg')]=lg*L*(1-lw); sk[:,g('RightUpperLeg')]=lg*(1-L)*(1-lw); sk[:,g('LeftLowerLeg')]=lg*L*lw; sk[:,g('RightLowerLeg')]=lg*(1-L)*lw
                a=np.clip((1.02*s.k-z)/(.06*s.k),0,1)*(~arm); w=w/w.sum(1,keepdims=True); w=w*(1-a[:,None])+sk*a[:,None]
            if bones is None and reg in(MAIN,):
                ss=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); K=s.k; z=v[:,2]; g=lambda b:B.index(b); q=np.zeros_like(w); up=z>.98*K; sp=ss(z,1.02*K,1.12*K); ch=ss(z,1.16*K,1.30*K); q[:,g('Hips')]=1-sp; q[:,g('Spine')]=sp*(1-ch); nk=ss(z,1.44*K,1.52*K); q[:,g('Chest')]=ch*(1-nk*.8); q[:,g('Neck')]=ch*nk*.8
                for sd,sg in(('Left',1),('Right',-1)):
                    Uj,Ej,Wj=J[sd+'UpperArm'],J[sd+'LowerArm'],J[sd+'Hand']; nn=A((.90*sg,0,-.43)); d_=(Ej-Uj)/np.linalg.norm(Ej-Uj); aw=ss((v-Uj)@d_+.25*(sg*(v[:,0])-Uj[0]*sg),-.045*K,.085*K)*np.where(np.abs(v[:,0])>.29*K,1,1-ss(cap(v,Uj,Wj,0.),.066*K,.105*K)); el=ss((v-Ej)@d_,-.045*K,.045*K); q*=(1-aw)[:,None]; q[:,g(sd+'UpperArm')]+=aw*(1-el); q[:,g(sd+'LowerArm')]+=aw*el
                w=w/w.sum(1,keepdims=True); m_=ss(z,.99*K,1.05*K)[:,None]; arm_=((np.abs(v[:,0])>.30*K)&(z>.78*K))[:,None]; m_=np.where(arm_,1,m_); w=w*(1-m_)+q*m_
            i4=np.argsort(-w,1)[:,4:]; np.put_along_axis(w,i4,0,1); w/=w.sum(1,keepdims=True)
            ax=np.abs(vn[:,0])>np.abs(vn[:,1])*1.3; U.append(np.stack([np.where(ax,v[:,1],v[:,0])/.5,v[:,2]/.5],1)); 
            if tag=='face': U[-1]=s.fuv(v)
            if tag=='eye': U[-1]=part[7] if lod==1 else np.zeros((len(v),2))+.5
            if tag=='hair': U[-1]=part[7]
            rg=np.full(len(v),reg)
            if tag=='trim':
                Wd=(v[:,2]<s.hem*s.k+.042*s.k)|(np.linalg.norm(v*A((1,1,1.))-np.where(v[:,:1]>0,J['LeftHand'][None],J['RightHand'][None]),axis=1)<.052*s.k); rg[Wd]=SECOND
            NN.append(vn); MI+=[dict(face=1,eye=2,hair=3).get(tag,0)]*len(t); V.append(v);T.append(t+k0);R+=list(rg);W.append(w);C.append(c);k0+=len(v)
        V,T,W,C,U,NN=[np.concatenate(q) for q in(V,T,W,C,U,NN)]
        arm=bpy.data.armatures.new(name+'_rig'); ao=bpy.data.objects.new(name+('_rig' if lod==1 else '_far_rig'),arm); bpy.context.scene.collection.objects.link(ao); bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
        for b in BONES:
            e=arm.edit_bones.new(b); e.head=J[b]; e.tail=J[E[b]]; e.roll=0
            if PAR[b]: e.parent=arm.edit_bones[PAR[b]]
        bpy.ops.object.mode_set(mode='OBJECT')
        me=bpy.data.meshes.new(name); me.from_pydata(V.tolist(),[],T.tolist()); me.polygons.foreach_set('use_smooth',[True]*len(T)); [me.materials.append(mat(q)) for q in('cloth','face_'+name,'eye','hair')]; me.polygons.foreach_set('material_index',MI); me.normals_split_custom_set_from_vertices(NN.tolist())
        li=T.reshape(-1); a=me.uv_layers.new(name='UVMap'); a.data.foreach_set('uv',U[li].reshape(-1)); a=me.uv_layers.new(name='Region'); a.data.foreach_set('uv',np.stack([(np.repeat(A(R)[T].max(1),3)+.5)/8,np.zeros(len(li))+.5],1).reshape(-1))
        c=me.color_attributes.new('Col','BYTE_COLOR','CORNER'); c.data.foreach_set('color',np.stack([C[li]]*3+[np.ones(len(li))],1).reshape(-1))
        o=bpy.data.objects.new(name+('' if lod==1 else '_far'),me); bpy.context.scene.collection.objects.link(o); o.parent=ao
        for j,b in enumerate(BONES):
            g=o.vertex_groups.new(name=b); 
            for i in np.nonzero(W[:,j]>.004)[0]: g.add([int(i)],float(W[i,j]),'REPLACE')
        m=o.modifiers.new('a','ARMATURE'); m.object=ao; INFO[o.name]=len(T); return ao,o
PAR=dict(Hips=None,Spine='Hips',Chest='Spine',Neck='Chest',Head='Neck'); E=dict(Hips='Spine',Spine='Chest',Chest='Neck',Neck='Head',Head='Top')
for q in('Left','Right'):
    for a,b,c in(('Shoulder','Chest','UpperArm'),('UpperArm',q+'Shoulder','LowerArm'),('LowerArm',q+'UpperArm','Hand'),('Hand',q+'LowerArm','HandEnd'),('UpperLeg','Hips','LowerLeg'),('LowerLeg',q+'UpperLeg','Foot'),('Foot',q+'LowerLeg','FootEnd')): PAR[q+a]=b; E[q+a]=q+c
BONES=list(PAR); INFO={}; OBJ=[]

def cowl(b,reg=SECOND):
    k,g=b.k,b.g
    def body(p,o): return su(.04*k,b.torso(p,o),b.arm(p,o+.004))
    def f(p):
        x,y,z=p[...,0],p[...,1],p[...,2]; a=np.arctan2(y,x); w=.004*np.sin(a*8+z*20)+.003*np.sin(a*5-z*45); sh=np.maximum(body(p,.034+.0)+w,-body(p,.017)); R=(.255+.008*np.sin(a*8))*k; sh=np.maximum(sh,np.sqrt(x*x+(y*1.1)**2+((z-1.50*k)*1.05)**2)-R)
        q=np.hypot(x/1.10,y-.014); roll=su(.012,*[np.hypot(q-(.074+.010*i+.004*np.sin(a*2+i*2))*g,(z-(1.500-.030*i+.012*np.sin(a+1.3*i)-.10*(-y)*(-1))*k)*.9)-.019*g for i in range(2)])
        return sub(.01,su(.018,sh,roll),cap(p,(0,-.01,1.44*k),(0,.0,1.7*k),.056*g))
    b.add(reg,f,(-.34,-.28,1.20*k),(.34,.30,1.60*k),.008,2400)
def cuffs(b):
    for sd in('Left','Right'):
        a,c=b.J[sd+'LowerArm'],b.J[sd+'Hand']; d=(c-a)/np.linalg.norm(c-a); b.add(LINEN,lambda p,c=c,d=d:cap(p,c-d*.012,c+d*.022,.031*b.g,.030*b.g),np.minimum(a,c)-.06,np.maximum(a,c)+.08,.006,130,[sd+'LowerArm'])
def man(name,hair,beard=0,hem=.66,stub=.5,seed=1,fz={},**k):
    b=Body(**{**dict(H=1.77),**k}); b.face(**{**dict(jaw=1.08,nose=1.08),**fz}); b.paint(name,stubble=stub,brow=1.15,seed=seed); b.hair(hair); beard and b.beard(beard); b.hands(620); b.boots(.34,900); b.trousers(); b.tunic(hem); cuffs(b); return b
def woman(name,hair,ap=True,seed=2,fz={},**k):
    b=Body(**{**dict(H=1.66,sh=.158,hip=.102,girth=.93,fem=1.,head=.985),**k}); b.face(**{**dict(fem=1,jaw=.88,nose=.88),**fz}); b.paint(name,fem=1,brow=.7,seed=seed); b.hair(hair); b.hands(620); b.boots(.16,500); b.tunic(.10,flare=1.62,amp=.10,folds=11,n=5200); cuffs(b); ap and b.apron(.32); return b
def fin(b,name): 
    for l in(1.,.2): a,o=b.build(name,l); OBJ.extend([a,o])
def hat(b,rim,h,reg): P,k=b.P,b.hk; b.add(reg,lambda p:su(.012,np.maximum(ell(p,P(0,.012,.062),A((.096,.114,h))*k),P(0,0,.055)[2]-p[...,2]),np.maximum(np.hypot(p[...,0],(p[...,1]-.012*k)*.9)-rim*k,np.abs(p[...,2]-P(0,0,.060)[2]+.10*np.hypot(p[...,0],p[...,1])**1.5)-.0055)),P(-.22,-.22,0),P(.22,.24,.24),.006,900,['Head'])
only=[a for a in sys.argv[1:] if a!='--']
def want(n): return not only or n in only
if want('man_a'): b=man('man_a','short',.02); b.cards(150,.085,seed=1); cowl(b); fin(b,'man_a')
if want('man_b'): b=man('man_b','bob',0,hem=.74,stub=.75,seed=5,fz=dict(jaw=1.0,nose=1.18),sh=.176,girth=.93); b.cards(130,.13,seed=2); hat(b,.170,.100,SECOND); fin(b,'man_b')
if want('woman_a'): b=woman('woman_a','bun',girth=1.0); b.cards(130,.16,mode='bun',seed=3); fin(b,'woman_a')
if want('woman_b'): b=woman('woman_b','braid',False,seed=8,fz=dict(jaw=.82,nose=.95)); b.cards(170,.20,seed=4); fin(b,'woman_b')
if want('child'): b=Body(H=1.2,sh=.158,hip=.088,girth=.98,head=1.25); b.face(fem=.6,jaw=.84,nose=.72); b.paint('child',fem=.5,brow=.5,seed=11,red=1.3); b.hair('bob'); b.cards(120,.11,seed=5); b.hands(400); b.boots(.28,500); b.trousers(900,bt=.24); b.tunic(.58,flare=1.5,n=3000); fin(b,'child')
if want('elder'): b=Body(H=1.70,sh=.168,girth=1.0); b.face(jaw=.98,nose=1.2,age=1); b.paint('elder',age=1,stubble=.2,brow=1.2,seed=13); b.hair('bald'); b.beard(.11,1300); b.hands(620); b.boots(.16,500); b.tunic(.09,flare=1.55,amp=.10,folds=11,n=5200); cowl(b); fin(b,'elder')
if want('guard'):
    b=Body(H=1.80,sh=.192,girth=1.06); b.capped=1; b.face(jaw=1.12,nose=1.05); b.paint('guard',stubble=.9,brow=1.2,seed=17); b.hair('short'); b.hands(620); b.boots(.42,900); b.trousers(bt=.38); b.tunic(.70,o=.024,flare=1.35,amp=.05,folds=16); cowl(b); P,k=b.P,b.hk
    b.add(METAL,lambda p:su(.008,np.maximum(ell(p,P(0,.012,.045),A((.099,.119,.118))*k),P(0,0,.050)[2]-p[...,2]),np.maximum(np.hypot(p[...,0],(p[...,1]-.012*k)*.92)-.145*k,np.abs(p[...,2]-P(0,0,.052)[2]+1.0*np.maximum(0,np.hypot(p[...,0],p[...,1])-.09*k)*.45)-.005)),P(-.19,-.2,-.03),P(.19,.22,.2),.0055,1000,['Head']); fin(b,'guard')
def zoff():
    for a in OBJ: a.select_set(False)
json.dump(INFO,open(HERE+'/out/people.json','w')); print(INFO)
export(OBJ,HERE+'/out/people.glb')
# ---- moves, keyed on the first skeleton, all by rotation so any body can use them
def Rx(a): c,s=math.cos(a),math.sin(a); return A([[1,0,0],[0,c,-s],[0,s,c]])
def Ry(a): c,s=math.cos(a),math.sin(a); return A([[c,0,s],[0,1,0],[-s,0,c]])
def Rz(a): c,s=math.cos(a),math.sin(a); return A([[c,-s,0],[s,c,0],[0,0,1.]])
S=math.sin; C_=math.cos; PI=math.pi; d2=math.radians
def base(): 
    return {'LeftUpperArm':Ry(d2(37)),'RightUpperArm':Ry(d2(-37))},{'Left':Ry(d2(37)),'Right':Ry(d2(-37))}
def armp(p,D,sd,sw,el,out=0.,tw=0.):
    g=1 if sd=='Left' else -1; p[sd+'UpperArm']=Rx(sw)@Ry(-g*out)@Rz(g*tw)@D[sd]; p[sd+'LowerArm']=D[sd].T@Rx(-el)@D[sd]
def walk(t):
    p,D=base(); f=2*PI*t
    for sd,o in(('Left',0),('Right',PI)):
        a=f+o; th=-d2(26)*S(a)-d2(4); kn=d2(8)+d2(56)*max(0,S(a+PI*.52+PI*.0))**2*(1 if C_(a)>-.2 else .4); p[sd+'UpperLeg']=Rx(th); p[sd+'LowerLeg']=Rx(kn); p[sd+'Foot']=Rx(d2(12)*S(a+.6)-kn*.25-th*.35); armp(p,D,sd,d2(24)*S(a),d2(18)+d2(12)*max(0,-S(a)))
    p['Hips']=Rz(d2(5)*S(f))@Ry(d2(2.5)*C_(f)); p['Spine']=Rx(d2(-3))@Rz(-d2(5)*S(f)); p['Chest']=Rz(-d2(6)*S(f)); p['Neck']=Rz(d2(4)*S(f)); p['Head']=Rx(d2(3)); return p,.022*C_(2*f)-.03
def idle(t):
    p,D=base(); f=2*PI*t; b=S(f)
    for sd in('Left','Right'): armp(p,D,sd,d2(1.5)*b+d2(2),d2(16),d2(1.5))
    p['Hips']=Ry(d2(1.6)*S(f)); p['Spine']=Ry(-d2(1.6)*S(f))@Rx(-d2(1)*S(2*f)); p['Chest']=Rx(-d2(1.4)*S(2*f)); p['Head']=Rz(d2(9)*S(f+1)); p['LeftUpperLeg']=Ry(-d2(3.6)-d2(1.6)*b)@Rx(-d2(2)); p['RightUpperLeg']=Ry(d2(3.6)-d2(1.6)*b)@Rx(d2(3)); p['LeftLowerLeg']=Rx(d2(3)); return p,-.006
def talk(t):
    p,h=idle(t); _,D=base(); f=2*PI*t; armp(p,D,'Right',-d2(18)-d2(12)*S(2*f),d2(78)+d2(18)*S(2*f+1),d2(6),d2(12)*S(f)); armp(p,D,'Left',-d2(6)-d2(8)*S(f),d2(46)+d2(22)*S(f+2),d2(4)); p['Head']=Rx(d2(5)*S(3*f))@Rz(d2(6)*S(f)); return p,h
def work(t):                                                       # both hands, a tool brought down and drawn up
    p,D=base(); f=2*PI*t; u=(.5+.5*C_(f)); u=u*u*(3-2*u); armp(p,D,'Left',-d2(30)-d2(62)*u,d2(28)+d2(34)*u,d2(-9)); armp(p,D,'Right',-d2(22)-d2(66)*u,d2(34)+d2(38)*u,d2(-9)); p['Hips']=Rx(-d2(16)*(1-u)); p['Spine']=Rx(-d2(15)*(1-u)+d2(3)); p['Chest']=Rx(-d2(14)*(1-u)+d2(5)*u); p['Head']=Rx(d2(6)*(1-u)); 
    for sd,q in(('Left',-14),('Right',16)): p[sd+'UpperLeg']=Rx(d2(q)+d2(9)*(1-u)); p[sd+'LowerLeg']=Rx(d2(14)); p[sd+'Foot']=Rx(-d2(q)*.6-d2(10))
    return p,-.035-.02*(1-u)
from mathutils import Matrix
if only: sys.exit()
rig=OBJ[0]; bpy.context.scene.render.fps=24; rig.animation_data_create()
for b in rig.pose.bones: b.rotation_mode='QUATERNION'
for nm,fn,n in(('Walk',walk,24),('Idle',idle,96),('Talk',talk,72),('Work',work,34)):
    ac=bpy.data.actions.new(nm); ac.use_fake_user=True; rig.animation_data.action=ac; last={}
    for fr in range(0,n+1,2 if n<40 else 6):
        p,h=fn(fr/n)
        for b in rig.pose.bones:
            B=np.array(b.bone.matrix_local.to_3x3()); R=p.get(b.name,np.eye(3)); q=Matrix((B.T@R@B).tolist()).to_quaternion(); 
            if b.name in last and last[b.name].dot(q)<0: q.negate()
            last[b.name]=q.copy(); b.rotation_quaternion=q; b.keyframe_insert('rotation_quaternion',frame=fr)
            if b.name=='Hips': b.location=(B.T@A((0,0,h))).tolist(); b.keyframe_insert('location',frame=fr)
export(OBJ[:2],HERE+'/out/moves.glb',True,export_animation_mode='ACTIONS')
print([round(os.path.getsize(f'{HERE}/out/{q}.glb')/1e6,2) for q in('people','moves')])
if '--' in sys.argv:                                               # the same people as FBX, then read back
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in OBJ[:2]]
    bpy.ops.export_scene.fbx(filepath=HERE+'/out/man_a.fbx',use_selection=True,add_leaf_bones=False,bake_anim=True,bake_anim_use_all_actions=True,bake_anim_use_nla_strips=False,path_mode='COPY',embed_textures=True)
    n0=len(OBJ[1].data.vertices); reset(); bpy.ops.import_scene.fbx(filepath=HERE+'/out/man_a.fbx')
    for o in bpy.data.objects: print('FBX',o.type,o.name,[round(d,2) for d in o.dimensions],len(o.data.bones) if o.type=='ARMATURE' else (len(o.data.vertices),n0,len(o.vertex_groups),[l.name for l in o.data.uv_layers],[m.name for m in o.data.materials]))
    print('FBX moves',[a.name for a in bpy.data.actions])
