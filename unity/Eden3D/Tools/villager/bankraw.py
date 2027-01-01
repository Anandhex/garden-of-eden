import sys,os;os.environ["REAL"]="1";sys.path.insert(0,os.getcwd())
from basefaces import *
import pickle
W=sys.argv[-1]
for k in['f1','f2','f3','f4','f5','f6','f7','m1','m2','m3','m4','m5','m6','m7','m8']:
    if os.path.exists(f'bank/raw_{k}.pkl'):continue
    B=base(k);d={q:v for q,v in B.__dict__.items() if q in('a','f','z','a1','f1','c1','rw','fs','join','e','e00','R','sk','v','fs1','zt','hs','browdown','browin','calm','browthin','hollow','evenskin','browsoft','apart','lidcurve','real','m')}
    try:d['P']={q:v for q,v in B.P.items() if not callable(v)}
    except Exception as x:print('>> P',x)
    o=np.load(f'base_{k}.npz')['a'];print('>>',k,len(B.a),'same as approved' if len(o)==len(B.a) and abs(o-B.a).max()<1e-6 else 'DIFFERS',[q for q in B.__dict__ if q not in d],flush=True)
    pickle.dump(d,open('bank/part','wb'),4);os.replace('bank/part',f'bank/raw_{k}.pkl')
