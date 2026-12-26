// People with painted pictures: colour and pressed shade in one, bumps, metal and roughness in the other. Light and shadow come from EdenCore, like the rest of the world.
#ifndef EDEN_HERO
#define EDEN_HERO
#include "EdenCore.hlsl"
TEXTURE2D(_Col);SAMPLER(sampler_Col);TEXTURE2D(_Nm);SAMPLER(sampler_Nm);
CBUFFER_START(UnityPerMaterial)
float4 _Dye;  // rgb: the colour of their cloth, a: how much of it shows
float4 _Hair,_Skin; // the same for hair and beard; what to multiply the skin by
float4 _Base; // how light the painted cloth and hair are
float4 lv;    // blink, mouth open, smile, look
float4 _HeadX,_HeadY,_HeadZ; // how the head has turned from its rest, in the world
CBUFFER_END
// uv.z says what a point is: 0 skin (up to .4 more between the lips), 1 cloth, 2 hair, 3 beard, 4 eye, 5 brow and lash
float3 heroMove(float3 w,float3 blink,float3 open,float3 smile,float3 look){float3 d=blink*lv.x+open*lv.y+smile*lv.z+look*lv.w;return w+float3(dot(_HeadX.xyz,d),dot(_HeadY.xyz,d),dot(_HeadZ.xyz,d));}
float heroGgx(float nh,float r){float a=r*r,d=nh*nh*(a*a-1.)+1.;return a*a/(3.1416*d*d+1e-5);}
void heroLamp(float3 alb,float3 f0,float3 n,float3 g,float3 v,float3 l,float3 c,float rough,float skin,inout float3 o){
    float d=dot(n,l),w=.18+.17*skin;                                   // the light runs a little round the form, more so on skin
    float k=saturate((d+w)/(1.+w));k*=k*(1.-skin*.25)+skin*.25;
    float3 warm=lerp((float3)1.,float3(1.18,.92,.84),skin*smoothstep(.55,.05,k)*smoothstep(0.,.12,k));
    float3 h=normalize(l+v);float s=heroGgx(saturate(dot(g,h)),rough)*saturate(d*4.)*saturate(dot(g,l));
    float3 fr=f0+(1.-f0)*pow(1.-saturate(dot(v,h)),5.);
    o+=(alb*k*warm*EPI+fr*s*.25)*c;
}
// another colour, keeping the lights and darks that were painted round the middle one
float3 heroTint(float3 c,float4 to,float k,float mid){return lerp(c,to.rgb*min(edenGrey(c)/max(mid,.004),1.6),k);}
float4 heroShade(float3 w,float3 n0,float3 uv){
    float4 c=SAMPLE_TEXTURE2D(_Col,sampler_Col,uv.xy),t=SAMPLE_TEXTURE2D(_Nm,sampler_Nm,uv.xy);
    int part=(int)(uv.z+.5);float skin=part==0?1.:0.,eye=part==4?1.:0.,hair=part==2||part==3?1.:0.;
    float3 b=float3(t.xy,0.);float2 q=t.xy*2.-1.;b.z=sqrt(saturate(1.-dot(q,q)))*.5+.5;
    float3 n=edenBump(normalize(n0),w,uv.xy,b,eye>.5?0.:hair>.5?.8:1.);
    float3 alb=c.rgb;float metal=t.b*(1.-skin)*(1.-eye),rough=clamp(t.a,.28,.95);
    if(part==1)alb=heroTint(alb,_Dye,_Dye.a*(1.-metal)*step(.2,uv.z-1.),_Base.x); // cloth marked for it is .4 more
    if(hair>.5||(part==5))alb=heroTint(alb,_Hair,_Hair.a,_Base.y);
    if(part==0)alb*=lerp((float3)1.,_Skin.rgb,_Skin.a);
    if(eye>.5)rough=.13;
    if(part==0)alb=lerp(alb,float3(.07,.012,.012),saturate(uv.z*2.5)*saturate(lv.y*1.6)); // between the lips
    if(eye>.5)alb*=1.35;
    float ao=lerp(1.,c.a,eye>.5?.25:hair>.5?.35:skin>.5?.65:.85);
    float3 v=normalize(edenEye()-w),f0=lerp((float3)(eye>.5?.05:.035),alb,metal),d=alb*(1.-metal*.75),o=0.;
    heroLamp(d,f0,n,n,v,_EdenSunDir.xyz,_EdenSunCol.rgb*lerp(1.,edenShadow(w),eye>.5?.45:1.)*lerp(.55,1.,ao),rough,skin,o);
    [unroll] for(int i=0;i<4;i++){float3 p=_EdenLampPos[i].xyz-w;heroLamp(d,f0,n,n,v,normalize(p),_EdenLampCol[i].rgb*edenLampFall(p)*lerp(.55,1.,ao),rough,skin,o);}
    float dim=edenDim(w);float3 amb=(edenHemi(n)*1.25+.55*_EdenTone.y)*dim;                       // open sky and ground, pressed out where parts meet
    o+=d*amb*EPI*ao*lerp((float3)1.,float3(1.06,.97,.94),skin);
    float nv=saturate(dot(n,v)),rim=pow(1.-nv,4.);
    o+=(f0+(1.-f0)*rim*(1.-rough*.6)*.35)*edenSky(reflect(-v,n))*ao*(metal>.3?1.:.45)*EPI*1.6*dim;
    return float4(edenFinish(o,w),1.);
}
#endif
