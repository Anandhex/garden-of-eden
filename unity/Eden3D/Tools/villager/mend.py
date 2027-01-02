"""small repairs on finished models, where thinning out the triangles broke something thin: the guard's helmet gets an even band, rim and studs, the priest an undershirt below his open cowl, the old man a beard that is grey all over, the old woman a softer crease beside her mouth.
usage: python3 mend.py [guard priest gaffer granny]   after game3.py and before wrapfit.py (which notes what a coat hides, triangle by triangle)"""
import gzip,json,os,sys
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
H=os.path.dirname(os.path.abspath(__file__))+'/';R=os.environ.get('EDEN_UNITY',H+'../..')+'/Assets/Eden/Resources/Eden/'
def read(k):
    b=gzip.open(R+f'Models/person_hero_{k}.bytes').read();n=int.from_bytes(b[4:8],'little');return json.loads(b[8:8+n]),b[8+n:]
def spots(h):   # every place in the head of the file that says where something starts
    out=[]
    def go(x):
        if isinstance(x,dict):
            for a,v in x.items():
                if a in('o','pos','nor','si','sw','idx') and isinstance(v,int):out.append((x,a))
                else:go(v)
        elif isinstance(x,list):
            for v in x:go(v)
    go(h);return out
def write(k,h,d,new,file=None):   # new: {(id of the dict, key): bytes}, all else stays as it is
    S=spots(h);at=sorted({x[a] for x,a in S}|{len(d)});end=dict(zip(at,at[1:]));out=bytearray();moved={}
    assert at[0]==0,at[:3]
    for x,a in sorted(S,key=lambda s:s[0][s[1]]):
        o=x[a];b=new.get((id(x),a))
        if b is None and o in moved:x[a]=moved[o];continue
        p=len(out);out.extend(b if b is not None else d[o:end[o]]);out.extend(b'\0'*(-len(out)%4));x[a]=p
        if b is None:moved[o]=p
    j=json.dumps(h,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(file or R+f'Models/person_hero_{k}.bytes','wb').write(gzip.compress(b'\x45\x44\x4e\x31'+len(j).to_bytes(4,'little')+j+bytes(out),9,mtime=0))
def load(h,d,m):
    n=m['n'];g=lambda t,c,o:np.frombuffer(d,t,n*c,o).reshape(-1,c);return dict(pos=g('<f4',3,m['pos']),nor=g('i1',4,m['nor']),uv=g('<f4',3,m['ch'][0]['o']),si=g('u1',4,m['si']),sw=g('u1',4,m['sw'])),np.frombuffer(d,'<u4' if m['big'] else '<u2',m['i'],m['idx']).reshape(-1,3).astype(int)
def guard():
    h,d=read('guard');new={};C=np.asarray(Image.open(R+'Textures/hero_guard_c.png')).astype(float)/255;B=np.asarray(Image.open(R+'Textures/hero_guard_n.png')).astype(float)/255;S=C.shape[0]
    if h.get('mended'):print('guard was mended before');return
    path={}
    for m in h['meshes'][:2]:
        assert len(m['ch'])==1 and set(m)>={'pos','nor','si','sw','idx'};A,t=load(h,d,m);P=A['pos'];U=A['uv'];_,w=np.unique((P*2e4).round().astype(int),axis=0,return_inverse=True);w=w.ravel();T=w[t];e=np.r_[T[:,:2],T[:,1:]];k,l=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(w.max()+1,)*2));tl=l[T[:,0]];drop=np.zeros(len(t),bool);near=m['name']=='near';parts=dict(studs=[])
        for g in range(k):
            s=tl==g
            if not s.any():continue
            v=np.unique(t[s]);p=P[v];lo=p.min(0);hi=p.max(0);z=int(U[v,2].mean()+.01)
            if z!=1 or lo[1]<1.66:continue
            if hi[0]-lo[0]>.28 and hi[1]-lo[1]<.010:parts['rim']=v;drop|=s
            elif hi[0]-lo[0]>.19 and hi[1]-lo[1]<.020:parts['band']=v;drop|=s
            elif hi[0]-lo[0]<.014 and hi[1]-lo[1]<.014:parts['studs'].append(v);drop|=s
        def dot(v,ao):   # one even spot of the picture that has the colour of these
            x=np.clip((U[v,0]*S).astype(int),0,S-1);y=np.clip(((1-U[v,1])*S).astype(int),0,S-1);c=C[y,x];want=np.median(c[:,:3],0);off=abs(c[:,:3]-want).sum(1)+abs(c[:,3]-ao)+2*abs(B[y,x,:2]-.5).sum(1)+2*abs(B[y,x,2]-.85);return U[v[off.argmin()]]
        if near:path.update(rim=P[parts['rim']],band=P[parts['band']],studs=[P[v].mean(0) for v in parts['studs']],cr=dot(parts['rim'],.95),cb=dot(parts['band'],.9),cs=dot(np.concatenate(parts['studs']),.9));src=parts['band'][0]
        like=parts['band'][0];c0=np.array([0,0,(path['rim'][:,2].min()+path['rim'][:,2].max())/2])
        def curve(p,q,seg):   # the line the old piece ran along, evenly: radius and height by angle, a few waves only
            a=np.arctan2(p[:,0],p[:,2]-c0[2]);r=np.hypot(p[:,0],p[:,2]-c0[2]);F=lambda x:np.stack([np.ones_like(x)]+[f(j*x) for j in range(1,5) for f in(np.sin,np.cos)],1);cr=np.linalg.lstsq(F(a),r,rcond=None)[0];res=r-F(a)@cr;cy=np.linalg.lstsq(F(a),p[:,1],rcond=None)[0];x=np.linspace(0,2*np.pi,seg+1)
            return x,F(x)@cr+np.percentile(res,q),F(x)@cy
        add=dict(pos=[],nor=[],uv=[]);tri=[];cnt=[len(P)]
        def sweep(x,r,y,sec,uv,around):   # sec: (out, up, normal out, normal up) across the strip
            n=len(x);q=len(sec);dr=np.stack([np.sin(x),0*x,np.cos(x)],1);pp=np.stack([c0+dr*(r+s[0])[:,None]+np.stack([0*x,y+s[1],0*x],1) for s in sec],1);nn=np.stack([dr*s[2]+np.array([0,s[3],0]) for s in sec],1);o=cnt[0];add['pos'].append(pp.reshape(-1,3));add['nor'].append(nn.reshape(-1,3));add['uv'].append(np.tile(uv,(n*q,1)))
            for i in range(n-1):
                for j in range(q if around else q-1):a,b,c,e=o+i*q+j,o+i*q+(j+1)%q,o+(i+1)*q+(j+1)%q,o+(i+1)*q+j;tri.extend([(a,b,c),(a,c,e)])
            cnt[0]+=n*q
        x,r,y=curve(path['rim'],50,72 if near else 24);k=6 if near else 4;sec=[(.0042*np.cos(a),.0042*np.sin(a),np.cos(a),np.sin(a)) for a in np.arange(k)/k*2*np.pi];sweep(x,r,y,sec,path['cr'],True)
        x,r,y=curve(path['band'],80,64 if near else 20);sec=[(-.0035,-.0082,.25,-.97),(.0012,-.0066,.75,-.66),(.0030,-.0022,.98,-.18),(.0030,.0022,.98,.18),(.0012,.0066,.75,.66),(-.0035,.0082,.25,.97)];sec=sec if near else [sec[0],sec[2],sec[5]];sweep(x,r,y,sec,path['cb'],False)
        if near:   # studs: small domes on the band, evenly round it
            ring=(x,r,y)
            for a in np.arange(16)/16*2*np.pi:
                rr=np.interp(a,ring[0],ring[1])+.0028;yy=np.interp(a,ring[0],ring[2]);o_=np.array([np.sin(a),0,np.cos(a)]);sd=np.array([np.cos(a),0,-np.sin(a)]);up=np.array([0,1.,0]);ce=c0+o_*rr+up*yy;q=[(ce+o_*.0026,o_)]
                for hgt,rad in((.0018,.0024),(-.0004,.0036)):
                    for b in np.arange(8)/8*2*np.pi:n_=sd*np.cos(b)+up*np.sin(b);q.append((ce+o_*hgt+n_*rad,(n_*rad+o_*(hgt+.0012))/np.linalg.norm(n_*rad+o_*(hgt+.0012))))
                o=cnt[0];add['pos'].append(np.array([i for i,_ in q]));add['nor'].append(np.array([j for _,j in q]));add['uv'].append(np.tile(path['cs'],(17,1)));cnt[0]+=17
                for b in range(8):c=(b+1)%8;tri.extend([(o,o+1+b,o+1+c),(o+1+b,o+9+b,o+9+c),(o+1+b,o+9+c,o+1+c)])
        p=np.concatenate(add['pos']);nn=np.concatenate(add['nor']);nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-9;tr=np.array(tri);V=np.r_[P,p];N=np.r_[A['nor'][:,:3]/127.,nn]
        way=lambda t_:(np.cross(V[t_[:,1]]-V[t_[:,0]],V[t_[:,2]]-V[t_[:,0]])*N[t_].mean(1)).sum(1);sg=np.sign(np.median(np.sign(way(t))));f=np.sign(way(tr))!=sg;tr[f]=tr[f][:,[0,2,1]]
        t2=np.r_[t[~drop],tr];c=len(p);put=dict(pos=V.astype('<f4'),nor=np.r_[A['nor'],np.c_[np.round(nn*127),np.zeros(c)].astype('i1')],si=np.r_[A['si'],np.tile(A['si'][like],(c,1))],sw=np.r_[A['sw'],np.tile(A['sw'][like],(c,1))])
        for a,v in put.items():new[id(m),a]=v.tobytes()
        new[id(m['ch'][0]),'o']=np.r_[U,np.concatenate(add['uv'])].astype('<f4').tobytes();m['n']=len(V);m['i']=int(t2.size);m['big']=len(V)>65535;new[id(m),'idx']=t2.astype('<u4' if m['big'] else '<u2').tobytes();print('guard',m['name'],'old triangles out',int(drop.sum()),'new',len(tr),'studs found',len(parts['studs']))
    h['mended']=1;write('guard',h,d,new)
def priest():
    """he wears an undershirt: below a round neckline the bare skin of his picture becomes dark linen"""
    h,d=read('priest');F=R+'Textures/hero_priest_c.png';G=R+'Textures/hero_priest_n.png';C=np.asarray(Image.open(F)).copy();B=np.asarray(Image.open(G)).copy();S=C.shape[0]
    done=0
    for m in h['meshes']:
        if m['name'] not in('near','face'):continue
        A,t=load(h,d,m);P=A['pos'].astype(float);U=A['uv'].astype(float);t=t[(U[t,2]<.05).all(1)&(P[t,1].min(1)<1.50)&(P[t,1].max(1)>1.15)&(abs(P[t,0]).max(1)<.24)]
        for a in t:
            x,y=U[a,0]*S,(1-U[a,1])*S;X,Y=np.meshgrid(np.arange(max(int(x.min())-3,0),min(int(x.max())+4,S)),np.arange(max(int(y.min())-3,0),min(int(y.max())+4,S)));D=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
            if abs(D)<1e-9 or X.size==0:continue
            w1=((X+.5-x[0])*(y[2]-y[0])-(x[2]-x[0])*(Y+.5-y[0]))/D;w2=((x[1]-x[0])*(Y+.5-y[0])-(X+.5-x[0])*(y[1]-y[0]))/D;w0=1-w1-w2;e=.12;g=(w0>=-e)&(w1>=-e)&(w2>=-e);p=w0[g][:,None]*P[a[0]]+w1[g][:,None]*P[a[1]]+w2[g][:,None]*P[a[2]]
            line=LINE(p);s=p[:,1]<line;hem=s&(p[:,1]>line-.005);yy,xx=Y[g][s],X[g][s];wv=8*np.sin(p[s]@[2600,0,1500])*np.sin(p[s,1]*2600);col=np.array([74,60,46])+wv[:,None]-18*(abs(p[s,1]-line[s]+.0055)<.0012)[:,None]
            C[yy,xx,:3]=np.clip(col,0,255);B[yy,xx]=[128,128,0,215];done+=len(yy)
    Image.fromarray(C).save(F,optimize=True);Image.fromarray(B).save(G,optimize=True);print('priest: spots painted',done)
LINE=lambda p:1.452-.016*np.clip((p[:,2]-.02)/.08,0,1)+.05*np.clip((np.hypot(p[:,0],p[:,2]-.01)-.068)/.03,0,1)   # round the neck, higher out on the shoulder
def lay(A,t,S):
    """where on the body each spot of the picture lies"""
    P=A['pos'].astype(float);U=A['uv'].astype(float);pos=np.zeros((S,S,3));ok=np.zeros((S,S),bool)
    for a in t:
        x,y=U[a,0]*S,(1-U[a,1])*S;X,Y=np.meshgrid(np.arange(max(int(x.min())-1,0),min(int(x.max())+2,S)),np.arange(max(int(y.min())-1,0),min(int(y.max())+2,S)));D=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
        if abs(D)<1e-9 or X.size==0:continue
        w1=((X+.5-x[0])*(y[2]-y[0])-(x[2]-x[0])*(Y+.5-y[0]))/D;w2=((x[1]-x[0])*(Y+.5-y[0])-(X+.5-x[0])*(y[1]-y[0]))/D;w0=1-w1-w2;g=(w0>=-.03)&(w1>=-.03)&(w2>=-.03);pos[Y[g],X[g]]=w0[g][:,None]*P[a[0]]+w1[g][:,None]*P[a[1]]+w2[g][:,None]*P[a[2]];ok[Y[g],X[g]]=True
    return pos,ok
def gaffer():
    """brown skin colour had run into his grey beard in places"""
    h,d=read('gaffer');F=R+'Textures/hero_gaffer_c.png';C=np.asarray(Image.open(F)).astype(float)/255;m=[q for q in h['meshes'] if q['name']=='face'][0];A,t=load(h,d,m);z=np.floor(A['uv'][:,2]+.01);pos,ok=lay(A,t[(z[t]==3).all(1)],C.shape[0]);c=C[ok];l=c[:,:3]@[.3,.6,.1];mid=np.median(c,0);warm=(c[:,0]-c[:,2])-(mid[0]-mid[2]);k=np.clip(np.maximum((.49-l)/.05,(warm-.03)/.05),0,1)[:,None];fine=(l-l.mean())[:,None]*.25
    c[:,:3]=c[:,:3]*(1-k)+(mid[:3]+np.clip(fine,-.03,.03))*k;c[:,3]=np.maximum(c[:,3],.34);C[ok]=c;Image.fromarray(np.round(np.clip(C,0,1)*255).astype(np.uint8)).save(F,optimize=True);print('gaffer: spots made grey',int((k>.5).sum()),'of',len(c))
def granny():
    """the crease beside her mouth was painted nearly brown"""
    from scipy.spatial import cKDTree as KT
    h,d=read('granny');F=R+'Textures/hero_granny_c.png';C=np.asarray(Image.open(F)).astype(float)/255;m=[q for q in h['meshes'] if q['name']=='face'][0];A,t=load(h,d,m);U=A['uv'];P=A['pos'];lip=P[abs(U[:,2]-.48)<.005];y0=lip[:,1].mean();pos,ok=lay(A,t[(U[t,2]<.05).all(1)],C.shape[0]);p=pos[ok];c=C[ok];x=abs(p[:,0]);w=np.clip((x-.021)/.006,0,1)*np.clip((.052-x)/.008,0,1)*np.clip((.030-abs(p[:,1]-y0+.004))/.010,0,1)*(p[:,2]>lip[:,2].min()-.04)
    i=np.nonzero(w>0)[0];s=i if len(i)<200000 else i[::3];tr=KT(p[s]);dd,j=tr.query(p[i],400);soft=np.percentile(c[s][j[:,::8]],70,axis=1);f=w[i][:,None]*.85;new=np.maximum(c[i],soft-.02);c[i]=c[i]*(1-f)+new*f;C[ok]=c;Image.fromarray(np.round(np.clip(C,0,1)*255).astype(np.uint8)).save(F,optimize=True);print('granny: spots',len(i),'mouth at',round(float(y0),3))
if __name__=='__main__':
    for k in sys.argv[1:] or('guard','priest','gaffer','granny'):dict(guard=guard,priest=priest,gaffer=gaffer,granny=granny)[k]()
