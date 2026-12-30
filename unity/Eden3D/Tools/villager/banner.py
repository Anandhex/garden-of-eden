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
kx,ky=420,520;CW,CH=.74,.98;U,Vv=np.meshgrid(np.linspace(-1,1,kx),np.linspace(0,1,ky));nz=lambda f,s,k=6:sum(np.sin(U*f*rs.normal()+Vv*f*1.3*rs.normal()+rs.uniform(0,6)) for _ in range(k))/k**.5*s
G=np.zeros((ky,kx,3));down=np.array([0,0,-1.]);X0=un(X);wid=CW/2*(1-.05*Vv+.015*np.sin(Vv*9)*Vv);sag=.018*np.cos(U*math.pi*4.5)*np.exp(-Vv*7)*-1
fold=(.020*np.sin(U*7.5+.8*np.sin(Vv*3)+1)+.012*np.sin(U*13+Vv*2)+.030*np.sin(U*2.6+Vv*1.6))*ss(.0,.55,Vv)+.010*np.sin(U*14.1)*np.exp(-Vv*5)+nz(16,.0022)
yz=np.interp(U,t,YP[:,2])-YP[30,2];G=YP[30]+X0*(U*wid)[...,None]*[1,1,0]+np.stack([0*U,-.004-fold-.035*Vv**1.5,yz-.030-Vv*CH*(1+.03*np.sin(U*3))+sag],-1)
fr=1-(.20+.10*np.sin(U[0]*4+1)+.10*abs(np.sin(U[0]*9+.5))+.07*abs(np.sin(U[0]*21))+.03*np.abs(rs.normal(0,1,kx)));fr=np.minimum(fr,1-.02);
for c,w,d in((-.52,.045,.34),(.18,.035,.42),(.66,.06,.30),(-.12,.02,.20)):fr=np.minimum(fr,np.where(abs(U[0]-c)<w,1-d*(1-abs(U[0]-c)/w)**.7-.10,9))
keep=Vv<fr[None]+.006*np.sin(U*180);sidecut=1-.035*abs(np.sin(Vv*13+1))-.03*abs(np.sin(Vv*31))-.02*rs.rand(ky)[:,None];keep&=abs(U)<sidecut
hd=np.full(U.shape,9.)
for c,v,a,b,t_ in((.42,.34,.055,.040,.4),(-.60,.50,.045,.050,1.),(.05,.60,.050,.028,.2),(.62,.62,.030,.050,2.),(-.28,.18,.022,.016,0),(-.35,.66,.06,.03,.8),(.30,.13,.016,.02,1)):
    x_,y_=(U-c)*CW/2,(Vv-v)*CH;q=np.hypot((x_*math.cos(t_)+y_*math.sin(t_))/a/.62,(-x_*math.sin(t_)+y_*math.cos(t_))/b/.62)+.18*np.sin(np.arctan2(y_,x_)*5+c*9)+.10*np.sin(np.arctan2(y_,x_)*11);hd=np.minimum(hd,q)
keep&=hd>1
xm,ym=U*CW/2,(Vv-.40)*CH;ra,th_=np.hypot(xm,ym),np.arctan2(xm,-ym);ring_=np.exp(-((ra-.205)/.017)**8)*(1-ss(.93,.99,np.cos(th_-.75))) ;jj=ss(-1.05,1.05,ym/.165)
cx_=-.045+.115*jj**1.7*1.0;half=.052*np.clip(jj,0,1)**.8;tusk_=((abs(xm+.055-cx_*1.0-.0)<half)&(abs(ym)<.150)).astype(float);sy=np.maximum(ring_,tusk_);[None for _ in range(1)]
for _ in range(2):sy=(sy+np.roll(sy,1,0)+np.roll(sy,-1,0)+np.roll(sy,1,1)+np.roll(sy,-1,1))/5
worn=np.clip(.80+.30*nz(60,1.)-.45*ss(.3,1.4,nz(120,1.)),.12,.95);base=np.array(lin('#4a2019'));fade=np.array(lin('#74584a'));dirt=np.array(lin('#2c2118'));cream=np.array(lin('#b7a27c'));w1=np.clip(.38+.16*nz(9,1.)+.12*nz(45,1.)+.08*nz(150,1.)+.25*np.exp(-((1-abs(U))/.12)),0,1)[...,None];Cc=base*(1-w1)+fade*w1;q=np.clip(.80*ss(.40,1.,Vv+.08*nz(14,1.)+.05*nz(60,1.))+.30*ss(.5,1.6,nz(23,1.)),0,.9)[...,None];q2=np.clip(sy*worn,0,1)[...,None];Cc=Cc*(1-q2)+cream*q2;Cc=Cc*(1-q)+dirt*q;bu=np.clip(1.32-hd,0,1)[...,None]*1.6;Cc=Cc*(1-np.clip(bu,0,.8))+np.array([.012,.008,.006])*np.clip(bu,0,.8);eb=np.clip(1-(fr[None]-Vv)/.05,0,1)[...,None]*.5;Cc=Cc*(1-eb)+dirt*eb
ix=np.arange(ky*kx).reshape(ky,kx);kq=keep[:-1,:-1]&keep[1:,:-1]&keep[1:,1:]&keep[:-1,1:];Fq=np.c_[ix[:-1,:-1][kq],ix[1:,:-1][kq],ix[1:,1:][kq],ix[:-1,1:][kq]];Uq,iv=np.unique(Fq,return_inverse=True);clothm=mat('clan',vc='Col',rough=.9,spec=.15,sheen=.15);b_,l_,nn_,ma_,rg_,mix_,tex_,bump_=_nodes(clothm);w_=nn_('TexWave',bands_direction='X');w_.inputs['Scale'].default_value=260;w2=nn_('TexWave',bands_direction='Z');w2.inputs['Scale'].default_value=260;co=nn_('TexCoord');[l_.new(co.outputs['Object'],k.inputs['Vector']) for k in(w_,w2)];bump_(ma_('ADD',ma_('ADD',w_.outputs[1],w2.outputs[1]),ma_('MULTIPLY',tex_('Noise',240),1.2)),.0007)
o=obj('banner',G.reshape(-1,3)[Uq],iv.reshape(-1,4),clothm);vcol(o,.68*Cc.reshape(-1,3)[Uq]);s=o.modifiers.new('t','SOLIDIFY');s.thickness=.0014;s.offset=0
LP=[]   # laced to the yoke through its upper edge
for x in np.linspace(-.93,.93,13):
    j=int((x+1)/2*(kx-1));c=np.array([np.interp(x*CW/2/YL,t,YP[:,i]) for i in range(3)]);a=np.linspace(0,2*math.pi,24);e=G[6,j];hh=(c[2]-e[2])/2+.0145/2+.003;LP.append((np.c_[np.full(24,c[0])+.004*np.sin(a),(c[1]*.5+e[1]*.5)+.0185*np.cos(a),(c[2]+.0145+.003+e[2])/2+hh*np.sin(a)],np.full(24,.0022),np.full(24,.0022),np.tile(X0,(24,1))))
tubes('lace',LP,rope,6)
E_=np.sort(np.concatenate([Fq[:,[i,(i+1)%4]] for i in range(4)]),1);un_,ct=np.unique(E_,axis=0,return_counts=True);bd=np.unique(un_[ct==1]);bd=bd[(bd//kx)>12];FL_=[]   # loose threads along every torn edge
for i in rs.choice(bd,min(len(bd),1500),False):
    p=G.reshape(-1,3)[i];tt=np.linspace(0,1,6)[:,None];d=np.array([rs.normal(0,.5),rs.normal(0,.3)-.15,-1.]);FL_.append((p+d*tt*rs.uniform(.004,.030)+np.array([rs.normal(0,.006),rs.normal(0,.006),0])*np.sin(tt*3),.00028*(1-.6*tt[:,0])))
thm=mat('threads',lin('#5a3428'),.9);curves('threads',FL_,thm)
