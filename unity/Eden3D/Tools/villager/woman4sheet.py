"""lays out the woman's fourth stage: her face at rest, in a smile and in a blink"""
from PIL import Image as I,ImageDraw as D,ImageFont as F
f=lambda s:F.truetype('/System/Library/Fonts/Helvetica.ttc',s);im=lambda n:I.open(f'sw_{n}.png').convert('RGB')
R=[('fface',1080),('fthree',1080),('feyes',388)];w=900;s=I.new('RGB',(3*w+12,sum(h for _,h in R)+12),(28,29,31));d=D.Draw(s)
for i,(e,t) in enumerate((('','at rest'),('_smile','smile'),('_blink','blink'))):
    y=0
    for n,h in R:g=im(n+e);s.paste(g.resize((w,w*g.height//g.width),I.LANCZOS).crop((0,0,w,h)),(i*(w+6),y));y+=h+6
    d.text((i*(w+6)+18,14),t,font=f(36),fill='white')
s.save('woman-s4-expressions.jpg',quality=92)
