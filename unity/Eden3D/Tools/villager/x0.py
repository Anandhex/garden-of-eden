import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy,numpy as np
for o in bpy.data.objects:
    if o.type=='MESH':
        m=np.array(o.matrix_world);v=np.array([q.co[:] for q in o.data.vertices])@m[:3,:3].T+m[:3,3]
        print('>>',o.name,len(o.data.vertices),len(o.data.polygons),v.min(0).round(3),v.max(0).round(3),[a.name for a in o.data.attributes if not a.name.startswith('.') or 'face_set' in a.name],[x.type for x in o.modifiers])
