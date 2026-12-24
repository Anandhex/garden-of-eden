import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from mb import *; import json
reset(); Q=.99; OBJ=[]; INFO={}
def rz(a): c,s=math.cos(a),math.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1.]])
def rx(a): c,s=math.cos(a),math.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c.real]])
def done(b,name,**i): o=b.build(name); OBJ.append(o); INFO[name]=dict(tris=tris(o),**i); return o
def roof(b,w,d,z,kind,pitch,eave=.5,gab=.4,seed=0):
    """ridge along x; z = wall top"""
    r=np.random.default_rng(seed); H=d/2*math.tan(pitch); zr=z+H; dn=eave*math.tan(pitch); X=w/2+gab; Y=d/2+eave
    if kind=='thatch':
        th=.34; n=max(6,int(w/.7)); prof=[]                      # outer line, eave to eave
        for t in np.linspace(-1,1,15): 
            yy=Y*1.03*t; a=abs(t); zz=z-dn+(H+dn)*(1-a)+th; zz-=.20*math.exp(-(t/.12)**2); zz-= .16*max(0,a-.86)/.14; prof.append((yy,zz))
        ph=r.uniform(0,6,4); P=[];U=[];C=[]
        for i in range(n+1):
            x=-X+2*X*i/n; sag=-.10*math.sin(math.pi*i/n); e=.05*(1 if i in(0,n) else 0); row=[];ur=[];cr=[]
            for j,(yy,zz) in enumerate(prof):
                w_=.035*math.sin(x*1.7+ph[0]+j)+.03*math.sin(x*3.1+ph[1]+j*2); row.append((x,yy,zz+sag+w_-e)); s_=abs(yy)/math.cos(pitch); ur.append((x/2.2,-s_/2.2+ph[2])); cr.append((.95 if abs(yy)<Y*.9 else .72))
            P.append(row);U.append(ur);C.append(cr)
        b.grid(P,U,'thatch',C)
        for i,flip in((0,0),(n,1)):                              # gable ends
            for j in range(len(prof)-1):
                a,c=P[i][j],P[i][j+1]; lo=lambda p:(p[0],p[1]*.985,max(p[2]-th*1.05,z-dn-.02)); q=[a,lo(a),lo(c),c] if flip else [c,lo(c),lo(a),a]
                b.face(q,[(p[1]/2.2,p[2]/2.2*.25) for p in q],'thatch',.66)
        for sg in(-1,1):                                          # cut eave and underside
            q=[(-X,sg*Y*1.03,z-dn+th*.6),(X,sg*Y*1.03,z-dn+th*.6),(X,sg*Y*.97,z-dn-.05),(-X,sg*Y*.97,z-dn-.05)]
            j=0 if sg<0 else len(prof)-1
            for i in range(n):
                a,c=P[i][j],P[i+1][j]; lo=lambda p:(p[0],p[1]*.95,p[2]-th*.8); q=[lo(a),lo(c),c,a]; q=q if sg<0 else q[::-1]; b.face(q,[(p[0]/2.2,p[2]/2.2*.3) for p in q],'thatch',.5)
                u=[(a[0],0,zr-.05),(c[0],0,zr-.05),lo(c),lo(a)]; b.face(u if sg<0 else u[::-1],[(p[0]/2,p[1]/2) for p in u],'thatch',.32)
        rc=[];ru=[]                                               # ridge cap, scalloped
        m=n*2
        for i in range(m+1):
            x=-X*1.01+2.02*X*i/m; sag=-.10*math.sin(math.pi*i/m); s_=.62+.10*(i%2); row=[];uu=[]
            for t in(-1,-.6,-.2,.2,.6,1): yy=t*s_; row.append((x,yy,zr+th+.05-abs(yy)*math.tan(pitch)*.97+sag-.15*math.exp(-(t/.3)**2)+.03)); uu.append((x/1.5,t*.35+.3))
            rc.append(row);ru.append(uu)
        b.grid(rc,ru,'thatch',[[.8]*6]*len(rc))
        return zr+th
    L=Y/math.cos(pitch); rows=int(L/.5); R=rx
    for sg in(-1,1):
        for i in range(rows):                                      # courses that really overlap
            c=(i+.5)/rows; yy=Y*(1-c)*sg; zz=z-dn+(H+dn)*c; a=(pitch-.06)*(-sg); j=r.uniform(-.01,.01)
            rot=rx(-sg*(pitch-.07)); k=SCALE[kind]; hw,hl=X+j,L/rows*.60; v0=i*.25; T=.05
            top=[rot@np.array(p)+np.array((0,yy,zz+.09)) for p in((-hw,-hl,T),(hw,-hl,T),(hw,hl,T),(-hw,hl,T))]; 
            if sg<0: uv=[(-hw/k,v0),(hw/k,v0),(hw/k,v0+hl*2/k),(-hw/k,v0+hl*2/k)]; low=(0,1)
            else: uv=[(-hw/k,v0+hl*2/k),(hw/k,v0+hl*2/k),(hw/k,v0),(-hw/k,v0)]; low=(2,3)
            b.face(top,uv,kind,r.uniform(.86,1.0))
            p,q=top[low[0]],top[low[1]]; dnn=np.array((0,0,-T*1.3)); b.face([p+dnn,q+dnn,q,p],[(0,0),(2*hw/k,0),(2*hw/k,.03),(0,.03)],kind,.45)
        a=np.array((0,sg*Y,z-dn)); 
        q=[(-X,0,zr),(X,0,zr),(X,sg*Y,z-dn),(-X,sg*Y,z-dn)]; b.face(q if sg<0 else q[::-1],[(p[0]/1.4,p[1]/1.4) for p in q],'planks',.4)
        for x in(-X,X): b.beam((x,sg*Y,z-dn-.02),(x,0,zr+.02),.09,'timber',.85,w=.22)
    b.box((0,0,zr+.12),(2*X+.06,.26,.14),kind,col=.8,grain=0)
    return zr+.2
def gable(b,w,d,z,pitch,m,timber=True):
    H=d/2*math.tan(pitch); k=SCALE[m]
    for sg in(-1,1):
        x=sg*w/2; q=[(x,-d/2*sg,z),(x,d/2*sg,z),(x,0,z+H)]; b.face(q,[(p[1]/k,p[2]/k) for p in q],m,.95)
        if timber:
            e=x+sg*.03; b.beam((e,0,z),(e,0,z+H-.05),.13); b.beam((e,-d/4,z+H*.45),(e,d/4,z+H*.45),.13)
            for s in(-1,1): b.beam((e,s*d/2*.97,z+.02),(e,0,z+H*.97),.14); b.beam((e,s*d*.27,z),(e,s*.05,z+H*.42),.11)
def walls(b,w,d,z0,h,m,frame,bx,by,seed=0,shade=True):
    k=SCALE[m]
    for (ax,L,o) in((0,w,d),(1,d,w)):
        for sg in(-1,1):
            n=max(1,round(L/1.5))
            for i in range(n):                                   # split for the darker foot of the wall
                a0,a1=-L/2+L*i/n,-L/2+L*(i+1)/n
                for z1,z2,c1,c2 in((z0,z0+.5,.72 if shade else .9,.95),(z0+.5,z0+h-.3,.95,1.),(z0+h-.3,z0+h,1.,.72)):
                    P=[(a0,sg*o/2,z1),(a1,sg*o/2,z1),(a1,sg*o/2,z2),(a0,sg*o/2,z2)]; uv=[(p[0]/k+sg*.3+ax*.4,p[2]/k) for p in P]; cc=[c1,c1,c2,c2]
                    if ax: P=[(p[1],p[0],p[2]) for p in P]
                    if (sg>0)!=bool(ax): P,uv,cc=P[::-1],uv[::-1],cc[::-1]
                    b.face(P,uv,m,cc)
    if not frame: return
    r=np.random.default_rng(seed); t=.17; pr=.0
    for sx in(-1,1):
        for sy in(-1,1): b.box((sx*w/2,sy*d/2,z0+h/2),(t+.05,t+.05,h),'timber',col=.9)
    for ax,L,o in((0,w,d),(1,d,w)):
        n=max(1,round(L/1.5))
        for sg in(-1,1):
            f=lambda a,z:(a,sg*o/2,z) if not ax else (sg*o/2,a,z)
            for z,q in((z0+.08,.17),(z0+h-.08,.18)): b.beam(f(-L/2,z),f(L/2,z),q)
            for i in range(1,n): b.beam(f(-L/2+L*i/n,z0),f(-L/2+L*i/n,z0+h),.14)
            if frame>1:
                for i,s in((0,1),(n-1,-1)):                      # corner braces, curved in two pieces
                    a=-L/2+L*(i+(0 if s>0 else 1))/n; e=a+s*L/n
                    m_=f(a+s*L/n*.35,z0+h*.42); b.beam(f(a+s*.05,z0+h*.86),m_,.12); b.beam(m_,f(e-s*.05,z0+.12),.12)
def plinth(b,w,d,h=.45): b.box((0,0,h/2-.6),(w+.2,d+.2,h+1.2),'stone',col=.85,skip=('-z',),taper=.985)
def chimney(b,x,y,z1,s=.75,z0=0):
    b.box((x,y,(z0+z1)/2),(s,s,z1-z0),'stone',taper=.86); b.box((x,y,z1+.04),(s*1.05,s*1.05,.14),'stone',col=.8)
    for q in(-1,1): b.tube([(x+q*s*.2,y,z1+.1),(x+q*s*.2,y,z1+.42)],[.12,.10],'tile',8)
def house(name,tw,td,two,rf,seed):
    """tw x td tiles, ridge along x"""
    b=MB(); w,d=tw*1.5*Q,td*1.5*Q; p=math.radians({'thatch':48,'shingle':46,'tile':44}[rf]); plinth(b,w,d); g=2.45; r=np.random.default_rng(seed)
    base='stone' if two and seed%2 else 'plaster'; walls(b,w,d,.35,g,base,0 if base=='stone' else 2,0,0,seed); top=.35+g; W,D=w,d
    if two:
        W,D=w+.5,d+.5; n=round(w/1.5)
        for i in range(n+1):
            x=-w/2+w*i/n
            b.beam((x,-D/2+.02,top-.02),(x,D/2-.02,top-.02),.16,col=.8)
        b.face([(-W/2,D/2,top+.06),(W/2,D/2,top+.06),(W/2,-D/2,top+.06),(-W/2,-D/2,top+.06)],[(0,0),(3,0),(3,3),(0,3)],'planks',.4)
        walls(b,W,D,top+.06,2.25,'plaster',2,0,0,seed+1,False); top+=2.31
    gable(b,W,D,top,p,'plaster' if rf!='thatch' or seed%2 else 'planks'); z=roof(b,W,D,top,rf,p,seed=seed)
    chimney(b,(w/2-.55)*(1 if seed%3 else -1),d*.12,z+.75,z0=top-.3)
    done(b,name,w=tw,d=td,two=two,wall=[w/2,d/2],up=[W/2,D/2])
sizes=[(4,3),(6,5),(3,2),(5,4),(6,6),(5,3),(4,4),(3,3),(4,2),(5,5),(7,5),(6,4),(7,6)]
k=0
for w,d in sizes:
    A=w*d; opts=[(0,'thatch')] if A<9 else [(0,'thatch'),(1,'shingle')] if A<=16 else [(1,'shingle'),(1,'thatch')] if A<=25 else [(1,'tile'),(1,'shingle')]
    if (w,d)==(4,3): opts=[(0,'thatch'),(1,'shingle'),(1,'thatch')]
    for i,(t,r) in enumerate(opts): k+=1; house(f'house_{w}x{d}_{"abc"[i]}',w,d,t,r,k)
house('inn_8x6',8,6,1,'tile',41)
def hall():
    b=MB(); w,d=15*Q,12*Q; plinth(b,w,d,.7); walls(b,w,d,.5,3.2,'stone',0,0,0); W,D=w+.6,d+.6; top=3.7
    for i in range(11): x=-w/2+w*i/10; b.beam((x,-D/2,top),(x,D/2,top),.2,col=.8)
    b.face([(-W/2,D/2,top+.08),(W/2,D/2,top+.08),(W/2,-D/2,top+.08),(-W/2,-D/2,top+.08)],[(0,0),(3,0),(3,3),(0,3)],'planks',.4)
    walls(b,W,D,top+.08,2.8,'plaster',2,0,0,5,False); top+=2.88; p=math.radians(46); gable(b,W,D,top,p,'plaster'); z=roof(b,W,D,top,'tile',p,seed=5)
    b.box((0,0,z+.4),(2,2,1.6),'planks'); 
    for sx in(-1,1):
        for sy in(-1,1): b.box((sx*.85,sy*.85,z+2),(.18,.18,1.7),'timber')
    spire(b,0,0,z+2.8,2.6,2.6,'shingle'); b.tube([(0,0,z+2.3),(0,0,z+2.15),(0,0,z+1.7),(0,0,z+1.55)],[.06,.22,.3,.42],'iron',12)
    chimney(b,-w/2+1.2,2.2,z+.6,.9,z0=top); done(b,'hall_10x8',w=10,d=8,two=1,wall=[w/2,d/2],up=[W/2,D/2])
def spire(b,x,y,z,s,h,m):
    n=6; k=SCALE[m]
    for i in range(n):
        a,c=1-i/n,1-(i+1)/n+.06; z1,z2=z+h*i/n,z+h*(i+1)/n
        for q in range(4):
            R=rz(q*math.pi/2); f=1+.10*max(0,1-i/2); P=[R@np.array(p)+np.array((x,y,0)) for p in((-s/2*a*f,-s/2*a*f,z1-.05),(s/2*a*f,-s/2*a*f,z1-.05),(s/2*c*(i<n-1),-s/2*c*(i<n-1),z2),(-s/2*c*(i<n-1),-s/2*c*(i<n-1),z2))]
            b.face(P if i<n-1 else P[:3],[(-s/2*a/k,i*.25),(s/2*a/k,i*.25),(s/2*c/k,i*.25+.25),(-s/2*c/k,i*.25+.25)][:4 if i<n-1 else 3],m,.9)
def temple():
    b=MB(); w,d=18*Q,12*Q; nw=w-4.6; cx=2.3; b2=MB(); plinth(b,w,d*.8,.5)
    # nave, shifted along x by hand
    n=MB(); D=d*.66; walls(n,nw,D,.4,5.4,'stone',0,0,0); p=math.radians(50); gable(n,nw,D,5.8,p,'stone',False); z=roof(n,nw,D,5.8,'shingle',p,eave=.4,seed=9)
    for i in range(5):
        x=-nw/2+.4+(nw-.8)*i/4
        for sg in(-1,1): n.box((x,sg*(D/2+.35),2.2),(.6,.9,4.2),'stone',taper=.8,col=.92); n.box((x,sg*(D/2+.18),4.6),(.5,.5,1.2),'stone',taper=.75,col=.92)
    for i in range(4):
        x=-nw/2+.4+(nw-.8)*(i+.5)/4
        for sg in(-1,1): lancet(n,x,sg*(D/2+.02),1.9,.95,2.7,sg)
    k=len(b.v); 
    b.v+=[(x+cx,y,q) for x,y,q in n.v]; 
    for f,u,m,c,s in zip(n.f,n.uv,n.m,n.c,n.sm): b.f.append([i+k for i in f]);b.uv.append(u);b.m.append(b.mi(n.mats[m]));b.c.append(c);b.sm.append(s)
    tx=-w/2+2.5; t=4.8
    b.box((tx,0,6.2),(t,t,12.4),'stone',taper=.95); b.box((tx,0,7),(t*1.0,t*1.0,.22),'stone',col=.8); b.box((tx,0,12.4),(t*1.05,t*1.05,.4),'stone',col=.85)
    for q in range(4):
        R=rz(q*math.pi/2); o=np.array((tx,0,0)); s2=MB(); lancet(s2,0,-(t/2*.965),8.6,.8,2.4,-1,'dark'); k=len(b.v); b.v+=[tuple(R@np.array(v)+o) for v in s2.v]
        for f,u,m,c,s in zip(s2.f,s2.uv,s2.m,s2.c,s2.sm): b.f.append([i+k for i in f]);b.uv.append(u);b.m.append(b.mi(s2.mats[m]));b.c.append(c);b.sm.append(s)
        for sx in(-1,1): b.box(tuple(R@np.array((sx*t*.47,-t*.47,2.6))+o),(.8,.8,5.6),'stone',taper=.8,col=.9)
    spire(b,tx,0,12.6,t*.98,6.5,'shingle'); b.beam((tx,0,18.8),(tx,0,20.3),.09,'iron'); b.beam((tx,-.35,19.8),(tx,.35,19.8),.09,'iron')
    done(b,'temple_12x8',w=12,d=8,two=1,wall=[w/2,d/2],up=[w/2,d/2])
def lancet(b,x,y,z,w,h,sg,g='glass'):
    pts=[(-w/2,0),(w/2,0),(w/2,h*.62),(w*.36,h*.8),(0,h),(-w*.36,h*.8),(-w/2,h*.62)]; P=[(x+(a if sg<0 else -a),y+sg*.0,z+c) for a,c in pts]; b.face(P,[(a,c) for a,c in pts],g)
    Z=[(x+a*1.0,y+sg*.04,z+c) for a,c in pts]
    for i in range(7): b.beam(Z[i],Z[(i+1)%7],.2,'stone',1.1)
    b.beam((x,y+sg*.04,z),(x,y+sg*.04,z+h*.95),.06,'iron')
def market():
    b=MB(); w,d=9*Q,7.5*Q; b.box((0,0,-.2),(w+.3,d+.3,.7),'cobble',col=.95); 
    for i in range(4):
        x=-w/2+.35+(w-.7)*i/3
        for sg in(-1,1):
            b.box((x,sg*(d/2-.35),.35),(.5,.5,.4),'stone'); b.box((x,sg*(d/2-.35),1.9),(.28,.28,3),'timber')
            for s in(-1,1):
                if 0<=i+s<=3: b.beam((x,sg*(d/2-.35),2.5),(x+s*.8,sg*(d/2-.35),3.25),.16)
            b.beam((x,sg*(d/2-.35),2.4),(x,sg*(d/2-1.2),3.25),.16)
    # filled in between the posts, so that there is a wall for the door and windows to hang on
    e=.22; walls(b,w-2*e,d-2*e,.15,3.1,'plaster',0,0,0,7)
    for z in(.35,3.1):
        for sg in(-1,1): b.beam((-w/2+e,sg*(d/2-e),z),(w/2-e,sg*(d/2-e),z),.16); b.beam((sg*(w/2-e),-d/2+e,z),(sg*(w/2-e),d/2-e,z),.16)
    top=3.3; b.face([(-w/2,d/2,top),(w/2,d/2,top),(w/2,-d/2,top),(-w/2,-d/2,top)],[(0,0),(w/1.4,0),(w/1.4,d/1.4),(0,d/1.4)],'planks',.5)
    walls(b,w,d,top,1.9,'plaster',2,0,0,3,False); p=math.radians(48); gable(b,w,d,top+1.9,p,'plaster'); roof(b,w,d,top+1.9,'shingle',p,seed=12); done(b,'market_6x5',w=6,d=5,two=1,wall=[w/2-.2,d/2-.2],up=[w/2,d/2])
hall();temple();market()
# ---- parts put on walls at run time; back at y=0, facing -y
def door():
    b=MB()
    for x in(-.55,.55): b.box((x,-.05,1.02),(.17,.24,2.1),'timber')
    b.box((0,-.05,2.12),(1.35,.26,.2),'timber'); b.box((0,-.02,1.0),(.94,.09,2.02),'planks')
    for z in(.45,1.6): b.box((-.08,-.08,z),(.72,.02,.07),'iron')
    b.tube([(.32,-.09,1.0),(.32,-.13,1.0)],.05,'iron',8); b.box((0,-.3,-.02),(1.3,.6,.16),'stone'); done(b,'door')
def window():
    b=MB(); b.box((0,-.01,.0),(.74,.06,.9),'glass',skip=('-z','+z','+y'))
    for x in(-.42,.42): b.box((x,-.05,0),(.1,.16,1.06),'timber')
    for z in(-.5,.5): b.box((0,-.06,z),(.98,.2,.1),'timber')
    b.box((0,-.05,0),(.05,.05,.9),'timber'); b.box((0,-.05,.05),(.74,.05,.05),'timber')
    for s in(-1,1): b.box((s*.70,-.08,0),(.44,.045,.98),'planks',rot=rz(-s*.16),col=.8); b.box((s*.70,-.115,.28),(.40,.02,.06),'iron',rot=rz(-s*.16)); b.box((s*.70,-.115,-.28),(.40,.02,.06),'iron',rot=rz(-s*.16))
    done(b,'window')
def porch():
    # stands out from a temple's long side, past its buttresses; the door hangs on its front (y=-1.05)
    b=MB(); b.box((0,.55,1.75),(2.5,3.2,3.9),'stone'); b.box((0,-.02,.0),(2.7,2.2,.7),'stone',col=.85)
    for sg in(-1,1): b.face([(sg*1.5,-1.3,3.35),(sg*1.5,2.1,3.35),(0,2.1,4.75),(0,-1.3,4.75)][::sg],[(0,0),(2.2,0),(2.2,1.3),(0,1.3)][::sg],'shingle',.95)
    b.face([(-1.25,-1.05,3.6),(1.25,-1.05,3.6),(0,-1.05,4.7)],[(-.8,0),(.8,0),(0,.7)],'stone',.95)
    for sg in(-1,1): b.beam((sg*1.5,-1.3,3.33),(0,-1.3,4.76),.14)
    done(b,'porch')
door();window();porch()
# ---- things about the town
def barrel(b,x,y,z,h=.95,r=.34):
    zz=np.linspace(0,1,7); b.tube([(x,y,z+h*q) for q in zz],[r*(.8+.2*math.sin(math.pi*q)) for q in zz],'planks',14)
    for q in(.12,.3,.7,.88): b.tube([(x,y,z+h*q-.02),(x,y,z+h*q+.02)],[r*(.815+.2*math.sin(math.pi*q))]*2,'iron',14,cap=False)
def crate(b,x,y,z,s,a=0):
    R=rz(a); b.box((x,y,z+s/2),(s*.94,s*.94,s*.94),'planks',R)
    for i in(-1,1):
        for j in(-1,1): b.box(tuple(R@np.array((i*s/2,j*s/2,0))*.96+np.array((x,y,z+s/2))),(.07,.07,s),'timber',R); b.box(tuple(R@np.array((0,i*s/2*.97,j*s*.46))+np.array((x,y,z+s/2))),(s,.05,.08),'timber',R,grain=0)
def heap(b,x,y,z,m,r,n,sp,seed):
    q=np.random.default_rng(seed)
    for i in range(n): a=q.uniform(0,6.28); d=sp*math.sqrt(q.random()); c=np.array((x+d*math.cos(a),y+d*math.sin(a),z+r*.6+(sp-d)*.55)); b.tube([c+np.array((0,0,-r)),c+np.array((0,0,-r*.5)),c+np.array((0,0,r*.4)),c+np.array((0,0,r))],[r*.4,r*.95,r*.95,r*.3],m,7)
b=MB(); barrel(b,0,0,0); done(b,'barrel')
b=MB(); crate(b,0,0,0,.8,.1); crate(b,.95,.1,0,.65,-.3); crate(b,.35,.05,.78,.55,.5); done(b,'crates')
def well():
    b=MB(); N_=20
    for z,r,c in((.0,1.05,.8),(.42,1.0,.9)): b.tube([(0,0,z-.3),(0,0,z+.42)],[r+.04,r],'stone',N_,col=c,cap=False,smooth=False)
    b.tube([(0,0,.9),(0,0,.84),(0,0,.2)][::-1],[.72,.72,.72],'stone',N_,col=.5,cap=False)
    ring=[(1.0,.84),(1.02,.92),(.74,.92),(.72,.84)]; P=[[(r*math.cos(a),r*math.sin(a),z) for r,z in ring] for a in np.linspace(0,2*math.pi,N_+1)]; b.grid(P,[[(i*.3,j*.12) for j in range(4)] for i in range(N_+1)],'stone',smooth=False)
    b.tube([(0,0,.3),(0,0,.31)],[.72,.72],'water',N_)
    for s in(-1,1): b.box((s*.95,0,1.6),(.16,.16,2.2),'timber'); b.beam((s*.95,0,2.0),(s*.55,0,2.6),.1)
    b.tube([(-1.1,0,1.75),(1.25,0,1.75)],.09,'timber',10); b.tube([(1.25,0,1.75),(1.3,0,1.45),(1.5,0,1.45)],.03,'iron',6); b.tube([(-.2,0,1.75),(.2,0,1.75)],.14,'rope',10); b.tube([(0,-.12,1.75),(0,-.12,1.15)],.018,'rope',5)
    b.tube([(0,-.12,.95),(0,-.12,1.2)],[.13,.16],'planks',10); n=MB(); roof(b,2.0,1.7,2.65,'shingle',math.radians(42),.25,.2); done(b,'well')
well()
def stall(name,m2,goods,seed):
    b=MB(); w,d=2.6,1.5
    for x in(-1,1):
        for y,h in((-1,2.05),(1,2.45)): b.box((x*w/2,y*d/2,h/2),(.09,.09,h),'timber')
    b.box((0,-.1,.92),(w+.1,1.1,.07),'planks',grain=0); b.box((0,-.62,.5),(w,.05,.8),'planks',grain=0,col=.85); b.box((0,.35,.45),(w*.9,.05,.75),'planks',grain=0,col=.7)
    n=10; q=np.random.default_rng(seed)
    for i in range(n):                                            # striped awning, sagging, with a scalloped front
        x0,x1=-w/2-.15+(w+.3)*i/n,-w/2-.15+(w+.3)*(i+1)/n; m='cream' if i%2 else m2; P=[]
        for x in(x0,x1): P.append([(x,-d/2-.35+(d+.5)*t,2.08+.42*t-.10*math.sin(math.pi*t)) for t in np.linspace(0,1,6)])
        b.grid(P,[[(0,t) for t in range(6)]]*2,m); b.grid(P[::-1],[[(0,t) for t in range(6)]]*2,m,[[.55]*6]*2)
        f=[(x0,-d/2-.35,2.08),(x0,-d/2-.37,1.86),((x0+x1)/2,-d/2-.37,1.78),(x1,-d/2-.37,1.86),(x1,-d/2-.35,2.08)]; b.face(f,[(0,0)]*5,m,.92); b.face(f[::-1],[(0,0)]*5,m,.55)
    for i,g in enumerate(goods):
        x=-w/2+.42+i*(w-.8)/(len(goods)-1); b.box((x,-.2,1.02),(.62,.8,.13),'planks',grain=1,col=.8); heap(b,x,-.2,1.05,g,{'apple':.055,'cabbage':.12,'bread':.10}[g],{'apple':34,'cabbage':9,'bread':10}[g],.26,seed+i)
    barrel(b,w/2+.45,.3,0,.8,.28); done(b,name)
stall('stall_red','red',['apple','cabbage','bread','apple'],3); stall('stall_blue','blue',['bread','bread','cabbage','apple'],8)
def wheel(b,x,y,r):
    n=16; pts=[(x,y+r*math.cos(a),r+r*math.sin(a)) for a in np.linspace(0,2*math.pi,n+1)]; b.tube(pts,.05,'timber',6,cap=False); b.tube([(x-.12,y,r),(x+.12,y,r)],.1,'timber',10)
    for i in range(8): a=i*math.pi/4; b.beam((x,y,r),(x,y+r*math.cos(a),r+r*math.sin(a)),.05)
def cart():
    b=MB(); b.box((0,0,.72),(1.3,2.3,.08),'planks',grain=1)
    for s in(-1,1):
        wheel(b,s*.8,0,.55); b.box((s*.65,0,.98),(.05,2.3,.42),'planks',grain=1); b.beam((s*.45,-1.1,.72),(s*.4,-3.0,.75),.08)
        for y in(-1.1,0,1.1): b.box((s*.69,y,.98),(.06,.08,.6),'timber')
    b.tube([(-.85,0,.55),(.85,0,.55)],.05,'timber',8); b.box((0,1.13,.98),(1.3,.05,.42),'planks',grain=0); b.beam((.0,-1.05,.7),(0,-1.05,0),.07)
    q=np.random.default_rng(2)
    for i in range(5): sack(b,q.uniform(-.35,.35),-.7+i*.36,.78,q.uniform(0,3))
    done(b,'cart')
def sack(b,x,y,z,a=0): zz=[0,.05,.2,.38,.5,.56,.62]; rr=[.16,.24,.27,.23,.12,.06,.11]; b.tube([(x+.03*math.sin(a+k),y,z+q) for k,q in enumerate(zz)],rr,'rope',9)
cart(); b=MB(); sack(b,0,0,0); sack(b,.5,.1,0,2); sack(b,.2,.45,0,1); done(b,'sacks')
def fence():
    b=MB()
    for x in(-.75,.75): b.box((x,0,.45),(.1,.1,1.3),'timber',taper=.8)
    for z,q in((.4,.03),(.75,-.03)): b.beam((-.85,.02,z+q),(.85,.02,z-q),.07,w=.11)
    done(b,'fence')
fence()
def lamp(): b=MB(); b.box((0,0,1.4),(.13,.13,3),'timber'); b.beam((0,0,2.75),(0,-.55,2.75),.09); b.beam((0,0,2.3),(0,-.4,2.7),.07); b.box((0,-.5,2.4),(.2,.2,.28),'glow'); b.box((0,-.5,2.57),(.28,.28,.07),'iron',taper=.5); b.box((0,-.5,2.24),(.26,.26,.05),'iron'); done(b,'lamp')
lamp()
b=MB(); zz=[0,.3,.9,1.5,2.0,2.35]; b.tube([(0,0,q) for q in zz],[1.15,1.35,1.3,.95,.45,.04],'thatch',18); b.tube([(0,0,2.1),(0,0,2.75)],.05,'timber',6); done(b,'haystack')
b=MB(); q=np.random.default_rng(1)
for r_ in range(4):
    for i in range(9-r_%2): x=-.9+i*.22+(r_%2)*.11; b.tube([(x,-.3+q.uniform(-.04,.04),.11+r_*.19),(x,.35,.11+r_*.19)],q.uniform(.085,.108),'bark',8)
done(b,'woodpile')
b=MB(); b.box((0,0,.45),(1.6,.36,.07),'planks',grain=0)
for x in(-.6,.6): b.box((x,0,.21),(.09,.3,.42),'timber')
done(b,'bench')
b=MB(); b.box((0,0,1.2),(.14,.14,2.5),'timber'); b.box((.45,-.02,2.1),(1.1,.06,.26),'planks',grain=0); b.box((-.4,-.02,1.75),(.95,.06,.24),'planks',grain=0); done(b,'signpost')
# rock: a pushed-about ball
def rock(name,seed):
    b=MB(); q=np.random.default_rng(seed); D=q.normal(size=(9,3)); D/=np.linalg.norm(D,axis=1,keepdims=True); H=q.uniform(.55,.95,9); P=[];U=[]
    for i in range(13):
        a=2*math.pi*i/12; row=[]
        for j in range(8):
            t=math.pi*j/7; v=np.array((math.sin(t)*math.cos(a),math.sin(t)*math.sin(a),math.cos(t))); r=min([1.]+[H[k]/max(1e-3,v@D[k]) for k in range(9) if v@D[k]>0]); row.append((v[0]*r*.8,v[1]*r*.65,v[2]*r*.5+.15))
        P.append(row); U.append([(i/4,j/6) for j in range(8)])
    b.grid(P,[[u for u in r] for r in U],'stone',smooth=False); done(b,name)
rock('rock_a',1);rock('rock_b',5)
# ---- trees
def tree(name,seed,kind,H,lod=1.):
    b=MB(); q=np.random.default_rng(seed); tips=[]
    def limb(p,d,L,r,dep):
        n=4; pts=[p];rs=[r]; v=d.copy()
        for i in range(n): v=v+q.normal(0,.05 if dep==0 else .13,3)+np.array((0,0,.05)); v/=np.linalg.norm(v); p=p+v*L/n; pts.append(p); rs.append(r*(1-.42*(i+1)/n))
        if dep==0 and kind!='birch': rs[0]*=1.0; pts.insert(0,pts[0]+np.array((0,0,-.4))); rs.insert(0,r*1.7); rs[1]=r*1.25
        if r>.03*(1 if lod==1 else 2): b.tube(pts,rs,'bark',(10 if dep==0 else 6 if dep==1 else 4) if lod==1 else 5,col=.95 if kind!='birch' else 1.9*.52+.0,cap=False)
        if dep>=2: tips.extend([pts[-1],pts[-2],pts[-3]]); return
        for i in range([7,4][dep]):
            t=q.uniform(.45,1) if dep==0 else q.uniform(.35,1); k=min(n-1,int(t*n))+(1 if dep==0 and kind!='birch' else 0); s=pts[min(k+1,len(pts)-1)]; a=q.uniform(0,6.28) if dep else i*2.4+q.uniform(-.3,.3)
            sp={'oak':.95,'birch':.65}[kind]; nd=v*math.cos(sp)+np.array((math.cos(a),math.sin(a),.12))*math.sin(sp); nd/=np.linalg.norm(nd); limb(s,nd,L*q.uniform(.52,.7),rs[min(k+1,len(rs)-1)]*.62,dep+1)
    if kind=='fir':
        b.tube([(0,0,-.4),(0,0,.1),(0,0,H*.5),(0,0,H*.97)],[.3,.2,.13,.02],'bark',8 if lod==1 else 5,cap=False); n=15 if lod==1 else 8
        for i in range(n):
            t=i/(n-1); z=H*(.14+.84*t); R=H*.27*(1-t)**.85+.25; m=max(4,int((9 if lod==1 else 6)*(1-t*.5)))
            for j in range(m):
                a=2*math.pi*(j+q.random()*.6)/m+i; dr=R*q.uniform(.85,1.12); D=np.array((math.cos(a),math.sin(a),0)); s=np.array((-math.sin(a),math.cos(a),0)); W=dr*(.46 if lod==1 else .75); up=np.array((0,0,1.)); o=np.array((0,0,z)); 
                e=o+D*dr-up*dr*.42; mid=o+D*dr*.55-up*dr*.10; nn=[(D*.6+up*.8)]*4; c0,c1=.45,.75+.3*t
                b.face([o-s*W*.3,o+s*W*.3,mid+s*W,mid-s*W],[(.35,0),(.65,0),(1,.5),(0,.5)],'leaf_fir',[c0,c0,c1*.85,c1*.85],True,normals=nn); b.face([mid-s*W,mid+s*W,e+s*W*.8,e-s*W*.8],[(0,.5),(1,.5),(.95,1),(.05,1)],'leaf_fir',[c1*.85,c1*.85,c1,c1],True,normals=nn)
        return done(b,name)
    limb(np.array((0,0,0.)),np.array((0.03,0,1.)),H*(.5 if kind=='oak' else .72),.24 if kind=='oak' else .11,0)
    T=np.array(tips); c=T.mean(0); ext=np.abs(T-c).max(0)+.5; sel=T if lod==1 else T[::3]; per=(4 if kind=='oak' else 3) if lod==1 else 2; sz=(1.15 if kind=='oak' else .8)*(H/7)*(1 if lod==1 else 2.0)
    for p in sel:
        for i in range(per):
            o=p+q.normal(0,.32*H/7,3); nrm=(o-c)/ext; ln=np.linalg.norm(nrm)+1e-6; ndir=nrm/ln*.8+np.array((0,0,.45)); ndir/=np.linalg.norm(ndir)
            f=q.normal(size=3); f/=np.linalg.norm(f); u=np.cross(f,(0,0,1.)); u/=np.linalg.norm(u)+1e-6; w=np.cross(f,u); s=sz*q.uniform(.7,1.15)
            P=[o-u*s*.7-w*s*.7,o+u*s*.7-w*s*.7,o+u*s*.7+w*s*.7,o-u*s*.7+w*s*.7]; ao=float(np.clip(.38+.55*min(1,ln)+.18*nrm[2],.35,1.05))
            b.face(P,[(0,0),(1,0),(1,1),(0,1)],'leaf_'+kind,min(1,ao),True,normals=[ndir]*4)
    done(b,name)
tree('oak_a',11,'oak',8.5);tree('oak_a_far',11,'oak',8.5,.3);tree('oak_b',23,'oak',7);tree('oak_b_far',23,'oak',7,.3);tree('birch_a',5,'birch',9);tree('birch_a_far',5,'birch',9,.3);tree('fir_a',3,'fir',10);tree('fir_a_far',3,'fir',10,.3)
b=MB(); q=np.random.default_rng(6)
for i in range(46):
    a=q.uniform(0,6.28); r=q.uniform(.1,.62); o=np.array((r*math.cos(a),r*math.sin(a),.25+.55*(1-r)+q.uniform(-.1,.2))); f=q.normal(size=3); f/=np.linalg.norm(f); u=np.cross(f,(0,0,1.)); u/=np.linalg.norm(u); w=np.cross(f,u); s=.36; nd=o/np.linalg.norm(o)
    b.face([o-u*s-w*s,o+u*s-w*s,o+u*s+w*s,o-u*s+w*s],[(0,0),(1,0),(1,1),(0,1)],'leaf_oak',float(np.clip(.45+o[2]*.6,0,1)),True,normals=[nd]*4)
done(b,'bush')
json.dump(INFO,open(HERE+'/out/town.json','w'))
for o in OBJ: o.location=(0,0,0)
export(OBJ,HERE+'/out/town.glb')
if '--fbx' in sys.argv: bpy.ops.export_scene.fbx(filepath=HERE+'/out/town.fbx',use_selection=True)
print({k:v['tris'] for k,v in INFO.items()}); print(os.path.getsize(HERE+'/out/town.glb')/1e6)
