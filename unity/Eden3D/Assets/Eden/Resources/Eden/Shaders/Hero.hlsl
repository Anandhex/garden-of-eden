// People with painted pictures: colour and pressed shade in one, bumps, metal and roughness in the other. Light and shadow come from EdenCore, like the rest of the world.
#ifndef EDEN_HERO
#define EDEN_HERO
#include "EdenCore.hlsl"
TEXTURE2D(_Col);SAMPLER(sampler_Col);TEXTURE2D(_Nm);SAMPLER(sampler_Nm);TEXTURE2D(_Young); // the same face without the lines and half-moons that age it: how much lighter, and in a how much of the painted shade goes
TEXTURE2D(_Grain);SAMPLER(sampler_Grain);
CBUFFER_START(UnityPerMaterial)
float4 _Dye;  // rgb: the colour of their cloth, a: how much of it shows
float4 _Hair,_Skin; // the same for hair and beard; what to multiply the skin by
float4 _Base; // how light the painted cloth, hair and eyes are
float4 lv;    // blink, mouth open, smile, look
float4 _HeadX,_HeadY,_HeadZ; // how the head has turned from its rest, in the world
float _Strands,_Coarse;
float _Ball; // half of one over the eyeball's radius, for a lid that slides round it; 0 for one that does not
float _Lid; // how far the lids hang when the eyes are open
float4 _Eye; // the colour of their eyes, a: 1 if it is not the painted one
float4 _Mole0,_Mole1,_Mole2; // moles of their own: where on the picture, how large there, how dark
float _Worn; // how much deeper the painted lines and bumps of the skin are than painted; below 0 smoother, as the young have it
float _HasYoung;
CBUFFER_END
float heroMole(float2 u,float4 m){float2 d=(u-m.xy)/max(m.z,1e-6);return m.w*exp(-pow(dot(d,d),.8));}
// uv.z says what a point is: 0 skin (up to .4 more between the lips), 1 cloth, 2 hair, 3 beard, 4 eye (up to 4.3 with a light in it), 5 brow, and 5.3 lash, 6 the hide of an animal: fur, feathers or bare skin by how rough it is, never woven (6.3 where tufts stand on it and keep the light off)
// halfway through a blink the straight way down would cut through the ball, so the lid is lifted off it by as much
float3 heroMove(float3 w,float3 n,float3 blink,float3 open,float3 smile,float3 look){float x=lerp(_Lid,1.,lv.x);float3 d=blink*x+open*lv.y+smile*lv.z+look*lv.w;return w+float3(dot(_HeadX.xyz,d),dot(_HeadY.xyz,d),dot(_HeadZ.xyz,d))+n*(dot(blink,blink)*x*(1.-x)*_Ball*length(_HeadX.xyz));}
// a lid that comes down is smooth: the fold that was over the open eye is gone, from its light and from its picture
static float heroSmooth=0.;
float3 heroShut(float3 n,float3 shut,float k){if(k<1e-4)return n;float3 s=float3(dot(_HeadX.xyz,shut),dot(_HeadY.xyz,shut),dot(_HeadZ.xyz,shut));return normalize(lerp(n,normalize(s),saturate(k)));}
// what a surface of a person is made of, for the light
struct HeroMat{float3 dif,f0;float rough,skin,hair,cloth,ao;};
// Light goes into skin and comes out a little further on, red the furthest: so the edge of shade on it is soft and warm. Hair shines in a band across
// its strands, cloth has a pale bloom where it turns away.
void heroLamp(HeroMat m,float3 n,float3 v,float3 l,float3 c,inout float3 o){
    float d=dot(n,l),nl=saturate(d),nv=saturate(dot(n,v))+1e-3;
    float3 w=m.skin*float3(.21,.12,.08)+m.hair*.22,k=saturate((d+w)/((1.+w)*(1.+w)));
    float3 h=normalize(l+v);float nh=saturate(dot(n,h)),f=pow(1.-saturate(dot(v,h)),5.),a=sq(sq(m.rough));
    float s=min(edenGgx(nh,a)*edenVis(nl,nv,a),20.);
    if(m.skin>.5){float a2=sq(sq(m.rough*1.55));s=s*.45+edenGgx(nh,a2)*edenVis(nl,nv,a2)*.55;} // oil on top of a duller skin
    float3 fr=m.f0+(1.-m.f0)*f;
    float sheen=m.cloth*.05*pow(1.-nh,3.)/(4.*(nl+nv-nl*nv)+.05);
    o+=(m.dif*EPI*k+(fr*s+sheen*(m.dif+.1))*nl)*c;
}
// another colour, keeping the lights and darks that were painted round the middle one
float3 heroTint(float3 c,float4 to,float k,float mid){return lerp(c,to.rgb*min(edenGrey(c)/max(mid,.004),1.6),k);}
float4 heroShade(float3 w,float3 n0,float3 uv){
    float mouth=step(uv.z,.5)*step(.405,uv.z);if(mouth>.5&&uv.z<.435)clip(.04-lv.y); // .42: what closes the lips is gone once they part; .455 the dark behind the teeth, .48 the teeth: here uv is how far to the side and how near the tip
    float4 c=SAMPLE_TEXTURE2D(_Col,sampler_Col,uv.xy),t=SAMPLE_TEXTURE2D(_Nm,sampler_Nm,uv.xy);
    int part=(int)(uv.z+.5);if(part==0&&_HasYoung>.5&&_Worn<0.){float4 yg=SAMPLE_TEXTURE2D(_Young,sampler_Col,uv.xy);float k=smoothstep(0.,.75,-_Worn);c.rgb*=lerp((float3)1.,yg.rgb*2.,k);c.a=lerp(c.a,1.,saturate(yg.a*2.-1.)*k);}
    float skin=part==0?1.:0.,eye=part==4?1.:0.,hair=part==2||part==3?1.:0.,hide=part==6?1.:0.,coat=hide*smoothstep(.66,.76,t.a);
    float3 b=float3(t.xy,0.);float2 q=t.xy*2.-1.;b.z=sqrt(saturate(1.-dot(q,q)))*.5+.5;
    // close by: pores in the skin, threads in the cloth. They fade out before they are too small to see
    // a piece of the picture may be painted larger than its neighbour; dens, how much of the picture a metre takes, in steps of two, keeps pores and threads one size
    float2 ux=ddx(uv.xy),uy=ddy(uv.xy);float mx=length(ddx(w)),my=length(ddy(w)),dens=exp2(floor(log2(max((length(ux)+length(uy))/max(mx+my,1e-7),.05))+.5)),mm=max(mx,my)*1000.; // mm: millimetres to a pixel
    float close=saturate(1.5-mm*.9),fine=saturate(1.6-mm*2.6),weave=0.,pore=0.,down=0.;
    if(part==0)b.xy=.5+(b.xy-.5)*(1.+_Worn);
    [branch] if(close>0.){
        if(part==0){float2 g=uv.xy/dens;float4 p=SAMPLE_TEXTURE2D(_Grain,sampler_Grain,g*38.),p2=SAMPLE_TEXTURE2D(_Grain,sampler_Grain,g*91.+.37);float k=close*step(uv.z,.05);b.xy+=((p.xy-.5)*.42+(p2.xy-.5)*.22)*k;pore=(1.-p.z)*k;down=(p2.a-.5)*k;}
        if(part==1){float2 g=uv.xy/dens*4200.;float over=sin(g.x)*sin(g.y);float wool=smoothstep(.80,.88,t.a),rib=sin((g.x+g.y)*.5); // linen goes over and under, wool runs in slanting ribs
            weave=lerp(abs(sin(g.x*.5+(over>0.?1.57:0.)))*.6+over*.25-.38,rib*.42+sin(g.x-g.y*.5)*.10-.04,wool)*fine*.8*(1.-t.b)*smoothstep(.60,.72,t.a);b.xy+=float2(cos(g.x),cos(g.y))*.05*fine*(1.-t.b)*smoothstep(.60,.72,t.a);}
    }
    // coats, cloaks and hoods for the cold are spun thick and by hand: slanting ribs 3 mm apart that come and go, and show from further off. Fur and hide have none
    [branch] if(_Coarse>.5&&uv.z>1.2&&uv.z<1.5&&t.b<.3){float soft=smoothstep(.72,.80,t.a),seen=saturate(1.8-mm*.85)*soft;float2 g=uv.xy/dens;float4 nz=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,g*7.);float r=(g.x+g.y*1.35)*1380.+(nz.r-.5)*7.,x=(g.x-g.y*.74)*2250.+(nz.g-.5)*7.,rib=sin(r),yarn=sin(x+floor(r/6.2832)*2.1);
        seen*=.35+.9*nz.g;weave+=(rib*.17+yarn*.13*saturate(rib+.4)+(nz.b-.5)*.5)*seen;b.xy+=float2(cos(r)*.042+cos(x)*.020,cos(r)*.042-cos(x)*.016)*seen;weave+=(SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,g*26.).r-.5)*.55*soft*saturate(2.6-mm*.55);}
    if(part==0)b.xy=lerp(b.xy,(float2).5,heroSmooth*.85);
    float3 n=edenBump(normalize(n0),w,uv.xy,b,eye>.5?0.:hair>.5?.35:1.);
    if(part==5)n=normalize(n*.45+normalize(edenEye()-w)*.7+float3(0.,.35,0.)); // hairs too fine to have a light and a dark side
    float3 alb=c.rgb;float metal=t.b*(1.-skin)*(1.-eye),rough=clamp(t.a,.28,.95);
    if(part==1)alb=heroTint(alb,_Dye,_Dye.a*(1.-metal)*step(.2,uv.z-1.),_Base.x); // cloth marked for it is .4 more
    if(hair>.5||(part==5))alb=heroTint(alb,_Hair,_Hair.a,_Base.y);
    if(part==5&&uv.z>5.15)alb=float3(.022,.013,.009); // lashes
    float grown=skin*lerp(t.b,pow(max(t.b,1e-4),.62),_Hair.a);skin-=grown;if(part==0)alb=lerp(alb*lerp((float3)1.,_Skin.rgb,_Skin.a),heroTint(alb,_Hair,_Hair.a,_Base.y)*lerp(.82,.52,smoothstep(.55,.95,grown)),grown); // hair painted on the skin is hair: it takes the colour of the rest, and where it is thick it lies in its own shade
    if(part==0)alb=lerp(alb,float3(.07,.012,.012),saturate(uv.z*2.5)*saturate(lv.y*1.6)); // between the lips
    if(part==0){alb*=1.-pore*float3(.16,.24,.26)+down*.10;rough=clamp(rough+pore*.22+down*.10,.30,.75);}
    if(part==1&&metal<.3){alb*=1.+weave*.55;alb*=.80+.4*SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,uv.xy*3.1).r;rough=t.a<.43?rough:max(rough,.52);}
    if(hair>.5){rough=.7;alb*=.82;}
    if(hide>.5){alb*=lerp((float3)1.,_Skin.rgb,_Skin.a);alb*=1.-.62*saturate((uv.z-6.)/.3);alb*=.84+.32*SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,uv.xy*3.1).r;rough=lerp(max(rough*.92,.30),max(rough,.80)*.98,coat);} // a coat has the oil of the animal on it, bare hide more
    if(part==0)alb*=1.-max(heroMole(uv.xy,_Mole0),max(heroMole(uv.xy,_Mole1),heroMole(uv.xy,_Mole2)))*float3(.45,.62,.66);
    if(mouth>.5&&uv.z>.435){skin=0.;grown=0.;metal=0.;n=normalize(n0);bool tooth=uv.z>.47;alb=tooth?lerp(float3(.50,.36,.25),float3(.64,.56,.43),smoothstep(0.,.5,uv.y))*lerp((float3)1.,float3(.86,.76,.56),saturate(_Worn)):uv.z>.46?lerp(float3(.80,.30,.24),float3(.58,.17,.13),saturate(uv.x)):lerp(float3(.55,.15,.11),float3(.26,.045,.035),saturate(uv.x));rough=tooth?.32:uv.z>.46?.42:.7;c.a=tooth?lerp(.62,.16,saturate(uv.x)):uv.z>.46?.50:lerp(.40,.22,saturate(uv.x));}
    if(eye>.5){float g=edenGrey(alb);alb=lerp(alb,_Eye.rgb*min(g/max(_Base.z,.02),2.2),_Eye.a*(1.-smoothstep(.24,.34,g)));rough=.05;} // the iris is the dark part of the ball; its threads and the ring round it stay as painted
    // dust and mud from the road on boots and hems, and rain on all of it
    float foot=edenFoot(w);float3 no=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,w.xz*.9+w.y*.7).rgb;
    float mud=part==1||hide>.5?saturate((.42-foot)*2.2+no.r*.7-.45)*.55:0.;alb=lerp(alb,float3(.115,.085,.056),mud);rough=lerp(rough,.93,mud);
    float wet=_EdenWet.x*saturate(n.y*.6+.55)*(1.-edenIndoors(w))*(1.-eye);alb*=1.-wet*(part==1?.42:hair+hide>.5?.3:.06);rough=lerp(rough,.30,wet*(part==1?.45:.75));
    float ao=lerp(1.,c.a,eye>.5?.35:hair>.5?.55:skin>.5?.8:.92);
    ao=lerp(ao,1.,heroSmooth*.8);
    float3 v=normalize(edenEye()-w);HeroMat m;
    m.f0=lerp(eye>.5?(float3).030:skin>.5?(float3).028:hair>.5?alb*.07+.006:(float3).035,alb,metal);m.f0=lerp(m.f0,alb*.07+.006,grown);m.dif=alb*(1.-metal);m.rough=rough=lerp(rough,.7,grown);m.skin=max(skin,hide*(1.-coat));m.hair=max(hair+grown,coat*.6);m.cloth=part==1?1.-metal:0.;m.ao=ao;
    float3 o=0.;float cast=lerp(1.,edenShadow(w),eye>.5?.7:1.);
    heroLamp(m,n,v,_EdenSunDir.xyz,_EdenSunCol.rgb*cast*lerp(.45,1.,ao),o);
    // the sun through the thin edge of an ear or a lock of hair
    float back=pow(saturate(dot(-v,_EdenSunDir.xyz)),5.)*cast;o+=_EdenSunCol.rgb*back*EPI*(skin*alb*float3(.55,.12,.06)+hair*alb*.8)*pow(1.-saturate(dot(n,v)),2.);
    [branch] if(_EdenLampCol[0].r>0.)[unroll] for(int i=0;i<4;i++){float3 p=_EdenLampPos[i].xyz-w;heroLamp(m,n,v,normalize(p),_EdenLampCol[i].rgb*edenLampFall(p)*lerp(.5,1.,ao),o);}
    // open sky, and what the walls and the ground round them throw back
    float sky;float3 bounce;edenAround(w,n,sky,bounce);float in_=edenIndoors(w);sky=lerp(sky,_EdenRoomIn.z,in_);bounce*=1.-in_;
    float3 shut=pow(max(ao,.02),lerp((float3)1.,float3(.85,1.02,1.06),skin)*(1.2-.5*alb));
    o+=m.dif*(edenHemi(n)*EPI*sky+bounce)*shut;
    float nv=saturate(dot(n,v))+1e-3,so=saturate(pow(nv+ao,exp2(-12.*rough-1.))-1.+ao);
    o+=edenEnv(m.f0,rough,nv)*(edenMirror(reflect(-v,n),rough)*sky+bounce*.6)*so*lerp(1.,.25,max(hair,grown));
    // the brightest part of the sky, or the lamp of a room, always finds the wet of an eye
    if(eye>.5){float3 g=normalize(v*1.1+normalize(float3(_EdenSunDir.x*.7,.75,_EdenSunDir.z*.7)));o+=smoothstep(.988,.996,dot(n,g))*(edenHemi(float3(0.,1.,0.))*EPI*sky+bounce+_EdenRoomIn.z*.05)*.55;}
    // the eyes of the dead (up to .3 more): a small cold light far back in the socket, brightest in the middle, that shows most in the dark
    if(eye>.5&&uv.z>4.05){float f=saturate(dot(n,v)),k=saturate((uv.z-4.)/.3);o=o*(1.-.75*k)+c.rgb*(.05+.95*f*f*f)*.42*k;}
    return float4(edenFinish(o,w),1.);
}
// a lock of hair on a flat strip. lk: across it, along it, a number of its own. Light glides along the strands: a pale band where it strikes them,
// a warmer and wider one beside it that has been through the hair
float4 heroLock(float3 w,float3 n0,float3 uv,float3 lk){
    // a whole number on top of its own says how dark the tip of a tuft is: 9 to 15 darker, 7 to 1 lighter, 0 neither; 16 more: its strands end cleanly, without a haze
    float tone=floor(lk.z+.0005);lk.z-=tone;float clean=step(15.5,tone);tone-=16.*clean;tone=tone>.5?(tone-8.)/7.:0.;
    // a strip is a row of strands, each with its own beginning, length, thickness and shade. As many as can be told apart from here; a strip too thin for that is one soft lock
    float px1=max(fwidth(lk.x),.0015),N=clamp(exp2(floor(log2(.40/px1))),3.,16.),b=lk.y,far=saturate(px1*5.-.6);
    float a=lk.x*N+.35*sin(lk.z*40.+lk.x*9.+b*3.)*(1.-b*.3),f=frac(a);float2 r=frac(sin(float2(floor(a)+lk.z*91.,floor(a)*1.7+lk.z*37.))*float2(4375.5,2817.3));
    float px=max(px1*N,.02),edge=1.-sq(sq(lk.x*2.-1.)),from=.34*r.y*r.y+.10*(1.-edge),len=(.55+.45*r.x)*lerp(.6,1.,edge),thick=(.36+.14*r.y)*saturate((len-b)*3.2)*saturate((b-from)*7.);
    float al=lerp(saturate((thick-abs(f-.5))/px+.5)*step(.001,thick),saturate(1.5*(1.-b)*edge)*saturate(b*3.)*.8,far);al=lerp(al,smoothstep(.38,.62,al),clean);clip(al-.04);
    float s=lerp(r.y,.5,far);
    float3 alb=heroTint(SAMPLE_TEXTURE2D(_Col,sampler_Col,uv.xy).rgb,_Hair,_Hair.a,_Base.y)*(.80+.36*s)*(.86+.22*b)*(.93+.14*lk.z);
    alb*=tone>0.?1.+.06*min(tone*3.,1.)-.64*tone*smoothstep(0.,.85,b):1.-.72*tone;
    float3 n=normalize(n0),v=normalize(edenEye()-w),U,W;edenLie(n,w,lk.xy,U,W);float3 t=normalize(W+1e-5);if(dot(n,v)<0.)n=normalize(n+v*(.1-dot(n,v)));
    float wet=_EdenWet.x*(1.-edenIndoors(w));alb*=1.-.35*wet;
    float fur=step(5.5,uv.z); // the coat of an animal is duller than a person's hair, and takes the dust of the road like the hide under it
    // pale hairs pass light on to each other, so they are brighter together than one alone
    [branch] if(fur>.5){alb*=lerp((float3)1.,_Skin.rgb,_Skin.a);float3 no=SAMPLE_TEXTURE2D(_EdenNoise,sampler_EdenNoise,w.xz*.9+w.y*.7).rgb;alb=lerp(alb*lerp(1.08,1.20,smoothstep(.10,.34,dot(alb,float3(.3,.6,.1)))),float3(.115,.085,.056),saturate((.42-edenFoot(w))*2.2+no.r*.7-.45)*.55);}
    float3 l=_EdenSunDir.xyz,c=_EdenSunCol.rgb*edenShadow(w),h=normalize(l+v),t1=normalize(t+n*(s*.5-.33)),t2=normalize(t+n*(s*.5-.12));
    float nl=dot(n,l),k=lerp(saturate((nl+.45)/2.1),saturate((nl+.08)/1.08),fur),up=saturate(nl*3.+.3),s1=pow(sqrt(saturate(1.-sq(dot(t1,h)))),lerp(90.,200.,wet))*(1.-.85*fur),s2=pow(sqrt(saturate(1.-sq(dot(t2,h)))),22.)*(1.-.5*fur);
    float3 o=c*(alb*EPI*k+(s1*lerp(alb*.10+.002,.06,wet)+alb*s2*.12)*up);
    float back=pow(saturate(dot(-v,l)),5.);o+=c*alb*back*.35;
    [branch] if(_EdenLampCol[0].r>0.)[unroll] for(int i=0;i<4;i++){float3 p=_EdenLampPos[i].xyz-w,m=normalize(p),e=normalize(m+v);float d=dot(n,m);
        o+=_EdenLampCol[i].rgb*edenLampFall(p)*(alb*EPI*saturate((d+.25)/1.5625)+(pow(sqrt(saturate(1.-sq(dot(t1,e)))),90.)*(alb*.09+.002)+alb*pow(sqrt(saturate(1.-sq(dot(t2,e)))),22.)*.11)*saturate(d*3.+.3));}
    float sky;float3 bounce;edenAround(w,n,sky,bounce);float in_=edenIndoors(w);sky=lerp(sky,_EdenRoomIn.z,in_);bounce*=1.-in_;
    o+=(alb+.012)*(edenHemi(n)*EPI*sky+bounce)*lerp(lerp(.55,.82,fur),1.,b); // fur is lit like the coat under it, or every strip would stand out as a dark dab
    return float4(edenFinish(o,w),al);
}
#endif
