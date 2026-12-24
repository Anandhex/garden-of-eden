// The sky, with drawn clouds, the sun and stars.
Shader "Eden/Sky"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Background" "Queue"="Background" "PreviewType"="Skybox" }
        Cull Off ZWrite Off
        Pass
        {
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            float4 _EdenSunTint; // colour of the sun's glow, and how much it is night
            struct A{float4 p:POSITION;};struct V{float4 p:SV_POSITION;float3 d:TEXCOORD0;};
            V vert(A a){V o;o.p=TransformWorldToHClip(TransformObjectToWorld(a.p.xyz));o.d=a.p.xyz;return o;}
            float h(float2 p){return frac(sin(dot(p,float2(127.1,311.7)))*43758.5453);}
            float n(float2 p){float2 i=floor(p),f=frac(p);f=f*f*(3.-2.*f);return lerp(lerp(h(i),h(i+float2(1.,0.)),f.x),lerp(h(i+float2(0.,1.)),h(i+1.),f.x),f.y);}
            float fb(float2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
            float4 frag(V i):SV_Target{float3 v=normalize(i.d),sd=_EdenSunDir.xyz;float y=max(v.y,0.),night=_EdenSunTint.w;float3 hor=_EdenHor.rgb,c=lerp(hor,_EdenTop.rgb,pow(y,.45));
                float s=max(dot(v,sd),0.);c+=_EdenSunTint.rgb*(pow(s,900.)*8.+pow(s,24.)*.28+pow(s,5.)*.14);
                float2 p=v.xz/(abs(v.y+.18)+.001)*1.25+_EdenTone.w*.004;float f=smoothstep(.48,.78,fb(p))*smoothstep(.0,.16,v.y);
                float3 cl=lerp(hor*1.05,(float3)(.55+.45*max(sd.y+.25,0.))+_EdenSunTint.rgb*.35,.62);c=lerp(c,cl*(1.-night*.9),f*.8);
                if(night>.2){float2 q=v.xz/(v.y+.4)*140.;c+=step(.9965,h(floor(q)))*night*(1.-f)*smoothstep(.02,.3,v.y)*.8;}
                return float4(c,1.);}
            ENDHLSL
        }
    }
}
