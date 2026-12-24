// Everything that throws a shadow does it the same way.
#ifndef EDEN_SHADOW
#define EDEN_SHADOW
#ifndef EDEN_SHIM
float3 _LightDirection;
float4 edenShadowClip(float3 w,float3 n){float4 p=TransformWorldToHClip(ApplyShadowBias(w,n,_LightDirection));
#if UNITY_REVERSED_Z
    p.z=min(p.z,UNITY_NEAR_CLIP_VALUE);
#else
    p.z=max(p.z,UNITY_NEAR_CLIP_VALUE);
#endif
    return p;}
#endif
#endif
