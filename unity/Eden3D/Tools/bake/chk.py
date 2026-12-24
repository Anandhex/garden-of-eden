# compiles every pass with Unity's own URP headers: python chk.py
import re,os,sys,itertools
D=os.environ['EDEN_WORK']+'/dl/';sys.path.insert(0,D+'slang')
import slangpy as spy
SH=os.environ['EDEN_REPO']+'/unity/Eden3D/Assets/Eden/Resources/Eden/Shaders/'
bad=0
for f in sorted(os.listdir(SH)):
    if not f.endswith('.shader'):continue
    for i,m in enumerate(re.finditer(r'HLSLPROGRAM(.*?)ENDHLSL',open(SH+f).read(),re.S)):
        src=m[1];locs=(re.search(r'multi_compile_local _ ([^\n]*)',src) or [0,''])[1].split()+['']
        for loc,sh in itertools.product(locs,['','_MAIN_LIGHT_SHADOWS_CASCADE'] if '_MAIN_LIGHT' in src else ['']):
            print(f,i,loc,sh,end=' ')
            body='\n'.join(l for l in src.split('\n') if '#pragma' not in l)
            pre='#define SHADER_API_VULKAN 1\n#define SHADER_STAGE_FRAGMENT 1\n#define SHADER_TARGET 45\n#define INTRINSIC_WAVEREADFIRSTLANE 1\n#define WaveReadLaneFirst(x) (x)\n#define UNITY_VERSION 60003028\n#define UNITY_SHADER_NO_UPGRADE 1\n'
            if 'multi_compile_instancing' in src:pre+='#define INSTANCING_ON 1\n'
            for k in(loc,sh):
                if k:pre+=f'#define {k} 1\n'
            try:
                dev=globals().setdefault('S',None)
                import subprocess
                open('/tmp/x.hlsl','w').write(pre+body)
                r=[]
                for st in('vert','frag'):
                    p=subprocess.run(['glslangValidator','-D','-V','-e',st,'-S',st,'-I'+D+'urp/p','-I'+SH,'-o','/tmp/x.spv','/tmp/x.hlsl'],capture_output=True,text=True)
                    if p.returncode:r.append(st+'\n'+'\n'.join([l for l in p.stdout.split('\n') if 'ERROR' in l][:3]))
                print('ok' if not r else '\n'.join(r));bad+=bool(r)
            except Exception as e:print('EXC',e)
print('bad',bad)
