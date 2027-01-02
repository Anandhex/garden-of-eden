"""gives the townspeople of the game the approved base faces: each dressed body is built on the head of one of the fifteen. The rest scripts ask here for their body"""
import os,sys
FACE=dict(man='m4',smith='m1',trader='m7',guard='m6',priest='m2',gaffer='m5',maid='f2',girl='f6',granny='f5')   # the dyer is the first woman and is made on her own
def own(k,old):
    """the body of figure k with its approved face, or the older one if there is none"""
    if k not in FACE or os.environ.get('FACES')=='0':return old()
    last=sys.argv[-1];import basefaces as BF;B=BF.base(FACE[k]);sys.argv[-1]=last;B.face=FACE[k];print('>> face',k,FACE[k],len(B.a),flush=True);return B
def person(B,*a,**k):
    """draws the skin, eyes, brows and lashes; the brows and lashes of an approved face stay as they were approved"""
    import body;f=getattr(B,'face',None)
    if f:import basefaces as BF;k.update(BF.LOOK_[f] if f[0]=='f' else dict(browt=.95,browtilt=.05,browh=.5),lash=1.2 if f[0]=='f' else .5)
    return body.person(B,*a,**k)
def real(B,skin='#c69a7c',iris=('#0c1012','#2c3f48','#5f7a84'),hair=('#241a13','#574232'),mel=.68,red=.5,style='bun',lash=None,top=.022,side=.010):
    """the finish of the approved woman on another face: her way of painting skin and eyes, brows hair by hair, and hair made of single hairs and then lightened for the game. Gives what the packing script wants to know about it"""
    import numpy as np,bpy,mathutils,strands,womanskin as WS,singlehair as SH,body
    from orcskin import eyes
    from woman import wet
    from woven import mat,lin,obj,V
    from mathutils.bvhtree import BVHTree
    man=bool(B.m);person(B,skin,hairc=hair[1]);o=bpy.data.objects['body']
    for q in [q for q in bpy.data.objects if q.name.startswith('brow')]:bpy.data.objects.remove(q)
    B.hollow,B.evenskin,B.calm=.45,1,0. if man else .5;WS.paint(B,o);a=o.data.attributes['Col'];c=np.zeros(len(a.data)*4,np.float32);a.data.foreach_get('color',c);c=c.reshape(-1,4);c[:,:3]=np.clip(c[:,:3]*(np.array(lin(skin))/np.array(lin('#c69a7c'))),0,1);a.data.foreach_set('color',c.ravel())
    eyes(B,iris,white='#ab9f92',tint=('#a98c78','#a86a5a','#b0a08c'),vein=.20,nv=16,pupil=.34,lidshade=.40);wet(B,mat('wetm',lin('#a1705f'),.14,sss=.15,spec=.6))
    if man:B.browclose,B.browarch=.002,.0008
    else:B.browclose,B.browarch,B.browthin,B.browsoft,B.calm=.008,.0016,.92,.3,.2
    def strandsof(o):
        p=np.zeros(len(o.data.points)*3,np.float32);o.data.position_data.foreach_get('vector',p);return p.reshape(-1,3).astype(float),np.array([c.first_point_index for c in o.data.curves]),np.array([c.points_length for c in o.data.curves])
    def even(p,s,n,m):
        t=np.linspace(0,1,m)[None]*(n-1)[:,None];i=np.minimum(t.astype(int),(n-2)[:,None]);f=(t-i)[...,None];return p[s[:,None]+i]*(1-f)+p[s[:,None]+i+1]*f
    def tree(P):
        k=mathutils.kdtree.KDTree(len(P));[k.insert(V(q),i) for i,q in enumerate(P)];k.balance();return k
    unit=lambda U:U/(np.linalg.norm(U,axis=2,keepdims=True)+1e-9)
    rs=np.random.RandomState(4);bv=BVHTree.FromPolygons([V(q) for q in B.a],[tuple(map(int,q)) for q in B.f]);hm=strands.hairmat('hairgame',*hair);ce=np.array([0,B.e[1]+.095,B.e[2]+.035]);strands.LOCKS.clear();strands.FLOW.clear()
    shown=SH.strandmat('hairm',mel,red,.45,.30)
    if style=='bun':
        H=even(*strandsof(SH.bun(B,shown)),20);ln=np.linalg.norm(np.diff(H,axis=1),axis=2).sum(1);far_=ln>.05;KC=np.median(H[-4000:].reshape(-1,3),0);inK=np.linalg.norm(H-KC,axis=2).max(1)<.045;K0=H[inK&far_];H=H[far_&~inK];kn=np.median(H[:,-1],0);far=(np.linalg.norm(H[:,-1]-kn,axis=1)>.060)|(H[...,2].min(1)<kn[2]-.040);t=np.linspace(0,1,20)
        P=H[rs.choice(np.nonzero(~far)[0],11000,replace=False)];w=.00075*rs.uniform(.7,1.3,len(P))[:,None]*np.interp(t,[0,.12,.9,1],[.5,1,1,.6])[None]
        kt=tree(H[:,3]);left=~(far&(H[:,0,1]>=0));L=[];WD=[]
        for i in np.r_[rs.choice(np.nonzero(far&(H[:,0,1]<0))[0],70,replace=False),rs.permutation(len(H))]:
            if len(L)>=1500:break
            if left[i]:j=[q[1] for q in kt.find_n(V(H[i,3]),16)];left[j[:9]]=False;L.append(H[i] if far[i] else H[j].mean(0)*.4+H[i]*.6);WD.append(.0017 if far[i] else .0036)
        k=rs.choice(len(K0),min(5200,len(K0)),replace=False);Q=K0[k];w_=.00060*np.interp(t,[0,.1,.9,1],[.5,1,1,.4])[None]*np.ones((len(Q),1));strands.fast('hairplait',Q,unit(Q-KC),w_,w_,np.clip(.45+rs.normal(0,.2,len(Q))[:,None]+0*t[None],.05,1),hm)
        L=np.array(L)[:,np.linspace(0,19,6).round().astype(int)];strands.LOCKS.append((L,unit(L-ce),np.array(WD)*rs.uniform(.7,1.2,len(L)),0));i=rs.choice(len(K0),260,replace=False);a_=rs.randint(0,12,260);Q=np.stack([K0[i_][np.linspace(a,a+7,6).round().astype(int)] for i_,a in zip(i,a_)]);U=unit(Q-KC);strands.LOCKS.append((Q+U*.0012,U,.0017*rs.uniform(.7,1.2,len(Q)),2));front=(H[:,0,1]<.045)&(H[:,0,2]>B.e[2]-.02);flow=H[::3];line=SH.LINE
    else:   # short hair
        import folk
        H=even(*strandsof(SH.crop(B,shown,top=top,side=side)),12);t=np.linspace(0,1,12);P=H[rs.choice(len(H),min(len(H),16000),replace=False)];w=.00070*rs.uniform(.7,1.3,len(P))[:,None]*np.interp(t,[0,.12,.8,1],[.5,1,1,.4])[None]
        L=H[rs.choice(len(H),1700,replace=False)][:,np.linspace(0,11,6).round().astype(int)];strands.LOCKS.append((L,unit(L-ce),.0026*rs.uniform(.7,1.2,len(L)),0));front=H[:,0,1]<.045;flow=H[::3];line=folk.ML
    strands.fast('hair',P,unit(P-ce),w,w,np.clip(.45+rs.normal(0,.15,len(P))[:,None]+0*t[None],.05,1),hm);strands.LINE.update(ha=B.a.astype(np.float32),he=(B.z[:,2]-line(B.z[:,1],abs(B.z[:,0]))).astype(np.float32),hz=B.z.astype(np.float32));strands.FLOW.append(flow.astype(np.float32))
    HF=H[front];cu=np.c_[np.zeros(len(HF)),np.cumsum(np.linalg.norm(np.diff(HF,axis=1),axis=2),1)];HP=[]   # the first of every hair at the forehead, laid on the skin and painted there
    for q,c in zip(HF[::2 if style=='bun' else 3],cu[::2 if style=='bun' else 3]):
        for a in np.arange(0,min(.024,c[-1]),.0009):
            h=bv.find_nearest(V([np.interp(a,c,q[:,i]) for i in range(3)]),.007)
            if h[0]:HP.append(np.array(h[0]))
    if style!='bun':   # short hair: the scalp itself darkens from the hairline inward, so that the solid hair has no edge where it comes up through it
        e_=B.z[:,2]-line(B.z[:,1],abs(B.z[:,0]));f_=B.f;fe=e_[f_];f_=f_[(fe.max(1)>.002)&(fe.min(1)<.085)&(B.z[f_][...,2].min(1)>1.40)];q_=B.a[f_];ar=np.linalg.norm(np.cross(q_[:,2]-q_[:,0],q_[:,3]-q_[:,1]),axis=1)/2;i_=np.repeat(np.arange(len(f_)),rs.poisson(ar*9e6));a_,b_=rs.rand(2,len(i_));w_=np.c_[(1-a_)*(1-b_),a_*(1-b_),a_*b_,(1-a_)*b_];g_=(w_*e_[f_[i_]]).sum(1);k_=rs.rand(len(i_))<np.interp(g_,[.002,.006,.013],[0,.45,1]);HP+=list((w_[...,None]*q_[i_]).sum(1)[k_]);print('>> scalp',int(k_.sum()),'dots')
    Q=np.concatenate([even(*strandsof(SH.brows(B,SH.strandmat('browm',mel,red,.3),seed=s)),14) for s in((6,7,8) if man else (6,7))]);D=Q.reshape(-1,3);kt=tree(D);dq=np.array([len(kt.find_range(V(q[7]),.0008)) for q in Q]);dq=np.sqrt(np.maximum(dq-np.percentile(dq,12),0));X=[];F=[]
    for i in rs.choice(len(Q),min(520 if man else 380,int((dq>0).sum())),replace=False,p=dq/dq.sum()):
        a,b=Q[i,0],Q[i,13];u=np.array(bv.find_nearest(V(Q[i,7]))[1]);w=np.cross(b-a,u);w*=.00012/np.linalg.norm(w);o_=u*.00022;j=len(X);X+=[a-w+o_*.3,a+w+o_*.3,b+w*.35+o_,b-w*.35+o_];F.append((j,j+1,j+2,j+3))
    if os.environ.get('BROWS')=='1':obj('brow',np.array(X),F,mat('browgame',lin(hair[0]),.6,spec=.2))   # painted alone they look finer: the strips caught the light as white dots
    for q in [q for q in bpy.data.objects if q.type=='CURVES']:bpy.data.objects.remove(q)
    c0,c1=(np.array([int(h[i:i+2],16) for i in(1,3,5)]) for h in hair);li=lambda c:np.array(lin('#%02x%02x%02x'%tuple(int(v) for v in c)));B.extra=dict(fine=1,brc=li((c0+c1)/2),hrc=li(c0)*1.2,**(dict(bun=1) if style=='bun' else dict(ramp=.050)),browp=D.astype(np.float32),hairp=np.array(HP,np.float32));print('>> real',style,len(H),'hairs',len(HP),'points at the hairline');return o
def _on(B):
    from mathutils.bvhtree import BVHTree
    return BVHTree.FromPolygons([tuple(v) for v in B.a],[tuple(map(int,v)) for v in B.f])
def beard(B,hm,ln=.030,full=1,**k):
    """a short beard as real ones are: every hair painted on the skin, close on chin and lip, thinner on the cheek, fewer and fewer toward its edge; full: how thick, from a few days' stubble (.3) to a short full beard (1). A full one has in addition a thin coat of standing hair under the jaw and on the chin, which begins well inside the painted one, so that no cut edge shows, and keeps clear of the lips"""
    import numpy as np,groom;old=groom.beardfield;ss=groom.ss
    def field(z,wide=0):
        b,u=old(z,wide);x,y,Z=abs(z[:,0]),z[:,1],z[:,2];c=np.interp(x,[0,.012,.028,.042,.052],[1.3912,1.3905,1.3862,1.3735,1.3560]);hw=np.interp(x,[0,.004,.015,.035,.052],[.0058,.0070,.0084,.0084,.006]);v=np.where(y<-.085,np.minimum(hw-abs(Z-c),(.054-x)),-1);return np.maximum(b,v),np.maximum(u,v)
    if full>=.8:
        def inner(z,wide=0):
            b,u=old(z,wide);x,Z=abs(z[:,0]),z[:,2];lip=1.25-np.sqrt((x/.040)**2+((Z-1.3775)/.0165)**2);return np.minimum(b-.0075,-lip*.02),np.full(len(z),-.01)
        groom.beardfield=inner
        try:groom.beard(B,hm,ln*.45,.42*full,**k)
        finally:groom.beardfield=old
    d,u=field(B.z);rs=np.random.RandomState(12);f=B.f;e=d[f];f=f[(e.max(1)>-.0075)];p=B.a[f];zz=B.z[f];ar=np.linalg.norm(np.cross(p[:,2]-p[:,0],p[:,3]-p[:,1]),axis=1)/2
    n=rs.poisson(ar*2.6e6);i=np.repeat(np.arange(len(f)),n);a,b=rs.rand(2,len(i));w=np.c_[(1-a)*(1-b),a*(1-b),a*b,(1-a)*b];q=(w[...,None]*p[i]).sum(1);z=(w[...,None]*zz[i]).sum(1);g=(w*d[f[i]]).sum(1)
    x=abs(z[:,0]);cheek=ss(.030,.055,x)*ss(1.345,1.385,z[:,2]);patch=.5+.5*np.sin(q@np.array([410.,290.,350.])+1.3*np.sin(q@np.array([170.,230.,-260.])))
    pr=np.clip((g+.0075)/.0125,0,1)**1.8*(1-.55*cheek)*(1-.30*patch);lips=np.sqrt((z[:,0]/.0300)**2+((z[:,2]-1.3750)/.0080)**2)<1;keep=(rs.rand(len(g))<pr*min(1,.25+.75*full))&~lips;q=q[keep];z=z[keep]
    bv=_on(B);S=np.sign(q[:,0]);mu=(z[:,2]>1.383)&(abs(z[:,0])<.045);L=rs.uniform(.0016,.0030,len(q)) if full<.8 else rs.uniform(.0025,.0055,len(q));dr=np.where(mu[:,None],np.c_[S*.75,0*S,-.66+0*S],np.c_[-S*.12,0*S,-1+0*S])+rs.normal(0,.28,(len(q),3));P=[]
    for t in np.arange(0,1.01,.20 if full<.8 else .12):
        for v in q+dr*(L*t)[:,None]:
            v=bv.find_nearest(tuple(v),.006)
            if v[0]:P.append(tuple(v[0]))
    B.extra['beardp']=np.array(P,np.float32);B.extra['bd']=old(B.z)[0].astype(np.float32);B.extra['bu']=old(B.z)[1].astype(np.float32);B.extra['beardk']=float(min(.92,.45+.5*full));print('>> beard',len(q),'hairs painted')
