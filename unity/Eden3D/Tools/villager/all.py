import sys,time;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from cloth import *
T0=time.time();tk=lambda s:print('>>',s,round(time.time()-T0,1),flush=True)
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
v,a,f,z=build_head();o=obj('body',a,f,mat('skin',vc='Col',rough=.48,sss=.18));c,m=skin(z);vcol(o,c);tk('body')
R=R0*P['eye']
for s in(-1,1):eyeball(s,R,(0,-s*.02))
features(a,f,R,'#3a170b')
S=braid_hair(a,f,z,hairmat('hairm','#3d1409','#a84e22'),mat('rib',lin('#4f7a80'),.6));tk('hair')
col=o.modifiers.new('col','COLLISION');o.collision.thickness_outer=.004;o.collision.cloth_friction=8
Ts=Torso(S);linen=fabric('linen','#efe4cf',.9);wool=fabric('wool','#b5762b',.9,vc='Col');apr=fabric('apr','#e9dcc3',.9,vc='Col');green=fabric('green','#4d6b45',.8,600,.2);trim=mat('trim',lin('#2f4430'),.7);lea=fabric('lea','#6b3d22',.45,260,.15,0);lea2=fabric('lea2','#53301d',.42,260,.15,0);brass=mat('br',lin('#c79a4a'),.28);brass.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=1;cord=mat('cord',lin('#d9c08a'),.7)
blouse(v,linen,linen);tk('blouse');bodice(Ts,green,trim,cord,linen);q=skirt(Ts,wool,apr,trim);tk('skirt');belt(Ts,q,lea,brass);boots(v,lea2,mat('sole',lin('#2a1a12'),.8),cord);tk('boots')
o.modifiers.remove(o.modifiers['col'])
studio(True,32);bpy.ops.wm.save_as_mainfile(filepath=OUT+'girl.blend')
sheet('f',(0,40,90,180),.83,4.9,420,900,lens=85);tk('full')
sheet('h',(0,35),1.40,1.45,640,700);tk('done')
