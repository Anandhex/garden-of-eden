import json;L=[json.load(open(f'people/hundred_{g}.json')) for g in'fm'];A=L[0]['people']+L[1]['people']
for n in('hundred','live','hairy'):json.dump(A,open(f'people/{n}.json','w'))
json.dump(dict(women=L[0]['log'],men=L[1]['log']),open('people/hundred_log.json','w'));o=sorted(range(50,100),key=lambda i:-A[i]['mm']['neck_girth']);w=sorted(range(50),key=lambda i:-A[i]['mm']['neck_girth']);l=sorted(range(50),key=lambda i:-A[i]['sliders'].get('lips',0));print('thick necks',o[:2],w[:2],'full lips',l[:2],'thin',o[-1],w[-1],'weak chin',sorted(range(100),key=lambda i:A[i]['mm']['profile'])[:2])
