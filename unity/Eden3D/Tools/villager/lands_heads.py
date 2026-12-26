"""the header each new animal's file starts from: its relative's, with its own name and height"""
import os,sys,json,re
H=os.path.dirname(os.path.abspath(__file__))+'/';s=open(H+'lands.py').read();L=eval(re.search(r'^LIKE=(dict\(.*\))$',s,re.M).group(1))
for k,(b,m) in L.items():
    h=json.load(open(H+f'heads/{b}.json'));h.update(name=k,id=k,label=k.replace('_',' ').capitalize(),real=m,lo=[h['lo'][0],0,h['lo'][2]],hi=[h['hi'][0],1,h['hi'][2]]);h.pop('bust',None);json.dump(h,open(H+f'heads/{k}.json','w'))
print(len(L),'headers')
