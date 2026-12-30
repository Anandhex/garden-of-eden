neutral(1.75,(48 if 'full' in A_ else 14),soft=True);sc.cycles_curves.shape='RIBBONS';q=[k for k in bpy.data.materials if k.name.startswith('bg')][-1].node_tree.nodes['Principled BSDF'];q.inputs['Base Color'].default_value=(.21,.213,.217,1);q.inputs['Emission Color'].default_value=(.075,.077,.08,1);sc.view_settings.exposure=.72;bpy.context.view_layer.update();orcskin_=1
eyelight()
e0=[o for o in bpy.data.objects if o.name.startswith('eye')];ep=np.mean([list(v.co) for o in e0 for v in list(o.data.vertices)[::50]],0);print('>> eyes at',np.round(ep,3))
l=area((ep[0]-.55,ep[1]-1.9,ep[2]-.10),tuple(ep),17,1.0,(1,.97,.93));area((ep[0]-.45,ep[1]-1.7,ep[2]+.35),tuple(ep),2.6,.16,(1,.98,.95))   # soft light on the face from a little below the brow, so it reaches the eyes
turn(0);HL,HR=R.M[(1,'h')][2],R.M[(-1,'h')][2];hc=(np.array(R.M[(1,2,0)][2])+np.array(R.M[(-1,2,0)][2]))/2
VW=dict(front=(0,(0,-.1,1.32),(6.9,88,760,1300)),three=(-35,(0,-.1,1.32),(6.9,88,760,1300)),three2=(35,(0,-.1,1.32),(6.9,88,760,1300)),side=(-90,(0,-.2,1.32),(6.9,88,760,1300)),back=(180,(0,-.1,1.32),(6.9,88,760,1300)),
 hands=(-15,tuple(hc),(2.6,240,1000,1000)),hands2=(35,tuple(hc),(2.6,240,1000,1000)),hands3=(100,tuple(hc),(2.6,240,1000,1000)),collar=(-12,(ep[0]*.6,ep[1]+.10,ep[2]-.17),(2.9,170,1000,1000)),belt=(-18,(.04,-.05,.955),(2.9,165,1000,1000)),boots=(-24,(-.02,-.10,.20),(2.9,150,1000,1000)),kside=(-90,(0,0,.80),(2.9,165,1000,1000)),arm=(-60,(0,-.1,1.25),(2.9,150,1000,1000)),flag=(0,(-.2,-.3,2.25),(4.2,150,1000,1000)),pinky=(35,tuple(np.array(HL)-[0,0,.03]),(2.6,520,1000,1000)),jaw=(-60,(ep[0],ep[1]+.03,ep[2]-.12),(2.6,420,1000,1000)),eyes=(-8,tuple(ep),(2.6,900,1000,560)),face=(-8,tuple(ep-[0,0,.03]),(2.9,260,1000,1000)),body=(0,(0,-.1,1.10),(4.2,120,1000,1000)))
W_=[q for q in A_ if q in VW] or ['front','side','three','three2'];N_=[];SC=1 if 'full' in A_ else .55
for k in W_:
    a,p,(d,l_,w,h)=VW[k];turn(a);c=mathutils.Matrix.Rotation(math.radians(a),3,'Z')@V(p);n_=f'st_{k}.png';shot(n_,0,c.z,d,l_,int(w*SC),int(h*SC),x=c.x);N_.append(n_);tk(k)
if 'game' in A_:turn(-28);shot('st_game.png',0,1.42*.79,5.73*.79,22.7,1600,900,up=1.77*.79)
if N_:tile('st.jpg',N_,min(4,len(N_)))
print('>> done',flush=True)
