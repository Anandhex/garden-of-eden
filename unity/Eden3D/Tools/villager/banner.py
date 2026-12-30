u_=ax;s_=un(np.cross(u_,[0,1,0]));f_=np.cross(s_,u_);on=lambda h:foot+u_*(h/u_[2]);rs=np.random.RandomState(21)
def woodmat():
    """ash wood handled for a lifetime: long grain, dark where hands have been, dents, splits, mud at the foot"""
    m=mat('ash',rough=.55,spec=.35);b,l,nn,ma,rg,mix,tex,bump=_nodes(m);g=tex('Noise',170,(1,1,.035));g2=tex('Noise',60,(1,1,.05));md=tex('Noise',26);line=lambda v,w:rg(ma('ABSOLUTE',ma('SUBTRACT',v,.5)),.0,w,1.,0.);cr=ma('MULTIPLY',line(tex('Noise',90,(1,1,.022)),.010),rg(md,.48,.60));z=nn('SeparateXYZ');l.new(nn('NewGeometry').outputs['Position'],z.inputs[0]);h=z.outputs[2]
    hand=ma('MULTIPLY',rg(h,.82,.95),rg(h,1.28,1.42,1.,0.));c=mix(rg(g,.35,.65),'#8a6d49','#5d4429');c=mix(ma('MULTIPLY',rg(g2,.45,.65),.5),c,'#4a341f');c=mix(ma('MULTIPLY',hand,.62),c,'#2c1c10');c=mix(ma('MULTIPLY',cr,.85),c,'#160d07');c=mix(ma('MULTIPLY',rg(ma('ADD',h,ma('MULTIPLY',md,.2)),.12,.30,1.,0.),.7),c,'#5f5241');l.new(c,b.inputs['Base Color']);l.new(ma('SUBTRACT',.62,ma('MULTIPLY',hand,.24)),b.inputs['Roughness']);bump(ma('SUBTRACT',ma('MULTIPLY',g,.5),cr),.0010);return m
wood=woodmat();n=160;H=np.linspace(0,3.30,n);P=np.array([on(h) for h in H]);wb=np.where((H>1.05)&(H<1.75),0,1.)*ss(.0,.12,abs(H-1.4)-.35);r=RP-.0003+wb*(.0016*np.sin(H*5.1)+.0011*np.sin(H*13+1)+.0010*rs.normal(0,1,n)*.4);r=r*(1-.10*ss(2.2,3.3,H));tubes('pole',[(P,r,r*.985,np.tile(f_,(n,1)))],wood,28)
hp=lambda h0,h1,k,nm,m:tubes(nm,[(np.array([on(h) for h in np.linspace(h0,h1,len(k))]),RP+np.array(k),RP+np.array(k),np.tile(f_,(len(k),1)))],m,28)
hp(-.004,.13,[.000,.004,.005,.005,.0045,.0052,.0005],'ferrule',iron);hp(3.27,3.36,[-.002,.004,.006,.006,.003,-.004,-.012,-.022],'polecap',iron)
# the yoke and its lashings
yh=3.10;yc=on(yh)+f_*(-RP-.014);sg=-1 if f_[1]>0 else 1;yc=on(yh)-np.array([0,1.,0])*(RP+.013);X=un(np.array([1.,0,0])-u_*u_[0]);X=un(X+[0,0,-.035]);YL=.42;t=np.linspace(-1,1,60);YP=yc+X*(t*YL)[:,None]+np.array([0,0,-1.])*(.012*t**2)[:,None];yr=.0145+.0012*np.sin(t*9)+.0008*np.sin(t*23);tubes('yoke',[(YP,yr,yr,np.tile([0,-1.,0],(60,1)))],wood,20)
rope=mat('rope',lin('#8a7550'),.9);b_,l_,nn_,ma_,rg_,mix_,tex_,bump_=_nodes(rope);bump_(tex_('Noise',600),.0012);RL=[]
for q in range(9):   # crossed turns round pole and yoke
    a=np.linspace(0,2*math.pi,40);o_=(q-4)*.0062;d1=un(X+u_*(1 if q%2 else -1));d2=np.array([0,1.,0]);mid=(yc+on(yh))/2;RL.append((mid+np.cross(d1,d2)*0+d2*((RP+.0145+.0145+.004)*np.cos(a))[:,None]*1.0+np.cross(d1,d2)*((.0265+.010)*np.sign(np.sin(a))*abs(np.sin(a))**.6)[:,None]+d1*o_,np.full(40,.0033),np.full(40,.0033),np.tile(d1,(40,1))))
tubes('lashing',RL,rope,8)
# the cloth: a hand-woven clan standard. Faded, soaked, burnt and torn; the sign on it is one tusk inside a broken ring
kx,ky=600,780;CW,CH=.74,.98;U,Vv=np.meshgrid(np.linspace(-1,1,kx),np.linspace(0,1,ky));nz=lambda f,s,k=6:sum(np.sin(U*f*rs.normal()+Vv*f*1.3*rs.normal()+rs.uniform(0,6)) for _ in range(k))/k**.5*s
G=np.zeros((ky,kx,3));down=np.array([0,0,-1.]);X0=un(X);wid=CW/2*(1-.05*Vv+.015*np.sin(Vv*9)*Vv);sag=.018*np.cos(U*math.pi*4.5)*np.exp(-Vv*7)*-1
sh_=lambda a:(np.sin(a)+.38*np.sin(2*a+.5)+.12*np.sin(3*a+1))   # heavy cloth: round backs and narrow valleys, deeper towards the hem
fold=(.043*sh_(U*7.2+.9*np.sin(Vv*2.4)+1)*(.45+.75*Vv)+.019*sh_(U*13.5+Vv*2.2+.6*np.sin(U*3))+.036*np.sin(U*2.4+Vv*1.5+.4))*ss(.0,.50,Vv)+.013*sh_(U*14.1)*np.exp(-Vv*5)+.007*np.sin(Vv*17+U*6)*np.exp(-((abs(U)-.62)/.30)**2)*ss(.25,.5,Vv)+nz(16,.0026)
yz=np.interp(U,t,YP[:,2])-YP[30,2];G=YP[30]+X0*(U*wid)[...,None]*[1,1,0]+np.stack([0*U,-.004-fold-.035*Vv**1.5,yz-.030-Vv*CH*(1+.03*np.sin(U*3))+sag],-1)
pz=G[...,2];pc=foot[None,None]+u_*(pz/u_[2])[...,None];dx=abs(G[...,0]-pc[...,0]);lim_=pc[...,1]-RP*1.05-.007+.42*np.maximum(dx-RP*.7,0);k_=.010;G[...,1]=np.where(True,-k_*np.logaddexp(-G[...,1]/k_,-lim_/k_),0);on_pole=np.exp(-(dx/.075)**2)   # it hangs against the pole and falls away on both sides, so the pole stays behind it
fr=1-(.20+.10*np.sin(U[0]*4+1)+.10*abs(np.sin(U[0]*9+.5))+.07*abs(np.sin(U[0]*21))+.014*np.abs(rs.normal(0,1,kx)));fr=np.minimum(fr,1-.02);
fr=np.where(abs(U[0])<.24,np.maximum(fr,.80+.03*np.sin(U[0]*31)+.02*np.sin(U[0]*77+1)),fr)
for c,w,d in((-.55,.050,.36),(.46,.030,.30),(.72,.06,.34),(-.34,.018,.16)):fr=np.minimum(fr,np.where(abs(U[0]-c)<w,1-d*(1-abs(U[0]-c)/w)**.7-.10,9))
keep=Vv<fr[None]+.006*np.sin(U*180);sidecut=1-.035*abs(np.sin(Vv*13+1))-.03*abs(np.sin(Vv*31))-.02*rs.rand(ky)[:,None];keep&=abs(U)<sidecut
hd=np.full(U.shape,9.)
def rip(P,w,seed,rag=.45):
    """a tear along a line of points: it opens unevenly, runs out to nothing at its ends, and its edges are frayed"""
    global hd
    r_=np.random.RandomState(seed);P=np.array(P,float);t0=np.linspace(0,1,len(P));t=np.linspace(0,1,90);L=np.stack([np.interp(t,t0,P[:,0])*CW/2,np.interp(t,t0,P[:,1])*CH],1);d=np.gradient(L,axis=0);nn=np.c_[-d[:,1],d[:,0]];nn/=np.linalg.norm(nn,axis=1)[:,None];wob=sum(r_.normal(0,1/k**.8)*np.sin(t*k*6.3+r_.uniform(0,6)) for k in range(1,14));L=L+nn*(wob*.0035)[:,None]
    prof=np.sin(np.clip(t,.0,1)*math.pi)**.75*(1+rag*sum(r_.normal(0,.5)*np.sin(t*k*6.3+r_.uniform(0,6)) for k in(3,5,9,14,23)));wd=np.maximum(prof,.03)*w;X_=np.stack([U*CW/2,Vv*CH],-1);lo,hi=L.min(0)-.05,L.max(0)+.05;m=((X_>lo)&(X_<hi)).all(2);D=np.linalg.norm(X_[m][:,None]-L[None],axis=2);q=(D/wd[None]).min(1)+.25*r_.normal(0,1,m.sum())*.25+.16*np.sin(X_[m][:,0]*1500);hd[m]=np.minimum(hd[m],q)
rip([(1.02,.30),(.80,.325),(.62,.31),(.52,.36)],.0125,3)            # torn in from the edge, along the weave
rip([(-.70,.36),(-.66,.47),(-.71,.60),(-.63,.72)],.0100,5,.7)       # a long split down one fold
rip([(.33,.56),(.40,.63),(.37,.70)],.0165,8,.8)                     # worn right through, wider than it is long
rip([(-.42,.11),(-.33,.135),(-.27,.125)],.0045,11)                   # a short cut under the yoke
rip([(.66,.60),(.60,.66),(.63,.74),(.57,.80)],.0070,14,.6)
rip([(-.34,.66),(-.37,.70)],.0060,17,.9);rip([(-.30,.62),(-.315,.635)],.0030,19,.9)   # moth holes
keep&=hd>1;G[...,1]-=.012*np.exp(-((hd-1)/.9)**2)*(1-on_pole)*np.sign(np.sin(U*9))   # torn edges curl a little
xm,ym=U*CW/2,(Vv-.40)*CH;ra,th_=np.hypot(xm,ym),np.arctan2(xm,-ym);ring_=np.exp(-((ra-.205)/.017)**8)*(1-ss(.93,.99,np.cos(th_-.75))) ;jj=ss(-1.05,1.05,ym/.165)
cx_=-.045+.115*jj**1.7*1.0;half=.052*np.clip(jj,0,1)**.8;tusk_=((abs(xm+.055-cx_*1.0-.0)<half)&(abs(ym)<.150)).astype(float);sy=np.maximum(ring_,tusk_);[None for _ in range(1)]
for _ in range(2):sy=(sy+np.roll(sy,1,0)+np.roll(sy,-1,0)+np.roll(sy,1,1)+np.roll(sy,-1,1))/5
worn=np.clip(.80+.30*nz(60,1.)-.45*ss(.3,1.4,nz(120,1.)),.12,.95);base=np.array(lin('#4a2019'));fade=np.array(lin('#74584a'));dirt=np.array(lin('#2c2118'));cream=np.array(lin('#b7a27c'));w1=np.clip(.38+.16*nz(9,1.)+.12*nz(45,1.)+.08*nz(150,1.)+.25*np.exp(-((1-abs(U))/.12)),0,1)[...,None];Cc=base*(1-w1)+fade*w1;q=np.clip(.80*ss(.40,1.,Vv+.08*nz(14,1.)+.05*nz(60,1.))+.30*ss(.5,1.6,nz(23,1.)),0,.9)[...,None];q2=np.clip(sy*worn,0,1)[...,None];Cc=Cc*(1-q2)+cream*q2;Cc=Cc*(1-q)+dirt*q;bu=np.clip(1.5-hd,0,1)[...,None]*.5;Cc=Cc*(1-np.clip(bu,0,.8))+np.array([.012,.008,.006])*np.clip(bu,0,.8);eb=np.clip(1-(fr[None]-Vv)/.05,0,1)[...,None]*.5;Cc=Cc*(1-eb)+dirt*eb
ix=np.arange(ky*kx).reshape(ky,kx);kq=keep[:-1,:-1]&keep[1:,:-1]&keep[1:,1:]&keep[:-1,1:];Fq=np.c_[ix[:-1,:-1][kq],ix[1:,:-1][kq],ix[1:,1:][kq],ix[:-1,1:][kq]];Uq,iv=np.unique(Fq,return_inverse=True);clothm=mat('clan',vc='Col',rough=.9,spec=.15,sheen=.15);b_,l_,nn_,ma_,rg_,mix_,tex_,bump_=_nodes(clothm);w_=nn_('TexWave',bands_direction='X');w_.inputs['Scale'].default_value=260;w2=nn_('TexWave',bands_direction='Z');w2.inputs['Scale'].default_value=260;co=nn_('TexCoord');[l_.new(co.outputs['Object'],k.inputs['Vector']) for k in(w_,w2)];bump_(ma_('ADD',ma_('ADD',w_.outputs[1],w2.outputs[1]),ma_('MULTIPLY',tex_('Noise',240),1.2)),.0007)
Eb=np.sort(np.concatenate([Fq[:,[i,(i+1)%4]] for i in range(4)]),1);ue,ce=np.unique(Eb,axis=0,return_counts=True);ue=ue[ce==1];Gf=G.reshape(-1,3).copy();db=np.maximum(np.bincount(ue.ravel(),minlength=len(Gf)),1);eb_=np.unique(ue);eb_=eb_[(eb_//kx)>14]
for _ in range(7):   # a torn edge runs slantwise through the weave, not in steps
    a_=np.stack([np.bincount(ue[:,0],Gf[ue[:,1],c],len(Gf))+np.bincount(ue[:,1],Gf[ue[:,0],c],len(Gf)) for c in range(3)],1)/db[:,None];Gf[eb_]=.45*Gf[eb_]+.55*a_[eb_]
G=Gf.reshape(G.shape);o=obj('banner',G.reshape(-1,3)[Uq],iv.reshape(-1,4),clothm);vcol(o,.68*Cc.reshape(-1,3)[Uq]);s=o.modifiers.new('t','SOLIDIFY');s.thickness=.0014;s.offset=0
LP=[]   # laced to the yoke through its upper edge
for x in np.linspace(-.93,.93,13):
    j=int((x+1)/2*(kx-1));c=np.array([np.interp(x*CW/2/YL,t,YP[:,i]) for i in range(3)]);a=np.linspace(0,2*math.pi,24);e=G[9,j];hh=(c[2]-e[2])/2+.0145/2+.003;LP.append((np.c_[np.full(24,c[0])+.004*np.sin(a),(c[1]*.5+e[1]*.5)+.0185*np.cos(a),(c[2]+.0145+.003+e[2])/2+hh*np.sin(a)],np.full(24,.0022),np.full(24,.0022),np.tile(X0,(24,1))))
tubes('lace',LP,rope,6)
E_=np.sort(np.concatenate([Fq[:,[i,(i+1)%4]] for i in range(4)]),1);un_,ct=np.unique(E_,axis=0,return_counts=True);bd=np.unique(un_[ct==1]);bd=bd[(bd//kx)>18];FL_=[]   # loose threads along every torn edge
for i in rs.choice(bd,min(len(bd),2600),False):
    p=G.reshape(-1,3)[i];tt=np.linspace(0,1,6)[:,None];d=np.array([rs.normal(0,.5),rs.normal(0,.3)-.15,-1.]);FL_.append((p+d*tt*rs.uniform(.004,.030)+np.array([rs.normal(0,.006),rs.normal(0,.006),0])*np.sin(tt*3),.00028*(1-.6*tt[:,0])))
gp=np.argwhere((hd<.8)&(Vv<fr[None]-.03)&(abs(U)<.9));
for i in rs.choice(len(gp),130):
    r0,c0=gp[i];a=b=c0
    while a>0 and hd[r0,a]<1.02:a-=1
    while b<kx-1 and hd[r0,b]<1.02:b+=1
    if 2<b-a<40 and a>3 and b<kx-4:tt=np.linspace(0,1,7)[:,None];FL_.append((G[r0,a]*(1-tt)+G[r0,b]*tt+np.array([0,rs.normal(0,.003),-abs(rs.normal(0,.006))])*np.sin(tt*math.pi),np.full(7,.00026)))
thm=mat('threads',lin('#5a3428'),.9);curves('threads',FL_,thm)
