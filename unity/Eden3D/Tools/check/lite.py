# lite.py: like conv.py, but turns the shaders into WebGL by rewriting their words, for a computer without glslangValidator and spirv-cross.
import re,os,json;import sys
SH=os.environ['EDEN_REPO']+'/unity/Eden3D/Assets/Eden/Resources/Eden/Shaders/';out={}
PRE='''#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;
#define float2 vec2
#define float3 vec3
#define float4 vec4
#define float2x2 mat2
#define float3x3 mat3
#define int2 ivec2
#define half float
#define lerp mix
#define frac fract
#define ddx dFdx
#define ddy dFdy
#define rsqrt inversesqrt
#define static
#define saturate(x) clamp((x),0.,1.)
#define clip(x) if((x)<0.)discard
vec3 epow(vec3 a,vec3 b){return pow(a,b);}vec3 epow(vec3 a,float b){return pow(a,vec3(b));}vec3 epow(float a,vec3 b){return pow(vec3(a),b);}float epow(float a,float b){return pow(a,b);}vec2 epow(vec2 a,float b){return pow(a,vec2(b));}
vec3 mul(mat3 m,vec3 v){return m*v;}vec4 mul(mat4 m,vec4 v){return m*v;}
float eatan2(float a,float b){return atan(a,b);}float efmod(float a,float b){return a-b*trunc(a/b);}
#define pow epow
#define atan2 eatan2
#define fmod efmod
#define SAMPLE_TEXTURE2D(t,s,u) texture(t,u)
#define SAMPLE_TEXTURE2D_LOD(t,s,u,l) textureLod(t,u,l)
#define SAMPLE_TEXTURE2D_BIAS(t,s,u,b) texture(t,u,b)
#define SAMPLE_TEXTURE2D_GRAD(t,s,u,x,y) textureGrad(t,u,x,y)
#define SAMPLE_TEXTURE3D_LOD(t,s,u,l) textureLod(t,u,l)
#define UNITY_VERTEX_INPUT_INSTANCE_ID
#define UNITY_SETUP_INSTANCE_ID(a)
#define UNITY_MATRIX_V S_V
#define EDEN_SHIM 1
#define cast cast_
#define sample sample_
#define filter filter_
#define input input_
#define output output_
#define common common_
#define half2 vec2
#define half3 vec3
#define half4 vec4
'''
SHIM='''
vec3 TransformObjectToWorld(vec3 p){return (S_M*vec4(p,1.)).xyz;}
vec3 TransformObjectToWorldNormal(vec3 n){mat3 m=mat3(S_M);return normalize(m*(n/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));}
vec4 TransformWorldToHClip(vec3 w){return S_VP*vec4(w,1.);}
vec3 edenEye(){return S_Eye.xyz;}
vec4 edenShadowClip(vec3 w,vec3 n){return S_LVP*vec4(w-n*.02,1.);}
float edenCast(vec3 w){vec4 p=S_LVP*vec4(w,1.);vec3 q=p.xyz*.5+.5;if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;float s=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)s+=textureLod(S_Sh,q.xy+vec2(i,j)/4096.,0.).r<q.z-.0006?0.:1.;return s/9.;}
float edenDeep(vec4 p){float d=textureLod(S_Deep,p.xy/S_Size.xy,0.).r;return .2*1000./(1000.1-(d*2.-1.)*999.9)*1.;}
'''
def inc(s):
    return re.sub(r'#include "([^"]+)"',lambda m:inc(open(SH+m[1]).read()) if os.path.exists(SH+m[1]) else '',s)
def cpp(s,defs):
    # keep only the lines whose #if holds, so that uniforms can be gathered
    o=[];st=[];defs=dict(defs)
    def val(e):
        e=re.sub(r'defined\s*\(?\s*(\w+)\s*\)?',lambda m:'1' if m[1] in defs else '0',e);e=e.replace('||',' or ').replace('&&',' and ').replace('!',' not ');return bool(eval(re.sub(r'\b[A-Za-z_]\w*\b',lambda m:m[0] if m[0] in('or','and','not') else str(defs.get(m[0],0) or 0),e)))
    for l in s.split('\n'):
        t=l.strip()
        if m:=re.match(r'#\s*ifdef\s+(\w+)',t):st.append([m[1] in defs]*2);continue
        if m:=re.match(r'#\s*ifndef\s+(\w+)',t):st.append([m[1] not in defs]*2);continue
        if m:=re.match(r'#\s*if\s+(.*)',t):v=val(m[1].split('//')[0]);st.append([v,v]);continue
        if m:=re.match(r'#\s*elif\s+(.*)',t):v=not st[-1][1] and val(m[1].split('//')[0]);st[-1]=[v,st[-1][1] or v];continue
        if re.match(r'#\s*else',t):st[-1]=[not st[-1][1],True];continue
        if re.match(r'#\s*endif',t):st.pop();continue
        if all(x[0] for x in st):
            if m:=re.match(r'#\s*define\s+(\w+)\s*(.*)$',t):defs[m[1]]=m[2] if '(' not in t.split(m[1])[1][:1] else ''
            o.append(l)
    return '\n'.join(o)
def balanced(s,i):
    d=0
    for j in range(i,len(s)):
        d+=s[j]=='(';d-=s[j]==')'
        if d==0:return j+1
def casts(s):
    while m:=re.search(r'\((float[234]|float3x3|int|float)\)(?=[\w.(\-])',s):
        i=m.end()
        if s[i]=='(':j=balanced(s,i);a=s[i+1:j-1]
        else:
            q=re.match(r'-?[\w.]+',s[i:]);j=i+q.end()
            if j<len(s) and s[j]=='(':j=balanced(s,j)
            a=s[i:j]
        s=s[:m.start()]+f'{m[1]}({a})'+s[j:]
    return s
def turn(src,key):
    s=cpp(inc('\n'.join(l for l in src.split('\n') if '#pragma' not in l)),{'EDEN_SHIM':'1',**({key:'1'} if key else {})})
    s=re.sub(r'//[^\n]*','',s);s=re.sub(r'CBUFFER_\w+(\([^)]*\))?;?','',s);s=re.sub(r'\[(branch|unroll|loop|flatten)\]','',s)
    tex={}
    def t(m):tex[m[2]]=m[1];return ''
    fns=re.sub(r'(\w+)\s*\(([^()]*)TEXTURE2D\((\w+)\)',r'\1(\2sampler2D \3',s) if 'edenThree(TEXTURE2D' in s else s
    s=re.sub(r'TEXTURE(2D|3D)\((\w+)\)\s*;',t,fns);s=re.sub(r'SAMPLER\(\w+\)\s*;','',s)
    s=re.sub(r'#define EDEN_TILE.*','',s)
    un=[]
    depth=0;keep=[]
    for l in s.split('\n'):
        if depth==0:
            def u(m):
                un.append(f'{m[1]} {m[2]};');return ''
            l=re.sub(r'(?<![\w(,])(float[234]?(?:x4)?)\s+(_\w+(?:\[\d+\])?(?:\s*,\s*_\w+(?:\[\d+\])?)*)\s*;',u,l) if not l.lstrip().startswith('#') else l
        depth+=l.count('{')-l.count('}');keep.append(l)
    s=casts('\n'.join(keep))
    s=re.sub(r'(?:static\s+)?(?:const\s+)?(float[234]?|int)\s+(\w+)\s*\[(\d+)\]\s*=\s*\{(.*?)\};',lambda m:f'const {m[1]} {m[2]}[{m[3]}]={m[1]}[{m[3]}]({m[4]});',s,flags=re.S)
    s=re.sub(r'\b(dir|mark|under)=0\.;',r'\1=vec3(0.);',s)
    if re.search(r'float[^;(]*\bpt\b',s):s=re.sub(r'\bpt==(\d+)(?![.\d])',r'pt==\1.',s)
    def wide(m):
        d=0;o='';b=m[0]
        return re.sub(r'(?<=[ ,])(\w+)=(-?\d*\.\d*)(?=[,;])',r'\1=float3(\2)',b)
    s=re.sub(r'(?<![\w(,])float3 \w+=[^;]*;',wide,s)
    if 'const int N=' in s:s=re.sub(r'/N\b','/float(N)',s)
    seen=set();ub=''
    for x in un:
        ty,ns=x[:-1].split(' ',1)
        for n in re.split(r'\s*,\s*',ns):
            if n not in seen:seen.add(n);ub+=f'{ty.replace("float4x4","mat4").replace("float","vec") if ty!="float" else "float"} {n};'
    A=re.search(r'struct A\s*\{(.*?)\};',s,re.S)[1];V=re.search(r'struct V\s*\{(.*?)\};',s,re.S);vf=re.findall(r'(\w+)\s+(\w+)\s*:\s*(\w+)',V[1]) if V else []
    af=re.findall(r'(\w+)\s+(\w+)\s*:\s*(\w+)',A)
    s=re.sub(r'(struct [AV]\s*\{)(.*?)(\};)',lambda m:m[1]+re.sub(r'\s*:\s*\w+','',m[2]).replace('nointerpolation ','')+m[3],s,flags=re.S)
    s=re.sub(r'\)\s*:\s*SV_\w+','){'[:1],s);s=s
    front=' SV_IsFrontFace' in src or 'SV_IsFrontFace' in src or 'VFACE' in src
    s=re.sub(r',\s*(bool|float|half|\w+)\s+(\w+)\s*:\s*(SV_IsFrontFace|VFACE)',r',\1 \2',s)
    samp='uniform sampler2D SPIRV_Cross_CombinedS_Shsampler,SPIRV_Cross_CombinedS_Deepsampler;\n#define S_Sh SPIRV_Cross_CombinedS_Shsampler\n#define S_Deep SPIRV_Cross_CombinedS_Deepsampler\n'+''.join(f'uniform sampler{k} SPIRV_Cross_Combined{n}sampler;\n#define {n} SPIRV_Cross_Combined{n}sampler\n' for n,k in tex.items())
    blk='uniform Glob{mat4 S_VP;mat4 S_V;mat4 S_LVP;mat4 S_M;vec4 S_Eye;vec4 S_Size;'+ub+'};\n'
    head=PRE+samp+blk+SHIM
    # split out the two functions so each stage only holds its own
    def fn(name):
        m=re.search(r'(?:V|float4)\s+'+name+r'\s*\(',s);i=s.index('{',m.start());d=0
        for j in range(i,len(s)):
            d+=s[j]=='{';d-=s[j]=='}'
            if d==0:return m.start(),j+1
    v0,v1=fn('vert');f0,f1=fn('frag');vs=s[:f0]+s[f1:];body=re.sub(r'\breturn 0\.?;','return vec4(0.);',s[f0:f1]);fs=s[:f0]+body+s[f1:] if v0>f0 else s[:v0]+s[v1:f0]+body+s[f1:]
    va=[(ty,n) for ty,n,_ in vf if _!='SV_POSITION'];pos=[n for _,n,k in vf if k=='SV_POSITION']
    vm=''.join(f'in {ty} a_{n};' for ty,n,_ in af)+''.join(('flat ' if ty=='int' else '')+f'out {ty} v_{n};' for ty,n in va)+'\nvoid main(){A a;'+''.join(f'a.{n}=a_{n};' for _,n,k in af)
    vm+=('V o=vert(a);gl_Position=o.'+pos[0]+';'+''.join(f'v_{n}=o.{n};' for _,n in va) if V else 'gl_Position=vert(a);')+'}'
    fsig=re.search(r'float4\s+frag\s*\(([^)]*)\)',s)[1].strip()
    fm=''.join(('flat ' if ty=='int' else '')+f'in {ty} v_{n};' for ty,n in va)+'out vec4 o_c;\nvoid main(){'+(('V i;i.'+pos[0]+'=gl_FragCoord;'+''.join(f'i.{n}=v_{n};' for _,n in va)) if V else '')+'o_c=frag('+(('i' if V else '')+(',gl_FrontFacing' if 'bool' in fsig else ',gl_FrontFacing?1.:-1.' if ',' in fsig else '') if fsig else '')+');}'
    fix=lambda x:re.sub(r'(?<![\w.])for\(int','for(int',x)
    vhead=head.replace('#define ddx dFdx','#define ddx(x) (x)').replace('#define ddy dFdy','#define ddy(x) (x)').replace('if((x)<0.)discard','')
    vs=re.sub(r'\bfwidth\(',' abs(',vs).replace('discard','return')
    return vhead+fix(vs)+vm,head+fix(fs)+fm,{n:k for _,n,k in af}
for f in sorted(os.listdir(SH)):
    if not f.endswith('.shader'):continue
    s=open(SH+f).read();passes=[]
    for m in re.finditer(r'Pass\s*\{(.*?)HLSLPROGRAM(.*?)ENDHLSL',s,re.S):
        head,src=m[1],m[2];mode=(re.search(r'"LightMode"="(\w+)"',head) or [0,'Forward'])[1]
        for loc in ((re.search(r'multi_compile_local _ ([^\n]*)',src) or [0,''])[1].split()+['']):
            try:v,g,sem=turn(src,loc)
            except Exception as e:print('skipped',f,mode,loc,repr(e)[:150]);continue
            passes.append(dict(mode=mode,key=loc,sem=sem,vert=v,frag=g,blend='Blend SrcAlpha' in head,add='Blend One OneMinus' in head,always='ZTest Always' in head,front='Cull Front' in head,off='Cull Off' in s,cullprop='Cull [_Cull]' in s,offset='Offset' in head,nowrite='ZWrite Off' in head or 'ZWrite Off' in s.split('Pass')[0]))
    q=re.search(r'"Queue"="(\w+)([-+]\d+)?"',s) or [0,"Geometry",0];out[f[:-7]]=dict(passes=passes,queue={'Background':1000,'Geometry':2000,'Transparent':3000}[q[1]]+int(q[2] or 0))
json.dump(out,open('gl/shaders.json','w'));print({k:len(v['passes']) for k,v in out.items()})
