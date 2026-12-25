// Drawn creatures: two tones of light, coloured shade, an ink line, and coats painted in the shader so colours and markings change at once.
import*as T from'three';import{S,LIGHT,BUMP,INKW}from'./style.js';
const PARS=`float gAo=1.,gGlow=0.;vec3 gTint=vec3(1.);
varying vec3 vViewPosition;struct ToonMaterial{vec3 diffuseColor;};
void RE_Direct_Toon(const in IncidentLight L,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in ToonMaterial m,inout ReflectedLight o){
 float d=dot(N,L.direction)-(1.-gAo)*.50;float s=smoothstep(-.02,.05,d);o.directDiffuse+=s*L.color*.55*BRDF_Lambert(m.diffuseColor);
 float f=1.-max(dot(N,V),0.);o.directDiffuse+=smoothstep(.68,.76,f)*smoothstep(-.1,.4,d)*L.color*.20*BRDF_Lambert(m.diffuseColor+.06);
 float h=pow(max(dot(N,normalize(L.direction+V)),0.),46.);o.directSpecular+=smoothstep(.45,.55,h)*sheen*sheen*L.color*.09*(m.diffuseColor+.25);}
void RE_IndirectDiffuse_Toon(const in vec3 I,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in ToonMaterial m,inout ReflectedLight o){o.indirectDiffuse+=(I*1.5)*gTint*BRDF_Lambert(m.diffuseColor);}
#define RE_Direct RE_Direct_Toon
#define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
`;
const PARS2=S?'float gAo=1.,gGlow=0.;vec3 gTint=vec3(1.);varying vec3 vViewPosition;'+LIGHT('1.')+(S?`float furH(vec3 b,vec4 A,vec4 C,int R,int pt,float L,out float br){vec3 q=b/max(.35,pow(L,.6));float leg=C.x;vec3 f=mix(vec3(46.,15.,11.),vec3(46.,10.,40.),smoothstep(.05,.3,leg));float a=bn(q*f),c=bn(q*f*2.1+5.);br=a*.62+c*.38;return R==0?(a*.0045+c*.0022):0.;}`:''):PARS;
const NOISE=`float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec2 cell(vec3 x){vec3 i=floor(x),f=fract(x);float a=9.,b=9.;for(int k=-1;k<2;k++)for(int j=-1;j<2;j++)for(int l=-1;l<2;l++){vec3 g=vec3(l,j,k),r=g+vec3(h3(i+g),h3(i+g+31.),h3(i+g+67.))*.8+.1-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(vec2(a,b));}`;
export const PATS=['plain','stripes','spots','patches','bands','saddle','scales','bars','hood','bib','collar','zigzag','line','badger','paint','cracks','bark'];
export const PALKEYS=['coat','cloth','cloth2','leather','hair','hard','dark','iv','glow','wingC','inner','feather','skin'];
const col=c=>new T.Color(c);
export function uniforms(){return{pal:{value:PALKEYS.map(()=>new T.Color())},under:{value:new T.Color()},mark:{value:new T.Color()},skinC:{value:new T.Color()},pt:{value:0},pq:{value:new T.Vector4()},pm:{value:new T.Vector4()},sheen:{value:0},self:{value:0},eyeC:{value:new T.Color()},eyeW:{value:new T.Color()},glowC:{value:new T.Color()},ey:{value:new T.Vector4()},el:{value:new T.Vector4()},lk:{value:new T.Vector2()},hy:{value:new T.Vector4()},ink:{value:new T.Color(1,1,1)}}}
export function paint(u,g,res){PALKEYS.forEach((k,i)=>u.pal.value[i].set(g[k]||g.coat));u.under.value.set(g.under);u.mark.value.set(g.mark);u.pt.value=Math.max(0,PATS.indexOf(g.pat));const L=res?res.y0:1;u.pq.value.set(g.patS,g.patA,(g.seed*7.31)%50,g.under_);u.pm.value.set(g.sock,g.mask,L,res?.plan==='serpent'||res?.plan==='fish'?1:0);u.sheen.value=g.sheen;u.self.value=g.self||0;u.eyeC.value.set(g.eyeC);u.eyeW.value.set(g.eyeW);u.glowC.value.set(g.glow);u.ey.value.set(g.pupil,g.iris,g.lum,0);u.el.value.set(g.lid,g.slant,0,0);if(res?.head)u.hy.value.set(...res.head.at,res.head.hs)}
const VC=`attribute vec4 aA,aC;varying vec4 vA,vC;varying vec3 vB;flat varying int vR;`,VB=`vA=aA;vC=aC;vB=position;vR=int(aA.x+.5);`;
const PATTERN=`
uniform vec3 pal[13],under,mark;uniform int pt;uniform vec4 pq,pm,hy;uniform float self;
float ed(float d,float w){float a=fwidth(d)*.8+w;return smoothstep(-a,a,d);}
vec3 coatC(vec3 c,float tone,int R){
 float w=n3(vB*9./max(pm.z,.05)*.6+pq.z)-.5,hd=vC.y,s=pq.x*(hd>.5?1.6:1.);vec3 q=vB/max(.35,pow(pm.z,.6)*1.0);
 float bel=vA.w+w*.10;float bl=ed(bel-(1.16-pq.w*.92),.004)*step(.001,pq.w);
 vec3 o=c;float m=0.;
 if(pt==1){float t=q.z*17./s+w*3.+(hd>.5?q.x*0.:0.);if(vC.w>.01)t=vC.w*30.;m=ed(sin(t)-(1.05-pq.y*1.5)-smoothstep(.55,.9,vA.w)*2.,.02);if(vC.x>.3)m=ed(sin(q.y*34./s)-(1.05-pq.y*1.4),.02);}
 if(pt==2){vec2 e=cell(q*13./s+pq.z);m=ed(pq.y*.72-e.x+(h3(floor(q*13./s+pq.z))-.5)*.12,.01)*(1.-smoothstep(.62,.8,vA.w));}
 if(pt==3){float n=n3(q*3.4/s+pq.z)*.7+n3(q*8./s+pq.z)*.3;m=ed(n-(1.-pq.y)*.92,.004);}
 if(pt==4){float t=(vC.w>.001?vC.w*62.:q.z*20.+q.y*4.)/s+w*2.;m=ed(sin(t)-(1.-pq.y*1.7),.02)*(1.-smoothstep(.70,.85,vA.w));}
 if(pt==5){m=ed((.44+pq.y*.22-vA.w)+w*.35,.006)*(1.-vC.x);}
 if(pt==6){vec2 e=cell(q*vec3(24.,22.,24.)/s);m=(1.-smoothstep(.02,.10,e.y-e.x))*.55*pq.y*(1.-smoothstep(.70,.9,vA.w));m=max(m,ed((.36-vA.w)*1.+w*.3,.02)*.55*pq.y);float br=smoothstep(.70,.9,vA.w);o=mix(o,o*(.88+.12*step(.5,fract((vC.w>.001?vC.w*46.:q.z*24.+q.y*14.)))),br);}
 if(pt==7){m=ed(sin((q.y*44.+q.z*10.)/s+w*2.)-(1.-pq.y*1.4),.05)*.85;}
 if(pt==8){m=ed(hd-(1.02-pq.y),.02);}
 if(pt==9){m=ed(max(smoothstep(.45,.6,vA.w)*hd,step(.35,vA.w)*(1.-smoothstep(0.,.9,distance(vB,hy.xyz)/hy.w/2.4)))-(1.-pq.y)*1.2,.03);}
 if(pt==10){float d=distance(vB,hy.xyz)/hy.w;m=ed(.35-abs(d-1.65),.03);}
 if(pt==11){float t=vC.w*46.;float a=abs(fract(t*.5)-.5)*2.;m=ed((.44-vA.w)+(a-.5)*.22-.10+pq.y*.05,.01);if(hd>.6)m=0.;}
 if(pt==12){m=ed(.07*pq.y*2.-abs(vB.x)/pm.z*1.2-vA.w*.2,.01)*step(vA.w,.5);}
 if(pt==13){float x=abs(vB.x-hy.x)/hy.w;m=hd>.5?ed(.20-abs(x-.36)-.02,.02):0.;if(hd>.5){o=mix(vec3(.93,.91,.86),mark,m);return o;}}
 if(pt==14){float y=(vB.y-hy.y)/hy.w,x=abs(vB.x)/hy.w;m=hd>.5?ed(.055-abs(abs(y-.02)-.16+x*.10),.01)*step(.18,x):ed(.02-abs(abs(x*hy.w*8.-.9)-.25)*.12,.004)*step(vC.x,.1)*step(.5,1.);}
 if(pt==15){vec2 e=cell(q*6.5/s+pq.z);m=(1.-smoothstep(.0,.05,e.y-e.x))*.8*pq.y+.45*ed(.40-vA.w+w*.8,.03)*pq.y;}
 if(pt==16){m=ed(vC.x-.30+sin(vB.x*90.+vB.z*70.+w*9.)*.10,.01)*.95;o*=1.-.12*step(.6,sin(vB.x*140.+w*20.))*m;}
 o=mix(o,under,bl);if(R==0)o=mix(o,mark,m*(pt==5||pt==3||pt==8||pt==10||pt==13||pt==14||pt==9?1.:(1.-bl*.6)));
 o=mix(o,mark,ed(vC.x-(1.-pm.x*.75)+w*.10,.01)*step(.01,pm.x));
 if(hd>.5&&pm.y>0.)o=mix(o,mark,ed(vC.z*.45+(vB.z-hy.z)/hy.w*.55-(1.35-pm.y*1.35)+w*.2,.02));
 return o*(1.+w*.07);}
`;
const col_=`gAo=vA.z;float tone=vA.y;vec3 c0=pal[vR];
if(vR==0||vR==11&&pt==7)c0=coatC(c0,tone,vR==11?0:vR);
if(vC.z>.99){float ac=fract(vC.z),id=floor(vC.z),fw=fwidth(vC.z)+1e-4,near=1.-smoothstep(.12,.40,fw),e=min(ac-.04,.96-ac),Ln=0.;for(int i=0;i<2;i++){float c=.22+.56*h3(vec3(id,float(i),1.)),w=.02+.03*h3(vec3(id,float(i),4.));Ln=max(Ln,1.-smoothstep(w,w+fw*1.2,abs(ac-c)));}
 if(vR==4){float g=vC.w+(h3(vec3(id,2.,2.))-.5)*.16-abs(ac-.5)*.12;c0=mix(coatC(pal[0],1.,1),c0,smoothstep(.04,.62,g));}
 c0*=1.-near*(.15*Ln+.26*(1.-smoothstep(.01,.06+fw,e)));}
diffuseColor.rgb=c0*mix(.62,1.,smoothstep(.55,1.,tone));if(tone>1.)diffuseColor.rgb*=tone;
gTint=vR==0||vR==10||vR==12?vec3(1.10,.92,.94):vec3(.88,.86,1.12);if(vR==8){gGlow=1.;diffuseColor.rgb*=.35;}if(self>.5&&vR==0)gGlow=.8;`;
export function coat(u,side){const o=new T.MeshToonMaterial();o.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+VC).replace('#include <begin_vertex>','#include <begin_vertex>\n'+VB);
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',S?BUMP:'#include <normal_fragment_maps>').replace('#include <common>','#include <common>\nvarying vec4 vA,vC;varying vec3 vB;flat varying int vR;uniform float sheen;\n'+NOISE+PATTERN).replace('#include <lights_toon_pars_fragment>',PARS2).replace('#include <map_fragment>',col_+(S?`{float br;gH=furH(vB,vA,vC,vR,pt,pm.z,br);bool sc=pt==6;if(vR==0&&sc){vec2 e=cell(vB/max(.35,pow(pm.z,.6))*vec3(24.,22.,24.)/pq.x);gH=.006*smoothstep(0.,.22,e.y-e.x);br=.35+.5*smoothstep(0.,.25,e.y-e.x);}gBr=br;gFur=vR==0?(sc?.25:.42):.10;gSh=sheen*sheen+(sc?.7:0.);if(vR==0){diffuseColor.rgb*=mix(.80,1.16,br);diffuseColor.rgb*=mix(vec3(.90,.88,.98),vec3(1.06,1.02,.96),smoothstep(.75,.2,vA.w));}if(vR==1||vR==2||vR==3){gH=.010*bn(vB*vec3(26.,7.,26.))+.004*bn(vB*50.);diffuseColor.rgb*=.86+.28*bn(vB*9.);}}`:''))
   .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;','vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular;if(gGlow>0.){float f=max(dot(normalize(vViewPosition),normal),0.);outgoingLight=mix(outgoingLight,pal[8]*(.75+.75*f*f)*max(vA.y,.8),gGlow);}')};o.customProgramCacheKey=()=>'coat';return o}
export function ink(u){const m=new T.MeshBasicMaterial({side:T.BackSide});m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aA,aC;flat varying int vR;varying float vL;').replace('#include <begin_vertex>','#include <begin_vertex>\nvR=int(aA.x+.5);vL=aC.z>.99?1.:0.;\n#ifndef USE_NORMALX\n{float z=-(modelViewMatrix*vec4(position,1.)).z;float k=length(modelMatrix[0].xyz);transformed+=normalize(normal)*clamp(.0010+.00080*z,.0008,.02)/k*(1.-.45*vL)*'+INKW.toFixed(2)+';}\n#endif');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nflat varying int vR;varying float vL;uniform vec3 pal[13];uniform vec3 ink;').replace('#include <map_fragment>','{vec3 p=pal[vR];diffuseColor.rgb=p*mix(vec3(.24,.17,.20),vec3(.46,.38,.40),vL)*ink;if(vR==8)diffuseColor.rgb=p*.6;}')};m.customProgramCacheKey=()=>'cink';return m}
export function eye(u){const o=new T.MeshBasicMaterial();o.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 loc;varying vec3 vL,vNN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvL=loc;vNN=normalize((modelMatrix*vec4(normal,0.)).xyz);');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vL,vNN;uniform vec3 eyeC,eyeW,glowC,pal[13],ink;uniform vec4 ey,el;uniform vec2 lk;').replace('#include <map_fragment>',`
vec2 p=vL.xy-vec2(lk.x*(gl_FrontFacing?1.:1.),lk.y)*.18;float r=length(p),aa=fwidth(r)*1.2+.004,ir=.34+.50*ey.y;
vec3 c=eyeW;if(ey.y<.75&&ey.z<.01)c=vec3(.95,.93,.90);
float g=smoothstep(-ir,ir,-p.y);vec3 I=mix(eyeC*.42,eyeC*1.25+.05,g);I=mix(I,I*.30,smoothstep(ir*.80,ir*.94,r));
float pu=ey.x,pr;if(pu>=0.){pr=length(p*vec2(1./max(pu,.02),1./max(.62,pu)));}else pr=length(p*vec2(1./.62,1./max(-pu*.6,.05)));
I=mix(I,vec3(.05,.03,.05),(1.-smoothstep(ir*.66-aa*2.,ir*.66+aa*2.,pr))*step(.001,abs(pu)));
I=mix(I,glowC*1.35,ey.z*(1.-.55*smoothstep(0.,ir,r))*.75);
c=mix(I,c,smoothstep(ir-aa,ir+aa,r));if(ey.y<.7&&ey.z>.5)c+=glowC*.35*exp(-r*r*6.);
c=mix(c,vec3(1.),(1.-smoothstep(.115-aa,.115+aa,length(vL.xy-vec2(.20*sign(vL.x)*0.+.17,.30))))*(1.-ey.z*.6));c=mix(c,vec3(1.),.6*(1.-smoothstep(.055-aa,.055+aa,length(vL.xy-vec2(-.20,-.24)))));
float lid=mix(.80,-.55,max(el.x,el.z))+el.y*vL.x*.42*(1.-el.z)-.12*vL.x*vL.x*3.,d=vL.y-lid,lo=-.80+el.z*.15+.5*vL.x*vL.x*.3;
vec3 sk=pal[0]*(.72+.28*smoothstep(-.2,.9,vNN.y));c=mix(c,c*.62,smoothstep(lid-.22,lid,vL.y));c=mix(c,vec3(.09,.05,.07),smoothstep(-.09-aa,-.09+aa,d));c=mix(c,sk,smoothstep(.055-aa,.055+aa,d));c=mix(c,vec3(.12,.07,.08),smoothstep(lo+aa,lo-aa,vL.y));
diffuseColor.rgb=c*mix(ink,vec3(1.),ey.z*.8);`)};o.customProgramCacheKey=()=>'ceye';return o}
