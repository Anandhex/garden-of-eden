// Smoke from fires and chimneys: a few soft puffs that rise, drift, spread and thin out. The mesh has no shape of its own; each corner knows which puff it
// is of (z) and where that puff starts (w), and all the moving is done here. A small fire smokes pale; a big one thick and black.
Shader "Eden/Smoke"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Transparent" "Queue"="Transparent" }
        Pass
        {
            Name "Painted" Tags { "LightMode"="UniversalForward" }
            Blend SrcAlpha OneMinusSrcAlpha ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile_instancing
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            struct A{float4 p:POSITION;float4 u:TEXCOORD0;UNITY_VERTEX_INPUT_INSTANCE_ID};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float4 u:TEXCOORD1;};
            V vert(A a){UNITY_SETUP_INSTANCE_ID(a);V o;
                float3 at=TransformObjectToWorld((float3)0.);float k=length(TransformObjectToWorld(float3(0.,1.,0.))-at);
                float t=frac(_EdenTone.w*.11+a.u.z+at.x*.37),r=(.35+1.5*t)*k,s=a.u.w*6.28;
                float3 c=at+float3(sin(s+t*3.)*.3+t*t*1.6,t*5.5,cos(s*1.7+t*2.)*.3+t*t*.7)*k;
                float3 f=normalize(edenEye()-c),x=normalize(cross(float3(0.,1.,0.),f)),y=cross(f,x);
                float2 q=a.u.xy*2.-1.;o.w=c+(x*q.x+y*q.y)*r;o.p=TransformWorldToHClip(o.w);o.u=float4(q,t,smoothstep(1.,2.2,k));return o;}
            float4 frag(V i):SV_Target{
                float n=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,i.u.xy*.16+float2(i.u.z*.5,i.w.x*.02)).r,l=length(i.u.xy)+(n-.5)*.7;
                float a=smoothstep(1.,.15,l)*smoothstep(0.,.12,i.u.z)*(1.-i.u.z)*lerp(.55,1.,i.u.w);a=min(a,.9);
                float3 c=(float3)(lerp(.3,.55,i.u.z)*lerp(1.,.22,i.u.w))*(_EdenHemiSky.rgb*1.1+_EdenSunCol.rgb*(.22+.12*i.u.y));
                return float4(edenFinish(c,i.w),a);}
            ENDHLSL
        }
    }
}
