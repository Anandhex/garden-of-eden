import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from studio import *
bpy.context.view_layer.update();o=bpy.data.objects['GEO-body_male_stylized'];e=[bpy.data.objects[o.name+'.eye.'+s] for s in 'LR']
def W(x):
    m=np.array(x.matrix_world);v=np.array([q.co[:] for q in x.data.vertices]);return v@m[:3,:3].T+m[:3,3]
M=W(o);cx=(M[:,0].min()+M[:,0].max())/2;H=M-[cx,0,0];E=[W(x)-[cx,0,0] for x in e];f=np.array([p.vertices[:] for p in o.data.polygons]);F=np.load(OUT+'base.npz')
print('>> same',(f==F['f']).all(),H.min(0).round(3),H.max(0).round(3));print('>> eyes',[((x.min(0)+x.max(0))/2).round(4).tolist() for x in E],np.ptp(E[0],axis=0).round(4))
np.savez(OUT+'base_m.npz',v=H);v=F['v']
for n,c in dict(nose=(0,-.164,1.417),mouth=(0,-.143,1.377),mcorner=(.03,-.13,1.377),chin=(0,-.13,1.34),jaw=(.075,-.05,1.36),top=(0,0,1.613),ear=(.09,-.012,1.44),neckf=(0,-.052,1.29),shoulder=(.135,.01,1.27),elbow=(.235,.01,1.06),wrist=(.325,-.012,.875),waist=(.088,-.02,1.03),hip=(.14,0,.85),crotch=(.0,-.02,.79),knee=(.085,-.05,.47),ankle=(.07,-.02,.1),toe=(.08,-.17,.01),armpit=(.12,.01,1.17),bust=(.05,-.12,1.15)).items():
    i=np.linalg.norm(v-c,axis=1).argmin();print('>>',n,v[i].round(3).tolist(),H[i].round(3).tolist())
