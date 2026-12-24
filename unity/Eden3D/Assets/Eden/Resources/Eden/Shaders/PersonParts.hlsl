// Written by tools/port.py from the maker's own shader, so the maker and the game draw alike. Change it there.
// what each part of a person is coloured
void personColour(int vR,float3 vColor,inout float3 alb,inout float gAo,inout float3 gTint){gAo=vColor.r;alb=pal[vR]*vColor.g;gTint=vR==0?float3(1.22,.90,.86):vR==4?float3(.98,.86,1.02):float3(.86,.84,1.12);
if(vR==0){float2 s=scalp();if(s.x+s.y>0.){float k=.84+.05*spk(vH.x*300.+vH.z*140.);alb*=lerp(((float3)(1.)),float3(.90,.76,.74),s.y*.75);alb=lerp(alb,pal[4]*k,s.x);gTint=lerp(gTint,float3(.98,.86,1.02),s.x);gAo=lerp(gAo,max(gAo,.5),s.x);}}
if(vR==4){float ac=frac(vU),id=floor(vU),fw=fwidth(vU)+1e-4,near=1.-smoothstep(.10,.34,fw),e=min(ac-.03,.97-ac),L=0.;for(int i=0;i<3;i++){float c=.18+.64*hq(id*3.+float(i)),w=.012+.022*hq(id+float(i)*7.);L=max(L,(1.-smoothstep(w,w+fw*1.2,abs(ac-c)))*(.45+.55*hq(id*5.+float(i))));}
 alb*=1.-near*(.17*L+.34*(1.-smoothstep(.015,.055+fw,e)));}}
// the shine across the hair and on metal
void personShine(int vR,float3 vColor,float3 vN,inout float3 dir,inout float3 ind){if(vR==4){float ac=frac(vU),id=floor(vU),h=vColor.b+(hq(id*1.7)-.5)*.16+(abs(frac(ac*2.+hq(id))-.5)-.25)*.16,b=smoothstep(.10,.055,abs(h-.66))*smoothstep(.25,.6,vColor.r);dir*=1.+b*.72;ind*=1.+b*.30;}
if(vR==7){float b=smoothstep(.42,.46,abs(frac(vN.y*1.3+vN.x*.5+.3)-.5)+.12);dir*=1.+b*1.1;}}
