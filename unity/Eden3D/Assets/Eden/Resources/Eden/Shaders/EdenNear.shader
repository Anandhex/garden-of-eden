// What stands near each other. For every point of the picture: how shut in it is by what is round it, what colour that throws onto it, and whether something
// small keeps the sun off (too small for the shadow map). Worked out at half size from the picture itself and its depth (Near.cs), smoothed, and laid over it.
Shader "Eden/Near"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" }
        ZTest Always ZWrite Off Cull Off
        HLSLINCLUDE
        #pragma target 3.5
        #include "EdenCore.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"
        #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"
        float3 nearAt(float2 u,float d){return ComputeWorldSpacePosition(u,d,UNITY_MATRIX_I_VP);}
        float nearSky(float d){
            #if UNITY_REVERSED_Z
            return step(d,1e-7);
            #else
            return step(1.-1e-7,d);
            #endif
        }
        float nearDeep(float d){return LinearEyeDepth(d,_ZBufferParams);}
        ENDHLSL
        Pass
        {
            Name "Gather"
            HLSLPROGRAM
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma vertex Vert
            #pragma fragment frag
            float4 frag(Varyings i):SV_Target{
                float2 u=i.texcoord,px=1./_ScreenParams.xy;float d0=SampleSceneDepth(u);if(nearSky(d0)>.5)return float4(1.,1.,1.,900.);
                float z0=nearDeep(d0);float3 w=nearAt(u,d0),e=edenEye();
                // which way the surface faces, from the nearer neighbour on each side
                float2 q=px*1.5;float dl=SampleSceneDepth(u-float2(q.x,0.)),dr=SampleSceneDepth(u+float2(q.x,0.)),db=SampleSceneDepth(u-float2(0.,q.y)),dt=SampleSceneDepth(u+float2(0.,q.y));
                float3 X=abs(nearDeep(dl)-z0)<abs(nearDeep(dr)-z0)?w-nearAt(u-float2(q.x,0.),dl):nearAt(u+float2(q.x,0.),dr)-w;
                float3 Y=abs(nearDeep(db)-z0)<abs(nearDeep(dt)-z0)?w-nearAt(u-float2(0.,q.y),db):nearAt(u+float2(0.,q.y),dt)-w;
                float3 v=e-w,n=normalize(cross(X,Y));if(dot(n,v)<0.)n=-n;
                float grain=frac(52.9829189*frac(dot(floor(i.positionCS.xy),float2(.06711056,.00583715))));
                const int N=14;const float R=1.15,G=3.2;   // metres: how far off things shut a place in, and how far their colour reaches
                float2 span=abs(float2(UNITY_MATRIX_P._m00,UNITY_MATRIX_P._m11))*.5*G/z0;span*=min(1.,.30/max(span.y,.001));float reach=span.y/max(abs(UNITY_MATRIX_P._m11)*.5/z0,1e-4);
                float shut=0.;float3 got=0.;
                [loop] for(int k=0;k<N;k++){float f=(k+grain)/N,a=(k*2.39996+grain*6.2832),r=f*f*.97+.03;float2 s=u+float2(cos(a),sin(a))*span*r;
                    if(any(s<0.)||any(s>1.))continue;
                    float d1=SAMPLE_TEXTURE2D_X_LOD(_CameraDepthTexture,sampler_PointClamp,s,0.).r;if(nearSky(d1)>.5)continue;
                    float3 p=nearAt(s,d1)-w;float dd=dot(p,p),l=sqrt(dd)+1e-4,nd=dot(n,p)/l;
                    // there are more places the farther out, so each counts for the ring it stands in
                    shut+=saturate(nd-.06-.012*z0/max(l,.2)*.2)*saturate(1.-dd/(R*R))*(1.+f);
                    float3 c=min(SAMPLE_TEXTURE2D_X_LOD(_BlitTexture,sampler_LinearClamp,s,0.).rgb,(float3)6.);
                    got+=c*saturate(nd)*saturate(1.-dd/(G*G))*f;}
                shut=saturate(shut*(2.1/N));got*=3.0/N;
                float3 l=_EdenSunDir.xyz;float nl=saturate(dot(n,l)),cast=nl>0.?edenCast(w):0.,sun=edenGrey(_EdenSunCol.rgb)*nl*cast*edenCloudShade(w),sky=edenGrey(edenHemi(n))*.8,share=sun/max(sun+sky,1e-3);
                float k0=lerp(pow(1.-shut,1.35),1.,share*.6);
                // a short walk towards the sun: does something stand in the way?
                [branch] if(share>.05&&z0<26.){float st=.42/9.,hit=0.;float3 from=w+n*(.006+.0014*z0);
                    [loop] for(int j=0;j<9;j++){float3 p=from+l*(st*(j+.35+.65*grain));float4 c=TransformWorldToHClip(p);float2 s=c.xy/c.w*.5+.5;
                        #if UNITY_UV_STARTS_AT_TOP
                        s.y=1.-s.y;
                        #endif
                        float zz=nearDeep(SAMPLE_TEXTURE2D_X_LOD(_CameraDepthTexture,sampler_PointClamp,s,0.).r),over=c.w-zz;if(over>.012+.0012*z0&&over<.30){hit=1.-j/12.;break;}}
                    k0*=1.-hit*share*.85*saturate((26.-z0)/8.);}
                // what comes back from things near by, as a part of the light that is here already
                float3 here=SAMPLE_TEXTURE2D_X_LOD(_BlitTexture,sampler_LinearClamp,u,0.).rgb;float ref=max(edenGrey(here)*4.,edenGrey(edenHemi(n))*EPI*EXPO*.5);
                float3 add=min(got/max(ref,.02),(float3).6)*.75;
                float air=exp(-length(v)*_EdenFog.w*3.)*saturate((70.-z0)/25.);
                return float4(lerp((float3)1.,k0+add*lerp(1.,.8,shut),air),z0);}
            ENDHLSL
        }
        Pass
        {
            Name "Smooth"
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment frag
            float4 _NearWay;
            float4 frag(Varyings i):SV_Target{float4 c=SAMPLE_TEXTURE2D_X_LOD(_BlitTexture,sampler_PointClamp,i.texcoord,0.);float3 s=c.rgb*.28;float W=.28;
                [loop] for(int k=1;k<=3;k++)for(int j=-1;j<=1;j+=2){float4 t=SAMPLE_TEXTURE2D_X_LOD(_BlitTexture,sampler_PointClamp,i.texcoord+_NearWay.xy*(k*j),0.);
                    float g=(.24-.055*k)*saturate(1.-abs(t.a-c.a)/(.04*c.a+.05));s+=t.rgb*g;W+=g;}
                return float4(s/W,c.a);}
            ENDHLSL
        }
        Pass
        {
            Name "Lay"
            Blend DstColor Zero, Zero One
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment frag
            float4 _NearSize; // of the small picture: one over it, and it
            float4 frag(Varyings i):SV_Target{float z=nearDeep(SampleSceneDepth(i.texcoord));float2 p=i.texcoord*_NearSize.zw-.5,b=floor(p),f=p-b;float3 s=0.;float W=0.;
                [unroll] for(int k=0;k<4;k++){float2 o=float2(k&1,k>>1);float4 t=SAMPLE_TEXTURE2D_X_LOD(_BlitTexture,sampler_PointClamp,(b+o+.5)*_NearSize.xy,0.);
                    float2 m=lerp(1.-f,f,o);float g=(m.x*m.y+.01)/(.02+abs(t.a-z)/max(z,.1));s+=t.rgb*g;W+=g;}
                return float4(s/max(W,1e-5),1.);}
            ENDHLSL
        }
    }
}
