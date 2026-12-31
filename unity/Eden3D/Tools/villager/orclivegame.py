"""how far each point of the orc's skin goes in his smile and in his blink, kept for his light model: b.sh orclivegame.py"""
import os,sys,pickle;os.environ['REAL']='1';sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));sys.argv[-1]='orc'
from wear import *
import orclive as L
o={}
for h in('smile','blink'):
    B=type('B',(),{})();B.__dict__.update(pickle.load(open('stand_a.pkl','rb')));a=B.a.copy();L.live(B,h);d=B.a-a;i=np.nonzero(np.abs(d).max(1)>1e-5)[0];o[h+'_i']=i;o[h]=d[i].astype(np.float32)
np.savez('game/orcman_live.npz',n=len(a),**o);print('>> kept',{k:len(v) for k,v in o.items()})
