"""the people of a list in one sheet, front and side, each with its number. python3 grid.py <list> <from> <to> <in a row> <out> [width of one head]"""
import sys
from PIL import Image,ImageDraw,ImageFont
n,a,b,c,out=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),sys.argv[5];W=int(sys.argv[6]) if len(sys.argv)>6 else 200
H=int(W*300/276*.9);S=Image.new('RGB',(c*2*W,-(-(b-a)//c)*H),'#888');D=ImageDraw.Draw(S);F=ImageFont.load_default(13)
for i in range(a,b):
    x,y=(i-a)%c*2*W,(i-a)//c*H
    for j in(0,1):
        p=Image.open(f'people/{n}_{i:03d}_calm_{j}.png').convert('RGB');w,h=p.size;S.paste(p.crop((0,int(h*.06),w,int(h*.96))).resize((W,H),3),(x+j*W,y))
    D.text((x+5,y+4),str(i+1),fill='#eee',font=F)
S.save(out,quality=90);print(S.size)
