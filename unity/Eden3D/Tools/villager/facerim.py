"""where the mesh of a face ends at the base of the neck, the body goes on; both must be lit alike there, or the join shows as a zigzag in low sun. This lets each made face's surface directions run into those of the body over the last two finger breadths.
usage: python3 facerim.py [smith guard ...]   after otherfaces.py; doing it twice does no harm"""
import glob,gzip,json,os,sys
import numpy as np
from scipy.spatial import cKDTree as KT
M=os.environ.get('EDEN_UNITY',os.path.dirname(os.path.abspath(__file__))+'/../..')+'/Assets/Eden/Resources/Eden/Models/'
def load(f):
    b=gzip.open(f).read();n=int.from_bytes(b[4:8],'little');return json.loads(b[8:8+n]),b[8+n:],b[:8+n]
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def one(k):
    h,d,_=load(M+f'person_hero_{k}.bytes');G={}
    for m in h['meshes']:
        if m['name'] in('near','face'):
            u=next(q for q in m['ch'] if q['k']=='uv');G[m['name']]=(np.frombuffer(d,'<f4',m['n']*3,m['pos']).reshape(-1,3).astype(float),np.frombuffer(d,'i1',m['n']*4,m['nor']).reshape(-1,4)[:,:3]/127.,np.frombuffer(d,'<f4',m['n']*3,u['o']).reshape(-1,3)[:,2])
    P,N,z=G['face'];B,Bn,bz=G['near'];j=np.nonzero(bz<.05)[0];s=np.nonzero(z<.05)[0];r,i=KT(B[j]).query(P[s]);at=r<2e-4;rim=s[at];bn=Bn[j[i[at]]]
    dist,w=KT(P[rim]).query(P);own=np.clip(ss(.002,.034,dist),0,1)[:,None]*(z<.05)[:,None]+(z>=.05)[:,None];f=M+f'faces_hero_{k}.bytes';H,D,head=load(f);D=bytearray(D);ang=lambda a,b:np.degrees(np.arccos(np.clip((a*b).sum(1),-1,1)));was=[];now=[]
    for q in H['faces']:
        n=np.frombuffer(bytes(D[q['nor']:q['nor']+len(P)*3]),'i1').reshape(-1,3)/127.;n=n/(np.linalg.norm(n,axis=1)[:,None]+1e-9);to=N.copy();to[rim]=bn;v=n*own+to*(1-own);v/=np.linalg.norm(v,axis=1)[:,None]+1e-9;was.append(ang(n[rim],bn).max());now.append(ang(v[rim],bn).max());v=np.where(own<1,v,n);D[q['nor']:q['nor']+len(P)*3]=np.round(v*127).astype(np.int8).tobytes()
    open(f,'wb').write(gzip.compress(head+bytes(D),9,mtime=0));print(k,len(rim),'points on the join; furthest apart, degrees:',round(max(was),1),'->',round(max(now),1))
for k in sys.argv[1:] or sorted(os.path.basename(f)[11:-6] for f in glob.glob(M+'faces_hero_*.bytes')):one(k)
