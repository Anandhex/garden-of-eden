"""how far each point of the skin goes in the smile and in the blink of the orc or of the dyer, kept for the light model: b.sh livegame.py orcman|dyer"""
import os,sys,pickle;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));WHO_='dyer' if sys.argv[-1]=='dyer' else 'orcman';sys.argv[-1]='orc'
from wear import *
L=__import__('womanlive' if WHO_=='dyer' else 'orclive');SRC=dict(dyer='standw_a.pkl',orcman='stand_a.pkl')[WHO_]
o={}
for h in('smile','blink'):
    B=type('B',(),{})();B.__dict__.update(pickle.load(open(SRC,'rb')));a=B.a.copy();L.live(B,h);d=B.a-a;i=np.nonzero(np.abs(d).max(1)>1e-5)[0];o[h+'_i']=i;o[h]=d[i].astype(np.float32)
np.savez('game/'+WHO_+'_live.npz',n=len(a),**o);print('>> kept',{k:len(v) for k,v in o.items()})
