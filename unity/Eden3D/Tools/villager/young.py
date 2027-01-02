"""the same skin as the young have it: for each man a small picture that says, for every spot of the face, how much lighter and less brown it is without the half-moons under the eyes, and how much of the painted shade in the lines goes.
The game mixes it in by age (Hero.hlsl, _Young). usage: python3 young.py [man trader ...]   after game3.py"""
import gzip,json,os,sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree as KT
from scipy.ndimage import distance_transform_edt as edt
H=os.path.dirname(os.path.abspath(__file__))+'/';R=os.environ.get('EDEN_UNITY',H+'../..')+'/Assets/Eden/Resources/Eden/';S=512
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def one(k):
    b=gzip.open(R+f'Models/person_hero_{k}.bytes').read();n=int.from_bytes(b[4:8],'little');h=json.loads(b[8:8+n]);d=b[8+n:];m=[q for q in h['meshes'] if q['name']=='face'][0]
    P=np.frombuffer(d,'<f4',m['n']*3,m['pos']).reshape(-1,3).astype(float);ch={q['k']:q for q in m['ch']};U=np.frombuffer(d,'<f4',m['n']*3,ch['uv']['o']).reshape(-1,3).astype(float);t=np.frombuffer(d,'<u4' if m['big'] else '<u2',m['i'],m['idx']).reshape(-1,3).astype(int);t=t[(U[t,2]<.05).all(1)]
    c=np.asarray(Image.open(R+f'Textures/hero_{k}_c.png')).astype(float)/255;q=np.asarray(Image.open(R+f'Textures/hero_{k}_n.png')).astype(float)/255;f=c.shape[0]//S
    small=lambda a:a.reshape(S,f,S,f,-1).mean((1,3));rgb=small(lin(c[...,:3]));ao=small(c[...,3:4])[...,0];hair=small(q[...,2:3])[...,0]
    pos=np.zeros((S,S,3));ok=np.zeros((S,S),bool)
    for a in t:   # where on the face each spot of the picture lies
        x,y=U[a,0]*S,(1-U[a,1])*S;X,Y=np.meshgrid(np.arange(max(int(x.min())-1,0),min(int(x.max())+2,S)),np.arange(max(int(y.min())-1,0),min(int(y.max())+2,S)));D=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
        if abs(D)<1e-9 or X.size==0:continue
        w1=((X+.5-x[0])*(y[2]-y[0])-(x[2]-x[0])*(Y+.5-y[0]))/D;w2=((x[1]-x[0])*(Y+.5-y[0])-(X+.5-x[0])*(y[1]-y[0]))/D;w0=1-w1-w2;g=(w0>=-.02)&(w1>=-.02)&(w2>=-.02);pos[Y[g],X[g]]=w0[g][:,None]*P[a[0]]+w1[g][:,None]*P[a[1]]+w2[g][:,None]*P[a[2]];ok[Y[g],X[g]]=True
    eye=P[(U[:,2]>3.9)&(U[:,2]<4.1)];E=[eye[eye[:,0]*s>0].mean(0) for s in(-1,1)];ey=(E[0][1]+E[1][1])/2;p=pos[ok];bare=hair[ok]<.06;col=rgb[ok];sh=ao[ok];front=p[:,2]>E[0][2]-.045
    under=np.zeros(len(p));lid=np.zeros(len(p))
    for e in E:
        sd=np.sign(e[0]);dx=(p[:,0]-e[0])*sd;dy=p[:,1]-e[1];under=np.maximum(under,ss(-.040,-.028,dx)*(1-ss(.026,.040,dx))*(1-ss(-.010,-.006,dy))*ss(-.046,-.032,dy));lid=np.maximum(lid,(abs(dx)<.022)*(1-ss(.008,.012,abs(dy+.001))))
    under*=front*bare;nose=(1-ss(.012,.018,abs(p[:,0])))*(p[:,1]<ey)
    # what the cheek and temple beside it look like
    src=bare&front&(under<.02)&(lid<.1)&(p[:,1]<ey+.03)&(p[:,1]>ey-.075)&(abs(p[:,0])>.014);near=KT(p[src]);dist,j=near.query(p,160);w=np.exp(-(dist/.018)**2)+1e-9;want=(w[...,None]*col[src][j]).sum(1)/w.sum(1)[:,None]
    allk=KT(p);dist,j=allk.query(p,24);w=np.exp(-(dist/.0030)**2);own=(w[...,None]*col[j]).sum(1)/w.sum(1)[:,None]
    ratio=np.clip(want/np.maximum(own,1e-3),.8,1.8);ratio=1+(ratio-1)*(under*.9)[:,None]
    # lines: shade that is darker than the skin a centimetre round it
    dist,j=allk.query(p,300);w=np.exp(-(dist/.010)**2);soft=np.percentile(sh[j],75,axis=1);calm=front*bare*ss(ey-.045,ey-.030,p[:,1])*(1-nose)*(1-lid);lift=np.clip((soft-sh)/np.maximum(1-sh,.02),0,1)*calm;lift=np.maximum(lift,under*.75)
    o=np.zeros((S,S,4));o[...]=.5;v=np.c_[ratio*.5,.5+.5*lift];o[ok]=v;i=edt(~ok,return_distances=False,return_indices=True);far=edt(~ok)<8;o[far]=o[i[0],i[1]][far]
    Image.fromarray(np.round(np.clip(o,0,1)*255).astype(np.uint8)).save(R+f'Textures/hero_{k}_young_n.png',optimize=True);print(k,'under the eye lighter by',np.round(ratio[under>.8].mean(0),2),'lines',round(float(lift[calm>.5].mean()),3))
for k in sys.argv[1:] or('man','smith','trader','priest','guard'):one(k)
