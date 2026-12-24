// The sky, with its clouds, the sun and stars.
Shader "Eden/Sky"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Background" "Queue"="Background" "PreviewType"="Skybox" }
        Cull Off ZWrite Off
        Pass
        {
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            #include "EdenHeaven.hlsl"
            struct A{float4 p:POSITION;};struct V{float4 p:SV_POSITION;float3 d:TEXCOORD0;};
            V vert(A a){V o;o.p=TransformWorldToHClip(TransformObjectToWorld(a.p.xyz));o.d=a.p.xyz;return o;}
            float4 frag(V i):SV_Target{float3 v=normalize(i.d),c=edenHeaven(v,1.);
                // the horizon sinks into the same air as the land before it
                float3 far=_EdenFog.rgb*float3(.93,.97,1.02)+_EdenSunTint.rgb*(.04+.19*sq(sq(saturate(dot(v,_EdenSunDir.xyz)))));
                return float4(lerp(c,far,smoothstep(.10,-.02,v.y)),1.);}
            ENDHLSL
        }
    }
}
