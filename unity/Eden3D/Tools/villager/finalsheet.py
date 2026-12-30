"""lays out the woman's finished face with its measurements"""
import json
from PIL import Image as I,ImageDraw as D,ImageFont as F
import chinrow
O=json.load(open('p5.json'));FW=133.25;f=lambda s:F.truetype('/System/Library/Fonts/Helvetica.ttc',s);im=lambda n:I.open(f'p5_{n}.png').convert('RGB');BG=(28,29,31)
s=I.new('RGB',(2700,1430),BG);d=D.Draw(s)
for k,(n,t) in enumerate((('front','front'),('three','three-quarter'),('side','side'))):s.paste(im(n).resize((896,1075),I.LANCZOS),(k*902,60));d.text((k*902+16,12),t,font=f(34),fill='white')
R=[('brow above eye centre',O['brow'],'16.9'),('gap between brows',O['gap'],'25.1'),('nose to mouth',O['nm'],'19.1'),('mouth to chin',chinrow.chin('p5_front.png')+45+O['mouth_z'],'25.5'),('mouth width',O['mw'],'32.9'),('pupil distance',60.2,'45.2')]
for j,(n,v,w) in enumerate(R):
    x,y=20+(j%2)*1350,1160+(j//2)*62;d.text((x,y),n,font=f(36),fill=(190,192,196));d.text((x+440,y),f'{v/FW*100:.1f}% of face width, {v:.1f} mm   (was {w}%)',font=f(36),fill='white')
s.save('final-face-1-views.jpg',quality=92)
s=I.new('RGB',(2206,560*2200//2600+60+806+60),BG);d=D.Draw(s);q=im('brows');q=q.resize((2206,2206*q.height//q.width),I.LANCZOS);s=I.new('RGB',(2206,60+q.height+60+804),BG);d=D.Draw(s);d.text((16,12),'both brows',font=f(34),fill='white');s.paste(q,(0,60));y=60+q.height
for k,(n,t) in enumerate((('lip','upper lip'),('lip3','upper lip from the side'))):d.text((k*1106+16,y+12),t,font=f(34),fill='white');s.paste(im(n),(k*1106,y+60))
s.save('final-face-2-closeups.jpg',quality=92);print(R,O)
