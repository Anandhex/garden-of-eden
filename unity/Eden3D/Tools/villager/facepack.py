"""packs the fifteen measured heads into one small file for a check against real people: faces.npz (faces "f", points "<name>_v" in metres, z up, face towards -y, all in one shared order) and faces.json (who they are, their eyeballs, landmark numbers, sizes in mm). python3 facepack.py <folder>"""
import json,sys,numpy as np
OUT=sys.argv[1];W=[g+str(i) for g in'fm' for i in range(1,7)]+['f7','m7','m8']
WHO=dict(f1=('woman',28,'slender','fine and long; the dyer, already approved and locked'),f2=('woman',35,'full','round face, full cheeks, short nose'),f3=('woman',25,'average','wide high cheekbones, low nose bridge'),f4=('woman',30,'average','broad nose, full lips'),f5=('woman',65,'lean','old, hollow cheeks, thin lips'),f6=('woman',40,'strong','square jaw, low brows'),
 m1=('man',45,'heavy','square jaw'),m2=('man',35,'lean','long face, hooked nose'),m3=('man',21,'average','soft young face'),m4=('man',30,'strong','broad nose, full lips'),m5=('man',68,'lean','old, deep folds'),m6=('man',30,'strong','wide flat cheekbones, narrow eyes'),
 f7=('woman',48,'average','long face, high arched nose'),m7=('man',55,'heavy','full cheeks and jowls, short thick nose'),m8=('man',23,'lean','narrow face, pointed chin, turned-up nose'))
D={k:np.load(f'facecheck/_{k}.npz') for k in W};c=D['f2']['c1'];f=D['f2']['f1'];on=(c[:,2]>1.17)&(abs(c[:,0])<.21);f=f[on[f].all(1)];ix=np.unique(f);new=np.full(len(c),-1);new[ix]=np.arange(len(ix));A=dict(f=new[f].astype(np.int32));J=dict(unit='metres',up='z',forward='-y',faces=dict())
for k in W:
    assert (D[k]['f1']==D['f2']['f1']).all();j=json.load(open(f'facecheck/_{k}.json'));A[k+'_v']=D[k]['a1'][ix].astype(np.float32);e=j['eye'];w=WHO[k];J['faces'][k]=dict(sex=w[0],age=w[1],build=w[2],about=w[3],eyeballs=[dict(centre=[s*e['x'],e['y'],e['z']],radius=e['r']) for s in(1,-1)],eye_corners_x_mm=e['inner_outer'],landmarks={q:int(new[v]) for q,v in j['marks'].items()},own_sizes_mm={q:round(v,1) for q,v in j['mm'].items()})
    assert min(J['faces'][k]['landmarks'].values())>=0,k
np.savez_compressed(OUT+'/faces.npz',**A);json.dump(J,open(OUT+'/faces.json','w'),indent=1);print(len(ix),'points',len(f),'faces')
