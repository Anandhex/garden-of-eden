// Written by tools/port.py from the maker's own shader, so the maker and the game draw alike. Change it there.
float4 e1,e2,b1,b2,m1,x1,x2,lv,lw;float3 c1,c2,hc,lc,sc;
static float PX;static float4 AC;
void put(float3 c,float m){m=clamp(m,0.,1.);float n=m+AC.a*(1.-m);AC=float4(n>1e-5?(c*m+AC.rgb*AC.a*(1.-m))/n:c,n);}
float st(float d,float w){return smoothstep(w,-w,d/PX);}float h1(float2 p){return frac(sin(dot(p,float2(127.1,311.7)))*43758.5453);}
void face(float2 P){PX=max(fwidth(P.x),fwidth(P.y));AC=((float4)(0.));float X=P.x,Z=P.y,ax=abs(X),sg=X<0.?-1.:1.;float3 ink=float3(.13,.08,.08),ln=sc*float3(.62,.40,.40);
 float ex=e1.x,ez=e1.y,ew=e1.z,eh=e1.w,tilt=e2.x,lid=e2.y,lash=e2.z,fem=x2.w,ang=lw.x,sad=lw.y;
 put(float3(.96,.45,.40)*lerp(((float3)(1.)),sc,.35),x1.x*.50*exp(-sq((ax-.047)/.015)-sq((Z+.032)/.0085)));
 for(int q=0;q<3;q++){float d=abs((ax-.041-.006*float(q))+(Z+.032)*.5)-.0004;put(float3(.80,.32,.30),x1.x*.45*st(max(d,abs(Z+.032)-.0035),1.));}
 if(x1.y>0.){for(int q=0;q<16;q++){float2 c=float2(.012+.052*h1(float2(q,1.)),-.016-.030*h1(float2(q,2.)));c.x*=(q%2==0?1.:-1.);put(ln*float3(1.1,.95,.8),x1.y*.8*st(length(P-c)-.0011-.0006*h1(float2(q,3.)),.8));}}
 put(ln*1.15,.30*exp(-sq(X/.006)-sq((Z+.028)/.004)));put(ln,.75*st(max(abs(ax*.6-.0030+(Z+.0335)*.2)-.0011,abs(Z+.0338)-.0005),1.));
 if(x1.w>0.)put(lerp(hc*.5,float3(.35,.30,.33),.5),x1.w*smoothstep(-.044,-.064,Z)*smoothstep(.066,.040,ax)+x1.w*.6*st(abs(Z+.049)-.0035,3.)*smoothstep(.016,.008,ax));
 float t=(ax-ex)/ew,at_=min(abs(t),1.),tt=clamp(t,-1.,1.),li=lid*.42,zz=Z-ez-tilt*(ax-ex);
 float U0=eh*.60*(1.-pow(max(at_,0.),b2.z))*(1.-li)-ang*.0035*(1.-tt)*.5-sad*.003*(1.+tt)*.5,L0=-eh*.46*(1.-pow(max(at_,0.),3.2)),cy=lerp(-.0030*(1.-tt*tt),.0062*(1.-tt*tt)-.003,lv.z),U=lerp(U0,cy,lv.x),D=lerp(L0+lv.z*.002*(1.-tt*tt),cy,lv.x);
 float op=1.-lv.x,m=st(max(max(zz-U,D-zz),(abs(t)-1.)*ew),1.)*step(.06,op);
 float3 wh=float3(.97,.965,.96)*lerp(1.,.76,smoothstep(-.0065,-.0010,zz-U));if(b2.w>0.)wh=lerp(wh,float3(.10,.09,.12),b2.w);put(wh,m);
 float cx=X-sg*(ex-.0008)-lv.w*.0032,iz=zz-.0004;float rx=ew*.58*e2.w,ry=eh*.60*e2.w,e=length(float2(cx/rx,iz/ry)),g=smoothstep(-1.,.9,iz/ry);float3 I=lerp(c2,c1,g);I*=1.-.55*smoothstep(.05,.75,iz/ry);I=lerp(I,c2*1.12,.8*(1.-smoothstep(0.,1.,length(float2(cx/rx/.62,(iz/ry+.60)/.42)))));I*=1.-.62*smoothstep(.80,.92,e);
 float im=st((e-1.)*rx,1.)*m;put(min(I,((float3)(1.))),im);put(c1*.16,st((length(float2(cx/rx/.40,(iz/ry-.02)/.46))-1.)*rx*.4,1.5)*im*.95);if(b2.w>0.)put(c2*1.5,im*b2.w*.8);
 put(((float3)(1.)),st(length(float2(cx+.0036,iz-.0040)/float2(.0031,.0036))*.003-.003,1.)*m);put(((float3)(1.)),.75*st(length(float2(cx-.0040,iz+.0045)/float2(.0016,.0017))*.0015-.0015,1.)*im);
 float wl=1.+.16*lash,th=(.0013+.0016*pow(max(clamp((tt+1.)*.5,0.,1.),0.),1.3))*lash;float Lu=U+(t>1.?(t-1.)*ew*lerp(.10,.55,fem)*op:0.),t2=t>1.?th*clamp(1.-(t-1.)/(wl-1.+1e-5),0.,1.):th*pow(max(clamp((t+1.06)/.35,0.,1.),0.),.6);put(lerp(ink,hc*.35,.35),st(max(abs(zz-Lu)-t2,(abs(t)-wl)*ew),1.1));
 if(fem>.4&&op>.4)for(int q=0;q<2;q++){float b=q==0?.72:.98,l=q==0?.0052:.0060,ub=eh*.60*(1.-pow(max(min(b,.97),0.),b2.z))*(1.-li),d=abs((ax-(ex+ew*b))-(zz-ub)*.95)-.0009*clamp(1.-(zz-ub)/l,0.,1.);put(ink,st(max(d,max(ub-zz,zz-ub-l)),1.));}
 put(ln*.75,.75*op*st(max(abs(zz-D)-.00045*clamp(t+.6,0.,1.),(abs(t)-1.)*ew),1.));put(ln,.75*st(max(abs(zz-U0-.0050+lv.x*.0015)-.0005*sqrt(clamp(1.-t*t,0.,1.)),(abs(t)-.85)*ew),1.));
 float b=(ax-b2.y)/b2.x,bz=b1.z+lv.z*.003+lv.y*.001-ang*.006*(1.-b)+ang*.003*b+sad*.005*(1.-b)-sad*.003*b+.0052*b1.w*sin(3.14159*clamp(b*.75+.12,0.,1.))+b1.y*(b-.3)*.012,bt=.0029*b1.x*pow(max(clamp(1.-b,0.,1.),0.),.55)*clamp(b*9.+.5,0.,1.);put(hc*lerp(.62,.92,x1.z),st(max(abs(Z-bz)-bt,max(-b,b-1.)*.04),1.1));
 float mw=m1.x,mz=m1.y,o=lv.y,sm=m1.z*(1.-ang)+lv.z*.6-ang*.6-sad*.9,u=X/(mw*(1.+.25*lv.z-.2*o));float3 mk=lc*float3(.52,.42,.42);
 if(m1.w>.02&&o<.9){float q=clamp(1.-u*u,0.,1.);put(lc,m1.w*.62*st(max(max(Z-mz-sm*.0022*u*u-.0024*m1.w*q*(1.-.35*exp(-u*u*18.)),mz-Z+sm*.0022*u*u-.0034*m1.w*q),(abs(u)-1.)*mw),1.6));}
 float ob=max(o,lv.z>.55?(lv.z-.55)*1.6:0.);
 if(ob<.06){float d=abs(Z-mz-sm*.0045*u*u+sm*.0012)-.00075*clamp(1.2-u*u,0.,1.);put(mk,st(max(d,(abs(u)-1.)*mw),1.));put(ln*1.15,.40*exp(-sq(X/.0045)-sq((Z-mz+.0050)/.0010)));}
 else{float r1=lerp(mw*.78,mw*1.10,lv.z),r2=.0100*ob,v=X/r1,tp=lerp(.0030*ob*(1.-v*v),.0012*v*v+.0010,lv.z),lo=-r2*sqrt(clamp(1.-v*v,0.,1.)),d=max(max(Z-mz-tp,lo-(Z-mz)),(abs(v)-1.)*r1);put(float3(.40,.13,.13),st(d-.0006,1.));put(float3(.60,.20,.19),st(d,1.));put(float3(.93,.52,.48),st(max(d,length(float2(X/.006,(Z-mz+r2*.95)/.0040))*.004-.004),1.2));if(lv.z>.4||ob>.6)put(float3(.98,.97,.95),st(max(d,mz-Z-.0022),1.));}
 if(x1.z>0.){float A=x1.z;put(ln,.6*A*st(max(abs((ax-.020)-(-.036-Z)*.55)-.0005,max(Z+.036,-.056-Z)),1.4));put(ln,.5*A*st(max(abs(zz+eh*.46+.0050-.0015*t*t)-.0005,(abs(t)-.7)*ew),1.4));put(ln,.35*A*st(max(abs(Z-.041-.0015*cos(X*120.))-.0004,ax-.022),1.4));put(ln,.35*A*st(max(abs(Z-.048-.0015*cos(X*120.))-.0004,ax-.020),1.4));put(ln,.45*A*st(max(abs((zz-.001)-(ax-ex-ew*1.35)*.8)-.0004,abs(ax-ex-ew*1.45)-.004),1.4));}
 if(x2.x!=0.){float s=sign(x2.x),q=X*s,d=abs(q-.030-(Z)*.25)-.0011*(1.-abs(Z-.004)/.036);put(lerp(sc,float3(.75,.38,.36),.5),st(max(d,abs(Z-.004)-.034),1.)*step(.001,q));}
 if(x2.y!=0.)put(ln*.55,st(length(P-x2.yz)-.0013,1.));
}