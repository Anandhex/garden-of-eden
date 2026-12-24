// Written by tools/port.py from the maker's own shader, so the maker and the game draw alike. Change it there.
static float4 vA,vC;static float3 vB;float3 under,mark;float pt;float4 pq,pm,hy;float self;
float h3(float3 p){p=frac(p*.3183099+.1);p*=17.;return frac(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(float3 x){float3 i=floor(x),f=frac(x);f=f*f*(3.-2.*f);return lerp(lerp(lerp(h3(i),h3(i+float3(1,0,0)),f.x),lerp(h3(i+float3(0,1,0)),h3(i+float3(1,1,0)),f.x),f.y),lerp(lerp(h3(i+float3(0,0,1)),h3(i+float3(1,0,1)),f.x),lerp(h3(i+float3(0,1,1)),h3(i+float3(1,1,1)),f.x),f.y),f.z);}
float2 cell(float3 x){float3 i=floor(x),f=frac(x);float a=9.,b=9.;for(int k=-1;k<2;k++)for(int j=-1;j<2;j++)for(int l=-1;l<2;l++){float3 g=float3(l,j,k),r=g+float3(h3(i+g),h3(i+g+31.),h3(i+g+67.))*.8+.1-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(float2(a,b));}
float ed(float d,float w){float a=fwidth(d)*.8+w;return smoothstep(-a,a,d);}
float3 coatC(float3 c,float tone,int R){
 float w=n3(vB*9./max(pm.z,.05)*.6+pq.z)-.5,hd=vC.y,s=pq.x*(hd>.5?1.6:1.);float3 q=vB/max(.35,pow(max(pm.z,0.),.6)*1.0);
 float bel=vA.w+w*.10;float bl=ed(bel-(1.16-pq.w*.92),.004)*step(.001,pq.w);
 float3 o=c;float m=0.;
 if(pt==1){float t=q.z*17./s+w*3.+(hd>.5?q.x*0.:0.);if(vC.w>.01)t=vC.w*30.;m=ed(sin(t)-(1.05-pq.y*1.5)-smoothstep(.55,.9,vA.w)*2.,.02);if(vC.x>.3)m=ed(sin(q.y*34./s)-(1.05-pq.y*1.4),.02);}
 if(pt==2){float2 e=cell(q*13./s+pq.z);m=ed(pq.y*.72-e.x+(h3(floor(q*13./s+pq.z))-.5)*.12,.01)*(1.-smoothstep(.62,.8,vA.w));}
 if(pt==3){float n=n3(q*3.4/s+pq.z)*.7+n3(q*8./s+pq.z)*.3;m=ed(n-(1.-pq.y)*.92,.004);}
 if(pt==4){float t=(vC.w>.001?vC.w*62.:q.z*20.+q.y*4.)/s+w*2.;m=ed(sin(t)-(1.-pq.y*1.7),.02)*(1.-smoothstep(.70,.85,vA.w));}
 if(pt==5){m=ed((.44+pq.y*.22-vA.w)+w*.35,.006)*(1.-vC.x);}
 if(pt==6){float2 e=cell(q*float3(24.,22.,24.)/s);m=(1.-smoothstep(.02,.10,e.y-e.x))*.55*pq.y*(1.-smoothstep(.70,.9,vA.w));m=max(m,ed((.36-vA.w)*1.+w*.3,.02)*.55*pq.y);float br=smoothstep(.70,.9,vA.w);o=lerp(o,o*(.88+.12*step(.5,frac((vC.w>.001?vC.w*46.:q.z*24.+q.y*14.)))),br);}
 if(pt==7){m=ed(sin((q.y*44.+q.z*10.)/s+w*2.)-(1.-pq.y*1.4),.05)*.85;}
 if(pt==8){m=ed(hd-(1.02-pq.y),.02);}
 if(pt==9){m=ed(max(smoothstep(.45,.6,vA.w)*hd,step(.35,vA.w)*(1.-smoothstep(0.,.9,distance(vB,hy.xyz)/hy.w/2.4)))-(1.-pq.y)*1.2,.03);}
 if(pt==10){float d=distance(vB,hy.xyz)/hy.w;m=ed(.35-abs(d-1.65),.03);}
 if(pt==11){float t=vC.w*46.;float a=abs(frac(t*.5)-.5)*2.;m=ed((.44-vA.w)+(a-.5)*.22-.10+pq.y*.05,.01);if(hd>.6)m=0.;}
 if(pt==12){m=ed(.07*pq.y*2.-abs(vB.x)/pm.z*1.2-vA.w*.2,.01)*step(vA.w,.5);}
 if(pt==13){float x=abs(vB.x-hy.x)/hy.w;m=hd>.5?ed(.20-abs(x-.36)-.02,.02):0.;if(hd>.5){o=lerp(float3(.93,.91,.86),mark,m);return o;}}
 if(pt==14){float y=(vB.y-hy.y)/hy.w,x=abs(vB.x)/hy.w;m=hd>.5?ed(.055-abs(abs(y-.02)-.16+x*.10),.01)*step(.18,x):ed(.02-abs(abs(x*hy.w*8.-.9)-.25)*.12,.004)*step(vC.x,.1)*step(.5,1.);}
 if(pt==15){float2 e=cell(q*6.5/s+pq.z);m=(1.-smoothstep(.0,.05,e.y-e.x))*.8*pq.y+.45*ed(.40-vA.w+w*.8,.03)*pq.y;}
 if(pt==16){m=ed(vC.x-.30+sin(vB.x*90.+vB.z*70.+w*9.)*.10,.01)*.95;o*=1.-.12*step(.6,sin(vB.x*140.+w*20.))*m;}
 o=lerp(o,under,bl);if(R==0)o=lerp(o,mark,m*(pt==5||pt==3||pt==8||pt==10||pt==13||pt==14||pt==9?1.:(1.-bl*.6)));
 o=lerp(o,mark,ed(vC.x-(1.-pm.x*.75)+w*.10,.01)*step(.01,pm.x));
 if(hd>.5&&pm.y>0.)o=lerp(o,mark,ed(vC.z*.45+(vB.z-hy.z)/hy.w*.55-(1.35-pm.y*1.35)+w*.2,.02));
 return o*(1.+w*.07);}
