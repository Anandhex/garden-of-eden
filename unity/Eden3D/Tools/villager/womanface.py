"""where the features sit in the woman's face, set on the finished shape. Everything moves with its own skin and bone, never the hairs or the colour alone"""
from folk import *
def apart(B,pc):
    """each eye goes outward by half the growth; nothing in the socket is stretched"""
    e,R=B.e.copy(),B.R;s=e[0]*pc/100
    for v_ in('a','a1'):
        p=getattr(B,v_);x=abs(p[:,0]);y,z=p[:,1],p[:,2]-e[2];sil=np.max(x[(abs(z)<.006)&(y<e[1]+.055)&(y>e[1]+.02)])
        i0,o0=e[0]-1.24*R,e[0]+1.60*R;D=np.sqrt((np.maximum(0,i0-x)/i0)**2+(np.maximum(0,-z-1.30*R)/.021)**2+(np.maximum(0,x-o0)/max(.012,sil-.001-o0))**2+(np.maximum(0,z-.026)/.036)**2);w=(1-ss(0,1,D))*(1-ss(e[1]+.016,e[1]+.050,y));q=p.copy();q[:,0]+=np.sign(p[:,0])*w*s;setattr(B,v_,q)
    B.e=e+[s,0,0];B.apart=s;return s
def settle(B,t,chin=0.,brow=None):
    """t from 0 to 1: brows with the brow bone lower and nearer, the lid fold a little lower with them, the mouth higher and wider, larger pupils, quieter green and pink"""
    e=B.e;bt=t if brow is None else brow;BD,BI,MU,MW=.0050*bt,.0028*bt,.0046*t,.10*t
    for v_ in('a','a1'):
        p=getattr(B,v_);x=abs(p[:,0]);sg=np.sign(p[:,0]);y=p[:,1];z=p[:,2]-e[2];q=p.copy()
        fr=(1-ss(e[1]+.012,e[1]+.045,y))*(1-ss(.054,.069,x))   # the front of the face only, fading out before the temples
        rr=np.hypot(x-e[0],z)/B.R;d=np.interp(z+.008*ss(1.36,2.4,rr)*ss(.037,.050,x)*(1-ss(.012,.030,z)),[.0058,.0085,.0125,.0165,.0290,.0400,.0540,.0680],[0,.17,.52,.90,1.,.72,.26,0]);d=ss(0,1,d)*.35+d*.65
        q[:,2]-=BD*d*fr;q[:,0]-=sg*BI*ss(.0095,.0190,z)*(1-ss(.030,.056,z))*fr*ss(.002,.012,x)
        lx=ss(.0185,.0310,x);za=-.0468+.0168*lx;zb=-.0600-.0060*lx;u=np.clip((za-z)/(za-zb),0,1);m=(.55*u*u*(3-2*u)+.45*u**1.25)*ss(-.1030,-.0830,z)*(1-ss(-.092,-.076,y))*(1-ss(.0310,.0500,x));q[:,2]+=MU*m;q[:,0]+=sg*MW*np.minimum(x,.0330)*m
        q[:,2]-=chin*ss(-.0880,-.1000,z)*(1-ss(-.108,-.080,y))*(1-ss(.020,.046,x))
        setattr(B,v_,q)
    B.browdown,B.browin,B.calm=BD,BI,t
def even(B,w,k):
    """lets the skin settle like a stretched sheet where w says so, on the finest faces and the coarse ones alike"""
    for v_,f_ in(('a','f'),('a1','f1')):
        p=getattr(B,v_).copy();f=getattr(B,f_);Z=B.z if v_=='a' else B.c1;E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];W=w(Z);on=W>1e-4;E=E[on[E].any(1)];n=len(p);dg=np.maximum(np.bincount(E[:,0],minlength=n)+np.bincount(E[:,1],minlength=n),1);it=k if v_=='a' else max(1,k//16)
        for _ in range(it):
            q=np.stack([np.bincount(E[:,0],p[E[:,1],j],n)+np.bincount(E[:,1],p[E[:,0],j],n) for j in range(3)],1)/dg[:,None];p[on]+=(q-p)[on]*W[on,None]*.9
        setattr(B,v_,p)
def repair(B):
    """the last small repairs: the swelling under the nose laid flat with a soft groove in its middle, and the hollows beside the bridge of the nose filled a little"""
    e=B.e
    def lip(Z):   # from just above the edge of the lip, which keeps its bow, up to the foot of the nose
        ax=abs(Z[:,0]);q=np.clip(ax/.0315,0,1);top=1.3762+2.5*ax**2+(.0165-.0022*np.exp(-(ax/.0060)**2))*(1-q**2.4);return ss(.0012,.0042,Z[:,2]-top)*(1-ss(1.3985,1.4025,Z[:,2]))*(1-ss(.016,.026,ax))*(Z[:,1]<-.110)
    even(B,lip,350)
    for v_ in('a','a1'):
        p=getattr(B,v_);x=p[:,0];ax=abs(x);y=p[:,1];z=p[:,2]-e[2];q=p.copy();w=lip(B.z if v_=='a' else B.c1)
        q[:,1]+=w*(1.25*.00095*np.exp(-(x/.0031)**2)-.00025*np.exp(-((ax-.0060)/.0024)**2))
        rr=np.linalg.norm(np.c_[ax,y,p[:,2]]-e,axis=1)/B.R;h=np.exp(-((ax-.0165)/.0062)**2-((z-.0085)/.0095)**2)*ss(1.28,1.75,rr)*(y<-.10);q[:,1]-=.0030*h;setattr(B,v_,q)
    B.browthin=.85;B.hollow=.45;B.evenskin=1
