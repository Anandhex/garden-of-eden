// Rock and marble (Tools/world/make.py): no picture places, the stone is painted from three sides. Moss and grass settle on top.
Shader "Eden/Stone"
{
    Properties { _GA("Grass",2D)="white"{} _EA("Earth",2D)="white"{} _RA("Stone",2D)="white"{} _RN("Bumps",2D)="gray"{} _Part("One shape for another",Float)=0 }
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
            #pragma multi_compile_instancing
            #pragma multi_compile_local _ _MARBLE
            #pragma multi_compile_local_fragment _ _GIVE // only while a shape changes: to drop points keeps the graphics chip from skipping what is hidden
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            #define EDEN_TILE sampler_RA
            #include "EdenEarth.hlsl"
            float _Part; // while one shape gives way to another: above 0 how much of the new one is there, below 0 how much of the old
            void edenGive(float2 at){
                #if defined(_GIVE)
                if(_Part!=0.){float k=frac(52.9829189*frac(dot(floor(at),float2(.06711056,.00583715))));clip(_Part>0.?_Part-k-.001:k-1.-_Part-.001);}
                #endif
                }
            float4 _Color;
            struct A{float4 p:POSITION;float3 n:NORMAL;float2 u:TEXCOORD0;UNITY_VERTEX_INPUT_INSTANCE_ID};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float2 u:TEXCOORD2;float3 o:TEXCOORD3;};
            V vert(A a){UNITY_SETUP_INSTANCE_ID(a);V o;o.w=TransformObjectToWorld(a.p.xyz);o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.u=a.u;o.o=a.p.xyz;return o;}
            float4 frag(V i):SV_Target{
                edenGive(i.p.xy);
                float3 n0=normalize(i.n),n=n0,col;float ao=i.u.x,edge=i.u.y,nz=NOISE(i.w.xz*.21+i.w.y*.07).g,gloss=0.;
                #if defined(_MARBLE)
                float3 b=edenWeights(n0),q=i.w;col=TAP(_RA,q.zy*.33+.1)*b.x+TAP(_RA,q.xz*.33)*b.y+TAP(_RA,q.xy*.33+.4)*b.z;col*=_Color.rgb;
                float rain=NOISE(float2((q.x+q.z)*.55,q.y*.09)).r;col*=lerp(1.,.72,smoothstep(.45,.75,rain)*(1.-saturate(n0.y))*.7);   // years of rain run down it
                col=lerp(col,col*float3(.60,.57,.50),(1.-smoothstep(.30,.85,ao))*.8);col*=.93+.16*smoothstep(.50,.72,edge);
                float moss=smoothstep(.62,.9,n0.y*.5+nz*.5+(1.-ao)*.35)*smoothstep(.9,.2,i.o.y)*.55*(1.-_EdenLand.z);col=lerp(col,edenGrass(i.w.xz)*.8,moss);gloss=.34*(1.-moss);
                #else
                col=edenRock(i.w,n0,n)*_Color.rgb;col*=lerp(.66,1.12,smoothstep(.28,.62,edge));
                float top=smoothstep(.66,.84,n0.y+(nz-.5)*.75)*(1.-_EdenLand.z);float3 mo=edenGrass(i.w.xz);col=lerp(col,lerp((float3)edenGrey(mo),mo,.80)*(.55+.62*nz),top);
                float lichen=smoothstep(.60,.72,NOISE(i.w.xy*.31+i.w.zz*.23).g)*(1.-top);col=lerp(col,col*float3(.95,1.02,.70)+float3(.02,.03,0.),lichen*.45);gloss=.06;
                #endif
                col=edenSnow(col,n0,nz-.35);
                return float4(edenFinish(edenLitBy(col,n,i.w,.50,ao,gloss,0.),i.w),1.);}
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
            #pragma multi_compile_instancing
            #include "EdenCore.hlsl"
            #include "EdenShadow.hlsl"
            struct A{float4 p:POSITION;float3 n:NORMAL;UNITY_VERTEX_INPUT_INSTANCE_ID};
            float4 vert(A a):SV_POSITION{UNITY_SETUP_INSTANCE_ID(a);return edenShadowClip(TransformObjectToWorld(a.p.xyz),TransformObjectToWorldNormal(a.n));}
            float4 frag():SV_Target{return 0;}
            ENDHLSL
        }
    }
}
