import os
# Writes the drawing code for Unity from the maker's own shader text, so both draw the same.
import re,json
S=os.environ['EDEN_WORK']+'/';OUT=os.environ['EDEN_REPO']+'/unity/Eden3D/Assets/Eden/Resources/Eden/Shaders/'
def close(s,i):
    d=0
    for j in range(i,len(s)):
        if s[j]=='(':d+=1
        elif s[j]==')':
            d-=1
            if d==0:return j
def args(a):
    d=0;o=[];b=0
    for i,c in enumerate(a):
        if c in'([':d+=1
        elif c in')]':d-=1
        elif c==','and d==0:o.append(a[b:i]);b=i+1
    return o+[a[b:]]
def port(s):
    s=re.sub(r'\b(uniform|varying|flat|attribute|const in|in)\s+(?=\w)',lambda m:'' if m[1]!='in' else m[0],s)
    out='';i=0
    while True:
        m=re.compile(r'\b(vec[234]|pow)\(').search(s,i)
        if not m:out+=s[i:];break
        j=close(s,m.end()-1);inner=port(s[m.end():j]);A=args(inner);out+=s[i:m.start()];w=m[1]
        if w=='pow':out+=f'sq({A[0]})' if A[1] in('2.','2') else f'cub({A[0]})' if A[1]=='3.' else f'pow(max({A[0]},0.),{A[1]})'
        else:
            n=w[3];out+=f'((float{n})({A[0]}))' if len(A)==1 else f'float{n}({inner})'
        i=j+1
    s=out
    s=re.sub(r'\bvec([234])\b',r'float\1',s);s=re.sub(r'\bmix\(','lerp(',s);s=re.sub(r'\bfract\(','frac(',s);s=re.sub(r'\batan\(([^()]*(?:\([^()]*\))*[^()]*),',r'atan2(\1,',s)
    return s
def js(name,src): # a template literal's text
    m=re.search(r'const '+name+r'=[^`]*`(.*?)`;',src,re.S);return m[1]
mats=open(S+'maker/mats.js').read();skin=open(S+'maker/skin.js').read()
LINE=json.load(open('line.json'))
sc=js('SCALP',mats);k=sc.index('float hq(');sc=sc[k:].replace('${LINE.length-1}',str(len(LINE)-1))
hl='static const float2 HL[%d]={%s};\n'%(len(LINE),','.join('float2(%.4f,%.4f)'%tuple(p) for p in LINE))
HEAD='// Written by tools/port.py from the maker\'s own shader, so the maker and the game draw alike. Change it there.\n'
def nice(s):return re.sub(r'\n\s*\n','\n',s)
open(OUT+'Scalp.hlsl','w').write(HEAD+'static float3 vH;static float vU;float4 hL,hM;\n'+hl+nice(port(sc)))
d=js('DRAW',mats);d=d[d.index('float PX;'):].replace('float PX;vec4 AC;','static float PX;static vec4 AC;')
open(OUT+'Face.hlsl','w').write(HEAD+'float4 e1,e2,b1,b2,m1,x1,x2,lv,lw;float3 c1,c2,hc,lc,sc;\n'+port(d))
n=js('NOISE',skin);p=js('PATTERN',skin);p=p[p.index('float ed('):]
open(OUT+'Coat.hlsl','w').write(HEAD+'static float4 vA,vC;static float3 vB;float3 under,mark;float pt;float4 pq,pm,hy;float self;\n'+port(n)+'\n'+port(p))
def frag(a,b,src):i=src.index(a);return src[i:src.index(b,i)]
t1=frag('gAo=vColor.r;diffuseColor.rgb=pal[vR]','`)',mats);t2=frag('if(vR==4){float ac=fract(vU),id=floor(vU),h=','`)}',mats)
ct=js('col_',skin);ey=frag('\nvec2 p=vL.xy-','`)}',skin)
conv=lambda s:port(s).replace('reflectedLight.directDiffuse','dir').replace('reflectedLight.indirectDiffuse','ind').replace('diffuseColor.rgb','alb').replace('normal.y*1.3+normal.x*.5','vN.y*1.3+vN.x*.5')
open(OUT+'PersonParts.hlsl','w').write(HEAD+'// what each part of a person is coloured\nvoid personColour(int vR,float3 vColor,inout float3 alb,inout float gAo,inout float3 gTint){'+conv(t1)+'}\n// the shine across the hair and on metal\nvoid personShine(int vR,float3 vColor,float3 vN,inout float3 dir,inout float3 ind){'+conv(t2)+'}\n')
open(OUT+'CoatParts.hlsl','w').write(HEAD+'void coatColour(int vR,inout float3 alb,inout float gAo,inout float3 gTint,inout float gGlow){'+conv(ct)+'}\n')
open(OUT+'Eye.hlsl','w').write(HEAD+'float3 eyeC,eyeW,glowC;float4 ey,el,lk;\nfloat3 eyeColour(float3 vL,float3 vNN,float3 ink){float3 alb;'+conv(ey).replace('(gl_FrontFacing?1.:1.)','1.').replace('float2(lk.x*1.','float2(lk.x')+'return alb;}\n')
