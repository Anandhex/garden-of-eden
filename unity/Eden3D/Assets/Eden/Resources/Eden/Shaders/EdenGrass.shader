// Blades of grass, each a bent strip: the colour of the ground they stand in, lighter at the tip, moved by gusts and pressed aside by the player.
Shader "Eden/Grass"
{
    Properties { _GA("Grass",2D)="white"{} _EA("Earth",2D)="white"{} }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        Cull Off
        Pass
        {
            Name "Painted" Tags { "LightMode"="UniversalForward" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma multi_compile_instancing
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            #include "EdenEarth.hlsl"
            float4 _EdenSee;
            struct A{float4 p:POSITION;float3 n:NORMAL;float2 u:TEXCOORD0;UNITY_VERTEX_INPUT_INSTANCE_ID};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float2 u:TEXCOORD2;float3 g:TEXCOORD3;};
            V vert(A a){UNITY_SETUP_INSTANCE_ID(a);V o;float3 w=TransformObjectToWorld(a.p.xyz),r=TransformObjectToWorld((float3)0.);float h=a.u.y;
                float gust=NOISE(r.xz*.018-_EdenTone.w*float2(.035,.022)).r,flut=sin(_EdenTone.w*2.6+r.x*1.7+r.z*1.3+a.u.x*6.3);
                w.xz+=float2(.8,.5)*(smoothstep(.35,.75,gust)*.26+flut*.03)*h*h;w.y-=gust*.05*h*h;
                float2 d=w.xz-_EdenSee.xz;float l=length(d);w.xz+=d/max(l,.05)*.34*h*smoothstep(.75,.1,l)*_EdenSee.w;
                o.w=w;o.p=TransformWorldToHClip(w);o.n=normalize(TransformObjectToWorldNormal(a.n)*.7+float3(0.,1.,0.));o.u=a.u;o.g=edenGrass(r.xz);return o;}
            float4 frag(V i):SV_Target{float h=i.u.y;float3 c=i.g*lerp(.70,1.55,h)*(.75+.5*i.u.x);c=lerp(c,c*float3(1.25,1.06,.66)+.006,h*h*.6);c=lerp(c,float3(.21,.17,.085),step(.93,frac(i.u.x*7.3))*.75);c=lerp(c,(float3).86,_EdenLand.x*h*.8);
                return float4(edenFinish(edenLitBy(c,normalize(i.n),i.w,.50,lerp(.45,1.,h),.35+.4*_EdenWet.x,.8*h),i.w),1.);}
            ENDHLSL
        }
    }
}
