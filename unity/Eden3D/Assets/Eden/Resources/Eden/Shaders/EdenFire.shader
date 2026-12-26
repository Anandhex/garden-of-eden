// Flames: an upright sheet that turns to the eye, with tongues of fire climbing through it. The mesh is one square; the shape, the colour and all the
// moving are done here.
Shader "Eden/Fire"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Transparent" "Queue"="Transparent+10" }
        Pass
        {
            Name "Painted" Tags { "LightMode"="UniversalForward" }
            Blend One OneMinusSrcAlpha ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile_instancing
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            struct A{float4 p:POSITION;float4 u:TEXCOORD0;UNITY_VERTEX_INPUT_INSTANCE_ID};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 u:TEXCOORD1;};
            V vert(A a){UNITY_SETUP_INSTANCE_ID(a);V o;
                float3 at=TransformObjectToWorld((float3)0.);float k=length(TransformObjectToWorld(float3(0.,1.,0.))-at);
                float3 f=edenEye()-at;f.y=0.;f=normalize(f+float3(0.,0.,.0001));float3 x=float3(f.z,0.,-f.x);
                o.w=at+(x*(a.u.x-.5)*1.25+float3(0.,1.,0.)*(a.u.y*1.55-.12)+f*.12)*k;o.p=TransformWorldToHClip(o.w);
                o.u=float3(a.u.x*2.-1.,a.u.y,frac(at.x*.713+at.z*.391));return o;}
            float4 frag(V i):SV_Target{
                float t=_EdenTone.w,y=i.u.y,s=i.u.z*7.;
                float n=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,float2(i.u.x*.16+s,y*.2-t*.32)).r;
                float m=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,float2(i.u.x*.34-s,y*.3-t*.55)).r;
                float x=i.u.x+(n-.5)*2.4*y;
                float w=.8*sqrt(saturate(1.-y))*smoothstep(-.08,.22,y)+.02;
                float h=1.-abs(x)/w-y*.75+(m-.5)*2.3*(.3+y);
                h*=smoothstep(1.,.75,y);
                float a=smoothstep(.02,.2,h);
                float3 c=lerp(float3(.75,.09,.01),float3(1.,.3,.02),smoothstep(.05,.4,h));c=lerp(c,float3(1.,.78,.28),smoothstep(.45,1.1,h));
                return float4(edenFinish(c*1.25,i.w)*a,a*.85);}
            ENDHLSL
        }
    }
}
