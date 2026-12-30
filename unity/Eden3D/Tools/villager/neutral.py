"""one neutral daylight room for every model: soft light from the left front, gentle fill, light from behind, a small light for the eyes, and a rule marked every 10 cm, or as told"""
from studio import *
def neutral(size=1.,samples=24,rule=None,soft=False):
    """size: how tall the thing is, so a robin is lit like a wolf. rule: where its rule stands (x,y), or none"""
    k=size;w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;b=w.node_tree.nodes['Background'];b.inputs[0].default_value=(.62,.64,.67,1);b.inputs[1].default_value=.27 if soft else .42
    bg=mat('bg',(.30,)*3 if soft else (.20,.20,.20),.95,spec=0);n=30;P=[];F=[]
    if soft:q=bg.node_tree.nodes['Principled BSDF'];q.inputs['Base Color'].default_value=(.05,.05,.05,1);q.inputs['Emission Color'].default_value=(.21,.215,.22,1);q.inputs['Emission Strength'].default_value=1
    for i in range(n):
        t=i/(n-1);y,z=(-6+t*12,0) if t<.72 else (2.64+2.2*math.sin((t-.72)/.28*math.pi/2),2.2*(1-math.cos((t-.72)/.28*math.pi/2)))
        P+=[(-14*k,y*k,z*k),(14*k,y*k,z*k)]
    P+=[(-14*k,4.84*k,14*k),(14*k,4.84*k,14*k)]
    for i in range(n):F.append((2*i,2*i+1,2*i+3,2*i+2))
    obj('bg',P,F,bg);at=(0,0,.55*k)
    for p,e,s,c in (((-3.0,-2.8,3.2),235,3.6,(1,.975,.94)),((3.2,-2.6,1.6),40,4.4,(.94,.96,1)),((1.4,3.6,2.9),42,3.2,(.95,.97,1)),((-.3,-4.2,1.6),7,.9,(1,1,1))) if soft else (((-2.6,-3.0,3.0),190,2.4,(1,.97,.93)),((3.2,-2.4,1.5),42,3.0,(.92,.95,1)),((1.1,3.6,3.1),190,1.4,(.95,.97,1)),((-.3,-4.2,1.2),9,.35,(1,1,1))):area(tuple(q*k for q in p),(0,0,1.3*k) if soft and p[0]>3 else at,e*k*k,s*k,c)
    if rule:
        x,y,top=rule[:3];st=rule[3] if len(rule)>3 else .10
        for i in range(round(top/st)):
            v=[(x+a*.012*k,y+b_*.012*k,(i+c_)*st) for c_ in(0,1) for a,b_ in((-1,-1),(1,-1),(1,1),(-1,1))];obj('bgrule',v,[(0,1,2,3),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],RULE[i%2] if RULE else RULE.extend([mat('r0',(.02,.02,.02),.8),mat('r1',(.75,.75,.75),.8)]) or RULE[i%2],False)
    sc.view_settings.view_transform='AgX';sc.view_settings.look='None';sc.view_settings.exposure=.25;sc.render.engine='CYCLES';p=bpy.context.preferences.addons['cycles'].preferences;sc.render.use_persistent_data=True;p.compute_device_type='METAL';p.get_devices();[setattr(d,'use',True) for d in p.devices];sc.cycles.device='GPU';sc.cycles.samples=samples;sc.cycles.use_denoising=True;sc.cycles.max_bounces=4
RULE=[]
CLAY=(.27,.265,.26)

def eyelight():
    """the eyes mirror one small soft lamp only: the big lamps still light them, but are not seen in them"""
    E=[q for q in bpy.data.objects if q.name.split('.')[0] in('eye','wet')];big=[q for q in bpy.data.objects if q.type=='LIGHT']
    def link(q,state):
        c=bpy.data.collections.new('link');[c.objects.link(e) for e in E];q.light_linking.receiver_collection=c
        for k in c.collection_objects:k.light_linking.link_state=state
    for q in big:
        k=q.copy();k.data=q.data.copy();sc.collection.objects.link(k);k.visible_glossy=False;link(k,'INCLUDE');link(q,'EXCLUDE')
    v=[k.co for k in next(q for q in E if q.name[0]=='e').data.vertices];h=sum(k.z for k in v)/len(v);l=area((-.75,-2.6,h+.30),(0,0,h),16,.24,(1,.98,.95));l.data.shape='DISK';link(l,'INCLUDE')
