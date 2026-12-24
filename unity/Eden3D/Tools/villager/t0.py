import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from studio import *
o=bpy.data.objects['GEO-body_female_stylized'];e=[bpy.data.objects[o.name+'.eye.'+s] for s in 'LR']
bpy.context.view_layer.update()
def W(x):
    m=np.array(x.matrix_world);v=np.array([q.co[:] for q in x.data.vertices]);return v@m[:3,:3].T+m[:3,3]
M=W(o);cx=(M[:,0].min()+M[:,0].max())/2;H=M-[cx,0,0];E=[W(x)-[cx,0,0] for x in e]
print('EYES',[((x.min(0)+x.max(0))/2).round(4) for x in E],[np.ptp(x,axis=0).round(4) for x in E])
at=o.data.attributes['.sculpt_face_set'];fs=np.zeros(len(at.data),int);at.data.foreach_get('value',fs)
for k in np.unique(fs):
    if k<250 or k in(359,):
        P=np.concatenate([H[list(o.data.polygons[i].vertices)] for i in np.nonzero(fs==k)[0]]);P=P[P[:,0]>=-1e-4];print('SET',k,P.min(0).round(3),P.max(0).round(3))
F=H[(abs(H[:,0])<.0015)&(H[:,2]>1.28)&(H[:,1]<.02)];F=F[np.argsort(-F[:,2])];print('PROFILE',F[:,1:].round(3).tolist())
np.savez('base.npz',v=H,f=np.array([p.vertices[:] for p in o.data.polygons]),fs=fs,eL=E[0],eR=E[1],ef=np.array([list(p.vertices)+[-1]*(4-len(p.vertices)) for p in e[0].data.polygons]))
for q in list(bpy.data.objects):
    if q not in [o]+e:bpy.data.objects.remove(q)
D=np.load('base.npz')
for q in [o]+e:bpy.data.objects.remove(q)
C=np.random.RandomState(3).rand(400,3)*.7+.2
b=obj('b',H,D['f'],mat('g',(.6,.45,.38),.5,vc='Col'));ca=b.data.color_attributes.new('Col','BYTE_COLOR','CORNER');ca.data.foreach_set('color',np.repeat(np.c_[C[fs%400],np.ones(len(fs))],4,0).ravel())
for x in E:obj('e',x,[ [i for i in q if i>=0] for q in D['ef']],mat('e',(.9,.9,.9),.2))
studio(False)
for i,a in enumerate((0,40,90)):shot(f't{i}.png',a,1.45,1.35)
tile('t.jpg',['t0.png','t1.png','t2.png'],3)
