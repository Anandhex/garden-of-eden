"""the old orc's neutral face, his smile and his shut eyes, in colour: b.sh orcface.py neutral|smile|blink[,full],view,view"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
s=open('stand.py').read();AR=sys.argv[-1].split(',');sys.argv[-1]='orc,re';exec(s[:s.index("R=Rig(B);tk('joints')")])
import orclive as L
body=bpy.data.objects['body'];A0=B.a.copy();co=lambda o:np.array([list(o.matrix_world@v.co) for v in o.data.vertices])
if AR[0]!='neutral':
    L.live(B,AR[0]);d=B.a-A0;v=np.zeros(len(A0)*3);body.data.vertices.foreach_get('co',v);print('>> body as kept',np.abs(v.reshape(-1,3)-A0).max().round(5));body.data.vertices.foreach_set('co',(v.reshape(-1,3)+d).ravel());body.data.update();L.follow(B,A0,[o for o in bpy.data.objects if o.name.split('.')[0] in('lash','wet','brow','scar')])
for o in list(bpy.data.objects):   # only the head and what lies round the neck
    if o.type in('MESH','CURVES') and o.name.split('.')[0] in('kilt','trousers','belt','patch','gash','kiltstitch','bootleg','bootcuff','bt','sole','welt','insole','instep','strapring','bracer','braceredge','nail','hole','keeper','belttail'):bpy.data.objects.remove(o)
neutral(1.75,(48 if 'full' in AR else 14),soft=True);sc.cycles_curves.shape='RIBBONS';q=[k for k in bpy.data.materials if k.name.startswith('bg')][-1].node_tree.nodes['Principled BSDF'];q.inputs['Base Color'].default_value=(.23,.233,.237,1);q.inputs['Emission Color'].default_value=(.095,.098,.102,1);sc.view_settings.exposure=.20;sc.view_settings.look='AgX - Medium High Contrast'
for k in bpy.data.objects:
    if k.type=='LIGHT' and k.location.x>4:k.data.energy*=.55
eyelight();ep=np.array([0,B.e[1],B.e[2]]);area((ep[0]-.55,ep[1]-1.9,ep[2]-.10),tuple(ep),8,1.0,(1,.97,.93));area((ep[0]-.45,ep[1]-1.7,ep[2]+.35),tuple(ep),2.6,.16,(1,.98,.95))
VW=dict(front=(0,(0,-.05,1.555),(2.9,300,1000,1000)),three=(-35,(0,-.05,1.555),(2.9,300,1000,1000)),three2=(35,(0,-.05,1.555),(2.9,300,1000,1000)),eyes=(-8,tuple(ep),(2.6,900,1400,700)))
SC=1 if 'full' in AR else .6
for k in [q for q in AR if q in VW] or ['front','three']:
    a,p,(d,l_,w,h)=VW[k];turn(a);c=mathutils.Matrix.Rotation(math.radians(a),3,'Z')@V(p);shot(f'of_{AR[0]}_{k}.png',0,c.z,d,l_,int(w*SC),int(h*SC),x=c.x);tk(k)
