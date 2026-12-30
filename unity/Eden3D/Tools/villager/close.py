"""very close pictures of the two leads, grey or in colour: b.sh close.py wg|orc,eye,eyes,mouth,ear,hand,...[,col][,full|fin][,was]"""
import os,sys;os.environ['REAL']='1';sys.path.insert(0,os.getcwd());A_=sys.argv[-1].split(',');WO='wg' in A_;sys.argv[-1]='wc' if WO else 'orc'
from pose import *
from folk import *
from neutral import *
import orc,woman
try:import orc_was as orc_s1,woman_was as woman_s1   # copies of the version before, kept by hand
except ImportError:orc_s1=woman_s1=None
for q in list(bpy.data.objects):bpy.data.objects.remove(q)
sc.camera=None
M=(woman_s1 if 'was' in A_ else woman) if WO else orc_s1 if 'was' in A_ else orc;COL='col' in A_
import pickle   # the finished shape is kept until its own code changes, so that trying a colour is quick
CK=f"shape_{M.__name__}.pkl";SRC=[M.__name__+'.py','fine.py','body.py','head.py']+(['orc.py'] if WO else [])
def okp(v):
    try:pickle.dumps(v);return True
    except Exception:return False
if os.path.exists(CK) and os.path.getmtime(CK)>max(map(os.path.getmtime,SRC)):
    d=pickle.load(open(CK,'rb'));B=type('B',(),{})();B.__dict__.update(d);B.P=M.person_('g') if WO else M.ORC;print('>> kept shape',flush=True)
else:
    B=make(M.person_('g') if WO else M.ORC);M.finish(B);d={k:v for k,v in B.__dict__.items() if k!='P' and okp(v)};print('>> left out',[k for k in B.__dict__ if k not in d],flush=True);pickle.dump(d,open(CK,'wb'),4)
def oldcol():   # the version before, in its own colours
    o=person(B,'#8a8258',lip='#7a5f4a',hairc='#1d1812',browt=1.5,browh=.6,browtilt=.10,iris=('#1a0f06','#6a3f14','#b07a30'),lash=.3);M.hidecolour(B,o);M.tuskset(B,mat('ivory',lin('#b9a680'),.42,spec=.4),iron);M.nails(B,mat('nail',lin('#6b5b44'),.4));M.wet(B,mat('wetm',lin('#93564a'),.2))
iron=mat('capm',lin('#37332f'),.5)
if COL:oldcol() if 'was' in A_ else __import__('womanskin').coloured(B,'bald' not in A_) if WO else __import__('orcskin').coloured(B,iron)
else:
    person(B,'#9a9a9a',hairc='#8c8c8c',iris=('#101010','#4a4a4a','#8a8a8a'),**(dict(M.LOOK['g'],lash=1.2) if WO else dict(browt=2.3,browh=.6,browtilt=.10,lash=.3)))
    o=bpy.data.objects['body'];o.data.materials.clear();o.data.materials.append(mat('clay',CLAY,.55,spec=.4))
    if not WO:M.tuskset(B,mat('ivory',(.55,.53,.49),.4),mat('capm',(.10,.10,.10),.4));M.nails(B,mat('nail',(.36,.345,.32),.35))
    if WO and 'was' not in A_:M.wet(B,mat('wetm',(.33,.27,.26),.25))
    else:orc.wet(B,mat('wetm',(.33,.27,.26),.25))
neutral(1.75,64 if 'fin' in A_ else 20,soft=True)
if COL:eyelight()
sc.cycles_curves.shape='RIBBONS' # CURVES
e=B.e;N=[]
hand=(-.36,0,.8) if WO else B.nails[2][2] if B.nails[2][0]<0 else B.nails[7][2]
P=lambda x,y,z:np.array([x,e[1]+y,e[2]+z])
VW=dict(eye=(0,P(e[0],-.01,.003),1500),eye3=(-50,P(e[0]-.002,-.01,.003),1500),eyes=(-90,P(-e[0],-.008,.003),1500),nose=(0,P(0,-.03,-.024),1300),noses=(-90,P(0,-.024,-.024),1300),noseu=(0,P(0,-.03,-.030),1500),mouth=(0,P(0,-.03,-.066),1100),mouth3=(-45,P(0,-.022,-.066),1100),mouths=(-90,P(0,-.018,-.066),1100),ear=(-90,P(-.08,.075,-.018),1300),earf=(0,P(-.075,.07,-.018),1300),earb=(-140,P(-.08,.075,-.018),1300),
 tz=(0,P(.036,-.03,-.075),4200),tz3=(-45,P(.036,-.03,-.075),4200),tl=(0,P(-.036,-.03,-.075),4200),duct=(0,P(e[0]-.013,-.01,.0),5200),chin=(-30,P(0,-.02,-.115),1300),cheek=(-40,P(.042,-.03,-.035),2300),temple=(-62,P(-.075,.03,.045),1100),thumb=(-20,B.nails[0][3] if not WO and B.nails[0][0]<0 else None if WO else B.nails[5][3],900), scar=(-20,P(e[0]+.012,-.02,-.045),1700),gum=(18,P(-.028,-.03,-.083),2400),half=(0,(0,0,1.45),130),halfb=(180,(0,0,1.45),130),hfront=(0,P(0,0,-.005),330),h34=(-40,P(0,.02,-.005),330),hside=(-90,P(0,.05,-.005),330),hback=(-150,P(0,.05,-.005),330),face=(-38,P(0,0,-.03),520),front=(0,P(0,0,-.05),420),side=(-90,P(0,.05,-.05),420),fore=(0,P(0,-.02,.055),900),handb=(-90,(-.02,-.02,.83),420),hand=(-90,None,900),leg=(0,(.10,0,.32),230),legs=(-90,(0,0,.32),230),legb=(180,(.10,0,.32),230))
PQ=900 if 'full' in A_ else 520
for k in [q for q in A_ if q in VW]:
    a,p,l=VW[k];turn(a);c=mathutils.Matrix.Rotation(math.radians(a),3,'Z')@V(tuple(hand)[:3] if p is None else p);n=f'c_{k}.png';shot(n,0,c.z,2.9,l,PQ,PQ,x=c.x);N.append(n)
tile('c.jpg',N,4);print('>> done',flush=True)
