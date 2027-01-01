"""the base faces, front and side: the first twelve on two sheets, the last three on a third. python3 facesheet.py <folder>"""
import sys
from PIL import Image,ImageDraw,ImageFont
F=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',30);P=sys.argv[1]+'/'
N=dict(f1='Woman 1: the dyer, approved',f2='Woman 2: round and full',f3='Woman 3: wide cheekbones',f4='Woman 4: broad nose, full lips',f5='Woman 5: old and lean',f6='Woman 6: strong square jaw',m1='Man 1: square and heavy',m2='Man 2: long, hooked nose',m3='Man 3: young and soft',m4='Man 4: broad nose, full lips',m5='Man 5: old and lean',m6='Man 6: wide cheekbones, narrow eyes',f7='Woman 7: long, high arched nose',m7='Man 7: round and heavy',m8='Man 8: lean, pointed chin')
for K_,n in(('f1 f2 f3 f4 f5 f6','women'),('m1 m2 m3 m4 m5 m6','men'),('f7 m7 m8','new')):
    C=[]
    for k in K_.split():
        a,b=(Image.open(f'b_{k}_{j}.png').convert('RGB') for j in(0,2));w,h=a.size;b=b.crop((0,0,w,h));T=Image.new('RGB',(w*2,h));T.paste(a,(0,0));T.paste(b,(w,0));ImageDraw.Draw(T).text((22,16),N[k],fill='white',font=F);C.append(T)
    w,h=C[0].size;S=Image.new('RGB',(w*2,h*((len(C)+1)//2)))
    for i,x in enumerate(C):S.paste(x,(i%2*w,i//2*h))
    S.resize((w*2*2//3,h*((len(C)+1)//2)*2//3),Image.LANCZOS).save(P+f'faces-a-{n}.jpg',quality=88)
