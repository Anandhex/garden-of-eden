# python3 seam.py kind...: takes the black of hidden parts out of the shading of beasts already painted (gameb.py now does it itself)
import sys,numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt as near,uniform_filter as soft
T='/Users/anandpatil/Documents/Projects/web/game/llm-game/.claude/worktrees/better-models/unity/Eden3D/Assets/Eden/Resources/Eden/Textures/beast_%s_c.png'
for k in sys.argv[1:]:
    c=np.array(Image.open(T%k));a=c[...,3]/255.;bad=a<.42;_,(y,x)=near(bad,return_indices=True)
    b=np.where(bad,soft(a[y,x],5),a);c[...,3]=(np.clip(b,.42,1)*255).astype(np.uint8);Image.fromarray(c).save(T%k);print(k,bad.mean().round(3))
