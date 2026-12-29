"""the fine grain of skin, which repeats: bumps in red and green, how deep in blue, fine down in alpha. usage: python3 skintile.py out.png"""
import sys,numpy as np
from PIL import Image
from scipy.spatial import cKDTree as KD
from scipy.ndimage import gaussian_filter as B
N=512;rs=np.random.RandomState(2);n=30;g=np.stack(np.meshgrid(np.arange(n),np.arange(n)),-1).reshape(-1,2)+rs.uniform(.08,.92,(n*n,2));g/=n   # one pore to each cell, 30 across
y,x=np.mgrid[0:N,0:N];q=np.c_[x.ravel(),y.ravel()]/N;d,i=KD(g,boxsize=1).query(q,3);sz=rs.uniform(.5,1.3,n*n)
pore=np.exp(-(d[:,0]*n/(.20*sz[i[:,0]]))**2).reshape(N,N);cell=np.clip((d[:,1]-d[:,0])*n/.22,0,1).reshape(N,N)
w=lambda s:(lambda a:(a-a.mean())/a.std())(B(rs.rand(N,N),s,mode='wrap'))
h=-1.0*pore*(.75+.25*w(9))+.42*cell**.6+.10*w(1.2)+.16*w(4)
gx=(np.roll(h,-1,1)-np.roll(h,1,1))*2.1;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*2.1;z=np.sqrt(gx**2+gy**2+1)
o=np.stack([.5-.5*gx/z,.5-.5*gy/z,np.clip(1-.75*pore-.22*(1-cell),0,1),np.clip(.5+.16*w(1.0),0,1)],-1);Image.fromarray((o[::-1]*255).astype(np.uint8),'RGBA').save(sys.argv[1])
