// The sky as everything sees it: its colour, the sun, stars, and the clouds that EdenClouds.shader has painted for every direction.
#ifndef EDEN_HEAVEN
#define EDEN_HEAVEN
TEXTURE2D(_EdenCloudA);SAMPLER(sampler_EdenCloudA);TEXTURE2D(_EdenCloudB);SAMPLER(sampler_EdenCloudB);
float4 _EdenCloudMix; // how far from A to B
// the half of the world above the horizon, unfolded on a square
float2 edenFold(float3 d){float2 p=d.xz/(abs(d.x)+abs(d.z)+max(d.y,0.));return float2(p.x+p.y,p.x-p.y)*.5+.5;}
float3 edenUnfold(float2 u){float2 q=u*2.-1.,p=float2(q.x+q.y,q.x-q.y)*.5;return normalize(float3(p.x,1.-abs(p.x)-abs(p.y),p.y));}
float4 edenClouds(float3 v){float2 u=edenFold(normalize(float3(v.x,max(v.y,.004),v.z)));return lerp(SAMPLE_TEXTURE2D_LOD(_EdenCloudA,sampler_EdenCloudA,u,0.),SAMPLE_TEXTURE2D_LOD(_EdenCloudB,sampler_EdenCloudB,u,0.),_EdenCloudMix.x);}
float edenDice(float2 p){return frac(sin(dot(p,float2(127.1,311.7)))*43758.5453);}
// colour of the sky in a direction, still to be put through the film curve or not, as the caller likes
float3 edenHeaven(float3 v,float disc){float3 sd=_EdenSunDir.xyz;float y=max(v.y,0.),night=_EdenSunTint.w;float3 c=lerp(_EdenHor.rgb,_EdenTop.rgb,pow(y,.42));
    float s=max(dot(v,sd),0.);c+=_EdenSunTint.rgb*(pow(s,24.)*.15+pow(s,5.)*.08+disc*(smoothstep(.99955,.99975,s)*9.+pow(s,1400.)*3.));
    if(night>.2&&disc>0.){float2 q=v.xz/(v.y+.4)*150.;float k=edenDice(floor(q));c+=step(.9962,k)*night*smoothstep(.02,.3,v.y)*(.4+.6*frac(k*7919.))*smoothstep(.5,.1,length(frac(q)-.5));}
    float4 k=edenClouds(v);c=c*(1.-k.a)+k.rgb;return c/(1.+.20*sq(max(c.r,max(c.g,c.b)))*step(disc*pow(s,1400.),.5));}
#endif
