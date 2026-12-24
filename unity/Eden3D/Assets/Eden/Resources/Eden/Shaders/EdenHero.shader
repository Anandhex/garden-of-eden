// A person with painted pictures. The face mesh carries how each point goes when they blink, speak, smile and look aside.
Shader "Eden/Hero"
{
    // named here so that each person's own values reach the picture card when many are drawn together
    Properties
    {
        _Col("Colour, shade", 2D) = "white" {}
        _Nm("Bumps, metal, roughness", 2D) = "bump" {}
        _Dye("Cloth", Vector) = (0,0,0,0)
        _Hair("Hair", Vector) = (0,0,0,0)
        _Skin("Skin", Vector) = (0,0,0,0)
        _Base("Lightness", Vector) = (.2,.2,.2,0)
        lv("Blink, open, smile, look", Vector) = (0,0,0,0)
        _HeadX("", Vector) = (1,0,0,0)
        _HeadY("", Vector) = (0,1,0,0)
        _HeadZ("", Vector) = (0,0,1,0)
    }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        Pass
        {
            Name "Drawn" Tags { "LightMode"="UniversalForward" }
            Cull Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma multi_compile_local _ HERO_FACE
            #pragma vertex vert
            #pragma fragment frag
            #include "Hero.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;float3 uv:TEXCOORD0;
            #ifdef HERO_FACE
                float3 blink:TEXCOORD1;float3 open:TEXCOORD2;float3 smile:TEXCOORD3;float3 look:TEXCOORD5; // not 4: Unity writes there itself
            #endif
            };
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float3 uv:TEXCOORD2;};
            V vert(A a){V o;o.w=TransformObjectToWorld(a.p.xyz);
            #ifdef HERO_FACE
                o.w=heroMove(o.w,a.blink,a.open,a.smile,a.look);
            #endif
                o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.uv=a.uv;return o;}
            float4 frag(V i,bool front:SV_IsFrontFace):SV_Target{return heroShade(i.w,front?i.n:-i.n,i.uv);}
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
            #include "Hero.hlsl"
            #include "EdenShadow.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;};
            float4 vert(A a):SV_POSITION{return edenShadowClip(TransformObjectToWorld(a.p.xyz),TransformObjectToWorldNormal(a.n));}
            float4 frag():SV_Target{return 0;}
            ENDHLSL
        }
    }
}
