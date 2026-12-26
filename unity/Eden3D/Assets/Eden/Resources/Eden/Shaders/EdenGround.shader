// The land: grass, trodden earth, cobbles, ploughed soil, wet banks and snow, blended by the game's own tiles; bare rock where it is steep.
Shader "Eden/Ground"
{
    Properties { _GA("Grass",2D)="white"{} _EA("Earth",2D)="white"{} _CA("Cobble",2D)="white"{} _RA("Rock",2D)="white"{} _GN("Grass bumps",2D)="gray"{} _EN("Earth bumps",2D)="gray"{} _CN("Cobble bumps",2D)="gray"{} _RN("Rock bumps",2D)="gray"{} }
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
            #include "EdenEarth.hlsl"
            TEXTURE2D(_CA);TEXTURE2D(_GN);TEXTURE2D(_EN);TEXTURE2D(_CN);
            struct A{float4 p:POSITION;float3 n:NORMAL;float4 k:COLOR;float4 q:TEXCOORD0;float2 d:TEXCOORD1;};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float4 k:TEXCOORD2;float4 q:TEXCOORD3;float d:TEXCOORD4;};
            V vert(A a){V o;o.w=TransformObjectToWorld(a.p.xyz);o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.k=a.k;o.q=a.q;o.d=a.d.x;return o;}
            float4 frag(V i):SV_Target{
                float2 u=i.w.xz;float3 n0=normalize(i.n);float nz=TAP(_EA,u*.21).r*.6+TAP(_GA,u*.5).g*.5-.30;
                float e=smoothstep(.36,.64,i.k.r+(nz-.2)*.6),c=smoothstep(.35,.6,i.k.g+(nz-.2)*.6);float3 wt=float3(1.-e,e*(1.-c),e*c);
                float3 gr=edenGrass(u)*(.72+.56*TWO(_GA,u*.45).g),ea=TWO(_EA,u*.34)*float3(1.02,.90,.76)*(1.+_EdenSoilTint.rgb)*(.8+.4*NOISE(u*.031).r),co=TWO(_CA,u*.42);co=lerp((float3)edenGrey(co),co,.55)*float3(1.10,1.00,.86)*(1.02+.42*NOISE(u*.05).r)+.018;
                float gap=1.-smoothstep(.16,.34,edenGrey(TAP(_CA,u*.42)));co=lerp(co,gr*.55,gap*.55*NOISE(u*.09+.4).r);   // moss between the stones
                float3 col=gr*wt.x+ea*wt.y+co*wt.z;
                // a ground of its own colour (snow, sand, broken rock, ash, heath): the grain of earth in that colour, broken at the edge
                float qa=smoothstep(.12,.88,i.q.a+(nz-.2)*.5)*(1.-wt.y*.75)*saturate(i.q.a*3.);float3 qc=i.q.rgb/max(i.q.a,.01);float grain=edenGrey(TWO(_EA,u*.52));
                // loose sand lies in ripples the wind has left, and in broad swells
                float sand=smoothstep(.47,.54,qc.r)*smoothstep(.62,.42,qc.b)*qa,wv=NOISE(u*.035).r*9.+NOISE(u*.21).g*1.6,rp=u.x*13.+u.y*19.+wv*5.;sand*=smoothstep(.25,.6,NOISE(u*.013+.6).r+.15);
                col=lerp(col,qc*lerp(.62+1.5*grain,1.,smoothstep(.5,.75,edenGrey(qc)))*(.86+.28*NOISE(u*.027).r),qa);
                float flat_=smoothstep(.72,.90,n0.y),f=smoothstep(.35,.65,i.k.b+(nz-.2)*.3)*flat_,row=smoothstep(-.6,.8,sin(u.x*7.6+nz*2.2+NOISE(u*.02).r*3.));float3 till=lerp((float3)edenGrey(ea),ea,.62);col=lerp(col,lerp(till*float3(.62,.55,.47),lerp(till*float3(.80,.72,.60),gr,.62),row),f);
                float wet=smoothstep(.2,.8,i.k.a+(nz-.2)*.3);col=lerp(col,ea*float3(.50,.50,.46),wet);
                // streets nobody sweeps: mud over the stones, darker and wet where it lies thick
                float foul=smoothstep(.12,.72,i.d+(nz-.2)*.75+(NOISE(u*.11).r-.5)*.45)*saturate(i.d*4.);col=lerp(col,ea*float3(.36,.31,.25),foul*.9);wt=lerp(wt,float3(0.,1.,0.),foul*.8);wet=max(wet,smoothstep(.75,1.,foul)*.55);
                float3 nn=TAP(_GN,u*.45)*wt.x+TAP(_EN,u*.34)*wt.y+TAP(_CN,u*.42)*wt.z;nn=nn*2.-1.;
                float3 n=normalize(n0+(normalize(float3(nn.x*.8,1.4,nn.y*.8))-float3(0.,1.,0.))*(.35+.35*wt.z));
                n=normalize(n+float3(.56,0.,.83)*cos(rp)*.30*sand);col*=1.+.10*sin(rp+.8)*sand;
                // deep snow lies in long low drifts, blue in their hollows, and glints
                float deep=smoothstep(.6,.72,qc.b)*qa,dr=u.x*.9+u.y*.55+wv*1.3;n=normalize(n+float3(.85,0.,.52)*(cos(dr)*.26+cos(dr*2.7+wv)*.12)*deep);
                col*=lerp((float3)1.,lerp(float3(.70,.80,.96),(float3)1.04,smoothstep(-.9,.6,sin(dr)+.4*nz)),deep);col+=deep*.5*step(.93,TAP(_EA,u*3.7).r*1.25);
                float st=smoothstep(.80,.66,n0.y+(nz-.2)*.16)*(1.-.6*wt.y);float3 wx=ddx(i.w),wy=ddy(i.w);
                [branch] if(st>.004){float3 rn,ro=edenRockBy(i.w,n0,wx,wy,rn);col=lerp(col,ro,st);n=normalize(lerp(n,rn,st));}   // rock is dear to paint, so only where the land is steep
                col=edenSnow(col,n,nz-.35*wt.y);
                return float4(edenFinish(edenLitBy(col,n,i.w,.50,1.-.35*gap*wt.z,.10*wt.z+.5*wet,0.),i.w),1.);}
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
