// A standard on its pole: old cloth, wood, rope and iron from one picture (Tools/villager/standard.py). Holes and frayed edges are cut out of it, and the free parts of the cloth move in the wind.
Shader "Eden/Standard"
{
    Properties
    {
        _Col("Colour, cut or shade", 2D) = "white" {}
        _Nm("Bumps, metal, roughness", 2D) = "bump" {}
        _Base("Lightness", Vector) = (.2,.2,.2,0)
    }
    HLSLINCLUDE
    #include "Hero.hlsl"
    // k: how free this part of the cloth is (0 on the pole and the yoke). It never swings back through the pole
    float3 standardSway(float3 p,float k){float3 w=TransformObjectToWorld(p),o=TransformObjectToWorld((float3)0.);if(k<=0.)return w;float t=_EdenTone.w*2.3+o.x*.7+o.z*.4;
        float gust=.35+.65*SAMPLE_TEXTURE2D_LOD(_EdenNoise,sampler_EdenNoise,o.xz*.01-_EdenTone.w*.03,0.).r;float3 ahead=TransformObjectToWorldNormal(float3(0.,0.,1.));
        return w+ahead*(.045+sin(p.x*5.2-t+p.y*2.1)*.055+sin(p.x*11.-t*1.7+p.y*3.4)*.018)*k*gust*1.3;}
    ENDHLSL
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="TransparentCutout" "Queue"="AlphaTest" }
        Pass
        {
            Name "Drawn" Tags { "LightMode"="UniversalForward" }
            Cull Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma vertex vert
            #pragma fragment frag
            struct A{float4 p:POSITION;float3 n:NORMAL;float3 uv:TEXCOORD0;float2 k:TEXCOORD1;};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float3 uv:TEXCOORD2;};
            V vert(A a){V o;o.w=standardSway(a.p.xyz,a.k.x);o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.uv=a.uv;return o;}
            float4 frag(V i,bool front:SV_IsFrontFace):SV_Target{clip(SAMPLE_TEXTURE2D(_Col,sampler_Col,i.uv.xy).a-.35);float3 n=normalize(i.n);if(dot(n,edenEye()-i.w)<0.)n=-n;return heroShade(i.w,n,i.uv);}
            ENDHLSL
        }
        Pass
        {
            Name "ShadowCaster" Tags { "LightMode"="ShadowCaster" }
            ZWrite On ZTest LEqual ColorMask 0 Cull Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenShadow.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;float3 uv:TEXCOORD0;float2 k:TEXCOORD1;};
            struct V{float4 p:SV_POSITION;float2 uv:TEXCOORD0;};
            V vert(A a){V o;o.p=edenShadowClip(standardSway(a.p.xyz,a.k.x),TransformObjectToWorldNormal(a.n));o.uv=a.uv.xy;return o;}
            float4 frag(V i):SV_Target{clip(SAMPLE_TEXTURE2D(_Col,sampler_Col,i.uv).a-.35);return 0;}
            ENDHLSL
        }
    }
}
