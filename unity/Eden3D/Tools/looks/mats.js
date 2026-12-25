// Drawn people: two tones of light, coloured shade, a shine across the hair and an ink line round the shape.
// The mesh says which part each triangle is (Region); the person says what colour each part is.
import * as T from 'three';import{S,LIGHT,CLOTH,VTX as VT2,BUMP,INKW}from'./style.js';
const lin=c=>new T.Color(c);
const PARS=`uniform float glim;float gAo=1.;vec3 gTint=vec3(1.),gLift=vec3(0.);
varying vec3 vViewPosition;struct ToonMaterial{vec3 diffuseColor;};
void RE_Direct_Toon(const in IncidentLight L,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in ToonMaterial m,inout ReflectedLight o){
 float d=dot(N,L.direction)-(1.-gAo)*.55;float s=smoothstep(-.02,.05,d);o.directDiffuse+=s*L.color*.66*BRDF_Lambert(m.diffuseColor);
 float f=1.-max(dot(N,V),0.);o.directDiffuse+=smoothstep(.66,.74,f)*smoothstep(-.1,.4,d)*L.color*.22*BRDF_Lambert(m.diffuseColor+.06);}
void RE_IndirectDiffuse_Toon(const in vec3 I,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in ToonMaterial m,inout ReflectedLight o){o.indirectDiffuse+=(I*1.5+1.25*glim)*gTint*BRDF_Lambert(m.diffuseColor);}
#define RE_Direct RE_Direct_Toon
#define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
`;
const PARS2=S?'uniform float glim;float gAo=1.;vec3 gTint=vec3(1.),gLift=vec3(0.);varying vec3 vViewPosition;'+LIGHT('glim'):PARS;
const FIN='vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;';
const VTX=s=>{if(S){VT2(s);return}s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 uv1;attribute vec3 hp;varying vec3 vH;varying float vU;flat varying int vR;').replace('#include <begin_vertex>','#include <begin_vertex>\nvR=int(floor(uv1.x*8.));vH=hp;vU=uv1.y;')};
const inkM=(pal,fu,ly)=>{const m=new T.MeshBasicMaterial({side:T.BackSide}),P=pal.map(lin);m.onBeforeCompile=s=>{s.uniforms.pal={value:P};VTX(s);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying float vD;').replace('#include <begin_vertex>','#include <begin_vertex>\n{float z=-(modelViewMatrix*vec4(position,1.)).z;vD=z;transformed+=normalize(normal)*clamp(.0009+.00075*z,.0012,.008)*(vR==4?.62:1.)*'+INKW.toFixed(2)+';}');
 s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nflat varying int vR;uniform vec3 pal[8];uniform vec3 ink;').replace('#include <map_fragment>','diffuseColor.rgb=pal[vR]*(vR==0?vec3(.42,.20,.16):vR==4?vec3(.36,.30,.34):vec3(.16,.13,.17))*ink;');s.uniforms.ink=INK;if(ly){Object.assign(s.uniforms,fu,{lk:{value:ly.k},lcol:{value:lin(ly.c)}});s.fragmentShader=s.fragmentShader.replace('flat varying int vR;','flat varying int vR;uniform float lk;uniform vec3 lcol;\n'+BN+CLOTH).replace('diffuseColor.rgb=pal[vR]','if(lay(lk,vP)<-.003)discard;diffuseColor.rgb=lcol')}};m.customProgramCacheKey=()=>'ink'+(ly?'L':'');return m};
import{LINE}from'./hair.js';const BN=LIGHT('1.').match(/float bh[\s\S]*?f\.z\);}/)?.[0]||'';
// the scalp itself is painted: skin turns to hair in fine strokes along the hairline, and under a beard
const SCALP=`varying vec3 vH;varying float vU;uniform vec4 hL,hM;const vec2 HL[${LINE.length}]=vec2[${LINE.length}](${LINE.map(p=>`vec2(${p[0].toFixed(4)},${p[1].toFixed(4)})`).join(',')});
float hq(float n){return fract(sin(n*127.1+hM.z)*43758.5453);}
float hl(float a){float y=HL[0].y;for(int i=0;i<${LINE.length-1};i++)if(a>=HL[i].x)y=mix(HL[i].y,HL[i+1].y,smoothstep(0.,1.,clamp((a-HL[i].x)/(HL[i+1].x-HL[i].x),0.,1.)));return y+hL.x*.012*smoothstep(1.1,.7,a)+hL.y*.016*exp(-pow((a-.62)/.20,2.))-hL.z*.011*exp(-pow(a/.13,2.));}
float spk(float q){float i=floor(q),f=fract(q);return (1.-abs(f*2.-1.))*(.35+.65*hq(i));}
vec2 scalp(){if(hL.w<=0.||vH.y<-.5)return vec2(0.);float a=atan(abs(vH.x),vH.z+.010),r=length(vec2(vH.x,vH.z+.010)),l=hl(a),k=clamp((hl(a+.02)-hl(a-.02))/.04/max(r,.02),-2.2,2.2),d=(vH.y-l)/sqrt(1.+k*k),q=(vH.x<0.?-a:a)*26.+vH.y*k*90.;float fw=fwidth(d)+.0004,sp=1./(1.+k*k*.35);
 float e=d+(.0080*spk(q)+.0034*spk(q*2.3+9.)-.0040)*sp,m=smoothstep(-fw,fw+.0012,e);
 vec2 eq=(vH.yz+vec2(.005,.007))/vec2(.0255,.0175);float ear=step(dot(eq,eq),1.)*step(.071,abs(vH.x));m*=1.-ear;
 if(hM.x>.5)m*=1.-smoothstep(.018,.036,vH.y+.010*spk(q*1.3)-.005);
 float sh=(1.-m)*smoothstep(-.014,-.001,d)*step(l-.02,vH.y)*(1.-ear)*(hM.x>.5?.3:1.);
 float b=0.;if(hM.y>0.&&vH.z>-.03){float x=abs(vH.x),y=vH.y,s=.0030*spk(vH.x*420.)+.002*spk(vH.x*1130.+3.);
  b=smoothstep(-.001,.0018,.0036-abs(y+.0480+.16*x*x*40.)+s*.6-smoothstep(.020,.028,x)*.01);
  if(hM.y>.4)b=max(b,smoothstep(-.001,.002,min(-.0665-y,.020-x)+s)*step(-.098,y));
  if(hM.y>.8){float t=mix(-.0690,.004,smoothstep(.10,1.18,a)),lo=mix(-.106,-.046,smoothstep(.30,1.15,a));if(x<.030)t=min(t,mix(-.0690,-.0560,smoothstep(.011,.022,x)));b=max(b,smoothstep(-.0015,.0025,t-y+s)*smoothstep(-.004,.003,y-lo+s)*smoothstep(1.32,1.22,a));}
  sh=max(sh,0.);}
 return vec2(max(m*hL.w,b*.86),sh);}
`;
export const setRoots=(m,r)=>{m.userData.hL.value.set(...r.l);m.userData.hM.value.set(...r.m)};
export const GLIM={value:1};export const INK={value:new T.Color(1,1,1)};
export function dress(m,src,pal,fu,ly){ // pal: skin, main, second, leather, hair, linen, dark, metal
  const n=src.name,P=pal.map(lin),feat=n.startsWith('feat'),o=new T.MeshToonMaterial({map:feat?src.map:null});
  if(feat){o.transparent=true;o.depthWrite=false;o.polygonOffset=true;o.polygonOffsetFactor=-1;o.userData.fr={value:new T.Vector2()};src.map.anisotropy=8}
  else{o.vertexColors=true;o.userData.ink=inkM(pal,fu,ly);o.userData.hL={value:new T.Vector4()};o.userData.hM={value:new T.Vector4()}}
  o.onBeforeCompile=s=>{s.uniforms.glim=GLIM;
    s.fragmentShader=s.fragmentShader.replace('#include <lights_toon_pars_fragment>',PARS2).replace(FIN,FIN+'\n{float l=dot(outgoingLight,vec3(.3,.6,.1));outgoingLight=max(vec3(0.),mix(vec3(l),outgoingLight,1.0));}');
    if(feat){s.uniforms.fr=o.userData.fr;s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform vec2 fr;').replace('#include <map_fragment>','vec4 tx=texture2D(map,vMapUv+fr);diffuseColor=tx;gTint=vec3(1.12,.94,.92);');return}
    if(fu)Object.assign(s.uniforms,fu);s.uniforms.pal={value:P};s.uniforms.hL=o.userData.hL;s.uniforms.hM=o.userData.hM;VTX(s);
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nflat varying int vR;uniform vec3 pal[8];\n'+SCALP+(S?'':'')).replace('#include <color_fragment>','')
     .replace('#include <map_fragment>',`gAo=vColor.r;diffuseColor.rgb=pal[vR]*vColor.g;gTint=vR==0?vec3(1.22,.90,.86):vR==4?vec3(.98,.86,1.02):vec3(.86,.84,1.12);
if(vR==0){vec2 s=scalp();if(s.x+s.y>0.){float k=.84+.05*spk(vH.x*300.+vH.z*140.);diffuseColor.rgb*=mix(vec3(1.),vec3(.90,.76,.74),s.y*.75);diffuseColor.rgb=mix(diffuseColor.rgb,pal[4]*k,s.x);gTint=mix(gTint,vec3(.98,.86,1.02),s.x);gAo=mix(gAo,max(gAo,.5),s.x);}}
if(vR==4){float ac=fract(vU),id=floor(vU),fw=fwidth(vU)+1e-4,near=1.-smoothstep(.10,.34,fw),e=min(ac-.03,.97-ac),L=0.;for(int i=0;i<3;i++){float c=.18+.64*hq(id*3.+float(i)),w=.012+.022*hq(id+float(i)*7.);L=max(L,(1.-smoothstep(w,w+fw*1.2,abs(ac-c)))*(.45+.55*hq(id*5.+float(i))));}
 diffuseColor.rgb*=1.-near*(.17*L+.34*(1.-smoothstep(.015,.055+fw,e)));}`)
     .replace('#include <lights_fragment_begin>',`#include <lights_fragment_begin>
if(vR==4){float ac=fract(vU),id=floor(vU),h=vColor.b+(hq(id*1.7)-.5)*.16+(abs(fract(ac*2.+hq(id))-.5)-.25)*.16,b=smoothstep(.10,.055,abs(h-.66))*smoothstep(.25,.6,vColor.r);reflectedLight.directDiffuse*=1.+b*.72;reflectedLight.indirectDiffuse*=1.+b*.30;}
if(vR==7){float b=smoothstep(.42,.46,abs(fract(normal.y*1.3+normal.x*.5+.3)-.5)+.12);reflectedLight.directDiffuse*=1.+b*1.1;}`)};
  if(S&&!feat){const old=o.onBeforeCompile;o.onBeforeCompile=s=>{old(s);if(ly)Object.assign(s.uniforms,{lk:{value:ly.k},lcol:{value:lin(ly.c)},ltr:{value:lin(ly.d)}});
    s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_begin>','#include <lights_fragment_begin>').replace('void main() {',CLOTH+(ly?'uniform float lk;uniform vec3 lcol,ltr;\n':'')+'void main() {')
     .replace('#include <normal_fragment_maps>',BUMP)
     .replace('if(vR==0){vec2 s=scalp()',`gBr=bn(vP*vec3(34.,16.,34.))*.6+bn(vP*vec3(90.,40.,90.)+7.)*.4;gSkin=vR==0?1.:0.;gSh=vR==3?.8:vR==7?2.2:0.;gAo=max(gAo,.05);
`+(ly?`float LD=lay(lk,vP);if(LD<0.)discard;gH=foldH(vP)*(lk>6.5||lk>2.5&&lk<3.5?.35:1.15);gAo=max(gAo,.8);diffuseColor.rgb=lcol;bool lea=lk>6.5||lk>2.5&&lk<3.5;gSh=lea?.8:0.;
{float n=bn(vP*7./bd.x+pq.w);diffuseColor.rgb*=1.+(n-.5)*(.12+pr.y*.5);float e=lea?.004:.013;diffuseColor.rgb=mix(diffuseColor.rgb,ltr,lea?0.:smoothstep(e+.0008,e-.0008,LD));float dash=step(.35,fract((vP.y+vP.x*.6+vP.z*.4)*70.));diffuseColor.rgb=mix(diffuseColor.rgb,ltr,.75*dash*ln(LD-(lea?.006:.019),.0011));gH+=(smoothstep(0.,.004,LD)-1.)*.002;gAo*=mix(.75,1.,smoothstep(0.,.010,LD));}`
:`if(vR==1||vR==2||vR==5){gH=foldH(vP);diffuseColor.rgb=clothC(diffuseColor.rgb,vP,vR);for(int i=0;i<4;i++)if(lys[i]>.5){float d=lay(lys[i],vP);gAo*=mix(1.,.45,smoothstep(-.030,-.004,d)*step(vP.y,1.46*bd.x));}}
if(vR==3){float n=bn(vP*vec3(30.,9.,30.));diffuseColor.rgb*=.86+.30*n;gH=.0016*bn(vP*vec3(22.,60.,22.))+.0022*sin(vP.y*150.+n*5.)*smoothstep(.30,.10,abs(vP.y-.16));}
if(vR==4){float r=vH.y;diffuseColor.rgb*=mix(.74,1.10,smoothstep(.0,.8,vColor.b));}`)+(ly?'':`
if(vR==0&&vH.y>-.4){float fr=smoothstep(.030,.066,vH.z),x=abs(vH.x);float rose=exp(-pow((vH.y+.030)/.016,2.))*fr*mix(1.,.55,smoothstep(.0,.05,x))+.8*exp(-pow((x-.047)/.016,2.)-pow((vH.y+.034)/.014,2.))*fr+.6*smoothstep(.071,.080,x)*step(abs(vH.y+.005),.035);
float so=exp(-pow((x-.030)/.017,2.)-pow((vH.y-.008)/.013,2.))*fr+.7*exp(-pow((x-.011)/.0045,2.)-pow((vH.y+.012)/.017,2.))*fr+.8*smoothstep(-.070,-.100,vH.y);
diffuseColor.rgb*=mix(vec3(1.),vec3(1.05,.78,.74),${[0,.45,.8,.75][S].toFixed(2)}*clamp(rose,0.,1.));diffuseColor.rgb*=mix(vec3(1.),vec3(.86,.72,.72),${[0,.40,.85,.55][S].toFixed(2)}*clamp(so,0.,1.));}`)+`
if(vR==0){vec2 s=scalp()`)+'';
    if(S>1)s.fragmentShader=s.fragmentShader.replace('+smoothstep(0.,0.,0.)','');
    if(S===2)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>').replace('#include <lights_physical_fragment>','').replace('#include <lights_toon_fragment>','diffuseColor.rgb*=.80+.40*gBr;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*mix(vec3(1.12,.95,.80),vec3(.84,.98,1.14),bn(vP*vec3(11.,7.,11.)+3.)),.55);\n#include <lights_toon_fragment>');
    s.fragmentShader=s.fragmentShader.replace('reflectedLight.directDiffuse + reflectedLight.indirectDiffuse +','reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular +')};
  }
  o.customProgramCacheKey=()=>(feat?'feat':'toon')+S+(ly?'L':'');return o;
}
// ---------- a drawn face: every line of it comes from numbers, so each person has their own and it can move
export const FACE={ex:.0372,ez:-.006,ew:.0190,eh:.0190,tilt:0,lid:.1,lash:1,iris:1,round:2.4,bt:1,ba:0,bz:.026,barch:1,bl:.040,bx:.0125,mw:.0095,mz:-.0585,ms:.35,lip:.5,blush:.4,freck:0,age:0,stub:0,scar:0,moleX:0,moleY:0,fem:0,mask:0,c1:'#5a3a20',c2:'#c89050',hair:'#4a2c1e',lipC:'#c8685c',skin:'#f3cdb0',glow:0};
const FK=['e1','e2','b1','b2','m1','x1','x2','lv','lw'],FC=['c1','c2','hc','lc','sc'];
export function faceU(){const u={};FK.forEach(k=>u[k]={value:new T.Vector4()});FC.forEach(k=>u[k]={value:new T.Color()});return u}
export function setFace(u,f){u.e1.value.set(f.ex,f.ez,f.ew,f.eh);u.e2.value.set(f.tilt,f.lid,f.lash,f.iris);u.b1.value.set(f.bt,f.ba,f.bz,f.barch);u.b2.value.set(f.bl,f.bx,f.round,f.glow);u.m1.value.set(f.mw,f.mz,f.ms,f.lip);u.x1.value.set(f.blush,f.freck,f.age,f.stub);u.x2.value.set(f.scar,f.moleX,f.moleY,f.fem);u.c1.value.set(f.c1);u.c2.value.set(f.c2);u.hc.value.set(f.hair);u.lc.value.set(f.lipC);u.sc.value.set(f.skin)}
const DRAW=`uniform vec4 e1,e2,b1,b2,m1,x1,x2,lv,lw;uniform vec3 c1,c2,hc,lc,sc;uniform float glim;float PX;vec4 AC;
void put(vec3 c,float m){m=clamp(m,0.,1.);float n=m+AC.a*(1.-m);AC=vec4(n>1e-5?(c*m+AC.rgb*AC.a*(1.-m))/n:c,n);}
float st(float d,float w){return smoothstep(w,-w,d/PX);}float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void face(vec2 P){PX=max(fwidth(P.x),fwidth(P.y));AC=vec4(0.);float X=P.x,Z=P.y,ax=abs(X),sg=X<0.?-1.:1.;vec3 ink=vec3(.13,.08,.08),ln=sc*vec3(.62,.40,.40);
 float ex=e1.x,ez=e1.y,ew=e1.z,eh=e1.w,tilt=e2.x,lid=e2.y,lash=e2.z,fem=x2.w,ang=lw.x,sad=lw.y;
 put(vec3(.96,.45,.40)*mix(vec3(1.),sc,.35),x1.x*.50*exp(-pow((ax-.047)/.015,2.)-pow((Z+.032)/.0085,2.)));
 for(int q=0;q<3;q++){float d=abs((ax-.041-.006*float(q))+(Z+.032)*.5)-.0004;put(vec3(.80,.32,.30),x1.x*.45*st(max(d,abs(Z+.032)-.0035),1.));}
 if(x1.y>0.){for(int q=0;q<16;q++){vec2 c=vec2(.012+.052*h1(vec2(q,1.)),-.016-.030*h1(vec2(q,2.)));c.x*=(q%2==0?1.:-1.);put(ln*vec3(1.1,.95,.8),x1.y*.8*st(length(P-c)-.0011-.0006*h1(vec2(q,3.)),.8));}}
 put(ln*1.15,.30*exp(-pow(X/.006,2.)-pow((Z+.028)/.004,2.)));put(ln,.75*st(max(abs(ax*.6-.0030+(Z+.0335)*.2)-.0011,abs(Z+.0338)-.0005),1.));
 if(x1.w>0.)put(mix(hc*.5,vec3(.35,.30,.33),.5),x1.w*smoothstep(-.044,-.064,Z)*smoothstep(.066,.040,ax)+x1.w*.6*st(abs(Z+.049)-.0035,3.)*smoothstep(.016,.008,ax));
 float t=(ax-ex)/ew,at_=min(abs(t),1.),tt=clamp(t,-1.,1.),li=lid*.42,zz=Z-ez-tilt*(ax-ex);
 float U0=eh*.60*(1.-pow(at_,b2.z))*(1.-li)-ang*.0035*(1.-tt)*.5-sad*.003*(1.+tt)*.5,L0=-eh*.46*(1.-pow(at_,3.2)),cy=mix(-.0030*(1.-tt*tt),.0062*(1.-tt*tt)-.003,lv.z),U=mix(U0,cy,lv.x),D=mix(L0+lv.z*.002*(1.-tt*tt),cy,lv.x);
 float op=1.-lv.x,m=st(max(max(zz-U,D-zz),(abs(t)-1.)*ew),1.)*step(.06,op);
 vec3 wh=vec3(.97,.965,.96)*mix(1.,.76,smoothstep(-.0065,-.0010,zz-U));if(b2.w>0.)wh=mix(wh,vec3(.10,.09,.12),b2.w);put(wh,m);
 float cx=X-sg*(ex-.0008)-lv.w*.0032,iz=zz-.0004;float rx=ew*.58*e2.w,ry=eh*.60*e2.w,e=length(vec2(cx/rx,iz/ry)),g=smoothstep(-1.,.9,iz/ry);vec3 I=mix(c2,c1,g);I*=1.-.55*smoothstep(.05,.75,iz/ry);I=mix(I,c2*1.12,.8*(1.-smoothstep(0.,1.,length(vec2(cx/rx/.62,(iz/ry+.60)/.42)))));I*=1.-.62*smoothstep(.80,.92,e);
 float im=st((e-1.)*rx,1.)*m;put(min(I,vec3(1.)),im);put(c1*.16,st((length(vec2(cx/rx/.40,(iz/ry-.02)/.46))-1.)*rx*.4,1.5)*im*.95);if(b2.w>0.)put(c2*1.5,im*b2.w*.8);
 put(vec3(1.),st(length(vec2(cx+.0036,iz-.0040)/vec2(.0031,.0036))*.003-.003,1.)*m);put(vec3(1.),.75*st(length(vec2(cx-.0040,iz+.0045)/vec2(.0016,.0017))*.0015-.0015,1.)*im);
 float wl=1.+.16*lash,th=(.0013+.0016*pow(clamp((tt+1.)*.5,0.,1.),1.3))*lash;float Lu=U+(t>1.?(t-1.)*ew*mix(.10,.55,fem)*op:0.),t2=t>1.?th*clamp(1.-(t-1.)/(wl-1.+1e-5),0.,1.):th*pow(clamp((t+1.06)/.35,0.,1.),.6);put(mix(ink,hc*.35,.35),st(max(abs(zz-Lu)-t2,(abs(t)-wl)*ew),1.1));
 if(fem>.4&&op>.4)for(int q=0;q<2;q++){float b=q==0?.72:.98,l=q==0?.0052:.0060,ub=eh*.60*(1.-pow(min(b,.97),b2.z))*(1.-li),d=abs((ax-(ex+ew*b))-(zz-ub)*.95)-.0009*clamp(1.-(zz-ub)/l,0.,1.);put(ink,st(max(d,max(ub-zz,zz-ub-l)),1.));}
 put(ln*.75,.75*op*st(max(abs(zz-D)-.00045*clamp(t+.6,0.,1.),(abs(t)-1.)*ew),1.));put(ln,.75*st(max(abs(zz-U0-.0050+lv.x*.0015)-.0005*sqrt(clamp(1.-t*t,0.,1.)),(abs(t)-.85)*ew),1.));
 float b=(ax-b2.y)/b2.x,bz=b1.z+lv.z*.003+lv.y*.001-ang*.006*(1.-b)+ang*.003*b+sad*.005*(1.-b)-sad*.003*b+.0052*b1.w*sin(3.14159*clamp(b*.75+.12,0.,1.))+b1.y*(b-.3)*.012,bt=.0029*b1.x*pow(clamp(1.-b,0.,1.),.55)*clamp(b*9.+.5,0.,1.);put(hc*mix(.62,.92,x1.z),st(max(abs(Z-bz)-bt,max(-b,b-1.)*.04),1.1));
 float mw=m1.x,mz=m1.y,o=lv.y,sm=m1.z*(1.-ang)+lv.z*.6-ang*.6-sad*.9,u=X/(mw*(1.+.25*lv.z-.2*o));vec3 mk=lc*vec3(.52,.42,.42);
 if(m1.w>.02&&o<.9){float q=clamp(1.-u*u,0.,1.);put(lc,m1.w*.62*st(max(max(Z-mz-sm*.0022*u*u-.0024*m1.w*q*(1.-.35*exp(-u*u*18.)),mz-Z+sm*.0022*u*u-.0034*m1.w*q),(abs(u)-1.)*mw),1.6));}
 float ob=max(o,lv.z>.55?(lv.z-.55)*1.6:0.);
 if(ob<.06){float d=abs(Z-mz-sm*.0045*u*u+sm*.0012)-.00075*clamp(1.2-u*u,0.,1.);put(mk,st(max(d,(abs(u)-1.)*mw),1.));put(ln*1.15,.40*exp(-pow(X/.0045,2.)-pow((Z-mz+.0050)/.0010,2.)));}
 else{float r1=mix(mw*.78,mw*1.10,lv.z),r2=.0100*ob,v=X/r1,tp=mix(.0030*ob*(1.-v*v),.0012*v*v+.0010,lv.z),lo=-r2*sqrt(clamp(1.-v*v,0.,1.)),d=max(max(Z-mz-tp,lo-(Z-mz)),(abs(v)-1.)*r1);put(vec3(.40,.13,.13),st(d-.0006,1.));put(vec3(.60,.20,.19),st(d,1.));put(vec3(.93,.52,.48),st(max(d,length(vec2(X/.006,(Z-mz+r2*.95)/.0040))*.004-.004),1.2));if(lv.z>.4||ob>.6)put(vec3(.98,.97,.95),st(max(d,mz-Z-.0022),1.));}
 if(x1.z>0.){float A=x1.z;put(ln,.6*A*st(max(abs((ax-.020)-(-.036-Z)*.55)-.0005,max(Z+.036,-.056-Z)),1.4));put(ln,.5*A*st(max(abs(zz+eh*.46+.0050-.0015*t*t)-.0005,(abs(t)-.7)*ew),1.4));put(ln,.35*A*st(max(abs(Z-.041-.0015*cos(X*120.))-.0004,ax-.022),1.4));put(ln,.35*A*st(max(abs(Z-.048-.0015*cos(X*120.))-.0004,ax-.020),1.4));put(ln,.45*A*st(max(abs((zz-.001)-(ax-ex-ew*1.35)*.8)-.0004,abs(ax-ex-ew*1.45)-.004),1.4));}
 if(x2.x!=0.){float s=sign(x2.x),q=X*s,d=abs(q-.030-(Z)*.25)-.0011*(1.-abs(Z-.004)/.036);put(mix(sc,vec3(.75,.38,.36),.5),st(max(d,abs(Z-.004)-.034),1.)*step(.001,q));}
 if(x2.y!=0.)put(ln*.55,st(length(P-x2.yz)-.0013,1.));
}`;
export function faceM(u){const o=new T.MeshToonMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});o.name='feat';o.onBeforeCompile=s=>{Object.assign(s.uniforms,u,{glim:GLIM});
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 fxy;varying vec2 vF;').replace('#include <begin_vertex>','#include <begin_vertex>\nvF=fxy;');
  s.fragmentShader=s.fragmentShader.replace('#include <lights_toon_pars_fragment>',PARS2.replace('uniform float glim;','')).replace('#include <common>','#include <common>\nvarying vec2 vF;\n'+DRAW).replace('#include <map_fragment>','face(vF);diffuseColor=AC;gTint=vec3(1.12,.94,.92);'+(S?'gSkin=1.;':''))};o.customProgramCacheKey=()=>'drawnface';return o}
// the ink line is the same mesh again, a little larger and inside out
export function inked(m,sk){const k=m.material.userData.ink;if(!k)return null;if(!INKW)k.visible=false;const o=new T.SkinnedMesh(m.geometry,k);o.bind(sk,m.bindMatrix);o.frustumCulled=false;m.parent.add(o);return o}
