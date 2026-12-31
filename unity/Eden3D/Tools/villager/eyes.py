"""Eyes of the finished people: finds where the lids really end on the eyeball, grows the lashes there, and says how each point goes in a blink.
It works on person_*.bytes as game3.py leaves them (game3.py calls it), so it can also be run by itself:  python3 eyes.py folder_of_models man woman ..."""
import gzip,json,sys,os,math
import numpy as np
def smooth(a,n=3):
    for _ in range(n):b=a.copy();b[1:-1]=(a[:-2]+2*a[1:-1]+a[2:])/4;a=b
    return a
def ss(a,b,x):t=np.clip((np.asarray(x,float)-a)/(b-a),0,1);return t*t*(3-2*t)
def ball(E):
    s=np.linalg.lstsq(np.c_[2*E,np.ones(len(E))],(E**2).sum(1),rcond=None)[0];return s[:3],float(np.sqrt(s[3]+s[:3]@s[:3]))
def polar(p,c,sd):
    q=(p-c)*[sd,1,1];r=np.linalg.norm(q,axis=1)+1e-12;return np.arctan2(q[:,0],q[:,2]),np.arcsin(np.clip(q[:,1]/r,-1,1)),r
def at(c,sd,az,el,r):return c+np.stack([sd*r*np.cos(el)*np.sin(az),r*np.sin(el),r*np.cos(el)*np.cos(az)],-1)
def edges(tri,c,R,sd):
    """the opening between the lids: for a row of directions across, how far up and down the ball can be seen past the skin"""
    A=np.arange(-1.3,1.45,.03);E=np.arange(-.9,1.1,.0125);a,e=np.meshgrid(A,E,indexing='ij');d=at(np.zeros(3),sd,a.ravel(),e.ravel(),1.);seen=np.ones(len(d),bool)
    a0=tri[:,0]-c;e1=tri[:,1]-tri[:,0];e2=tri[:,2]-tri[:,0]
    for k in range(0,len(d),2000):   # from the middle of the ball outward: skin in front of its surface covers it
        D=d[k:k+2000,None];h=np.cross(D,e2[None]);det=(h*e1[None]).sum(2);det=np.where(abs(det)<1e-14,1e-14,det);s=-a0[None];u=(s*h).sum(2)/det;q=np.cross(s,e1[None]);v=(D*q).sum(2)/det;t=(e2[None]*q).sum(2)/det
        seen[k:k+2000]=~((u>=-1e-4)&(v>=-1e-4)&(u+v<=1.0001)&(t>R*.97)&(t<R*1.9)).any(1)
    seen=seen.reshape(a.shape);out=[]
    mid=int(abs(A-.05).argmin());g=np.nonzero(seen[mid])[0]
    if not len(g):return None
    start=g[abs(E[g]-.0).argmin()]
    for way in(1,-1):   # from the middle to each corner, so nothing beyond the corners is taken for the eye
        i=mid if way>0 else mid-1;at_=start
        while 0<=i<len(A):
            g=np.nonzero(seen[i])[0]
            if not len(g):break
            j=g[abs(g-at_).argmin()]
            if abs(j-at_)>12:break
            lo=hi=j
            while hi+1<len(E) and seen[i][hi+1]:hi+=1
            while lo>0 and seen[i][lo-1]:lo-=1
            if hi-lo<4 or hi==len(E)-1 or lo==0:break
            out.append((A[i],E[hi],E[lo]));at_=(hi+lo)//2;i+=way
    o=np.array(sorted(out));return o[:,0],smooth(o[:,1]),smooth(o[:,2])
def eyes(path,say=print):
    b=gzip.decompress(open(path,'rb').read());n=int.from_bytes(b[4:8],'little');h=json.loads(b[8:8+n]);data=bytearray(b[8+n:]);m=[m for m in h['meshes'] if m['name']=='face'][0];N=m['n'];ch={c['k']:c for c in m['ch']}
    if len(b)<8 or 'blink' not in ch:return False
    def g(o,c=3,t='<f4'):return np.frombuffer(bytes(data[o:o+N*c*np.dtype(t).itemsize]),t).reshape(-1,c)
    P=g(m['pos']).astype(float);no=g(m['nor'],4,'i1');C={k:g(q['o'],q['c']).copy() for k,q in ch.items()};si=g(m['si'],4,'u1');sw=g(m['sw'],4,'u1');T=np.frombuffer(bytes(data[m['idx']:m['idx']+m['i']*(4 if m['big'] else 2)]),'<u4' if m['big'] else '<u2').reshape(-1,3).astype(int);pt=(C['uv'][:,2]+.5).astype(int)
    # the brows stay; the old lashes go: they are the hairs that begin beside the ball
    par=np.arange(N)
    def root(i):
        while par[i]!=i:par[i]=par[par[i]];i=par[i]
        return i
    _,inv=np.unique(P.round(5),axis=0,return_inverse=True);first={}
    for i in np.nonzero(pt==5)[0]:
        q=inv.ravel()[i]
        if q in first:par[root(i)]=root(first[q])
        else:first[q]=i
    five=T[(pt[T]==5).all(1)]
    for t in five:par[root(t[0])]=root(t[1]);par[root(t[1])]=root(t[2])
    five=np.nonzero(pt==5)[0];rt=np.array([root(i) for i in five]);gone=np.zeros(N,bool);bl=np.zeros((N,3));new=[];rep=[];B=[]
    female=h.get('sex','')[:1] in('f','w');dyer=path.endswith('hero_dyer.bytes')   # hers are the approved ones: many, fine and short
    for sd in(1,-1):
        c,R=ball(P[(pt==4)&(P[:,0]*sd>0)]);sk=T[(pt[T]==0).all(1)];cen=P[sk].mean(1);sk=sk[(np.linalg.norm(cen-c,axis=1)<R*3)&(cen[:,2]>c[2]-R*.3)];ed=edges(P[sk],c,R,sd)
        if ed is None or len(ed[0])<20:say(path,'no opening found');return False
        a,up,lo=ed;B.append((c,R,up.max(),lo.min(),a[0],a[-1]))
        for q in np.unique(rt):
            k=five[rt==q];p=P[k]
            if p[:,0].mean()*sd>0 and np.linalg.norm(p-c,axis=1).min()<R*1.35 and p[:,1].min()<c[1]+R*1.12:gone[k]=True;rep.append(k[0])
        # blink: the skin over the ball slides down it, all of the way at the edge and less and less up to the fold under the brow
        az,el,r=polar(P,c,sd);wide=ss(a[0]-.16,a[0]+.02,az)*(1-ss(a[-1]-.02,a[-1]+.16,az));u=np.interp(az,a,up);l=np.interp(az,a,lo);gap=np.maximum(u-l,0)
        near=(pt==0)&(P[:,2]>c[2])&(P[:,0]*sd>0)&(r<R*1.8)
        fall=(1-ss(.03,.62,el-u))*(1-ss(1.35,1.75,r/R))*ss(-.24,-.08,el-u)*wide*near;e2=el-fall*gap*1.0
        go=fall>1e-3;bl[go]=(at(c,sd,az,e2,r+ss(0,.5,fall)*(np.maximum(r,R*1.045)-r))-P)[go]
        rise=ss(-.22,-.05,l+.0-el)*(1-ss(.05,.45,l-el))*(1-ss(1.35,1.75,r/R))*wide*near*(~go);bl[rise>0]+=((at(c,sd,az,el+rise*gap*.05,r)-P)*(rise>0)[:,None])[rise>0]
        # lashes: fine curved hairs from the edge, longer to the outer corner
        rs=np.random.RandomState(5)
        for ea,sg,cnt,ln in((up,1,110,.36),(lo,-1,50,.17)) if dyer else ((up,1,70,.56 if female else .43),(lo,-1,34,.24)):
            for i in range(cnt):
                q=(i+rs.rand())/cnt;aa=a[0]+(a[-1]-a[0])*(.05+.93*q);ee=np.interp(aa,a,ea);t=np.linspace(0,1,5);L=ln*rs.uniform(.7,1.1)*(.55+.45*math.sin(math.pi*min(1,q*.8+.15)))
                rr=R*(1.02+L*.80*np.sin(t*1.5));qe=ee+sg*(.01+(.10*t+.55*t*t)*L);qa=aa+(q-.45)*.42*t*L;mid=at(c,sd,qa,qe,rr);w=R*(.0125 if sg>0 else .008)*(.62 if dyer else 1)*(1-t)**.7;side=np.array([sd*math.cos(aa),0,-math.sin(aa)])
                p=np.concatenate([mid-side*w[:,None],mid[:-1]+side*w[:-1,None]]);nn=(p-c)/np.linalg.norm(p-c,axis=1)[:,None];d=np.zeros_like(p)
                if sg>0:
                    z,y,x=polar(p,c,sd);d=at(c,sd,z,y-(ee-np.interp(aa,a,lo))*1.0,x+R*.035)-p
                f=[(j,j+1,5+j) for j in range(4)]+[(5+j,j+1,6+j) for j in range(3)];new.append((p,nn,d,f))
    if not rep:say(path,'no lashes to take over');return False
    # put together again: what stays, then the lashes, on the bone of an old one; 5.3 tells the shader that a hair is a lash, which is dark whatever the hair
    keep=np.nonzero(~gone)[0];to=np.full(N,-1);to[keep]=np.arange(len(keep));T2=T[(~gone[T]).all(1)];lab=rep[len(rep)//2];K=len(keep);n5=sum(len(q[0]) for q in new)
    P2=np.concatenate([P[keep]]+[q[0] for q in new]);nn=np.concatenate([no[keep]]+[np.c_[np.round(q[1]*127),np.zeros(len(q[1]))].astype(np.int8) for q in new]);F=[to[T2]];k=K
    for q in new:F.append(np.array(q[3])+k);k+=len(q[0])
    F=np.concatenate(F);old={k_:np.concatenate([C[k_][keep],np.repeat(C[k_][[lab]]*(k_=='uv'),n5,0)]) for k_ in C};old['uv'][K:,2]=5.3;old['blink']=np.concatenate([bl[keep]]+[q[2] for q in new]);n2=len(P2)
    for o,z in [(m['pos'],N*12),(m['nor'],N*4),(m['si'],N*4),(m['sw'],N*4),(m['idx'],m['i']*(4 if m['big'] else 2))]+[(q['o'],N*4*q['c']) for q in m['ch']]:data[o:o+z]=bytes(z)   # the old ones are emptied, which packs to nothing
    def add(a_):
        at_=len(data);data.extend(a_.tobytes());data.extend(b'\0'*(-len(data)%4));return at_
    m.update(n=n2,i=int(F.size),big=n2>65535,pos=add(P2.astype('<f4')),nor=add(nn));
    for q in m['ch']:q['o']=add(old[q['k']].astype('<f4'))
    m['si']=add(np.concatenate([si[keep],np.repeat(si[[lab]],n5,0)]));m['sw']=add(np.concatenate([sw[keep],np.repeat(sw[[lab]],n5,0)]));m['idx']=add(F.astype('<u4' if m['big'] else '<u2').ravel())
    j=json.dumps(h,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(path,'wb').write(gzip.compress(b[:4]+len(j).to_bytes(4,'little')+j+bytes(data),9,mtime=0))
    say(os.path.basename(path),'opening up',[round(float(q[2]),2) for q in B],'down',[round(float(q[3]),2) for q in B],'across',[(round(float(q[4]),2),round(float(q[5]),2)) for q in B],'lash points',int(gone.sum()),'to',n5,'moving',int((np.linalg.norm(bl,axis=1)>1e-4).sum()));return True
if __name__=='__main__':
    for w in sys.argv[2:]:eyes(os.path.join(sys.argv[1],'person_hero_%s.bytes'%w))
