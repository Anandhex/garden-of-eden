// Marks that time leaves on what stands about: cracks, streaks of rain below the eaves, damp and moss at the foot of a wall, stains and puddles on the
// street. Each is a box (Marks.cs); whatever lies inside it, by the picture of depths, gets the mark, so one box fits stone, wood and earth alike.
Shader "Eden/Mark"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Transparent" "Queue"="Transparent-450" }
        Pass
        {
            Name "Painted" Tags { "LightMode"="UniversalForward" }
            // what is there is darkened by the last number, and light is added on top
            Blend One SrcAlpha ZTest Always ZWrite Off Cull Front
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
            float4 _EdenCamF;
            // a: the middle of the box and a number of its own; b: which way it faces (x, y, z) and what kind; c: half its width, half its height, how deep, how strong
            struct A{float4 p:POSITION;float4 a:TEXCOORD0;float4 b:TEXCOORD1;float4 c:TEXCOORD2;};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float4 a:TEXCOORD1;float4 b:TEXCOORD2;float4 c:TEXCOORD3;};
            V vert(A a){V o;o.w=a.p.xyz;o.p=TransformWorldToHClip(o.w);if(distance(a.a.xyz,edenEye())>52.)o.p=float4(2.,2.,2.,1.);o.a=a.a;o.b=a.b;o.c=a.c;return o;}
            float3 nz(float2 u){return SAMPLE_TEXTURE2D_LOD(_EdenNoise,sampler_EdenNoise,u,0.).rgb;}
            float4 frag(V i):SV_Target{
                float3 e=edenEye(),d=i.w-e;float z=edenDeep(i.p);float3 w=e+d*(z/max(dot(d,_EdenCamF.xyz),.01));
                float3 n=normalize(cross(ddy(w),ddx(w)));if(dot(n,e-w)<0.)n=-n;
                float3 f=i.b.xyz,q=w-i.a.xyz,side=abs(f.y)>.5?float3(cos(i.a.w*6.28),0.,sin(i.a.w*6.28)):float3(f.z,0.,-f.x),up=cross(f,side);if(abs(f.y)<.5)up=float3(0.,1.,0.);
                float2 u=float2(dot(q,side)/i.c.x,dot(q,up)/i.c.y);float deep=abs(dot(q,f))/i.c.z,t=i.a.w*17.31;int kind=(int)(i.b.w+.5);
                float in_=step(abs(u.x),1.)*step(abs(u.y),1.)*step(deep,1.)*smoothstep(.55,.85,dot(n,f))*i.c.w*saturate((50.-z)/14.);
                clip(in_-.004);
                float2 m=u*i.c.xy;                                              // in metres
                float r=length(u),soft=1.-smoothstep(.45,1.,r);
                float3 a=nz(m*.23+t),b=nz(m*.71+t*1.7);float keep=1.;float3 add=0.;
                float3 light=edenHemi(n)*EPI+_EdenSunCol.rgb*EPI*saturate(dot(n,_EdenSunDir.xyz))*edenShadow(w);light*=EXPO*edenDim(w);
                if(kind==0){ // a crack: where two broad noises meet, with a few that branch from it
                    float2 k=m+(nz(m*.9+t).rg-.5)*.34;float line_=abs(k.x+.22*(nz(float2(k.y*.35+t,.3)).r-.5)*3.),two=abs(k.y*.7-k.x+.12+(b.r-.5)*.5)+saturate(-k.x)*2.;
                    float wide=.0065*(1.-abs(u.y))*(.4+1.2*b.g);keep=1.-.72*max(1.-smoothstep(wide,wide+.005+z*.0010,line_),.7*(1.-smoothstep(wide*.6,wide*.6+.005+z*.0010,two))*step(abs(u.y),.6))*soft;
                    keep*=1.-.10*soft*smoothstep(.10,.0,line_);}
                if(kind==1){ // rain has run down it for years
                    float s=nz(float2(m.x*.55+t,m.y*.035)).r*.6+nz(float2(m.x*1.9+t,m.y*.09)).g*.4,run=smoothstep(.42,.72,s+.12*u.y)*(1.-abs(u.x*u.x*u.x))*smoothstep(-1.,.5,u.y)*smoothstep(1.,.93,u.y);keep=1.-.42*run;add=light*float3(.010,.009,.006)*run;}
                if(kind==2){ // grime and splashed mud low down
                    float h=u.y*.5+.5,s=smoothstep(.25,.9,(1.-h)*1.15+a.r*.75-.45)*(1.-sq(sq(u.x)));keep=1.-.46*s;add=light*float3(.055,.040,.024)*s*.55;}
                if(kind==3){ // moss and lichen
                    float s=smoothstep(.50,.72,a.r*.55+b.g*.45+.16*(1.-r)-.05)*soft;keep=1.-.62*s;add=light*float3(.050,.068,.020)*s*(.6+.8*b.b);}
                if(kind==4){ // something was spilt here once
                    float s=smoothstep(.30,.62,(1.-r)+(a.r-.5)*.9);keep=1.-.34*s*(.7+.6*b.r);}
                if(kind==5){ // a puddle that has not dried: dark earth under a skin of sky
                    float s=smoothstep(.34,.40,(1.-r)*.9+(a.r-.5)*.55+.10*_EdenWet.x),rim=smoothstep(.20,.40,(1.-r)*.9+(a.r-.5)*.55);float3 v=normalize(e-w),g=normalize(float3((b.r-.5)*.012,1.,(b.g-.5)*.012));
                    float fr=.02+.98*pow(1.-saturate(dot(v,g)),5.);float gl=pow(saturate(dot(reflect(-v,g),_EdenSunDir.xyz)),900.)*60.;
                    float sky;float3 bounce;edenAround(w,float3(0.,1.,0.),sky,bounce);keep=lerp(1.,lerp(.60,.42,s),rim);add=s*(edenDome(normalize(reflect(-v,g)+float3(0.,.02,0.)))*fr*saturate(sky*1.3)+_EdenSunCol.rgb*gl*fr*edenShadow(w))*EXPO*edenDim(w);}
                return float4(add*in_,lerp(1.,keep,saturate(in_)));}
            ENDHLSL
        }
    }
}
