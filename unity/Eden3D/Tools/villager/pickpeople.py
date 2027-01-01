"""picks people by chance from the twelve at full detail, throws away those that break a real proportion or are too like one already kept. python3 pick.py <name> <how many of each sex>"""
import json,sys,numpy as np,facemix as F
name,n=sys.argv[1],int(sys.argv[2]);Y=np.load('bank/layout.npz');c=Y['c1'];rim=np.load('bank/rim1.npy');b={}
for k in F.NAMES:d=np.load(f'bank/{k}.npz');b[k]=dict(a1=d['a1'],e=d['e'],R=float(d['R']),sk=d['sk'])
h=(c[:,2]>1.31);out=[];log=dict(tried=0,thrown={})
for g in'fm':
    rs=np.random.RandomState(7 if g=='f' else 8);kept=[]
    while len(kept)<n:
        mix,s=F.someone(rs,g=='m');B=F.necked(F.slide(F.blend(b,mix,('a1',),c),s,c,('a1',)),c,g=='m',('a1',));M,_=F.measure(B,c,rim);w=F.wrong(M,g=='m');log['tried']+=1;v=B.a1[h]-B.e*[0,1,1]
        if not w and kept and min(np.sqrt(((v-q)**2).sum(1).mean()) for q in kept)<.0016:w=['too like another']
        for k in w:log['thrown'][k]=log['thrown'].get(k,0)+1
        if not w:kept.append(v);out.append(dict(sex=g,mix={k:round(v_,3) for k,v_ in mix.items()},sliders={k:round(v_,3) for k,v_ in s.items()},browhair=round(float(rs.uniform(.6,1.5)),2),brow_tilt=round(float(rs.uniform(-.05,.07)),3)))
    D=[np.sqrt(((a-q)**2).sum(1).mean())*1e3 for i,a in enumerate(kept) for q in kept[:i]];T=[np.sqrt(((b[i]['a1'][h]-b[i]['e']*[0,1,1]-b[j]['a1'][h]+b[j]['e']*[0,1,1])**2).sum(1).mean())*1e3 for i in b for j in b if i<j and i[0]==j[0]==g];print(g,'nearest two %.2f mm, usual %.2f; the base faces themselves %.2f and %.2f'%(min(D),np.median(D),min(T),np.median(T)))
json.dump(out,open(f'people/{name}.json','w'));json.dump(log,open(f'people/{name}_log.json','w'));print(log)
