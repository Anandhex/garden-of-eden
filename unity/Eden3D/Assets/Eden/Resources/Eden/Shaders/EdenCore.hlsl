// The light every Eden shader shares: one sun, a coloured sky, light thrown back by what is round about, four lamps, a film curve and haze.
#ifndef EDEN_CORE
#define EDEN_CORE
#ifndef EDEN_SHIM
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"
float edenCast(float3 w){float s=MainLightRealtimeShadow(TransformWorldToShadowCoord(w));return lerp(s,1.,GetMainLightShadowFade(w));}
float3 edenEye(){return GetCameraPositionWS();}
#endif
#define EPI .31830989
float sq(float x){return x*x;} float cub(float x){return x*x*x;}
float4 _EdenSunDir,_EdenSunCol,_EdenHemiSky,_EdenHemiGround,_EdenHor,_EdenTop,_EdenFog; // _EdenFog.w: how thick
float4 _EdenTone; // exposure, glim, ink, seconds
float4 _EdenLampPos[4],_EdenLampCol[4];
float4 _EdenSunTint; // colour of the sun's glow, and how much it is night
float4 _EdenWind; // how far the clouds have drifted (x, z), how much of the sky they fill, how dark their shadows are
float4 _EdenRoom,_EdenRoomIn; // the room the player is in, x and z from and to; in it: floor, ceiling, how much of the sky's light gets in
float edenIndoors(float3 w){return step(_EdenRoom.x,w.x)*step(w.x,_EdenRoom.z)*step(_EdenRoom.y,w.z)*step(w.z,_EdenRoom.w)*step(_EdenRoomIn.x,w.y)*step(w.y,_EdenRoomIn.y)*step(1e-5,_EdenRoomIn.z);}
float edenDim(float3 w){return lerp(1.,_EdenRoomIn.z,edenIndoors(w));}
TEXTURE2D(_EdenNoise);SAMPLER(sampler_EdenNoise); // broad, fine, cells, streaks

// what reaches a place of the sun: less behind things, and less where a cloud goes over
float edenCloudShade(float3 w){float2 u=(w.xz-_EdenSunDir.xz/max(_EdenSunDir.y,.2)*w.y)*.0021+_EdenWind.xy*9.;float n=SAMPLE_TEXTURE2D_LOD(_EdenNoise,sampler_EdenNoise,u,0.).r*.8+SAMPLE_TEXTURE2D_LOD(_EdenNoise,sampler_EdenNoise,u*2.7+.3,0.).r*.2;
    return 1.-_EdenWind.w*smoothstep(.66-_EdenWind.z*.42,.80-_EdenWind.z*.42,n);}
float edenShadow(float3 w){return edenCast(w)*edenCloudShade(w);}

float3 edenFilm(float3 c){
    c*=_EdenTone.x/.6;
    c=float3(dot(c,float3(.59719,.35458,.04823)),dot(c,float3(.07600,.90834,.01566)),dot(c,float3(.02840,.13383,.83777)));
    c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
    return saturate(float3(dot(c,float3(1.60475,-.53108,-.07367)),dot(c,float3(-.10208,1.10813,-.00605)),dot(c,float3(-.00327,-.07276,1.07602))));
}
// air between here and there: blue away from the sun, gold towards it, thinner higher up
// what far things fade into in a direction; under heavy cloud it darkens upwards as the sky does, or mountains would look like holes in it
float3 edenFar(float3 v){float s=saturate(dot(v,_EdenSunDir.xyz));return (_EdenFog.rgb*float3(.93,.97,1.02)+_EdenSunTint.rgb*(.04+.19*sq(sq(s))))*lerp((float3)1.,float3(.28,.26,.25),saturate(_EdenWind.z*2.5-1.5)*smoothstep(-.02,.16,v.y));}
float3 edenHaze(float3 c,float3 w){float3 q=w-edenEye();float l=length(q),d=l*_EdenFog.w*lerp(1.,.62,saturate(q.y/90.));return lerp(saturate(edenFar(q/max(l,.01))),c,exp(-d*(.35+d)));}
float3 edenFinish(float3 c,float3 w){return edenHaze(edenFilm(max(c,0.)),w);}
float3 edenHemi(float3 n){return lerp(_EdenHemiGround.rgb,_EdenHemiSky.rgb,n.y*.5+.5);}
// what the open sky throws on a surface facing n
float3 edenSky(float3 n){float3 up=lerp(lerp(_EdenHor.rgb,_EdenTop.rgb,.55),(float3)(.9*_EdenTone.y+.05),.30);return lerp(_EdenHor.rgb*.75,up,smoothstep(-1.,1.,n.y));}
float edenLampFall(float3 v){float d=max(length(v),.01);return pow(d,-1.7)*sq(saturate(1.-sq(sq(d/16.))));}
float edenGrey(float3 c){return dot(c,float3(.3,.6,.1));}

// ---- light that has been somewhere first: how much sky a place sees and what colour the ground and walls round it throw back, worked out
// on a grid round the player (Glow.cs) ----
TEXTURE2D(_EdenGi);SAMPLER(sampler_EdenGi);TEXTURE2D(_EdenGi2);SAMPLER(sampler_EdenGi2);
float4 _EdenGiAt; // corner x, z, one over its size
void edenAround(float3 w,float3 n,out float sky,out float3 bounce){
    float2 u=(w.xz+n.xz*1.2-_EdenGiAt.xy)*_EdenGiAt.zw,e=saturate(min(u,1.-u)*10.);float in_=e.x*e.y*step(1e-6,_EdenGiAt.z);
    float4 a=SAMPLE_TEXTURE2D_LOD(_EdenGi,sampler_EdenGi,u,0.),b=SAMPLE_TEXTURE2D_LOD(_EdenGi2,sampler_EdenGi2,u,0.);float up=saturate((w.y-b.y)/5.);
    sky=lerp(1.,lerp(a.a,b.x,up),in_);bounce=a.rgb*(in_*(1.-.55*up)*(.62-.38*n.y));}
// painted solid things: houses, ground, trees, stone. ao: how shut in; gloss: 0 dull to 1 polished
float3 edenLitBy(float3 alb,float3 n,float3 w,float skyK,float ao,float gloss,float thin){
    float cast=edenShadow(w),nl=dot(n,_EdenSunDir.xyz),sky;float3 bounce;edenAround(w,n,sky,bounce);float in_=edenIndoors(w);sky=lerp(sky,_EdenRoomIn.z,in_);bounce*=1.-in_;
    float3 L=_EdenSunCol.rgb*cast*(saturate(nl*.92+.08)+thin*saturate(-nl*.6+.25));
    [branch] if(_EdenLampCol[0].r>0.)[unroll] for(int i=0;i<4;i++){float3 v=_EdenLampPos[i].xyz-w;L+=_EdenLampCol[i].rgb*saturate(dot(n,normalize(v))*.85+.15)*edenLampFall(v);}
    float3 shut=pow(max(ao,.02),1.25-.6*alb);   // light that bounces about in a bright corner keeps its colour
    float3 c=alb*(L*EPI*lerp(1.,ao,.35)+(edenHemi(n)*EPI+edenSky(n)*skyK)*(sky*shut)+bounce*shut);
    float3 v=normalize(edenEye()-w),h=normalize(v+_EdenSunDir.xyz);float p=exp2(3.+7.*gloss),f=.04+.96*pow(1.-saturate(dot(n,v)),5.);
    c+=gloss*(_EdenSunCol.rgb*cast*saturate(nl)*pow(saturate(dot(n,h)),p)*(p+8.)*.0066+edenSky(reflect(-v,n))*f*sky*ao*.8);
    return c;}
float3 edenLit(float3 alb,float3 n,float3 w,float skyK){return edenLitBy(alb,n,w,skyK,1.,0.,0.);}
// bend a surface by a picture of its bumps, without stored tangents
float3 edenBump(float3 n,float3 w,float2 uv,float3 t,float k){
    float3 dx=ddx(w),dy=ddy(w);float2 ux=ddx(uv),uy=ddy(uv);
    float3 px=cross(dy,n),py=cross(n,dx);float det=dot(dx,px);
    float3 T=(px*ux.x+py*uy.x)*sign(det),B=(px*ux.y+py*uy.y)*sign(det);
    float m=max(dot(T,T),dot(B,B));float s=m>0.?rsqrt(m):0.;t=t*2.-1.;t.xy*=k;
    return normalize(T*s*t.x+B*s*t.y+n*t.z);
}
#endif
