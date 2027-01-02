"""a cloak and its hood as one piece, so that they are drawn once: 'cloak' with the hood lying back, 'cloakhood' with it up. wrapfit.py runs this at its end; by itself it does every file. usage: python3 wearjoin.py"""
import os,sys,json,gzip,glob,os,numpy as np
MOD=os.environ.get('EDEN_UNITY',os.path.dirname(os.path.abspath(__file__))+'/../..')+'/Assets/Eden/Resources/Eden/Models/'
TEX=os.environ.get('EDEN_UNITY',os.path.dirname(os.path.abspath(__file__))+'/../..')+'/Assets/Eden/Resources/Eden/Textures/'
# where each picture lies on the joined one: from, and how much of it (across, up)
PLACE=dict(cloak=(0,0,.5,1),hood=(.5,.5,.25,.5),hooddown=(.5,0,.25,.5));SRC=os.path.dirname(os.path.abspath(__file__))+'/game/'
def read(f):
    b=gzip.open(f).read();n=int.from_bytes(b[4:8],'little');return json.loads(b[8:8+n]),b[8+n:]
def write(f,h,d):
    h=json.dumps(h,separators=(',',':')).encode();h+=b' '*(-len(h)%4);open(f,'wb').write(gzip.compress(b'\x45\x44\x4e\x31'+len(h).to_bytes(4,'little')+h+bytes(d),9,mtime=0))
def join(h,d):
    S={s['k']:s for s in h['sets']}
    if 'cloakhood' in S or not all(k in S for k in PLACE):return h,d
    out=bytearray()
    def add(a):
        at=len(out);out.extend(a.tobytes());out.extend(b'\0'*(-len(out)%4));return at
    def arr(m):
        n=m['n'];g=lambda t,c,o:np.frombuffer(d,t,n*c,o).reshape(-1,c).copy();return dict(lock=g('<f4',3,m['ch'][1]['o']) if len(m['ch'])>1 else None,pos=g('<f4',3,m['pos']),nor=g('i1',4,m['nor']),uv=g('<f4',3,m['ch'][0]['o']),si=g('u1',4,m['si']),sw=g('u1',4,m['sw']),idx=np.frombuffer(d,'<u4' if m['big'] else '<u2',m['i'],m['idx']).astype(int))
    def put(name,A):
        n=len(A['pos']);big=n>65535;return dict(name=name,n=n,i=int(A['idx'].size),big=big,skin=True,pos=add(A['pos']),nor=add(A['nor']),ch=[dict(k='uv',c=3,o=add(A['uv']))]+([dict(k='lock',c=3,o=add(A['lock']))] if A.get('lock') is not None else []),si=add(A['si']),sw=add(A['sw']),idx=add(A['idx'].astype('<u4' if big else '<u2')))
    def on(a,k):x,y,w,t=PLACE[k];a['uv'][:,0]=x+w*np.clip(a['uv'][:,0],0,1);a['uv'][:,1]=y+t*np.clip(a['uv'][:,1],0,1);return a
    sets=[]
    for k in('wool','fur','hood'):
        if k in S:sets.append(dict(k=k,pic=S[k]['pic'],mid=S[k]['mid'],meshes=[put(m['name'],arr(m)) for m in S[k]['meshes']]))
    for k,b in(('cloak','hooddown'),('cloakhood','hood')):
        ms=[]
        for i in(0,1):
            P,Q=on(arr(S['cloak']['meshes'][i]),'cloak'),on(arr(S[b]['meshes'][i]),b);Q['idx']+=len(P['pos']);ms.append(put(k,{q:np.concatenate([P[q],Q[q]]) for q in P if q!='lock'}))
        sets.append(dict(k=k,pic=S['cloak']['pic'],mid=S['cloak']['mid'],meshes=ms))
    hd=[]
    for m in h['hide']:hd.append(dict(m,o=add(np.frombuffer(d,'u1',m['n'],m['o'])),pull=add(np.frombuffer(d,'u1',m['v'],m['pull']))))
    return dict(h,sets=sets,hide=hd),out
def pictures(mids):
    from PIL import Image
    lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4);dis=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,1)**(1/2.4)-.055)
    for sx in 'mf':
        if (sx,'hooddown') not in mids:continue
        for ch in 'cn':
            o=None
            for k,(x,y,w,t) in PLACE.items():
                f=TEX+f'wear_{k}_{sx}_{ch}.png';keep=SRC+f'wear_{k}_{sx}_{ch}.png'
                if k!='hood':   # freshly baked: kept aside, as the joined picture takes the cloak's place
                    if os.path.exists(f) and Image.open(f).width!=4096:Image.open(f).save(keep)
                    f=keep
                p=Image.open(f);assert p.mode=='RGBA'
                a=np.asarray(p).astype(float)/255
                if ch=='c':a=np.dstack([dis(lin(a[...,:3])*mids[sx,'cloak']/mids[sx,k]),a[...,3]])   # as light as the cloak is, since both are dyed as one
                a=np.round(np.clip(a,0,1)*255).astype(np.uint8);W,H=4096,2048;assert a.shape[:2]==(int(t*H),int(w*W)),(k,a.shape)
                if o is None:o=np.zeros((H,W,4),np.uint8);o[:]=np.median(a.reshape(-1,4),0)
                r=int((1-y-t)*H);o[r:r+a.shape[0],int(x*W):int(x*W)+a.shape[1]]=a
            Image.fromarray(o).save(TEX+f'wear_cloak_{sx}_{ch}.png',optimize=True)
    for sx in 'mf':
        for ch in 'cn':
            f=TEX+f'wear_hooddown_{sx}_{ch}.png'
            if os.path.exists(f):os.remove(f)
def all_():
    mids={};n=0
    for f in sorted(glob.glob(MOD+'wear_hero_*.bytes')):
        h,d=read(f)
        for s in h['sets']:mids.setdefault((s['pic'][-1],s['k']),s['mid'])
        a,b=join(h,d)
        if a is not h:write(f,a,b);n+=1
    pictures(mids);print(n,'files joined')
if __name__=='__main__':all_()
