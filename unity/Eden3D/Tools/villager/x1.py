import sys,os;H=os.path.dirname(os.path.abspath(__file__))+'/';import bpy,numpy as np
def W(o,lev=2):
    for m in o.modifiers:
        if m.type=='MULTIRES':m.levels=min(lev,m.total_levels);print('>> levels',m.total_levels)
    dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg);me=e.to_mesh();m=np.array(o.matrix_world);v=np.zeros(len(me.vertices)*3);me.vertices.foreach_get('co',v);v=v.reshape(-1,3)@m[:3,:3].T+m[:3,3]
    me.calc_loop_triangles();t=np.zeros(len(me.loop_triangles)*3,int);me.loop_triangles.foreach_get('vertices',t);return v,t.reshape(-1,3)
bpy.context.view_layer.update()
for s in('male','female'):
    o=bpy.data.objects['GEO-body_%s_realistic'%s];v,t=W(o);E=[W(bpy.data.objects[o.name+'.eye.'+q])[0] for q in'LR'];cx=(E[0].mean(0)[0]+E[1].mean(0)[0])/2
    v[:,0]-=cx
    for q in E:q[:,0]-=cx
    print('>>',s,len(v),v.min(0).round(4),v.max(0).round(4),[((q.min(0)+q.max(0))/2).round(4) for q in E],np.ptp(E[0],axis=0).round(4))
    np.savez(H+'real_%s.npz'%s[0],v=v,t=t,eL=E[0],eR=E[1])
