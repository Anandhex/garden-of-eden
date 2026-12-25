// Two tones of light with a coloured shade and a bright rim, for people and creatures.
#ifndef EDEN_TOON
#define EDEN_TOON
void edenBeam(float3 alb,float3 n,float3 v,float3 l,float3 col,float ao,float k,float rim,float2 rimAt,float aoK,inout float3 dir){
    float d=dot(n,l)-(1.-ao)*aoK;dir+=smoothstep(-.02,.05,d)*col*k*alb*EPI;
    float f=1.-max(dot(n,v),0.);dir+=smoothstep(rimAt.x,rimAt.y,f)*smoothstep(-.1,.4,d)*col*rim*(alb+.06)*EPI;
}
void edenToon(float3 alb,float3 n,float3 w,float ao,float3 tint,float k,float rim,float2 rimAt,float aoK,float glim,out float3 dir,out float3 ind){
    float3 v=normalize(edenEye()-w);dir=0.;
    edenBeam(alb,n,v,_EdenSunDir.xyz,_EdenSunCol.rgb*edenShadow(w),ao,k,rim,rimAt,aoK,dir);
    [unroll] for(int i=0;i<4;i++){float3 q=_EdenLampPos[i].xyz-w;edenBeam(alb,n,v,normalize(q),_EdenLampCol[i].rgb*edenLampFall(q),ao,k,rim,rimAt,aoK,dir);}
    ind=(edenHemi(n)*1.5+glim)*edenDim(w)*tint*alb*EPI;
}
#endif
