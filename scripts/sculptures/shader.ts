export const shader = (form: string, step: number) => `#version 300 es
precision highp float; precision highp int;
uniform vec2 R; uniform float seed, turn, zoom; uniform vec3 bg; uniform vec2 tilt;
out vec4 o;
const float PI=3.14159265;
struct Mat{ vec3 alb; float rough; float metal; float coat; float glow; };
uvec4 st; void pcg(){ st=st*1664525u+1013904223u; st.x+=st.y*st.w; st.y+=st.z*st.x; st.z+=st.x*st.y; st.w+=st.y*st.z; st^=st>>16u; st.x+=st.y*st.w; st.y+=st.z*st.x; st.z+=st.x*st.y; st.w+=st.y*st.z; }
vec2 rnd(){ pcg(); return vec2(st.xy)/4294967296.; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float box2(vec2 p,vec2 b){ vec2 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
float box3(vec3 p,vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
// Four nearest points of a spherical Fibonacci lattice (Keinert et al. 2015).
float FN[4];
vec3 fibP(float i,float n){ float ph=2.*PI*fract(i*.61803398875); float c=1.-(2.*i+1.)/n; return vec3(cos(ph)*sqrt(1.-c*c),sin(ph)*sqrt(1.-c*c),c).xzy; }
vec4 fib(vec3 p_,float n){ vec3 p=p_.xzy; float phi=min(atan(p.y,p.x),PI),c=p.z; float k=max(2.,floor(log(n*PI*sqrt(5.)*(1.-c*c))/log(2.61803398875))); float Fk=pow(1.61803398875,k)/sqrt(5.); vec2 F=vec2(round(Fk),round(Fk*1.61803398875)); vec2 ka=2.*F/n; vec2 kb=2.*PI*(fract((F+1.)*.61803398875)-.61803398875); mat2 iB=mat2(ka.y,-ka.x,kb.y,-kb.x)/(ka.y*kb.x-ka.x*kb.y); vec2 cc=floor(iB*vec2(phi,c-(1.-1./n))); for(int s=0;s<4;s++){ vec2 uv=vec2(float(s-2*(s/2)),float(s/2)); float i=dot(F,uv+cc); FN[s]=clamp(i,0.,n-1.); } return vec4(0.); }
${form}
mat3 rot; 
vec2 scene(vec3 p){ return map(rot*p); }
vec3 nrm(vec3 p){ vec2 e=vec2(1,-1)*.0007; return normalize(e.xyy*scene(p+e.xyy).x+e.yyx*scene(p+e.yyx).x+e.yxy*scene(p+e.yxy).x+e.xxx*scene(p+e.xxx).x); }
bool hit(vec3 ro,vec3 rd,out float t,out float id){ float b=dot(ro,rd),c=dot(ro,ro)-3.6,h=b*b-c; if(h<0.) return false; h=sqrt(h); if(-b+h<0.) return false; t=max(-b-h,0.); float T=-b+h; for(int i=0;i<220;i++){ vec2 s=scene(ro+rd*t); if(s.x<.0006){id=s.y;return true;} t+=s.x*${step.toFixed(3)}; if(t>T) break; } return false; }
float soft(vec3 d,vec3 c,vec3 u,vec2 s){ vec3 r=normalize(cross(u,c)),v=cross(c,r); float z=dot(d,c); if(z<0.) return 0.; vec2 q=abs(vec2(dot(d,r),dot(d,v))/z)-s; float e=length(max(q,0.))+min(max(q.x,q.y),0.); return smoothstep(.08,-.08,e); }
vec3 env(vec3 d){
  vec3 floorc=bg*.3, sky=mix(bg,vec3(1.),.5)*.4;
  vec3 c=mix(floorc,sky,smoothstep(-.7,.7,d.y));
  c+=vec3(1.,.97,.92)*6.5*soft(d,normalize(vec3(-.62,.7,.62)),vec3(0,1,0),vec2(.42,.5));
  c+=vec3(.92,.96,1.)*3.6*soft(d,normalize(vec3(.95,.25,-.15)),vec3(0,1,0),vec2(.2,.85));
  c+=vec3(1.)*2.4*soft(d,normalize(vec3(0.,1.,-.35)),vec3(1,0,0),vec2(.7,.35));
  c+=vec3(1.)*1.1*soft(d,normalize(vec3(-.9,-.1,.1)),vec3(0,1,0),vec2(.1,.8));
  return c;
}
vec3 lobe(vec3 n,float a){ vec2 u=rnd(); float ph=2.*PI*u.x,c=sqrt((1.-u.y)/(1.+(a*a-1.)*u.y)),s=sqrt(1.-c*c); vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))),b=cross(n,t); return normalize(t*cos(ph)*s+b*sin(ph)*s+n*c); }
vec3 cosdir(vec3 n){ vec2 u=rnd(); float ph=2.*PI*u.x,z=2.*u.y-1.,r=sqrt(1.-z*z); return normalize(n+.999*vec3(r*cos(ph),r*sin(ph),z)); }
void main(){
  st=uvec4(uint(gl_FragCoord.x),uint(gl_FragCoord.y),uint(seed),uint(seed)*7919u+17u); pcg();pcg();
  float a=turn,cx=cos(tilt.x),sx=sin(tilt.x),ca=cos(a+tilt.y),sa=sin(a+tilt.y);
  rot=mat3(ca,0,-sa,0,1,0,sa,0,ca)*mat3(1,0,0,0,cx,-sx,0,sx,cx);
  vec2 uv=(gl_FragCoord.xy+rnd()-.5-.5*R)/R.y*2.;
  vec3 ro=vec3(0,0,9.), rd=normalize(vec3(uv*1.72/zoom,-9.));
  vec3 col=vec3(0.),thr=vec3(1.); float alpha=0.;
  for(int b=0;b<6;b++){
    float t,id; if(!hit(ro,rd,t,id)){ if(b>0) col+=thr*env(rd); break; }
    if(b==0) alpha=1.;
    vec3 p=ro+rd*t,n=nrm(p); if(dot(n,rd)>0.) n=-n; Mat m=mat(id,rot*p);
    float rr=max(m.rough*m.rough,.003); vec3 h=lobe(n,rr); float vh=max(dot(-rd,h),0.);
    vec3 F0=mix(vec3(.045),m.alb,m.metal); vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
    if(m.metal>.5){ rd=reflect(rd,h); if(dot(rd,n)<0.) rd=cosdir(n); thr*=F; }
    else { float f=clamp(F.x*m.coat,0.,1.); float q=clamp(f,.12,.9); if(rnd().x<q){ rd=reflect(rd,h); if(dot(rd,n)<0.) break; thr*=f/q; } else { rd=cosdir(n); thr*=m.alb*(1.-f)/(1.-q); } }
    ro=p+n*.0025; float mx=max(thr.x,max(thr.y,thr.z)); if(b>2){ if(rnd().x>mx) break; thr/=mx; }
  }
  o=vec4(min(col,vec3(9.)),alpha);
}`;

// `plain` keeps every colour as it is, for official logos. Without it the picture gets the richer look of film.
export const resolve = (plain?: boolean) => `#version 300 es
precision highp float; uniform sampler2D T; uniform float n; out vec4 o;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec4 c=texelFetch(T,ivec2(gl_FragCoord.xy),0)/n; float a=c.a; vec3 k=a>0.?c.rgb/a:vec3(0.);
  ${plain ? "k*=.86; float m=max(k.r,max(k.g,k.b)); if(m>.7) k*=(.7+.3*(1.-exp((.7-m)/.3)))/m;" : "k=aces(k*.6); float l=dot(k,vec3(.2126,.7152,.0722)); k=clamp(mix(vec3(l),k,1.24),0.,1.);"} k=pow(k,vec3(1./2.2)); o=vec4(k*a,a); }`;
