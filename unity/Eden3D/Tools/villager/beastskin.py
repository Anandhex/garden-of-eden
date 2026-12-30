"""the last work on a beast's pictures: what each dot of its hide is (fur, bare skin, scales, horn, cloth) decides how rough, how lined and how dirty it is. gameb.py calls work()"""
import numpy as np
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,np.float32)-a)/(b-a),0,1))
_G=np.random.RandomState(5).rand(64,64,64).astype(np.float32)
def noise(p,cell):
    """a soft random number between -1 and 1 at each place, its lumps as wide as cell"""
    q=p/np.asarray(cell,np.float32);i=np.floor(q).astype(np.int32);f=(q-i).astype(np.float32);f=f*f*(3-2*f);i&=63;j=(i+1)&63;x,y,z=f.T;g=lambda a,b,c:_G[a[:,0],b[:,1],c[:,2]]
    return ((g(i,i,i)*(1-x)+g(j,i,i)*x)*(1-y)+(g(i,j,i)*(1-x)+g(j,j,i)*x)*y)*(1-z)*2+((g(i,i,j)*(1-x)+g(j,i,j)*x)*(1-y)+(g(i,j,j)*(1-x)+g(j,j,j)*x)*y)*z*2-1
def lean(full,mk,P,y,x,h,k_=1.):
    """how high each dot stands, in metres, goes into the bumps"""
    S=mk.shape[0];H=np.zeros((S,S),np.float32);H[y,x]=h
    for ax,i in((1,4),(0,5)):
        ok=np.roll(mk,-1,ax)[y,x]&np.roll(mk,1,ax)[y,x];d=np.linalg.norm(np.roll(P,-1,ax)[y,x]-np.roll(P,1,ax)[y,x],axis=1);g=np.where(ok&(d>1e-5)&(d<.03),(np.roll(H,-1,ax)[y,x]-np.roll(H,1,ax)[y,x])/np.maximum(d,1e-4),0);full[y,x,i]=np.clip(full[y,x,i]-.5*k_*np.clip(g,-.9,.9),.05,.95)
def work(full,mk,P,T,scaled,size,bone=False,wart=0):
    """full: colour, shade, bumps, metal, roughness; P: where each dot is, in metres; T: fur, cloth, horn (0 to 1 each)"""
    y,x=np.nonzero(mk);q=P[y,x].astype(np.float32);t=T[y,x];cloth=t[:,1]>.5;horn=(t[:,2]>.5)&~cloth;fur=np.where(cloth|horn,0,ss(.25,.7,t[:,0]));bare=np.where(cloth|horn,0,1-fur);s=np.clip(size/1.6,.35,1.6)
    n4=noise(q,.10*s);n1=noise(q+3,.030*s);n2=noise(q+7,.0085*s);n3=noise(q+11,.0032*s);a=full[y,x,:3];h=np.zeros(len(y),np.float32);up=q[:,2]-q[:,2].min();low=1-ss(.02*s,.30*s,up)
    a=a*(1+.09*n4+.06*n1+.05*n2)[:,None];g=a.mean(1,keepdims=True);a=a+(g-a)*(.20+.10*np.clip(n4,0,1))[:,None]   # no hide is one clean colour
    g=a.mean(1,keepdims=True);sat=1-a.min(1)/np.maximum(a.max(1),1e-3);st_=ss(.55,.92,sat)[:,None];a=(a+(g-a)*.16*st_)*(1-np.array([.26,.30,.30],np.float32)*st_);a=a*(1-.34*ss(.38,.85,g[:,0]))[:,None]*np.where((ss(.38,.85,g[:,0])>.2)[:,None],np.array([1,.975,.93],np.float32),1)   # nothing alive is as bright as paint, and white hair is a warm grey
    dust=np.array([.20,.155,.105],np.float32);d=np.clip(low*(.40+.5*n1+.3*n4)+.10*np.clip(n4+n1-.3,0,1),0,.6);a=a*(1-d[:,None])+dust*d[:,None]*(.55+.45*np.clip(g/.12,0,1.6))
    r=.80+.06*n2
    if scaled:
        r=np.where(bare+fur>.5,.50+.05*n1+.03*n2+.25*d,r);sp=ss(.25,.8,n1+.5*n4)*(1-horn)*(1-cloth);a=a*(1-.26*sp)[:,None];h+=np.where(cloth|horn,0,.00022*n2+.00012*n3)*s
    else:
        li=np.clip(1-abs(noise(q*np.array([1,1,1.5],np.float32)+21,.013*s))*(14 if bone else 4.5),0,1)*bare*(ss(.45,.75,n1+n4) if bone else .25+.75*ss(-.05,.55,n1+n4));h-=.00055*li*s;h+=bare*(.00024*n2+.00016*n3)*s;a=a*(1-.26*li)[:,None];r=r*(1-bare)+bare*np.clip(.53+.07*n2+.10*li,.40,.70)
    gr=noise(q/np.array([1,1,7],np.float32)+31,.0035*s);r=np.where(horn,.50+.07*gr+.05*n1,r);h+=np.where(horn,.00022*gr*s,0);a=np.where(horn[:,None],a*(1+.16*gr+.12*n1)[:,None],a)
    if bone:   # old bone: dry, pitted, stained brown in patches
        st=ss(.05,.8,n4+.7*n1);a=a*(1-st[:,None]*np.array([.30,.40,.52],np.float32));h-=ss(.45,.9,n3)*.0005*s;r=np.clip(r+.12,0,.8)
    if wart:   # a frog is wet, a toad dry; both are lumpy and speckled
        w1=ss(.42,.75,noise(q+51,.020*s))+.6*ss(.40,.75,noise(q+57,.010*s));h+=w1*.0030*s*wart;sp=ss(.25,.7,noise(q+61,.014*s)+.4*n1);a=a*(1-.34*sp+.20*wart*w1)[:,None];r=np.clip((.40 if wart<1 else .62)+.10*n2,.3,.8)
    if cloth.any():   # worn hide: creased, rubbed pale where it stands out, grimy at the hem
        cr=np.clip(1-abs(noise(q*np.array([1,1,.45],np.float32)+41,.011)+.5*n2)*3,0,1)*ss(-.1,.5,n1+n4);a=np.where(cloth[:,None],a*(1-.13*cr+.16*n1+.14*n4+.08*n3)[:,None],a);h+=np.where(cloth,-.00028*cr+.00035*n2+.00022*n3,0);r=np.where(cloth,.66+.07*n1+.08*cr,r)
    full[y,x,:3]=np.clip(a,.002,1);full[y,x,7]=np.clip(r,.30,.95);lean(full,mk,P,y,x,h)
