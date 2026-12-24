// Flags, banners and bunting: cloth that hangs from one side and moves more the further it is from there, dyed in the place's colours.
Shader "Eden/Cloth"
{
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
            #include "EdenWave.hlsl"
            float4 _Color,_Trim; // the cloth; its border and sign, and which sign (0 none, 1 sun, 2 chevron, 3 cross, 4 waves)
            struct A{float4 p:POSITION;float3 n:NORMAL;float4 u:TEXCOORD0;UNITY_VERTEX_INPUT_INSTANCE_ID};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float4 u:TEXCOORD1;};
            V vert(A a){UNITY_SETUP_INSTANCE_ID(a);V o;o.w=edenWave(a.p.xyz,a.u);o.p=TransformWorldToHClip(o.w);o.u=a.u;return o;}
            float4 frag(V i):SV_Target{float3 v=edenEye()-i.w,n=normalize(cross(ddy(i.w),ddx(i.w)));if(dot(n,v)<0.)n=-n;float2 q=i.u.xy*2.-1.,p=q*float2(1.,i.u.w);float s=0.,r=length(p),a=atan2(p.y,p.x);
                float2 e=float2(1.-abs(q.x),i.u.w-abs(p.y));float edge=step(min(e.x,e.y),.10);
                if(_Trim.w>3.5)s=step(abs(p.y+sin(p.x*6.)*.10),.09)+step(abs(p.y-.38+sin(p.x*6.)*.10),.07)+step(abs(p.y+.38+sin(p.x*6.)*.10),.07);
                else if(_Trim.w>2.5)s=step(min(abs(p.x),abs(p.y)),.11)*step(max(abs(p.x),abs(p.y)),.62);
                else if(_Trim.w>1.5)s=step(abs(p.y-abs(p.x)*.8+.25),.13)*step(abs(p.x),.66);
                else if(_Trim.w>.5)s=step(r,.30)+step(abs(r-.5),.12)*step(.35,sin(a*10.));
                float3 c=lerp(_Color.rgb,_Trim.rgb,saturate(edge+s)*step(.5,_Trim.w));float weave=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,i.u.xy*float2(1.,i.u.w)*1.3).g;c*=.80+.36*weave;
                return float4(edenFinish(edenLitBy(c,n,i.w,.50,1.,0.,.5),i.w),1.);}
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
            #pragma multi_compile_instancing
            #include "EdenCore.hlsl"
            #include "EdenShadow.hlsl"
            #include "EdenWave.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;float4 u:TEXCOORD0;UNITY_VERTEX_INPUT_INSTANCE_ID};
            float4 vert(A a):SV_POSITION{UNITY_SETUP_INSTANCE_ID(a);return edenShadowClip(edenWave(a.p.xyz,a.u),TransformObjectToWorldNormal(a.n));}
            float4 frag():SV_Target{return 0;}
            ENDHLSL
        }
    }
}
