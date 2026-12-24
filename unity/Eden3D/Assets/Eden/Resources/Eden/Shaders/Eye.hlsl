// Written by tools/port.py from the maker's own shader, so the maker and the game draw alike. Change it there.
float3 eyeC,eyeW,glowC;float4 ey,el,lk;
float3 eyeColour(float3 vL,float3 vNN,float3 ink){float3 alb;
float2 p=vL.xy-float2(lk.x,lk.y)*.18;float r=length(p),aa=fwidth(r)*1.2+.004,ir=.34+.50*ey.y;
float3 c=eyeW;if(ey.y<.75&&ey.z<.01)c=float3(.95,.93,.90);
float g=smoothstep(-ir,ir,-p.y);float3 I=lerp(eyeC*.42,eyeC*1.25+.05,g);I=lerp(I,I*.30,smoothstep(ir*.80,ir*.94,r));
float pu=ey.x,pr;if(pu>=0.){pr=length(p*float2(1./max(pu,.02),1./max(.62,pu)));}else pr=length(p*float2(1./.62,1./max(-pu*.6,.05)));
I=lerp(I,float3(.05,.03,.05),(1.-smoothstep(ir*.66-aa*2.,ir*.66+aa*2.,pr))*step(.001,abs(pu)));
I=lerp(I,glowC*1.35,ey.z*(1.-.55*smoothstep(0.,ir,r))*.75);
c=lerp(I,c,smoothstep(ir-aa,ir+aa,r));if(ey.y<.7&&ey.z>.5)c+=glowC*.35*exp(-r*r*6.);
c=lerp(c,((float3)(1.)),(1.-smoothstep(.115-aa,.115+aa,length(vL.xy-float2(.20*sign(vL.x)*0.+.17,.30))))*(1.-ey.z*.6));c=lerp(c,((float3)(1.)),.6*(1.-smoothstep(.055-aa,.055+aa,length(vL.xy-float2(-.20,-.24)))));
float lid=lerp(.80,-.55,max(el.x,el.z))+el.y*vL.x*.42*(1.-el.z)-.12*vL.x*vL.x*3.,d=vL.y-lid,lo=-.80+el.z*.15+.5*vL.x*vL.x*.3;
float3 sk=pal[0]*(.72+.28*smoothstep(-.2,.9,vNN.y));c=lerp(c,c*.62,smoothstep(lid-.22,lid,vL.y));c=lerp(c,float3(.09,.05,.07),smoothstep(-.09-aa,-.09+aa,d));c=lerp(c,sk,smoothstep(.055-aa,.055+aa,d));c=lerp(c,float3(.12,.07,.08),smoothstep(lo+aa,lo-aa,vL.y));
alb=c*lerp(ink,((float3)(1.)),ey.z*.8);return alb;}
