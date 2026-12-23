# Heads as a set of parts that mix: one face with sliders, fronts and backs of hair, beards, hats. Everything in head units, origin at the head's middle.
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
_a=sys.argv; sys.argv=[_a[0],'none']; src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'folk.py')).read(); exec(src[:src.index("only=[")]); sys.argv=_a
FEAT=(-.076,.076,-.098,.062); OUT=[]
AX=['jawW','chinW','chinL','chinF','noseL','noseW','noseUp','noseB','cheek','bone','faceW','brow','ear','neck','mouthF','deep']
def skull(p,o=0): return su(.03,ell(p,(0,.014,.036),A((.080,.097,.092))+o),ell(p,(0,-.012,-.014),A((.060,.075,.066))+o))
def face(p,**v):
    g=lambda n:v.get(n,0.); p=A(p,float); low=1/(1+np.exp((p[...,2]-.012)/.012)); p[...,0]=p[...,0]/(1+.085*g('faceW')*low); q=p.copy(); q[...,0]=np.abs(q[...,0]); x,y,z=q[...,0],q[...,1],q[...,2]
    jw,cw,cl,cf=.0085*g('jawW'),.0055*g('chinW'),.0085*g('chinL'),.0050*g('chinF')
    d=su(.026,skull(p),ell(p,(0,-.036,-.046),A((.033,.048,.041))))                                     # the front of the face, so it does not fall away under the nose
    d=su(.024,d,cap(q,(.042+jw,-.010,-.036-cl*.3),(.010+cw*.8+jw*.3,-.057-cf,-.080-cl),.0175,.0125))
    d=su(.014,d,ell(q,(cw*.6,-.0665-cf,-.0835-cl),(.0110+cw*.7,.0150,.0125)))
    d=su(.018,d,ell(q,(.033,-.049,-.036),(.024+.006*g('cheek'),.029+.0045*g('cheek'),.027+.003*g('cheek')))); d=su(.012,d,ell(q,(.045,-.052,-.019),(.016+.004*g('bone'),.0150+.006*g('bone'),.0095)))
    d=su(.012,d,cap(q,(.012,-.0815-.0035*g('brow'),.026),(.046,-.066-.0025*g('brow'),.024),.0068))
    d=sub(.016,d,ell(q,(.0375,-.112+.004*-g('deep'),-.004),(.021,.0245+.004*g('deep'),.0155)))
    ny=-.1005-.0060*g('noseL'); nz=-.0290+.0060*g('noseUp'); nw=.0019*g('noseW')
    d=su(.0085,d,cap(p,(0,-.0835,.012),(0,ny+.0045,nz+.0035),.0036+nw*.5,.0050+nw),ell(p,(0,ny+.0040,nz+.0008),(.0052+nw,.0056,.0047+nw*.5)),ell(q,(.0062+nw*1.3,ny+.0110,nz-.0012),(.0042+nw,.0072,.0042)))
    if g('noseB'): d=su(.006,d,ell(p,(0,-.0885-.0035*g('noseB'),-.004),(.0042,.0052*max(.2,1+.4*g('noseB')),.0080)))
    d=su(.008,d,ell(p,(0,-.0745-.0040*g('mouthF'),-.0590),(.0175,.0135,.0115))); d=sub(.0035,d,cap(q,(0,-.0925-.004*g('mouthF'),-.0592),(.0085,-.0885-.0035*g('mouthF'),-.0588),.0012,.0007))
    e=1+.28*g('ear'); d=su(.005,d,sub(.004,ell(q,(.0775,.010,-.006),(.0085+.003*max(0,g('ear')),.0165*e,.0255*e)),ell(q,(.0880,.002,-.004),(.0085,.0095*e,.0165*e))))
    n=.0050*g('neck'); return su(.016,d,cap(p,(0,.030,-.235),(0,.018,-.050),.0420+n,.0390+n))
def newton(p,v,it=14):
    p=p.copy()
    for _ in range(it):
        d=face(p,**v); g=np.stack([face(p+.0015*e,**v)-face(p-.0015*e,**v) for e in np.eye(3)],1)/.003; p-=g*(np.clip(d,-.004,.004)*.85/np.maximum((g*g).sum(1),.3))[:,None]
    return p
def put(name,V,T,N,C,R,uv=None,keys=None,m='cloth'):
    me=bpy.data.meshes.new(name); me.from_pydata(V.tolist(),[],T.tolist()); me.polygons.foreach_set('use_smooth',[True]*len(T)); me.materials.append(M[m]); me.normals_split_custom_set_from_vertices(N.tolist()); li=T.reshape(-1)
    a=me.uv_layers.new(name='UVMap'); a.data.foreach_set('uv',(uv if uv is not None else V[:,[0,2]])[li].reshape(-1)); a=me.uv_layers.new(name='Region'); a.data.foreach_set('uv',np.stack([(np.repeat(R[T].max(1),3)+.5)/8,np.zeros(len(li))+.5],1).reshape(-1)); c=me.color_attributes.new('Col','BYTE_COLOR','CORNER'); c.data.foreach_set('color',np.concatenate([C[li],np.ones((len(li),1))],1).reshape(-1))
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    if keys:
        o.shape_key_add(name='Basis')
        for n,q in keys.items(): k=o.shape_key_add(name=n); k.value=0; k.data.foreach_set('co',q.reshape(-1))
    OUT.append(o); return len(T)
M={n:bpy.data.materials.new(n) for n in('cloth','feat')}
egg=lambda v:(lambda e:e/np.linalg.norm(e,axis=1,keepdims=True))((v-A((0,.012,-.012)))/A((.080,.105,.125))**2)
def fnorm(v,n): hd=np.clip((v[:,2]+.100)/(.02),0,1)*np.clip((.070-np.abs(v[:,0]))/.010,0,1)*np.clip((-.012-v[:,1])/.03,0,1); q=n*(1-hd*.86)[:,None]+egg(v)*(hd*.86)[:,None]; return q/np.linalg.norm(q,axis=1,keepdims=True)
grad=lambda f,v,h=.0016:(lambda g:g/(np.linalg.norm(g,axis=1,keepdims=True)+1e-12))(np.stack([f(v+h*e)-f(v-h*e) for e in np.eye(3)],1))
ao=lambda f,v,n:np.clip(.45+.55*np.minimum(f(v+n*.02)/.02,f(v+n*.06)/.06),.4,1)
def do_head():
    for nm,n in(('head',3600),('head_far',520)):
        V,T=mesh(face,(-.11,-.15,-.215),(.11,.125,.14),.0030,n); V=newton(V,{}); N=grad(face,V); c=.66+.34*ao(face,V,N); keys={a:newton(V,{a:1.}) for a in AX}
        print(nm,put(nm,V,T,fnorm(V,N),np.stack([c,np.ones(len(V)),np.zeros(len(V))],1),np.zeros(len(V),int),keys=keys))
    x0,x1,z0,z1=FEAT; G=30; X,Z=np.meshgrid(np.linspace(x0,x1,G),np.linspace(z0,z1,G))
    def sheet(v):
        p=np.stack([X,np.full_like(X,-.16),Z],-1).reshape(-1,3)
        for _ in range(70): p[:,1]+=np.clip(face(p,**v),-9,.02)*.75
        return p
    p=sheet({}); g=grad(face,p,.002); ok=(p[:,1]<-.022)&(np.abs(face(p))<.003)&(g[:,1]<-.16); T=[]
    for j in range(G-1):
        for i in range(G-1): a=j*G+i; q=[a,a+1,a+G+1,a+G]; ok[q].all() and T.extend([[q[0],q[1],q[2]],[q[0],q[2],q[3]]])
    lift=lambda p,v:p+grad(lambda q:face(q,**v),p,.002)*.0009
    B=lift(p,{}); keys={}
    for a in AX: q=sheet({a:1.}); q=np.where(np.abs(q-p).max(1,keepdims=True)<.02,q,p); keys[a]=lift(q,{a:1.})
    print('feat',put('feat',B,A(T),fnorm(B,g),np.ones((len(B),3)),np.zeros(len(B),int),uv=np.stack([X.reshape(-1),Z.reshape(-1)],1)*4+.5,keys=keys,m='feat'))
class H(anime.AnimeHead):
    def __init__(s,capped=0): s.k=1.; s.head=1.; s.zc=0.; s.hk=1.; s.P=lambda x,y,z:A((x,y,z),float); s.skull=skull; s.facef=face; s.parts=[]; s.capped=capped; s.J={}; s.g=1.
    def add(s,reg,f,lo,hi,h,n,bones=None,ao_=1.): V,T=mesh(f,lo,hi,h,n); s.parts.append((reg,V,T,bones,ao_,f))
    def base(s,o=.014,low=-.045,n=900,bun=None):
        def f(p):
            d=skull(p,o); q=A(p,float); q[...,0]=np.abs(q[...,0]); d=sub(.006,d,su(.02,ell(p,(0,-.118,-.034),A((.080,.108,.104))),ell(q,(.050,-.075,-.050),A((.036,.066,.060))))); d=np.maximum(d,-(p[...,2]-low+p[...,1]*.35)); d=sub(.006,d,ell(q,(.095,-.004,-.012),A((.024,.022,.032))))
            if bun: d=su(.006,d,ell(p,bun[:3],A((bun[3],bun[3]*.92,bun[3]))))
            return d
        s.hairf=f; s.add(HAIR,f,(-.14,-.14,-.2),(.14,.21,.21),.0055,n,['Head'],.7)
    def out(s,name,far=.30):
        for lod in(1,far):
            Vs=[];Ts=[];Ns=[];Cs=[];Rs=[];k=0
            for pt in s.parts:
                reg,v,t,_,_,f=pt[:6]; lock=len(pt)>6
                fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); n=np.zeros_like(v); [np.add.at(n,t[:,i],fn) for i in range(3)]; n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12
                if lock: a=np.ones(len(v)); g=pt[7]
                else: n=grad(f,v,.003); a=ao(f,v,n); g=np.full(len(v),.74 if reg==HAIR else 1.)
                Vs.append(v);Ts.append(t+k);Ns.append(n);Cs.append(np.stack([a,np.clip(g,0,1),np.clip(v[:,2]/.25+.5,0,1)],1));Rs.append(np.full(len(v),reg));k+=len(v)
            V,T,N,C,R=[np.concatenate(q) for q in(Vs,Ts,Ns,Cs,Rs)]
            if lod<1:
                me=bpy.data.meshes.new('t'); me.from_pydata(V.tolist(),[],T.tolist()); o=bpy.data.objects.new('t',me); bpy.context.scene.collection.objects.link(o); q=o.modifiers.new('d','DECIMATE'); q.ratio=far; e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; v=A([x.co[:] for x in e.vertices]); t=A([list(x.vertices) for x in e.polygons]); bpy.data.objects.remove(o); _,i=cKDTree(V).query(v); V,T,N,C,R=v,t,N[i],C[i],R[i]
            nt=put(name+('' if lod==1 else '_far'),V,T,N,C,R)
        return nt
def fronts():
    D=dict(tousled=([(-.060,.004),(-.040,.020),(-.020,.006),(.002,.028),(.024,.014),(.044,.026),(.062,.002)],(.018,-.020,.126),.032,.017,(-.030,.012)),
     straight=([(-.060,.006),(-.043,.014),(-.026,.016),(-.009,.015),(.009,.016),(.026,.015),(.043,.016),(.060,.006)],(0,-.030,.122),.034,.0155,(-.090,.012)),
     swept=([(-.030,.044),(-.006,.036),(.018,.026),(.040,.014),(.060,-.006)],(-.034,-.022,.122),.012,.021,(-.045,.012)),
     parted=([(-.066,-.012),(-.054,.014),(-.034,.036),(.034,.036),(.054,.014),(.066,-.012)],(0,-.024,.126),.012,.018,(-.075,.013)),
     wisps=([(-.050,.022),(-.018,.030),(.012,.022),(.046,.020)],(0,-.030,.122),.026,.011,(-.055,.010)),
     long=([(-.062,-.022),(-.046,.004),(-.028,-.002),(-.008,.016),(.012,.000),(.032,.010),(.050,-.004),(.063,-.022)],(.006,-.028,.124),.034,.018,(-.140,.014)))
    for i,(n,(e,rt,sp,w,sd)) in enumerate(D.items()): s=H(); s.bangs(e,root=rt,spread=sp,w=w,seed=i+1); s.sides(*sd); s.out('front_'+n)
    s=H()                                                                                             # brushed off the brow: a widow's peak of locks going back
    for i in range(9): u=(i-4)/4; s.lock((u*.058,-.074+.030*abs(u)**1.6,.066-.022*abs(u)**2),(u*.062,-.090+.03*abs(u),.100),(u*.070,-.045,.140-.02*abs(u)),(u*.078,.045,.128-.03*abs(u)),.0185,tone=.90+.08*(i%2),o=.014)
    s.sides(-.020,.010); s.out('front_back')
    s=H(1); s.bangs([(-.060,.004),(-.040,.020),(-.018,.010),(.006,.024),(.030,.012),(.058,.002)],seed=7); s.sides(-.040,.012); s.out('front_cap')
def backs():
    s=H(); s.base(); s.crown(13,-.058,.024,.022,1); s.out('back_shaggy')
    s=H(); s.base(.010,-.030); s.crown(14,-.022,.019,.006,2,rows=2,mess=.006); s.out('back_short')
    s=H(); s.base(); s.crown(12,-.090,.024,-.004,3,rows=2,mess=.010); s.out('back_bob')
    s=H(); s.base(); s.crown(11,-.040,.024,.004,4,rows=1); s.long_hair(seed=4); s.out('back_long')
    s=H(); s.base(); s.crown(11,-.040,.024,.004,5,rows=1); s.long_hair(10,-.27,.030,.030,8); s.out('back_wavy')
    s=H(); s.base(bun=(0,.105,.105,.048)); s.crown(11,-.045,.024,.003,3,rows=1)
    for i in range(7): a=i/7*6.283; s.lock((.020*math.cos(a),.105+.020*math.sin(a),.158),(.055*math.cos(a),.105+.055*math.sin(a),.155),(.062*math.cos(a+.7),.105+.058*math.sin(a+.7),.105),(.035*math.cos(a+1.3),.105+.035*math.sin(a+1.3),.060),.020,tone=.9+.08*(i%2),o=0)
    s.out('back_bun')
    s=H(); s.base(); s.crown(11,-.040,.024,.003,6,rows=1); s.lock((0,.080,.070),(0,.160,.095),(.004,.175,-.020),(0,.130,-.170),.030,h=.7,M=12,o=.01); [s.lock((sg*.01,.085,.070),(sg*.03,.160,.085),(sg*.028,.165,-.03),(sg*.014,.125,-.140),.020,h=.6,M=12,o=.01,tone=.92) for sg in(-1,1)]; s.add(LEATHER,lambda p:ell(p,(0,.112,.070),(.019,.017,.019)),(-.03,.08,.03),(.03,.15,.11),.005,120); s.out('back_tail')
    s=H(); s.base(); s.crown(11,-.045,.024,.003,7,rows=1)
    for sg in(-1,1):
        for i in range(7): z=-.040-.030*i; r=.0175-.0011*i; s.lock((sg*(.074-.002*i),.012-.006*i,z+.024),(sg*(.094-.002*i),.004-.006*i,z+.012),(sg*(.070-.002*i)+(-1)**i*.012,-.004-.006*i,z-.004),(sg*(.076-.002*i),.004-.006*i,z-.020),r,h=.75,o=0,tone=.88+.08*(i%2))
        s.add(SECOND,lambda p,sg=sg:ell(p,(sg*.064,-.030,-.243),(.013,.012,.009)),(sg*.064-.03,-.06,-.27),(sg*.064+.03,.01,-.21),.005,90)
    s.out('back_braids')
    s=H()
    def fr(p): d=skull(p,.013); d=sub(.010,d,ell(p,(0,-.112,-.030),A((.066,.086,.100)))); d=np.maximum(d,-(p[...,2]+.045+p[...,1]*.35)); d=np.maximum(d,p[...,2]-.030+.30*p[...,1]); q=A(p); q[...,0]=np.abs(q[...,0]); return sub(.006,d,ell(q,(.095,-.004,-.012),A((.024,.022,.032))))
    s.add(HAIR,fr,(-.13,-.10,-.1),(.13,.16,.10),.0055,500)
    for i in range(15): a=math.pi*(-.06+1.12*i/14); c,q=math.cos(a),math.sin(a); s.lock((.088*c,.108*q+.012,.034-.02*q),(.106*c,.126*q+.012,.022),(.108*c,.128*q+.012,-.02),(.100*c,.122*q+.012,-.056),.0165,tone=.9+.09*(i%2),o=.012)
    s.out('back_bald')
    s=H(); s.base(.0055,-.028); s.out('back_shaved')
    s=H(); s.base(); s.crown(12,-.060,.026,.030,5,mess=.022); s.lock((0,.0,.140),(.01,-.02,.185),(.035,-.01,.195),(.050,.02,.170),.008,o=0); s.lock((0,.0,.140),(-.005,.01,.180),(.0,.03,.200),(.018,.05,.185),.007,o=0); s.out('back_tuft')
    s=H(1); s.base(.006); s.crown(13,-.060,.022,.012,7,rows=1); s.out('back_cap')
    s=H(1); s.base(.006); s.crown(11,-.040,.022,.004,8,rows=1); s.long_hair(9,-.24,.028,.012,9); s.out('back_cap_long')
def beards():
    def full(L,n,w,seed,pt=1.):
        s=H()
        for i in range(n): u=(i-(n-1)/2)/((n-1)/2); a=abs(u); s.lock((u*.054,-.066+.052*a**1.8,-.064+.026*a**2-.012*(1-a)),(u*.052,-.088+.050*a**1.8,-.084+.012*a),(u*.034*(2-pt),-.090+.030*a,-.100-L*.6*(1-a*.6)),(u*.012*(2.6-1.6*pt),-.078+.020*a,-.100-L*(1-.55*a)),w,o=0,tone=.90+.09*(i%2))
        return s
    def tache(s,l=.034,dr=.030,w=.0065): [s.lock((sg*.001,-.0975,-.0455),(sg*.012,-.1015,-.0450),(sg*l*.75,-.0930,-.054),(sg*l,-.0780,-.052-dr*.5),w,o=0,tone=.98,h=.6) for sg in(-1,1)]; return s
    tache(full(.022,11,.0135,1)).out('beard_short'); tache(full(.110,11,.0150,2),.042,.05,.0075).out('beard_long'); tache(H(),.036,.018).out('beard_tache')
    s=H(); [s.lock((u*.013,-.080,-.078),(u*.015,-.092,-.090),(u*.010,-.092,-.105),(u*.002,-.086,-.128),.0085,o=0,tone=.94) for u in(-1,0,1)]; tache(s,.028,.012,.0055).out('beard_goatee')
    s=full(.055,13,.0165,4,.4); tache(s,.046,.04,.0085).out('beard_bushy')
def hats():
    s=H(); s.add(SECOND,lambda p:su(.012,np.maximum(ell(p,(0,.016,.066),(.106,.122,.100)),.058-p[...,2]),np.maximum(np.hypot(p[...,0],(p[...,1]-.012)*.9)-.178,np.abs(p[...,2]-.064+.9*np.hypot(p[...,0],p[...,1])**2-.10*p[...,0])-.0065)),(-.25,-.25,-.02),(.25,.27,.24),.0062,1100); s.add(LEATHER,lambda p:np.maximum(ell(p,(0,.016,.066),(.109,.125,.103)),np.abs(p[...,2]-.083+.10*p[...,1])-.011),(-.13,-.13,.03),(.13,.16,.13),.0055,350); s.out('hat_brim')
    s=H(); s.add(METAL,lambda p:su(.008,np.maximum(ell(p,(0,.014,.055),(.107,.124,.112)),.064-p[...,2]),np.maximum(np.hypot(p[...,0],(p[...,1]-.012)*.92)-.155,np.abs(p[...,2]-.066+.36*np.maximum(0,np.hypot(p[...,0],p[...,1])-.09))-.0055)),(-.19,-.2,-.03),(.19,.22,.2),.0055,1000); s.out('hat_helm')
    s=H(); s.add(SECOND,lambda p:np.maximum(su(.02,skull(p,.021),ell(p,(0,.062,.118),(.050,.060,.034))),np.maximum(.040+.25*(-p[...,1])*0-p[...,2]-.30*(p[...,1]+.02),-.02-p[...,2])),(-.14,-.14,-.03),(.14,.18,.20),.006,800); s.add(LEATHER,lambda p:np.maximum(np.maximum(skull(p,.0255),-skull(p,.010)),np.abs(p[...,2]-.046+.30*(p[...,1]+.02))-.010),(-.14,-.14,-.03),(.14,.16,.12),.0055,420); s.out('hat_cap')
    s=H()                                                                                             # a kerchief tied behind
    def ker(p): d=skull(p,.020); d=np.maximum(d,-(p[...,2]-.052+.55*(p[...,1]+.07))); return su(.012,d,ell(p,(0,.118,-.012),(.022,.016,.018)),ell(p,(.018,.128,-.045),(.012,.008,.030)),ell(p,(-.018,.128,-.045),(.012,.008,.030)))
    s.add(LINEN,ker,(-.14,-.14,-.10),(.14,.18,.16),.0055,1100); s.out('hat_kerchief')
G=dict(head=do_head,fronts=fronts,backs=backs,beards=beards,hats=hats)
for w in(sys.argv[1:] or list(G)): G[w]()
part='_'.join(sys.argv[1:]) or 'heads'; export(OUT,HERE+f'/out/h_{part}.glb',export_morph=True,export_morph_normal=False)
print(part,len(OUT),os.path.getsize(HERE+f'/out/h_{part}.glb'))
