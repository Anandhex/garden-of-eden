// Rivers and pools. Each point knows which way the water there runs (Ground.cs works it out from the shape of the river), so ripples and foam travel
// with it, round the bends and past the banks.
Shader "Eden/Water"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Transparent" "Queue"="Transparent-200" }
        Pass
        {
            Name "Painted" Tags { "LightMode"="UniversalForward" }
            Blend SrcAlpha OneMinusSrcAlpha ZWrite Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma multi_compile_instancing
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            #include "EdenHeaven.hlsl"
            struct A{float4 p:POSITION;float4 f:TEXCOORD0;UNITY_VERTEX_INPUT_INSTANCE_ID}; // which way it runs and how fast (x, z), how deep (0 shore, 1 middle), white water
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float4 f:TEXCOORD1;};
            V vert(A a){UNITY_SETUP_INSTANCE_ID(a);V o;o.w=TransformObjectToWorld(a.p.xyz);o.p=TransformWorldToHClip(o.w);o.f=a.f;return o;}
            #define WAVE(u) SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,u)
            float2 slope(float2 u){float e=.012;float a=WAVE(u).g,b=WAVE(u+float2(e,0.)).g,c=WAVE(u+float2(0.,e)).g;return float2(a-b,a-c);}
            float4 frag(V i):SV_Target{float t=_EdenTone.w;float2 u=i.w.xz,f=i.f.xy;float sp=length(f),deep=saturate(i.f.z);
                // the picture is carried along for a while, then let go and taken up again; two of them take turns, so it never tears
                float p0=frac(t*.42),p1=frac(t*.42+.5),m=abs(p0*2.-1.);float2 d0=f*(p0-.5)*2.4,d1=f*(p1-.5)*2.4+.37;
                float2 g=lerp(slope((u-d0)*.16),slope((u-d1)*.16),m)+.6*lerp(slope((u-d0)*.41+.2),slope((u-d1)*.41+.6),m)+.35*slope(u*.09+t*.012);
                float3 n=normalize(float3(g.x*(1.3+1.5*sp),1.,g.y*(1.3+1.5*sp))),v=normalize(edenEye()-i.w),r=reflect(-v,n);r.y=abs(r.y);float fr=.03+.97*pow(1.-saturate(dot(n,v)),5.);
                float sky,sh=edenShadow(i.w);float3 bounce;edenAround(i.w,float3(0.,1.,0.),sky,bounce);
                float3 heaven=edenHeaven(r,0.)*lerp(.45,1.,sky),amb=_EdenHemiSky.rgb*EPI*1.6+_EdenSunCol.rgb*sh*.20;
                float3 body=lerp(float3(.105,.120,.070),float3(.016,.040,.038),smoothstep(0.,.75,deep))*amb*1.5;
                float glint=pow(saturate(dot(r,_EdenSunDir.xyz)),420.)*sh;
                body+=edenLamps(i.w)*float3(.05,.055,.045);float3 c=lerp(body,heaven,fr*.96)+_EdenSunCol.rgb*glint*9.;
                // foam: along the banks, in the lee of stones and where it runs white
                float foamA=lerp(WAVE((u-d0)*.23).b,WAVE((u-d1)*.23).b,m),foamB=lerp(WAVE((u-d0)*.55).g,WAVE((u-d1)*.55).g,m);
                float edge=smoothstep(.34,.0,deep)*(.35+.65*saturate(sp)),fo=smoothstep(.92-.55*max(edge,i.f.w),1.12-.45*max(edge,i.f.w),foamA*.75+foamB*.45);
                c=lerp(c,(float3)(.72)*(_EdenSunCol.rgb*sh*EPI+edenHemi(float3(0.,1.,0.))*EPI*1.5),fo*.85);
                return float4(edenFinish(c,i.w),saturate(max(smoothstep(-.02,.30,deep)*lerp(.72,.97,max(deep,fr)),fo)));}
            ENDHLSL
        }
    }
}
