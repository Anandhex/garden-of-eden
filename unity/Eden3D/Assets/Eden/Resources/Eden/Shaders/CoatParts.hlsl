// Written by tools/port.py from the maker's own shader, so the maker and the game draw alike. Change it there.
void coatColour(int vR,inout float3 alb,inout float gAo,inout float3 gTint,inout float gGlow){gAo=vA.z;float tone=vA.y;float3 c0=pal[vR];
if(vR==0||vR==11&&pt==7)c0=coatC(c0,tone,vR==11?0:vR);
if(vC.z>.99){float ac=frac(vC.z),id=floor(vC.z),fw=fwidth(vC.z)+1e-4,near=1.-smoothstep(.12,.40,fw),e=min(ac-.04,.96-ac),Ln=0.;for(int i=0;i<2;i++){float c=.22+.56*h3(float3(id,float(i),1.)),w=.02+.03*h3(float3(id,float(i),4.));Ln=max(Ln,1.-smoothstep(w,w+fw*1.2,abs(ac-c)));}
 if(vR==4){float g=vC.w+(h3(float3(id,2.,2.))-.5)*.16-abs(ac-.5)*.12;c0=lerp(coatC(pal[0],1.,1),c0,smoothstep(.04,.62,g));}
 c0*=1.-near*(.15*Ln+.26*(1.-smoothstep(.01,.06+fw,e)));}
alb=c0*lerp(.62,1.,smoothstep(.55,1.,tone));if(tone>1.)alb*=tone;
gTint=vR==0||vR==10||vR==12?float3(1.10,.92,.94):float3(.88,.86,1.12);if(vR==8){gGlow=1.;alb*=.35;}if(self>.5&&vR==0)gGlow=.8;}
