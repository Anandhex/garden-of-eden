// One of three looks, chosen by ?style=. 0 is the look as it is today.
import*as T from'three';
export const S=({a:1,b:2,c:3})[new URLSearchParams(location.search).get('style')]||0;
// ---------------- light on people and creatures
const HEAD=`struct ToonMaterial{vec3 diffuseColor;};
float bh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float bn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float gSkin=0.,gBr=.5,gH=0.,gSh=0.,gFur=0.;`;
const sat='vec3 sat3(vec3 c,float k){return max(vec3(0.),mix(vec3(dot(c,vec3(.3,.6,.1))),c,k));}';
const L1=`${HEAD}${sat}
// modern anime: a clean lit side, a thin warm band where light turns, cool coloured shade, crisp light along the edge
void RE_Direct_Toon(const in IncidentLight L,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in ToonMaterial m,inout ReflectedLight o){
 float d=dot(N,L.direction)-(1.-gAo)*.5+(gBr-.5)*gFur;float s=smoothstep(-.03,.07,d),t=smoothstep(-.20,-.02,d)*(1.-s);
 o.directDiffuse+=s*L.color*.62*BRDF_Lambert(m.diffuseColor);o.directDiffuse+=t*L.color*.30*BRDF_Lambert(sat3(m.diffuseColor,1.45)*mix(vec3(1.05,.86,.90),vec3(1.25,.62,.50),gSkin));
 float f=1.-max(dot(N,V),0.);o.directDiffuse+=smoothstep(.62,.70,f)*smoothstep(-.25,.35,d)*L.color*.34*BRDF_Lambert(m.diffuseColor*.8+.16);
 float h=pow(max(dot(N,normalize(L.direction+V)),0.),40.);o.directSpecular+=smoothstep(.40,.50,h)*gSh*L.color*.16*(m.diffuseColor+.25);}
void RE_IndirectDiffuse_Toon(const in vec3 I,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in ToonMaterial m,inout ReflectedLight o){float up=N.y*.5+.5;o.indirectDiffuse+=(I*1.25+1.30*GL)*mix(vec3(.80,.78,1.10),vec3(1.12,.90,.94),gSkin)*mix(.80,1.06,up)*mix(.72,1.,gAo)*BRDF_Lambert(sat3(m.diffuseColor,1.12));}
`;
const L2=`${HEAD}${sat}
// painted: light laid on in strokes, warm where it falls and blue-green where it does not; no ink
void RE_Direct_Toon(const in IncidentLight L,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in ToonMaterial m,inout ReflectedLight o){
 float d=dot(N,L.direction)-(1.-gAo)*.7+(gBr-.5)*mix(.34,.16,gSkin);float s=.30*smoothstep(-.18,-.06,d)+.34*smoothstep(.10,.20,d)+.36*smoothstep(.46,.60,d);
 o.directDiffuse+=s*L.color*mix(vec3(1.058,.96,.823),vec3(.74,.60,.47),gSkin)*BRDF_Lambert(mix(m.diffuseColor,sat3(m.diffuseColor,1.25)*vec3(1.15,.80,.66),gSkin*(1.-smoothstep(.0,.6,d))*.7));
 float f=1.-max(dot(N,V),0.);o.directDiffuse+=smoothstep(.62,.80,f+(gBr-.5)*.3)*smoothstep(-.1,.5,d)*L.color*vec3(1.1,.9,.65)*.30*BRDF_Lambert(m.diffuseColor*.7+.12);
 float h=pow(max(dot(N,normalize(L.direction+V)),0.),18.);o.directSpecular+=smoothstep(.45,.62,h+(gBr-.5)*.25)*(gSh*.6+gSkin*.18)*L.color*.12*(m.diffuseColor+.15);}
void RE_IndirectDiffuse_Toon(const in vec3 I,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in ToonMaterial m,inout ReflectedLight o){float up=N.y*.5+.5;o.indirectDiffuse+=(I*1.05+.52*GL)*mix(vec3(.98,.84,.74),vec3(.80,.95,1.12),up)*mix(.42,1.,gAo)*mix(.80,1.1,gBr)*BRDF_Lambert(m.diffuseColor);}
`;
const L3=`${HEAD}${sat}
// sculpted: soft, round light with no lines, a glow through skin and a velvet edge on cloth
void RE_Direct_Toon(const in IncidentLight L,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in ToonMaterial m,inout ReflectedLight o){
 float d=dot(N,L.direction)-(1.-gAo)*.5;float w=clamp((d+.35)/1.35,0.,1.);w=w*w*(1.6-.6*w);vec3 ws=pow(vec3(clamp((d+.42)/1.42,0.,1.)),vec3(1.25,1.65,1.85));
 o.directDiffuse+=mix(vec3(w),ws,gSkin*.9)*L.color*.88*BRDF_Lambert(m.diffuseColor);
 float f=1.-max(dot(N,V),0.);o.directDiffuse+=pow(f,3.)*smoothstep(-.3,.6,d)*L.color*.42*BRDF_Lambert(m.diffuseColor*.6+.20)*(1.-gSkin*.4);
 float h=pow(max(dot(N,normalize(L.direction+V)),0.),14.);o.directSpecular+=h*(gSh*.9+gSkin*.35)*L.color*.07*(m.diffuseColor+.25);}
void RE_IndirectDiffuse_Toon(const in vec3 I,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in ToonMaterial m,inout ReflectedLight o){float up=N.y*.5+.5;o.indirectDiffuse+=(I*1.15+.86*GL)*mix(vec3(1.0,.90,.84),vec3(.96,1.0,1.06),up)*mix(vec3(.62,.54,.54),vec3(1.),gAo)*BRDF_Lambert(m.diffuseColor);}
`;
export const LIGHT=gl=>([null,L1,L2,L3][S]||'').replaceAll('GL',gl)+'\n#define RE_Direct RE_Direct_Toon\n#define RE_IndirectDiffuse RE_IndirectDiffuse_Toon\n';
export const INKW=[1,.62,0,0][S];
// ---------------- cloth: folds, seams, weave, woven borders and patterns, all from where a point sits on the resting body
export const CLOTH=`
varying vec3 vP,vNR;uniform vec4 bd,pq,pr;uniform vec3 trimC,trimD;uniform vec4 lys;
// bd: scale, hem, waist, skirted; pq: pattern, size, border, seed; pr: folds, wear, -, -
float segA(vec3 p,out float r){float k=bd.x;vec3 q=vec3(abs(p.x),p.y,p.z);vec3 u=vec3(.176,1.40,-.01)*k,d=vec3(.682,-.731,0.);vec3 e=q-u;float a=dot(e,d);r=length(e-d*a);return a;}
bool isArm(vec3 p){float r;float a=segA(p,r);return a>.05*bd.x&&r<.13*bd.x&&abs(p.x)>.20*bd.x;}
float th(vec3 p){return atan(p.x,p.z);}
float foldH(vec3 p){float k=bd.x,s=pq.w,t=th(p),y=p.y,h=0.,r;
 if(isArm(p)){float a=segA(p,r)/k,b=atan(p.z,p.y-1.2*k+abs(p.x));h=.0050*sin(a*95.+2.4*bn(p*18./k+s)+b*2.)*(exp(-pow((a-.27)/.075,2.))+.75*smoothstep(.38,.50,a))+.0028*bn(p*vec3(26.)/k+s);return h*k*pr.x;}
 float w=bd.z;if(y<w&&bd.w>.5){float q=clamp((w-y)/(w-bd.y),0.,1.);float n=bn(vec3(sin(t)*2.2,y*1.6/k,cos(t)*2.2)+s);float f=sin(t*11.+n*5.+s);f=f*.5+.5;f=f*f*(3.-2.*f);h=.016*f*smoothstep(0.,.35,q)+.006*sin(t*26.+n*7.)*exp(-q*3.5);}
 else{float q=(y-w)/k;h=.0055*sin(t*24.+3.*bn(p*14./k+s))*exp(-q/.055)+.0042*sin((abs(p.x)*1.1+(y-w)*.75)/k*62.+3.*bn(p*9./k+s))*smoothstep(.10,.22,q)*(1.-smoothstep(.30,.40,q))*smoothstep(.05,.14,abs(p.x)/k);}
 return h*k*pr.x;}
float ln(float d,float w){float a=fwidth(d)+1e-5;return 1.-smoothstep(w-a*.5,w+a,abs(d));}
float per(float x){return abs(fract(x)-.5);}
vec2 cu(vec3 p){float r;if(isArm(p)){float a=segA(p,r);return vec2(atan(p.z,p.y-1.4*bd.x+abs(p.x)*1.07)*.05,a);}return vec2(th(p)*.17,p.y);}
vec3 dye(vec3 c,float k){return mix(vec3(dot(c,vec3(.3,.6,.1))),c,k);}
vec3 clothC(vec3 c,vec3 p,int R){vec2 u=cu(p)/bd.x;float P=pq.x,z=pq.y;vec3 o=c;float far=smoothstep(.0005,.0014,fwidth(u.y)+fwidth(u.x));
 if(R==1){
  if(P>.5&&P<1.5){vec2 g=u*z*9.;float a=smoothstep(.17,.13,per(g.x)),b=smoothstep(.17,.13,per(g.y));o=mix(o,trimC,.42*a);o=mix(o,trimC,.42*b);o=mix(o,trimD,.75*max(ln(per(g.x)-.36,.022),ln(per(g.y)-.36,.022)));}
  if(P>1.5&&P<2.5){float a=per(u.x*z*20.);o=mix(o,trimC,.60*smoothstep(.12,.09,a));o=mix(o,trimD,.5*ln(a-.22,.02));}
  if(P>2.5&&P<3.5){vec2 g=u*z*15.;g.x+=.5*step(.5,fract(g.y*.5));vec2 f=abs(fract(g)-.5);o=mix(o,trimC,.85*smoothstep(.17,.13,f.x+f.y));o=mix(o,trimD,.9*smoothstep(.06,.04,f.x+f.y));}
  if(P>3.5&&bd.w>.5&&p.y<bd.z){float q=(p.y-bd.y)/bd.x;o=mix(o,trimC,smoothstep(.170,.166,q));o=mix(o,trimD,ln(q-.185,.004));}
 }
 float q=(p.y-bd.y)/bd.x;
 // a woven border above the hem and at the wrist
 if((R==1||R==2||R==5)&&pq.z>.5){float r,a=isArm(p)?(.455-segA(p,r)/bd.x):q;float y=(a-.062);if(!isArm(p)&&bd.w<.5)y=9.;float x=u.x*(isArm(p)?1.2:1.)*24.;float dm=abs(fract(x)-.5)+abs(y)/.030;
  if(abs(y)<.026&&R==1){o=mix(o,trimC,.92);o=mix(o,trimD,smoothstep(.36,.30,dm*(pq.z>1.5?1.:1.35)));if(pq.z>1.5)o=mix(o,trimC*.6,smoothstep(.14,.10,dm));}
  if(R==1)o=mix(o,trimD,max(ln(y-.028,.0028),ln(y+.028,.0028)));}
 // weave, only close to
 float we=(sin(u.x*1500.)*sin(u.y*1500.))*.5+.5;o*=mix(mix(.93,1.05,we),1.,far);
 // wear: paler where rubbed, darker and dustier near the ground
 float n=bn(p*7./bd.x+pq.w);o*=1.+(n-.5)*pr.y*.5;o=mix(o,dye(o,.7)*vec3(.80,.74,.66),pr.y*smoothstep(.55,0.,p.y/bd.x+n*.2)*.6);
 return o;}
// ---- clothes worn over clothes: positive inside
float lay(float K,vec3 p){float k=bd.x,x=abs(p.x)/k,y=p.y/k,z=p.z/k,h=bd.y/k;
 if(K<1.5){float o=z>0.?x-(.026+.10*max(0.,y-1.22)):1.;return min(min(min(.178-x+.05*max(0.,1.30-y),y-.90),o),1.47-y+.2*x);}
 if(K<2.5)return .285-length(vec2(x*.86,(1.50-y)*1.02))-.035*cos(atan(p.x,p.z)*2.)*step(x,.2)+.018*per(th(p)*4.);
 if(K<3.5)return min(min(.022-abs(p.x/k*.74+(y-1.225)*.68),y-1.00),.21-x);
 if(K<4.5)return min(min(min(.135-x+.02*(1.-y),z-.01),y-(h+.10)),1.05-y);
 if(K<5.5)return min(min(.115-x+.045*max(0.,1.05-y),y-max(h-.02,.42)),1.49-y);
 if(K<6.5){float o=z>0.?x-(.030+.10*max(0.,1.02-y)*step(y,1.02)+.09*max(0.,y-1.25)):1.;return min(min(o,y-(h+.035)),.335-x);}
 float r;float a=segA(p,r)/k;return min(min(a-.315,.465-a),.12-r/k);}
`;
const AT='#include <common>\nattribute vec2 uv1;attribute vec3 hp;varying vec3 vH;varying float vU;flat varying int vR;varying vec3 vP,vNR;',BV='#include <begin_vertex>\nvR=int(floor(uv1.x*8.));vH=hp;vU=uv1.y;vP=position;vNR=normal;';
export const VTX=s=>{s.vertexShader=s.vertexShader.replace('#include <common>',AT).replace('#include <begin_vertex>',BV)};
export const BUMP=`
#include <normal_fragment_maps>
{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 R1=cross(sy,normal),R2=cross(normal,sx);float dt_=dot(sx,R1);float hx=dFdx(gH),hy=dFdy(gH);vec3 g_=sign(dt_)*(hx*R1+hy*R2);normal=normalize(abs(dt_)*normal-clamp(1.,0.,1.)*g_);}`;
const lin=c=>new T.Color(c);
export function fitU(f,info){const k=info.H/1.76,F=f.fit||{};const hem={man_a:.66,man_b:.72,woman_a:.10,woman_b:.34,child:.56,elder:.10,guard:.70}[f.body]*k;const u={bd:{value:new T.Vector4(k,hem,1.03*k,1)},pq:{value:new T.Vector4(F.pat||0,F.size||1,F.bord||0,(f.seed||1)%37)},pr:{value:new T.Vector4([0,1,1.15,.9][S],[0,.12,.75,.25][S],0,0)},trimC:{value:lin(F.c||f.pal[2])},trimD:{value:lin(F.d||f.pal[5])},lys:{value:new T.Vector4(...[0,1,2,3].map(i=>F.lay?.[i]?.k||0))}};return u}
// the same cut in script, to pick the triangles a layer needs
const per=x=>Math.abs(x-Math.floor(x)-.5),st=(a,x)=>x>=a?1:0;
export function layJS(K,x0,y0,z0,k,hem){const x=Math.abs(x0)/k,y=y0/k,z=z0/k,h=hem/k,m=Math.min,M=Math.max,t=Math.atan2(x0,z0);const arm=()=>{const ex=x-.176,ey=y-1.40,ez=z+.01,a=ex*.682-ey*.731;return[a,Math.hypot(ex-a*.682,ey+a*.731,ez)]};
 if(K===1){const o=z>0?x-(.026+.10*M(0,y-1.22)):1;return m(m(m(.178-x+.05*M(0,1.30-y),y-.90),o),1.47-y+.2*x)}
 if(K===2)return .285-Math.hypot(x*.86,(1.50-y)*1.02)-.035*Math.cos(t*2)*st(x,.2)+.018*per(t*4);
 if(K===3)return m(m(.022-Math.abs(x0/k*.74+(y-1.225)*.68),y-1.00),.21-x);
 if(K===4)return m(m(m(.135-x+.02*(1-y),z-.01),y-(h+.10)),1.05-y);
 if(K===5)return m(m(.115-x+.045*M(0,1.05-y),y-M(h-.02,.42)),1.49-y);
 if(K===6){const o=z>0?x-(.030+.10*M(0,1.02-y)*st(y,1.02)+.09*M(0,y-1.25)):1;return m(m(o,y-(h+.035)),.335-x)}
 const[a,r]=arm();return m(m(a-.315,.465-a),.12-r)}
// a second garment: the body's own cloth, lifted off it and cut to shape in the shader
export function shell(g,K,k,hem,lift){const P=g.attributes.position,N=g.attributes.normal,U=g.attributes.uv1,I=g.index.array,C=g.attributes.color,SI=g.attributes.skinIndex,SW=g.attributes.skinWeight,map=new Map,idx=[],n=P.count,v=new Float32Array(n);const reg=new Uint8Array(n);
 for(let i=0;i<n;i++){reg[i]=Math.floor(U.getX(i)*8);v[i]=layJS(K,P.getX(i),P.getY(i),P.getZ(i),k,hem)}
 const ok=r=>K===7?r===1||r===5||r===2:r===1||r===2||r===5;const src=[];
 for(let t=0;t<I.length;t+=3){const a=[I[t],I[t+1],I[t+2]];if(!a.every(i=>ok(reg[i])))continue;if(Math.max(...a.map(i=>v[i]))<-.006)continue;for(const i of a){if(!map.has(i)){map.set(i,src.length);src.push(i)}idx.push(map.get(i))}}
 const m=src.length,p=new Float32Array(m*3),q=new Float32Array(m*3),c=new Float32Array(m*3),si=new Uint16Array(m*4),sw=new Float32Array(m*4),uv=new Float32Array(m*2),hp=new Float32Array(m*3);
 for(let j=0;j<m;j++){const i=src[j],y=P.getY(i),fl=(K===6||K===4)?Math.max(0,(1.0*k-y))*.035:K===2?Math.max(0,1.45*k-y)*.05:0;const L=lift+fl;p[j*3]=P.getX(i)+N.getX(i)*L;p[j*3+1]=y+N.getY(i)*L;p[j*3+2]=P.getZ(i)+N.getZ(i)*L;for(let z=0;z<3;z++){q[j*3+z]=N.getComponent(i,z);c[j*3+z]=Math.max(.75,C.getComponent(i,z))}for(let z=0;z<4;z++){si[j*4+z]=SI.getComponent(i,z);sw[j*4+z]=SW.getComponent(i,z)}uv[j*2]=.19}
 const r=new T.BufferGeometry;r.setAttribute('position',new T.BufferAttribute(p,3));r.setAttribute('normal',new T.BufferAttribute(q,3));r.setAttribute('color',new T.BufferAttribute(c,3));r.setAttribute('uv1',new T.BufferAttribute(uv,2));r.setAttribute('hp',new T.BufferAttribute(hp,3));r.setAttribute('skinIndex',new T.BufferAttribute(si,4));r.setAttribute('skinWeight',new T.BufferAttribute(sw,4));r.setIndex(idx);return r}
// ---------------- what each person wears
const hash=(a,b=0)=>{let h=Math.imul(a*73856093^b*19349663^0x9e3779b9,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);return((h^h>>>16)>>>0)/4294967296},pick=(a,q)=>a[Math.min(a.length-1,Math.floor(q*a.length))];
const PALS=[null,
 // clean and bright, each with a deep partner and a light accent
 [['#7fa9c9','#3a5578','#f6e6bd'],['#86b8a6','#34636a','#fbeccb'],['#d98f78','#7c4048','#fbe6c6'],['#e3bd7a','#8a5a40','#fdf1d8'],['#a497c4','#544a78','#f4dce2'],['#a3bb82','#4c6648','#fbf0c8'],['#cf8a9c','#6d4058','#fbe4d2'],['#ece4d6','#5b7898','#d6aa64'],['#8fb0d8','#8a4a55','#fdeecb'],['#dccba2','#75604a','#a65a50']],
 // plant dyes: madder, woad, weld, walnut
 [['#7d4a38','#3c2a24','#c9a868'],['#4a6070','#2a3640','#b98a52'],['#8a7440','#4a3a22','#d8c494'],['#5f6a48','#343a2a','#c4a062'],['#8c3f34','#3a2024','#d0b080'],['#74665a','#40342e','#a85a3a'],['#a88a5e','#5a4030','#6a2f28'],['#4d5a5a','#28302f','#c09060'],['#6a4a58','#33262e','#c8a878'],['#b0a080','#5c4c3a','#4a6070']],
 // soft felts
 [['#d98a6a','#8f4f4a','#f6e3c4'],['#7fa7a0','#4a6a70','#f4dfb6'],['#e0b465','#a06a3e','#fbeed2'],['#8fa36a','#566644','#f2e0b0'],['#a58bb0','#665272','#f3dccc'],['#7f9cc0','#4b5f86','#f5e4c0'],['#cf7f86','#844a5a','#f8e4d0'],['#efe2c8','#b0785a','#7f9c8a'],['#b9a283','#76583f','#e9c890'],['#6f8f86','#c0684a','#f0dcb4']]][S];
export function outfit(f,job=''){if(!S||f.body==='')return f;const s=f.seed||1,q=k=>hash(s*13+5,k),pal=pick(PALS,q(1)),alt=pick(PALS,q(2)),kid=f.body==='child',guard=f.body==='guard',me=f.me;
 if(!guard&&!me){f.pal[1]=pal[0];f.pal[2]=pal[1];f.pal[5]=S===1?'#fbf3e2':S===2?'#c8b898':'#f3e6cf';f.pal[3]=pick(S===2?['#3a2a20','#4a3424','#2e241e']:['#6a4326','#5a3a24','#7a5030'],q(3))}
 if(guard){f.pal[1]=['','#4668a8','#3a4c62','#6f8fb8'][S];f.pal[2]=['','#b03a40','#7a2f28','#c4685a'][S]}
 f.pal[4]=hairTone(f.pal[4]);const lay=[],add=(k,c,d,lift=.013)=>lay.push({k,c,d,lift});
 const pat=pick([0,0,1,2,3,4,4],q(4));
 if(f.body==='man_a'){const w=q(5);if(w<.40)add(1,alt[1],pal[2]);else if(w<.62)add(6,alt[1],alt[2],.015);if(q(6)<.55)add(3,f.pal[3],'#d8b060',.024);if(q(7)<.6)add(7,f.pal[3],pal[2],.010)}
 else if(f.body==='man_b'){const w=q(5);if(w<.45)add(6,alt[1],pal[2],.015);else if(w<.75)add(2,alt[0],alt[2],.020);if(q(6)<.5)add(3,f.pal[3],'#d8b060',.024);if(q(7)<.5)add(7,f.pal[3],pal[2],.010)}
 else if(f.body==='woman_a'){const w=q(5);if(w<.55)add(2,alt[0],alt[2],.018);else add(1,alt[1],pal[2])}
 else if(f.body==='woman_b'){const w=q(5);if(w<.35)add(1,alt[1],pal[2]);else if(w<.65)add(2,alt[0],alt[2],.018);if(q(6)<.6)add(4,S===2?'#b0a080':'#f6ead2',pal[1],.020)}
 else if(f.body==='elder'){add(q(5)<.5?6:2,alt[1],alt[2],.018)}
 else if(guard){add(5,f.pal[2],'#e8c878',.016);add(7,f.pal[3],'#d8b060',.012)}
 else if(kid&&q(5)<.6)add(q(6)<.5?1:3,alt[1],pal[2]);
 if(me){lay.length=0;add(6,['','#2f5f9e','#34506a','#5f86b0'][S],['','#f0c868','#b98a48','#f0d8a0'][S],.015);add(3,'#6a4326','#e0b860',.026);add(7,'#6a4326','#e0b860',.011)}
 f.fit={pat:me||guard?0:pat,size:(S===3?.42:.8)+q(8)*(S===3?.25:.7),bord:me?2:pat===4?2:q(9)<.7?1+Math.floor(q(10)*2):0,c:pal[1],d:pal[2],lay};if(me){f.fit.c='#2f5f9e';f.fit.d='#e9c264'}return f}
const hairTone=c=>{const k=new T.Color(c),h={};k.getHSL(h);if(S===2)k.setHSL(h.h,h.s*.72,h.l*.86);if(S===3)k.setHSL(h.h,h.s*.82,Math.min(.82,h.l*1.06+.02));return'#'+k.getHexString()};

// ---------------- the town: same houses, dressed for each look
export const WARP=S===3?`vec3 warp(vec3 p){float y=max(p.y-.4,0.);vec3 o=vec3(sin(p.z*.31+p.x*.11)*.115*y+sin(p.x*.9+p.y*.7)*.05*min(y,1.),sin(p.x*.55+p.z*.43)*.20*min(y*.4,1.)+sin(p.x*1.3+p.z*1.1)*.035*min(y*.4,1.),cos(p.x*.29-p.z*.13)*.115*y+sin(p.z*.9+p.y*.6)*.05*min(y,1.));return p+o;}`:'';
export const HOUSEPAINT=[null,
 {thatch:'#ffe2a0',tile:'#f59a84',shingle:'#a8b8dc',plaster:'#fff6e4',timber:'#c99b80',planks:'#eccfae',stone:'#dfe2ee',leaf_oak:'#d2ffa0',leaf_birch:'#f0ffae',leaf_fir:'#a0ecc0',bark:'#d9b09a'},
 {thatch:'#c8a878',tile:'#b8705a',shingle:'#7e8794',plaster:'#e6d3ae',timber:'#94705a',planks:'#b8916c',stone:'#c2bcb0',leaf_oak:'#a8b060',leaf_birch:'#cdb860',leaf_fir:'#6f9080',bark:'#a88468'},
 {thatch:'#f6d290',tile:'#ec9a78',shingle:'#9fb0b8',plaster:'#fbeccd',timber:'#c89a72',planks:'#e8c294',stone:'#dcd4c6',leaf_oak:'#bcd48a',leaf_birch:'#e2dc8c',leaf_fir:'#8cc0a0',bark:'#caa080'}][S];
// t.rgb is the picture's colour; what comes back is that surface in the chosen look
export const SURF=`
float wh3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float wn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(wh3(i),wh3(i+vec3(1,0,0)),f.x),mix(wh3(i+vec3(0,1,0)),wh3(i+vec3(1,1,0)),f.x),f.y),mix(mix(wh3(i+vec3(0,0,1)),wh3(i+vec3(1,0,1)),f.x),mix(wh3(i+vec3(0,1,1)),wh3(i+vec3(1,1,1)),f.x),f.y),f.z);}
varying vec3 vW,vWN;
vec3 surf(vec3 t,vec3 soft,int K){float big=wn(vW*.55),mid=wn(vW*2.1+5.),up=clamp(vWN.y,0.,1.),low=smoothstep(1.4,.0,vW.y-.2+mid*.5);
`+[``,`
 vec3 c=mix(soft,t,.42);c*=mix(.90,1.10,big);
 if(K==1){float id=wh3(vec3(floor(vW.x*2.6),floor(vW.y*5.),floor(vW.z*2.6)));c*=mix(vec3(.88,.86,.94),vec3(1.10,1.05,.98),id);c=mix(c,c*vec3(.72,.92,.70),.45*smoothstep(.62,.80,mid*.6+big*.5));}
 if(K==2)c=mix(c*1.04,c*vec3(.90,.84,.78),low*.55);
 if(K==3)c*=mix(vec3(.94,.94,1.04),vec3(1.08,1.02,.94),mid);
 return c;}`,`
 float st=wn(vec3(vW.x*3.,vW.y*13.,vW.z*3.)+2.),st2=wn(vec3(vW.x*14.,vW.y*4.,vW.z*14.)+9.);vec3 c=mix(soft,t,.62);c*=.74+.30*st+.24*st2;c=mix(c,c*mix(vec3(1.16,.94,.74),vec3(.78,.96,1.16),big),.55);
 if(K==1){c=mix(c,vec3(.20,.24,.09),.62*smoothstep(.56,.72,mid*.55+big*.55));}
 if(K==2){float run=wn(vec3(vW.x*5.,vW.y*.5,vW.z*5.));c*=mix(1.,.70,smoothstep(.55,.85,run)*.8);c=mix(c,c*vec3(.55,.52,.44),low*.75);}
 if(K==3)c=mix(c,vec3(.20,.24,.10)*(.6+st),low*.35*step(.5,mid));
 return c*.96;}`,`
 vec3 c=mix(soft,t,.16);c*=mix(.86,1.12,big)*mix(.95,1.05,mid);
 if(K==1)c=mix(c,vec3(.36,.46,.20),.40*smoothstep(.60,.76,mid*.55+big*.5));
 if(K==2)c=mix(c*1.03,c*vec3(.86,.78,.68),low*.6);
 return c;}`][S];
export const KIND={tile:1,shingle:1,thatch:1,plaster:2,stone:3};
