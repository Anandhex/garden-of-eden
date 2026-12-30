"""lays out the orc's second set: four views, the hands, banner and fit, and the game distance"""
from PIL import Image as I,ImageDraw as D,ImageFont as F
f=lambda s:F.truetype('/System/Library/Fonts/Helvetica.ttc',s);im=lambda n:I.open(f'st_{n}.png').convert('RGB')
def grid(o,L,n,w):
    q=[im(a) for a,_ in L];h=max(w*i.height//i.width for i in q);r=-(-len(L)//n);s=I.new('RGB',(n*(w+6)-6,r*(h+6)-6),(28,29,31));d=D.Draw(s)
    for k,((a,t),i) in enumerate(zip(L,q)):x,y=k%n*(w+6),k//n*(h+6);s.paste(i.resize((w,w*i.height//i.width),I.LANCZOS),(x,y));d.text((x+14,y+10),t,font=f(26),fill='white',stroke_width=2,stroke_fill=(30,30,30))
    s.save(o,quality=92)
grid('orc-c-1-full-body.jpg',[('front','front'),('three','three-quarter'),('side','side'),('back','back')],4,700)
grid('orc-c-2-hands.jpg',[('handlow','lower hand, fingers'),('handlow2','lower hand, back'),('handup2','upper hand, fingers'),('handup','upper hand, thumb')],2,1000)
grid('orc-c-3-details.jpg',[('flag','banner'),('face','face'),('eyes','eyes and tear ducts'),('belt','belt'),('arm','bracers'),('boots','boots and soles')],3,800)
g=im('game');c=g.crop((640,60,1130,760)).resize((735,1050),I.LANCZOS);s=I.new('RGB',(1600+741,1050),(28,29,31));s.paste(g.resize((1600,900)),(0,75));s.paste(c,(1606,0));d=D.Draw(s);d.text((14,14),'game camera: 6 m away, same angle and lens',font=f(30),fill='white');d.text((1620,14),'the same, enlarged',font=f(30),fill='white');s.save('orc-c-4-game-distance.jpg',quality=92)
