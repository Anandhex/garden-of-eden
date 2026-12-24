#define CBUFFER_START(n)
#define CBUFFER_END
float4x4 S_VP;float4x4 S_V;float4x4 S_LVP;float4x4 S_M;float4 S_Eye;
#define TEXTURE2D(t) Texture2D t
#define SAMPLER(s) SamplerState s
#define SAMPLE_TEXTURE2D(t,s,u) t.Sample(s,u)
#define SAMPLE_TEXTURE2D_LOD(t,s,u,l) t.SampleLevel(s,u,l)
#define TEXTURE3D(t) Texture3D t
#define SAMPLE_TEXTURE3D_LOD(t,s,u,l) t.SampleLevel(s,u,l)
#define SAMPLE_TEXTURE2D_BIAS(t,s,u,b) t.SampleBias(s,u,b)
#define UNITY_VERTEX_INPUT_INSTANCE_ID
#define UNITY_SETUP_INSTANCE_ID(a)
#define UNITY_MATRIX_V S_V
Texture2D S_Sh;SamplerState sampler_S_Sh;
float3 TransformObjectToWorld(float3 p){return mul(S_M,float4(p,1.)).xyz;}
float3 TransformObjectToWorldNormal(float3 n){float3x3 m=(float3x3)S_M;float3x3 t=transpose(m);float3 s=float3(dot(t[0],t[0]),dot(t[1],t[1]),dot(t[2],t[2]));return normalize(mul(m,n/s));}
float4 TransformWorldToHClip(float3 w){return mul(S_VP,float4(w,1.));}
float3 edenEye(){return S_Eye.xyz;}
float4 edenShadowClip(float3 w,float3 n){return mul(S_LVP,float4(w-n*.02,1.));}
float edenCast(float3 w){float4 p=mul(S_LVP,float4(w,1.));float3 q=p.xyz*.5+.5;if(any(q<0.)||any(q>1.))return 1.;float s=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)s+=S_Sh.SampleLevel(sampler_S_Sh,q.xy+float2(i,j)/4096.,0.).r<q.z-.0006?0.:1.;return s/9.;}
Texture2D S_Deep;SamplerState sampler_S_Deep;float4 S_Size;
float edenDeep(float4 p){float d=S_Deep.SampleLevel(sampler_S_Deep,p.xy/S_Size.xy,0.).r;return .2*1000./(1000.1-(d*2.-1.)*999.9)*1.;}

#define SAMPLE_TEXTURE2D_GRAD(t,s,u,x,y) t.SampleGrad(s,u,x,y)
