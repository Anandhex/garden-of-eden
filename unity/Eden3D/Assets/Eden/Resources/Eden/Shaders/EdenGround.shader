// The land: grass, trodden earth, cobbles, ploughed soil, wet banks and snow, blended by the game's own tiles.
Shader "Eden/Ground"
{
    Properties { _GA("Grass",2D)="white"{} _EA("Earth",2D)="white"{} _CA("Cobble",2D)="white"{} _GN("Grass bumps",2D)="gray"{} _EN("Earth bumps",2D)="gray"{} _CN("Cobble bumps",2D)="gray"{} }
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
            TEXTURE2D(_GA);TEXTURE2D(_EA);TEXTURE2D(_CA);TEXTURE2D(_GN);TEXTURE2D(_EN);TEXTURE2D(_CN);SAMPLER(sampler_GA);
            float4 _EdenLand; // snow, dry
            struct A{float4 p:POSITION;float3 n:NORMAL;float4 k:COLOR;};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float4 k:TEXCOORD2;};
            V vert(A a){V o;o.w=TransformObjectToWorld(a.p.xyz);o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.k=a.k;return o;}
            #define TAP(t,u) SAMPLE_TEXTURE2D(t,sampler_GA,u).rgb
            #define TAPB(t,u,b) SAMPLE_TEXTURE2D_BIAS(t,sampler_GA,u,b).rgb
            #define TWO(t,u) lerp(lerp(TAP(t,u),TAPB(t,u,2.4),.62),TAPB(t,(u)*.231+.37,1.5),.38)
            float4 frag(V i):SV_Target{
                float2 u=i.w.xz;float nz=TAP(_EA,u*.21).r*.6+TAP(_GA,u*.5).g*.5-.30;
                float e=smoothstep(.38,.62,i.k.r+(nz-.2)*.55),c=smoothstep(.35,.6,i.k.g+(nz-.2)*.6);float3 wt=float3(1.-e,e*(1.-c),e*c);
                float3 gr=lerp(float3(.17,.33,.055),float3(.36,.50,.09),smoothstep(.15,.5,TAP(_EA,u*.017).r+TWO(_GA,u*.45).g*.6-.12));
                float3 ea=TWO(_EA,u*.34)*float3(1.35,1.18,.98);
                float3 col=gr*wt.x+ea*wt.y+TWO(_CA,u*.42)*float3(1.35,1.25,1.12)*wt.z;
                float f=smoothstep(.35,.65,i.k.b+(nz-.2)*.3),row=smoothstep(-.3,.5,sin(u.x*5.2+nz*1.5));col=lerp(col,lerp(ea*float3(.62,.55,.50),gr*1.05,row*.75),f);
                float wet=smoothstep(.2,.8,i.k.a+(nz-.2)*.3);col=lerp(col,ea*float3(.55,.56,.52),wet);
                col=lerp(col,(float3).86,_EdenLand.x*smoothstep(.1,.5,i.n.y-.35+nz)*(1.-.35*wt.y));
                float3 nn=TAP(_GN,u*.45)*wt.x+TAP(_EN,u*.34)*wt.y+TAP(_CN,u*.42)*wt.z;nn=nn*2.-1.;
                float3 n=normalize(normalize(i.n)+(normalize(float3(nn.x*.8,1.4,nn.y*.8))-float3(0.,1.,0.))*.4);
                return float4(edenFinish(edenLit(col,n,i.w,.55),i.w),1.);}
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
