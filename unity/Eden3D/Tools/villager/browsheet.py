"""lays out the woman's brows: the straight ones, and two amounts of curve"""
from PIL import Image as I,ImageDraw as D,ImageFont as F
f=lambda s:F.truetype('/System/Library/Fonts/Helvetica.ttc',s);w=800;R=[('front',960),('three',960),('brows',345)];s=I.new('RGB',(3*w+12,sum(h for _,h in R)+12),(28,29,31));d=D.Draw(s)
for i,(c,t) in enumerate((('close38','3 as you saw it'),('close38arch1.4','A: soft curve'),('close38arch2.2','B: stronger curve'))):
    y=0
    for n,h in R:s.paste(I.open(f'wn_new{c}_c_{n}.png').convert('RGB').resize((w,h),I.LANCZOS),(i*(w+6),y));y+=h+6
    d.text((i*(w+6)+14,12),t,font=f(36),fill='white',stroke_width=2,stroke_fill=(30,30,30))
s.save('woman-brows-curved.jpg',quality=93)
