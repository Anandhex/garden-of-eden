// The land: turf, trodden earth, cobbles, ploughed soil, wet banks and snow, blended by the game's own tiles, the higher over the lower; bare rock where it is
// steep; puddles after rain.
Shader "Eden/Ground"
{
    Properties { _GA("Grass",2D)="white"{} _EA("Earth",2D)="white"{} _CA("Cobble",2D)="white"{} _RA("Rock",2D)="white"{} _GN("Grass bumps",2D)="gray"{} _EN("Earth bumps",2D)="gray"{} _CN("Cobble bumps",2D)="gray"{} _RN("Rock bumps",2D)="gray"{} _GM("Grass hollows",2D)="white"{} _EM("Earth hollows",2D)="white"{} _CM("Cobble hollows",2D)="white"{} _RM("Rock hollows",2D)="white"{} }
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
            TEXTURE2D(_CA);TEXTURE2D(_GN);TEXTURE2D(_EN);TEXTURE2D(_CN);TEXTURE2D(_GM);TEXTURE2D(_EM);TEXTURE2D(_CM);
            // how much of each lies here: what stands highest shows, so soil fills the joints of stones and blades stand over soil
            float3 heap(float3 w,float3 h){h=h*.55+w*1.6*step(.01,w)+(w-1.)*.4;float m=max(h.x,max(h.y,h.z))-.16;h=max(h-m,0.)*step(.01,w);return h/max(h.x+h.y+h.z,1e-4);}
            // rings of rain on standing water
            float edenRing(float2 u,float t){float2 c=floor(u),q=frac(u)-.5;float k=frac(sin(dot(c,float2(127.1,311.7)))*43758.5453),a=frac(t*.9+k);float r=length(q-(k-.5)*.4);return .5+.5*sin((r-a*.5)*60.)*smoothstep(.09,0.,abs(r-a*.5))*(1.-a);}
            struct A{float4 p:POSITION;float3 n:NORMAL;float4 k:COLOR;float4 q:TEXCOORD0;float2 d:TEXCOORD1;};
            struct V{float4 p:SV_POSITION;float3 w:TEXCOORD0;float3 n:TEXCOORD1;float4 k:TEXCOORD2;float4 q:TEXCOORD3;float d:TEXCOORD4;};
            V vert(A a){V o;o.w=TransformObjectToWorld(a.p.xyz);o.p=TransformWorldToHClip(o.w);o.n=TransformObjectToWorldNormal(a.n);o.k=a.k;o.q=a.q;o.d=a.d.x;return o;}
            float4 frag(V i):SV_Target{
                float2 u=i.w.xz;float3 n0=normalize(i.n);float nz=TAP(_EA,u*.21).r*.6+TAP(_GA,u*.5).g*.5-.30;
                float e=smoothstep(.30,.70,i.k.r+(nz-.2)*.5),c=smoothstep(.30,.66,i.k.g+(nz-.2)*.5);float3 wt=float3(1.-e,e*(1.-c),e*c);
                // the pictures lie as wide as they were made: turf 2.2 m, earth 2.9 m, cobbles 2.4 m; and sink as deep as their stones
                float2 ue=u*.345,uc=u*.417,ug=u*.455,gx=ddx(u),gy=ddy(u);float lit=1.;
                [branch] if(wt.z>.3)uc=edenSink(_CM,EDEN_TILE,uc,n0,i.w,.032*wt.z,gx*.417,gy*.417,lit);
                float3 mg=TAP(_GM,ug),me=TAP(_EM,ue),mc=SAMPLE_TEXTURE2D_GRAD(_CM,EDEN_TILE,uc,gx*.417,gy*.417).rgb;wt=heap(wt,float3(mg.b*.8,me.b*.55,mc.b));
                float3 gr=edenGrass(u)*(.42+7.*TWO(_GA,ug).g),ea=TWO(_EA,ue)*(1.+_EdenSoilTint.rgb)*(.78+.5*NOISE(u*.031).r),co=lerp(SAMPLE_TEXTURE2D_GRAD(_CA,EDEN_TILE,uc,gx*.417,gy*.417).rgb,TAPB(_CA,uc*.29+.3,1.),.25)*(.82+.44*NOISE(u*.05).r);
                float gap=smoothstep(.42,.12,mc.b);co=lerp(co,ea*.8,gap*.7);co=lerp(co,gr*.6,gap*.75*smoothstep(.45,.75,NOISE(u*.09+.4).r));   // soil and moss between the stones
                float3 col=gr*wt.x+ea*wt.y+co*wt.z,mk=mg*wt.x+me*wt.y+mc*wt.z;
                // a ground of its own colour (snow, sand, broken rock, ash, heath): the grain of earth in that colour, broken at the edge
                float qa=smoothstep(.12,.88,i.q.a+(nz-.2)*.5)*(1.-wt.y*.75)*saturate(i.q.a*3.);float3 qc=i.q.rgb/max(i.q.a,.01);float grain=edenGrey(TWO(_EA,u*.52));
                // loose sand lies in ripples the wind has left, and in broad swells
                float sand=smoothstep(.47,.54,qc.r)*smoothstep(.62,.42,qc.b)*qa,wv=NOISE(u*.035).r*9.+NOISE(u*.21).g*1.6,rp=u.x*13.+u.y*19.+wv*5.;sand*=smoothstep(.25,.6,NOISE(u*.013+.6).r+.15);
                col=lerp(col,qc*lerp(.62+1.5*grain,1.,smoothstep(.5,.75,edenGrey(qc)))*(.86+.28*NOISE(u*.027).r),qa);
                float flat_=smoothstep(.72,.90,n0.y),f=smoothstep(.35,.65,i.k.b+(nz-.2)*.3)*flat_,row=smoothstep(-.6,.8,sin(u.x*7.6+nz*2.2+NOISE(u*.02).r*3.));float3 till=ea;col=lerp(col,lerp(till*float3(.62,.55,.47),lerp(till*float3(.80,.72,.60),gr,.62),row),f);
                float wet=smoothstep(.2,.8,i.k.a+(nz-.2)*.3);col=lerp(col,ea*float3(.50,.50,.46),wet);
                // streets nobody sweeps: mud over the stones, darker and wet where it lies thick
                float foul=smoothstep(.12,.72,i.d+(nz-.2)*.75+(NOISE(u*.11).r-.5)*.45)*saturate(i.d*4.);col=lerp(col,ea*float3(.36,.31,.25),foul*.9);wt=lerp(wt,float3(0.,1.,0.),foul*.8);wet=max(wet,smoothstep(.75,1.,foul)*.55);
                float3 nn=TAP(_GN,ug)*wt.x+TAP(_EN,ue)*wt.y+SAMPLE_TEXTURE2D_GRAD(_CN,EDEN_TILE,uc,gx*.417,gy*.417).rgb*wt.z;nn=nn*2.-1.;
                float3 n=normalize(n0+float3(nn.x,0.,nn.y));
                n=normalize(n+float3(.56,0.,.83)*cos(rp)*.30*sand);col*=1.+.10*sin(rp+.8)*sand;
                // deep snow lies in long low drifts, blue in their hollows, and glints
                float deep=smoothstep(.6,.72,qc.b)*qa,dr=u.x*.9+u.y*.55+wv*1.3;n=normalize(n+float3(.85,0.,.52)*(cos(dr)*.26+cos(dr*2.7+wv)*.12)*deep);
                col*=lerp((float3)1.,lerp(float3(.82,.88,.96),(float3)1.,smoothstep(-.9,.6,sin(dr)+.4*nz)),deep);col+=deep*.5*step(.93,TAP(_EA,u*3.7).r*1.25);
                float st=smoothstep(.80,.66,n0.y+(nz-.2)*.16)*(1.-.6*wt.y);float3 wx=ddx(i.w),wy=ddy(i.w);
                [branch] if(st>.004){float3 rn,ro=edenRockBy(i.w,n0,wx,wy,rn);col=lerp(col,ro,st);n=normalize(lerp(n,rn,st));}   // rock is dear to paint, so only where the land is steep
                float gloss=mk.g,ao=mk.r;
                // rain: what drinks it goes dark, and what it cannot leave stands in puddles in the low places, still as glass but for the drops
                float rain=max(_EdenWet.x*(1.-qa*.5),wet),low=NOISE(u*.083+.17).r*.6+NOISE(u*.31).r*.25+mk.b*.22,pud=smoothstep(.10,.0,low-lerp(.26,.52,_EdenWet.y))*(1.-st)*smoothstep(.93,.985,n0.y)*(1.-.75*wt.x)*step(.001,_EdenWet.y);
                pud=max(pud,smoothstep(.10,.0,low-.40)*foul*(1.-_EdenLand.y)*.85);
                col*=lerp(1.,.58,rain);gloss=lerp(gloss,max(gloss,.50+.2*mk.b),rain);
                float2 rp2=u*2.3;float ring=edenRing(rp2,_EdenTone.w);float3 still=normalize(float3((ring-.5)*.10*_EdenWet.z,1.,(edenRing(rp2.yx+3.7,_EdenTone.w)-.5)*.10*_EdenWet.z));
                col=lerp(col,col*.42,pud);gloss=lerp(gloss,.95,pud);n=normalize(lerp(n,still,pud));ao=lerp(ao,1.,pud);lit=lerp(lit,1.,pud);
                col=edenSnow(col,n,nz-.35*wt.y);
                return float4(edenFinish(edenLitPbr(col,n,i.w,.50,ao,gloss,0.,0.,edenShadow(i.w)*lit),i.w),1.);}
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
