"""picks people by chance from the fifteen at full detail: sizes are drawn as widely as in real people, the sliders that give them are found, and whoever breaks a real proportion or is too like someone kept is thrown away. python3 pickpeople.py <name> <how many of each sex> [f|m]"""
import json,sys,numpy as np,facemix as F
name,n=sys.argv[1],int(sys.argv[2]);SX=sys.argv[3] if len(sys.argv)>3 else'fm';Y=np.load('bank/layout.npz');c=Y['c1'];rim=np.load('bank/rim1.npy');b={}
for k in F.NAMES:
    if k[0] in SX:d=np.load(f'bank/{k}.npz');b[k]=dict(a1=d['a1'],e=d['e'],R=float(d['R']),sk=d['sk'])
NEAR=2.1
for g in SX:
    out=[];log=dict(tried=0,thrown={});man=g=='m';rs=np.random.RandomState(17 if g=='f' else 18);kept=[];mk=lambda mix:(lambda s:F.necked(F.slide(F.blend(b,mix,('a1',),c),s,c,('a1',)),c,man,('a1',)));J=F.slopes(mk({g+str(i):1 for i in range(1,(8 if man else 7)+1)}),c,rim)
    while len(kept)<n and log['tried']<n*9:
        mix=F.parents(rs,man,len(kept)%(8 if man else 7));W,fat,age=F.wish(rs,man);s={k:float(np.clip(rs.normal(.35*fat if k=='cheek' else 0,v),-1,1)) for k,v in F.FREE.items()};B,M,s=F.toward(mk(mix),W,s,J,c,rim);w=F.wrong(M,man);log['tried']+=1;v=F.faceonly(B,c)
        if not w and kept and min(F.apart_(v,q) for q in kept)<NEAR:w=['too like another']
        for k in w:log['thrown'][k]=log['thrown'].get(k,0)+1
        if not w:kept.append(v);out.append(dict(sex=g,age=round(age),mix={k:round(v_,3) for k,v_ in mix.items()},sliders={k:round(v_,3) for k,v_ in s.items()},browhair=round(float(rs.uniform(.5,1.6)),2),brow_tilt=round(float(rs.uniform(-.08,.10)),3),mm={k:round(float(q),2) for k,q in M.items()}))
    D=[F.apart_(a,q) for i,a in enumerate(kept) for q in kept[:i]];print(g,len(kept),'kept; nearest two %.2f, mean %.2f'%(min(D),np.mean(D)),log)
    print('  spread as a part of the real one',{k:round(float(np.std([p['mm'][k] for p in out])/((F.REAL[k][0 if man else 1][1]-F.REAL[k][0 if man else 1][0])/3.29)),2) for k in F.SIZED},'\n  middle',{k:round(float(np.mean([p['mm'][k] for p in out])),1) for k in F.SIZED})
    print('  sliders at their end',{k:sum(abs(p['sliders'].get(k,0))>.97 for p in out) for k in F.SLIDERS})
    json.dump(dict(people=out,log=log),open(f'people/{name}_{g}.json','w'))
