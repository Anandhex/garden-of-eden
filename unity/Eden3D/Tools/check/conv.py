import re,os,subprocess,json
SH=os.environ['EDEN_REPO']+'/unity/Eden3D/Assets/Eden/Resources/Eden/Shaders/';out={}
def run(c):
    p=subprocess.run(c,capture_output=True,text=True)
    if p.returncode: raise SystemExit(' '.join(c)+'\n'+p.stdout[-1500:]+p.stderr[-1500:])
    return p.stdout
for f in sorted(os.listdir(SH)):
    if not f.endswith('.shader') or f=='EdenNear.shader':continue
    s=open(SH+f).read();passes=[]
    for m in re.finditer(r'Pass\s*\{(.*?)HLSLPROGRAM(.*?)ENDHLSL',s,re.S):
        head,src=m[1],m[2];mode=(re.search(r'"LightMode"="(\w+)"',head) or [0,'Forward'])[1]
        body='\n'.join(l for l in src.split('\n') if '#pragma' not in l)
        for loc in ((re.search(r'multi_compile_local _ ([^\n]*)',src) or [0,''])[1].split()+['']):
            pre='#define EDEN_SHIM 1\n'+open('shim.hlsl').read()+(f'#define {loc} 1\n' if loc else '')
            open('/tmp/y.hlsl','w').write(pre+body);g={}
            for st in('vert','frag'):
                run(['glslangValidator','-D','-V','--auto-map-bindings','-e',st,'-S',st,'-I'+SH,'-o','/tmp/y.spv','/tmp/y.hlsl'])
                a=['spirv-cross','/tmp/y.spv','--version','300','--es']
                for i in range(12):a+=['--rename-interface-variable','out' if st=='vert' else 'in',str(i),f'v{i}']
                g[st]=run(a)
            A=re.search(r'struct A\{(.*?)\};',src,re.S)[1];sem={x[1]:x[2] for x in re.finditer(r'(\w+):(\w+)',A)}
            passes.append(dict(mode=mode,key=loc,sem=sem,vert=g['vert'],frag=g['frag'],blend='Blend SrcAlpha' in head,a2c='AlphaToMask' in head,add='Blend One OneMinus' in head,mark='Blend One SrcAlpha' in head,always='ZTest Always' in head,front='Cull Front' in head,off='Cull Off' in s,cullprop='Cull [_Cull]' in s,offset='Offset' in head,nowrite='ZWrite Off' in head or 'ZWrite Off' in s.split('Pass')[0]))
    q=re.search(r'"Queue"="(\w+)([-+]\d+)?"',s) or [0,"Geometry",0];out[f[:-7]]=dict(passes=passes,queue={'Background':1000,'Geometry':2000,'Transparent':3000}[q[1]]+int(q[2] or 0))
json.dump(out,open('gl/shaders.json','w'));print({k:len(v['passes']) for k,v in out.items()})
