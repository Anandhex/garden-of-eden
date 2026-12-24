// u.xy: place on the cloth; u.z: how far it is from where the cloth is held (0 held); u.w: how tall it is for its width.
#ifndef EDEN_WAVE
#define EDEN_WAVE
float3 edenWave(float3 p,float4 u){float3 w=TransformObjectToWorld(p),o=TransformObjectToWorld((float3)0.);float t=_EdenTone.w*3.1+o.x*.7+o.z*.4,k=u.z;
    float gust=.45+.55*SAMPLE_TEXTURE2D_LOD(_EdenNoise,sampler_EdenNoise,o.xz*.01-_EdenTone.w*.03,0.).r;float3 across=normalize(TransformObjectToWorldNormal(float3(0.,0.,1.)));
    w+=across*(sin(p.x*3.6-t+p.y*1.4)*.14+sin(p.x*7.-t*1.7+p.y*2.3)*.05)*k*gust;w.y-=k*k*.10*(1.-gust);return w;}
#endif
