"""the centaur: the painted horse up to its neck, and the painted man (or the one named) from the belt up, in one model with one picture.
usage: python3 centaur.py [person] ; both light models must be there already"""
import gzip,json,sys,os,numpy as np
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__))+'/';UN='/Users/anandpatil/Documents/Projects/web/game/llm-game/.claude/worktrees/better-models/unity/Eden3D/Assets/Eden/Resources/Eden/'
WHO=sys.argv[1] if len(sys.argv)>1 else 'hero_man';S=.76;AT=np.array([0,1.035,.475]);CUT=.84;HEM=.915   # how big the man is, where his hips stand, how much of his skirt stays
def load(f):
    b=gzip.open(UN+'Models/'+f+'.bytes').read();n=int.from_bytes(b[4:8],'little');h=json.loads(b[8:8+n]);d=b[8+n:]
    for m in h['meshes']:
        k=m['n'];g=lambda t,o,c,q=k:np.frombuffer(d,t,q*c,o).reshape(-1,c)
        m['P']=g('<f4',m['pos'],3).astype(float);m['N']=g('i1',m['nor'],4)[:,:3]/127.;m['SI']=g('u1',m['si'],4).astype(int);m['SW']=g('u1',m['sw'],4)/255.;m['C']={c['k']:g('<f4',c['o'],c['c']).astype(float) for c in m['ch']};m['T']=np.frombuffer(d,'<u4' if m['big'] else '<u2',m['i'],m['idx']).reshape(-1,3).astype(int)
    h['at']=np.array([np.linalg.inv(np.array(b['bind']).reshape(4,4).T)[:3,3] for b in h['bones']]);return h
ho=load('beast_horse');ma=load('person_'+WHO);hn=[b['n'] for b in ho['bones']];mn=[b['n'] for b in ma['bones']]
place=lambda p:(p-[0,.93,.02])*S+AT
sd=lambda n:'L' if ma['at'][mn.index(n)][0]<0 else 'R'
gone=[i for i,n in enumerate(hn) if n in('neck0','neck1','head','jaw') or n.startswith('ear')]
keep=[i for i in range(len(hn)) if i not in gone];N=[hn[i] for i in keep];new={i:j for j,i in enumerate(keep)};BA=[ho['at'][i] for i in keep];PA=[new.get(ho['bones'][i]['par'],-1) for i in keep]
def bone(n,par,p):N.append(n);PA.append(N.index(par));BA.append(np.asarray(p,float));return len(N)-1
A=lambda n:ma['at'][mn.index(n)]
# --- the arms hang down at rest, as all creatures' arms do
def turn(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
RT={}
for s in('Left','Right'):
    x=np.sign(A(s+'UpperArm')[0]);u,l,h=A(s+'UpperArm'),A(s+'LowerArm'),A(s+'Hand');R1=turn(l-u,np.array([x*.20,-1,-.03]));R2=turn(R1@(h-l),np.array([x*.06,-1,.22]))@R1;l2=u+R1@(l-u);RT[s+'UpperArm']=(R1,u,u);RT[s+'LowerArm']=(R2,l,l2);RT[s+'Hand']=(R2,h,l2+R2@(h-l))
    g=.35;M=np.eye(3)*(1-g)+R1*g;RT[s+'Shoulder']=(np.eye(3),u,u)
def posed(P,No,SI,SW):
    Q=np.zeros_like(P);M=np.zeros_like(P)
    for j in range(4):
        for i,n in enumerate(mn):
            m=(SI[:,j]==i)&(SW[:,j]>0)
            if not m.any():continue
            w=SW[m,j:j+1]
            if n in RT:R,c,t=RT[n];Q[m]+=w*((P[m]-c)@R.T+t);M[m]+=w*(No[m]@R.T)
            else:Q[m]+=w*P[m];M[m]+=w*No[m]
    return Q/SW.sum(1,keepdims=True),M/np.maximum(np.linalg.norm(M,axis=1,keepdims=True),1e-9)
wa=bone('waist','chest',place(A('Spine')));bu=bone('bust','waist',place(A('Chest')));MP={}
for n in mn:
    if n in('Hips','Spine') or n.endswith(('Leg','Foot')):MP[n]=wa
    elif n=='Chest' or n.endswith('Shoulder'):MP[n]=bu
for s in('Left','Right'):
    q=sd(s+'Hand');MP[s+'UpperArm']=bone('a0'+q,'bust',place(A(s+'UpperArm')));MP[s+'LowerArm']=bone('a1'+q,'a0'+q,place(RT[s+'LowerArm'][2]));MP[s+'Hand']=bone('a2'+q,'a1'+q,place(RT[s+'Hand'][2]))
MP['Neck']=bone('neck0','bust',place(A('Neck')));MP['Head']=bone('head','neck0',place(A('Head')));mp=np.array([MP[n] for n in mn])
def cut(m,ok):
    T=m['T'][ok[m['T']].all(1)];u=np.unique(T);r=np.zeros(m['n'],int);r[u]=np.arange(len(u));return dict(P=m['P'][u],N=m['N'][u],SI=m['SI'][u],SW=m['SW'][u],C={k:c[u].copy() for k,c in m['C'].items()},T=r[T])
def horse(m):
    g=sum(m['SW'][:,j]*np.isin(m['SI'][:,j],gone) for j in range(4));p=m['P']
    m['C']['g_']=np.repeat(g[:,None],3,1);q=cut(m,(g<.80)&(p[:,1]<1.42));m['C'].pop('g_');g=q['C'].pop('g_')[:,0];z=np.array([new.get(i,new[hn.index('chest')]) for i in range(len(hn))]);q['SI']=z[q['SI']];q['C']['uv'][:,0]*=.5
    # the root of the neck closes to a collar just inside his tunic
    p=q['P'];a=np.arctan2(p[:,0],p[:,2]-AT[2]);t=np.clip((g-.03)/.42,0,1);t=(t*t*(3-2*t))[:,None];ring=np.c_[RX*np.sin(a),np.full(len(p),place(np.array([0,HEM+.035,0]))[1]),AT[2]+RZ*np.cos(a)];q['P']=p*(1-t)+ring*t
    _,iv=np.unique(np.round(p,4),axis=0,return_inverse=True);iv=iv.ravel();T=q['T'];fn=np.cross(q['P'][T[:,1]]-q['P'][T[:,0]],q['P'][T[:,2]]-q['P'][T[:,0]]);sn=np.zeros((iv.max()+1,3));[np.add.at(sn,iv[T[:,j]],fn) for j in range(3)];sn/=np.maximum(np.linalg.norm(sn,axis=1,keepdims=True),1e-9);nn=sn[iv];nn*=np.sign((nn*q['N']).sum(1).mean() or 1);w=np.clip(t*4,0,1);q['N']=q['N']*(1-w)+nn*w;q['N']/=np.maximum(np.linalg.norm(q['N'],axis=1,keepdims=True),1e-9);return q
def man(m):
    arm=sum(m['SW'][:,j]*np.isin(m['SI'][:,j],[i for i,n in enumerate(mn) if 'Arm' in n or 'Hand' in n]) for j in range(4))>.3
    q=cut(m,np.ones(m['n'],bool) if m['name']=='face' else ((m['P'][:,1]>CUT)|arm)&~(sum(m['SW'][:,j]*np.isin(m['SI'][:,j],[i for i,n in enumerate(mn) if n.endswith(('LowerLeg','Foot'))]) for j in range(4))>.3))
    if m['name']!='face':a_=sum(q['SW'][:,j]*np.isin(q['SI'][:,j],[i for i,n in enumerate(mn) if 'Arm' in n or 'Hand' in n]) for j in range(4))>.3;q['P'][:,1]=np.where(a_,q['P'][:,1],np.maximum(q['P'][:,1],HEM))
    P,No=posed(q['P'],q['N'],q['SI'],q['SW'])
    q['P']=place(P);q['N']=No;q['SI']=mp[q['SI']];q['C']['uv'][:,0]=.5+q['C']['uv'][:,0]*.5
    for k in q['C']:
        if k!='uv':q['C'][k]*=S
    return q
def join(a,b):
    n=len(a['P']);return dict(P=np.r_[a['P'],b['P']],N=np.r_[a['N'],b['N']],SI=np.r_[a['SI'],b['SI']],SW=np.r_[a['SW'],b['SW']],C={k:np.r_[a['C'][k],b['C'][k]] for k in a['C']},T=np.r_[a['T'],b['T']+n])
hm={m['name']:m for m in ho['meshes']};mm={m['name']:m for m in ma['meshes']}
w_=mm['near'];b_=w_['P'][(abs(w_['P'][:,1]-HEM-.03)<.02)&(abs(w_['P'][:,0])<.24)];RX=np.quantile(abs(b_[:,0]),.85)*S*.90;RZ=np.quantile(abs(b_[:,2]-.02),.85)*S*.90;print('>> collar',RX.round(3),RZ.round(3))
ms=dict(body=join(horse(hm['body']),man(mm['near'])),face=man(mm['face']),far=join(horse(hm['far']),man(mm['far'])))
data=bytearray()
def add(a):
    at=len(data);data.extend(a.tobytes());data.extend(b'\0'*(-len(data)%4));return at
ME=[]
for nme,q in ms.items():
    n=len(q['P']);o=dict(name=nme,n=n,i=int(q['T'].size),big=n>65535,skin=True,pos=add(q['P'].astype('<f4')),nor=add(np.c_[np.round(q['N']*127),np.zeros(n)].astype(np.int8)),ch=[dict(k=k,c=3,o=add(c.astype('<f4'))) for k,c in q['C'].items()]);o['si']=add(q['SI'].astype(np.uint8));o['sw']=add(np.round(q['SW']*255).astype(np.uint8));o['idx']=add(q['T'].astype('<u4' if o['big'] else '<u2').ravel());ME.append(o);print('>>',nme,n,'points',len(q['T']),'triangles')
BO=[]
for i,n in enumerate(N):
    j=PA[i];M=np.eye(4);M[:3,3]=-BA[i];BO.append(dict(n=n,par=j,p=[float(x) for x in BA[i]-(BA[j] if j>=0 else 0)],q=[0,0,0,1],s=[1,1,1],bind=[float(x) for x in M.T.ravel()]))
h=json.load(open(H+'heads/centaur.json'));v=ms['body']['P'];h['real']=h['real']*(h['hi'][1]-h['lo'][1])/float(np.ptp(v[:,1]));h.pop('bust',None);h.update(hero='beast_centaur',mid=ho['mid'],lo=v.min(0).tolist(),hi=v.max(0).tolist(),bones=BO,meshes=ME)
js=json.dumps(h,separators=(',',':')).encode();js+=b' '*(-len(js)%4);open(UN+'Models/beast_centaur.bytes','wb').write(gzip.compress(b'\x45\x44\x4e\x31'+len(js).to_bytes(4,'little')+js+bytes(data),9,mtime=0))
for c in 'cn':
    a=Image.open(UN+f'Textures/beast_horse_{c}.png').convert('RGBA');b=Image.open(UN+f'Textures/{WHO}_{c}.png').convert('RGBA');K=1024;o=np.zeros((K,K*2,4),np.uint8);o[:,:K]=np.asarray(a.resize((K,K),Image.BOX));o[:,K:]=np.asarray(Image.merge('RGBA',[z.resize((K,K),Image.BOX) for z in b.split()]));Image.fromarray(o).save(UN+f'Textures/beast_centaur_{c}.png')
print('>> file',len(data)//1024,'KB done',v.min(0).round(2),v.max(0).round(2))
