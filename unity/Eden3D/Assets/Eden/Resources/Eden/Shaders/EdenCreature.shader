// A drawn creature: its coat, markings and scales are painted here from numbers, so a new kind needs no new picture.
Shader "Eden/Creature"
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
            float4 _Pal[13];
            struct A{float4 p:POSITION;float3 n:NORMAL;float4 a:TEXCOORD0;float4 c:TEXCOORD1;};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float l:TEXCOORD1;nointerpolation int r:TEXCOORD2;};
            V vert(A a){V o;o.r=(int)(a.a.x+.5);o.l=a.c.z>.99?1.:0.;float3 w=TransformObjectToWorld(a.p.xyz);float z=TransformWorldToHClip(w).w;
                w+=TransformObjectToWorldNormal(a.n)*clamp(.0010+.00080*z,.0008,.02)*(1.-.45*o.l);o.p=TransformWorldToHClip(w);o.w=w;return o;}
            float4 frag(V i):SV_Target{float3 p=_Pal[i.r].rgb,c=p*lerp(float3(.24,.17,.20),float3(.46,.38,.40),i.l)*_EdenTone.z;if(i.r==8)c=p*.6;return float4(edenFinish(c,i.w),1.);}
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
            float4 _Pal[13];float sheen;
            static float3 pal[13];
            #include "Coat.hlsl"
            #include "CoatParts.hlsl"
            #include "EdenToon.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;float4 a:TEXCOORD0;float4 c:TEXCOORD1;float3 b:TEXCOORD2;};
            // the palette number travels as a float: looked up from an int input, Unity 6 cannot compile this for Metal
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float4 a:TEXCOORD2;float4 c:TEXCOORD3;float3 b:TEXCOORD4;nointerpolation float r:TEXCOORD5;};
            V vert(A a){V o;o.w=TransformObjectToWorld(a.p.xyz);o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.a=a.a;o.c=a.c;o.b=a.b;o.r=a.a.x;return o;}
            float4 frag(V i):SV_Target{
                for(int k=0;k<13;k++)pal[k]=_Pal[k].rgb;
                vA=i.a;vC=i.c;vB=i.b;float3 alb=1.,tint=1.,n=normalize(i.n),v=normalize(edenEye()-i.w);float ao=1.,glow=0.;
                coatColour((int)(i.r+.5),alb,ao,tint,glow);
                float3 dir,ind;edenToon(alb,n,i.w,ao,tint,.55,.20,float2(.68,.76),.50,0.,dir,ind);
                float h=pow(max(dot(n,normalize(_EdenSunDir.xyz+v)),0.),46.);dir+=smoothstep(.45,.55,h)*sheen*sheen*_EdenSunCol.rgb*edenShadow(i.w)*.09*(alb+.25);
                float3 c=dir+ind;if(glow>0.){float f=max(dot(v,n),0.);c=lerp(c,pal[8]*(.75+.75*f*f)*max(vA.y,.8),glow);}
                return float4(edenFinish(c,i.w),1.);}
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
