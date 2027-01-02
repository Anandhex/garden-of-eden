"""the last touch on a bird's baked picture: specks where a ray found nothing are filled, the feathers' light and dark comes out as in the finished model, and the strong colours keep their strength under the game's light"""
import numpy as np
def blur(A,r):
    """a mean over a square, three times, which is as good as round"""
    for _ in range(3):
        for ax in(0,1):
            P=np.concatenate([np.repeat(np.take(A,[0],ax),r+1,ax),A,np.repeat(np.take(A,[-1],ax),r,ax)],ax);C=np.cumsum(P,ax,dtype=np.float64);n=A.shape[ax];A=((np.take(C,range(2*r+1,2*r+1+n),ax)-np.take(C,range(0,n),ax))/(2*r+1)).astype(np.float32)
    return A
def bird(C,soft,warm=.55,crisp=1.1):
    """C: linear colours; soft: where there is plumage"""
    w=soft.astype(np.float32)[...,None];m=lambda A,r:blur(A*w,r)/(blur(w,r)+1e-4);L=lambda A:A@np.array([.3,.59,.11],np.float32)
    lo=m(C,5);bad=soft&(L(C)<.50*L(lo));bad=blur(bad[...,None].astype(np.float32),1)[...,0]>.04;ok=(soft&~bad).astype(np.float32)[...,None];C=np.where((bad&soft)[...,None],blur(C*ok,4)/(blur(ok,4)+1e-4),C)
    l0=L(m(C,7));l1=L(m(C,1));C=C*(w*np.clip((l1/(l0+1e-4))**crisp,.72,1.35)[...,None]+1-w)
    g=C[...,0]/(C[...,2]+.004);o=np.clip((g-3.0)/1.6,0,1)*soft;o=(o*o*(3-2*o))[...,None]   # only the robin's orange is so far from grey: between real feathers light is thrown to and fro and grows redder each time, which a flat picture cannot do
    return C*(1-o*warm*np.array([-.55,-.10,1.20],np.float32)),bad.sum(),o.sum()
