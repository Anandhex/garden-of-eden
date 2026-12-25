// Houses, trees, stalls and grass: painted pictures with the noise taken out, lit by the sun and the sky.
Shader "Eden/Kit"
{
    Properties { [MainTexture] _Map("Picture",2D)="white"{} _Nm("Bumps",2D)="gray"{} [Enum(UnityEngine.Rendering.CullMode)] _Cull("Cull",Float)=2 }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        Cull [_Cull]
        Pass
        {
            Name "Painted" Tags { "LightMode"="UniversalForward" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma multi_compile_instancing
            #pragma multi_compile_local _ _LEAF _GRASS
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            float4 _Color,_Emis,_Paint; // _Paint: has a picture, has bumps, how bumpy, how much sky
            float4 _EdenLand; // snow, dry
            TEXTURE2D(_Map);SAMPLER(sampler_Map);TEXTURE2D(_Nm);SAMPLER(sampler_Nm);
            struct A{float4 p:POSITION;float3 n:NORMAL;float2 u:TEXCOORD0;float3 c:TEXCOORD1;UNITY_VERTEX_INPUT_INSTANCE_ID};
            // leaves and grass move in the wind
            float3 edenSway(float3 p,float2 u){
                #if defined(_LEAF)
                float3 o=TransformObjectToWorld((float3)0.);float a=_EdenTone.w*1.3+o.x*.3-o.z*.2;p+=float3(sin(a+p.y),sin(a*1.7+p.x*2.)*.4,cos(a*.8+p.y))*.035*smoothstep(1.,6.,p.y);
                #elif defined(_GRASS)
                float3 o=TransformObjectToWorld((float3)0.);float a=_EdenTone.w*1.6+o.x*.6-o.z*.45;p.x+=sin(a)*.07*u.y;p.z+=cos(a*.8)*.05*u.y;
                #endif
                return p;}
            float4 _EdenSee; // where the player is, so that leaves in front of them can be left out
            #if defined(_LEAF)
            void edenPart(float3 w,float2 at){float3 e=edenEye(),d=_EdenSee.xyz-e,q=w-e;float l=max(length(d),.01),t=dot(q,d)/l,r=length(q-d*(t/l)),k=frac(sin(dot(floor(at),float2(12.9898,78.233)))*43758.5453);
                if(_EdenSee.w>.5&&t<l+.3)clip(max(length(q)-2.4,r-(.8+.22*max(t,0.)))+.5-k);}
            #endif
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float2 u:TEXCOORD2;float3 c:TEXCOORD3;};
            V vert(A a){UNITY_SETUP_INSTANCE_ID(a);V o;o.w=TransformObjectToWorld(edenSway(a.p.xyz,a.u));o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.u=a.u;o.c=a.c;return o;}
            float4 frag(V i):SV_Target{
                #if defined(_LEAF)
                edenPart(i.w,i.p.xy);
                #endif
                float3 alb=_Color.rgb*i.c,n=normalize(i.n);
                #if defined(_GRASS)
                float4 t=SAMPLE_TEXTURE2D(_Map,sampler_Map,i.u);clip(t.a-.35);alb*=t.rgb;
                #else
                if(_Paint.x>.5){float4 t0=SAMPLE_TEXTURE2D(_Map,sampler_Map,i.u),t1=SAMPLE_TEXTURE2D_BIAS(_Map,sampler_Map,i.u,2.6);
                    #if defined(_LEAF)
                    clip(t0.a-.42);
                    #endif
                    float3 t=lerp(t1.rgb,t0.rgb,.55);alb*=lerp((float3)edenGrey(t),t,1.06)*1.15;}
                if(_Paint.y>.5)n=edenBump(n,i.w,i.u,SAMPLE_TEXTURE2D(_Nm,sampler_Nm,i.u).rgb,_Paint.z);
                #endif
                #if defined(_LEAF)
                return float4(edenFinish(edenLitBy(max(alb,0.),n,i.w,_Paint.w,1.,.03,.55),i.w),1.);
                #else
                // weather: broad stains, a dark foot where rain splashes, snow on what faces up
                float st=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,i.w.xz*.06+i.w.y*float2(.05,.09)).r;alb*=.84+.32*st;
                alb=lerp(alb,(float3).86,_EdenLand.x*(1.-edenIndoors(i.w))*smoothstep(.35,.7,normalize(i.n).y));
                float3 lit=edenFinish(edenLitBy(max(alb,0.),n,i.w,_Paint.w,1.,.10,0.),i.w);
                return float4(lit+_Emis.rgb*.62,1.);   // what glows is brighter than paper white, for the lens to spread
                #endif
                }
            ENDHLSL
        }
        Pass
        {
            Name "ShadowCaster" Tags { "LightMode"="ShadowCaster" }
            ZWrite On ZTest LEqual ColorMask 0 Cull [_Cull]
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_instancing
            #pragma multi_compile_local _ _LEAF _GRASS
            #include "EdenCore.hlsl"
            #include "EdenShadow.hlsl"
            float4 _Color,_Emis,_Paint; // _Paint: has a picture, has bumps, how bumpy, how much sky
            TEXTURE2D(_Map);SAMPLER(sampler_Map);TEXTURE2D(_Nm);SAMPLER(sampler_Nm);
            struct A{float4 p:POSITION;float3 n:NORMAL;float2 u:TEXCOORD0;float3 c:TEXCOORD1;UNITY_VERTEX_INPUT_INSTANCE_ID};
            // leaves and grass move in the wind
            float3 edenSway(float3 p,float2 u){
                #if defined(_LEAF)
                float3 o=TransformObjectToWorld((float3)0.);float a=_EdenTone.w*1.3+o.x*.3-o.z*.2;p+=float3(sin(a+p.y),sin(a*1.7+p.x*2.)*.4,cos(a*.8+p.y))*.035*smoothstep(1.,6.,p.y);
                #elif defined(_GRASS)
                float3 o=TransformObjectToWorld((float3)0.);float a=_EdenTone.w*1.6+o.x*.6-o.z*.45;p.x+=sin(a)*.07*u.y;p.z+=cos(a*.8)*.05*u.y;
                #endif
                return p;}
            static const float _EdenGap=.50; // how much of a crown is closed
            struct V{float4 p:SV_POSITION;float2 u:TEXCOORD0;float3 w:TEXCOORD1;float h:TEXCOORD2;};
            V vert(A a){UNITY_SETUP_INSTANCE_ID(a);V o;o.u=a.u;o.h=a.p.y;o.w=TransformObjectToWorld(edenSway(a.p.xyz,a.u));o.p=edenShadowClip(o.w,TransformObjectToWorldNormal(a.n));return o;}
            float4 frag(V i):SV_Target{
                #if defined(_LEAF)
                clip(SAMPLE_TEXTURE2D(_Map,sampler_Map,i.u).a-.42);
                // gaps in a crown: the same ones all along a line to the sun, so that beams reach a wood's floor through crown after crown
                float2 g=(i.w.xz-_EdenSunDir.xz/max(_EdenSunDir.y,.2)*i.w.y)*.075;
                clip(_EdenGap-SAMPLE_TEXTURE2D_LOD(_EdenNoise,sampler_EdenNoise,g,0.).r*step(1.6,i.h));
                #endif
                return 0;}
            ENDHLSL
        }
    }
}
