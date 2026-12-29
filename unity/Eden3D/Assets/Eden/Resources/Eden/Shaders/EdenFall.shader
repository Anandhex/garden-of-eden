// Falling water: a sheet that breaks into strands on the way down and is white where it lands. u.x across, u.y metres fallen, u.z 0 at the lip to 1 at the foot, u.w which sheet.
Shader "Eden/Fall"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Transparent" "Queue"="Transparent-150" }
        Pass
        {
            Name "Painted" Tags { "LightMode"="UniversalForward" }
            Blend SrcAlpha OneMinusSrcAlpha ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma multi_compile_instancing
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;float4 u:TEXCOORD0;UNITY_VERTEX_INPUT_INSTANCE_ID};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float4 u:TEXCOORD2;};
            V vert(A a){UNITY_SETUP_INSTANCE_ID(a);V o;float t=_EdenTone.w;float3 p=a.p.xyz;p.xz+=float2(sin(t*2.1+a.u.y*.6+a.u.w*3.),cos(t*1.7+a.u.y*.5+a.u.w*5.))*.07*a.u.z;o.w=TransformObjectToWorld(p);o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.u=a.u;return o;}
            float4 frag(V i):SV_Target{float t=_EdenTone.w;float2 u=i.u.xy;float k=i.u.z;
                // it speeds up as it falls, so the strands are drawn out longer
                float run=u.y*.13/(1.+.6*k)-t*(.62+.12*i.u.w);
                float a=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,float2(u.x*.36+i.u.w*.37,run*.55)).a,b=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,float2(u.x*1.05+.4,run*1.3)).a,c0=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,float2(u.x*.5,run*.9)).b;
                float s=a*.55+b*.45,side=smoothstep(0.,.22,.5-abs(u.x-.5)+(s-.5)*.22);
                float al=side*smoothstep(.20+.18*k,.62,s+.28*(1.-k)+.30*smoothstep(.82,1.,k));
                float white=saturate(smoothstep(.38,.82,s)*(.55+.45*k)+smoothstep(.80,1.,k)*c0*1.2+smoothstep(.06,0.,k)*.5);
                float sh=edenShadow(i.w);float3 n=normalize(i.n),v=normalize(edenEye()-i.w);if(dot(n,v)<0.)n=-n;
                float back=pow(saturate(dot(-v,_EdenSunDir.xyz)),4.);
                float3 L=_EdenSunCol.rgb*sh*(.35+.45*saturate(dot(n,_EdenSunDir.xyz))+.9*back)*EPI+edenHemi(float3(0.,.7,0.))*EPI*1.25+edenSky(n)*.22;
                // by night the sky is so blue that water would glow with it: it is as grey as what lies round it, and lit by the lamps
                L=lerp(L,(float3)edenGrey(L)*.55,_EdenSunTint.w*.75)+edenLamps(i.w)*.55;
                float3 c=lerp(float3(.34,.44,.44),(float3).93,white*white*.6+white*.4)*L;
                return float4(edenFinish(c,i.w),al*lerp(.26,.90,white));}
            ENDHLSL
        }
    }
}
