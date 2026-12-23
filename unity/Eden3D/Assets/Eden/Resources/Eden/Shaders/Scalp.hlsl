// Written by tools/port.py from the maker's own shader, so the maker and the game draw alike. Change it there.
static float3 vH;static float vU;float4 hL,hM;
static const float2 HL[17]={float2(0.0000,0.0790),float2(0.3000,0.0810),float2(0.6000,0.0760),float2(0.8000,0.0610),float2(0.9500,0.0380),float2(1.0800,0.0140),float2(1.1700,-0.0120),float2(1.2500,-0.0270),float2(1.3400,-0.0180),float2(1.4100,0.0120),float2(1.5000,0.0270),float2(1.6800,0.0270),float2(1.8200,0.0100),float2(1.9300,-0.0220),float2(2.0600,-0.0450),float2(2.4500,-0.0600),float2(3.1416,-0.0660)};
float hq(float n){return frac(sin(n*127.1+hM.z)*43758.5453);}
float hl(float a){float y=HL[0].y;for(int i=0;i<16;i++)if(a>=HL[i].x)y=lerp(HL[i].y,HL[i+1].y,smoothstep(0.,1.,clamp((a-HL[i].x)/(HL[i+1].x-HL[i].x),0.,1.)));return y+hL.x*.012*smoothstep(1.1,.7,a)+hL.y*.016*exp(-sq((a-.62)/.20))-hL.z*.011*exp(-sq(a/.13));}
float spk(float q){float i=floor(q),f=frac(q);return (1.-abs(f*2.-1.))*(.35+.65*hq(i));}
float2 scalp(){if(hL.w<=0.||vH.y<-.5)return ((float2)(0.));float a=atan2(abs(vH.x),vH.z+.010),r=length(float2(vH.x,vH.z+.010)),l=hl(a),k=clamp((hl(a+.02)-hl(a-.02))/.04/max(r,.02),-2.2,2.2),d=(vH.y-l)/sqrt(1.+k*k),q=(vH.x<0.?-a:a)*26.+vH.y*k*90.;float fw=fwidth(d)+.0004,sp=1./(1.+k*k*.35);
 float e=d+(.0080*spk(q)+.0034*spk(q*2.3+9.)-.0040)*sp,m=smoothstep(-fw,fw+.0012,e);
 float2 eq=(vH.yz+float2(.005,.007))/float2(.0255,.0175);float ear=step(dot(eq,eq),1.)*step(.071,abs(vH.x));m*=1.-ear;
 if(hM.x>.5)m*=1.-smoothstep(.018,.036,vH.y+.010*spk(q*1.3)-.005);
 float sh=(1.-m)*smoothstep(-.014,-.001,d)*step(l-.02,vH.y)*(1.-ear)*(hM.x>.5?.3:1.);
 float b=0.;if(hM.y>0.&&vH.z>-.03){float x=abs(vH.x),y=vH.y,s=.0030*spk(vH.x*420.)+.002*spk(vH.x*1130.+3.);
  b=smoothstep(-.001,.0018,.0036-abs(y+.0480+.16*x*x*40.)+s*.6-smoothstep(.020,.028,x)*.01);
  if(hM.y>.4)b=max(b,smoothstep(-.001,.002,min(-.0665-y,.020-x)+s)*step(-.098,y));
  if(hM.y>.8){float t=lerp(-.0690,.004,smoothstep(.10,1.18,a)),lo=lerp(-.106,-.046,smoothstep(.30,1.15,a));if(x<.030)t=min(t,lerp(-.0690,-.0560,smoothstep(.011,.022,x)));b=max(b,smoothstep(-.0015,.0025,t-y+s)*smoothstep(-.004,.003,y-lo+s)*smoothstep(1.32,1.22,a));}
  sh=max(sh,0.);}
 return float2(max(m*hL.w,b*.86),sh);}
