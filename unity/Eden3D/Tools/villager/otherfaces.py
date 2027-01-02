"""other faces for the dressed townspeople: the blended people of a list (facemix.py) are laid on the head each body was made with, as small moves of its points, so that one body, one set of pictures and one set of moves serve many people.
Writes faces_<body>.bytes: for every face how each point of the face mesh moves, how it moves in a blink and which way it looks, and a coarse grid of moves that hair, locks, neck and collar follow.
  python3 otherfaces.py <list> <folder of models> [body ...]   after game3.py"""
import gzip,json,os,sys
import numpy as np
from scipy.spatial import cKDTree as Tree
import facemix as F
from gamefaces import FACE
A=np.array;ss=F.ss;U=A([[-1.,0,0],[0,0,1],[0,-1,0]]);STEP=.016
NAME=dict(maid='hero_woman',girl='hero_fighter')   # what the game calls them
OLD=('gaffer','granny')
def read(path):
    b=gzip.decompress(open(path,'rb').read());n=int.from_bytes(b[4:8],'little');return json.loads(b[8:8+n]),b[8+n:]
def share(J,bodies):
    """who goes on which body: the old on the old, the rest spread evenly"""
    out={k:[] for k in bodies}
    for s in 'mf':
        mine=[k for k in bodies if FACE[k][0]==s];old=[k for k in mine if k in OLD];new=[k for k in mine if k not in OLD];P=sorted([i for i,p in enumerate(J) if p['sex']==s],key=lambda i:-J[i]['age']);n=max(1,round(len(P)/max(1,len(mine))))
        for i,p in enumerate(P):
            to=old if old and i<n*len(old) else new or old;k=min(to,key=lambda q:(len(out[q]),q));out[k].append(p)
    return out
def normals(p,t,w,n):
    g=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]);s=np.zeros((w.max()+1,3))
    for j in range(3):np.add.at(s,w[t[:,j]],g)
    s/=np.linalg.norm(s,axis=1)[:,None]+1e-12;return s[w]
def body(k,folder,J,who,bank,c,z,rim):
    path=f'{folder}/person_{NAME.get(k,"hero_"+k)}.bytes';h,d=read(path);wh=np.load(f'game/{k}_where.npz');T,gd=float(wh['tall']),float(wh['gd']);M={m['name']:m for m in h['meshes']}
    def g(m,o,w=3,t='<f4'):return np.frombuffer(d,t,m['n']*w,o).reshape(-1,w)
    f=M['face'];P=g(f,f['pos']).astype(float);no=g(f,f['nor'],4,'i1')[:,:3]/127.;ch={q['k']:g(f,q['o'],q['c']).astype(float) for q in f['ch']};pt=np.floor(ch['uv'][:,2]+.01).astype(int);pt[(ch['uv'][:,2]>.44)&(ch['uv'][:,2]<.5)]=7;   # teeth
    bl=ch['blink'];tri=np.frombuffer(d,'<u4' if f['big'] else '<u2',f['i'],f['idx']).reshape(-1,3).astype(int)
    back=lambda p:(p/T+[0,gd,0])@U;X=back(P);XB=back(P+bl);own=bank[FACE[k]];e0,R0=own['e'],float(own['R']);hz=z[:,2]>1.18;S0=own['a'][hz].astype(float);zc=z[hz];tr=Tree(S0);dist,near=tr.query(X[pt==0]);say=f'{k}: face points off the head it was made from, mm: middle {np.median(dist)*1e3:.2f}, 95 in 100 under {np.percentile(dist,95)*1e3:.2f}'
    def find(x,n):q,i=tr.query(x,n);w=1/(q+4e-4)**2;return i,w/w.sum(1)[:,None]
    fi,fw=find(X,6);bi,bw=find(XB,10);near1=Tree(own['a1']).query(X)[1];ear=F.EAR(c)[near1]
    # the face itself is known point by point; where hair grows the scalp goes with the coarse grid, as the hair does, so that no gap opens between them
    soft=(ss(1.300,1.325,(zc[fi,2]*fw).sum(1))*np.where(ear,1,(1-ss(e0[2]+.038,e0[2]+.054,X[:,2]))*(1-ss(e0[1]+.085,e0[1]+.115,X[:,1]))))[:,None];moved=np.linalg.norm(bl,axis=1)>1e-6
    lo=A([-.15,-.22,e0[2]-.24]);dim=A([.30,.42,.46])/STEP;dim=dim.round().astype(int)+1;G=lo+np.stack(np.meshgrid(*[np.arange(q) for q in dim],indexing='ij'),-1).reshape(-1,3)*STEP;gi,gw=find(G,36);
    def grid(D):return (D[gi]*gw[...,None]).sum(1)
    def at(D,x):
        q=np.clip((x-lo)/STEP,0,dim-1.001);i=q.astype(int);r=q-i;D=D.reshape(*dim,3);o=0
        for a in range(8):b=A([a&1,a>>1&1,a>>2&1]);o=o+D[tuple((i+b).T)]*np.prod(np.where(b,r,1-r),1)[:,None]
        return o
    _,weld=np.unique(P.round(5),axis=0,return_inverse=True);weld=weld.ravel();n0=normals(P,tri,weld,no);sk=tri[(pt[tri]==0).all(1)];W_=weld[sk];nw=weld.max()+1;E_=np.r_[W_[:,[0,1]],W_[:,[1,2]],W_[:,[2,0]]];E_=np.r_[E_,E_[:,::-1]];dg=np.maximum(np.bincount(E_[:,0],minlength=nw),1)[:,None];rep=np.zeros(nw,int);rep[weld]=np.arange(len(weld));cr=lambda p:np.cross(p[sk[:,1]]-p[sk[:,0]],p[sk[:,2]]-p[sk[:,0]]);g0=cr(X);Xw=X[rep];aw=np.bincount(W_.ravel(),np.repeat(np.linalg.norm(g0,axis=1),3),nw)+1e-12;sw=np.unique(W_);tw=Tree(Xw[sw]);thin=aw<4e-7
    def unfold(y):
        """where a triangle of skin would turn over, the moves round it are evened out until it does not"""
        m=(y-X)[rep];n_=0
        for it in range(60):
            g1=cr(X+m[weld]);bad=(g0*g1).sum(1)<.35*np.linalg.norm(g0,axis=1)*np.linalg.norm(g1,axis=1);n_=int(bad.sum())
            if not n_:break
            q=np.zeros(nw,bool);q[W_[bad].ravel()]=True;q[E_[q[E_[:,0]],1]]=True
            av=np.stack([np.bincount(E_[:,0],m[E_[:,1],j],nw) for j in range(3)],1)/dg;m[q]=.4*m[q]+.6*av[q]
        for r_ in(.004,.007,.011,.015,.020) if n_ else():   # slivers, thinner than the small unevenness of the moves, go with the whole of the skin round them
            g1=cr(X+m[weld]);bad=(g0*g1).sum(1)<.35*np.linalg.norm(g0,axis=1)*np.linalg.norm(g1,axis=1);n_=int(bad.sum())
            if not n_:break
            j_=np.unique(W_[bad]);far=Tree(Xw[j_]).query(Xw[sw])[0];q=sw[far<r_];I_=tw.query_ball_point(Xw[q],r_);mm=m.copy()
            for a,b in zip(q,I_):b=sw[b];w=np.exp(-((Xw[b]-Xw[a])**2).sum(1)/(r_*.45)**2/2)*aw[b];mm[a]=(w@m[b])/w.sum()
            f_=(1-ss(r_*.4,r_,far[far<r_]))[:,None];m[q]=m[q]*(1-f_)+mm[q]*f_
        g1=cr(X+m[weld]);n_=int(((g0*g1).sum(1)<0).sum())
        y=y.copy();h_=pt==0;y[h_]=(X+m[weld])[h_];return y,n_
    ew=X[rep];keep=(abs(ew[:,0])<.019)&(ew[:,2]>e0[2]-.053)&(ew[:,2]<e0[2]-.027)|(abs(ew[:,0])<.024)&(abs(ew[:,2]-e0[2]+.075)<.005)|(np.linalg.norm(np.c_[abs(ew[:,0]),ew[:,1:]]-e0,axis=1)<.019)|(ew[:,1]>e0[1]+.055)|(abs(ew[:,0])>.060)|(ew[:,2]<e0[2]-.12);keep[weld[moved]]=True;keep[np.setdiff1d(np.arange(nw),sw)]=True
    def even(N):
        """the fine relief of the skin picture makes up for corners of slivers that face an odd way. The game takes that relief from the young (_Worn in Faces.cs), so for them, in the same share, such corners are set right here: a corner of a sliver can face quite another way than the skin round it, which shows as a dark speck: it takes the way of its neighbours, the large ones above all"""
        v=np.zeros((nw,3));v[weld[pt==0]]=N[pt==0];was=v.copy()
        for _ in range(6):
            a=np.stack([np.bincount(E_[:,0],(v[E_[:,1],j]*aw[E_[:,1]]),nw) for j in range(3)],1);a/=np.linalg.norm(a,axis=1)[:,None]+1e-9;q=~keep&((v*a).sum(1)<.90);v[q]=a[q]
        ch_=(abs(v-was).max(1)>1e-6)[weld]&(pt==0);N=N.copy();N[ch_]=v[weld][ch_];return N,int(ch_.sum())
    # wet skin and the corner of the eye belong to the body's mesh, but have to go exactly with the lids
    nm=M['near'];XN=back(g(nm,nm['pos']).astype(float));pn=np.floor(g(nm,nm['ch'][0]['o'])[:,2]+.01);wet=np.nonzero((pn!=2)&(np.linalg.norm(np.c_[abs(XN[:,0]),XN[:,1:]]-e0,axis=1)<2.1*R0)&(XN[:,1]<e0[1]+R0*.6))[0];XW=XN[wet];wi,ww=find(XW,6) if len(wet) else (np.zeros((0,6),int),np.zeros((0,6)))
    fade=ss(1.235,1.305,zc[:,2])[:,None];data=bytearray();out=[];folds=[];evened=[]
    def add(a):
        o=len(data);data.extend(a.tobytes());data.extend(b'\0'*(-len(data)%4));return o
    def eyes(x,y,e,R,pull):   # what lies on the ball lies on the new one as well: its distance from the middle goes with the ball
        for s in(1,-1):
            a=e0*[s,1,1];b=e*[s,1,1];q=np.linalg.norm(x-a,axis=1);m=q<2.5*R0;v=y[m]-b;r=np.linalg.norm(v,axis=1)+1e-9;w=(1-ss(1.35,2.3,q[m]/R0))*pull;y[m]=b+v*(1+w*(q[m]*R/R0/r-1))[:,None]
        return y
    back3=pt==0;sk3=tri[back3[tri].all(1)]
    def shut(y):
        """lips meet at rest: where the mouth would stand open more than half a millimetre, both come together"""
        xs=np.linspace(-.026,.026,14);most=0
        for it in range(4):
            a,b,q=y[sk3[:,0]],y[sk3[:,1]],y[sk3[:,2]];lz=e0[2]-.075;near_=(np.minimum(np.minimum(a,b),q)[:,2]<lz+.03)&(np.maximum(np.maximum(a,b),q)[:,2]>lz-.03)&(a[:,1]<e0[1]+.01)&(abs(a[:,0])<.04);a,b,q=a[near_],b[near_],q[near_];ar=(b[:,0]-a[:,0])*(q[:,2]-a[:,2])-(b[:,2]-a[:,2])*(q[:,0]-a[:,0]);s=np.sign(np.median(ar));ok=ar*s>1e-13;a,b,q,ar=a[ok],b[ok],q[ok],ar[ok];yf=y[back3&(abs(X[:,0])<.01)&(abs(X[:,2]-lz)<.012),1].min();up=[];lo_=[];zs=np.arange(lz+.016,lz-.016,-.0002)
            for x in xs:
                hit=[]
                for z_ in zs:
                    w1=((x-a[:,0])*(q[:,2]-a[:,2])-(z_-a[:,2])*(q[:,0]-a[:,0]))/ar;w2=((b[:,0]-a[:,0])*(z_-a[:,2])-(b[:,2]-a[:,2])*(x-a[:,0]))/ar;m=(w1>=0)&(w2>=0)&(w1+w2<=1);hit.append(m.any() and (a[:,1]+w1*(b[:,1]-a[:,1])+w2*(q[:,1]-a[:,1]))[m].min()<yf+.018+25*x*x)
                hit=np.array(hit);bad=np.nonzero(~hit)[0];run=[]
                if len(bad):
                    sp_=np.split(bad,np.nonzero(np.diff(bad)>1)[0]+1);sp_=[r for r in sp_ if r[0]>0 and r[-1]<len(zs)-1];run=max(sp_,key=len) if sp_ else []
                up.append(zs[run[0]] if len(run) else np.nan);lo_.append(zs[run[-1]] if len(run) else np.nan)
            up=np.array(up);lo_=np.array(lo_);g=np.nan_to_num(up-lo_+.0002);most=max(most,g.max());need=np.maximum(g-.0005,0)
            if need.max()<.0002:break
            mid_=np.nan_to_num((up+lo_)/2,nan=np.nanmean((up+lo_)/2));nx_=np.interp(y[:,0],xs,np.convolve(np.r_[0,need,0],[.25,.5,.25],'same')[1:-1]*1.06,0,0);m_=np.interp(y[:,0],xs,mid_);d=y[:,2]-m_;w=np.exp(-(np.maximum(abs(d)-nx_/2,0)/.0075)**2)*(back3&(y[:,1]<yf+.030));y=y.copy();y[:,2]-=np.sign(d)*nx_/2*w
        return y,most*1e3
    def moles(i,y):
        """none to three, where they are on few others: as places on the picture, how large there, how dark"""
        rs=np.random.RandomState(900+i);ok=np.nonzero(back3&(ch['uv'][:,2]<.01)&~moved&(y[:,1]<e0[1]+.045)&(abs(y[:,0])>.012)&(y[:,2]<e0[2]+.050)&(y[:,2]>e0[2]-.125)&(np.linalg.norm(np.c_[abs(y[:,0]),y[:,1:]]-e0,axis=1)>.040)&(abs(y[:,2]-(e0[2]-.075))+abs(y[:,0])*.3>.022)&(np.hypot(abs(y[:,0])-.027,y[:,2]-(e0[2]-.075))>.017))[0];out=[]
        want=rs.choice([0,1,1,2,3])
        for j in rs.permutation(ok):
            if len(out)==want:break
            t=tri[(tri==j).any(1)];uv=ch['uv'][:,:2];a_=np.linalg.norm(np.cross(y[t[:,1]]-y[t[:,0]],y[t[:,2]]-y[t[:,0]]),axis=1).sum();b_=abs(np.cross(uv[t[:,1]]-uv[t[:,0]],uv[t[:,2]]-uv[t[:,0]])).sum();r=rs.uniform(.0008,.0016);sq=[]
            for v in t:   # only where the picture lies evenly on the skin, or the mole comes out as a smear
                E3=np.stack([y[v[1]]-y[v[0]],y[v[2]]-y[v[0]]],1);q_=np.linalg.qr(E3)[1];g_=np.stack([uv[v[1]]-uv[v[0]],uv[v[2]]-uv[v[0]]],1)
                if abs(np.linalg.det(g_))<1e-12 or abs(np.linalg.det(q_))<1e-12:sq.append(9.);continue
                w_=np.linalg.svd(g_@np.linalg.inv(q_))[1];sq.append(w_[0]/w_[1])
            if max(sq)>1.45:continue
            out.append([round(float(uv[j,0]),5),round(float(uv[j,1]),5),round(float(r*np.sqrt(b_/a_)),6),round(float(rs.uniform(.45,.85)),2)])
        return out
    bn=np.concatenate([g(M[m],M[m]['pos']).astype(float) for m in('near','far') if m in M]);seam=(Tree(bn).query(P)[0]<2e-4)&(pt==0)&(X[:,2]<1.335);say+=f'; {seam.sum()} points on the seam of the neck'
    if seam.any():soft=soft*ss(0,.022,Tree(P[seam]).query(P)[0])[:,None]   # the body below goes with the coarse grid, so the rim of the neck does too, or it cracks
    opened=[]
    for i in who:
        p=J[i];man=p['sex']=='m';B=F.necked(F.slide(F.blend(bank,p['mix'],c=c),p['sliders'],c),c,man);bad=F.wrong(F.measure(B,c,rim)[0],man)
        if bad:print('left out',i,bad);continue
        D=(B.a[hz]-S0)*fade;gr=grid(D);e,R=B.e,float(B.R);dx=(D[fi]*fw[...,None]).sum(1);y=X+soft*dx+(1-soft)*at(gr,X);y=eyes(X,y,e,R,1.)
        for s in(1,-1):
            a=e0*[s,1,1];m=(pt==4)&(X[:,0]*s>0);y[m]=e*[s,1,1]+(X[m]-a)*R/R0
        y,left=unfold(y);y[seam]=X[seam]+at(gr,X[seam]);y,o_=shut(y);opened.append(round(o_,1));folds.append(left);yw=eyes(XW,XW+(D[wi]*ww[...,None]).sum(1),e,R,1.);yb=XB+(D[bi]*bw[...,None]).sum(1);yb=eyes(XB,yb,e,R,1.)
        for s in(1,-1):   # halfway down, a lid must clear the ball as well as it did on the head it was made for
            a=e0*[s,1,1];b=e*[s,1,1];h_=moved&(pt!=4)&(X[:,0]*s>0);was=np.linalg.norm((X[h_]+XB[h_])/2-a,axis=1)/R0;v=(y[h_]+yb[h_])/2-b;now=np.linalg.norm(v,axis=1);yb[h_]+=v/now[:,None]*(2*np.maximum(np.minimum(was,1.5)*1.012*R-now,0))[:,None]
        nb=np.where((moved&(pt!=4))[:,None],yb-y,(XB-X)*R/R0*moved[:,None])
        to=lambda v:v@U.T*T;Y=to(y-X)+P;n1=normals(Y,tri,weld,no);dn=(n1-n0)[rep]*~thin[:,None];dn[thin]=(np.stack([np.bincount(E_[:,0],dn[E_[:,1],j]*~thin[E_[:,1]],nw) for j in range(3)],1)/np.maximum(np.bincount(E_[:,0],~thin[E_[:,1]],nw),1)[:,None])[thin];N=no+np.where((pt==0)[:,None],dn[weld],n1-n0);N/=np.linalg.norm(N,axis=1)[:,None]+1e-9;M_,k_=even(N);sm=np.clip(.9-1.05*(p['age']-20)/38,0,.9);N=N*(1-sm)+M_*sm;N/=np.linalg.norm(N,axis=1)[:,None]+1e-9;evened.append(round(float(sm),2));turn=(no*N).sum(1)
        i16=lambda a:np.clip(np.round(a*1e5),-32767,32767).astype('<i2')
        out.append(dict(moles=moles(i,y),who=i,sex=p['sex'],age=p['age'],move=add(i16(to(y-X))),blink=add(i16(to(nb))),nor=add(np.round(N*127).astype(np.int8)),grid=add(i16(to(gr))),wet=add(i16(to(yw-XW))),most=round(float(np.linalg.norm(y-X,axis=1).max()*1e3),1)))
    # the grid in the mesh's own directions: where its first point is, and the steps of its three directions
    first=(G[0]@U.T-[0,gd,0])*T;steps=[(U.T[j]*STEP*T).round(7).tolist() for j in range(3)]
    H=dict(kind='faces',of=h['hero'],n=f['n'],made=len(P),wet=dict(n=len(wet),o=add(wet.astype('<i4'))),unit=1e-5,grid=dict(at=first.round(7).tolist(),step=steps,n=dim.tolist()),faces=out);b=json.dumps(H).encode();b+=b' '*(-len(b)%4);to_=path.replace('person_','faces_');open(to_,'wb').write(gzip.compress(b'EDN1'+len(b).to_bytes(4,'little')+b+bytes(data),9,mtime=0));print('  lips were open by, mm:',opened);print('  share of odd corners set right, by age:',evened);print(say,f'; {len(out)} faces, {os.path.getsize(to_)//1024} KB, folds left {sum(folds)}, wet points {len(wet)}, a point moves at most {max([q["most"] for q in out] or [0])} mm')
if __name__=='__main__':
    name,folder=sys.argv[1:3];Y=np.load('bank/layout.npz');c,z=Y['c1'],Y['z'];rim=np.load('bank/rim1.npy');J=json.load(open(f'people/{name}.json'));bank={k:dict(np.load(f'bank/{k}.npz')) for k in F.NAMES};bank['z']=z;S=share(J,list(FACE))
    for k in sys.argv[3:] or [k for k in FACE if os.path.exists(f'game/{k}_where.npz')]:body(k,folder,J,S[k],bank,c,z,rim)
