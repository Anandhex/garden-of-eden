// The light every Eden shader shares: one sun with a hard edge, a coloured sky, four lamps, a film curve and haze.
#ifndef EDEN_CORE
#define EDEN_CORE
#ifndef EDEN_SHIM
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"
float edenShadow(float3 w){float s=MainLightRealtimeShadow(TransformWorldToShadowCoord(w));return lerp(s,1.,GetMainLightShadowFade(w));}
float3 edenEye(){return GetCameraPositionWS();}
#endif
#define EPI .31830989
float4 _EdenSunDir,_EdenSunCol,_EdenHemiSky,_EdenHemiGround,_EdenHor,_EdenTop,_EdenFog; // _EdenFog.w: how thick
float4 _EdenTone; // exposure, glim, ink, seconds
float4 _EdenLampPos[4],_EdenLampCol[4];
float sq(float x){return x*x;} float cub(float x){return x*x*x;}

float3 edenFilm(float3 c){
    c*=_EdenTone.x/.6;
    c=float3(dot(c,float3(.59719,.35458,.04823)),dot(c,float3(.07600,.90834,.01566)),dot(c,float3(.02840,.13383,.83777)));
    c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
    return saturate(float3(dot(c,float3(1.60475,-.53108,-.07367)),dot(c,float3(-.10208,1.10813,-.00605)),dot(c,float3(-.00327,-.07276,1.07602))));
}
float3 edenFinish(float3 c,float3 w){float d=distance(w,edenEye())*_EdenFog.w;return lerp(_EdenFog.rgb,edenFilm(max(c,0.)),exp(-d*d));}
float3 edenHemi(float3 n){return lerp(_EdenHemiGround.rgb,_EdenHemiSky.rgb,n.y*.5+.5);}
// what the open sky throws on a surface facing n
float3 edenSky(float3 n){float3 up=lerp(lerp(_EdenHor.rgb,_EdenTop.rgb,.55),(float3)(.9*_EdenTone.y+.05),.30);return lerp(_EdenHor.rgb*.75,up,smoothstep(-1.,1.,n.y));}
float edenLampFall(float3 v){float d=max(length(v),.01);return pow(d,-1.7)*sq(saturate(1.-sq(sq(d/16.))));}
float edenGrey(float3 c){return dot(c,float3(.3,.6,.1));}

// painted solid things: houses, ground, trees
float3 edenLit(float3 alb,float3 n,float3 w,float skyK){
    float3 L=_EdenSunCol.rgb*saturate(dot(n,_EdenSunDir.xyz))*edenShadow(w);
    [unroll] for(int i=0;i<4;i++){float3 v=_EdenLampPos[i].xyz-w;L+=_EdenLampCol[i].rgb*saturate(dot(n,normalize(v)))*edenLampFall(v);}
    return alb*(L*EPI+edenHemi(n)*EPI+edenSky(n)*skyK);
}
// bend a surface by a picture of its bumps, without stored tangents
float3 edenBump(float3 n,float3 w,float2 uv,float3 t,float k){
    float3 dx=ddx(w),dy=ddy(w);float2 ux=ddx(uv),uy=ddy(uv);
    float3 px=cross(dy,n),py=cross(n,dx);float det=dot(dx,px);
    float3 T=(px*ux.x+py*uy.x)*sign(det),B=(px*ux.y+py*uy.y)*sign(det);
    float m=max(dot(T,T),dot(B,B));float s=m>0.?rsqrt(m):0.;t=t*2.-1.;t.xy*=k;
    return normalize(T*s*t.x+B*s*t.y+n*t.z);
}
#endif
