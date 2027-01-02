"""hang the clothes for the seasons on everyone: each garment's light model goes from the man or woman it was made on to every other body through the shared base,
then stands clear of what that person wears, and what it covers is marked so it need not be drawn. usage: python3 wrapfit.py [man maid ...]   needs game/<k>_rest.npz (REST=1 b.sh game3.py k) and game/w_*_low.npz"""
import os,sys,json,gzip,os,numpy as np
from scipy.spatial import cKDTree as KT
H=os.path.dirname(os.path.abspath(__file__))+'/game/';MOD=os.environ.get('EDEN_UNITY',os.path.dirname(os.path.abspath(__file__))+'/../..')+'/Assets/Eden/Resources/Eden/Models/'
WHO=dict(girl='fighter',maid='woman',dyer='dyer',man='man',smith='smith',trader='trader',boy='boy',boyb='boy2',boyc='boy3',lassb='girl2',lassc='girl3',lass='girl',gaffer='gaffer',granny='granny',guard='guard',priest='priest',elfman='elf_man',elfwoman='elf_woman',dwarfman='dwarf_man',dwarfwoman='dwarf_woman',halfman='half_man',halfwoman='half_woman',orcman='orc_man',orcwoman='orc_woman')
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
U=np.array([[-1.,0,0],[0,0,1],[0,-1,0]]);AS=np.array([.135,.01,1.235]);AE=np.array([.325,-.012,.875]);AD=(AE-AS)/np.linalg.norm(AE-AS);SW=((14,28,42),(9,18));KINDS=('wool','fur','cloak','hood','hooddown')
class Body:
    def __init__(s,k):
        d=np.load(H+k+'_rest.npz');s.k=k;s.r=d['r'];s.W=d['W'];s.c=d['c'];s.q=d['q'];s.pt=d['pt'];s.how=d['how'];s.tr=d['tr'];s.N=[str(a) for a in d['names']];s.J=dict(zip(s.N,d['J']));s.tall=float(d['tall']);s.man=bool(d['man'])
        c=s.c;x=abs(c[:,0]);t=(np.c_[x,c[:,1:]]-AS)@AD;off=np.linalg.norm(np.c_[x,c[:,1:]]-AS-t[:,None]*AD,axis=1);s.s=t;s.arm=(t>.018)&(off<np.where(t>.30,.115,.085))&(x>.128)&~((c[:,2]<1.0)&(x<.20));s.kt=KT(s.r);s.kb=KT(s.r[~s.arm]);s.bi=np.nonzero(~s.arm)[0];s.wide=abs(s.J['LeftUpperArm'][0])
    def y(s,q):   # where a height of the shared rest shape lies on this body
        c=s.c;m=(abs(c[:,2]-q)<.010)&~s.arm&(abs(c[:,0])<.2);return s.r[m,1].mean()
def file(k):
    b=gzip.open(MOD+'person_hero_'+WHO[k]+'.bytes').read();n=int.from_bytes(b[4:8],'little');h=json.loads(b[8:8+n]);d=b[8+n:];o=[]
    for m in h['meshes']:o.append(dict(name=m['name'],p=np.frombuffer(d,'<f4',m['n']*3,m['pos']).reshape(-1,3),z=np.frombuffer(d,'<f4',m['n']*3,m['ch'][0]['o']).reshape(-1,3)[:,2],t=np.frombuffer(d,'<u4' if m['big'] else '<u2',m['i'],m['idx']).reshape(-1,3).astype(int)))
    return o
def polar(p,ax):
    if ax is None:raise 0
    o,d,x,y=ax;q=p-o;return np.arctan2(q@x,q@y),q@d,np.hypot(q@x,q@y)
def axes(B):
    c=B.J['Hips'];A={'trunk':(np.array([0,0,c[2]]),np.array([0,1.,0]),np.array([1.,0,0]),np.array([0,0,1.]))};j=(B.c[:,2]>1.49)&(abs(B.c[:,0])<.05);h=(B.r[j,2].min()+B.r[j,2].max())/2;A['head']=(np.array([0,0,h]),)+A['trunk'][1:]
    for sd in('Left','Right'):
        o=B.J[sd+'UpperArm'];d=B.J[sd+'Hand']-o;d/=np.linalg.norm(d);x=np.cross([0,0,1.],d);x/=np.linalg.norm(x);A[sd]=(o,d,x,np.cross(d,x))
    return A
def fit(M,T,G,pre,kind,AX,yoke=None):
    """the points of a garment on another body, and which bones they follow"""
    v=G[pre+'p']@U.T;n=G[pre+'n']@U.T;bit=G[pre+'bit'];lv=G[pre+'lv'];t=lv[G[pre+'t']];nv=len(v);loose=bit>0
    dist,ix=M.kt.query(v,14);d2,i2=M.kb.query(v,14);hd=bit==5
    if hd.any():j=np.nonzero(~((abs(M.c[:,0])>.066)&(M.c[:,2]>1.36))&(M.c[:,2]>1.24))[0];d3,i3=KT(M.r[j]).query(v[hd],14)
    ix=np.where(loose[:,None],M.bi[i2],ix);dist=np.where(loose[:,None],d2,dist)
    if hd.any():ix[hd]=j[i3];dist[hd]=d3
    w=np.exp(-((dist-dist[:,:1])/(.012+.35*dist[:,:1]))**2);w/=w.sum(1,keepdims=True)
    sc=T.wide/M.wide;q=(w[...,None]*(T.r[ix]+sc*(v[:,None]-M.r[ix]))).sum(1);W=(w[...,None]*T.W[ix]).sum(1);arm=(w*M.arm[ix]).sum(1)>.5
    if kind=='hood':   # cloth round a head keeps its even curve: the whole of it is made as wide, as high and as deep as this head is
        j=(M.c[:,2]>1.37)&(abs(M.c[:,0])<.070);A_=[np.polyfit(M.r[j,a],T.r[j,a],1) for a in range(3)];al=np.stack([v[:,a]*A_[a][0]+A_[a][1] for a in range(3)],1);b_=ss(M.J['Neck'][1]-.02,M.J['Neck'][1]+.07,v[:,1])[:,None];q=q*(1-b_)+al*b_
    E=np.unique(np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1),axis=0);dg=np.maximum(np.bincount(E.ravel(),minlength=nv),1)
    def nb(a):
        a=a.reshape(nv,-1);return np.stack([np.bincount(E[:,0],a[E[:,1],j],nv)+np.bincount(E[:,1],a[E[:,0],j],nv) for j in range(a.shape[1])],1)/dg[:,None]
    def far(a):a=a.copy();b=a.copy();np.maximum.at(a,E[:,0],b[E[:,1]]);np.maximum.at(a,E[:,1],b[E[:,0]]);return a
    # --- which bones
    if kind in('wool','fur'):bit=np.where((bit==0)&~arm&(q[:,1]<T.J['Hips'][1]*1.03),1,bit)
    I={a:i for i,a in enumerate(T.N)};x=-q[:,0]/sc;hy=T.J['Hips'][1];ny=T.J['Neck'][1];h=q[:,1]
    for _ in range(3):W=.5*W+.5*nb(W)
    def only(m,ws):
        W[m]=0
        for a,b in ws.items():W[m,I[a]]=b[m] if np.ndim(b) else b
    legs=[i for a,i in I.items() if 'Leg' in a or 'Foot' in a];arms=[i for a,i in I.items() if 'Arm' in a or 'Hand' in a]
    m=bit==0;up=W[:,legs].sum(1)*m;W[np.ix_(m,legs)]=0;W[:,I['Hips']]+=up
    m=bit==1;rr=ss(-.085,.085,x);dn=.92*(1-ss(hy*.70,hy*1.0,h));kn=.45*(1-ss(hy*.30,hy*.58,h));only(m,{'Hips':1-dn,'LeftUpperLeg':dn*rr*(1-kn),'RightUpperLeg':dn*(1-rr)*(1-kn),'LeftLowerLeg':dn*rr*kn,'RightLowerLeg':dn*(1-rr)*kn}) if 1 else 0
    # which side is left: the bones say, not the sign
    m=bit==2;only(m,{'Hips':.75,'Spine':.25})
    m=(bit==3)
    if m.any():   # hangs from the shoulders; the legs push it a little
        a=W.copy();mv=a[:,arms].sum(1)*.2;a[:,arms]*=.8;a[:,I['Chest']]+=mv;lo=ss(ny-.10,ny-.42,h);rr=ss(-.12,.12,x);dn=.66*(1-ss(hy*.40,hy*.98,h));tr=np.zeros_like(W);mid=ss(hy,ny-.15,h);tr[:,I['Chest']]=mid;tr[:,I['Hips']]=(1-mid)*(1-dn);tr[:,I['LeftUpperLeg']]=(1-mid)*dn*rr;tr[:,I['RightUpperLeg']]=(1-mid)*dn*(1-rr);W[m]=(a*(1-lo)[:,None]+tr*lo[:,None])[m]
    only(bit==4,{'Chest':1.});hw=ss(ny-.045,ny+.055,h);only(bit==5,{'Head':hw,'Chest':1-hw});only(bit==6,{'Chest':.8,'Neck':.2})
    W/=W.sum(1,keepdims=True)
    # --- clear of what is worn below
    tri=T.tr;pz=T.pt;cz=T.c[T.kt.query(T.q)[1]];Pq=np.concatenate([T.q]+[(T.q[tri[:,a]]*u+T.q[tri[:,b]]*(1-u)) for a,b in((0,1),(1,2),(2,0)) for u in(.33,.67)]+[T.q[tri].mean(1)]);src=np.concatenate([np.arange(len(T.q))]+[tri[:,0]]*7);ba=T.kt.query(Pq)[1];ua=T.arm[ba];uz=T.c[ba][:,2];up_=pz[src];uh=T.how[src]
    body=(up_<=1)&(uh!=2)&(uh!=7)&~((up_==1)&(uz>1.232)&((uh!=4)|(kind in('wool','fur'))));need=np.zeros(nv);dirn=np.zeros((nv,3))
    if kind=='cloak':   # clear of an arm and a leg swung back in a stride as well, not only of someone standing still
        def turn(p,o,z,x):
            p=p-o;c_,s_=np.cos(z),np.sin(z);p=np.c_[p[:,0]*c_-p[:,1]*s_,p[:,0]*s_+p[:,1]*c_,p[:,2]];c_,s_=np.cos(x),np.sin(x);return np.c_[p[:,0],p[:,1]*c_-p[:,2]*s_,p[:,2]*c_+p[:,1]*s_]+o
        ex=[];hyp=T.J['Hips'][1]
        for sd in('Left','Right'):
            sg=np.sign(T.J[sd+'Hand'][0]);d=T.J[sd+'Hand']-T.J[sd+'UpperArm'];lean=np.arctan2(abs(d[0]),-d[1])-np.radians(12);m=ua&(np.sign(Pq[:,0])==sg)&(T.s[ba]>.02)&(T.s[ba]<.36)&(up_<=1)
            for a in SW[0]:ex.append(turn(Pq[m],T.J[sd+'UpperArm'],-sg*lean,np.radians(a)))
            m=~ua&(np.sign(Pq[:,0])==sg)&(Pq[:,1]<hyp*.92)&(uz>.12)&(up_<=1)
            for a in SW[1]:ex.append(turn(Pq[m],T.J[sd+'UpperLeg'],0,np.radians(a)))
        ex=np.concatenate(ex);ex=ex[(ex[:,2]<T.J['Hips'][2]-.02)&(ex[:,1]>q[bit==3,1].min()-.02)];swung=ex
    for g in('trunk','Left','Right','head'):
        ax=AX[g]
        if g=='head':mine=bit==5;un=((up_==0)|(up_==2))&(uz>1.29)&~((up_==0)&(abs(T.c[ba][:,0])>.074)&(uz>1.36));gap=.012;reach=.05
        elif g=='trunk':mine=(bit!=5)&~((bit==0)&arm);un=body&~ua&(uz>.12)&(uz<1.30) if kind not in('cloak',) else body&(uz>.12)&(uz<1.30)&(~ua|(T.s[ba]<.09));gap=.010 if kind!='hooddown' else .004;reach=.075
        else:sg=np.sign(T.J[g+'Hand'][0]);mine=(bit==0)&arm&(np.sign(q[:,0])==sg);un=body&ua&(T.s[ba]>.02)&(T.s[ba]<.36)&(np.sign(Pq[:,0])==sg);gap=.009;reach=.05
        if not mine.any() or not un.any():continue
        o,d,X,Y=ax;a,l,r=polar(q[mine],ax);over=np.concatenate([Pq[un],swung]) if kind=='cloak' and g=='trunk' else Pq[un];reach=.16 if over is not Pq and kind=='cloak' and g=='trunk' else reach;au,lu,ru=polar(over,ax);R=.15 if g in('trunk','head') else .06
        f=lambda a,l:np.c_[np.sin(a)*R,np.cos(a)*R,l];tr_=KT(f(au,lu));got=tr_.query_ball_point(f(a,l),.024 if R>.1 else .016);nd=np.array([max((ru[j]-r[i]+gap*sc for j in js if ru[j]<r[i]+reach),default=0) for i,js in enumerate(got)]);need[mine]=np.maximum(nd,0);dirn[mine]=np.sin(a)[:,None]*X+np.cos(a)[:,None]*Y
    if pre+'col' in G:need[G[pre+'col']>0]=0   # a collar is lifted as one piece, further down
    s_=need
    for _ in range(2):s_=far(s_)
    for _ in range(5):s_=np.maximum(.5*s_+.5*nb(s_).ravel(),need)
    s_=.5*s_+.5*nb(s_).ravel()
    if kind=='cloak':   # cloth gives way in one long curve, not where the elbow is only
        for _ in range(10):s_=.5*s_+.5*nb(s_).ravel()
        s_=s_*1.06
    if kind=='hood':
        for _ in range(14):s_=.5*s_+.5*nb(s_).ravel()
        tp=q[:,1].max();s_=s_*(1-.85*ss(tp-.075*sc,tp-.004,q[:,1]));o_=AX['head'][0];rr=np.hypot(q[:,0],q[:,2]-o_[2])/(.10*sc);q[:,1]+=.016*sc*np.clip(1-rr**2,0,1)*ss(tp-.05*sc,tp-.01*sc,q[:,1])   # the crown is round
    # buttons, buckles and locks of fur go out with what they sit on
    lab=np.arange(nv)
    while 1:
        l0=lab.copy();np.minimum.at(lab,E[:,0],l0[E[:,1]]);np.minimum.at(lab,E[:,1],l0[E[:,0]]);lab=lab[lab]
        if (lab==l0).all():break
    cn=np.bincount(lab,minlength=nv);big=cn[lab]>250 if kind in('wool','fur') else cn[lab]==cn.max()
    if (~big).any() and big.any():_,j=KT(q[big]).query(q[~big],4);s_[~big]=np.maximum(s_[np.nonzero(big)[0][j]].mean(1),s_[~big]*0);W[~big]=W[np.nonzero(big)[0][j]].mean(1)
    m=(bit==1)&big   # the fur on the skirt goes out as far as the skirt does
    if m.any():
        u,cc=np.unique(lab[m],return_counts=True);top=u[cc.argmax()];ms=m&(lab==top);mo=m&(lab!=top)
        if mo.any():_,j=KT(q[ms]).query(q[mo],6);s_[mo]=np.maximum(s_[mo],s_[np.nonzero(ms)[0][j]].max(1)+.003);W[mo]=W[np.nonzero(ms)[0][j]].mean(1)
    for g in np.unique(lab[~big]):   # one piece, one way
        i=np.nonzero(lab==g)[0]
        if len(i)<60:W[i]=W[i].mean(0);s_[i]=s_[i].mean()
    D=dirn*s_[:,None]
    if kind in('wool','fur'):   # where a sleeve meets the shoulder one is pushed outward from the arm and the other from the trunk: let one run into the other, or the cloth folds over there
        m=np.zeros(nv);ed=(arm[E[:,0]]!=arm[E[:,1]])&(bit[E]==0).all(1)&big[E].all(1);m[E[ed].ravel()]=1
        for _ in range(5):m=np.maximum(m,.5*m+.5*nb(m).ravel());m=np.maximum(m,far(m)*.82)
        m=ss(.25,.75,m)[:,None]*big[:,None]
        for _ in range(16):D=D*(1-m)+m*(.4*D+.6*nb(D))
        q=q+D
        for _ in range(7):q=q*(1-.6*m)+.6*m*nb(q)
    else:
        if kind=='cloak' and yoke is not None:k_=ss(yoke,yoke+.022,v[:,1])*(bit==3);D=D*(1-.92*k_)[:,None]   # the top of a cloak stays at the neck when its shoulders are wider
        q=q+D
    Q0_=q.copy();cl=G[pre+'col']>0 if pre+'col' in G else np.zeros(nv,bool)
    if cl.any() and kind in('wool','fur'):   # the turned-down half of a collar lies on the coat, whatever shape the coat took on this body
        ct=t[(bit[t]==0).all(1)&~cl[t].any(1)&(cn[lab]>.1*cn.max())[t].all(1)];a,b,c=q[ct[:,0]],q[ct[:,1]],q[ct[:,2]];fn=np.cross(b-a,c-a);sgn=np.sign((fn*n[ct].mean(1)).sum(1).sum());fn*=sgn/(np.linalg.norm(fn,axis=1)[:,None]+1e-12);S=np.concatenate([(a+b+c)/3]+[a*u+b*v_+c*(1-u-v_) for u,v_ in((.7,.15),(.15,.7),(.15,.15))]);Sn=np.tile(fn,(4,1));ks=KT(S)
        o_=v[cl].mean(0);rd=np.hypot(v[:,0]-o_[0],v[:,2]-o_[2]);base=cl&(cn[lab]>=.3*cn[lab][cl].max());r0=np.percentile(rd[base],4);out=ss(r0*1.08+.004,r0*1.08+.022,rd)*cl
        th=np.arctan2(v[:,0]-o_[0],v[:,2]-o_[2]);ud=np.stack([.5*np.sin(th),np.full(nv,.87),.5*np.cos(th)],1);gap=(.010 if kind=='wool' else .013)*sc;bi=np.nonzero(base)[0]
        def under():
            dd,j=ks.query(q[bi],10);w_=np.exp(-(dd/(dd[:,:1]+.006))**2);w_/=w_.sum(1,keepdims=True);nn=(w_[...,None]*Sn[j]).sum(1);nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-9;dp=(w_*((q[bi,None]-S[j])*nn[:,None]).sum(2)).sum(1);off=np.linalg.norm(q[bi]-S[j[:,0]]-nn*((q[bi]-S[j[:,0]])*nn).sum(1)[:,None],axis=1);return nn,np.where(off>.022,1.,dp)   # above the open neck there is nothing to lie on
        for it in range(3):   # the whole collar moves up and out, evenly all the way round, so that its fold stays as it was made
            nn,dp=under();lo_=np.clip(gap-dp,0,.06)/np.clip((nn*ud[bi]).sum(1),.45,1)*(out[bi]>.5);dth=abs((th[bi][:,None]-th[bi][None]+np.pi)%(2*np.pi)-np.pi);at=np.array([np.percentile(lo_[(r<.22)&(out[bi]>.5)],88) if ((r<.22)&(out[bi]>.5)).sum()>3 else 0 for r in dth]);g=np.exp(-(dth/.30)**2);at=(g*at[None]).sum(1)/g.sum(1);q[bi]+=ud[bi]*at[:,None]
        rb=rd[bi];rm=np.array([rb[r<.15].max() for r in dth]);edge=ss(.62,.92,(rb-r0)/np.maximum(rm-r0,1e-4))
        for it in range(6):   # and its edge settles on the cloth: out where it would sink in, down where it would float
            nn,dp=under();mv=np.zeros((nv,3));mv[bi]=nn*np.where(dp>.9,0,np.clip(gap*1.0-dp,0,.02)*out[bi]-np.clip(dp-gap*1.0,0,.012)*edge)[:,None]
            for _ in range(4):mv=np.where(base[:,None],.5*mv+.5*nb(mv),mv)
            q=q+mv
        dd_=np.hypot(q[bi,0]-o_[0]*1.,q[bi,2]-T.J['Neck'][2]);tq=np.arctan2(q[bi,0],q[bi,2]-T.J['Neck'][2]);dt=abs((tq[:,None]-tq[None]+np.pi)%(2*np.pi)-np.pi);inn=dd_<max(.086*sc,np.percentile(dd_,12))
        if inn.any():   # from the fold round the neck a collar only falls: its edge never stands up behind the shoulder
            yr=np.array([np.percentile(q[bi[inn],1][np.argsort(r[inn])[:14]],85) for r in dt]);g=np.exp(-(dt/.25)**2);yr=(g*yr[None]).sum(1)/g.sum(1);lim=yr-.55*np.maximum(dd_-.080*sc,0);dy=np.zeros((nv,1));dy[bi,0]=np.minimum(lim-q[bi,1],0)
            for _ in range(3):dy=np.where(base[:,None],np.minimum(dy,.5*dy+.5*nb(dy)),dy)
            q=q+dy*[0,1,0]
            for it in range(5):   # but it still lies on the coat and not in it
                nn,dp=under();mv=np.zeros((nv,3));mv[bi]=nn*np.where(dp>.9,0,np.clip(gap-dp,0,.02))[:,None]
                for _ in range(3):mv=np.where(base[:,None],.5*mv+.5*nb(mv),mv)
                q=q+mv
        ct=t[base[t].all(1)]   # the light falls on it as it lies now
        def nr_(x):
            fn=np.cross(x[ct[:,1]]-x[ct[:,0]],x[ct[:,2]]-x[ct[:,0]]);o=np.stack([np.bincount(ct.ravel(),np.repeat(fn[:,j],3),nv) for j in range(3)],1);return o/(np.linalg.norm(o,axis=1)[:,None]+1e-12)
        a_,b_=nr_(Q0_),nr_(q);sg=np.sign((a_*n).sum(1)[bi].sum());dn=sg*(b_-a_)
        for _ in range(2):dn=np.where(base[:,None],.5*dn+.5*nb(dn),dn)
        n=n.copy();n[bi]+=dn[bi];n[bi]/=np.linalg.norm(n[bi],axis=1)[:,None]+1e-9
        sm=cl&~base   # locks go with the skin they grow from
        if sm.any():
            _,j=KT(v[base]).query(v[sm],3);q[sm]+=(q[np.nonzero(base)[0][j]]-Q0_[np.nonzero(base)[0][j]]).mean(1)
    if kind in('wool','fur') and (bit==2).any():   # no corner of the coat comes through its belt
        ax=AX['trunk'];m=np.nonzero(bit==2)[0];ab,lb,rb_=polar(q[m],ax);co=np.nonzero(big&~cl&~((bit==0)&arm)&(bit<=1))[0];ac,lc,rc=polar(q[co],ax);_,j=KT(np.c_[np.sin(ab),np.cos(ab)]*.16).query(np.c_[np.sin(ac),np.cos(ac)]*.16,10);top,bot=lb[j].max(1),lb[j].min(1);lim=rb_[j].min(1)-.006;over=np.where((lc<top+.006)&(lc>bot-.006),np.clip(rc-lim,0,.030),0);q[co]-=over[:,None]*(np.sin(ac)[:,None]*ax[2]+np.cos(ac)[:,None]*ax[3])
    return q,n,W,s_
def hide(T,F,hem):
    """a bit for each garment that covers a triangle: 1 wool, 2 fur, 4 cloak, 8 hood up, 16 hood down"""
    p=F['p']/T.tall;pt=np.floor(F['z']+.5-1e-6).astype(int);pt=np.where(F['z']<.45,0,pt);i=T.kt.query(p)[1];c=T.c[i];arm=T.arm[i];s=T.s[i];h=np.zeros(len(p),int)
    how=np.zeros(len(p),int)
    for a in np.unique(pt):
        m=T.pt==a
        if m.any():how[pt==a]=T.how[m][KT(T.q[m]).query(p[pt==a])[1]]
    neck=T.J['Neck'][1];cloth=pt==1;skirt=cloth&np.isin(how,(1,6));boots=how==3;scarf=cloth&~arm&(how!=4)&(how!=8)&(c[:,2]>1.225)&(c[:,2]<1.40);y=p[:,1]
    for bit,k in((1,'wool'),(2,'fur')):
        in_=(~arm&(c[:,2]>.66)&(c[:,2]<1.215)&~skirt&(pt<=1))|(arm&(s<.285)&(s>-1)&(pt<=1))|(skirt&(y>hem[k]+.05))|(cloth&np.isin(how,(2,7)))|scarf;h|=bit*(in_&~boots)
    low=(pt==2)&(y<neck-.075)&(p[:,2]<T.J['Neck'][2]+.05);h|=np.where(low,4|8|16,0);h|=np.where(cloth&~arm&(c[:,2]>1.215)&(c[:,2]<1.42)&(y<T.y(1.40)),3,0);h|=np.where(cloth&~arm&(how==0)&(c[:,2]>1.262)&(c[:,2]<1.42)&(y<T.y(1.40)),4|8|16,0);h|=np.where(((pt==1)|(pt==2))&(c[:,2]>1.42)&(y>T.y(1.485)),8,0)   # under a coat no collar or scarf, under a hood no band on the brow;h|=np.where(scarf,4|8|16,0)
    back=abs(np.arctan2(p[:,0],-(p[:,2]-T.J['Hips'][2])));h|=np.where(skirt&(back<.95)&(y<T.J['Hips'][1]*.95),4,0)   # the back of a skirt is never seen under a cloak
    o=np.array([0,0,T.J['Head'][2]+.005]);an=abs(np.arctan2(p[:,0]-o[0],p[:,2]-o[2]));ey=T.y(1.45);brow=T.y(1.500)
    up=((pt==2)&((an>1.0)|(y>brow+.075)))|((pt==0)&(abs(c[:,0])>.080)&(c[:,2]>1.36)&(abs(p[:,0])>.088)&(an>1.25));ear=(pt==0)&(abs(c[:,0])>.074)&(c[:,2]>1.36)&(an>.95)&(abs(p[:,0])>.092);h|=np.where(up|ear,8,0);tr=F['t']
    # a skirt that goes on below a coat's hem is drawn in under the coat, so that a long triangle from belt to hem cannot come through it in a stride
    top=max(hem.values()) if hem else 0;pull=np.round(255*ss(top-.015,top+.10,y)*(skirt&(y<T.J['Hips'][1]*1.12))).astype(np.uint8);return h[tr[:,0]]&h[tr[:,1]]&h[tr[:,2]]|np.where(ear[tr].any(1),8,0),pull   # an ear goes whole
ks=[k for k in sys.argv[1:]] or list(WHO);M={'m':Body('man'),'f':Body('maid')}
for k in ks:
    T=Body(k);sx='m' if T.man else 'f';B=M[sx];AX=axes(T);data=bytearray();sets=[];hem={}
    def add(a):
        at=len(data);data.extend(a.tobytes());data.extend(b'\0'*(-len(data)%4));return at
    for kind in KINDS:
        f=H+'w_%s_%s_low.npz'%(kind,sx)
        if not os.path.exists(f):print('no',kind,sx);continue
        G=dict(np.load(f));YK=float(np.load(H+'w_cloak_%s_more.npz'%sx)['yoke']) if kind=='cloak' else None;st=dict(k=kind,pic='wear_%s_%s'%(kind,sx),mid=float(G['mid']),meshes=[])
        for pre,nm in(('n_','near'),('f_','far')):
            q,n,W,s_=fit(B,T,G,pre,kind,AX,YK);lv=G[pre+'lv'];uv=G[pre+'uv'];t=G[pre+'t'];key=np.c_[lv,(uv*32768).round().astype(int)];_,fi,iv=np.unique(key,axis=0,return_index=True,return_inverse=True);F=iv.ravel()[t];vi=lv[fi];uu=uv[fi]
            if pre=='n_' and kind in('wool','fur'):hem[kind]=q[G['n_bit']==1,1].min()
            a,b,c=(q[vi[F[:,j]]] for j in range(3));sg=((np.cross(b-a,c-a)*n[vi[F]].mean(1)).sum(1)>0).mean()
            if sg<.5:F=F[:,[0,2,1]]
            top=np.argsort(-W[vi],1)[:,:4];tw=np.take_along_axis(W[vi],top,1);tw/=tw.sum(1,keepdims=True);tb=np.round(tw*255).astype(int);tb[:,0]+=255-tb.sum(1);m=len(vi);nr=n[vi]/(np.linalg.norm(n[vi],axis=1)[:,None]+1e-9)
            o=dict(name=kind,n=m,i=int(F.size),big=m>65535,skin=True,pos=add((q[vi]*T.tall).astype('<f4')),nor=add(np.c_[np.round(nr*127),np.zeros(m)].astype(np.int8)),ch=[dict(k='uv',c=3,o=add(np.c_[uu,1+.4*G[pre+'dye'][vi]].astype('<f4')))]);o['si']=add(top.astype(np.uint8));o['sw']=add(tb.astype(np.uint8));o['idx']=add(F.astype('<u4' if o['big'] else '<u2').ravel());st['meshes'].append(o)
            if pre=='n_':Q0=q-G['n_p']@U.T;W0=W
        if 'k_p' in G:   # the loose strands of the fur go wherever the fur they stand on went
            ix,wt=G['k_i'],G['k_w'][...,None];K=len(ix);mv=(Q0[ix]*wt).sum(2);p=(G['k_p']@U.T+mv[:,:,None]).reshape(-1,3);ww=np.repeat((W0[ix]*wt).sum(2).reshape(K*4,-1),2,0);nr=(G['k_n']@U.T).reshape(-1,3);m=len(p);top=np.argsort(-ww,1)[:,:4];tw=np.take_along_axis(ww,top,1);tw/=tw.sum(1,keepdims=True);tb=np.round(tw*255).astype(int);tb[:,0]+=255-tb.sum(1)
            I0=(np.arange(K)[:,None]*8+np.arange(3)[None]*2).ravel();F=np.concatenate([np.c_[I0,I0+1,I0+3],np.c_[I0,I0+3,I0+2]]);lk=np.c_[np.tile([0.,1.],K*4),np.tile(np.repeat([0,.36,.72,1.],2),K),np.repeat(G['k_r']*.999,8)]
            o=dict(name='furlocks',n=m,i=int(F.size),big=m>65535,skin=True,pos=add((p*T.tall).astype('<f4')),nor=add(np.c_[np.round(nr*127),np.zeros(m)].astype(np.int8)),ch=[dict(k='uv',c=3,o=add(np.c_[np.repeat(G['k_uv'],8,0),np.full(m,6.)].astype('<f4'))),dict(k='lock',c=3,o=add(lk.astype('<f4')))]);o['si']=add(top.astype(np.uint8));o['sw']=add(tb.astype(np.uint8));o['idx']=add(F.astype('<u4' if o['big'] else '<u2').ravel());st['meshes'].append(o)
        sets.append(st);print(k,kind,'points',st['meshes'][0]['n'],'pushed',s_.max().round(3))
    hd=[]
    for F in file(k):h,pull=hide(T,F,hem) if len(hem)==2 else (np.zeros(len(F['t']),int),np.zeros(len(F['p']),np.uint8));hd.append(dict(name=F['name'],n=len(h),o=add(h.astype(np.uint8)),v=len(pull),pull=add(pull)));print('  ',F['name'],len(h),'left with wool',int(((h&1)==0).sum()),'cloak',int(((h&4)==0).sum()),'hood',int(((h&8)==0).sum()))
    h=json.dumps(dict(kind='wear',axis=round(float(T.J['Hips'][2]*T.tall),4),who='hero_'+WHO[k],sets=sets,hide=hd),separators=(',',':')).encode();h+=b' '*(-len(h)%4);open(MOD+'wear_hero_'+WHO[k]+'.bytes','wb').write(gzip.compress(b'\x45\x44\x4e\x31'+len(h).to_bytes(4,'little')+h+bytes(data),9,mtime=0))
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import wearjoin;wearjoin.all_()
