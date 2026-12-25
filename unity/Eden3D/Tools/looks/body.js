// Turns the builder's numbers into a creature that stands, breathes, walks and blinks.
import*as T from'three';import{build}from'./forge.js';import{uniforms,paint,coat,ink,eye}from'./skin.js';import{Bust,headFor}from'./person.js';import{INKW}from'./style.js';
const F=(a,n,A=Float32Array)=>new T.BufferAttribute(a instanceof A?a:A.from(a),n);
const withers=r=>{const z=r.bones.find(b=>b.n==='chest').p[2];let t=0;for(let i=0,k=0;i<r.pos.length;i+=3,k+=4)if(!r.A[k]&&Math.abs(r.pos[i])<.05&&Math.abs(r.pos[i+2]-z+.12)<.05&&r.C[k+1]<.01)t=Math.max(t,r.pos[i+1]);return t||r.y0};
export class Creature extends T.Group{
  constructor(){super();this.u=uniforms();this.mC=coat(this.u);this.mI=ink(this.u);this.mE=eye(this.u);this.inner=new T.Group;this.add(this.inner);this.t=Math.random()*9;this.bl=2;this.act='stand'}
  set(g,o={}){
    this.g=g;const r=this.r=o.r||build(g,{...o,fly:this.act==='fly'});this.clearMesh();
    const geo=new T.BufferGeometry;geo.setAttribute('position',F(r.pos,3));geo.setAttribute('normal',F(r.nor,3));geo.setAttribute('aA',F(r.A,4));geo.setAttribute('aC',F(r.C,4));geo.setAttribute('skinIndex',F(r.SI,4,Uint16Array));geo.setAttribute('skinWeight',F(r.SW,4));geo.setIndex(F(r.idx,1,Uint32Array));
    const B=r.bones.map(b=>{const q=new T.Bone;q.name=b.n;return q});r.bones.forEach((b,i)=>{const p=b.q>=0?r.bones[b.q].p:[0,0,0];B[i].position.set(b.p[0]-p[0],b.p[1]-p[1],b.p[2]-p[2]);b.q>=0&&B[b.q].add(B[i]);B[i].userData.r=B[i].position.clone()});this.inner.add(B[0]);this.inner.updateMatrixWorld(true);const inv=r.bones.map(b=>new T.Matrix4().makeTranslation(-b.p[0],-b.p[1],-b.p[2])),sk=this.sk=new T.Skeleton(B,inv);this.b={};B.forEach(b=>this.b[b.name]=b);
    const mk=(g,m,s)=>{const q=new T.SkinnedMesh(g,m);q.bind(sk,new T.Matrix4);q.frustumCulled=false;q.castShadow=s;q.receiveShadow=s;this.inner.add(q);return q};this.mesh=mk(geo,this.mC,true);this.line=mk(geo,this.mI,false);this.line.visible=INKW>0;
    if(r.eyes.idx.length){const e=new T.BufferGeometry,n=r.eyes.pos.length/3;e.setAttribute('position',F(r.eyes.pos,3));e.setAttribute('normal',F(r.eyes.nor,3));e.setAttribute('loc',F(r.eyes.loc,3));e.setAttribute('skinIndex',F(r.eyes.si.flatMap(i=>[i,0,0,0]),4,Uint16Array));e.setAttribute('skinWeight',F(Array.from({length:n*4},(_,i)=>i%4?0:1),4));e.setIndex(r.eyes.idx);mk(e,this.mE,false)}
    this.size=new T.Vector3(r.hi[0]-r.lo[0],r.hi[1]-r.lo[1],r.hi[2]-r.lo[2]);
    // m is the height at the back (or the length of a snake or fish) in metres
    const ref=g.plan==='quad'?(g.upper==='person'?this.size.y:withers(r)):g.plan==='serpent'||g.plan==='fish'||g.plan==='seal'||g.plan==='frog'?(g.plan==='serpent'?2*g.len:this.size.z):g.plan==='spider'?this.size.z*.8:g.plan==='biped'?(r.head.at[1]+r.head.hs*.9):g.plan==='bird'&&g.wings==='membrane'&&g.fold<.3?this.size.x*.6:this.size.y;this.real=g.m/ref;this.bust=null;if(r.person&&o.f!==0){const f=this.f=o.f||headFor(g),b=this.bust=new Bust(f),p=r.person,k=p.hs/.100;b.o.scale.setScalar(k*(g.headS>1?1:1));b.o.position.set(0,p.hs*.10,-p.hs*.06);b.o.rotation.x=p.ti;this.b.head.add(b.o)}this.recolour(g);return r}
  recolour(g){this.g=g;paint(this.u,g,this.r)}
  clearMesh(){this.bust?.dispose();this.bust=null;for(const c of[...this.inner.children]){this.inner.remove(c);c.geometry?.dispose()}}
  dispose(){this.clearMesh();this.mC.dispose();this.mI.dispose();this.mE.dispose();this.sk?.dispose()}
  tick(dt){const t=this.t+=dt,b=this.b,g=this.g,s=Math.sin,c=Math.cos;if(!this.sk)return;this.bust?.face(dt);const R=(n,x=0,y=0,z=0)=>{const q=b[n];q&&q.rotation.set(x,y,z)};
    this.bl-=dt;if(this.bl<-.16)this.bl=1.6+Math.random()*4;this.u.el.value.z=this.bl<0?1-Math.abs(this.bl/.08+1):0;const lx=s(t*.37)*.6+s(t*.91)*.4,look=Math.abs(lx)>.35?lx:0;this.lk=(this.lk||0)+(look-(this.lk||0))*Math.min(1,dt*5);this.u.lk.value.set(this.lk,s(t*.5)*.3);
    const W=this.act==='walk',Y=this.act==='fly',br=s(t*2.0),w=t*(W?7.2/Math.sqrt(Math.max(.35,g.leg)):0),P=g.plan,I=b.root;I.position.y=I.userData.r.y;I.rotation.set(0,0,0);
    if(b.chest)b.chest.scale.setScalar(1+br*.010);if(b.head&&b.chest)0;
    R('head',s(t*.6)*.05+(W?s(w*2)*.04:0),this.lk*.35,s(t*.43)*.05);R('neck0',s(t*.7)*.03+(W?s(w*2+1)*.05:0),this.lk*.12);R('neck1',s(t*.7+1)*.03,this.lk*.12);R('jaw',g.gape>.05?s(t*1.3)*.05:0);R('earL',0,0,s(t*3)>.985?.35:0);R('earR',0,0,s(t*2.6+2)>.985?-.35:0);
    for(let i=0;i<6;i++)R('tail'+i,s(t*1.1+i*.5)*.03,s(t*(g.plan==='fish'?5:1.7)-i*.55)*(P==='fish'?.22:.11)*(1+i*.12)*(P==='bird'&&g.tail==='fan'?.3:1));
    if(P==='quad'){const A=W?.42/Math.pow(Math.max(.5,g.leg),.3):0;[['f','L',0],['f','R',Math.PI],['h','L',Math.PI*.5],['h','R',Math.PI*1.5]].forEach(([k,n,f])=>{const q=w+f,sw=s(q),li=Math.max(0,c(q));if(k==='f'){R('f0'+n,-sw*A);R('f1'+n,-li*A*1.1);R('f2'+n,li*A*2.0+0*sw)}else{R('h0'+n,-sw*A);R('h1'+n,li*A*1.1);R('h2'+n,-li*A*1.0)}});if(W){I.position.y+=Math.abs(s(w))*.012;R('spine',0,s(w)*.04);R('hips',0,-s(w)*.03,s(w)*.03)}
      if(g.upper==='person')arms(b,R,t,w,W,g)}
    if(P==='biped'){const A=W?.52:0;for(const[n,f]of[['L',0],['R',Math.PI]]){const q=w+f,sw=s(q),li=Math.max(0,c(q));R('l0'+n,-sw*A-li*A*.2);R('l1'+n,li*A*1.5+(b['l2'+n]?0:0));R('l2'+n,-li*A*.9)}if(W){I.position.y+=Math.abs(s(w))*.018-.008;R('hips',0,s(w)*.08,0)}arms(b,R,t,w,W,g);R('spine',br*.012,W?-s(w)*.10:0,W?0:s(t*.5)*.015)}
    if(P==='bird'){const A=W?.55:0;for(const[n,f]of[['L',0],['R',Math.PI]]){const q=w*1.3+f,sw=s(q),li=Math.max(0,c(q));R('l0'+n,-sw*A);R('l1'+n,li*A*1.0);R('l2'+n,-li*A*.9)}if(W&&b.neck0)b.neck0.rotation.x+=s(w*2.6)*.12}
    if(Y&&b.w0L){const f=s(t*(5.2/Math.max(.6,g.wing**.6)));const a=.10+f*.62,e=-.12+s(t*(5.2/Math.max(.6,g.wing**.6))-.9)*.45;R('w0L',0,0,a);R('w0R',0,0,-a);R('w1L',0,0,e);R('w1R',0,0,-e);R('w2L',0,0,e*.7);R('w2R',0,0,-e*.7);I.position.y+=.35-f*.05*g.wing;for(const n of['L','R']){if(P==='bird'){R('l0'+n,.7);R('l1'+n,.5)}else if(P==='quad'){R('f0'+n,-.5);R('f1'+n,.9);R('h0'+n,.7);R('h1'+n,.5)}else{R('l0'+n,.25);R('l1'+n,.5)}}}
    else if(b.w0L){const e=br*.018;R('w0L',0,0,e);R('w0R',0,0,-e);R('w1L',0,0,e);R('w1R',0,0,-e)}
    if(P==='serpent'){const k=W?1:.35,v=W?3.2:.9;for(let i=1;i<6;i++){R('s'+i,0,s(t*v+i*1.1)*.16*k);if(b['u'+i])R('u'+i,s(t*.8+i*.7)*.045,s(t*v*.7-i*1.0)*.09*k)}for(const n in b)if(n.startsWith('l0'))R(n,s(t*v*2+n.charCodeAt(2))*.25*k)}
    if(P==='fish'){I.position.y+=s(t*1.3)*.02;R('chest',0,s(t*5+.6)*-.05)}
    if(P==='spider')for(const[n,o]of[['L',0],['R',1]])for(let i=0;i<4;i++){const q=w*1.5+(i%2^o)*Math.PI,li=Math.max(0,c(q));const k=W?1:0;R('p0'+n+i,0,s(q)*.28*k*(o?-1:1),(o?-1:1)*li*.25*k);R('p1'+n+i,0,0,(o?-1:1)*(li*.12*k+(W?0:s(t*2+i*2+o)*.012)))}
    if(P==='frog'){const h=W?Math.max(0,s(t*3.2)):0;I.position.y+=h*.16;for(const n of['L','R']){R('h0'+n,h*.9);R('h1'+n,h*.9);R('f0'+n,h*.6)}}
    if(P==='seal'){R('hips',W?s(t*5)*.08:0);R('tail0',s(t*1.3)*.08);for(const n of['L','R'])R('f0'+n,0,0,(n==='L'?1:-1)*(W?s(t*5)*.25:br*.04))}
    if(P==='wisp'){I.position.y+=s(t*1.6)*.06;I.rotation.y=s(t*.5)*.2;for(let i=0;i<g.sparks;i++){const q=b['k'+i];if(q){const a=t*.9+i/g.sparks*6.283,r=.36*g.girth;q.position.set(s(a)*r,.75+s(t*1.7+i*2)*.13,c(a)*r)}}}
    if(this.pose)this.pose(b,t)}
}
function arms(b,R,t,w,W,g){const s=Math.sin;for(const[n,f,k]of[['L',Math.PI,1],['R',0,-1]]){const q=w+f;R('a0'+n,(W?-s(q)*.45:s(t*1.1+f)*.03)-(g.hunch||0)*.25,0,k*.05);R('a1'+n,-(W?.25+Math.max(0,s(q))*.4:.12+s(t*.9+f)*.03));R('a2'+n,0,0,0)}}
