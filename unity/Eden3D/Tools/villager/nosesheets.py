"""lays the last nose and the new one side by side: grey, colour, and flat light with the brows"""
from PIL import Image as I,ImageDraw as D,ImageFont as F
f=lambda s:F.truetype('/System/Library/Fonts/Helvetica.ttc',s);im=lambda w,g,n:I.open(f'wn_{w}_{g}_{n}.png').convert('RGB');BG=(28,29,31)
T=dict(front='front',three='three-quarter, her right',three2='three-quarter, her left',side='side',below='from below',flat='front, flat even light')
def sheet(o,g,N,W=440,per=3):
    H=W*1080//900;pw=2*W+4;rows=-(-len(N)//per);s=I.new('RGB',(per*(pw+16)-16,rows*(H+58)),BG);d=D.Draw(s)
    for k,n in enumerate(N):
        x,y=k%per*(pw+16),k//per*(H+58);d.text((x+8,y+10),T[n],font=f(28),fill='white');d.text((x+W-86,y+16),'before',font=f(22),fill=(170,172,176));d.text((x+pw-58,y+16),'new',font=f(22),fill=(255,214,120))
        for j,w in enumerate(('old','new')):s.paste(im(w,g,n).resize((W,H),I.LANCZOS),(x+j*(W+4),y+50))
    s.save(o,quality=93)
sheet('woman-nose-1-grey.jpg','g',['front','three','three2','side','below']);sheet('woman-nose-2-colour.jpg','c',['front','three','three2','side','below','flat'])
a,b=im('old','c','brows'),im('new','c','brows');s=I.new('RGB',(1300,2*(560+50)),BG);d=D.Draw(s)
for k,(i,t) in enumerate(((a,'brows, before'),(b,'brows, new'))):d.text((12,k*610+10),t,font=f(28),fill='white');s.paste(i.resize((1300,560)),(0,k*610+50))
s.save('woman-nose-3-brows.jpg',quality=93)
