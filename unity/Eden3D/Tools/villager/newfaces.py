"""draws people mixed from the twelve: each at full fineness with lids, lashes, brows, teeth and neck fitted to the new shape. b.sh newfaces.py <list>,<from>,<to>[,live][,big]  reads people/<list>.json, writes people/<list>_<n>_<view>.png"""
import os,sys,json,pickle;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));A_=sys.argv[-1].split(',');sys.argv[-1]='wc'
from basefaces import *
from pose import *
from neutral import *
import facemix as FM,womanlive as WL,time
LIST,I0,I1=A_[0],int(A_[1]),int(A_[2]);LIVE='live' in A_;PICK=[int(q[1:]) for q in A_ if q[0]=='p' and q[1:].isdigit()];BIG='big' in A_;HAIR='hair' in A_;PX=560 if BIG else 300
Y=np.load('bank/layout.npz');LAY={k:Y[k] for k in Y};J=json.load(open(f'people/{LIST}.json'))
ABOUT={k:pickle.load(open(f'bank/{k}_about.pkl','rb')) for k in FM.NAMES}
class Bank(dict):
    def __missing__(s,k):
        d=np.load(f'bank/{k}.npz');s[k]=dict(a=d['a'],a1=d['a1'],e=d['e'],R=float(d['R']),sk=d['sk']);return s[k]
BANK=Bank(z=LAY['z']);LOOKS={k:dict(browt=.95,browtilt=.05,browh=.5) if k[0]=='m' else dict(LOOK_[k],browh=.86) for k in FM.NAMES}
def mixed(D,mix,lead):
    """numbers that belong to the brush for lids, lashes and brows: mixed like the faces"""
    o={}
    for k in {q for m in mix for q in D[m]}:
        v=[D[m].get(k) for m in mix];n=all(isinstance(q,(int,float)) and not isinstance(q,bool) for q in v);o[k]=sum(w*q for w,q in zip(mix.values(),v)) if n else next((q for q in[D[lead].get(k)]+v if q is not None),None)
    return o
def whole(p):
    """one person from its recipe"""
    from body import nrm
    man=p['sex']=='m';B=FM.blend(BANK,p['mix'],c=LAY['c1']);lead=max(B.mix,key=B.mix.get);B.__dict__.update({k:v for k,v in mixed({m:{q:x for q,x in ABOUT[m].items() if q not in('P','e','R','sk','e00','lidcurve')} for m in B.mix},B.mix,lead).items()});B.m=int(man);B.real=1;B.mixed=1
    B.P=mixed({m:ABOUT[m].get('P',{}) for m in B.mix},B.mix,lead);B.P['fine']=ABOUT[lead].get('P',{}).get('fine',1);c={'a':LAY['z'],'a1':LAY['c1']}
    FM.slide(B,p['sliders'],LAY['c1']);FM.necked(B,LAY['c1'],man);B.P['browz']=B.P.get('browz',0)+p['sliders'].get('brow',0)*FM.AMOUNT['brow']*1e-3
    for k in('f','z','rw','fs','f1','c1','join'):setattr(B,k,LAY[k])
    J_=B.join;B.join=J_.tolist()
    for i,t in enumerate((.25,.5,.75)):B.a[J_[:,2+i]]=B.a[J_[:,0]]*(1-t)+B.a[J_[:,1]]*t
    return again(B)
def smile(B,t=1.):
    """a closed smile laid out from this face's own mouth and eyes: the corners go up, out and back in one soft curve, the cheeks are pushed up and forward, and they lift the lower lids"""
    L=FM.extremes(B.a1,LAY['c1'],B.e);mo=.0005*(abs(L['mouth_l'][0])+abs(L['mouth_r'][0]));mz=.0005*(L['mouth_l'][2]+L['mouth_r'][2]);yl=.0005*(L['mouth_l'][1]+L['mouth_r'][1]);e=B.e;wg=abs(L['wing_l'][0])*1e-3;wz=L['wing_l'][2]*1e-3;ck=(e[0]+.0125,e[2]-.030)
    for v_ in('a','a1'):
        p=getattr(B,v_);x=abs(p[:,0]);sg=np.sign(p[:,0]);z=p[:,2];fr=1-ss(yl+.030,yl+.060,p[:,1]);u=x/mo;q=p.copy()
        h=np.exp(-((z-mz)/.0125)**2);S=np.where(u<1,np.clip(u,0,1)**2.4,1)*(1-ss(1.0,1.95,u))*h*fr;W=np.clip(u,0,1)*(1-ss(1.0,1.95,u))*h*fr
        q[:,0]+=sg*t*.0046*W;q[:,2]+=t*.0052*S;q[:,1]+=t*.0030*S
        c=np.exp(-((x-ck[0])/.0185)**2-((z-ck[1])/.0140)**2)*fr;q[:,2]+=t*.0052*c;q[:,1]-=t*.0032*c;q[:,0]+=sg*t*.0012*c
        fx=wg+.0035+(wz+.004-z)*((mo+.0095-wg-.0035)/max(wz+.004-mz,.01));fold=np.exp(-((x-fx)/.0038)**2)*ss(mz-.006,mz+.006,z)*(1-ss(wz-.002,wz+.008,z))*fr;q[:,1]+=t*.0011*fold;setattr(B,v_,q)
    WL.lids(B,0,.30*t);from body import nrm;B.n1=nrm(B.a1,B.f1);B.bvh=BVHTree.FromPolygons([V(p) for p in B.a1],[tuple(map(int,q)) for q in B.f1])
def teeth(B,c):
    for back in(0,.001,.002,.003,.004,.0055,.007):
        for q in [o for o in bpy.data.objects if o.name.split('.')[0]=='tooth']:bpy.data.objects.remove(q)
        r=row(B,c,back)
        if not r[0]:break
    return r
def row(B,c,back):
    """a full row above and below, laid on a curve that follows the width and the line of the mouth"""
    L=FM.extremes(B.a1,c,B.e);mo=(abs(L['mouth_l'])+abs(L['mouth_r'][0]*0))*1e-3;w=mo[0];bv=BVHTree.FromPolygons([V(p) for p in B.a],[tuple(map(int,q)) for q in B.f]);zl=mo[2];h=bv.ray_cast(V((0,-.5,zl+.003)),V((0,1,0)))[0];y0=h[1]+.0095+back;m=mat('tooth',(.72,.66,.54),.25,spec=.5);out=0;n=0
    for up in(1,0):
        x=0.;W_=[.0085,.0066,.0076,.0070,.0068,.0098] if up else[.0054,.0060,.0069,.0070,.0071,.0105];k=w/.025
        for t,wd in enumerate(W_):
            wd*=k**.5;cx=x+wd/2;x+=wd;a=cx/.030;px=.0265*k**.5*math.sin(min(a,1.45));py=y0+.034*(1-math.cos(min(a,1.45)))+(0 if up else .0018)
            for q in(px-wd*.5,px,px+wd*.5):   # never closer behind the skin than this
                for z_ in(-.006,-.0015,.0015,.006):h=bv.ray_cast(V((q,-.5,zl+z_)),V((0,1,0)))[0];py=max(py,h[1]+.0062) if h is not None and h[1]<y0+.05 else py
            ht=(.0100,.0088,.0098,.0084,.0078,.0072)[t]*(1 if up else .88)
            u,v=np.meshgrid(np.linspace(0,2*math.pi,17)[:-1],np.linspace(0,math.pi,11));se=lambda q,e:np.sign(q)*abs(q)**e;P=np.c_[(se(np.cos(u),.55)*se(np.sin(v),.6)*wd*.5).ravel(),(se(np.sin(u),.8)*se(np.sin(v),.6)*.0036).ravel(),(se(np.cos(v),.6)*ht*.5).ravel()];r=a*.95;F=[(i*16+j,i*16+(j+1)%16,(i+1)*16+(j+1)%16,(i+1)*16+j) for i in range(10) for j in range(16)]
            for s in(1,-1):
                q=np.c_[P[:,0]*math.cos(r)-P[:,1]*math.sin(r)+px,P[:,0]*math.sin(r)+P[:,1]*math.cos(r)+py,P[:,2]+zl+(.0035+ht*.1 if up else -.0060)]*[s,1,1];obj('tooth',q,F,m)
                for z in q[::3]:
                    h=[bv.ray_cast(V((z[0],-.5,z[2]+t_)),V((0,1,0)))[0] for t_ in(-.0015,0,.0015)];n+=1;out+=min([.5]+[t_[1] for t_ in h if t_ is not None])>z[1]   # a ray may pass along the line between the shut lips, so it is tried just above and below as well
    return out,n
def hair(B):
    """grown from this head's own scalp: a knot behind for a woman, short hair for a man"""
    import womanskin,folk;SH=womanskin.SH
    if not B.m:SH.bun(B,SH.strandmat('hairm',.68,.50,.45,.30));sc.cycles_curves.shape='RIBBONS';return
    m=folk.hairmat('hm','#2c1f16','#4a3526');folk.cap(B.a,B.f,B.z,m,folk.ML);folk.fur(B,m,folk.ML,lambda c:np.c_[.0*c[:,0],1.+0*c[:,0],.35-1.0*ss(.0,.06,c[:,1])-.15*(c[:,2]<1.53)],(.018,.030),.0030,N=9000)
if __name__=='__main__':
    for i in(range(I0,min(I1,len(J))) if not PICK else PICK):
        p=J[i];t=time.time()
        for how in(('calm','smile','blink') if LIVE else('calm',)):
            for q in list(bpy.data.objects):bpy.data.objects.remove(q)
            sc.camera=None;RULE.clear();bpy.data.orphans_purge(do_recursive=True);B=whole(p);M,_=FM.measure(B,LAY['c1'],np.load('bank/rim1.npy'))
            if how=='calm':print('>>',i,p['mix'],'breaks',FM.wrong(M,p['sex']=='m'),{k:round(v,1) for k,v in M.items()},'teeth outside %d of %d'%teeth(B,LAY['c1']),flush=True)
            if how!='calm':smile(B) if how=='smile' else WL.live(B,how)
            k=p['sex']+'0';lk=mixed(LOOKS,B.mix,max(B.mix,key=B.mix.get));lk['browt']*=p.get('browhair',1);lk['browtilt']+=p.get('brow_tilt',0);person(B,'#9a9a9a',hairc='#4d4d4d',iris=('#101010','#4a4a4a','#8a8a8a'),lash=.5 if B.m else 1.2,**lk)
            if HAIR:hair(B)
            [turned(o,B) for o in bpy.data.objects if o.name.split('.')[0]=='eye'];o=bpy.data.objects['body'];o.data.materials.clear();o.data.materials.append(mat('clay',CLAY,.55,spec=.4))
            neutral(1.62,16 if BIG else 10,soft=True);z=B.e[2]-.018
            for j,a in enumerate((0,-90)):turn(a);shot(f'people/{LIST}_{i:03d}_{how}_{j}.png',0,z,3.3,372,int(PX*.92),PX,x=0 if j==0 else -.034)
        print('>> drawn',i,round(time.time()-t),'s',flush=True)
