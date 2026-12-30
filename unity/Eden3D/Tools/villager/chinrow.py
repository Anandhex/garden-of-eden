import numpy as np
from PIL import Image as I
def chin(f):
    """how far below the picture's middle the chin ends, in mm: where the light under it has fallen by 85%"""
    a=np.asarray(I.open(f).convert('L'),float);h,w=a.shape;k=h/540;c=a[:,int(w*.485):int(w*.515)].mean(1);n=max(1,int(4*k));c=np.convolve(c,np.ones(n)/n,'same');r=np.arange(int(350*k),int(405*k));t=c[r];i=t.argmax();j=i+t[i:].argmin();v=t[i]-.85*(t[i]-t[j]);m=i+np.nonzero(t[i:j+1]<=v)[0][0];return (r[m]-h/2)/k*36/390*3300*(3.18/3.3)/540
if __name__=='__main__':
    for p,m in((0,71.684),(100,67.084)):print(p,round(chin(f'p4_{p}_0.png')+45-m,1),round((chin(f'p4_{p}_0.png')+45-m)/1.3325,1))
