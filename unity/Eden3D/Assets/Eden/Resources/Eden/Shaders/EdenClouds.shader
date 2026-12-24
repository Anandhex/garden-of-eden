// Paints the clouds of the whole sky on a square (EdenHeaven.hlsl unfolds it), a few rows a frame: a walk through a layer of air 1.4 to 3.4 km up,
// gathering light at each step, with a shorter walk towards the sun for how deep inside the cloud that step is.
Shader "Eden/Clouds"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" }
        Pass
        {
            ZTest Always ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #include "EdenCore.hlsl"
            #include "EdenHeaven.hlsl"
            TEXTURE3D(_EdenVol);SAMPLER(sampler_EdenVol);
            float4 _Rows; // first and last row to paint (0 to 1), how full the sky is, how grey
            struct A{float2 u:TEXCOORD0;};struct V{float4 p:SV_POSITION;float2 u:TEXCOORD0;};
            V vert(A a){V o;o.u=a.u;o.p=float4(a.u*2.-1.,0.,1.);
                #if defined(UNITY_UV_STARTS_AT_TOP)
                o.p.y=-o.p.y;
                #endif
                return o;}
            static const float LO=1500.,HI=2900.;
            float thick(float3 p,float fine){float h=saturate((p.y-LO)/(HI-LO));float2 q=p.xz/11000.+_EdenWind.xy;
                float a=SAMPLE_TEXTURE2D_LOD(_EdenNoise,sampler_EdenNoise,q,0.).r,b=SAMPLE_TEXTURE2D_LOD(_EdenNoise,sampler_EdenNoise,q*2.7+.4,0.).r;
                float cov=saturate((a*.70+b*.30-(.80-_Rows.z*.52))/.30);if(cov<=.001)return 0.;
                // flat below, heaped above: a cloud is highest over its middle
                float top=sqrt(cov)*.95,shape=smoothstep(0.,.10,h)*(1.-smoothstep(top*.35,top+.02,h));if(shape<=.001)return 0.;
                float3 o=float3(_EdenWind.x*3.,0.,_EdenWind.y*3.);float2 v=SAMPLE_TEXTURE3D_LOD(_EdenVol,sampler_EdenVol,p/3400.+o,0.).rg;
                float d=min(1.,shape*(.45+cov*1.1))-(1.-v.r)*.95+.12;if(d<=0.)return 0.;
                if(fine>.5){float e=SAMPLE_TEXTURE3D_LOD(_EdenVol,sampler_EdenVol,p/780.+o*3.,0.).g,e2=SAMPLE_TEXTURE3D_LOD(_EdenVol,sampler_EdenVol,p/260.+o*7.,0.).g;d-=(1.-e)*.24+(1.-e2)*.10;}
                return saturate(d*2.2);}
            float hg(float c,float g){return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
            float4 frag(V i):SV_Target{
                if(i.u.y<_Rows.x||i.u.y>=_Rows.y)discard;
                float3 v=edenUnfold(i.u),sd=_EdenSunDir.xyz;if(v.y<.012)return 0.;
                float t0=LO/v.y,t1=min(HI/v.y,t0+9000.);const int N=44;float st=(t1-t0)/N,t=t0+st*edenDice(floor(i.p.xy));
                float c=dot(v,sd),ph=lerp(hg(c,.62),hg(c,-.18),.45)*.9+.28,T=1.;float3 L=0.,sun=lerp((float3)edenGrey(_EdenSunCol.rgb),_EdenSunCol.rgb,.35+.5*smoothstep(.45,.05,sd.y))*.30,top=lerp(_EdenTop.rgb,_EdenHor.rgb,.45)*1.05+_EdenSunTint.rgb*.05,low=lerp(_EdenHor.rgb,_EdenHemiGround.rgb,.18)*.62;
                float empty=0.;
                for(int k=0;k<N;k++){float3 p=v*t;float d=thick(p,1.);
                    if(d>0.){float o=0.,s=70.;float3 q=p;for(int j=0;j<5;j++){q+=sd*s;o+=thick(q,j<2?1.:0.)*s;s*=1.75;}
                        float h=saturate((p.y-LO)/(HI-LO)),b=max(exp(-o*.0105),.62*exp(-o*.0026)),pw=1.-.72*exp(-d*3.4);   // the edges facing us are less bright than what lies just behind them
                        float3 li=sun*b*ph*pw+lerp(low,top,saturate(h*1.5+.1))*(.60+.25*(1.-d));float a=1.-exp(-d*st*.0085);L+=T*a*li;T*=1.-a;if(T<.015)break;}
                    t+=st;}
                float far=exp(-sq(t0/21000.));float3 hz=lerp(_EdenHor.rgb,L/max(1.-T,.001),far);float al=(1.-T)*smoothstep(.012,.075,v.y);
                hz=hz/(1.+.32*max(hz.r,max(hz.g,hz.b)));return float4(hz*lerp(1.,.72,_Rows.w)*lerp(1.,.30,_EdenSunTint.w)*al,al);}
            ENDHLSL
        }
    }
}
