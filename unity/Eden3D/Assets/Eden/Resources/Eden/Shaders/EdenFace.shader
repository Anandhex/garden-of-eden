// A drawn face: brows, eyes, nose and mouth come from numbers, so every person has their own and it can move.
Shader "Eden/Face"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Transparent" "Queue"="Transparent-100" }
        Pass
        {
            Name "Drawn" Tags { "LightMode"="UniversalForward" }
            Blend SrcAlpha OneMinusSrcAlpha ZWrite Off Offset -1,-1
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            #include "EdenToon.hlsl"
            #include "Face.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;float2 f:TEXCOORD0;};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float2 f:TEXCOORD2;};
            V vert(A a){V o;o.w=TransformObjectToWorld(a.p.xyz);o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.f=a.f;return o;}
            float4 frag(V i):SV_Target{face(i.f);
                float3 dir,ind;edenToon(AC.rgb,normalize(i.n),i.w,1.,float3(1.12,.94,.92),.66,.22,float2(.66,.74),.55,1.25*_EdenTone.y,dir,ind);
                return float4(edenFinish(dir+ind,i.w),AC.a);}
            ENDHLSL
        }
    }
}
