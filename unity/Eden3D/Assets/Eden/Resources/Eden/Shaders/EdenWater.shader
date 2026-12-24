// Still and slow water: the sky in it, a few drawn ripples and the sun.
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
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            struct A{float4 p:POSITION;};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;};
            V vert(A a){V o;o.w=TransformObjectToWorld(a.p.xyz);o.p=TransformWorldToHClip(o.w);return o;}
            float4 frag(V i):SV_Target{float t=_EdenTone.w;float2 u=i.w.xz;
                float2 g=float2(cos(u.x*1.7+u.y*.6+t*.9)+.6*cos(u.x*3.9-u.y*2.1-t*1.3),cos(u.y*1.9-u.x*.7+t*.8)+.6*cos(u.y*4.3+u.x*1.7+t*1.1))*.06;
                float3 n=normalize(float3(g.x,1.,g.y)),v=normalize(edenEye()-i.w),r=reflect(-v,n);float f=.06+.94*pow(1.-saturate(dot(n,v)),5.);
                float3 sky=lerp(_EdenHor.rgb,_EdenTop.rgb,pow(saturate(r.y),.45)),deep=float3(.05,.16,.17)*(.35+.65*edenShadow(i.w))*(_EdenSunCol.rgb*.3+.25*_EdenHemiSky.rgb);
                float line_=smoothstep(.93,.97,sin(u.x*1.3+sin(u.y*.8+t*.5)*2.)*sin(u.y*2.6+t*.7+sin(u.x*.7)*1.5));
                float3 c=lerp(deep,sky,f)+line_*.10*_EdenHor.rgb+smoothstep(.985,.995,dot(r,_EdenSunDir.xyz))*_EdenSunCol.rgb*.4;
                return float4(edenFinish(c,i.w),.86);}
            ENDHLSL
        }
    }
}
