neutral(1.62,(48 if 'full' in A_ else 14),soft=True);sc.cycles_curves.shape='RIBBONS';bpy.context.view_layer.update();eyelight();[bpy.data.objects.remove(q) for q in list(bpy.data.objects) if q.name.startswith('COL')]
HD={sd:np.mean([R.M[(sd,i,1)][2] for i in range(1,5)],0) for sd in(-1,1)};ep=np.mean([list(v.co) for o in bpy.data.objects if o.name.startswith('eye') for v in list(o.data.vertices)[::50]],0)
fb=lambda a:(a,(0,-.02,.865),(6.2,122,760,1300))
VW=dict(front=fb(0),three=fb(-35),three2=fb(35),side=fb(-90),back=fb(180),vest=(-14,(-.02,-.1,1.10),(2.8,190,1000,1000)),lace=(0,(-.035,-.12,1.07),(2.7,480,1000,1000)),sleeve=(-52,tuple(np.array(R.M[(-1,'f')][2])+[0,0,.06]),(2.8,230,1000,1000)),sleeve2=(48,tuple(np.array(R.M[(1,'f')][2])+[0,0,.06]),(2.8,230,1000,1000)),handr=(68,tuple(HD[-1]),(2.6,430,1000,1000)),handr2=(-20,tuple(HD[-1]),(2.6,430,1000,1000)),handl=(-68,tuple(HD[1]),(2.6,430,1000,1000)),handl2=(12,tuple(HD[1]),(2.6,430,1000,1000)),nails=(-60,tuple(np.array(R.M[(1,2,2)][2])),(2.6,1100,1000,1000)),belt=(20,(0,-.08,.93),(2.8,210,1000,1000)),apron=(-8,(0,-.1,.62),(2.9,130,1000,1000)),hem=(-18,(0,-.05,.18),(2.9,170,1000,1000)),fface=(0,tuple(ep-[0,0,.045]),(3.3,390,900,1080)),fthree=(-38,tuple(ep-[0,0,.045]),(3.3,390,900,1080)),feyes=(-6,tuple(ep+[0,0,.004]),(3.0,1000,1300,560)),bust=(-14,(ep[0],ep[1]+.03,ep[2]-.09),(2.9,190,1000,1100)))
N_=[];SC=1 if 'full' in A_ else .55
for k in [q for q in A_ if q in VW] or ['front','three','side','handr']:
    a,p,(d,l_,w,h)=VW[k];turn(a);c=mathutils.Matrix.Rotation(math.radians(a),3,'Z')@V(p);n_=f'sw_{k}{"_"+EX if EX else ""}.png';shot(n_,0,c.z,d,l_,int(w*SC),int(h*SC),x=c.x);N_.append(n_);tk(k)
if 'game' in A_:turn(-28);shot('sw_game.png',0,.95,5.73,48,1600,900,up=1.77)
print('>> done',flush=True)
