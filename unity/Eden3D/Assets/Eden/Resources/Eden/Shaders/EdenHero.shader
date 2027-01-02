// A person with painted pictures. The face mesh carries how each point goes when they blink, speak, smile and look aside.
Shader "Eden/Hero"
{
    // named here so that each person's own values reach the picture card when many are drawn together
    Properties
    {
        _Col("Colour, shade", 2D) = "white" {}
        _Nm("Bumps, metal, roughness", 2D) = "bump" {}
        _Grain("Grain of skin", 2D) = "gray" {}
        _Dye("Cloth", Vector) = (0,0,0,0)
        _Hair("Hair", Vector) = (0,0,0,0)
        _Skin("Skin", Vector) = (0,0,0,0)
        _Base("Lightness", Vector) = (.2,.2,.2,0)
        lv("Blink, open, smile, look", Vector) = (0,0,0,0)
        _HeadX("", Vector) = (1,0,0,0)
        _HeadY("", Vector) = (0,1,0,0)
        _HeadZ("", Vector) = (0,0,1,0)
        _Lid("Lids at rest", Float) = 0
        _Eye("Eyes", Vector) = (0,0,0,0)
        _Mole0("Mole", Vector) = (0,0,0,0)
        _Mole1("Mole", Vector) = (0,0,0,0)
        _Mole2("Mole", Vector) = (0,0,0,0)
        _Worn("How lined the skin is", Float) = 0
        _Young("The face without its lines, for the young", 2D) = "gray" {}
        _HasYoung("Has such a picture", Float) = 0
        _Ball("Roundness under the lids", Float) = 0
        _Coarse("Thick homespun for the cold", Float) = 0
        _Strands("Strands cut out by the card", Float) = 0
    }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        Pass
        {
            Name "Drawn" Tags { "LightMode"="UniversalForward" }
            Cull Off
            AlphaToMask [_Strands]
            HLSLPROGRAM
            #pragma target 4.5
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma multi_compile_local _ HERO_FACE HERO_LOCK
            #pragma vertex vert
            #pragma fragment frag
            #include "Hero.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;float3 uv:TEXCOORD0;
            #ifdef HERO_FACE
                float3 blink:TEXCOORD1;float3 open:TEXCOORD2;float3 smile:TEXCOORD3;float3 look:TEXCOORD5;float3 shut:TEXCOORD6; // not 4: Unity writes there itself. shut: the way the lids face once they are down, for those who have it
            #endif
            #ifdef HERO_LOCK
                float3 lk:TEXCOORD1; // across, along, a number of its own
            #endif
            };
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float3 uv:TEXCOORD2;
            #ifdef HERO_LOCK
                float3 lk:TEXCOORD3;
            #endif
            #ifdef HERO_FACE
                float sh:TEXCOORD3;
            #endif
            };
            V vert(A a){V o;o.w=TransformObjectToWorld(a.p.xyz);
            #ifdef HERO_FACE
                o.w=heroMove(o.w,TransformObjectToWorldNormal(a.n),a.blink,a.open,a.smile,a.look);
            #endif
                o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.uv=a.uv;
            #ifdef HERO_FACE
                o.sh=length(a.shut)*lv.x;o.n=heroShut(o.n,a.shut,o.sh);
            #endif
            #ifdef HERO_LOCK
                o.lk=a.lk;
            #endif
                return o;}
            #ifdef HERO_LOCK
            // a person's strand covers as many of a pixel's four parts as it is thick, each lock its own parts first: left to the graphics card, half covered
            // pixels turn into a pattern of dark dots against a light wall. An animal's coat is left to the card (_Strands 1).
            // Squared, for dark hair in a half covered pixel looks darker than half
            float4 frag(V i,out uint parts:SV_Coverage):SV_Target{float4 c=heroLock(i.w,i.n,i.uv,i.lk);uint k=(uint)(sq(saturate(c.a))*4.+.5),m=(1u<<k)-1u,r=(uint)(frac(i.lk.z*7.31)*3.99);parts=_Strands>.5?15u:((m<<r)|(m>>(4u-r)))&15u;return c;}
            #else
            float4 frag(V i,bool front:SV_IsFrontFace):SV_Target{
            #ifdef HERO_FACE
                heroSmooth=saturate(i.sh);front=front||(i.uv.z<.4&&dot(i.n,edenEye()-i.w)>0.); // a sliver of skin that turns over as the face changes is lit like the skin round it
            #endif
                return heroShade(i.w,front?i.n:-i.n,i.uv);}
            #endif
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
