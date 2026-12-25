// What people hold, when the game knows what it is like: the metal of its tier, wear and rust, and the light of the magic in it.
Shader "Eden/Thing"
{
    Properties { [MainTexture] _Map("Picture",2D)="white"{} }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        Pass
        {
            Name "Painted" Tags { "LightMode"="UniversalForward" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            float4 _Color,_Metal,_Fit; // of the model; of the metal; of brass and gold
            float4 _Aura; // the light of its magic, and how strong
            float4 _How;  // built by the game, has a picture, how much its greys take the metal, how it shines
            float4 _Wear; // how worn, how deep the magic colours the metal
            TEXTURE2D(_Map);SAMPLER(sampler_Map);
            struct A{float4 p:POSITION;float3 n:NORMAL;float2 u:TEXCOORD0;float3 c:TEXCOORD1;};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float2 u:TEXCOORD2;float3 c:TEXCOORD3;float3 o:TEXCOORD4;};
            V vert(A a){V o;o.w=TransformObjectToWorld(a.p.xyz);o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.u=a.u;o.c=a.c;o.o=a.p.xyz;return o;}
            float4 frag(V i):SV_Target{
                float3 n=normalize(i.n),c=_Color.rgb;float metal=0.,fit=0.;
                if(_How.x>.5){c*=i.c;metal=step(.5,i.u.x)*step(i.u.x,1.5);fit=step(1.5,i.u.x);}
                else{if(_How.y>.5)c*=SAMPLE_TEXTURE2D(_Map,sampler_Map,i.u).rgb;
                    // what is grey on a model is its metal
                    float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));metal=_How.z*(1.-smoothstep(.22,.42,(hi-lo)/max(hi,.01)))*smoothstep(.01,.05,hi);}
                c=lerp(c,_Metal.rgb*clamp(pow(max(edenGrey(c),.001)/.24,.55),.45,1.5),metal);c=lerp(c,_Fit.rgb,fit);c=lerp(c,_Aura.rgb*.45,metal*_Wear.y);
                float m=max(metal,fit),st=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,i.o.xy*3.1+i.o.z*float2(1.7,2.3)).r;
                float rust=_Wear.x*m*smoothstep(.75-.5*_Wear.x,.95-.4*_Wear.x,st+.12);
                c=lerp(c*(1.-.25*_Wear.x),float3(.16,.065,.028),rust);
                float3 lit=edenLitBy(max(c,0.),n,i.w,.44,1.,lerp(.10,_How.w,m*(1.-rust)),0.);
                // bright metal catches the sky at its edges
                float3 v=normalize(edenEye()-i.w);float f=1.-saturate(dot(n,v));lit+=edenSky(reflect(-v,n))*lerp((float3)1.,_Aura.rgb,_Wear.y)*_How.w*m*(1.-rust)*(.10+.5*f*f*f);
                lit=edenFinish(lit,i.w);
                // the magic runs along it, and breathes
                float s=_EdenTone.w,run=.5+.5*sin(i.o.y*11.-s*2.4+st*3.);run*=run;
                float g=_Aura.w*(.75+.25*sin(s*1.6))*(.10+.45*f*f+.45*run*run)*(.35+.65*m);   // less in the wood than in the metal
                return float4(lit+_Aura.rgb*g,1.);}
            ENDHLSL
        }
        Pass
        {
            Name "ShadowCaster" Tags { "LightMode"="ShadowCaster" }
            ZWrite On ZTest LEqual ColorMask 0
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            #include "EdenShadow.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;};
            struct V{float4 p:SV_POSITION;};
            V vert(A a){V o;o.p=edenShadowClip(TransformObjectToWorld(a.p.xyz),TransformObjectToWorldNormal(a.n));return o;}
            float4 frag(V i):SV_Target{return 0;}
            ENDHLSL
        }
    }
}
