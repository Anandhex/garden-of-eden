// Houses, trees, stalls and what stands about: the made surfaces (Tools/surfaces) with their relief, hollows and shine, and what years and weather have
// done to them: mud splashed at the foot, soot and rain below the eaves, wet stone after rain, snow on top.
Shader "Eden/Kit"
{
    Properties { [MainTexture] _Map("Picture",2D)="white"{} _Nm("Bumps",2D)="gray"{} _Mk("Hollows, shine, height",2D)="white"{} _Bk("Bark",2D)="white"{} _Bn("Bark bumps",2D)="gray"{} [Enum(UnityEngine.Rendering.CullMode)] _Cull("Cull",Float)=2 _Soft("Leaf edges",Float)=0 _Color("Colour",Vector)=(1,1,1,1) _Emis("Its own light",Vector)=(0,0,0,0) _Paint("Picture, bumps, how bumpy, sky",Vector)=(0,0,.45,.44) _Deep("Relief",Vector)=(0,0,0,0) _Part("One shape for another",Float)=0 }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        Cull [_Cull]
        Pass
        {
            Name "Painted" Tags { "LightMode"="UniversalForward" }
            AlphaToMask [_Soft]
            HLSLPROGRAM
            #pragma target 3.5
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma multi_compile_instancing
            #pragma multi_compile_local _ _LEAF _GRASS
            #pragma multi_compile_local_fragment _ _GIVE // only while a shape changes: to drop points keeps the graphics chip from skipping what is hidden
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            float4 _Color,_Emis,_Paint; // _Paint: has a picture, has bumps, how bumpy, how much sky
            float4 _Deep; // how deep its relief goes in metres, has a picture of its hollows
            float4 _EdenLand; // snow, dry
            TEXTURE2D(_Map);SAMPLER(sampler_Map);TEXTURE2D(_Nm);SAMPLER(sampler_Nm);TEXTURE2D(_Mk);
            #if defined(_LEAF)
            TEXTURE2D(_Bk);SAMPLER(sampler_Bk);TEXTURE2D(_Bn);
            #endif
            struct A{float4 p:POSITION;float3 n:NORMAL;float2 u:TEXCOORD0;float3 c:TEXCOORD1;UNITY_VERTEX_INPUT_INSTANCE_ID};
            // leaves and grass move in the wind
            float3 edenSway(float3 p,float2 u){
                #if defined(_LEAF)
                float3 o=TransformObjectToWorld((float3)0.);float a=_EdenTone.w*1.3+o.x*.3-o.z*.2;p+=float3(sin(a+p.y),sin(a*1.7+p.x*2.)*.4,cos(a*.8+p.y))*.035*smoothstep(1.,6.,p.y);
                #elif defined(_GRASS)
                float3 o=TransformObjectToWorld((float3)0.);float a=_EdenTone.w*1.6+o.x*.6-o.z*.45;p.x+=sin(a)*.07*u.y;p.z+=cos(a*.8)*.05*u.y;
                #endif
                return p;}
            float _Part; // while one shape gives way to another: above 0 how much of the new one is there, below 0 how much of the old
            void edenGive(float2 at){
                #if defined(_GIVE)
                if(_Part!=0.){float k=frac(52.9829189*frac(dot(floor(at),float2(.06711056,.00583715))));clip(_Part>0.?_Part-k-.001:k-1.-_Part-.001);}
                #endif
                }
            float4 _EdenSee; // where the player is, so that leaves in front of them can be left out
            #if defined(_LEAF)
            void edenPart(float3 w,float2 at){float3 e=edenEye(),d=_EdenSee.xyz-e,q=w-e;float l=max(length(d),.01),t=dot(q,d)/l,r=length(q-d*(t/l)),k=frac(sin(dot(floor(at),float2(12.9898,78.233)))*43758.5453);
                if(_EdenSee.w>.5&&t<l+.3)clip(max(length(q)-2.4,r-(.8+.22*max(t,0.)))+.5-k);}
            #endif
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float2 u:TEXCOORD2;float3 c:TEXCOORD3;float3 o:TEXCOORD4;float3 m:TEXCOORD5;}; // o, m: its place and way on the thing itself
            V vert(A a){UNITY_SETUP_INSTANCE_ID(a);V o;o.w=TransformObjectToWorld(edenSway(a.p.xyz,a.u));o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.u=a.u;o.c=a.c;o.o=a.p.xyz;o.m=a.n;return o;}
            float4 frag(V i):SV_Target{
                edenGive(i.p.xy);
                #if defined(_LEAF)
                edenPart(i.w,i.p.xy);
                #endif
                float3 alb=_Color.rgb*i.c,n=normalize(i.n);
                #if defined(_GRASS)
                float4 t=SAMPLE_TEXTURE2D(_Map,sampler_Map,i.u);clip(t.a-.35);alb*=t.rgb;
                return float4(edenFinish(edenLitBy(max(alb,0.),n,i.w,_Paint.w,1.,.12,.5),i.w),1.);
                #elif defined(_LEAF)
                // a trunk or a bough: bark, wound round it (its places in the picture begin at 2)
                [branch] if(i.u.x>1.5){float2 u=i.u,gx=ddx(u),gy=ddy(u);float3 b=SAMPLE_TEXTURE2D_GRAD(_Bk,sampler_Bk,u,gx,gy).rgb;n=edenBump(n,i.w,u,SAMPLE_TEXTURE2D_GRAD(_Bn,sampler_Bk,u,gx,gy).rgb,1.);
                    float st=SAMPLE_TEXTURE2D_LOD(_EdenNoise,sampler_EdenNoise,i.w.xz*.21+i.w.y*.13,0.).g,moss=smoothstep(.45,.8,st+.35*exp(-max(edenFoot(i.w),0.)*.8)-.12*b.r*8.);alb=lerp(alb*b,float3(.055,.072,.022),moss*.7);
                    float up=saturate(n.y);alb=lerp(alb,(float3).8,_EdenLand.x*smoothstep(.4,.8,up)*.7);
                    return float4(edenFinish(edenLitBy(max(alb,0.),n,i.w,_Paint.w,saturate(b.g*7.),.10+.4*_EdenWet.x,0.),i.w),1.);}
                // leaves: their edges are cut by the four points of each pixel, and thin twigs far off are kept from vanishing
                float4 t0=SAMPLE_TEXTURE2D(_Map,sampler_Map,i.u);float2 pu=max(abs(ddx(i.u)),abs(ddy(i.u)))*2048.;float mip=max(0.,log2(max(max(pu.x,pu.y),1.)));
                float a=t0.a*(1.+mip*.22);a=saturate((a-.45)/max(fwidth(a),.0001)+.5);clip(a-.02);alb*=t0.rgb;
                float3 v=normalize(edenEye()-i.w);if(_Paint.y>.5){n=edenBump(n,i.w,i.u,SAMPLE_TEXTURE2D(_Nm,sampler_Nm,i.u).rgb,.8);}
                // light through a leaf is yellower than light off it
                float3 lf=edenLitBy(max(alb,0.),n,i.w,_Paint.w,lerp(.55,1.,saturate(edenGrey(i.c)*9.)),.38+.35*_EdenWet.x,.75);
                return float4(edenFinish(lf,i.w),a);
                #else
                float3 n0=n,mk=float3(1.,.12,1.);float2 u=i.u,gx=ddx(i.u),gy=ddy(i.u);float lit=1.;
                if(_Deep.x>0.)u=edenSink(_Mk,sampler_Map,u,n0,i.w,_Deep.x,gx,gy,lit);
                if(_Paint.x>.5)alb*=SAMPLE_TEXTURE2D_GRAD(_Map,sampler_Map,u,gx,gy).rgb;
                if(_Deep.y>.5)mk=SAMPLE_TEXTURE2D_GRAD(_Mk,sampler_Map,u,gx,gy).rgb;
                if(_Paint.y>.5)n=edenBump(n0,i.w,i.u,SAMPLE_TEXTURE2D_GRAD(_Nm,sampler_Map,u,gx,gy).rgb,_Paint.z);
                // small things with no picture of their own (rugs, curtains, pots, food): fibres and grain that go with the thing, and dyes and glazes that took unevenly
                if(_Paint.x<.5&&_Deep.y<.5){float3 am=abs(i.m);float2 q=am.y>max(am.x,am.z)?i.o.xz:am.x>am.z?i.o.zy:i.o.xy;float near=saturate(1.4-length(edenEye()-i.w)/9.);
                    float4 g1=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,q*1.7+.3),g2=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,q*float2(7.,9.));float3 g3=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,q*float2(31.,23.)).rgb;
                    alb=lerp((float3)edenGrey(alb),alb,.80)*(.74+.30*g1.r+.22*g1.g);float gr=(g2.g*.6+g3.g*.4)-.5;alb*=1.+.55*gr*near;
                    float3 dx=ddx(i.w),dy=ddy(i.w),px=cross(dy,n0),py=cross(n0,dx);float dt=dot(dx,px),hx=ddx(gr),hy=ddy(gr);n=normalize(abs(dt)*n0-sign(dt)*(hx*px+hy*py)*.0045*near);mk.g=.10+.10*g1.r;mk.r=.85+.15*g2.g;}
                float gloss=mk.g,ao=.30+.70*mk.r,out_=1.-edenIndoors(i.w);
                // weather. Broad stains; rain has drawn dark streaks down the walls; mud is splashed at the foot, and lies longest in the hollows
                float2 side=float2(dot(i.w.xz,float2(-n0.z,n0.x)),i.w.y);float wall=1.-abs(n0.y),foot=edenFoot(i.w);
                float st=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,i.w.xz*.06+i.w.y*float2(.05,.09)).r,fine=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,side*.31).g;
                float run=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,float2(side.x*.42,side.y*.045)).r;
                alb*=.86+.28*st;alb*=1.-.34*out_*wall*smoothstep(.50,.78,run)*(.6+.4*fine);
                float mud=out_*wall*saturate(exp(-max(foot,0.)*2.6)*1.25-.42*fine-.25*mk.b+.12);alb=lerp(alb,float3(.105,.080,.052)*(.7+.6*st),mud*.72);gloss*=1.-.6*mud;
                float moss=out_*(.35+.65*saturate(n0.y))*smoothstep(.60,.80,st*.55+fine*.35+.22*(1.-mk.b)+.10*exp(-max(foot,0.)))*step(.0005,_Deep.x);alb=lerp(alb,float3(.060,.078,.022)*(.7+.7*fine),moss*.55);
                // wet: what drinks water goes darker, and all of it shines
                float wet=_EdenWet.x*out_*saturate(.45+.75*n0.y+.35*run);alb*=lerp(1.,lerp(.55,.85,gloss),wet);gloss=lerp(gloss,max(gloss,.72+.12*mk.b),wet);
                float snow=_EdenLand.x*out_*smoothstep(.35,.7,n0.y+(mk.b-.5)*.2);alb=lerp(alb,(float3).82,snow);gloss=lerp(gloss,.35,snow);n=normalize(lerp(n,n0,snow*.7));
                // the sun misses what lies deep between the stones
                float3 lt=edenLitPbr(max(alb,0.),n,i.w,_Paint.w,ao,gloss,0.,0.,edenShadow(i.w)*lit);
                return float4(edenFinish(lt,i.w)+_Emis.rgb*(1.1*EXPO*(.35+1.25*st*fine+.5*st)),1.);   // a flame behind it lights a pane unevenly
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
            TEXTURE2D(_Map);SAMPLER(sampler_Map);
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
                if(i.u.x<1.5)clip(SAMPLE_TEXTURE2D(_Map,sampler_Map,i.u).a-.40);
                // gaps in a crown: the same ones all along a line to the sun, so that beams reach a wood's floor through crown after crown
                float2 g=(i.w.xz-_EdenSunDir.xz/max(_EdenSunDir.y,.2)*i.w.y)*.075;
                clip(_EdenGap-SAMPLE_TEXTURE2D_LOD(_EdenNoise,sampler_EdenNoise,g,0.).r*step(1.6,i.h));
                #endif
                return 0;}
            ENDHLSL
        }
    }
}
