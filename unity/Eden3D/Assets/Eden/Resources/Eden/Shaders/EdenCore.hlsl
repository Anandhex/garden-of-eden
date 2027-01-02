// The light every Eden shader shares: one sun, the sky as the air makes it, light thrown back by what is round about, four lamps, surfaces that are rough or
// smooth, dull or metal (Lambert and GGX), and the haze of the air. What is written is real light: the lens (Film.cs) makes the picture of it.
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

// Everything is worked out and written in real light; the lens (Film.cs) turns it into a picture with the ACES curve. This is how wide the eye is open.
#define EXPO (_EdenTone.x/.6)
// The sky: what sunlight becomes on its way through the air (Heaven.cs works it out for the sun's height). Across: which way from the sun, down: how high.
// Colour, and how strong the haze about the sun is there.
TEXTURE2D(_EdenDome);SAMPLER(sampler_EdenDome);
float4 _EdenSunAir; // the sun's colour as it reaches us through the air, and how strong the haze about it is
float edenMie(float c){float g=.76;return .0196*(1.+c*c)/pow(max(1.+g*g-2.*g*c,1e-3),1.5);}
float3 edenDome(float3 v){float2 s=normalize(_EdenSunDir.xz+float2(1e-4,0.)),h=v.xz/max(length(v.xz),1e-4);float a=dot(s,h);
    float4 t=SAMPLE_TEXTURE2D_LOD(_EdenDome,sampler_EdenDome,float2(acos(clamp(a,-1.,1.))*EPI*.96875+.015625,sqrt(saturate(v.y))*.96875+.015625),0.);
    return t.rgb+_EdenSunAir.rgb*(t.a*edenMie(dot(v,_EdenSunDir.xyz)));}
// what far things fade into in a direction: the sky low down there
float3 edenFar(float3 v){float3 c=edenDome(normalize(float3(v.x,max(v.y*.5,.0)+.012,v.z)));return lerp(c,(float3)dot(c,float3(.3,.6,.1))*.92,saturate(_EdenWind.z*2.5-1.5)*.5);}
// air between here and there: thin above, thick low down, and thicker in bad weather
float3 edenHaze(float3 c,float3 w){float3 q=w-edenEye();float l=length(q),h=max(q.y,0.)/90.,d=l*_EdenFog.w*lerp(1.,.55,saturate(h));
    float k=exp(-d*(.35+d));return lerp(edenFar(q/max(l,.01))*edenDim(edenEye()),c,k);}
float3 edenFinish(float3 c,float3 w){return edenHaze(max(c,0.),w)*EXPO;}
float3 edenHemi(float3 n){return lerp(_EdenHemiGround.rgb,_EdenHemiSky.rgb,n.y*.5+.5);}
// what the open sky throws on a surface facing n
float3 edenSky(float3 n){return edenHemi(n)*EPI;}
float edenLampFall(float3 v){float d=sqrt(dot(v,v)+.45);return pow(d,-1.7)*sq(saturate(1.-sq(sq(d/16.))));}
float edenGrey(float3 c){return dot(c,float3(.3,.6,.1));}
// what the four lamps throw on something with no one way it faces, as water and mist
float3 edenLamps(float3 w){float3 c=0.;[branch] if(_EdenLampCol[0].r>0.)[unroll] for(int i=0;i<4;i++)c+=_EdenLampCol[i].rgb*edenLampFall(_EdenLampPos[i].xyz-w);return c*EPI;}

// ---- light that has been somewhere first: how much sky a place sees and what colour the ground and walls round it throw back, worked out
// on a grid round the player (Glow.cs) ----
TEXTURE2D(_EdenGi);SAMPLER(sampler_EdenGi);TEXTURE2D(_EdenGi2);SAMPLER(sampler_EdenGi2);
float4 _EdenGiAt; // corner x, z, one over its size
void edenAround(float3 w,float3 n,out float sky,out float3 bounce){
    float2 u=(w.xz+n.xz*1.2-_EdenGiAt.xy)*_EdenGiAt.zw,e=saturate(min(u,1.-u)*10.);float in_=e.x*e.y*step(1e-6,_EdenGiAt.z);
    float4 a=SAMPLE_TEXTURE2D_LOD(_EdenGi,sampler_EdenGi,u,0.),b=SAMPLE_TEXTURE2D_LOD(_EdenGi2,sampler_EdenGi2,u,0.);float up=saturate((w.y-b.y)/5.);
    sky=lerp(1.,lerp(a.a,b.x,up),in_);bounce=lerp((float3)edenGrey(a.rgb),a.rgb,.35)*(in_*(1.-.55*up)*(.62-.38*n.y));} // a third of its colour: light that has met blade after blade comes back paler, and pale things must not turn green over grass
// how high above the ground of its own place something is, near the player; far off, 9
float edenFoot(float3 w){float2 u=(w.xz-_EdenGiAt.xy)*_EdenGiAt.zw,e=saturate(min(u,1.-u)*10.);return lerp(9.,w.y-SAMPLE_TEXTURE2D_LOD(_EdenGi2,sampler_EdenGi2,u,0.).g+.4,e.x*e.y*step(1e-6,_EdenGiAt.z));}
float4 _EdenWet; // how wet the world is from rain, 0 to 1; how high its puddles stand

// ---- a surface as light meets it: rough or smooth, dull or metal ----
float edenGgx(float nh,float a){float d=(nh*a-nh)*nh+1.;return a/(d*d+1e-7)*EPI;}                // a: roughness to the fourth
float edenVis(float nl,float nv,float a){return .5/max(nl*(nv*(1.-a)+a)+nv*(nl*(1.-a)+a),1e-4);}
// how much a surface of this roughness throws back of what is all round it
float3 edenEnv(float3 f0,float rough,float nv){float4 r=rough*float4(-1.,-.0275,-.572,.022)+float4(1.,.0425,1.04,-.04);float k=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;float2 q=float2(-1.04,1.04)*k+r.zw;return f0*q.x+q.y;}
// what a rough mirror facing r sees of the world: the sky above, ground below the horizon, all of it smeared the rougher it is
float3 edenMirror(float3 r,float rough){float3 up=edenDome(normalize(float3(r.x,max(r.y,.02),r.z))),low=_EdenHemiGround.rgb*EPI;
    float3 c=lerp(low,up,smoothstep(-.12-rough*.6,.12+rough*.6,r.y));return lerp(c,edenHemi(r)*EPI,saturate(rough*1.5-.3));}
// alb: its colour; skyK: how much of the sky's light it takes (.5 all); ao: how shut in; gloss: 0 dull to 1 polished; thin: how much light comes through; metal;
// cast: how much of the sun gets there
float3 edenLitPbr(float3 alb,float3 n,float3 w,float skyK,float ao,float gloss,float thin,float metal,float cast){
    float nl=dot(n,_EdenSunDir.xyz),sky;float3 bounce;edenAround(w,n,sky,bounce);float in_=edenIndoors(w);sky=lerp(sky,_EdenRoomIn.z,in_);bounce*=1.-in_;
    float3 v=normalize(edenEye()-w);float nv=saturate(dot(n,v))+1e-3,rough=clamp(1.-gloss,.07,1.),a=sq(sq(rough));float3 f0=lerp((float3).04,alb,metal),dif=alb*(1.-metal);
    // the small hollows of a surface are in shade before the whole of it is
    float open=saturate(saturate(nl)+2.*ao*ao-1.);
    float3 l=_EdenSunDir.xyz,h=normalize(v+l);float s=saturate(nl);float3 F=f0+(1.-f0)*pow(1.-saturate(dot(v,h)),5.);
    float3 sun=_EdenSunCol.rgb*cast,c=sun*(dif*EPI*s*open+F*(min(edenGgx(saturate(dot(n,h)),a)*edenVis(s,nv,a),24.)*s*open));
    // through a leaf or a cloth the light comes out greener and warmer, brightest when we look towards the sun
    if(thin>0.)c+=sun*alb*float3(1.05,1.15,.55)*EPI*thin*(saturate(-nl*.8+.2)*.8+pow(saturate(dot(-v,l)),6.)*.9);
    [branch] if(_EdenLampCol[0].r>0.)[unroll] for(int i=0;i<4;i++){float3 q=_EdenLampPos[i].xyz-w,m=normalize(q),k=normalize(v+m);float d=saturate(dot(n,m)*.9+.1);
        c+=_EdenLampCol[i].rgb*edenLampFall(q)*d*(dif*EPI+F*min(edenGgx(saturate(dot(n,k)),max(a,.004))*edenVis(d,nv,a),8.)*.5);}
    float3 shut=pow(max(ao,.02),1.3-.6*alb);   // light that bounces about in a bright corner keeps its colour
    c+=dif*(edenHemi(n)*(EPI*skyK*2.)*sky+bounce)*shut;
    float so=saturate(pow(nv+ao,exp2(-12.*rough-1.))-1.+ao);
    c+=edenEnv(f0,rough,nv)*(edenMirror(reflect(-v,n),rough)*sky+bounce*.6)*so;
    return c;}
float3 edenLitBy(float3 alb,float3 n,float3 w,float skyK,float ao,float gloss,float thin){return edenLitPbr(alb,n,w,skyK,ao,gloss,thin,0.,edenShadow(w));}
float3 edenLit(float3 alb,float3 n,float3 w,float skyK){return edenLitBy(alb,n,w,skyK,1.,0.,0.);}
// bend a surface by a picture of its bumps, without stored tangents
float3 edenBump(float3 n,float3 w,float2 uv,float3 t,float k){
    float3 dx=ddx(w),dy=ddy(w);float2 ux=ddx(uv),uy=ddy(uv);
    float3 px=cross(dy,n),py=cross(n,dx);float det=dot(dx,px);
    float3 T=(px*ux.x+py*uy.x)*sign(det),B=(px*ux.y+py*uy.y)*sign(det);
    float m=max(dot(T,T),dot(B,B));float s=m>0.?rsqrt(m):0.;t=t*2.-1.;t.xy*=k;
    return normalize(T*s*t.x+B*s*t.y+n*t.z);
}
// How the places of a picture lie in the world: what a step in the world is in the picture. (Worked out from pixel to pixel, so no stored tangents.)
void edenLie(float3 n,float3 w,float2 uv,out float3 U,out float3 W){float3 dx=ddx(w),dy=ddy(w),px=cross(dy,n),py=cross(n,dx);float2 ux=ddx(uv),uy=ddy(uv);float d=dot(dx,px);d=abs(d)<1e-12?1e-12:d;U=(px*ux.x+py*uy.x)/d;W=(px*ux.y+py*uy.y)/d;}
float _EdenFlat; // 1: no relief, to see what it costs
// Sinks the hollows of a surface: walks along the line of sight through the relief in the picture's blue until it meets it. deep: metres; far off it is flat.
// Gives back the moved place; lit: how much sun gets down there.
float2 edenSink(TEXTURE2D(t),SAMPLER(s),float2 uv,float3 n,float3 w,float deep,float2 gx,float2 gy,out float lit){
    float3 q=w-edenEye(),U,W;float far=length(q);lit=1.;edenLie(n,w,uv,U,W);deep*=saturate((16.-far)/6.)*(1.-_EdenFlat);
    [branch] if(deep<.0005)return uv;
    float3 e=q/far;float nv=max(-dot(n,e),.22);float2 run=float2(dot(U,e),dot(W,e))*(deep/nv);
    int N=(int)lerp(14.,7.,nv);float st=1./N,z=0.,h=1.,was=1.,zw=0.;float2 p=uv;
    [loop] for(int i=0;i<=N;i++){was=h-(1.-zw);h=SAMPLE_TEXTURE2D_GRAD(t,s,p,gx,gy).b;if(h>=1.-z)break;zw=z;z+=st;p=uv+run*z;}
    float a=max(h-(1.-z),0.),b=max(-was,0.),k=a/max(a+b,1e-4);z=lerp(z,zw,saturate(k));p=uv+run*z;
    float3 l=_EdenSunDir.xyz;float nl=dot(n,l);
    [branch] if(nl>.05){float2 up=float2(dot(U,l),dot(W,l))*(deep/max(nl,.2));float o=0.;[unroll] for(int j=1;j<=4;j++){float f=j*.22*z;o=max(o,SAMPLE_TEXTURE2D_GRAD(t,s,p+up*f,gx,gy).b-(1.-z+f)-.04);}lit=1.-saturate(o*7.);}
    return p;}
#endif
