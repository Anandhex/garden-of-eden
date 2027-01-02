"""where the robin's fine head meets his coarser body the two shells crossed each other, which showed from close by as an edge with flecks at the throat and above the eye. Here the rim of the head is laid onto the body, with the body's light and the body's bones, and the body below the head is tucked under it.
usage: python3 robinjoin.py   after gameb.py robin (a robin that was joined before is left alone)"""
import gzip,json,os
import numpy as np
from scipy.spatial import cKDTree as KT
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
H=os.path.dirname(os.path.abspath(__file__))+'/';F=os.environ.get('EDEN_UNITY',H+'../..')+'/Assets/Eden/Resources/Eden/Models/beast_robin.bytes'
b=gzip.open(F).read();n=int.from_bytes(b[4:8],'little');h=json.loads(b[8:8+n]);d=bytearray(b[8+n:])
if h.get('joined'):raise SystemExit('the robin was joined before')
unit=lambda a:a/(np.linalg.norm(a,axis=-1,keepdims=True)+1e-12);ss=lambda a,c,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(c-a),0,1))
M=[m for m in h['meshes'] if m['name'] in('body','face')];G=lambda m,t,c,o:np.frombuffer(bytes(d),t,m['n']*c,o).reshape(-1,c)
P=np.concatenate([G(m,'<f4',3,m['pos']) for m in M]).astype(float);N=np.concatenate([G(m,'i1',4,m['nor'])[:,:3] for m in M]).astype(float)/127;si=np.concatenate([G(m,'u1',4,m['si']) for m in M]);sw=np.concatenate([G(m,'u1',4,m['sw']) for m in M]).astype(float);nb=int(si.max())+1
T=np.concatenate([np.frombuffer(bytes(d),'<u4' if m['big'] else '<u2',m['i'],m['idx']).reshape(-1,3).astype(int)+(M[0]['n'] if i else 0) for i,m in enumerate(M)])
W=np.zeros((len(P),nb));np.add.at(W,(np.repeat(np.arange(len(P)),4),si.ravel()),sw.ravel()/255)
_,first,w=np.unique((P*2e5).round().astype(int),axis=0,return_index=True,return_inverse=True);w=w.ravel();V=P[first].copy();K=len(V);VN=np.zeros((K,3));np.add.at(VN,w,N);VN=unit(VN);VW=W[first];t=w[T];VA=V.copy()
k,l=connected_components(coo_matrix((np.ones(len(t)*2),(np.r_[t[:,0],t[:,1]],np.r_[t[:,1],t[:,2]])),shape=(K,K)),directed=False);c=l[t[:,0]];o=np.argsort(-np.bincount(c,minlength=k));body=t[c==o[0]];head=t[c==o[1]];print('triangles: body',len(body),'head',len(head));assert V[head].mean((0,1))[1]>.45
def on(p,t,m=24):
    """the nearest spot of a surface: which triangle and how much of each corner"""
    tr=KT(V[t].mean(1));_,j=tr.query(p,m);a,b_,c_=(V[t[j][...,i]] for i in(0,1,2));e0,e1=b_-a,c_-a;v=p[:,None]-a;A=(e0*e0).sum(-1);B=(e0*e1).sum(-1);C=(e1*e1).sum(-1);D=(e0*v).sum(-1);E=(e1*v).sum(-1);q=A*C-B*B+1e-20
    s=(C*D-B*E)/q;u=(A*E-B*D)/q;best=np.full(s.shape,9.);bc=np.zeros(s.shape+(3,))
    def go(s,u,ok):
        r=np.linalg.norm(a+e0*s[...,None]+e1*u[...,None]-p[:,None],axis=-1);y=ok&(r<best);best[y]=r[y];bc[y]=np.stack([1-s-u,s,u],-1)[y]
    go(s,u,(s>=0)&(u>=0)&(s+u<=1));z=np.zeros_like(s);al=np.ones_like(s,bool);go(np.clip(D/(A+1e-20),0,1),z,al);go(z,np.clip(E/(C+1e-20),0,1),al);f=b_-c_;g=np.clip(((p[:,None]-c_)*f).sum(-1)/((f*f).sum(-1)+1e-20),0,1);go(g,1-g,al)
    i=best.argmin(1);r=np.arange(len(p));return t[j[r,i]],bc[r,i],best[r,i]
at=lambda A_,ix,bc:(A_[ix]*bc[...,None]).sum(1)
def rim(t):
    E=np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1);u,c=np.unique(E,axis=0,return_counts=True);return u[c==1]
def away(p,E):
    best=np.full(len(p),9.)
    for a,b_ in zip(V[E[:,0]],V[E[:,1]]):
        u=b_-a;s=np.clip(((p-a)@u)/(u@u+1e-20),0,1);best=np.minimum(best,np.linalg.norm(p-a-s[:,None]*u,axis=1))
    return best
HR=rim(head);HR=HR[(VN[HR].mean(1)@np.array([0,0,1.])<2)];lo=connected_components(coo_matrix((np.ones(len(HR)),HR.T),shape=(K,K)),directed=False)[1];big=np.bincount(lo[HR[:,0]]).argmax();HR=HR[lo[HR[:,0]]==big];print('rim of the head',len(HR),'edges')   # the long rim, not the hole round an eye or the bill
hv=np.unique(head);bv=np.unique(body);rh=away(V[hv],HR)
# the body under the head: inward, until it lies clear of it; none at the rim itself, where the two meet
bv=bv[V[bv][:,1]>.38];ix,bc,dd=on(V[bv],head);rb=away(at(V,ix,bc),HR);nn=unit(at(VN,ix,bc));up=((V[bv]-at(V,ix,bc))*nn).sum(1);deep=.006*ss(.004,.014,rb);mv=np.where((dd<.02)&(rb>.004)&(up>-deep),up+deep,0);print('body points tucked in',int((mv>0).sum()),'by at most',mv.max().round(4))
V[bv]-=nn*mv[:,None]
kb=(ss(.003,.012,rb)*(dd<.03))[:,None];VW[bv]=VW[bv]*(1-kb)+at(VW,ix,bc)*kb;wb=np.zeros(K,bool);wb[bv[kb[:,0]>0]]=True   # and it follows the head's bones, or it comes through when he bends his neck
# the head's rim: onto the body
near=rh<.016;q=hv[near];k_=1-ss(.0015,.016,rh[near]);ix,bc,dd=on(V[q],body);g=at(V,ix,bc);bn=unit(at(VN,ix,bc));go_=(g+bn*.00025-V[q]);L=np.linalg.norm(go_,axis=1);k_=k_*(1-ss(.010,.018,L));V[q]+=go_*k_[:,None];VN[q]=unit(VN[q]*(1-k_[:,None])+bn*k_[:,None]);VW[q]=VW[q]*(1-k_[:,None])+at(VW,ix,bc)*k_[:,None];print('rim points laid on',len(q),'moved at most',np.linalg.norm(V[q]-VA[q],axis=1).max().round(4),'left out',int((L>.018).sum()))
ch=np.linalg.norm(V-VA,axis=1)>1e-6;ch[q]=True;ch=ch[w];P[ch]=V[w][ch];top=np.argsort(-VW[w],1)[:,:4];tw=np.take_along_axis(VW[w],top,1);tw/=tw.sum(1,keepdims=True);tb=np.round(tw*255).astype(int);tb[:,0]+=255-tb.sum(1);isq=np.zeros(K,bool);isq[q]=True;isq=isq[w];isw=isq|wb[w];s0=0
N4=np.round(unit(VN[w])*127).astype(np.int8)
for m in M:
    r=np.arange(m['n'])+s0;s0+=m['n'];a=G(m,'<f4',3,m['pos']).copy();a[ch[r]]=P[r][ch[r]];d[m['pos']:m['pos']+a.nbytes]=a.tobytes()
    a=G(m,'i1',4,m['nor']).copy();y=isq[r];a[y,:3]=N4[r][y];d[m['nor']:m['nor']+a.nbytes]=a.tobytes()
    y=isw[r]
    for key,z in(('si',top),('sw',tb)):a=G(m,'u1',4,m[key]).copy();a[y]=z[r][y].astype(np.uint8);d[m[key]:m[key]+a.nbytes]=a.tobytes()
# holes of a few triangles, left where the thinning took too much: each gets a patch, with the picture of a whole spot of feathers close by
E=np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1);dirs=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]);_,inv,cnt=np.unique(E,axis=0,return_inverse=True,return_counts=True);open_=dirs[cnt[inv.ravel()]==1];open_=open_[V[open_].mean(1)[:,1]>.40]
U=np.concatenate([G(m,'<f4',3,m['ch'][0]['o']) for m in M]).astype(float);hid=(U[T,2]>5.5).all(1);open_=open_[np.isin(open_,t[hid]).all(1)];nxt={};[nxt.setdefault(a,[]).append(b_) for a,b_ in open_];from PIL import Image;CP=np.asarray(Image.open(os.path.dirname(F)+'/../Textures/beast_robin_c.png').convert('RGB')).astype(float)/255;S=CP.shape[0]
tc=P[T].mean(1);uvt=KT(U[:,:2]);tone=lambda uv:CP[np.clip(((1-uv[...,1])*S).astype(int),0,S-1),np.clip((uv[...,0]*S).astype(int),0,S-1)];seen=set();add=dict(P=[],N=[],U=[],W=[],T=[]);base=M[0]['n']
def spot(p,cen,wide,want):
    """a place close by where the picture is whole: these points laid out on it as they lie on the bird"""
    best=None;fr=np.nonzero(good_&(np.linalg.norm(tc-cen,axis=1)<.06)&(np.linalg.norm(tc-cen,axis=1)>wide*1.3))[0];fr=fr[np.argsort(np.linalg.norm(tc[fr]-cen,axis=1))]
    for j in fr[:900]:
        x0,x1,x2=P[T[j]];e0,e1=x1-x0,x2-x0;q=p-cen+tc[j]-x0;A=e0@e0;B=e0@e1;C_=e1@e1;den=A*C_-B*B
        if den<1e-18:continue
        D=q@e0;E_=q@e1;s=(C_*D-B*E_)/den;u_=(A*E_-B*D)/den;u0,u1,u2=U[T[j],:2];uv=u0+s[:,None]*(u1-u0)+u_[:,None]*(u2-u0);dd,i=uvt.query(uv);off=np.linalg.norm(P[i]-(p-cen+tc[j]),axis=1).max();cost=np.abs(tone(uv)-want).sum(1).max()+off*40
        if off<.010 and (best is None or cost<best[0]):best=(cost,uv,off)
    return best
# triangles of the skin beside the bill whose picture was painted over by the bill's, and crumbs of a few triangles
bc9=np.array([(a,b_,8-a-b_) for a in range(9) for b_ in range(9-a)])/8;tt=tone(np.einsum('kc,tcd->tkd',bc9,U[T,:2]));lum=tt.max(2).min(1);_,isle=connected_components(coo_matrix((np.ones(len(T)*2),(np.r_[T[:,0],T[:,1]],np.r_[T[:,1],T[:,2]])),shape=(len(P),)*2),directed=False);isle=isle[T[:,0]];few=np.bincount(isle)[isle]<=19
zone=hid&(tc[:,1]>.42)&(tc[:,1]<.495)&(tc[:,2]>.10)&(tc[:,2]<.213)&(tc[:,2]<.19+abs(tc[:,0]));bad=zone&((lum<.34)|few);good_=hid&~bad&~few&(lum>.36);print('triangles with the wrong paint',int((zone&(lum<.34)).sum()),'in crumbs',int((zone&few).sum()))
bt=np.nonzero(bad)[0];_,g=connected_components(coo_matrix((np.ones(len(bt)*2),(np.r_[t[bt,0],t[bt,1]],np.r_[t[bt,1],t[bt,2]])),shape=(K,K)),directed=False);g=g[t[bt,0]];gone=np.zeros(len(T),bool)
for x in np.unique(g):
    q=bt[g==x];vs,iv=np.unique(t[q],return_inverse=True);p=V[vs];cen=p.mean(0);wide=np.linalg.norm(p-cen,axis=1).max();nb_=np.isin(t,vs).any(1)&good_;want=np.median(tt[nb_].reshape(-1,3),0) if nb_.any() else np.array([.6,.33,.14]);z=spot(p,cen,wide,want)
    if z is None:print('no spot for',len(q),'triangles at',cen.round(3));continue
    add['T'].append(iv.reshape(-1,3)+base+sum(len(y) for y in add['P']));add['P'].append(p);add['N'].append(VN[vs]);add['U'].append(np.c_[z[1],np.full(len(vs),6.)]);add['W'].append(VW[vs]);gone[q]=True;print('new paint for',len(q),'at',cen.round(3),'off by',round(z[0],2))
for a0 in list(nxt):
    if a0 in seen or len(nxt[a0])!=1:continue
    L=[a0]
    while len(L)<26:
        z=nxt.get(L[-1],[]);z=z[0] if len(z)==1 else None
        if z is None or z==a0:break
        L.append(z)
    if z!=a0 or not 3<=len(L)<=24:continue
    seen|=set(L);L=L[::-1];p=V[L];cen=p.mean(0);wide=np.linalg.norm(p-cen,axis=1).max()
    if wide>.013:continue
    p=np.r_[p,[cen]];nr_=np.r_[VN[L],[unit(VN[L].mean(0))]];ww=np.r_[VW[L],[VW[L].mean(0)]];want=np.median(np.concatenate([tone(U[np.isin(w,L)][:,:2])]),0);best=spot(p,cen,wide,want)
    if best is None:print('no spot for a hole at',cen.round(3));continue
    n0=base+sum(len(x) for x in add['P']);r=len(L);add['P'].append(p);add['N'].append(nr_);add['U'].append(np.c_[best[1],np.full(r+1,6.)]);add['W'].append(ww);add['T'].append(np.array([[n0+r,n0+i,n0+(i+1)%r] for i in range(r)]));print('hole closed at',cen.round(3),'of',r,'points, paint off by',round(best[0],2))
from mend import write
m=M[0];new={};c_=lambda o:np.concatenate(add[o]);AW=c_('W');top=np.argsort(-AW,1)[:,:4];tw=np.take_along_axis(AW,top,1);tw/=tw.sum(1,keepdims=True);tb=np.round(tw*255).astype(int);tb[:,0]+=255-tb.sum(1)
kf=~gone;ti=np.r_[T[:m['i']//3][kf[:m['i']//3]],c_('T')];n1=m['n'];k1=len(c_('P'));assert len(m['ch'])==1 and n1+k1<65536
for key,a,z in(('pos',G(m,'<f4',3,m['pos']),c_('P').astype('<f4')),('nor',G(m,'i1',4,m['nor']),np.c_[np.round(unit(c_('N'))*127),np.zeros(k1)].astype(np.int8)),('si',G(m,'u1',4,m['si']),top.astype(np.uint8)),('sw',G(m,'u1',4,m['sw']),tb.astype(np.uint8))):new[id(m),key]=np.r_[a,z].tobytes()
new[id(m['ch'][0]),'o']=np.r_[G(m,'<f4',3,m['ch'][0]['o']),c_('U').astype('<f4')].tobytes();new[id(m),'idx']=ti.astype('<u2').tobytes();r_=M[1];f0=m['i']//3;t1=(T[f0:][kf[f0:]]-n1);new[id(r_),'idx']=t1.astype('<u2').tobytes();r_['i']=int(t1.size);m['n']=n1+k1;m['i']=int(ti.size);h['joined']=1
write('',h,bytes(d),new,F)
