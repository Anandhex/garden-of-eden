"""the old orc in colour: skin by area, eyes, tusks, gums and nails. orcskin.coloured(B,iron) after orc.finish(B)"""
from orc import *
from orc import SCAR
def hidecolour(B,o):
    """the colour of an old hide by area, and beside it how rough each area is: 'Kind' holds pores, cracks and shine"""
    from fine import fsof
    Z=B.z;x,y,z=Z.T;ax=abs(x);p=B.a;n=len(p);rs=np.random.RandomState(6);q0=p/1.2;n_=lambda f,k:sum(np.sin(q0@(rs.normal(size=3)*f)+rs.uniform(0,6)) for _ in range(k))/k**.5
    big,mid,fine_,tiny=n_(26,7),n_(85,8),n_(260,9),n_(700,9);mx=lambda d,h,w:d+(np.array(lin(h))-d)*np.clip(np.asarray(w,float),0,1)[:,None];at=lambda c,r:np.exp(-(((np.c_[ax,y,z]-c)/r)**2).sum(1));head=ss(1.30,1.345,z);arm=arm_s(Z);far=ss(.20,.27,arm)*(ax>.2);fs=fsof(B);V_=lambda ids:np.bincount(B.f[np.isin(fs,ids)].ravel(),minlength=n)>0
    f=B.f;E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];dg=np.maximum(np.bincount(E.ravel(),minlength=n),1)
    def av(a,k=1):
        for _ in range(k):s=np.zeros_like(a);np.add.at(s,E[:,0],a[E[:,1]]);np.add.at(s,E[:,1],a[E[:,0]]);a=s/(dg if a.ndim==1 else dg[:,None])
        return a
    nv=np.zeros(n*3,np.float32);o.data.vertices.foreach_get('normal',nv);nv=nv.reshape(-1,3);u=av(p,1)-p;el=av(np.bincount(E[:,0],np.linalg.norm(p[E[:,0]]-p[E[:,1]],axis=1),n)/np.maximum(np.bincount(E[:,0],minlength=n),1),2)+1e-5;cv=av(np.clip((u*nv).sum(1)/el**2,-900,900),2);fold=ss(60,220,cv);ridge=ss(70,240,-cv)
    d=np.tile(np.array(lin('#77704c')),(n,1));d=mx(d,'#5b5233',.60*ss(-.3,1.5,big+.4*mid));d=mx(d,'#8a7c57',.45*ss(.2,1.7,-big+.5*mid));d=mx(d,'#6f4a33',.30*ss(.4,1.9,mid-.3*big))
    d=mx(d,'#4a4a30',.50*ss(1.50,1.60,z)+.30*ss(-.02,.10,y)*ss(1.0,1.2,z)+.35*ss(1.12,1.24,z)*(1-head)*ss(.05,.2,ax));d=mx(d,'#8f8460',.30*at([0,-.14,.98],[.16,.12,.20]))   # weather-dark above, paler on the belly
    bd=1-head;patch=n_(17,6);d=mx(d,'#4f4a2f',.50*bd*ss(.5,1.5,patch+.35*mid));d=mx(d,'#97885f',.42*bd*ss(.5,1.5,-patch+.35*mid));d=mx(d,'#7a5038',.34*bd*ss(.7,1.6,n_(21,6)+.3*mid));d=mx(d,'#5a4f38',.34*bd*at([0,-.13,1.105],[.13,.10,.018]));d=mx(d,'#6e4c37',.30*bd*at([0,-.13,1.20],[.10,.09,.035]))
    # blood under thin skin: nose, cheeks, knuckles, elbows, knees
    red=.62*at([0,-.150,1.415],[.031,.030,.017])+.46*at([.052,-.115,1.425],[.025,.040,.021]);kn=sum(np.exp(-(np.linalg.norm(Z-k,axis=1)/.011)**2) for _,_,k in B.knuckles)
    d=mx(d,'#7c5139',red+.35*np.clip(kn,0,1)+.22*far*ss(.0,1.5,mid))
    # the ears are the same skin as the head, growing browner and thinner only towards their edge
    ear=V_([29]);ew=av(ear.astype(float),14);out=ss(.105,.150,np.linalg.norm(np.c_[ax,y,z]-[.03,-.02,1.44],axis=1));d=mx(d,'#77513a',.55*ew*out);d=mx(d,'#4c3a26',.45*ew*fold)
    # lids: thin, smooth, a little bruised; lips: smooth and dull red-brown, faded at the edge
    r=np.linalg.norm(np.c_[abs(p[:,0]),p[:,1:]]-B.e,axis=1)/B.R;lid=(1-ss(1.10,1.95,r))*(p[:,1]<B.e[1]+.004);d=mx(d,'#69483a',.55*lid);d=mx(d,'#7b4d40',.35*(1-ss(1.0,1.08,r))*(p[:,1]<B.e[1]))
    q=np.clip(ax/.040,0,1);mz=1.3762+2.5*ax**2;top=mz+.0130*(1-q**2.4);bot=mz-.0140*(1-q**2.2);lp=ss(-.0030,.0040,top-z)*ss(-.0040,.0050,z-bot)*(1-ss(.036,.048,ax))*(y<-.095);d=mx(d,'#6a4a39',.60*lp*(1+.12*fine_));d=mx(d,'#5f3a31',.85*V_([47,48,49]))
    # palms and soles stay pale; the back of the hand is dark and spotted
    for _ in range(150):
        k=rs.randint(n);c_=p[k];hn=arm[k]>.385 and ax[k]>.2
        if z[k]<.25 or (z[k]<1.1 and not far[k]):continue
        rr=rs.uniform(.0016,.0060)*(.45 if hn else 1);dd=np.linalg.norm(p-c_,axis=1);d=mx(d,'#3b2f1c',rs.uniform(.25,.60)*(.38 if hn else 1)*(1-ss(rr*.5,rr*1.15,dd*(1+.22*fine_)))*(1-lp)*(1-lid))
    bod=np.nonzero((z<1.30)&(z>.62)&((ax<.24)|(far>.5)))[0];cen_=p[rs.choice(bod,13)]
    for i in range(210):   # age marks on the body, in groups, large enough to be seen from across a street
        c_=p[rs.choice(bod)] if i%3==0 else cen_[i%13]+rs.normal(0,.045,3);kk=np.linalg.norm(p-c_,axis=1).argmin();c_=p[kk];hn=arm[kk]>.385 and ax[kk]>.2;rr=rs.uniform(.0040,.0085)*(2.1 if i%9==0 and not hn else 1)*(.34 if hn else 1);dd=np.linalg.norm(p-c_,axis=1);d=mx(d,rs.choice(('#3a2e1b','#46331f','#332a1a')),rs.uniform(.50,.88)*(.36 if hn else 1)*(1-ss(rr*.45,rr*1.2,dd*(1+.25*fine_)))*bd)
    for P_,w_ in B.cutlines:   # old wounds: a pale, shiny line with a dark drawn edge
        P_=np.array(P_);A_=P_[:-1];e_=P_[1:]-A_;qi=np.nonzero(np.linalg.norm(Z-P_.mean(0),axis=1)<.5*np.linalg.norm(P_[-1]-P_[0])+.03)[0];Y=Z[qi][:,None]-A_[None];t=np.clip((Y*e_).sum(2)/((e_**2).sum(1)+1e-12),0,1);q_=np.linalg.norm(Y-t[...,None]*e_,axis=2);k_=q_.argmin(1);m_=q_.min(1);al_=(k_+t[np.arange(len(qi)),k_])/len(A_);f_=np.sin(np.clip(al_,.03,.97)*math.pi)**.4;wv=w_*(.55+.22*np.sin(al_*31+P_[0,0]*90)+.18*np.sin(al_*67+1));w0=np.zeros(n);w0[qi]=.42*f_*np.exp(-(m_/(2.6*wv))**2);d=mx(d,'#4d4029',w0);w0[qi]=(.50+.22*np.sin(al_*19+2))*f_*np.exp(-(m_/(1.1*wv))**4);d=mx(d,'#9c8465',w0)
    for c0,r0,k in(([.0,1.535],[.055,.030],26),([.075,1.475],[.020,.040],14)):   # age spots on the brow and temples
        for _ in range(k):
            sx=rs.choice((-1,1));cx=c0[0]+rs.normal()*r0[0]*.6 if c0[0]==0 else sx*(c0[0]+rs.normal()*r0[0]);cz=c0[1]+rs.normal()*r0[1]*.6;rr=rs.uniform(.0010,.0034);dd=np.hypot(x-cx,z-cz)*(1+.25*fine_);d=mx(d,'#40321f',rs.uniform(.20,.50)*(1-ss(rr*.5,rr*1.2,dd))*(y<.02))
    d=mx(d,'#33291a',.55*fold*(1-.6*lp));d=mx(d,'#9a8d68',.22*ridge*(1-lp))
    # one scar, a single healed line from the brow over the lid to the cheek
    S=SCAR;best=np.full(n,9.);al=np.zeros(n);L_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(S,axis=0),axis=1))]
    for i in range(len(S)-1):
        ab=S[i+1]-S[i];t=np.clip((np.c_[x,z]-S[i])@ab/(ab@ab),0,1);dd=np.linalg.norm(np.c_[x,z]-S[i]-t[:,None]*ab,axis=1);m=dd<best;best[m]=dd[m];al[m]=(L_[i]+t[m]*(L_[i+1]-L_[i]))/L_[-1]
    w=.00125*(1+.25*np.sin(al*23)+.15*np.sin(al*51+1))*(.45+.55*ss(0,.12,al)*ss(1,.82,al));on=(y<-.05)*(x>0);cut_=ss(.90,.76,al);on=on*cut_;d=mx(d,'#58402c',.42*np.exp(-(best/(2.0*w))**2)*on);d=mx(d,'#a08268',.72*np.exp(-(best/w)**4)*on*(1-.45*fold));scar=np.exp(-(best/(1.6*w))**2)*on*cut_
    d=d*(1+.05*fine_+.04*mid)[:,None]
    a=o.data.attributes['Col'];a.data.foreach_set('color',np.c_[np.clip(d,0,1),np.ones(n)].astype(np.float32).ravel())
    smooth=np.clip(lid*.85+lp*.75+scar*.8+.4*ew,0,1);pore=np.clip((.10+.10*head+.95*at([0,-.15,1.42],[.040,.05,.026])+.70*at([.055,-.11,1.42],[.032,.05,.030])+.25*head*ss(1.49,1.53,z))*(1-smooth),0,1);el_=np.exp(-((arm-.235)/.05)**2)*(ax>.2);palm=far*ss(.1,.7,-(nv[:,0]*np.sign(x)))*ss(.40,.46,arm);kn2=sum(np.exp(-(np.linalg.norm(Z-k,axis=1)/.013)**2) for _,_,k in B.knuckles);crack=np.clip(.80*kn2+.45*palm*ss(-.3,.9,mid)+.40*np.exp(-((arm-.222)/.018)**2)*(ax>.2)*ss(.1,.8,nv[:,1])+.60*(1-ss(.02,.06,z)),0,1)*(1-smooth);wr=np.exp(-((arm-.400)/.016)**2)*(ax>.2);fj=far*ss(.415,.45,arm);lines=np.clip(.85*np.exp(-((r-1.9)/.75)**2)*(p[:,1]<B.e[1]+.02)*(1-.6*lid)+.45*el_+.60*wr+.42*fj+.36*bd+.10*head+.30*np.exp(-((z-1.315)/.022)**2)*(ax<.12),0,1)*(1-.7*smooth);shine=np.clip(.60-.14*lp-.10*lid-.10*at([0,-.15,1.42],[.03,.04,.02])-.06*head*ss(1.50,1.56,z)+.06*fine_,.3,.8)
    if 'Kind' in o.data.attributes:o.data.attributes.remove(o.data.attributes['Kind'])
    vcol(o,np.c_[pore,crack,shine],'Kind');'Kind2' in o.data.attributes and o.data.attributes.remove(o.data.attributes['Kind2']);vcol(o,np.c_[lines,lines,lines],'Kind2');o.data.materials.clear();o.data.materials.append(ao(hidemat(),.014,'#241a0f',.50))
def gummat():
    """dark, blotched gum, a little wet: it takes the light softly and never as a flat patch"""
    m=mat('gum',lin('#2b1812'),.44,sss=.06,spec=.14);b,l,nn,ma,rg,mix,tex,bump=_nodes(m);n1=tex('Noise',160);n2=tex('Noise',620);l.new(mix(rg(n1,.35,.68),'#26150f','#4a2a20'),b.inputs['Base Color']);l.new(ma('ADD',.34,ma('MULTIPLY',n2,.22)),b.inputs['Roughness']);bump(ma('ADD',n1,ma('MULTIPLY',n2,.5)),.0007);return ao(m,.006,'#0d0604',.8)
def hidemat():
    """old hide: pores, cracked calluses and fine creases, as much of each as 'Kind' says"""
    m=mat('skin',vc='Col',rough=.55,sss=.10,spec=.42);t=m.node_tree;N=t.nodes;l=t.links;b=N['Principled BSDF'];nn=lambda k,**v:[N.new('ShaderNode'+k)] and [setattr(N[-1],a,c) for a,c in v.items()] and N[-1] or N[-1]
    def ma(op,a,c):q=nn('Math',operation=op);[l.new(v,q.inputs[i]) if hasattr(v,'links') else setattr(q.inputs[i],'default_value',v) for i,v in enumerate((a,c))];return q.outputs[0]
    k2=nn('VertexColor',layer_name='Kind2');s2=nn('SeparateColor');l.new(k2.outputs[0],s2.inputs[0]);k=nn('VertexColor',layer_name='Kind');s=nn('SeparateColor');l.new(k.outputs[0],s.inputs[0]);co=nn('TexCoord');ns=nn('TexNoise');ns.inputs['Scale'].default_value=170;ns.inputs['Detail'].default_value=3;l.new(co.outputs['Object'],ns.inputs['Vector'])
    wp=nn('MixRGB',blend_type='LINEAR_LIGHT');wp.inputs[0].default_value=.0016;l.new(co.outputs['Object'],wp.inputs[1]);l.new(ns.outputs['Color'],wp.inputs[2])
    def vo(sc_,feat):q=nn('TexVoronoi',feature=feat);q.inputs['Scale'].default_value=sc_;l.new(wp.outputs[0],q.inputs['Vector']);return q.outputs['Distance']
    pores=ma('MULTIPLY',ma('MINIMUM',ma('MULTIPLY',vo(760,'F1'),2.2),1.),s.outputs[0]);cr=ma('MULTIPLY',ma('MINIMUM',ma('MULTIPLY',vo(210,'DISTANCE_TO_EDGE'),9.),1.),s.outputs[1]);c2=ma('MULTIPLY',ma('MINIMUM',ma('MULTIPLY',vo(520,'DISTANCE_TO_EDGE'),3.2),1.),ma('MULTIPLY',s2.outputs[0],.55))
    h=ma('ADD',ma('ADD',ma('MULTIPLY',pores,.42),cr),ma('ADD',c2,ma('MULTIPLY',ns.outputs[0],.34)));bp=nn('Bump');bp.inputs['Strength'].default_value=.75;bp.inputs['Distance'].default_value=.00034;l.new(h,bp.inputs['Height']);l.new(bp.outputs[0],b.inputs['Normal']);l.new(s.outputs[2],b.inputs['Roughness'])
    sp=nn('TexNoise');sp.inputs['Scale'].default_value=420;sp.inputs['Detail'].default_value=4;l.new(co.outputs['Object'],sp.inputs['Vector']);mr=nn('MapRange');mr.inputs[1].default_value=.3;mr.inputs[2].default_value=.7;mr.inputs[3].default_value=.86;mr.inputs[4].default_value=1.14;l.new(sp.outputs[0],mr.inputs[0]);i=b.inputs['Base Color'];x=nn('VectorMath',operation='SCALE');l.new(i.links[0].from_socket,x.inputs[0]);l.new(mr.outputs[0],x.inputs['Scale']);l.new(x.outputs[0],i);return m
def eyes(B,iris=('#120b06','#40270f','#7d5524'),white='#ada07e',tint=('#9c7a4c','#8f5440','#9a8248'),vein=.85,nv=34,ring=None,pupil=.33,lidshade=0):
    """old eyes: whites gone yellow, brown and pink towards the corners, with fine red veins that thin out before they reach the iris"""
    for q in [q for q in bpy.data.objects if q.name.startswith('eye')]:bpy.data.objects.remove(q)
    A=720;th=np.r_[np.linspace(0,1.65,300),np.linspace(1.67,math.pi,24)];an=np.arange(A)/A*2*math.pi;T,W=np.meshgrid(th,an,indexing='ij');v=np.stack([np.sin(T)*np.cos(W),-np.cos(T),np.sin(T)*np.sin(W)],-1);v*=(1+.035*np.maximum(0,1-(T/.66)**2))[...,None];r=T/.485;L=lambda h:np.array(lin(h));me=mat('eyeM',vc='Col',rough=.06,spec=.5)
    for sd in(-1,1):
        rs=np.random.RandomState(12+sd);C=np.ones(T.shape+(3,))*L(white);bl=lambda C,h,w:C+(L(h)-C)*np.clip(w,0,1)[...,None];C=bl(C,tint[0],.55*ss(.70,1.35,T));C=bl(C,tint[1],.40*ss(.95,1.5,T));blot=sum(np.sin(W*k+T*rs.uniform(2,9)+rs.uniform(0,6)) for k in(2,3,5,7))/2;C=bl(C,tint[2],.35*ss(.2,1.4,blot)*ss(.5,.7,T))
        for i in range(nv):
            w0=rs.uniform(0,2*math.pi);t1=rs.uniform(.46,.78);s_=rs.uniform(.5,1)*(.6+.4*abs(math.cos(w0)));pa=w0+(T-1.4)*rs.normal(0,.35)+.07*np.sin(T*rs.uniform(9,16)+rs.uniform(0,6))+.03*np.sin(T*rs.uniform(25,40)+rs.uniform(0,6))
            for k_,(b0,sg) in enumerate(((9,0),(rs.uniform(.9,1.2),rs.choice((-1,1))),(rs.uniform(.75,1.),rs.choice((-1,1))))):
                q=pa+sg*np.maximum(0,b0-T)*rs.uniform(.3,.7);dd=abs((W-q+math.pi)%(2*math.pi)-math.pi)*np.sin(T);on=ss(t1,t1+.16,T)*(1 if k_==0 else ss(b0+.01,b0-.03,T));C=bl(C,'#7c2418',vein*s_*on*np.exp(-(dd/(.0100+.009*ss(t1,1.5,T)))**2))
        c0,c1,c2=(L(h) for h in iris);f=sum(rs.uniform(.3,1)*np.sin(W*k+rs.uniform(0,6)+T*rs.uniform(-6,6)) for k in(11,19,29,37,53,71,97))/3.4;I=c1+(c2-c1)*np.clip(.45+.30*f*ss(.35,.6,r)-.35*v[...,2]/.5,0,1)[...,None];I=I+(c0-I)*(.92*ss(.70,1.0,r)+.35*np.exp(-((r-.40)/.05)**2))[...,None].clip(0,1);I=I if ring is None else I+(L(ring)-I)*(.75*(1-ss(.40,.66,r+.05*f)))[...,None]
        I=I*(1-ss(pupil+.04,pupil,r))[...,None]+.003;C=C+(I-C)*(1-ss(.95,1.10,r))[...,None]
        C=C*(1-lidshade*ss(.12,.42,v[...,2]))[...,None]
        fa=[(i*A+j,i*A+(j+1)%A,(i+1)*A+(j+1)%A,(i+1)*A+j) for i in range(len(th)-1) for j in range(A)];o=obj('eye',B.e*[sd,1,1]+v.reshape(-1,3)*B.R,fa,me);vcol(o,C.reshape(-1,3))
def coloured(B,iron):
    """the orc's own colours on a finished head and body: skin, eyes, tusks, gums, nails"""
    person(B,'#8a8258',hairc='#6a655a',browt=2.3,browh=.6,browtilt=.10,lash=.3);hidecolour(B,bpy.data.objects['body']);eyes(B)
    tuskset(B,ivorymat(),bandmat(),gummat());nails(B,nailmat())
    for q in [q for q in bpy.data.objects if q.name.split('.')[0] in('tusk','tusk_broken')]:   # how far from the gum: r; how worn: g
        v=np.array([w_.co[:] for w_ in q.data.vertices]);h=(v[:,2]-v[:,2].min())/max(1e-6,np.ptp(v[:,2]));vcol(q,np.c_[h,h,h],'Kind')
    wm=mat('wetm',vc='Col',rough=.16,sss=.1,spec=.5);b_,l_,nn_,*_=_nodes(wm);k_=nn_('VertexColor',layer_name='Kind');l_.new(k_.outputs[0],b_.inputs['Roughness']);wet(B,wm,('#a8625a','#5d4e35','#4a2620'),duct=.83)
def _nodes(m):
    t=m.node_tree;N=t.nodes;l=t.links
    def nn(k,**v):
        q=N.new('ShaderNode'+k);[setattr(q,a,c) for a,c in v.items()];return q
    def ma(op,*A):
        q=nn('Math',operation=op);[l.new(v,q.inputs[i]) if hasattr(v,'links') else setattr(q.inputs[i],'default_value',v) for i,v in enumerate(A)];return q.outputs[0]
    def rg(v,a,c,d=0.,e=1.):q=nn('MapRange',interpolation_type='SMOOTHSTEP');l.new(v,q.inputs[0]);[setattr(q.inputs[i+1],'default_value',w) for i,w in enumerate((a,c,d,e))];return q.outputs[0]
    def mix(f,a,b):
        x=nn('Mix',data_type='RGBA');l.new(f,x.inputs[0]) if hasattr(f,'links') else setattr(x.inputs[0],'default_value',f)
        for i,c in((6,a),(7,b)):l.new(c,x.inputs[i]) if hasattr(c,'links') else setattr(x.inputs[i],'default_value',(*lin(c),1))
        return x.outputs[2]
    def tex(k,scale,stretch=(1,1,1),**v):
        co=nn('TexCoord');mp=nn('Mapping');mp.inputs['Scale'].default_value=stretch;l.new(co.outputs['Object'],mp.inputs[0]);q=nn('Tex'+k,**v);q.inputs['Scale'].default_value=scale;l.new(mp.outputs[0],q.inputs['Vector'])
        if k=='Noise':q.inputs['Detail'].default_value=5
        return q.outputs['Distance'] if k=='Voronoi' else q.outputs[0]
    def bump(h,dist,st=1.):b=nn('Bump');b.inputs['Strength'].default_value=st;b.inputs['Distance'].default_value=dist;l.new(h,b.inputs['Height']);l.new(b.outputs[0],N['Principled BSDF'].inputs['Normal'])
    return N['Principled BSDF'],l,nn,ma,rg,mix,tex,bump
def ivorymat():
    """an old tusk: yellow-brown where it leaves the gum, stained in streaks, cracked lengthwise, scratched, worn pale and smooth at the tip"""
    m=mat('ivory',rough=.4,spec=.45,sss=.08);b,l,nn,ma,rg,mix,tex,bump=_nodes(m);k=nn('VertexColor',layer_name='Kind');s=nn('SeparateColor');l.new(k.outputs[0],s.inputs[0]);h=s.outputs[0]
    st=tex('Noise',260,(1,1,.22));bl=tex('Noise',150);root=rg(ma('ADD',h,ma('MULTIPLY',ma('SUBTRACT',st,.5),.42)),.34,.86,1.,0.);line=lambda v,w:rg(ma('ABSOLUTE',ma('SUBTRACT',v,.5)),.0,w,1.,0.);cr=ma('MULTIPLY',line(tex('Noise',330,(1,1,.045)),.007),rg(bl,.46,.58));sc_=ma('MULTIPLY',line(tex('Noise',420,(.10,.5,1.6)),.006),rg(tex('Noise',90),.50,.62))
    c=mix(rg(st,.35,.70),'#c8b78f','#ab925f');c=mix(ma('MULTIPLY',root,.88),c,'#6b4a26');c=mix(ma('MULTIPLY',rg(h,.80,1.),.45),c,'#d8ccb0');c=mix(ma('MULTIPLY',cr,.75),c,'#3a2816');c=mix(ma('MULTIPLY',sc_,.35),c,'#7d6640');l.new(c,b.inputs['Base Color']);l.new(rg(h,0.,1.,.50,.30),b.inputs['Roughness']);bump(ma('SUBTRACT',ma('MULTIPLY',st,.35),ma('ADD',cr,ma('MULTIPLY',sc_,.45))),.00035);return m
def bandmat():
    """hammered iron that has been knocked about for thirty years"""
    m=mat('band',rough=.45,spec=.5);b,l,nn,ma,rg,mix,tex,bump=_nodes(m);b.inputs['Metallic'].default_value=.85;ge=nn('NewGeometry').outputs['Pointiness'];sc_=ma('MULTIPLY',rg(ma('ABSOLUTE',ma('SUBTRACT',tex('Noise',380,(.12,.4,1.5)),.5)),0,.010,1.,0.),rg(tex('Noise',160),.44,.58));dn=tex('Voronoi',240);ru=rg(tex('Noise',220),.52,.66)
    c=mix(rg(ge,.505,.57),'#4a4540','#9a9186');c=mix(ma('MULTIPLY',ru,.6),c,'#4c2d1b');c=mix(ma('MULTIPLY',sc_,.7),c,'#a59c90');l.new(c,b.inputs['Base Color']);l.new(ma('ADD',.36,ma('MULTIPLY',ru,.35)),b.inputs['Roughness']);bump(ma('SUBTRACT',ma('MULTIPLY',rg(dn,.0,.7),.9),ma('MULTIPLY',sc_,.5)),.0006);return m
def nailmat():
    """thick horn: ridges that run to the tip, small cracks, and dirt packed under the end ('Kind' r: how near the tip, g: across)"""
    m=mat('nail',rough=.42,spec=.4,sss=.05);b,l,nn,ma,rg,mix,tex,bump=_nodes(m);k=nn('VertexColor',layer_name='Kind');s=nn('SeparateColor');l.new(k.outputs[0],s.inputs[0]);u,v,sd=s.outputs
    cb=nn('CombineXYZ');l.new(ma('MULTIPLY',v,1.),cb.inputs[0]);l.new(ma('MULTIPLY',u,.07),cb.inputs[1]);l.new(sd,cb.inputs[2]);ns=nn('TexNoise');ns.inputs['Scale'].default_value=26;ns.inputs['Detail'].default_value=6;l.new(cb.outputs[0],ns.inputs['Vector']);r_=ns.outputs[0];fi=tex('Noise',1100)
    c=mix(rg(r_,.35,.66),'#6a5a3f','#93825c');c=mix(ma('MULTIPLY',rg(u,.0,.16,1.,0.),.45),c,'#a38f6c');di=rg(ma('ADD',u,ma('MULTIPLY',ma('SUBTRACT',fi,.5),.10)),.86,.95);c=mix(ma('MULTIPLY',di,.85),c,'#1f170e');c=mix(ma('MULTIPLY',rg(fi,.55,.70),.35),c,'#40321d');l.new(c,b.inputs['Base Color']);l.new(rg(fi,.3,.7,.34,.52),b.inputs['Roughness']);bump(ma('ADD',r_,ma('MULTIPLY',fi,.18)),.00055);return m
