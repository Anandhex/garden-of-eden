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
import anime; [setattr(anime,q,globals()[q]) for q in('su','sub','ell','cap','mesh','SKIN','MAIN','SECOND','LEATHER','HAIR','LINEN','DARK','METAL')]
class Body(anime.AnimeHead):
    def __init__(s,H=1.66,hs=1.0,bs=.98,sh=.185,hip=.10,girth=1.,head=1.,chest=1.,fem=0.):
        k=H/1.76; s.k=k; s.fem=fem; s.head=head; s.H=H; Z=lambda z:z*k
        s.sh=sh*k; hx=hip*k; a=math.radians(47); D=A((math.cos(a),0,-math.sin(a))); 
        J=dict(Hips=(0,0,Z(.96)),Spine=(0,.005,Z(1.08)),Chest=(0,.01,Z(1.25)),Neck=(0,.012,Z(1.475)),Head=(0,.0,Z(1.555)),Top=(0,0,Z(1.76)))
        up=A((s.sh,.01*k,Z(1.400))); el=up+D*.270*k; wr=el+D*.235*k+A((0,-.02*k,0)); fi=wr+D*.16*k*hs
        for sd,sg in(('Left',1),('Right',-1)):
            m=A((sg,1,1.)); J[sd+'Shoulder']=A((.035*sg*k,.01,Z(1.43))); J[sd+'UpperArm']=up*m; J[sd+'LowerArm']=el*m; J[sd+'Hand']=wr*m; J[sd+'HandEnd']=fi*m
            J[sd+'UpperLeg']=A((hx*sg,0,Z(.91))); J[sd+'LowerLeg']=A((hx*sg*1.02,-.012*k,Z(.49))); J[sd+'Foot']=A((hx*sg*1.05,.022*k,Z(.085))); J[sd+'FootEnd']=A((hx*sg*1.12,-.13*k,Z(.03)))
        s.hs=hs; s.bs=bs; s.J={a:A(b,float) for a,b in J.items()}; s.g=girth*k; s.ch=chest; s.hx=hx; s.zc=Z(1.52)+.116*k*head; s.parts=[]
    def torso(s,p,o=0.):
        J,g,k,f=s.J,s.g,s.k,s.fem; z=lambda q:q*k
        d=su(.07*k, ell(p,(0,.012,z(1.31)),(s.sh*.86*s.ch+o,.112*g+o,.19*k+o)), ell(p,(0,.0,z(1.09)),((.120-.030*f)*g+o,(.094-.012*f)*g+o,.17*k+o)), ell(p,(0,.012,z(.945)),((.145+.018*f)*g+o,(.112+.012*f)*g+o,.13*k+o)), cap(p,J['LeftUpperArm']*A((.86,1,1)),J['RightUpperArm']*A((.86,1,1)),.054*g+o), cap(p,(0,.018,z(1.40)),(0,.012,z(1.49)),.075*g+o,.058*g+o),*[cap(p,(sx*.045*k,.02,z(1.455)),(sx*s.sh*.86,.014,z(1.415)),.040*g+o,.045*g+o) for sx in(-1,1)])
        if f: d=su(.035*k,d,*[ell(p,(sx*.066*k,-.070*g,z(1.295)),(.058*g+o,.050*g+o,.058*g+o)) for sx in(-1,1)])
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
        J,g=s.J,s.g*s.hs
        def f(p):
            e=[]
            for sd,sg in(('Left',1),('Right',-1)):
                W,F=J[sd+'Hand'],J[sd+'HandEnd']; d=(F-W); L=np.linalg.norm(d); d=d/L; y=A((0,1,0.)); 
                q=[cap(p,W-d*s.hs*.03,W+d*s.hs*.03,.027*g,.026*g),cap(p,W+d*s.hs*.035+y*s.hs*.018,W+d*s.hs*.075+y*s.hs*.02,.02*g,.018*g),cap(p,W+d*s.hs*.035-y*s.hs*.012,W+d*s.hs*.078-y*s.hs*.018,.021*g,.018*g)]
                n_=np.cross(d,y)*sg
                for i in range(4): yy=(-.028+.0185*i)*g; l=[.066,.078,.072,.055][i]*g; q.append(cap(p,W+d*s.hs*.078*g+y*yy,W+d*(.078*g+l)+y*yy*1.1+A((-.012*sg,0,-.004)),.0112*g,.0094*g))
                q.append(cap(p,W+d*s.hs*.03-y*s.hs*.022,W+d*s.hs*.075-y*s.hs*.052,.0140*g,.0112*g)); e.append(su(.008,*q))
            return np.minimum(*e)
        W=J['LeftHand']; F=J['LeftHandEnd']
        for sd,sg in(('Left',1),('Right',-1)): 
            a,b=J[sd+'Hand'],J[sd+'HandEnd']; s.add(SKIN,f,np.minimum(a,b)-.09,np.maximum(a,b)+.09,.0055,n,[sd+'Hand',sd+'LowerArm'])
    def fuv(s,v): k=s.hk; return np.stack([.5+np.arctan2(v[:,0],-(v[:,1]-.004*k))/(2*math.pi),(v[:,2]-(s.zc-.21*k))/(.345*k)],1)
    def forearm(s,n=300):
        for sd in('Left','Right'):
            a,b=s.J[sd+'LowerArm'],s.J[sd+'Hand']; s.add(SKIN,lambda p,a=a,b=b:cap(p,a,b,.038*s.g,.026*s.g),np.minimum(a,b)-.06,np.maximum(a,b)+.06,.009,n,[sd+'Hand',sd+'LowerArm',sd+'UpperArm'])
    def boots(s,top=.30,n=700):
        J,g,k=s.J,s.g*s.bs,s.k
        for sd in('Left','Right'):
            K,F,E=J[sd+'LowerLeg'],J[sd+'Foot'],J[sd+'FootEnd']; tp=K+(F-K)*(1-(top*k-F[2])/(K[2]-F[2]))
            def f(p):
                d=su(.03,cap(p,F+A((0,.012,-.03*k)),E+A((0,.02,.014*k)),.046*g,.038*g),cap(p,F,tp,.047*g,.062*g),cap(p,E+A((0,.05,.03*k)),F,.042*g,.045*g)); d=np.maximum(d,.0-p[...,2]); d=np.maximum(d,p[...,2]-tp[2]); 
                return np.minimum(np.minimum(d,np.maximum(d-.007,p[...,2]-.022*k)),np.maximum(d-.008,np.abs(p[...,2]-tp[2]+.02)-.018))
            s.add(LEATHER,f,A((min(F[0],E[0])-.09,E[1]-.07,-.01)),A((max(F[0],E[0])+.09,.13,tp[2]+.03)),.008,n,[sd+'Foot',sd+'LowerLeg'])
    def tunic(s,hem,sleeve=1.,flare=1.35,o=.014,n=4600,folds=9,amp=.12,reg=MAIN,collar=True,belt=True,bands=()):
        J,g,k=s.J,s.g,s.k; zw=1.04*k; r0=((.137-.02*s.fem)*g+o,(.106-.006*s.fem)*g+o); hr=(.186+.004*s.fem)*g; r1=(hr*flare,hr*flare*.86)
        def f(p):
            t=s.torso(p,o); t=np.maximum(t,(zw-.06*k)-p[...,2]); a=s.arm(p,o+.004,b=sleeve,cuff=.012); d=su(.035*k,t,a); d=su(.03*k,d,skirt(p,zw+.01,hem*k,r0,r1,folds,amp))
            if 0: d=su(.03*k,d,np.maximum(np.maximum(s.leg(p,.024+o*.5),hem*k+.012-p[...,2]),p[...,2]-.92*k))
            z=p[...,2]; x,y=p[...,0],p[...,1]; d=d+.010*np.exp(-((z-zw-.01)/(.022*k))**2)-.007*np.exp(-((z-zw-.055*k)/(.030*k))**2)+.0030*np.sin(z*46/k+np.sin(x*22+y*9)*2.2+y*14)*np.exp(-((z-zw-.05)/(.09*k))**2)+.0022*np.sin(x*22+z*19+np.sin(z*17+y*30)*1.5); ex=np.abs(x)-J['LeftLowerArm'][0]; d=d+.0035*np.sin((np.abs(x)-z)*56/k)*np.exp(-(ex/(.075*k))**2)*(np.abs(x)>.25*k)
            d=sub(.014*k,d,cap(p,(0,-.030,1.515*k),(0,.01,1.64*k),.056*g)); 
            return d
        W=J['LeftHand']; s.add(reg,f,(-W[0]-.08,-.45*k,hem*k-.02),(W[0]+.08,.45*k,1.53*k),.0105,n)
        s.hem=hem; s.tunicf=f; lo_,hi_=(-W[0]-.09,-.46*k,hem*k-.03),(W[0]+.09,.46*k,1.54*k)
        for r_,test,o_,n_,l_,h_ in bands: s.add(r_,lambda p,test=test,o_=o_:np.maximum(np.maximum(f(p)-o_,-f(p)-.012),test(p)),np.maximum(lo_,A(l_)*k),np.minimum(hi_,A(h_)*k),.0095,n_)
        if belt:
            def b(p): return np.maximum(skirt(p,zw+.04*k,zw-.02*k,(r0[0]+.006,r0[1]+.006),(r0[0]+.010,r0[1]+.010),hollow=False,amp=0),-9)
            s.add(LEATHER,b,(-.24,-.2,zw-.05),(.24,.2,zw+.06),.0085,420,['Hips','Spine'])
            s.add(METAL,lambda p:ell(p,(0,-r0[1]-.009,zw+.01),(.021,.007,.021)),(-.05,-r0[1]-.05,zw-.04),(.05,-r0[1]+.02,zw+.06),.004,90,['Hips','Spine'])
    def trousers(s,n=1500,reg=SECOND,bt=.30): 
        z=s.k*1.0; s.add(reg,lambda p:np.maximum(s.leg(p,.003)+.004*np.sin(p[...,2]*55/s.k+p[...,0]*30),np.maximum(p[...,2]-.93*s.k,bt*s.k-p[...,2])),(-.3,-.2,.1*s.k),(.3,.2,z),.0095,n)
    def apron(s,z1,o=.03,n=900):
        k,g=s.k,s.g; zw=1.04*k; r0=((.137-.02*s.fem)*g+o,(.106-.006*s.fem)*g+o); hr=(.185)*g*1.66
        def f(p): return np.maximum(np.maximum(skirt(p,zw+.02,z1*k,r0,(hr*1.04,hr*.9),9,.12,hollow=False)-.004,-skirt(p,zw+.05,z1*k-.05,(r0[0]-.012,r0[1]-.012),(hr*1.04-.012,hr*.9-.012),9,.12,hollow=False)),np.maximum(p[...,1]+.03,np.abs(p[...,0])-.17*k))
        s.add(LINEN,f,(-.26,-.36,z1*k-.02),(.26,0,zw+.06),.0085,n)
    def wash(s,v,n,reg,tag,c,alb):
        """red: how open to light; green: painted light and dark; blue: 1 where hair shines"""
        z=np.clip(v[:,2]/(1.25*s.k),0,1); g=alb.copy()
        if reg in(MAIN,SECOND,LINEN): g=g*(1-.34*(1-z)**1.2)
        if reg==LEATHER: g=g*(.80+.20*np.clip(v[:,2]/.3,0,1))
        if tag=='' and reg==HAIR: g=g*.74
        return np.stack([np.clip(c,0,1),np.clip(g,0,1),np.clip((v[:,2]-s.zc)/(.25*s.hk)+.5,0,1)],1)
    def build(s,name,lod=1.):
        NN=[];MI=[];V=[];T=[];R=[];W=[];C=[];U=[]; k0=0; J=s.J; B=[b for b in BONES]
        for part in s.parts:
            reg,v,t,bones,ao,f=part[:6]; tag=part[6] if len(part)>6 else ''
            if lod<1 and tag!='feat':
                pass
                tg=max(24,int(len(t)*lod)); me=bpy.data.meshes.new('t'); me.from_pydata(v.tolist(),[],t.tolist()); o=bpy.data.objects.new('t',me); bpy.context.scene.collection.objects.link(o); q=o.modifiers.new('d','DECIMATE'); q.ratio=tg/len(t); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; v=A([x.co[:] for x in e.vertices]); t=A([list(x.vertices) for x in e.polygons]); bpy.data.objects.remove(o)
            fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); vn=np.zeros_like(v); [np.add.at(vn,t[:,i],fn) for i in range(3)]; vn/=np.linalg.norm(vn,axis=1,keepdims=True)+1e-12
            c=np.ones(len(v))
            if tag in('face','feat'): e_=(v-A((0,.012*s.hk,s.zc-.012*s.hk)))/A((.080,.105,.125))**2; e_/=np.linalg.norm(e_,axis=1,keepdims=True); hd=np.clip((v[:,2]-(s.zc-.112*s.hk))/(.012*s.hk),0,1)[:,None]*np.clip((.076*s.hk-np.abs(v[:,0]))/(.006*s.hk),0,1)[:,None]; face_n=lambda n_:(lambda q:q/np.linalg.norm(q,axis=1,keepdims=True))(n_*(1-hd*.85)+e_*hd*.85)
            if f is not None and lod>.5:                            # shading straight from the shape itself
                h_=.0016 if tag=='face' else .003; gr=np.stack([f(v+h_*A(e_))-f(v-h_*A(e_)) for e_ in np.eye(3)],1); gr/=np.linalg.norm(gr,axis=1,keepdims=True)+1e-12; ok_=(gr*vn).sum(1)>.35; vn=gr if tag=='hair' else np.where(ok_[:,None],gr,vn)
            if tag in('face','feat'): vn=face_n(vn)
            if f is not None:                                     # shade creases: how open is the space just outside?
                c=np.clip(.45+.55*np.minimum(f(v+vn*.03)/.03,f(v+vn*.09)/.09),.4,1)
                for r2,_,_,b2,a2,f2,*_x in s.parts:
                    if f2 is not None and f2 is not f and a2!=-1: c=np.minimum(c,np.clip(.5+.5*f2(v+vn*.045)/.045,.42,1))
            if tag=='face': c=.62+.38*c
            
            alb=(part[7] if lod==1 else np.full(len(v),.86)) if tag=='lock' else np.ones(len(v))
            c=s.wash(v,vn,reg,tag,c,alb)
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
            
            if tag=='feat': U[-1]=part[7]
            if tag=='hair': U[-1]=part[7]
            rg=np.full(len(v),reg)
            if tag=='trim':
                Wd=(v[:,2]<s.hem*s.k+.042*s.k)|(np.linalg.norm(v*A((1,1,1.))-np.where(v[:,:1]>0,J['LeftHand'][None],J['RightHand'][None]),axis=1)<.052*s.k); rg[Wd]=SECOND
            NN.append(vn); MI+=[dict(feat=1).get(tag,0)]*len(t); V.append(v);T.append(t+k0);R+=list(rg);W.append(w);C.append(c);k0+=len(v)
        V,T,W,C,U,NN=[np.concatenate(q) for q in(V,T,W,C,U,NN)]
        arm=bpy.data.armatures.new(name+'_rig'); ao=bpy.data.objects.new(name+('_rig' if lod==1 else '_far_rig'),arm); bpy.context.scene.collection.objects.link(ao); bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
        for b in BONES:
            e=arm.edit_bones.new(b); e.head=J[b]; e.tail=J[E[b]]; e.roll=0
            if PAR[b]: e.parent=arm.edit_bones[PAR[b]]
        bpy.ops.object.mode_set(mode='OBJECT')
        me=bpy.data.meshes.new(name); me.from_pydata(V.tolist(),[],T.tolist()); me.polygons.foreach_set('use_smooth',[True]*len(T)); [me.materials.append(mat(q)) for q in('cloth','feat_'+name)]; me.polygons.foreach_set('material_index',MI); me.normals_split_custom_set_from_vertices(NN.tolist())
        li=T.reshape(-1); a=me.uv_layers.new(name='UVMap'); a.data.foreach_set('uv',U[li].reshape(-1)); a=me.uv_layers.new(name='Region'); a.data.foreach_set('uv',np.stack([(np.repeat(A(R)[T].max(1),3)+.5)/8,np.zeros(len(li))+.5],1).reshape(-1))
        c=me.color_attributes.new('Col','BYTE_COLOR','CORNER'); c.data.foreach_set('color',np.concatenate([C[li],np.ones((len(li),1))],1).reshape(-1))
        o=bpy.data.objects.new(name+('' if lod==1 else '_far'),me); bpy.context.scene.collection.objects.link(o); o.parent=ao
        for j,b in enumerate(BONES):
            g=o.vertex_groups.new(name=b); 
            for i in np.nonzero(W[:,j]>.004)[0]: g.add([int(i)],float(W[i,j]),'REPLACE')
        m=o.modifiers.new('a','ARMATURE'); m.object=ao; INFO[o.name]=len(T); return ao,o
if os.environ.get('BODIES'):                                       # bodies on their own: heads, hair and hats come from heads.py
    HEADS={}
    def _f(s,**k): s.hk=s.k*s.head; q=s.hk; s.P=lambda x,y,z:A((x*q,y*q,s.zc+z*q)); s.skull=lambda p,o=0:np.linalg.norm(p,axis=-1); s.facef=s.skull
    Body.face=_f
    for _n in('draw','base','lock','bangs','sides','crown','long_hair'): setattr(Body,_n,lambda s,*a,**k:None)
    _add=Body.add; Body.add=lambda s,reg,f,lo,hi,h,n,bones=None,ao=1.:None if bones==['Head'] else _add(s,reg,f,lo,hi,h,n,bones,ao)
PAR=dict(Hips=None,Spine='Hips',Chest='Spine',Neck='Chest',Head='Neck'); E=dict(Hips='Spine',Spine='Chest',Chest='Neck',Neck='Head',Head='Top')
for q in('Left','Right'):
    for a,b,c in(('Shoulder','Chest','UpperArm'),('UpperArm',q+'Shoulder','LowerArm'),('LowerArm',q+'UpperArm','Hand'),('Hand',q+'LowerArm','HandEnd'),('UpperLeg','Hips','LowerLeg'),('LowerLeg',q+'UpperLeg','Foot'),('Foot',q+'LowerLeg','FootEnd')): PAR[q+a]=b; E[q+a]=q+c
BONES=list(PAR); INFO={}; OBJ=[]

def cowl(b,reg=SECOND,r=.215):
    k,g=b.k,b.g
    def body(p,o): return su(.04*k,b.torso(p,o),b.arm(p,o+.004))
    def f(p):
        x,y,z=p[...,0],p[...,1],p[...,2]; a=np.arctan2(y,x); w=.003*np.sin(a*6+z*20); sh=np.maximum(body(p,.036)+w,-body(p,.018)); R=(r+.010*np.sin(a*6))*k; sh=np.maximum(sh,np.sqrt(x*x+(y*1.1)**2+((z-1.50*k)*1.05)**2)-R)
        q=np.hypot(x/1.08,y-.014); roll=np.hypot(q-.072*g,(z-(1.462+.012*np.sin(a+1.3))*k)*.8)-.024*g
        return sub(.01,su(.014,sh,roll),cap(p,(0,-.01,1.44*k),(0,.0,1.7*k),.050*g))
    b.add(reg,f,(-.34,-.28,1.20*k),(.34,.30,1.60*k),.008,2000)
def collar(b,reg=LINEN):
    k,g=b.k,b.g; b.add(reg,lambda p:np.maximum(np.abs(np.hypot(p[...,0]/1.05,p[...,1]-.012*k)-(.062+.10*np.clip(p[...,2]/k-1.455,0,1))*g)-.006,np.maximum(p[...,2]-(1.503+.25*np.clip(p[...,1],-.1,.1))*k,1.42*k-p[...,2])),(-.13,-.13,1.40*k),(.13,.14,1.56*k),.0055,420,['Chest','Neck'])
def cuffs(b,reg=LINEN,w=.034):
    for sd in('Left','Right'):
        a,c=b.J[sd+'LowerArm'],b.J[sd+'Hand']; d=(c-a)/np.linalg.norm(c-a); b.add(reg,lambda p,c=c,d=d:np.maximum(cap(p,c-d*.09,c+d*.06,(w+.004)*b.g),np.abs((p-c)@d+.020)-.032),np.minimum(a,c)-.07,np.maximum(a,c)+.08,.006,180,[sd+'LowerArm'])
X_=lambda p:p[...,0]; Y_=lambda p:p[...,1]; Z_=lambda p:p[...,2]
def hemband(b,hem,w=.040,reg=SECOND,o=.005,n=700): k=b.k; return (reg,lambda p:np.maximum(np.abs(Z_(p)-(hem+.028)*k)-w*.5*k,np.abs(X_(p))-.36*k),o,n,(-.45,-.45,hem-.03),(.45,.45,hem+w+.03))
def placket(b,z0,z1=1.46,w=.022,reg=SECOND,o=.005,n=300): k=b.k; return (reg,lambda p:np.maximum(np.maximum(np.abs(X_(p))-w*k,Y_(p)),np.maximum(z0*k-Z_(p),Z_(p)-z1*k)),o,n,(-.05,-.45,z0-.02),(.05,.02,z1+.02))
def bodice(b,z0=1.0,z1=1.27,reg=SECOND,o=.007,n=1100,dip=.05): k=b.k; return (reg,lambda p:np.maximum(np.maximum(z0*k-Z_(p),Z_(p)-(z1-dip*np.exp(-(X_(p)/.05)**2)*(Y_(p)<0))*k),np.abs(X_(p))-(.150+.5*np.maximum(0,1.24*k-Z_(p)))*k),o,n,(-.24,-.30,z0-.02),(.24,.30,z1+.03))
def man(name,hem=.66,F={},bands=None,**k):
    b=Body(**{**dict(H=1.68,head=1.17,girth=.92,sh=.176,hip=.092),**k}); b.face(**F); b.hands(620); b.boots(.40,900); b.trousers(bt=.36); b.tunic(hem,flare=1.30,folds=7,amp=.08,bands=[hemband(b,hem),placket(b,1.06)] if bands is None else bands(b)); cuffs(b); return b
def woman(name,ap=True,F={},flare=1.62,hem=.10,bands=None,**k):
    b=Body(**{**dict(H=1.58,sh=.142,hip=.094,girth=.86,fem=1.,head=1.20,hs=.92,bs=.92),**k}); b.face(**F); b.hands(620); b.boots(.30,600); b.tunic(hem,flare=flare,amp=.10,folds=8,n=5200,bands=[hemband(b,hem,.05,LINEN),bodice(b)] if bands is None else bands(b)); cuffs(b); collar(b); ap and b.apron(hem+.22); return b
def fin(b,name): 
    if os.environ.get('BODIES'): HEADS[name]=dict(hk=round(b.hk,5),zc=round(b.zc,5),H=b.H)
    for l in(1.,.2): a,o=b.build(name,l); OBJ.extend([a,o])
def hat(b,rim,h,reg): P,k=b.P,b.hk; b.add(reg,lambda p:su(.012,np.maximum(ell(p,P(0,.016,.066),A((.106,.122,h))*k),P(0,0,.058)[2]-p[...,2]),np.maximum(np.hypot(p[...,0],(p[...,1]-.012*k)*.9)-rim*k,np.abs(p[...,2]-P(0,0,.064)[2]+.9*np.hypot(p[...,0],p[...,1])**2-.10*p[...,0])-.0065)),P(-.25,-.25,-.02),P(.25,.27,.24),.0065,1000,['Head']); b.add(LEATHER,lambda p:np.maximum(ell(p,P(0,.016,.066),A((.109,.125,h+.003))*k),np.abs(p[...,2]-P(0,0,.083)[2]+.10*p[...,1])-.011*k),P(-.13,-.13,.03),P(.13,.16,.13),.0055,350,['Head'])
only=[a for a in sys.argv[1:] if a!='--']
def want(n): return not only or n in only
if want('man_a'):
    b=man('man_a',F=dict(jaw=1.06)); b.draw('man_a',('#2f5f3a','#9fd07a'),'#5a3a20',ew=.0160,eh=.0145,brow=1.25,ba=.10,blush=.25,lid=.2); b.base(); b.crown(13,-.058,.024,.022,1); b.bangs([(-.060,.004),(-.040,.020),(-.020,.006),(.002,.028),(.024,.014),(.044,.026),(.062,.002)],root=(.018,-.020,.126),seed=1); b.sides(-.030,.012); cowl(b); fin(b,'man_a')
if want('man_b'):
    b=man('man_b',hem=.72,H=1.74,sh=.166,girth=.86,F=dict(jaw=.98,chin=1.05,nose=1.1),bands=lambda b:[hemband(b,.72,.05,LEATHER),bodice(b,1.0,1.40,SECOND,.008,1500,.20)]); b.draw('man_b',('#6a3a1c','#e0a050'),'#3a2417',ew=.0155,eh=.0128,brow=1.0,ba=.0,blush=.15,lid=.5,tilt=.06); b.capped=1; b.base(.006); b.crown(13,-.070,.022,.012,2,rows=1); b.bangs([(-.064,-.010),(-.048,.012),(-.026,.022),(.030,.020),(.050,.010),(.065,-.012)],seed=2); b.sides(-.060,.012); b.lock((0,.10,-.01),(.0,.135,-.04),(.02,.13,-.10),(.035,.105,-.17),.020,bones=('Head','Chest')); b.lock((0,.10,-.01),(-.01,.140,-.05),(.0,.14,-.10),(.012,.115,-.15),.018,tone=.9,bones=('Head','Chest')); collar(b); hat(b,.178,.100,SECOND); fin(b,'man_b')
if want('woman_a'):
    b=woman('woman_a',girth=.92,F=dict(cheek=1.06)); b.draw('woman_a',('#7a3f22','#f0b060'),'#6b4524',fem=1,ew=.0178,eh=.0178,brow=.75,blush=.8); b.base(bun=(0,.105,.105,.050)); b.crown(11,-.050,.024,.004,3,rows=1); b.bangs([(-.058,.008),(-.042,.020),(-.022,.026),(-.004,.018),(.016,.026),(.036,.022),(.056,.008)],seed=3); b.sides(-.100,.012)
    for i in range(7): a=i/7*6.283; b.lock((.020*math.cos(a),.105+.020*math.sin(a),.158),(.055*math.cos(a),.105+.055*math.sin(a),.155),(.062*math.cos(a+.7),.105+.058*math.sin(a+.7),.105),(.035*math.cos(a+1.3),.105+.035*math.sin(a+1.3),.060),.020,tone=.9+.08*(i%2),o=.0)
    fin(b,'woman_a')
if want('woman_b'):
    b=woman('woman_b',False,sh=.138,girth=.82,H=1.60,hem=.34,flare=1.75,F=dict(jaw=.94,point=1.1),bands=lambda b:[hemband(b,.34,.055,LINEN),bodice(b,.98,1.30,SECOND),]); b.draw('woman_b',('#3b3f9a','#9fc4ff'),'#84562a',fem=1,ew=.0182,eh=.0180,brow=.65,tilt=.07,blush=.5,ba=.15); b.base(); b.crown(11,-.04,.024,.004,4,rows=1); b.long_hair(seed=4); b.bangs([(-.062,-.004),(-.046,.016),(-.030,.004),(-.010,.024),(.010,.010),(.030,.024),(.048,.014),(.063,-.004)],seed=4); b.sides(-.150,.014); fin(b,'woman_b')
if want('child'):
    b=Body(H=1.10,sh=.128,hip=.074,girth=.90,head=1.46,hs=1.05,bs=1.05); b.face(cheek=1.10,chin=.9,jaw=.98,nose=.8); b.draw('child',('#2c7a86','#a5ecdf'),'#6b4524',fem=.3,ew=.0190,eh=.0192,ez=-.010,brow=.7,blush=1.); b.base(); b.crown(12,-.050,.026,.026,5,mess=.02); b.bangs([(-.060,.0),(-.042,.018),(-.020,.008),(.002,.024),(.022,.010),(.044,.022),(.062,.0)],seed=5,w=.019); b.sides(-.045,.013); b.lock((0,.0,.140),(.01,-.02,.185),(.035,-.01,.195),(.050,.02,.170),.008,o=0); b.lock((0,.0,.140),(-.005,.01,.180),(.0,.03,.200),(.018,.05,.185),.007,o=0); b.hands(420); b.boots(.28,500); b.trousers(900,bt=.24); b.tunic(.56,flare=1.5,folds=7,n=3000,bands=[hemband(b,.56,.05,LINEN),placket(b,1.06)]); cuffs(b); collar(b); fin(b,'child')
if want('elder'):
    b=Body(H=1.60,sh=.156,girth=.92,head=1.18); b.face(jaw=1.0,nose=1.2); b.draw('elder',('#4a5568','#b8c8d8'),'#d8d4cc',ew=.0155,eh=.0115,brow=1.7,ba=-.15,age=1,blush=.3,lid=.6); b.base(); b.crown(13,-.10,.022,.010,6,rows=1); b.bangs([(-.066,-.005),(-.054,.030),(.054,.030),(.066,-.005)],root=(0,-.02,.126),spread=.02,seed=6); b.sides(-.10,.013); b.long_hair(7,-.24,.026,.008,6)
    for i in range(9): u=(i-4)/4; b.lock((u*.052,-.055-.02*(1-abs(u)),-.058-.022*(1-abs(u))),(u*.050,-.085-.012*(1-abs(u)),-.10),(u*.030,-.100,-.15),(u*.010,-.085,-.21+.08*abs(u)),.015,o=0,tone=.92+.08*(i%2))
    for sg in(-1,1): b.lock((sg*.002,-.098,-.047),(sg*.018,-.104,-.046),(sg*.032,-.092,-.062),(sg*.044,-.080,-.092),.0075,o=0,tone=1.05)
    b.hands(620); b.boots(.16,500); b.tunic(.09,flare=1.55,amp=.10,folds=8,n=5200,bands=[hemband(b,.09,.06,LINEN),placket(b,.16,1.46,.030,LINEN)]); cuffs(b); cowl(b); fin(b,'elder')
if want('guard'):
    b=Body(H=1.76,sh=.190,girth=1.0,head=1.13,hs=1.05); b.face(jaw=1.12,chin=1.1,neck=1.1); b.draw('guard',('#5a3a20','#d0a060'),'#2a1a10',ew=.0152,eh=.0125,brow=1.4,ba=.35,blush=.1,lid=.4,stub=.18); b.capped=1; b.base(.006); b.crown(13,-.050,.022,.012,7,rows=1); b.bangs([(-.060,.006),(-.040,.022),(-.018,.012),(.006,.026),(.030,.014),(.058,.004)],seed=7); b.sides(-.030,.012); b.hands(620); b.boots(.44,900); b.trousers(bt=.40); b.tunic(.70,o=.022,flare=1.30,amp=.05,folds=10,bands=[hemband(b,.70,.05,LINEN),placket(b,.72,1.46,.045,LINEN)]); cuffs(b,LEATHER,.037); cowl(b,r=.225); P,k=b.P,b.hk
    b.add(METAL,lambda p:su(.008,np.maximum(ell(p,P(0,.014,.055),A((.107,.124,.112))*k),P(0,0,.064)[2]-p[...,2]),np.maximum(np.hypot(p[...,0],(p[...,1]-.012*k)*.92)-.155*k,np.abs(p[...,2]-P(0,0,.066)[2]+.8*np.maximum(0,np.hypot(p[...,0],p[...,1])-.09*k)*.45)-.0055)),P(-.19,-.2,-.03),P(.19,.22,.2),.0055,1000,['Head']); fin(b,'guard')
def zoff():
    for a in OBJ: a.select_set(False)
not only and json.dump(INFO,open(HERE+'/out/people.json','w')); print(INFO)
export(OBJ,HERE+'/out/'+('bodies' if os.environ.get('BODIES') else 'x_'+only[0] if only else 'people')+'.glb')
if os.environ.get('BODIES'): json.dump(HEADS,open(HERE+'/out/bodies.json','w')); print(HEADS,os.path.getsize(HERE+'/out/bodies.glb')); sys.exit()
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
