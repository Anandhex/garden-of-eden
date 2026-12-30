"""real cloth: threads that go over and under one another, each a little different, with wear, stains and splashes laid over them. Weave attribute: cos and sin of the way round, and the length along"""
from wear import *
from orcskin import _nodes
def weaveco(o,Q):
    a=o.data.attributes.get('Weave') or o.data.attributes.new('Weave','FLOAT_VECTOR','POINT');a.data.foreach_set('vector',np.asarray(Q,np.float32).ravel())
def woven(name,c,dark,pale,around=600,pitch=.0014,twill=False,rough=.88,fuzz=.35,depth=.00045,vary=.16,splash=None,low=0.,stainz=(.1,.7)):
    """around: threads round the body (a whole number, so that no seam shows); pitch: size of a thread along it; splash: colour of the dye that has landed on it, low: how strongly"""
    m=mat(name,rough=rough,sheen=fuzz,spec=.22);b,l,nn,ma,rg,mix,tex,bump=_nodes(m);at=nn('Attribute',attribute_name='Weave');s=nn('SeparateXYZ');l.new(at.outputs['Vector'],s.inputs[0])
    wob=tex('Noise',60);U=ma('ADD',ma('MULTIPLY',ma('ARCTAN2',s.outputs[1],s.outputs[0]),around/(2*math.pi)),ma('MULTIPLY',ma('SUBTRACT',wob,.5),1.1));W=ma('ADD',ma('DIVIDE',s.outputs[2],pitch),ma('MULTIPLY',ma('SUBTRACT',tex('Noise',45),.5),1.6))
    iu,iw=ma('FLOOR',U),ma('FLOOR',W);fu,fw=ma('FRACT',U),ma('FRACT',W);bow=lambda f:ma('SQRT',ma('MAXIMUM',ma('SUBTRACT',1.,ma('POWER',ma('ABSOLUTE',ma('SUBTRACT',ma('MULTIPLY',f,2.),1.)),2.)),0.))
    k=ma('FRACT',ma('DIVIDE',ma('ADD',ma('ADD',iu,iw),4000. if twill else 4000.),4. if twill else 2.));over=ma('LESS_THAN',k,.49);hu,hw=bow(fu),bow(fw);h=ma('ADD',ma('MULTIPLY',ma('MULTIPLY',hu,over),ma('ADD',.55,ma('MULTIPLY',hw,.45))),ma('MULTIPLY',ma('MULTIPLY',hw,ma('SUBTRACT',1.,over)),ma('ADD',.55,ma('MULTIPLY',hu,.45))))
    def rnd(v,q):x=nn('TexWhiteNoise',noise_dimensions='1D');l.new(ma('ADD',v,q),x.inputs['W']);return x.outputs['Value']
    th=ma('ADD',ma('MULTIPLY',rnd(iu,.31),over),ma('MULTIPLY',rnd(iw,.77),ma('SUBTRACT',1.,over)));slub=tex('Noise',240,(1,1,.25))
    big=tex('Noise',6);md=tex('Noise',28);ge=nn('NewGeometry').outputs['Pointiness'];c=mix(ma('MULTIPLY',rg(big,.32,.72),.50),c,dark);c=mix(ma('MULTIPLY',rg(md,.45,.80),.28),c,pale);c=mix(ma('MULTIPLY',ma('SUBTRACT',th,.2),vary*2),c,pale);c=mix(ma('MULTIPLY',rg(h,.55,.05),.55),c,dark);c=mix(ma('MULTIPLY',rg(slub,.55,.8),vary),c,pale);c=mix(ma('MULTIPLY',rg(ge,.51,.58),.18),c,pale)
    if splash:   # dye that has run, dripped and been wiped off: drops of many sizes with hard edges, washed-out patches with soft ones
        col,far=splash;z=s.outputs[2];zone=rg(ma('ADD',z,ma('MULTIPLY',ma('SUBTRACT',big,.5),.5)),stainz[1],stainz[0]);wash=ma('MULTIPLY',rg(ma('ADD',tex('Noise',7.3,(1,1,.55)),ma('MULTIPLY',ma('SUBTRACT',tex('Noise',60),.5),.22)),.50,.66),.62);dr=lambda sc_,lo,hi:ma('MULTIPLY',rg(ma('ADD',tex('Voronoi',sc_,(1,1,.7)),ma('MULTIPLY',ma('SUBTRACT',tex('Noise',sc_*4),.5),.30)),lo,hi,1.,0.),rg(tex('Noise',sc_*.45),.50,.60))
        drops=ma('MAXIMUM',ma('MULTIPLY',dr(26,.16,.21),.9),ma('MULTIPLY',dr(70,.17,.23),.8));f=ma('MULTIPLY',ma('MAXIMUM',ma('MULTIPLY',wash,zone),ma('MULTIPLY',drops,ma('ADD',.25,ma('MULTIPLY',zone,.75)))),low);c=mix(f,c,col)
        c=mix(ma('MULTIPLY',rg(ma('ADD',z,ma('MULTIPLY',ma('SUBTRACT',md,.5),.10)),far+.10,far-.01),.60),c,'#4a3d2d')   # mud and damp at the hem
    l.new(c,b.inputs['Base Color']);bump(ma('ADD',h,ma('MULTIPLY',slub,.35)),depth);return ao(m,.030,'#120d0a',.60)
def around(p,c=(0,-.01)):a=np.arctan2(p[:,0]-c[0],-(p[:,1]-c[1]));return np.c_[np.cos(a),np.sin(a),p[:,2]]
def armround(c):
    """the same for a sleeve: round the arm and along it"""
    s=arm_s(c);sd=np.where(c[:,0]>0,1.,-1.);q=np.c_[abs(c[:,0]),c[:,1:]]-(AS+s[:,None]*AD);y=np.cross(AD,[0,1.,0]);y/=np.linalg.norm(y);x=np.cross(y,AD);a=np.arctan2(q@y,q@x);return np.c_[np.cos(a),np.sin(a),s+sd]
