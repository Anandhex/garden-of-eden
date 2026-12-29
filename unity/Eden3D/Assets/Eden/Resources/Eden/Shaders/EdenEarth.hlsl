// What the land is made of, for the ground, the rocks on it and the grass in it, so that they meet without a seam.
#ifndef EDEN_EARTH
#define EDEN_EARTH
TEXTURE2D(_GA);TEXTURE2D(_EA);TEXTURE2D(_RA);TEXTURE2D(_RN);
float4 _EdenLand; // snow, dry, how bare its stones are of moss
float4 _EdenGrassTint,_EdenSoilTint,_EdenRockTint; // what this kind of land does to each colour, as a distance from 1
// a shader that never looks at the grass picture says which other picture lends its sampler, as Unity drops the unused one
#ifndef EDEN_TILE
#define EDEN_TILE sampler_GA
#endif
SAMPLER(EDEN_TILE);
#define TAP(t,u) SAMPLE_TEXTURE2D(t,EDEN_TILE,u).rgb
#define TAPB(t,u,b) SAMPLE_TEXTURE2D_BIAS(t,EDEN_TILE,u,b).rgb
#define TWO(t,u) lerp(lerp(TAP(t,u),TAPB(t,u,2.4),.62),TAPB(t,(u)*.231+.37,1.5),.38)
#define NOISE(u) SAMPLE_TEXTURE2D_LOD(_EdenNoise,sampler_EdenNoise,u,0.)
// the colour of grass at a place: meadows go from deep green to straw, over tens of metres
float3 edenGrass(float2 u){float a=NOISE(u*.011).r,b=NOISE(u*.047+.31).r,c=NOISE(u*.19+.7).g;
    float3 g=lerp(float3(.052,.082,.020),float3(.105,.128,.038),smoothstep(.30,.72,a*.65+b*.35));g=lerp(g,float3(.210,.180,.085),smoothstep(.56,.80,b*.6+c*.4)*.65);
    g=lerp(g,float3(.260,.215,.105),_EdenLand.y*.7);return g*(.80+.42*c)*(1.+_EdenGrassTint.rgb);}
#define TAPG(t,u,x,y) SAMPLE_TEXTURE2D_GRAD(t,EDEN_TILE,u,x,y).rgb
float3 edenThree(TEXTURE2D(t),float3 w,float3 b,float s,float3 x,float3 y){return TAPG(t,w.zy*s,x.zy*s,y.zy*s)*b.x+TAPG(t,w.xz*s,x.xz*s,y.xz*s)*b.y+TAPG(t,w.xy*s,x.xy*s,y.xy*s)*b.z;}
float3 edenWeights(float3 n){float3 b=pow(abs(n),5.);return b/(b.x+b.y+b.z);}
// rock: beds of slightly different stone, cracks from the picture, two sizes of grain
// x, y: how w changes from pixel to pixel, so that this may stand inside a branch
float3 edenRockBy(float3 w,float3 n,float3 x,float3 y,out float3 bent){float3 b=edenWeights(n);float big=edenThree(_RA,w,b,.115,x,y).r,fine=edenThree(_RA,w,b,.41,x,y).r;
    float bed=NOISE(float2(w.y*.043+w.x*.0035,w.z*.0045+w.y*.011)).r,broad=NOISE(w.xz*.0043+.2).r;
    float3 c=lerp(float3(.365,.325,.285),float3(.585,.510,.415),smoothstep(.32,.68,bed*.7+broad*.3));c=lerp(c,float3(.47,.37,.29),smoothstep(.62,.78,bed)*.5);
    c*=(.30+.62*big+.46*fine)*(1.+_EdenRockTint.rgb);
    float3 t=(edenThree(_RN,w,b,.115,x,y)*2.-1.)*.9+(edenThree(_RN,w,b,.41,x,y)*2.-1.)*.7;
    bent=normalize(n+float3(t.x*b.z+t.y*b.y*.0,t.y*(b.x+b.z),t.x*b.x)*.62+float3(t.x,0.,t.y)*b.y*.62);return c;}
float3 edenRock(float3 w,float3 n,out float3 bent){return edenRockBy(w,n,ddx(w),ddy(w),bent);}
float3 edenSnow(float3 c,float3 n,float nz){return lerp(c,(float3).82,_EdenLand.x*smoothstep(.1,.5,n.y-.35+nz));}
#endif
