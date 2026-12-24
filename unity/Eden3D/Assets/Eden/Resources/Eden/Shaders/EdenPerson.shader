// A drawn person: skin, cloth and hair in two tones with an ink line. The mesh says which part each point is.
Shader "Eden/Person"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        Pass
        {
            Name "Ink" Tags { "LightMode"="SRPDefaultUnlit" }
            Cull Front
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            float4 _Pal[8];
            struct A{float4 p:POSITION;float3 n:NORMAL;float2 r:TEXCOORD1;};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;nointerpolation int r:TEXCOORD1;};
            V vert(A a){V o;int r=(int)floor(a.r.x*8.);float3 w=TransformObjectToWorld(a.p.xyz);float z=TransformWorldToHClip(w).w;
                w+=TransformObjectToWorldNormal(a.n)*clamp(.0009+.00075*z,.0012,.008)*(r==4?.62:1.);o.p=TransformWorldToHClip(w);o.w=w;o.r=r;return o;}
            float4 frag(V i):SV_Target{float3 c=_Pal[i.r].rgb*(i.r==0?float3(.42,.20,.16):i.r==4?float3(.36,.30,.34):float3(.16,.13,.17))*_EdenTone.z;return float4(edenFinish(c,i.w),1.);}
            ENDHLSL
        }
        Pass
        {
            Name "Drawn" Tags { "LightMode"="UniversalForward" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            float4 _Pal[8];
            static float3 pal[8];
            #include "Scalp.hlsl"
            #include "PersonParts.hlsl"
            #include "EdenToon.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;float3 c:TEXCOORD0;float2 r:TEXCOORD1;float3 h:TEXCOORD2;};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float3 c:TEXCOORD2;float3 h:TEXCOORD3;float u:TEXCOORD4;nointerpolation int r:TEXCOORD5;};
            V vert(A a){V o;o.w=TransformObjectToWorld(a.p.xyz);o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.c=a.c;o.h=a.h;o.u=a.r.y;o.r=(int)floor(a.r.x*8.);return o;}
            float4 frag(V i):SV_Target{
                for(int k=0;k<8;k++)pal[k]=_Pal[k].rgb;
                vH=i.h;vU=i.u;float3 alb=1.,tint=1.,n=normalize(i.n);float ao=1.;
                personColour(i.r,i.c,alb,ao,tint);
                float3 dir,ind;edenToon(alb,n,i.w,ao,tint,.66,.22,float2(.66,.74),.55,1.25*_EdenTone.y,dir,ind);
                personShine(i.r,i.c,mul((float3x3)UNITY_MATRIX_V,n),dir,ind);
                return float4(edenFinish(dir+ind,i.w),1.);}
            ENDHLSL
        }
        Pass
        {
            Name "ShadowCaster" Tags { "LightMode"="ShadowCaster" }
            ZWrite On ZTest LEqual ColorMask 0 Cull Back
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            #include "EdenShadow.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;};
            float4 vert(A a):SV_POSITION{return edenShadowClip(TransformObjectToWorld(a.p.xyz),TransformObjectToWorldNormal(a.n));}
            float4 frag():SV_Target{return 0;}
            ENDHLSL
        }
    }
}
