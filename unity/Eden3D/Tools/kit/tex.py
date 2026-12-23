# Textures for the kit, all made here by arithmetic: tileable colour + normal maps.
import numpy as np, os
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as N
T=os.path.join(os.path.dirname(os.path.abspath(__file__)),'tex'); R=np.random.default_rng(7); n=512
def noise(sx,sy=None,seed=0,n=n):
    sy=sy or sx; r=np.random.default_rng(seed).normal(size=(n,n)); a=N.gaussian_filter(r,(sy,sx),mode='wrap'); a-=a.min(); return a/a.max()
def fbm(s,seed=0): return (noise(s,seed=seed)*.5+noise(s/2.2,seed=seed+1)*.3+noise(s/5,seed=seed+2)*.2)
def rgb(h): return np.array([int(h[i:i+2],16) for i in (1,3,5)],float)
def mix(a,b,t): return a[None,None]*(1-t[...,None])+b[None,None]*t[...,None]
def save(name,c,h,k):
    Image.fromarray(np.clip(c,0,255).astype('uint8')).save(f'{T}/{name}.jpg',quality=86)
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k
    v=np.stack([-dx,dy,np.ones_like(h)],-1); v/=np.linalg.norm(v,axis=-1,keepdims=True)
    Image.fromarray(((v*.5+.5)*255).astype('uint8')).save(f'{T}/{name}_n.jpg',quality=88)
def S(a,lo,hi): t=np.clip((a-lo)/(hi-lo),0,1); return t*t*(3-2*t)
def cells(k,seed,jit=.75,asp=1):
    r=np.random.default_rng(seed); ky=int(k*asp); y,x=np.mgrid[0:n,0:n]/n; d1=np.full((n,n),9.);d2=d1.copy();ident=np.zeros((n,n))
    for j in range(ky):
        for i in range(k):
            px=(i+.5+(j%2)*.5+(r.random()-.5)*jit)/k; py=(j+.5+(r.random()-.5)*jit)/ky; v=r.random()
            dx=np.abs(x-px%1);dx=np.minimum(dx,1-dx)*k;dy=np.abs(y-py%1);dy=np.minimum(dy,1-dy)*ky;d=np.hypot(dx,dy)
            m=d<d1; d2=np.where(m,d1,np.minimum(d2,d)); ident=np.where(m,v,ident); d1=np.where(m,d,d1)
    return d1,d2,ident
# lime plaster: warm, blotched, trowel marks
f=fbm(40,1); g=noise(3,seed=5); save('plaster',mix(rgb('#cdbf9f'),rgb('#eee4cb'),S(f,.25,.7))+(g[...,None]-.5)*16,f*.6+g*.4,10)
# oak timber, grain along V
g=noise(2.2,60,seed=9); g2=noise(7,120,seed=10); h=g*.6+g2*.4; save('timber',mix(rgb('#33251a'),rgb('#7a5c3f'),S(h,.25,.75)),h,9)
# planks (V along)
y,x=np.mgrid[0:n,0:n]; b=(x//86)%6; pl=np.array([.2,.7,.4,.9,.05,.55])[b]; e=S(np.abs((x%86)-43)/43.,.93,1.); h=h*.5+pl*.15-e; save('planks',mix(rgb('#5a412b'),rgb('#9a7650'),np.clip(S(g,.2,.8)*.6+pl*.4,0,1))*(1-e[...,None]*.75),h,6)
# thatch: straw down V, laid in courses
s=noise(1.1,26,seed=21); s2=noise(1.6,14,seed=22); c=(y%128)/128.; c2=(c+noise(9,seed=23)*.25)%1; h=s*.5+s2*.3+c2*.35; save('thatch',mix(rgb('#5d4a2a'),rgb('#c9a965'),S(s*.6+s2*.4,.28,.72))*(.68+.36*c2[...,None]),h,11)
# shingles, staggered
k=64; row=y//k; xx=(x+(row%2)*(k//2)+ (row*37)%23)%n; idx=(xx//k+row*8); r=np.random.default_rng(3).random(100)[idx%100]; ex=S(np.abs(xx%k-k/2)/(k/2),.9,1); v=(y%k)/k; h=v*.6-ex*.7+g*.15+r*.15
save('shingle',mix(rgb('#6b4a35'),rgb('#a8795a'),np.clip(r*.7+S(g,.2,.8)*.3,0,1))*(.55+.45*v[...,None])*(1-ex[...,None]*.5),h,7)
save('tile',mix(rgb('#8a3f28'),rgb('#c8714a'),np.clip(r*.75+S(g,.2,.8)*.25,0,1))*(.55+.45*v[...,None])*(1-ex[...,None]*.5),h,7)
# rubble stone wall
d1,d2,i=cells(7,31,.55,1.5); gap=S(d2-d1,.04,.2); f=fbm(12,33); h=gap*.8+f*.35; save('stone',mix(rgb('#7f786b'),rgb('#b9b09b'),np.clip(i*.7+f*.4,0,1))*(.45+.55*gap[...,None]),h,9)
# cobbles
d1,d2,i=cells(11,41,.5); gap=S(d2-d1,.05,.3); dome=1-np.clip(d1,0,1)**2; h=gap*.5+dome*.6; save('cobble',mix(rgb('#6f6a60'),rgb('#a79f8d'),np.clip(i*.8+f*.3,0,1))*(.5+.5*gap[...,None]),h,9)
# earth, grass
f=fbm(30,51); g=noise(1.6,seed=52); p=S(noise(4,seed=53),.68,.8); h=f*.4+g*.3+p*.5; save('earth',mix(rgb('#7a6244'),rgb('#a98d66'),S(f,.25,.7))+(g[...,None]-.5)*30+p[...,None]*18,h,8)
f=fbm(36,61); g=noise(1.2,3.5,seed=62); save('grass',mix(rgb('#4c6a2c'),rgb('#86993f'),np.clip(S(f,.25,.72)*.65+S(g,.3,.7)*.35,0,1))*(.75+.4*g[...,None]),g+f*.3,9)
# bark
d1,d2,i=cells(9,71,.7,.35); gap=S(d2-d1,.03,.35); g=noise(3,30,seed=72); save('bark',mix(rgb('#3b3026'),rgb('#7d6b55'),np.clip(gap*.7+g*.35,0,1)),gap*.7+g*.4,11)
# woven cloth (grey; the colour is multiplied in)
w=(np.sin(x*2*np.pi/8)*np.sin(y*2*np.pi/8)); f=fbm(30,81); save('cloth',np.repeat((205+w*14+(f-.5)*50)[...,None],3,-1),w*.3+f*.4,2.2)
# leaf sprays, with alpha
def spray(name,cols,shape,cnt,seed):
    r=np.random.default_rng(seed); m=256; im=Image.new('RGBA',(m*2,m*2),(*[int(c) for c in rgb(cols[0])],0)); d=ImageDraw.Draw(im)
    pts=[(r.normal(m,m*.34),r.normal(m,m*.34)) for _ in range(cnt)]
    for q,(px,py) in enumerate(pts):
        t=q/cnt; a=np.arctan2(py-m,px-m)+r.normal(0,.7); L,W=shape; L*=r.uniform(.75,1.2); c=rgb(cols[0])*(1-t)+rgb(cols[1])*t; c=c*r.uniform(.85,1.15)
        u=np.linspace(0,np.pi*2,18); X=np.cos(u)*L; Y=np.sin(u)*W*(1-.35*np.cos(u)); ca,sa=np.cos(a),np.sin(a)
        P=[(px+X[i]*ca-Y[i]*sa,py+X[i]*sa+Y[i]*ca) for i in range(18)]
        if all(4<a_<2*m-4 and 4<b_<2*m-4 for a_,b_ in P):
            d.polygon(P,fill=(*[int(min(255,z)) for z in c],255)); d.line([P[9],P[0]],fill=(*[int(z*.8) for z in c],255),width=1)
    im=im.resize((256,256),Image.LANCZOS); arr=np.array(im); al=arr[...,3]>0
    base=rgb(cols[0]); arr[~al,:3]=base; Image.fromarray(arr).save(f'{T}/{name}.png',optimize=True)
spray('leaf_oak',['#33501f','#7d9a3e'],(26,13),260,1); spray('leaf_birch',['#4c6b25','#a9b955'],(17,10),300,2)
def needles():
    r=np.random.default_rng(4); im=Image.new('RGBA',(512,512),(38,60,40,0)); d=ImageDraw.Draw(im)
    for s in range(9):
        a=(s-4)*.27; L=430*(1-abs(s-4)*.07); 
        for t in np.linspace(.02,1,70):
            px=256+np.sin(a)*L*t; py=500-np.cos(a)*L*t
            for sg in(-1,1):
                b=a+sg*r.uniform(.6,1.0); l=34*(1.1-t*.6); c=rgb('#24402b')*(1-t)+rgb('#5f8450')*t; c*=r.uniform(.8,1.2); d.line([(px,py),(px+np.sin(b)*l,py-np.cos(b)*l)],fill=(*[int(v) for v in c],255),width=4)
    im.resize((256,256),Image.LANCZOS).save(f'{T}/leaf_fir.png',optimize=True)
needles()
def blades():
    r=np.random.default_rng(5); im=Image.new('RGBA',(512,256),(96,120,52,0)); d=ImageDraw.Draw(im)
    for i in range(95):
        x0=r.uniform(20,492); h=r.uniform(90,240); l=r.normal(0,38); w=r.uniform(4,8); c=mixc=rgb('#5b7a33')*(1-i/95)+rgb('#a5b358')*(i/95)
        d.polygon([(x0-w,256),(x0+w,256),(x0+l*.5+w*.6,256-h*.6),(x0+l,256-h),(x0+l*.5-w*.6,256-h*.6)],fill=(*[int(v) for v in c],255))
    im.resize((256,128),Image.LANCZOS).save(f'{T}/blades.png',optimize=True)
blades()
sheet=Image.new('RGB',(256*8,512),'#888')
for i,q in enumerate(['plaster','timber','planks','thatch','shingle','tile','stone','cobble','earth','grass','bark','cloth','leaf_oak','leaf_birch','leaf_fir','blades']):
    p=f'{T}/{q}.jpg'; im=Image.open(p if os.path.exists(p) else p[:-3]+'png').convert('RGBA').resize((256,256)); sheet.paste(im,(i%8*256,i//8*256),im)
sheet.save(T+'/../sheet.png')
# cloth with real wrinkles: warped ridges over the weave
def ridge(s,seed): a=noise(s*1.7,s*.8,seed=seed); return 1-np.abs(a*2-1)
wx=(noise(40,seed=91)-.5)*90; wy=(noise(40,seed=92)-.5)*90; yi,xi=np.mgrid[0:n,0:n]; r0=ridge(34,93)**3; r1=N.map_coordinates(r0,[(yi+wy)%n,(xi+wx)%n],order=1,mode='wrap'); r2=N.map_coordinates(ridge(15,94)**4,[(yi+wx)%n,(xi+wy)%n],order=1,mode='wrap')
h=r1*.75+r2*.3; w=(np.sin(xi*2*np.pi/4)*np.sin(yi*2*np.pi/4)); h=N.gaussian_filter(h,2.5,mode='wrap'); save('cloth',np.repeat((172+h*34+w*4+(fbm(50,95)-.5)*30)[...,None],3,-1),h*1.6+w*.025,2.6)
# hair strands (cards), strands along V, ragged tip
r=np.random.default_rng(12); im=Image.new('LA',(256,512),(150,0)); d=ImageDraw.Draw(im)
for i in range(430):
    x0=r.uniform(6,250); l=r.uniform(.55,1.)*505*(1-.25*abs(x0-128)/128); b=r.normal(0,9); c=int(np.clip(r.normal(165,42),60,250)); pts=[(x0+b*np.sin(t*2.2)+r.normal(0,.3)-(x0-128)*.28*t**2,511-t*l) for t in np.linspace(0,1,14)]; d.line(pts,fill=(c,255),width=int(r.choice([2,3,3,4])))
g=np.array(im); g[...,0]=np.where(g[...,1]>0,g[...,0],140); Image.fromarray(np.concatenate([g[...,:1]]*3+[g[...,1:]],-1)).save(f'{T}/hair.png',optimize=True)
# an eye: white, veins, iris with fibres, pupil; iris left near white so it can be tinted
m=256; y,x=np.mgrid[0:m,0:m]; q=np.hypot(x-128,y-128)/128; a=np.arctan2(y-128,x-128); rr=.40; ir=q<rr; fib=.5+.5*np.sin(a*41+3*np.sin(a*7))*np.cos(a*23); t=np.clip(q/rr,0,1)
wht=np.stack([np.full_like(q,236.),226-20*q,216-26*q],-1); col=np.stack([104+60*fib*t,82+52*fib*t,58+34*fib*t],-1)*(1.15-.75*np.clip((t-.78)/.22,0,1))[...,None]; e=np.where(ir[...,None],col,wht); e[q<rr*.40]=(12,10,10); e=N.gaussian_filter(e,(1.2,1.2,0)); Image.fromarray(np.clip(e,0,255).astype('uint8')).save(f'{T}/eye.jpg',quality=88)
