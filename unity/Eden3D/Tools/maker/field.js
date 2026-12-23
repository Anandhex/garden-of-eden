// Smooth bodies from simple shapes: tapered capsules and ellipsoids blended together, then meshed. No libraries, runs in a page or in node.
const {min,max,abs,sqrt,floor,ceil,exp,PI,sin,cos,hypot}=Math;
export const V={add:(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s],sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul:(a,s)=>[a[0]*s,a[1]*s,a[2]*s],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len:a=>hypot(a[0],a[1],a[2]),norm:a=>{const l=hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]},mix:(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]};
export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
export const bez=(a,b,c,d,n)=>Array.from({length:n},(_,i)=>{const t=i/(n-1),u=1-t;return[0,1,2].map(k=>u*u*u*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t*t*t*d[k])});
export function rng(seed){let s=(seed*2654435761+1013904223)>>>0;return(a=0,b=1)=>{s=(s+0x6D2B79F5)>>>0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return a+(b-a)*((t^t>>>14)>>>0)/4294967296}}
function dist(p,x,y,z){
  if(p.t===0){ // tapered capsule, optionally squashed across
    const q=p.sx!==1?(x-p.a[0])/p.sx+p.a[0]:x,sy=p.sy,yy=sy!==1?(y-p.a[1])/sy+p.a[1]:y,ax=q-p.a[0],ay=yy-p.a[1],az=z-p.a[2];let h=(ax*p.d[0]+ay*p.d[1]+az*p.d[2])*p.i;h=h<0?0:h>1?1:h;
    const r=p.ra+(p.rb-p.ra)*h;return(hypot(ax-p.d[0]*h,ay-p.d[1]*h,az-p.d[2]*h)-r)*p.s;
  }
  let a=x-p.a[0],b=y-p.a[1],c=z-p.a[2];if(p.m){const m=p.m,A=m[0]*a+m[1]*b+m[2]*c,B=m[3]*a+m[4]*b+m[5]*c,C=m[6]*a+m[7]*b+m[8]*c;a=A;b=B;c=C}
  const r=p.r,k0=hypot(a/r[0],b/r[1],c/r[2]),k1=hypot(a/(r[0]*r[0]),b/(r[1]*r[1]),c/(r[2]*r[2]));return k0<1e-6?-min(r[0],r[1],r[2]):k0*(k0-1)/k1;
}
export class Field{
  constructor(){this.P=[]}
  cone(a,b,ra,rb,o={}){const d=V.sub(b,a),sx=o.sx??1,sy=o.sy??1,D=[d[0]/(sx||1),d[1]/sy,d[2]];const p={t:0,a,b,d:D,i:1/(V.dot(D,D)||1e-9),ra,rb,sx,sy,s:min(1,sx,sy),k:.05,bone:0,...o,mat:o.mat||0,sx,sy};p.c=V.mix(a,b,.5);p.R=V.len(d)/2+max(ra,rb)*max(1,sx,sy);this.P.push(p);return p}
  ball(a,r,o={}){if(!Array.isArray(r))r=[r,r,r];let m=null;const e=o.rot;if(e){const[cx,sx,cy,sy,cz,sz]=[cos(e[0]),sin(e[0]),cos(e[1]),sin(e[1]),cos(e[2]),sin(e[2])];/* Rz*Ry*Rx, inverse = transpose */const M=[cz*cy,cz*sy*sx-sz*cx,cz*sy*cx+sz*sx,sz*cy,sz*sy*sx+cz*cx,sz*sy*cx-cz*sx,-sy,cy*sx,cy*cx];m=[M[0],M[3],M[6],M[1],M[4],M[7],M[2],M[5],M[8]]}
    const p={t:1,a,r,m,k:.05,bone:0,...o,mat:o.mat||0};p.c=a;p.R=max(...r);this.P.push(p);return p}
  at(x,y,z,L=this.P){let d=1e9;for(let i=0;i<L.length;i++){const p=L[i],e=dist(p,x,y,z),k=p.k;if(p.cut){const g=max(k-abs(-e-d),0)/k;d=max(d,-e)+g*g*k*.25}else if(d>1e8)d=e;else{const g=max(k-abs(d-e),0)/k;d=min(d,e)-g*g*k*.25}}return d}
  grad(x,y,z,h,L){const a=this.at(x+h,y-h,z-h,L),b=this.at(x-h,y-h,z+h,L),c=this.at(x-h,y+h,z-h,L),d=this.at(x+h,y+h,z+h,L);return V.norm([a-b-c+d,-a-b+c+d,-a+b-c+d])}
  // from o along d, the outermost point of the surface within far
  hit(o,d,far,L){let t=far;for(let i=0;i<60;i++){const e=this.at(o[0]+d[0]*t,o[1]+d[1]*t,o[2]+d[2]*t,L);if(e<1e-4||t<=0)break;t-=e*.9}t=max(t,0);return V.add(o,d,t)}
  onto(p,lift=0,L){let q=p.slice();for(let i=0;i<6;i++){const e=this.at(...q,L)-lift,g=this.grad(...q,.002,L);q=V.add(q,g,-e*.9)}return q}
  mesh(cell,nb,P=this.P){
    let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(const p of P)if(!p.cut){for(let i=0;i<3;i++){const r=p.t===0?null:p.R;const l=r?p.a[i]-r:min(p.a[i]-p.ra*max(1,p.sx,p.sy),p.b[i]-p.rb*max(1,p.sx,p.sy)),h=r?p.a[i]+r:max(p.a[i]+p.ra*max(1,p.sx,p.sy),p.b[i]+p.rb*max(1,p.sx,p.sy));lo[i]=min(lo[i],l);hi[i]=max(hi[i],h)}}
    const B=7,bs=B*cell,hd=bs*.8661;lo=lo.map(v=>v-cell*2);const N=[0,1,2].map(i=>ceil((hi[i]+cell*2-lo[i])/bs)),nx=N[0]*B+1,ny=N[1]*B+1,id=new Map(),X=[],NN=[],T=[],lists=[];
    const key=(i,j,k)=>i+nx*(j+ny*k),S=B+1,val=new Float32Array(S*S*S);const quads=[];
    for(let bz=0;bz<N[2];bz++)for(let by=0;by<N[1];by++)for(let bx=0;bx<N[0];bx++){
      const cx=lo[0]+(bx+.5)*bs,cy=lo[1]+(by+.5)*bs,cz=lo[2]+(bz+.5)*bs;let best=1e9;const ds=[];for(const p of P){const e=dist(p,cx,cy,cz);ds.push(e);if(!p.cut&&e<best)best=e}
      if(best>hd*1.3+.02)continue;const L=[];for(let i=0;i<P.length;i++){const p=P[i];if(p.cut?ds[i]<hd*1.25+p.k:ds[i]<best+2*hd*1.1+p.k*1.2)L.push(p)}
      let neg=0,pos=0;for(let k=0;k<S;k++)for(let j=0;j<S;j++)for(let i=0;i<S;i++){const v=this.at(lo[0]+(bx*B+i)*cell,lo[1]+(by*B+j)*cell,lo[2]+(bz*B+k)*cell,L);val[i+S*(j+S*k)]=v;v<0?neg++:pos++}
      if(!neg||!pos)continue;const li=lists.push(L)-1;
      for(let k=0;k<B;k++)for(let j=0;j<B;j++)for(let i=0;i<B;i++){
        let m=0,sx=0,sy=0,sz=0,c=0;const o=i+S*(j+S*k),v=[];for(let q=0;q<8;q++){const w=val[o+(q&1)+S*((q>>1&1)+S*(q>>2))];v.push(w);if(w<0)m|=1<<q}
        if(m===0||m===255)continue;for(let a=0;a<8;a++)for(let e=0;e<3;e++){const b=a|1<<e;if(b===a)continue;if((v[a]<0)!==(v[b]<0)){const t=v[a]/(v[a]-v[b]);sx+=(a&1)+(e===0?t:0);sy+=(a>>1&1)+(e===1?t:0);sz+=(a>>2)+(e===2?t:0);c++}}
        const gi=bx*B+i,gj=by*B+j,gk=bz*B+k;let p=[lo[0]+(gi+sx/c)*cell,lo[1]+(gj+sy/c)*cell,lo[2]+(gk+sz/c)*cell];
        let g=this.grad(p[0],p[1],p[2],cell*.5,L);const e=this.at(p[0],p[1],p[2],L);p=V.add(p,g,-clamp(e,-cell*.6,cell*.6)*.9);g=this.grad(p[0],p[1],p[2],cell*.6,L);
        id.set(key(gi,gj,gk),X.length/3);X.push(...p);NN.push(...g);nb.push(li);
        for(let e=0;e<3;e++)if((v[0]<0)!==(v[1<<e]<0))quads.push(gi,gj,gk,e,v[0]<0?1:0);
      }}
    for(let q=0;q<quads.length;q+=5){const g=[quads[q],quads[q+1],quads[q+2]],e=quads[q+3],u=(e+1)%3,w=(e+2)%3,G=(a,b)=>{const h=g.slice();h[u]-=a;h[w]-=b;return id.get(key(...h))},a=G(0,0),b=G(1,0),c=G(1,1),d=G(0,1);if(a===undefined||b===undefined||c===undefined||d===undefined)continue;quads[q+4]?T.push(a,b,c,a,c,d):T.push(a,c,b,a,d,c)}
    return{X,N:NN,T,lists,dist};
  }
}
