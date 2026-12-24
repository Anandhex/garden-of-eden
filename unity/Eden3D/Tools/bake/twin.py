import os
# in the scratch copy of the headers, drop second definitions the checker cannot tell apart
import re,subprocess
D=os.environ['EDEN_WORK']+'/dl/urp/p/'
open('/tmp/y.hlsl','w').write('#define SHADER_API_VULKAN 1\n#define SHADER_STAGE_FRAGMENT 1\n#define SHADER_TARGET 45\n#define INTRINSIC_WAVEREADFIRSTLANE 1\n#define WaveReadLaneFirst(x) (x)\n#define _MAIN_LIGHT_SHADOWS_CASCADE 1\n#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"\n#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"\nfloat4 frag():SV_Target{return 0;}')
for k in range(60):
    p=subprocess.run(['glslangValidator','-D','-V','-e','frag','-S','frag','-I'+D,'-o','/tmp/y.spv','/tmp/y.hlsl'],capture_output=True,text=True)
    e=[l for l in p.stdout.split('\n') if 'ERROR' in l]
    if not e:print('clean',k);break
    m=re.match(r"ERROR: (.*?):(\d+): '(\w+)' : function already has a body",e[0])
    if not m:print('\n'.join(e[:4]).replace(D,''));break
    L=open(m[1]).read().split('\n');b=int(m[2])-1
    while m[3]+'(' not in L[b]:b-=1
    d=0;j=b;seen=False
    while True:
        d+=L[j].count('{')-L[j].count('}');seen|='{' in L[j]
        if seen and d==0:break
        j+=1
    for q in range(b,j+1):L[q]=''
    open(m[1],'w').write('\n'.join(L))
