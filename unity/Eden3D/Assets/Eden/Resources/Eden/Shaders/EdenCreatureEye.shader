// A creature's eye: iris, pupil, lids and light.
Shader "Eden/CreatureEye"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        Pass
        {
            Name "Drawn" Tags { "LightMode"="UniversalForward" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            float4 _Pal[13];
            static float3 pal[13];
            #include "Eye.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;float3 l:TEXCOORD0;};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float3 l:TEXCOORD2;};
            V vert(A a){V o;o.w=TransformObjectToWorld(a.p.xyz);o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.l=a.l;return o;}
            float4 frag(V i):SV_Target{for(int k=0;k<13;k++)pal[k]=_Pal[k].rgb;return float4(edenFinish(eyeColour(i.l,normalize(i.n),(float3)_EdenTone.z),i.w),1.);}
            ENDHLSL
        }
    }
}
