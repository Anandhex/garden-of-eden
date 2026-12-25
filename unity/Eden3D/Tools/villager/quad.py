"""what four-legged animals share: bones, feet, and putting on hair"""
import time;t0=time.time()
from beast import *
def say(*a):print('>>',round(time.time()-t0,1),*a,flush=True)
def side(L):return [q for n,p,(x,y,z) in L for q in((n+'L',p.replace('*','L'),(-x,y,z)),(n+'R',p.replace('*','R'),(x,y,z)))]
def bones(name,hips,spine,chest,f,h,neck0,neck1,head,jaw,ear,tail,pre=None,hpre=None):
    """f, h: three places each down a front and a hind leg; tail: its places"""
    return Beast(name,[('root','',(0,0,0)),('hips','root',hips),('spine','hips',spine),('chest','spine',chest)]+side([('f0','chest',f[0]),('f1','f0*',f[1]),('f2','f1*',f[2]),('h0','hips',h[0]),('h1','h0*',h[1]),('h2','h1*',h[2])])+[('neck0','chest',neck0),('neck1','neck0',neck1),('head','neck1',head),('jaw','head',jaw)]+side([('ear','head',ear)])+[(f'tail{i}','hips' if i==0 else f'tail{i-1}',tuple(p)) for i,p in enumerate(tail)],pre,hpre)
def tailtube(B,tl,r0,r1,k=.03,tag='coat'):
    n=len(tl);B.tube([(*p,r0+(r1-r0)*i/(n-1),r0+(r1-r0)*i/(n-1)) for i,p in enumerate(tl)],[(i/n,f'tail{i}') for i in range(n)],k,tag,14)
def paw(B,x0,z,b,s=1.,claw=1.):
    B.ball((x0,.036*s,z-.012*s),(.037*s,.031*s,.046*s),b,.02*s,'paw')
    for dx,dz in((-.027,.022),(-.0095,.040),(.0095,.040),(.027,.022)):
        B.ball((x0+dx*s,.0245*s,z+dz*s),(.0125*s,.0225*s,.024*s),b,.007*s,'paw',(8,0,0))
        if claw:B.tube([(x0+dx*1.03*s,.024*s,z+(dz+.018)*s,.0050*s,.0060*s),(x0+dx*1.06*s,.012*s,z+(dz+.018+.018*claw)*s,.0015*s,.002*s)],b,.002,'claw',5)
def cloven(B,x0,z,y,b,s=1.):
    """two toes in horn, and two small ones behind; y: where the horn begins"""
    for g in(-1,1):
        B.tube([(x0+g*.012*s,y+.012*s,z,.0145*s,.022*s),(x0+g*.0135*s,y*.5,z+.012*s,.0155*s,.028*s),(x0+g*.0145*s,.006*s,z+.020*s,.0165*s,.034*s)],b,.004*s,'hoof',8)
        B.tube([(x0+g*.014*s,y+.030*s,z-.022*s,.007*s,.008*s),(x0+g*.015*s,y+.010*s,z-.030*s,.006*s,.007*s)],b,.006*s,'hoof',5)
def frames(B,HF,eye=0):
    """after the skin is made: its points as seen on the head's own drawing, how much each belongs to the head, and how far it is from the lids"""
    v=B.v;N_=[b[0] for b in B.bones];hd=B.W[:,[N_.index(q) for q in('head','jaw','earL','earR') if q in N_]].sum(1);q=np.c_[abs(v[:,0]),v[:,1:]];h=B.Xi(HF,q);e=B.eyes[eye];lo,lr=B.lids(e,q);near=np.linalg.norm(q-e['c'],axis=1)<e['R']*1.9
    return h,hd,ss(.25,.85,hd)[:,None],q,lo,near
def flows(B,H,HH,h,w_,HS,sharp=3.2):
    F=towards(H,B.v,sharp);F=F*(1-w_)+towards(HH,h,sharp)*[HS,1,1,1]*w_;fl=F[:,1:4].copy();fl[:,0]*=np.where(B.v[:,0]<0,-1,1);return F[:,0],fl
def spot(p,c,r):return np.exp(-(((p-c)/r)**2).sum(1))
def coat(B,ln,fl,c,skin,ok,lng=.026,ds=70000,dl=34000,head=None,k=1.,short={},long_={}):
    """k: how big the animal's hair is against a wolf's"""
    B.length=ln;B.longf=lng;m=mat('skin',rough=.62,vc='Col',spec=.3);fm=mat('fur',rough=.72,vc='Col',spec=.18);B.body(m,skin);sh=ln<lng*1.3;a=dict(rad=.0015*k,lift=.07,clump=.25,n=6,seed=5,rootd=.18,tipl=.18,alone=.6);a.update(short)
    B.fur('fur_short',np.where(ok&sh,ds*np.where(head,1.6,1.) if head is not None else ds,0)/k**2,np.maximum(ln*1.5,.012*k),fl,c,fm,gap=np.clip(ln*.9,.008*k,.02*k),**a);say('short')
    if dl and (ln>lng).any():
        a=dict(rad=.0030*k,lift=.24,clump=.70,n=9,seed=7,rootd=.26,tipl=.30,sway=.30);a.update(long_);B.fur('fur_long',np.where(ok&(ln>lng),dl,0)/k**2,ln*1.15,fl,c,fm,gap=np.clip(ln*.36,.014*k,.036*k),**a);say('long')
    return fm
def look(B,k,z,far,head,hd=3.1,views=(0,1,2,3),smp=10,lens=120):
    studio(True,smp);sc.view_settings.exposure=.2
    for o in bpy.data.objects:
        if o.type=='LIGHT':o.data.energy*=2.6;o.data.size*=1.6
    N=[]
    for i in views:
        a,zz,d,l=((-50,z,far,85),(-90,z,far,85),(-160,z,far,85),(-32,head[1],hd,lens))[i];c=head[2] if i==3 else 0;turn(a);e=bpy.data.objects['TURN'];r=math.radians(a);e.location=(-math.sin(r)*c,math.cos(r)*c,0);n=f'b_{k}_{i}.png';shot(n,0,zz,d,l,760,640);N.append(n)
    tile(f'b_{k}.jpg',N,2)
