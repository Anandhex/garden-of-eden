import sys
from PIL import Image,ImageDraw
K=sys.argv[1].split(',');H=__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/game/';n=5;o=Image.new('RGB',(n*420,-(-len(K)*2//n if 0 else -(len(K)))//n*1000))
for i,k in enumerate(K):
    for j,a in enumerate((28,88)):
        m=Image.open(H+'bust_%s_%d.png'%(k,a)).convert('RGB');ImageDraw.Draw(m).text((8,8),k,fill='white');o.paste(m,(i%n*420,i//n*1000+j*500))
o.save(H+'../busts.jpg',quality=90)
