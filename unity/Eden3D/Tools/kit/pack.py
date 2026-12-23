# The recorded game frames, made small for the page: ground, things, buildings, people and where they walk.
import json,sys,base64
S=sys.argv[1]; s=json.load(open(S+'/t/rec.json')); X0,Y0,W,H=63700,13712,144,96
g=[[0]*W for _ in range(H)];o=[[0]*W for _ in range(H)];h=[[0]*W for _ in range(H)];have=0
for p in s['patches'].values():
    for i in range(p['w']*p['h']):
        x=p['x0']+i%p['w']-X0;y=p['y0']+i//p['w']-Y0
        if 0<=x<W and 0<=y<H: g[y][x]=p['ground'][i]+1;o[y][x]=p['objects'][i];h[y][x]=p['height'][i];have+=1
print('tiles',have,W*H)
B=[[b['x']-X0,b['y']-Y0,b['w'],b['h'],b['kind'],b['door']['x']-X0 if b.get('door') else None,b['door']['y']-Y0 if b.get('door') else None,b['label'],b['id']] for b in s['b'].values()]
ids={}; A=[]
for a in s['start'].values():
    x,y=a['x']-X0,a['y']-Y0; l=a['look']
    if a['kind']=='player': continue
    ids[a['id']]=len(A); A.append([x,y,l.get('sex','m'),l.get('age','adult'),l.get('job',''),l.get('tint',''),a['label'] or a['tip'].split(' — ')[0],a['tip'],(l.get('kin') or {}).get('hair',0),[]])
for m in s['moves']:
    if m[1] in ids and len(m)>2: A[ids[m[1]]][9].append([round(m[0]/1000,1),m[2]-X0,m[3]-Y0])
D=dict(w=W,h=H,g=[''.join(chr(48+c) for c in r) for r in g],o=[''.join(chr(48+c) for c in r) for r in o],z=[''.join(chr(48+c) for c in r) for r in h],b=B,a=A,start=[s['player']['x']-X0,s['player']['y']-Y0],spots={k:[v['x']-X0,v['y']-Y0,v['w'],v['h']] for k,v in s['stage']['spots'].items() if k in('stalls','well','goods','board','carts','hay','bench','granary','table','fair','innyard','workbench')},town=s['loc']['name'])
json.dump(D,open(S+'/page/town.json','w'),separators=(',',':')); print(len(A),len(B),D['start'],D['spots'],A[:3])
