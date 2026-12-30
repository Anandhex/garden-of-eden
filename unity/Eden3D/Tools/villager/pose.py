from parts import *
LOW=('skirt','skirthem','apron','apronedge','apronlow','apronlowhem','tunicskirt','tunicskirthem','pouch','flap','flapedge','strap','belt','beltedge','belttail','hole','baldric')
HEADN=('wet','hair','beard','brow','lash','eye','iris','cornea','tie','cap','tusk')
def pose(B,drop=(16,12),elbow=(14,22),twist=8,head=(8,-3,2),sway=.010,lean=0):
    """bend the finished person with ordinary joint weights: the same thing the game's skeleton will do"""
    from mathutils import kdtree
    c=B.c1;fv=np.zeros(len(c),bool);fv[np.unique(B.f1[np.isin(B.fs1,[262,263])])]=1;ax=abs(c[:,0]);s=arm_s(c);far=(s>.10)&(ax>.15)&(c[:,2]<1.25);hand=far&(np.isin(B.fs1,[259,260,6,258,46,256,257,288,29])@np.ones(1) if 0 else far)
    # arm weight: 0 on the chest, 1 past the shoulder; legs and hips never follow
    body=np.zeros(len(c),bool);body[np.unique(B.f1[np.isin(B.fs1,[259,6,258,46,256,257,288])])]=1;wa=ss(-.012,.050,s)*ss(.098,.135,ax);wa=np.where(body&~fv&(c[:,2]<1.10),0,wa);wa[(ax>.24)]=1;wa[c[:,2]<.60]=0
    for _ in range(3):wa=nbmean(wa,B)
    we=ss(.195,.250,s)*wa
    ej={};b=B.a1
    kd=kdtree.KDTree(len(b));[kd.insert(V(p),i) for i,p in enumerate(b)];kd.balance()
    def cen(m):
        assert m.any(),'empty joint';return b[m].mean(0)
    J={}
    for sd in(-1,1):m=(c[:,0]*sd>0)&(ax>.118)&(c[:,2]>.95);J[sd]=(cen(m&(abs(s-.02)<.02)&(c[:,2]>1.15)),cen(m&fv&(abs(s-.222)<.02)))
    print('>> joints',J[1],[float(np.isnan(x).sum()) for x in(wa,we)])
    nk=cen((abs(c[:,2]-1.315)<.02)&(ax<.08));R=mathutils.Matrix.Rotation;bpy.context.view_layer.update()
    for o in list(bpy.data.objects):   # single hairs go with the head
        if o.type!='CURVES':continue
        c_=o.data.position_data;Q=np.zeros(len(c_)*3,np.float32);c_.foreach_get('vector',Q);Q=Q.reshape(-1,3).astype(float);wh=ss(nk[2]-.10,nk[2]+.04,Q[:,2]);Rm=R(math.radians(head[0]),3,'Z')@R(math.radians(head[1]),3,'X')@R(math.radians(head[2]),3,'Y');Q=Q+(((Q-nk)@np.array(Rm).T+nk)-Q)*wh[:,None];Q[:,0]+=sway*np.sin(np.clip((Q[:,2]-.05)/(nk[2]-.05),0,1.0)*math.pi);c_.foreach_set('vector',Q.astype(np.float32).ravel());o.data.update_tag()
    for o in list(bpy.data.objects):
        if o.type!='MESH' or o.name.startswith(('bg','COL')):continue
        n=len(o.data.vertices);P=np.zeros(n*3);o.data.vertices.foreach_get('co',P);P=P.reshape(-1,3);M=np.array(o.matrix_world);P=P@M[:3,:3].T+M[:3,3];nm=o.name.split('.')[0];Q=P.copy()
        if nm.startswith(HEADN) :wA=np.zeros(n);wE=wA;wh=ss(nk[2]-.10,nk[2]+.04,P[:,2])
        elif nm in LOW:wA=np.zeros(n);wE=wA;wh=wA
        else:
            wA=np.zeros(n);wE=np.zeros(n)
            for i,p in enumerate(P):
                h=kd.find_n(V(p),4);d=np.array([1/(q[2]+1e-4)**2 for q in h]);d/=d.sum();j=[q[1] for q in h];wA[i]=d@wa[j];wE[i]=d@we[j]
            wh=ss(nk[2]-.02,nk[2]+.05,P[:,2]) if nm=='body' else 0*wA
        for k,sd in enumerate((-1,1)):
            m=P[:,0]*sd>0;sh,el=J[sd]
            def rot(Q,piv,Mx,w):T=(Q-piv)@np.array(Mx).T+piv;return Q+(T-Q)*w[:,None]
            Q=rot(Q,el,R(math.radians(-elbow[k]),3,'X') ,wE*m)          # forearm forward
            Q=rot(Q,sh,R(math.radians(sd*drop[k]),3,'Y'),wA*m)         # arm down to the side
        Rm=R(math.radians(head[0]),3,'Z')@R(math.radians(head[1]),3,'X')@R(math.radians(head[2]),3,'Y');Q=Q+(((Q-nk)@np.array(Rm).T+nk)-Q)*wh[:,None]
        Q[:,0]+=sway*np.sin(np.clip((Q[:,2]-.05)/(nk[2]-.05),0,1.0)*math.pi)
        if lean:   # the back bends forward from the hips up; the arms go with the shoulders
            zt=np.linspace(.90,1.90,200);th=math.radians(lean)*ss(.92,1.30,zt);cy=-np.r_[0,np.cumsum(np.sin(th[:-1])*np.diff(zt))];cz=.90+np.r_[0,np.cumsum(np.cos(th[:-1])*np.diff(zt))];h=np.where(Q[:,2]>.90,Q[:,2],.90)
            h=np.maximum(h,wA*J[1][0][2]);h=np.minimum(h,1.89);T_=np.interp(h,zt,th);r=Q[:,2]-h;y_=Q[:,1].copy();Q[:,1]=np.interp(h,zt,cy)-np.sin(T_)*r+np.cos(T_)*y_;Q[:,2]=np.interp(h,zt,cz)+np.cos(T_)*r+np.sin(T_)*y_
        if np.isnan(Q).any():print('>> nan',nm)
        Q=(Q-M[:3,3])@np.linalg.inv(M[:3,:3]).T;o.data.vertices.foreach_set('co',Q.ravel());o.data.update()
def nbmean(w,B):
    if not hasattr(B,'E1'):f=B.f1;e=np.sort(np.concatenate([f[:,[i,(i+1)%4]] for i in range(4)]),1);B.E1=np.unique(e,axis=0);B.d1=np.bincount(B.E1.ravel(),minlength=len(B.c1))
    return nb(w[:,None],B.E1,B.d1)[:,0]*.5+w*.5
