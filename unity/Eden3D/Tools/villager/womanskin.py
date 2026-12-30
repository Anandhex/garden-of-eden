"""the village woman in colour: skin by area, green eyes, lips, brown brows and lashes, and a loose brown bun. womanskin.coloured(B) after woman.finish(B)"""
from folk import *
from woman import *
from orcskin import eyes
import singlehair as SH
def paint(B,o):
    """living skin: warm and uneven, redder where the blood lies close, faint freckles, and how rough and how shiny each part is ('Kind': pores, freckles, roughness)"""
    from fine import fsof,rim,pol
    Z=B.z;x,y,z=Z.T;ax=abs(x);p=B.a;n=len(p);rs=np.random.RandomState(8);Zs=np.c_[ax,y,z] if getattr(B,'evenskin',0) else Z;n_=lambda f,k:sum(np.sin((Zs if f<100 else Z)@(rs.normal(size=3)*f)+rs.uniform(0,6)) for _ in range(k))/k**.5   # the broad patches of colour are alike on both cheeks
    big,mid,sml=n_(24,7),n_(62,9),n_(150,10);mx=lambda d,h,w:d+(np.array(lin(h))-d)*np.clip(np.asarray(w,float),0,1)[:,None];at=lambda c,r,k=1:np.exp(-(((np.c_[ax,y,z]-c)/r)**2).sum(1)**k);head=ss(1.29,1.34,z)
    d=np.tile(np.array(lin('#c69a7c')),(n,1));d=mx(d,'#b98566',.38*ss(-.4,1.7,big+.4*mid));d=mx(d,'#d3ad8f',.34*ss(.0,1.7,-big+.5*mid));d=mx(d,'#b9775f',.16*ss(.3,1.8,mid));d=mx(d,'#c2a070',.12*ss(.2,1.7,-mid+.4*big))
    # forehead a little yellower, the lower face a little cooler, as in most faces
    d=mx(d,'#c9a27a',.25*at([0,-.13,1.530],[.075,.06,.035]));d=mx(d,'#b48f78',.22*at([0,-.12,1.345],[.050,.05,.022]))
    un=1+.30*sml+.25*mid   # redness is never an even patch
    red=.72*at([0,-.150,1.413],[.0200,.030,.0140])+.27*at([.056,-.105,1.428],[.036,.060,.028])*un+.10*at([.040,-.122,1.408],[.028,.04,.022])*un+.24*at([.0165,-.138,1.411],[.0075,.018,.010])+.18*at([0,-.13,1.336],[.018,.03,.011])*un+.10*at([0,-.14,1.49],[.018,.03,.014])
    d=mx(d,'#b4553f',.78*red)
    er=np.zeros(n);er[np.unique(B.f[fsof(B)==29])]=1;f=B.f;E=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]];dg=np.maximum(np.bincount(E.ravel(),minlength=n),1);ew=er
    for _ in range(14):q=np.bincount(E[:,0],ew[E[:,1]],n)+np.bincount(E[:,1],ew[E[:,0]],n);ew=q/dg
    d=mx(d,'#b55a45',(.30+.10*sml+.16*ss(1.475,1.495,z)+.16*(1-ss(1.425,1.442,z)))*ew)
    # lids: thin and pinkish, darker in the inner corner and under the eye
    P=np.c_[ax*0+abs(p[:,0]),p[:,1:]]-B.e;r=np.linalg.norm(P,axis=1)/B.R;fr=p[:,1]<B.e[1]+.006;up=ss(-.1,.35,P[:,2]/B.R);cm=1-.60*getattr(B,'calm',0.);d=mx(d,'#aa604f',.42*cm*(1-ss(1.10,1.65,r))*fr*(.30+.70*up));d=mx(d,'#8d5c55',.30*cm*getattr(B,'hollow',1.)*np.exp(-(((P/B.R-[-.85,-.8,-.35])/[.6,.7,.55])**2).sum(1)))
    d=mx(d,'#a57468',.10*cm*np.exp(-(((P/B.R-[-.1,-.9,-1.05])/[1.0,.8,.42])**2).sum(1)));d=mx(d,'#a3483e',.45*cm*(1-ss(1.03,1.13,r))*fr)
    # lips: the skin's own colour deepened, brightest in the middle, faded away at the edge
    q=np.clip(ax/.0315,0,1);top=1.3762+2.5*ax**2+(.0165-.0022*np.exp(-(ax/.0060)**2))*(1-q**2.4);bot=1.3762+2.5*ax**2-.0150*(1-q**2.2);mz=1.3779+.8*ax**2;j=.0003*np.sin(x*530+1);lp=ss(-.0022,.0040,top-.0008-z+j)*ss(-.0020,.0046,z-bot-.0006+j)*(1-ss(.0285,.0345,ax))*(y<-.100)
    d=mx(d,'#a9665a',.62*lp);d=mx(d,'#944f47',.32*lp*np.exp(-((z-mz)/.0028)**2));d=mx(d,'#c27d6c',.25*lp*at([0,-.15,1.368],[.012,.03,.005]));d=mx(d,'#6d3530',.8*(np.bincount(f[np.isin(fsof(B),(48,49))].ravel(),minlength=n)>0)*(y>-.128))
    d=d*(1+.020*sml+.018*mid)[:,None]
    # dark brows have a faint shade under them
    a=o.data.attributes['Col'];a.data.foreach_set('color',np.c_[np.clip(d,0,1),np.ones(n)].astype(np.float32).ravel())
    face=head*ss(.02,-.06,y);pore=np.clip(.30+.70*at([0,-.150,1.418],[.024,.030,.020])+.50*at([.030,-.130,1.420],[.020,.03,.020])+.25*at([0,-.14,1.525],[.05,.05,.03])+.25*at([0,-.13,1.338],[.02,.03,.012]),0,1)*(1-.9*lp)*(1-.8*(1-ss(1.1,1.6,r))*fr)
    fk=np.clip(at([.034,-.13,1.430],[.036,.05,.020])+.8*at([0,-.15,1.432],[.018,.04,.022])+.30*at([0,-.13,1.52],[.06,.05,.03])+.12*face,0,1)*(1-lp)*(1-(1-ss(1.05,1.3,r))*fr)
    oil=.95*at([0,-.152,1.424],[.0135,.030,.024])+.62*at([0,-.14,1.525],[.040,.05,.024])+.35*at([.050,-.115,1.436],[.018,.03,.010])+.35*at([0,-.13,1.340],[.014,.03,.009]);ro=np.clip(.53-.21*oil-.15*lp-.06*(1-ss(1.1,1.5,r))*fr+.025*sml,.30,.7)
    if 'Kind' in o.data.attributes:o.data.attributes.remove(o.data.attributes['Kind'])
    vcol(o,np.c_[pore,fk,ro],'Kind');o.data.materials.clear();o.data.materials.append(ao(skinm(),.010,'#7a3a2a',.35))
def skinm():
    """skin close up: pores as large as 'Kind' says, a net of fine lines between them, freckles drawn one by one, and light that goes a little way in"""
    m=mat('skin',vc='Col',rough=.5,sss=.16,spec=.45);t=m.node_tree;N=t.nodes;l=t.links;b=N['Principled BSDF'];b.inputs['Subsurface Radius'].default_value=(1,.32,.16);b.inputs['Subsurface Scale'].default_value=.006
    def nn(k,**v):
        q=N.new('ShaderNode'+k)
        for a,c in v.items():setattr(q,a,c)
        return q
    def ma(op,*A):
        q=nn('Math',operation=op)
        for i,v in enumerate(A):l.new(v,q.inputs[i]) if hasattr(v,'links') else setattr(q.inputs[i],'default_value',v)
        return q.outputs[0]
    def rg(v,a,c,d=0.,e=1.):q=nn('MapRange',interpolation_type='SMOOTHSTEP');l.new(v,q.inputs[0]);[setattr(q.inputs[i+1],'default_value',w) for i,w in enumerate((a,c,d,e))];return q.outputs[0]
    k=nn('VertexColor',layer_name='Kind');s=nn('SeparateColor');l.new(k.outputs[0],s.inputs[0]);co=nn('TexCoord').outputs['Object']
    ns=nn('TexNoise');ns.inputs['Scale'].default_value=420;ns.inputs['Detail'].default_value=3;l.new(co,ns.inputs['Vector']);wp=nn('MixRGB',blend_type='LINEAR_LIGHT');wp.inputs[0].default_value=.00035;l.new(co,wp.inputs[1]);l.new(ns.outputs['Color'],wp.inputs[2])
    def vo(sc_,feat='F1'):q=nn('TexVoronoi',feature=feat);q.inputs['Scale'].default_value=sc_;l.new(wp.outputs[0],q.inputs['Vector']);return q
    pv=vo(1050);pore=ma('MULTIPLY',ma('SUBTRACT',rg(pv.outputs['Distance'],.05,.42),1.),s.outputs[0]);ln=ma('MULTIPLY',rg(vo(1900,'DISTANCE_TO_EDGE').outputs['Distance'],0,.30),.10);h=ma('ADD',ma('ADD',pore,ln),ma('MULTIPLY',ns.outputs[0],.55))
    bp=nn('Bump');bp.inputs['Strength'].default_value=.40;bp.inputs['Distance'].default_value=.00016;l.new(h,bp.inputs['Height']);l.new(bp.outputs[0],b.inputs['Normal'])
    n2=nn('TexNoise');n2.inputs['Scale'].default_value=1300;n2.inputs['Detail'].default_value=2;l.new(co,n2.inputs['Vector']);l.new(ma('ADD',s.outputs[2],ma('MULTIPLY',ma('SUBTRACT',n2.outputs[0],.5),.22)),b.inputs['Roughness'])
    # freckles: small soft spots, no two alike, most where the sun falls
    col=b.inputs['Base Color'].links[0].from_socket
    for sc_,big,am in((430,.24,.30),(760,.27,.30)):
        v=vo(sc_);c=nn('SeparateColor');l.new(v.outputs['Color'],c.inputs[0]);size=ma('MULTIPLY',c.outputs[0],big);spot=ma('SUBTRACT',1.,rg(ma('DIVIDE',v.outputs['Distance'],ma('ADD',size,.06)),.55,1.25));keep=rg(ma('SUBTRACT',s.outputs[1],c.outputs[1]),-.02,.25);f=ma('MULTIPLY',ma('MULTIPLY',spot,keep),ma('MULTIPLY',ma('ADD',c.outputs[2],.35),am));x=nn('Mix',data_type='RGBA');l.new(f,x.inputs[0]);l.new(col,x.inputs[6]);x.inputs[7].default_value=(*lin('#8d5636'),1);col=x.outputs[2]
    # tiny darker points in the pores and a fine unevenness
    x=nn('VectorMath',operation='SCALE');l.new(col,x.inputs[0]);l.new(ma('MULTIPLY',ma('ADD',1.,ma('MULTIPLY',pore,.16)),rg(ns.outputs[0],.25,.75,.94,1.06)),x.inputs['Scale']);l.new(x.outputs[0],b.inputs['Base Color']);return m
def coloured(B,hair=True):
    L=dict(LOOK['g'],lash=1.2);person(B,'#c69a7c',hairc='#4a3020',**L);o=bpy.data.objects['body']
    for q in [q for q in bpy.data.objects if q.name.startswith('brow')]:bpy.data.objects.remove(q)
    k=getattr(B,'calm',0.);gr=lambda h:(lambda c:'#%02x%02x%02x'%tuple(int(round(v+(sum(c)/3-v)*.42*k)) for v in c))([int(h[i:i+2],16) for i in(1,3,5)])   # calm: how much quieter the green and the pink are
    paint(B,o);eyes(B,('#0b0e0a',gr('#28341f'),gr('#5f6b40')),white='#ab9f92',tint=('#a98c78','#a86a5a','#b0a08c'),vein=.20,nv=16,ring='#5c4a24',pupil=.30*(1+.25*k),lidshade=.40);wet(B,mat('wetm',[a+(b-a)*.55*k for a,b in zip(lin('#9d5f55'),lin('#a5806f'))],.14,sss=.15,spec=.6))
    SH.brows(B,SH.strandmat('browm',.72,.40,.3));SH.down(B,SH.strandmat('downm',.10,.3,.2))
    if hair:SH.bun(B,SH.strandmat('hairm',.68,.50,.45,.30))
