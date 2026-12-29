// The air itself. A net of points is laid over the picture; from each a line runs into the world and asks at every step whether the sun gets there, so light
// streams between columns, leaves and roofs. What was gathered by eight distances is kept, and each pixel takes what lies in front of the thing it shows.
Shader "Eden/Air"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Transparent" "Queue"="Transparent+400" }
        Pass
        {
            Name "Painted" Tags { "LightMode"="UniversalForward" }
            Blend One OneMinusSrcAlpha ZTest Always ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            #ifndef EDEN_SHIM
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"
            float edenDeep(float4 p){return LinearEyeDepth(SampleSceneDepth(GetNormalizedScreenSpaceUV(p)),_ZBufferParams);}
            #endif
            float4 _EdenCamR,_EdenCamU,_EdenCamF; // the camera's right and up, as wide as its view, and forward
            float4 _EdenAir; // dust in the air, how high it reaches, how much ground mist, the height of the ground here
            float4 _EdenMist[4]; // where water throws up mist, and how far
            struct A{float4 p:POSITION;};
            struct V{float4 p:SV_POSITION;float4 a:TEXCOORD0;float4 b:TEXCOORD1;float4 m:TEXCOORD2;float4 q:TEXCOORD3;float3 d:TEXCOORD4;};
            static const float at[9]={.4,3.,7.,13.,21.,32.,46.,66.,110.};
            V vert(A a){V o;float2 s=a.p.xy*2.-1.;float3 e=edenEye(),d=_EdenCamF.xyz+_EdenCamR.xyz*s.x+_EdenCamU.xyz*s.y;o.d=d;o.p=TransformWorldToHClip(e+d);o.p.z=.5*o.p.w;
                float li[8],mi[8];float L=0.,M=0.,len=length(d);
                for(int k=0;k<8;k++){float z0=at[k],z1=at[k+1],h=(z1-z0)*.5;
                    for(int j=0;j<2;j++){float3 w=e+d*(z0+h*(j+.5));float y=max(w.y-_EdenAir.w,0.);
                        float n=SAMPLE_TEXTURE2D_LOD(_EdenNoise,sampler_EdenNoise,w.xz*.013+w.y*.02+_EdenTone.w*.004,0.).r;
                        float low=_EdenAir.z*exp(-y*.55)*smoothstep(.34,.78,n),mist=low;
                        [unroll] for(int q=0;q<4;q++){float3 c=(w-_EdenMist[q].xyz)*float3(1.,1.35,1.);mist+=.34*step(.01,_EdenMist[q].w)*exp(-dot(c,c)/max(sq(_EdenMist[q].w),.01))*(.45+1.1*n);}
                        float dust=_EdenAir.x*exp(-y/_EdenAir.y)*saturate(1.35-(z0+h*(j+.5))/38.),sun=edenShadow(w);L+=(dust+mist*.16)*sun*h*len;M+=mist*h*len*.42;}
                    li[k]=L;mi[k]=M;}
                o.a=float4(li[0],li[1],li[2],li[3]);o.b=float4(li[4],li[5],li[6],li[7]);o.m=float4(mi[0],mi[1],mi[2],mi[3]);o.q=float4(mi[4],mi[5],mi[6],mi[7]);return o;}
            float4 frag(V i):SV_Target{float z=edenDeep(i.p),li[9]={0.,i.a.x,i.a.y,i.a.z,i.a.w,i.b.x,i.b.y,i.b.z,i.b.w},mi[9]={0.,i.m.x,i.m.y,i.m.z,i.m.w,i.q.x,i.q.y,i.q.z,i.q.w};float L=0.,M=0.;
                for(int k=0;k<8;k++){float f=saturate((z-at[k])/(at[k+1]-at[k]));L+=(li[k+1]-li[k])*f;M+=(mi[k+1]-mi[k])*f;}
                float c=saturate(dot(normalize(i.d),_EdenSunDir.xyz)),ph=.055+edenMie(c)*.62;
                float al=1.-exp(-M);float3 fog=(_EdenHemiSky.rgb*EPI*.9+_EdenSunCol.rgb*(.03+edenMie(c)*.10))*edenDim(edenEye()),ray=_EdenSunCol.rgb*float3(1.,.95,.86)*L*ph;
                // a lantern lights the air round it: what lies along the line of sight, added up at once
                float3 glow=0.;[branch] if(_EdenLampCol[0].r>0.){float len=length(i.d),far=min(z*len,40.);float3 v=i.d/len;float thick=.006+_EdenAir.x*.6+_EdenAir.z*.35+M/max(far,1.)*.25;
                    [unroll] for(int q=0;q<4;q++){float3 p=_EdenLampPos[q].xyz-edenEye();float b=dot(p,v),h=sqrt(max(dot(p,p)-b*b,0.)+.012);glow+=_EdenLampCol[q].rgb*thick*sq(saturate(1.-h/7.))*(atan((far-b)/h)+atan(b/h))/h*.030;}}
                return float4((ray+fog*al+glow)*EXPO,1.-(1.-al)*exp(-L*.10));}
            ENDHLSL
        }
    }
}
