// The 16 club sculptures, each as a distance function plus its materials.
// map(p) returns vec2(distance, material number). mat(id, p) fills the material.
export type Form = { bg: string; glsl: string; step?: number; tilt?: [number, number]; zoom?: number; /** The tilt of the small picture, when it differs. */ small?: [number, number] };

const M = (cases: string) => `Mat mat(float id, vec3 p){ Mat m = Mat(vec3(.8), .3, 0., 1., 0.); ${cases} return m; }`;

/** A club's official logo, raised out of a white disc on both sides. `L` is the field that render.mts makes from the logo file. */
export const LOGO: Omit<Form, "bg"> = { step: 0.8, tilt: [0.14, 0.4], small: [0.05, 0.1], zoom: 1.12, glsl: `
    uniform sampler2D L; uniform vec3 fit;
    vec4 ink(vec3 p){ return texture(L, fit.xy+vec2(p.z<0.?-p.x:p.x,-p.y)/1.3*fit.z)*vec4(1,1,1,1.3); }
    vec2 map(vec3 p){
      float r=length(p.xy), z=abs(p.z);
      float disc=box2(vec2(r,z),vec2(1.5,.17)-.06)-.06, rim=box2(vec2(r-1.45,z),vec2(.06,.235)-.045)-.045;
      vec2 w=vec2(ink(p).a,z-.225)+.014; float art=r>1.36?9.:min(max(w.x,w.y),0.)+length(max(w,0.))-.014;
      float body=smin(disc,rim,.05);
      return art<body?vec2(art,2.):vec2(body,1.);
    }${M(`if(id<1.5){m.alb=vec3(.96);m.rough=.22;}else{m.alb=ink(p).rgb;m.rough=.3;m.coat=.8;}`)}` };

export const FORMS: Record<string, Form> = {
  sequins: { bg: "#c81e5b", step: 0.8, glsl: `
    vec2 map(vec3 p){
      vec4 f = fib(normalize(p), 130.);
      float d = 9.;
      for(int i=0;i<4;i++){ vec3 n = fibP(FN[i],130.); vec3 up=normalize(n+vec3(0,.42,0)); vec3 q=p-n*1.32; float h=dot(q,up); vec2 w=vec2(length(q-up*h)-.215,abs(h)-.012); d=min(d,min(max(w.x,w.y),0.)+length(max(w,0.))-.018); }
      return vec2(min(d,length(p)-1.24),1.);
    }${M(`m.alb=vec3(.93,.16,.36); m.rough=.2; m.metal=1.; if(length(p)<1.26){m.alb=vec3(.5,.02,.12);}`)}` },

  tread: { bg: "#ad3519", step: 0.75, tilt: [0.32, 0.72], glsl: `
    vec2 map(vec3 p){
      float a=atan(p.y,p.x), r=length(p.xy);
      vec2 q=vec2(r-1.12,p.z);
      float tyre=box2(q,vec2(.27,.42)-.16)-.16;
      float n=26.; float s=sign(p.z); float aa=a+abs(p.z)*.55*1.+s*.06; float c=(fract(aa*n/6.28318)-.5)*6.28318/n*r;
      float groove=max(abs(abs(c)-.0)-.035, 1.25-r); tyre=smax(tyre,-groove,.02);
      tyre=smax(tyre,-max(abs(p.z)-.03,1.27-r),.02);
      vec3 h=p; float k=5.; float b=mod(a+3.14159/k,6.28318/k)-3.14159/k; vec2 sp=vec2(cos(b),sin(b))*r;
      float spoke=box3(vec3(sp.x-.47,sp.y,p.z-.12-.1*sp.x),vec3(.42,.085,.05)-.03)-.03;
      float hub=length(vec2(max(r-.17,0.),max(abs(p.z-.16)-.1,0.)))-.05;
      float rim=box2(vec2(r-.84,p.z),vec2(.035,.36)-.03)-.03;
      float metal=smin(min(spoke,rim),hub,.06);
      return tyre<metal?vec2(tyre,1.):vec2(metal,2.);
    }${M(`if(id<1.5){m.alb=vec3(.035);m.rough=.42;m.coat=.6;}else{m.alb=vec3(1.,.36,.16);m.rough=.16;m.metal=1.;}`)}` },

  waves: { bg: "#9fd6f1", step: 0.55, tilt: [0.42, 0.55], glsl: `
    vec2 map(vec3 p){
      float d=9.,id=1.;
      for(int i=0;i<7;i++){ float k=float(i); float y=p.y-(k-3.)*.32; float ph=k*.55;
        float w=.2*sin(p.x*2.4+ph)+.1*sin(p.z*2.9-ph*1.3+p.x);
        float rad=length(p.xz); float R0=1.42*sqrt(max(1.-pow((k-3.)/3.9,2.),0.));
        float s=max(abs(y-w)-.045,rad-R0)-.045; if(s<d){d=s;id=1.+k;} }
      return vec2(d,id);
    }${M(`float k=(id-1.)/6.; m.alb=mix(vec3(.02,.12,.62),vec3(.55,.9,1.),k); m.rough=.12; m.coat=1.;`)}` },

  rays: { bg: "#f7b21b", step: 0.75, glsl: `
    vec2 map(vec3 p){
      float r=length(p); fib(p/r,96.); float d=r-.62;
      for(int i=0;i<4;i++){ vec3 n=fibP(FN[i],96.); float L=1.18+.36*fract(FN[i]*.618034*7.); float h=clamp(dot(p,n),.4,L); d=min(d,length(p-n*h)-(.052+.035*smoothstep(.6,L,h))); }
      return vec2(d,1.);
    }${M(`m.alb=vec3(1.,.66,.2); m.rough=.17; m.metal=1.;`)}` },

  triangles: { bg: "#abe2c2", step: 0.85, tilt: [0.12, 0.4], zoom: 1.02, glsl: `
    vec2 map(vec3 p){
      p.y+=.5; float d=9.,s=1.; vec3 q=p/1.5;
      vec3 A=vec3(0,1,0),B=vec3(.9428,-.3333,0.),Cc=vec3(-.4714,-.3333,.8165),D=vec3(-.4714,-.3333,-.8165);
      for(int i=0;i<3;i++){ vec3 c=A; float m=dot(q-A,q-A),e; e=dot(q-B,q-B); if(e<m){m=e;c=B;} e=dot(q-Cc,q-Cc); if(e<m){m=e;c=Cc;} e=dot(q-D,q-D); if(e<m){c=D;} q=q*2.-c; s*=2.; }
      float t=max(max(dot(q,-A),dot(q,-B)),max(dot(q,-Cc),dot(q,-D)))-.3333;
      return vec2((t/s-.004)*1.5-.006,1.+clamp(p.y*.5+.2,0.,.99));
    }${M(`m.alb=mix(vec3(.02,.38,.22),vec3(.3,.86,.6),id-1.); m.rough=.16; m.coat=1.;`)}` },
  zigzag: { bg: "#581c4c", step: 0.6, tilt: [0.25, 0.6], glsl: `
    vec2 map(vec3 p){
      float a=p.y*.75; p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
      float P=.62; float yy=p.y; float t=abs(fract(yy/P+.25)-.5)*2.; float x=(t-.5)*1.7;
      float d=abs(p.x-x)*.345; d=max(d-.055,abs(p.z)-.62); d=max(d,abs(p.y)-1.38); d=max(d,abs(p.x)-.86);
      return vec2(d-.035,1.);
    }${M(`m.alb=vec3(.86,.42,.95); m.rough=.09; m.metal=1.;`)}` },

  bursts: { bg: "#f7b21b", step: 0.7, tilt: [0.1, 0.38], zoom: 1.08, glsl: `
    float cone(vec3 p,vec3 b,float r1,float r2){ float h=length(b); vec3 u=b/h; float y=dot(p,u); float x=length(p-u*y); float k=(r1-r2)/h,a=sqrt(1.-k*k); float d=dot(vec2(x,y),vec2(-k,a)); if(d<0.) return length(vec2(x,y))-r1; if(d>a*h) return length(vec2(x,y-h))-r2; return dot(vec2(x,y),vec2(a,k))-r1; }
    vec2 map(vec3 p){ vec3 q=p; q.z*=1.45; q.y+=.08; float d=9.; for(int i=0;i<5;i++){ float a=1.5708+float(i)*1.256637; d=smin(d,cone(q,vec3(cos(a),sin(a),0.)*1.16,.62,.2),.16); }
      float a=atan(p.y+.08,p.x), r=length(p.xy); float seam=.012*sin(a*5.+3.1416*.5)*0.; return vec2(d/1.45*1.2+seam,1.); }${M(`m.alb=vec3(1.,.3,.07); m.rough=.11; m.metal=1.;`)}` },
  brush: { bg: "#f8bcb6", step: 0.85, glsl: `
    vec4 B(int i){ return i==0?vec4(-.55,.35,.2,.72):i==1?vec4(.55,.5,-.1,.6):i==2?vec4(.3,-.5,.35,.68):i==3?vec4(-.5,-.62,-.25,.5):i==4?vec4(.95,-.15,.3,.34):i==5?vec4(-.05,1.12,.15,.32):i==6?vec4(-1.12,-.2,.1,.3):vec4(.75,-1.05,.1,.26); }
    vec2 map(vec3 p){ float d=9.; for(int i=0;i<8;i++){vec4 b=B(i); d=smin(d,length(p-b.xyz)-b.w,.2);} return vec2(d,1.); }
    Mat mat(float id, vec3 p){ Mat m=Mat(vec3(0.),.07,0.,1.,0.); float w=0.; for(int i=0;i<8;i++){ vec4 b=B(i); float k=exp(-14.*(length(p-b.xyz)-b.w)); vec3 c=i==0?vec3(.93,.1,.2):i==1?vec3(1.,.72,.05):i==2?vec3(.05,.2,.85):i==3?vec3(1.,.93,.88):i==4?vec3(1.,.4,.05):i==5?vec3(.05,.2,.85):i==6?vec3(1.,.72,.05):vec3(.93,.1,.2); m.alb+=c*k; w+=k; } m.alb/=w; return m; }` },

  checks: { bg: "#f5e24d", step: 0.95, tilt: [0.45, 0.72], glsl: `
    vec2 map(vec3 p){
      const float s=.72; vec3 c=clamp(round(p/s),-1.,1.); float d=9.,id=1.;
      for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=c+vec3(x,y,z); if(any(greaterThan(abs(g),vec3(1.1))))continue; if(g==vec3(1,1,1)||g==vec3(-1,1,1)||g==vec3(1,-1,1)||g==vec3(0,1,1))continue;
        float odd=mod(g.x+g.y+g.z+30.,2.); float k=box3(p-g*s,vec3(.335)-.09)-.09; if(k<d){d=k;id=1.+odd;} }
      return vec2(d,id);
    }${M(`if(id<1.5){m.alb=vec3(1.,.74,.02);}else{m.alb=vec3(.97,.94,.86);} m.rough=.16;`)}` },

  arches: { bg: "#0a6a72", step: 0.9, zoom: 0.94, tilt: [0.16, 0.5], glsl: `
    float arch(vec2 p,float w,float h){ p.x=abs(p.x); float R=w*1.55; float top=length(p-vec2(w-R,h))-R; return p.y>h?top:max(p.x-w,-p.y); }
    vec2 map(vec3 p){
      p.y+=1.18; float d=9.,id=1.;
      for(int i=0;i<4;i++){ float k=float(i); float w=1.12-k*.29,h=1.-k*.07; float o=arch(p.xy,w,h), in_=arch(p.xy+vec2(0,.3),w-.17,h+.3); float r=max(o,-in_); float dz=abs(p.z+.52-k*.36)-.155; vec2 q=vec2(r,dz)+.035; float s=min(max(q.x,q.y),0.)+length(max(q,0.))-.035; if(s<d){d=s;id=1.+k;} }
      vec3 b=p-vec3(0,-.09,0); float base=box3(b,vec3(1.22,.09,.8)-.04)-.04; if(base<d){d=base;id=6.;}
      float ball=length(p-vec3(0,.27,.62))-.27; if(ball<d){d=ball;id=7.;}
      return vec2(d,id);
    }${M(`m.alb=mix(vec3(.03,.5,.5),vec3(.65,.95,.88),clamp((id-1.)/3.,0.,1.)); m.rough=.24; if(id>5.5){m.alb=vec3(.02,.3,.33);} if(id>6.5){m.alb=vec3(1.,.62,.18);m.metal=1.;m.rough=.12;}`)}` },

  petals: { bg: "#4d5e17", step: 0.6, tilt: [0.85, 0.3], glsl: `
    vec2 map(vec3 p){
      float d=9.,id=1.; 
      for(int L=0;L<3;L++){ float k=float(L); float n=k<.5?9.:k<1.5?7.:5.; float a=atan(p.z,p.x)+k*.35; float s=6.28318/n; a=mod(a+s*.5,s)-s*.5; float r=length(p.xz); vec3 q=vec3(cos(a)*r,p.y,sin(a)*r);
        float up=.1+k*.52; float c=cos(up),sn=sin(up); q.xy=mat2(c,-sn,sn,c)*q.xy; float Lh=.72-k*.13; q.x-=Lh+.1; q.y-=.22*q.x*q.x-.05; 
        float e=length(q/vec3(Lh,.13,.4-k*.05)); float g=length(q/(vec3(Lh,.13,.4-k*.05)*vec3(Lh,.13,.4-k*.05))); float pd=e*(e-1.)/g; if(pd<d){d=pd;id=1.+k;} }
      float c0=length(p-vec3(0,.28,0))-.27; if(c0<d){d=c0;id=5.;}
      return vec2(d,id);
    }${M(`m.alb=id<1.5?vec3(.32,.55,.04):id<2.5?vec3(.68,.8,.16):vec3(.97,.95,.6); m.rough=.28; if(id>4.5){m.alb=vec3(1.,.55,.05);m.rough=.4;}`)}` },

  circuit: { bg: "#2440a8", step: 0.55, glsl: `
    vec2 map(vec3 p){
      float s=length(p)-1.38; vec3 q=p*4.1; float g=(abs(dot(sin(q),cos(q.zxy)))-.3)/6.; 
      float d=smax(s,g,.05); float core=length(p)-.72; return d<core?vec2(d,1.):vec2(core,2.);
    }${M(`if(id<1.5){ m.alb=mix(vec3(.75,.85,1.),vec3(.16,.32,1.),smoothstep(1.37,1.2,length(p))); m.rough=.2; m.metal=1.; } else { m.alb=vec3(1.,.5,.2); m.rough=.15; m.metal=1.; }`)}` },

  lanes: { bg: "#abe2c2", step: 0.95, tilt: [0.62, 0.5], glsl: `
    vec2 map(vec3 p){
      float d=9.,id=1.; p.y+=.32; vec2 e=vec2(p.x,p.z*1.0); float cap=length(vec2(max(abs(e.x)-.42,0.),e.y));
      for(int i=0;i<6;i++){ float k=float(i); vec2 q=vec2(cap-(.3+k*.145),p.y-(-.1+k*k*.034)); float s=length(max(abs(q)-vec2(.03,.1+k*.03),0.))-.036; if(s<d){d=s;id=1.+mod(k,2.);} }
      vec3 f=vec3(max(abs(p.x)-.42,0.),p.y+.24,p.z); float fl=max(length(f.xz)-.3,abs(f.y)-.03)-.03; if(fl<d){d=fl;id=3.;}
      float ball=length(p-vec3(.0,.12,.0))-.24; if(ball<d){d=ball;id=4.;}
      return vec2(d,id);
    }${M(`m.alb=id<1.5?vec3(.03,.42,.2):id<2.5?vec3(.96,.98,.94):id<3.5?vec3(.12,.65,.32):vec3(1.,.38,.08); m.rough=.2;`)}` },

  strings: { bg: "#c81e5b", step: 0.9, tilt: [0.75, 0.5], glsl: `
    vec2 map(vec3 p){
      float d=length(p)-.3,id=9.;
      for(int i=0;i<7;i++){ float k=float(i); float a=(k-3.)*.3,b=k*.898; vec3 q=p; q.xz=mat2(cos(b),-sin(b),sin(b),cos(b))*q.xz; q.yz=mat2(cos(a),-sin(a),sin(a),cos(a))*q.yz;
        float s=length(vec2(length(q.xz)-(.52+k*.15),q.y))-(.074-.003*k); if(s<d){d=s;id=1.+mod(k,2.);} }
      return vec2(d,id);
    }${M(`if(id<1.5){m.alb=vec3(1.,.66,.58);m.metal=1.;m.rough=.13;}else if(id<2.5){m.alb=vec3(.99,.36,.56);m.rough=.16;}else{m.alb=vec3(1.,.86,.8);m.metal=1.;m.rough=.08;}`)}` },
  scribble: { bg: "#24343d", step: 0.9, tilt: [0.35, 0.3], glsl: `
    vec3 C(float t){ float w=1.+.0*t; float r=.98+.4*cos(5.*t); return vec3(r*cos(2.*t),r*sin(2.*t),.5*sin(5.*t))*w; }
    vec2 map(vec3 p){
      float b=length(p)-1.7; if(b>.4) return vec2(b,1.);
      float d=9.,T=0.; vec3 a=C(0.); for(int i=1;i<=150;i++){ vec3 c=C(float(i)*6.28318/150.); vec3 pa=p-a,ba=c-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); vec3 e=pa-ba*h; float s=dot(e,e); if(s<d){d=s;T=(float(i)-1.+h)/150.;} a=c; }
      return vec2(sqrt(d)-.185,1.+T);
    }${M(`float k=fract((id-1.)*5.); m.alb=k<.5?vec3(.97,.98,.99):vec3(1.,.77,.08); m.rough=.1;`)}` },
  dots: { bg: "#9fd6f1", step: 0.95, glsl: `
    vec2 map(vec3 p){
      float r=length(p); fib(p/max(r,.001),40.); float d=r-.86,id=2.;
      for(int i=0;i<4;i++){ float f=FN[i]; float h=fract(f*.618034*5.+.1); vec3 n=fibP(f,40.); float rad=.17+.17*h; float s=length(p-n*(1.02+.12*h))-rad; if(s<d){d=s;id=1.+floor(fract(f*.387+.2)*4.);} }
      return vec2(d,id);
    }${M(`m.alb=id<1.5?vec3(.97,.98,1.):id<2.5?vec3(.05,.35,.9):id<3.5?vec3(.35,.72,.98):vec3(1.,.36,.2); m.rough=.09;`)}` },

  // Second set: objects that say what a club does.
  lens: { bg: "#0a6a72", step: 0.85, tilt: [0.16, 0.52], glsl: `
    vec2 map(vec3 p){
      float body=box3(p-vec3(0,-.08,0),vec3(1.3,.84,.4)-.2)-.2; float top=box3(p-vec3(0,.84,0),vec3(.42,.2,.28)-.1)-.1; body=smin(body,top,.12); vec2 r=vec2(body,1.);
      float band=box3(p-vec3(0,-.2,0),vec3(1.32,.42,.42)-.18)-.18; if(band<r.x) r=vec2(band,2.);
      vec3 q=p-vec3(0,-.12,.62); float R=length(q.xy); float barrel=box2(vec2(R,q.z),vec2(.74,.4)-.06)-.06; barrel=max(barrel,-(box2(vec2(R,q.z-.42),vec2(.56,.26)))); if(barrel<r.x) r=vec2(barrel,3.);
      float ring=length(vec2(R-.68,q.z-.4))-.075; if(ring<r.x) r=vec2(ring,4.);
      float glass=length(q-vec3(0,0,-.72))-1.06; glass=max(glass,R-.56); if(glass<r.x) r=vec2(glass,5.);
      float btn=length(vec2(length((p-vec3(.86,.8,0)).xz)-.0,max(abs(p.y-.8)-.1,0.)))-.17; if(btn<r.x) r=vec2(btn,6.);
      return r; }${M(`m.rough=.2; if(id<1.5){m.alb=vec3(.93,.95,.93);}else if(id<2.5){m.alb=vec3(.02,.36,.38);m.rough=.4;}else if(id<3.5){m.alb=vec3(.03);m.rough=.25;}else if(id<4.5){m.alb=vec3(1.,.62,.22);m.metal=1.;m.rough=.14;}else if(id<5.5){float R=length((p-vec3(0,-.12,0)).xy); m.alb=mix(vec3(.02,.0,.09),vec3(.12,.02,.4),smoothstep(.1,.5,R)); m.rough=.03;m.coat=2.6;}else{m.alb=vec3(1.,.2,.1);}`)}` },

  masks: { bg: "#f7b21b", step: 0.6, tilt: [0.06, 0.34], zoom: 1.02, glsl: `
    float arc(vec2 p,float R,float a){ p.x=abs(p.x); vec2 e=vec2(sin(a),cos(a)); return (e.y*p.x>e.x*p.y)?length(p-e*R):abs(length(p)-R); }
    float face(vec3 p,float smile){
      vec3 q=p; q.y*=q.y<0.?.84:1.; float sh=(length(q/vec3(.74,.86,.62))-1.)*.6; float d=abs(sh)-.05; d=smax(d,-p.z+.04,.05);
      vec2 e=vec2(abs(p.x)-.29,p.y-.17); float eye=smile>0.?arc(e+vec2(0,.12),.17,1.05)-.062:arc(vec2(e.x,-e.y)+vec2(0,.12),.17,1.05)-.062;
      float mouth=smile>0.?arc(vec2(p.x,-(p.y+.06)),.36,1.12)-.085:arc(vec2(p.x,p.y+.68),.34,1.05)-.075; float cut=min(eye,mouth); d=smax(d,-max(cut,-p.z),.03);
      float nose=length((p-vec3(0,-.02,.62))/vec3(.09,.2,.1))-1.; return smin(d,nose*.09,.07); }
    vec2 map(vec3 p){ vec3 a=p-vec3(-.52,.3,.32); a.xy=mat2(cos(.2),sin(.2),-sin(.2),cos(.2))*a.xy; vec3 b=p-vec3(.52,-.34,-.32); b.xy=mat2(cos(.18),-sin(.18),sin(.18),cos(.18))*b.xy; float A=face(a,1.),B=face(b,-1.); return A<B?vec2(A,1.):vec2(B,2.); }${M(`if(id<1.5){m.alb=vec3(.98,.96,.9);m.rough=.16;}else{m.alb=vec3(.86,.12,.04);m.rough=.16;}`)}` },

  book: { bg: "#f7b21b", step: 0.6, tilt: [0.72, 0.5], glsl: `
    vec2 map(vec3 p){ p.y+=.2; float x=abs(p.x); float c=.34*sin(clamp(x/1.3,0.,1.)*3.1)*exp(-x*.6)+.05; 
      float th=.2; float mid=c+.02; float pg=max(max(abs(p.y-mid)-th,x-1.24),abs(p.z)-.96); pg=max(pg,-(length(vec2(x,p.y-c-.42))-.24))-.02; vec2 r=vec2(pg,1.);
      float cv=max(max(abs(p.y-(c-.25))-.035,x-1.36),abs(p.z)-1.06)-.03; if(cv<r.x) r=vec2(cv,2.);
      vec3 q=p-vec3(.12,0,0); float rb=max(max(abs(p.y-mid-th-.03)-.012,abs(p.x-.34)-.09),abs(p.z-.2)-1.02)-.012; if(rb<r.x) r=vec2(rb,3.);
      if(p.y>mid&&x>.2&&x<1.06&&abs(p.z)<.7){ float L=abs(fract(p.z*4.2)-.5); if(L<.13&&abs(p.x-.34)>.14) r.y=4.; } return r; }${M(`m.alb=id<1.5?vec3(.99,.96,.88):id<2.5?vec3(.1,.13,.5):id<3.5?vec3(.9,.1,.12):vec3(.62,.58,.5); m.rough=id<1.5||id>3.5?.5:.2;`)}` },

  megaphone: { bg: "#24343d", step: 0.75, tilt: [0.1, 0.62], glsl: `
    vec2 map(vec3 p){ p.xy=mat2(cos(.32),sin(.32),-sin(.32),cos(.32))*p.xy; p.x-=.06; float R=length(p.yz); float x=p.x; float r0=mix(.34,1.02,pow(clamp((x+.35)/1.35,0.,1.),1.5)); float cone=(abs(R-r0)-.055)*.72; cone=smax(cone,abs(x-.32)-.7,.05); vec2 r=vec2(cone,1.);
      float rim=length(vec2(R-1.02,x-1.02))-.1; if(rim<r.x) r=vec2(rim,2.);
      float back=box2(vec2(R,x+.72),vec2(.4,.36)-.12)-.12; if(back<r.x) r=vec2(back,2.);
      float inn=length((p-vec3(.25,0,0))/vec3(1.,1.,1.))-.3; if(inn<r.x) r=vec2(inn,3.);
      vec3 h=p-vec3(-.55,-.82,0); h.xy=mat2(cos(.2),-sin(.2),sin(.2),cos(.2))*h.xy; float g=box3(h,vec3(.17,.44,.15)-.12)-.12; if(g<r.x) r=vec2(g,1.); return r; }${M(`m.rough=.15; m.alb=id<1.5?vec3(.97,.97,.96):id<2.5?vec3(.98,.24,.1):vec3(1.,.7,.12);`)}` },

  vinyl: { bg: "#9fd6f1", step: 0.8, tilt: [0.5, 0.62], glsl: `
    vec2 map(vec3 p){ vec3 q=p; q.yz=mat2(cos(.95),-sin(.95),sin(.95),cos(.95))*q.yz; float R=length(q.xz); float gr=.008*sin(R*62.)*smoothstep(.56,.62,R)*smoothstep(1.4,1.34,R); float d=box2(vec2(R,q.y),vec2(1.45,.05)-.03)-.03-gr; vec2 r=vec2(d,1.);
      float lab=box2(vec2(R,q.y),vec2(.52,.068)-.02)-.02; if(lab<r.x) r=vec2(lab,R<.24?3.:2.); float hole=R-.07; r.x=max(r.x,-hole);
      return r; }${M(`m.rough=.13; if(id<1.5){m.alb=vec3(.018,.02,.03);m.rough=.16;m.coat=2.2;}else if(id<2.5){m.alb=vec3(1.,.33,.12);}else{m.alb=vec3(.98,.95,.88);}`)}` },

  bolt: { bg: "#f5e24d", step: 0.8, tilt: [0.1, 0.5], glsl: `
    float seg(vec2 p,vec2 a,vec2 b){ vec2 e=b-a,w=p-a; return length(w-e*clamp(dot(w,e)/dot(e,e),0.,1.)); }
    float poly(vec2 p){ vec2 v[6]; v[0]=vec2(.38,1.34);v[1]=vec2(-.82,-.16);v[2]=vec2(-.1,-.16);v[3]=vec2(-.38,-1.34);v[4]=vec2(.82,.26);v[5]=vec2(.1,.26); float d=9.,s=1.; for(int i=0,j=5;i<6;j=i,i++){ d=min(d,seg(p,v[i],v[j])); vec2 e=v[j]-v[i],w=p-v[i]; bvec3 c=bvec3(p.y>=v[i].y,p.y<v[j].y,e.x*w.y>e.y*w.x); if(all(c)||all(not(c))) s=-s; } return s*d; }
    vec2 map(vec3 p){ float d=poly(p.xy)+.1; vec2 w=vec2(d,abs(p.z)-.2); return vec2(min(max(w.x,w.y),0.)+length(max(w,0.))-.14,1.); }${M(`m.alb=vec3(1.,.36,.02); m.rough=.12; m.coat=1.6;`)}` },

  bridge: { bg: "#ad3519", step: 0.85, tilt: [0.26, 0.62], glsl: `
    float cap(vec3 p,vec3 a,vec3 b,float r){ vec3 e=b-a,w=p-a; return length(w-e*clamp(dot(w,e)/dot(e,e),0.,1.))-r; }
    vec2 map(vec3 p){ p.y+=.32; float deck=box3(p-vec3(0,-.1,0),vec3(1.6,.09,.44)-.05)-.05; vec2 r=vec2(deck,1.); vec3 q=vec3(abs(p.x)-.72,p.y,abs(p.z)-.42); float tw=box3(q-vec3(0,.28,0),vec3(.1,1.12,.09)-.04)-.04; float bar=box3(vec3(q.x,p.y-1.05,p.z),vec3(.08,.08,.44)-.03)-.03; bar=min(bar,box3(vec3(q.x,p.y-.55,p.z),vec3(.07,.06,.44)-.03)-.03); tw=min(tw,bar); if(tw<r.x) r=vec2(tw,2.);
      float z=abs(p.z)-.42; float ax=abs(p.x); float y=ax<.72?.22+1.12*pow(ax/.72,2.)*.98:1.32-(ax-.72)*1.5; float cb=length(vec2((p.y-y)*(ax<.72?.45:.55),z))-.045; cb=max(cb,ax-1.52); if(cb*.8<r.x) r=vec2(cb*.8,3.);
      float hx=clamp(round(p.x/.18),-3.,3.)*.18; float hy=.22+1.12*pow(abs(hx)/.72,2.); float hg=cap(vec3(p.x,p.y,abs(p.z)),vec3(hx,-.05,.42),vec3(hx,max(hy,-.04),.42),.018); if(hg<r.x) r=vec2(hg,3.); return r; }${M(`m.rough=.2; m.alb=id<1.5?vec3(.95,.93,.88):id<2.5?vec3(1.,.4,.1):vec3(1.,.78,.4); if(id>2.5){m.metal=1.;m.rough=.18;}`)}` },

  flask: { bg: "#581c4c", step: 0.75, tilt: [0.16, 0.4], glsl: `
    vec2 map(vec3 p){ float R=length(p.xz),y=p.y+.12; float w=mix(1.02,.27,smoothstep(-.95,.62,y)*.5+clamp((y+.9)/1.5,0.,1.)*.5); float d=max(R-w,max(-.95-y,y-1.12)); d=d*.8; float body=smax(d,-.92-y,.16)-.05; vec2 r=vec2(body,y<-.12+.05*sin(p.x*4.+p.z*2.)?2.:1.); float lip=length(vec2(R-.29,y-1.16))-.085; if(lip<r.x) r=vec2(lip,1.);
      vec4 b[4]; b[0]=vec4(.1,1.42,.05,.13);b[1]=vec4(-.16,1.62,.0,.09);b[2]=vec4(1.02,.42,.3,.2);b[3]=vec4(-1.0,.72,.2,.14); for(int i=0;i<4;i++){ float s=length(p-b[i].xyz+vec3(0,.12,0))-b[i].w; if(s<r.x) r=vec2(s,3.);} return r; }${M(`m.rough=.08; m.coat=1.4; m.alb=id<1.5?vec3(.95,.92,.98):id<2.5?vec3(.78,.1,.72):vec3(1.,.52,.2);`)}` },

  gears: { bg: "#24343d", step: 0.45, tilt: [0.32, 0.62], glsl: `
    float gear(vec3 p,float R,float n,float ph,float th){ float a=atan(p.y,p.x)+ph,r=length(p.xy); float t=smoothstep(-.35,.35,cos(a*n)); float d=(r-(R-.13+.26*t))*.62; d=max(d,-(r-R*.34)); float hole=length(vec2(r-R*.62,0.))-.0; float k=6.28318/5.,b=mod(a+k*.5,k)-k*.5; vec2 h=vec2(cos(b),sin(b))*r-vec2(R*.62,0.); d=smax(d,-(length(h)-R*.17),.03); return smax(d,abs(p.z)-th,.06)-.03; }
    vec2 map(vec3 p){ float a=gear(p-vec3(-.42,.3,0.),.98,12.,0.,.17); float b=gear(p-vec3(.86,-.62,0.),.62,8.,.22,.17); float c=gear(p-vec3(.72,.92,-.02),.42,6.,.42,.14); vec2 r=vec2(a,1.); if(b<r.x) r=vec2(b,2.); if(c<r.x) r=vec2(c,3.); float ax=length((p-vec3(-.42,.3,0)).xy)-.2; ax=max(ax,abs(p.z)-.3)-.03; if(ax<r.x) r=vec2(ax,3.); return r; }${M(`m.metal=1.; m.rough=.2; m.alb=id<1.5?vec3(.86,.89,.93):id<2.5?vec3(1.,.55,.2):vec3(1.,.76,.36);`)}` },

  // Objects for the main actions.
  "a-papers": { bg: "#dfe6f5", step: 0.9, tilt: [0.62, 0.55], glsl: `
    vec2 map(vec3 p){ float d=9.,id=1.; for(int i=0;i<6;i++){ float k=float(i),a=.16*sin(k*2.3); vec3 q=p-vec3(.05*sin(k*4.),-.42+k*.17,.04*cos(k*3.)); q.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xz; float s=box3(q,vec3(.92,.055,1.18)-.05)-.05; if(s<d){d=s;id=1.+mod(k,2.);}
        if(i==5){ float L=9.; for(int j=0;j<4;j++){ float z=-.62+float(j)*.38; float w=j==3?.3:.6; L=min(L,box3(q-vec3(w-.62,.06,z),vec3(w,.02,.07)-.015)-.02);} if(L<d){d=L;id=3.;} } } return vec2(d,id); }${M(`m.alb=id<1.5?vec3(.1,.3,1.):id<2.5?vec3(.97,.98,1.):vec3(.1,.3,1.); m.rough=.2;`)}` },
  "a-chat": { bg: "#dff3e8", step: 0.85, tilt: [0.12, 0.4], glsl: `
    float bub(vec3 p,vec2 b,float s){ float d=box3(p,vec3(b,.24)-.2)-.24; vec3 q=p-vec3(s*b.x*.55,-b.y-.12,0.); float t=length(q*vec3(1.,.8,1.1)-vec3(0,.1,0))-.2; return smin(d,t,.25); }
    vec2 map(vec3 p){ float a=bub(p-vec3(-.28,.38,-.28),vec2(.95,.6),-1.),b=bub(p-vec3(.42,-.5,.38),vec2(.78,.48),1.); vec2 r=a<b?vec2(a,1.):vec2(b,2.); for(int i=-1;i<=1;i++){ float s=length((p-vec3(.42+float(i)*.36,-.5,.64)))-.115; if(s<r.x) r=vec2(s,3.);} return r; }${M(`m.alb=id<1.5?vec3(.02,.68,.36):id<2.5?vec3(.98,.99,.98):vec3(.02,.42,.24); m.rough=.14;`)}` },
  "a-people": { bg: "#fde7df", step: 0.85, tilt: [0.1, 0.35], glsl: `
    float bust(vec3 p){ float h=length(p-vec3(0,.52,0))-.4; vec3 q=p-vec3(0,-.55,0); q.y=max(q.y,0.)+min(q.y+.28,0.); float b=length(q/vec3(1.,.9,.72))-.62; return min(h,b*.72); }
    vec2 map(vec3 p){ float a=bust(p-vec3(-.55,.2,-.42)),b=bust((p-vec3(.42,-.12,.35))); return a<b?vec2(a,1.):vec2(b,2.); }${M(`m.alb=id<1.5?vec3(1.,.74,.16):vec3(1.,.25,.17); m.rough=.17;`)}` },
  "a-calendar": { bg: "#fbe3e8", step: 0.9, tilt: [0.18, 0.5], glsl: `
    vec2 map(vec3 p){ float b=box3(p,vec3(1.12,1.08,.24)-.16)-.16; vec2 r=vec2(b,p.y>.5?2.:1.); for(int i=-1;i<=1;i+=2){ vec3 q=p-vec3(float(i)*.55,1.06,0.); float s=max(length(q.xz)-.0,abs(q.y)-.2); s=length(vec2(length(q.xz),max(abs(q.y)-.2,0.)))-.1; if(s<r.x) r=vec2(s,3.);} 
      for(int y=0;y<3;y++)for(int x=0;x<4;x++){ vec3 q=p-vec3(-.69+float(x)*.46,.2-float(y)*.42,.26); float s=box3(q,vec3(.15,.13,.05)-.04)-.045; if(s<r.x) r=vec2(s,(x==2&&y==1)?2.:4.);} return r; }${M(`m.alb=id<1.5?vec3(.98,.98,.99):id<2.5?vec3(.96,.13,.2):id<3.5?vec3(.2):vec3(.8,.82,.87); m.rough=.17; if(id>2.5&&id<3.5){m.metal=1.;m.alb=vec3(.9);}`)}` },
  "a-pass": { bg: "#fff0cf", step: 0.9, tilt: [0.1, 0.52], glsl: `
    vec2 map(vec3 p){ float c=box3(p-vec3(0,-.12,0),vec3(.98,1.22,.1)-.09)-.1; vec3 h=p-vec3(0,.88,0); c=max(c,-(box3(h,vec3(.24,.055,.5)-.05)-.05)); vec2 r=vec2(c,1.); float f=length(vec2(length((p-vec3(0,.14,.1)).xy)-.0,max(abs(p.z-.1)-.05,0.)))-.4; f=max(length((p-vec3(0,.12,0.)).xy)-.4,abs(p.z-.1)-.07)-.02; if(f<r.x) r=vec2(f,2.); 
      float l1=box3(p-vec3(0,-.62,.11),vec3(.62,.09,.05)-.04)-.05,l2=box3(p-vec3(-.14,-.92,.11),vec3(.46,.06,.05)-.04)-.04; float l=min(l1,l2); if(l<r.x) r=vec2(l,3.); return r; }${M(`m.alb=id<1.5?vec3(1.,.68,.03):id<2.5?vec3(1.,.97,.9):vec3(.2,.08,.0); m.rough=.15; if(id>1.5&&id<2.5){m.metal=0.;}`)}` },
  "a-stamp": { bg: "#e9e2fb", step: 0.85, tilt: [0.28, 0.5], glsl: `
    vec2 map(vec3 p){ float r=length(p.xz); float knob=length(p-vec3(0,.86,0))-.5; float neck=max(r-(.2+.12*pow(max(-(p.y-.1),0.),2.)*4.),abs(p.y-.05)-.55)-.03; float w=smin(knob,neck*.8,.2); vec2 b=vec2(w,1.); vec3 q=p-vec3(0,-.72,0); float base=box3(q,vec3(1.02,.2,.68)-.12)-.12; if(base<b.x) b=vec2(base,2.); float pad=box3(q-vec3(0,-.27,0),vec3(.95,.1,.6)-.03)-.03; if(pad<b.x) b=vec2(pad,3.); return b; }${M(`m.alb=id<1.5?vec3(.36,.14,.95):id<2.5?vec3(.98,.97,1.):vec3(.14,.05,.4); m.rough=.14;`)}` },
  "a-flag": { bg: "#e3f0d0", step: 0.6, tilt: [0.15, 0.42], glsl: `
    vec2 map(vec3 p){ float pole=length(vec2(length((p-vec3(-.78,0,0)).xz),max(abs(p.y+.02)-1.32,0.)))-.07; vec2 r=vec2(pole,2.); float ball=length(p-vec3(-.78,1.4,0))-.14; if(ball<r.x) r=vec2(ball,3.); vec3 q=p-vec3(.2,.58,0); float z=.2*sin(q.x*3.4+.5)*smoothstep(-1.,-.2,q.x); float f=box3(vec3(q.x,q.y+.06*sin(q.x*3.),q.z-z),vec3(.96,.6,.07)-.06)-.06; if(f<r.x) r=vec2(f,1.); return r; }${M(`m.alb=id<1.5?vec3(.35,.66,.03):id<2.5?vec3(.97):vec3(1.,.7,.2); m.rough=.17; if(id>2.5){m.metal=1.;}`)}` },
  "a-bell": { bg: "#fff0cf", step: 0.8, tilt: [0.12, 0.4], glsl: `
    vec2 map(vec3 p){ float r=length(p.xz); float y=p.y; float R=mix(1.02,.52,smoothstep(-.75,.55,y))+.2*smoothstep(-.45,-.8,y); float d=max(r-R,max(-.78-y,y-.62)); float top=length((p-vec3(0,.42,0))/vec3(1,.95,1))-.56; float b=smin(d*.7,top,.18)-.05; vec2 o=vec2(b,1.); float ring=length(vec2(length((p-vec3(0,1.2,0)).xy)-.17,p.z))-.07; if(ring<o.x) o=vec2(ring,1.); float cl=length(p-vec3(0,-.98,0))-.26; if(cl<o.x) o=vec2(cl,2.); return o; }${M(`m.alb=id<1.5?vec3(1.,.66,.2):vec3(1.,.3,.18); m.rough=.15; if(id<1.5){m.metal=1.;}`)}` },
  "a-cap": { bg: "#dfe6f5", step: 0.85, tilt: [0.42, 0.6], glsl: `
    vec2 map(vec3 p){ vec3 q=p-vec3(0,.34,0); float b=box3(q,vec3(1.12,.075,1.12)-.05)-.05; vec2 r=vec2(b,1.); float R=length(p.xz); float d=max(abs(p.y+.12)-.4,R-mix(.7,.62,smoothstep(-.5,.3,p.y))); d=max(d,-(max(R-.58,p.y+.3)))-.03; if(d<r.x) r=vec2(d,2.); float k=length(p-vec3(0,.45,0))-.1; if(k<r.x) r=vec2(k,3.);
      vec3 a=vec3(0,.45,0),c=vec3(.98,.44,.98); vec3 pa=p-a,ba=c-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); float s=length(pa-ba*h)-.035; vec3 t=p-vec3(1.02,.1,1.02); s=min(s,length(vec2(length(t.xz),max(abs(t.y)-.34,0.)))-.035); float f=length(vec2(length((p-vec3(1.02,-.38,1.02)).xz),max(abs(p.y+.38)-.14,0.)))-.09; s=min(s,f); if(s<r.x) r=vec2(s,3.); return r; }${M(`m.alb=id<1.5?vec3(.1,.16,.62):id<2.5?vec3(.05,.09,.4):vec3(1.,.66,.12); m.rough=.2; if(id>2.5){m.metal=1.;m.rough=.22;}`)}` },
  "a-team": { bg: "#fde7df", step: 0.8, tilt: [0.3, 0.42], glsl: `
    float piece(vec2 p,float s){ float d=box2(p,vec2(.5)-.07)-.07; vec2 k=p-vec2(.6,0.); d=smin(d,length(k)-.185,.08); vec2 h=p-vec2(0.,-.4*s); d=smax(d,-(length(h)-.17),.05); return d; }
    float ext(float d,float z,float h){ vec2 w=vec2(d,abs(z)-h); return min(max(w.x,w.y),0.)+length(max(w,0.))-.05; }
    vec2 map(vec3 p){ vec3 a=p-vec3(-.62,-.06,.0); a.xy=mat2(cos(.05),sin(.05),-sin(.05),cos(.05))*a.xy; float A=ext(piece(a.xy/1.18,1.)*1.18+.05,a.z,.2);
      vec3 b=p-vec3(.76,.0,.0); b.xy=mat2(cos(.1),-sin(.1),sin(.1),cos(.1))*b.xy; vec2 q=b.xy/1.18; float sb=box2(q,vec2(.5)-.07)-.07; sb=smax(sb,-(length(q-vec2(-.36,0.))-.215),.04); sb=smin(sb,length(q-vec2(0.,.6))-.185,.08); float B=ext(sb*1.18+.05,b.z,.2); return A<B?vec2(A,1.):vec2(B,2.); }${M(`m.alb=id<1.5?vec3(1.,.27,.12):vec3(.1,.3,1.); m.rough=.14;`)}` },
  // Objects for going together, home, birthdays, hostels, sports, fests and classes.
  "a-train": { bg: "#dfe6f5", step: 0.8, tilt: [0.22, 0.72], glsl: `
    vec2 map(vec3 p){ p.x-=.05; vec3 q=p; float nose=smoothstep(.55,1.35,p.z); q.y+=nose*nose*.34; float w=.62-nose*.12,h=.66-nose*.26; float b=box3(q-vec3(0,.02,0),vec3(w,h,1.36)-.24)-.24; vec2 r=vec2(b,p.y<-.3?2.:1.);
      if(p.y>.08&&p.y<.44&&p.z<.62&&abs(fract(p.z*1.75+.1)-.5)<.36&&abs(p.x)>.3) r.y=3.; if(p.z>1.&&p.y>.0&&p.y<.42-nose*.18&&abs(p.x)<.4) r.y=3.; if(abs(p.y+.24)<.05) r.y=4.;
      vec3 l=vec3(abs(p.x)-.3,p.y+.36,p.z-1.27); float lamp=length(l)-.085; if(lamp<r.x) r=vec2(lamp,5.); float rail=length(vec2(abs(p.x)-.42,p.y+.98))-.05; rail=max(rail,abs(p.z)-1.45); if(rail<r.x) r=vec2(rail,6.);
      float sl=box3(vec3(p.x,p.y+1.08,(fract(p.z*2.2)-.5)/2.2),vec3(.68,.035,.07)-.02)-.02; sl=max(sl,abs(p.z)-1.4); if(sl<r.x) r=vec2(sl,7.); float wh=length(vec2(max(abs(abs(p.x)-.4)-.05,0.),0.)); vec3 k=vec3(abs(p.x)-.4,p.y+.72,(fract(p.z*1.3)-.5)/1.3); float wl=max(length(k.yz)-.2,abs(k.x)-.07)-.02; wl=max(wl,abs(p.z)-1.05); if(wl<r.x) r=vec2(wl,6.); return r; }${M(`m.rough=.14; m.alb=id<1.5?vec3(.97,.98,1.):id<2.5?vec3(.1,.28,.95):id<3.5?vec3(.02,.04,.12):id<4.5?vec3(1.,.3,.1):id<5.5?vec3(1.,.78,.2):id<6.5?vec3(.62,.66,.74):vec3(.42,.25,.14); if(id>2.5&&id<3.5){m.rough=.05;m.coat=2.;} if(id>5.5&&id<6.5){m.metal=1.;m.rough=.2;}`)}` },
  "a-ticket": { bg: "#fbe3e8", step: 0.75, tilt: [0.2, 0.42], glsl: `
    float tk(vec3 p){ float d=box3(p,vec3(1.22,.62,.075)-.05)-.05; d=max(d,-(length(vec2(p.x-.46,abs(p.y)-.64))-.15)); d=max(d,-(length(vec2(p.x-.46,(fract(p.y*5.)-.5)/5.))-.032)); return d; }
    float star5(vec2 p,float r,float rf){ const vec2 k1=vec2(.809016994375,-.587785252292),k2=vec2(-.809016994375,-.587785252292); p.x=abs(p.x); p-=2.*max(dot(k1,p),0.)*k1; p-=2.*max(dot(k2,p),0.)*k2; p.x=abs(p.x); p.y-=r; vec2 ba=rf*vec2(-k1.y,k1.x)-vec2(0,1); float h=clamp(dot(p,ba)/dot(ba,ba),0.,r); return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y); }
    vec2 map(vec3 p){ vec3 a=p-vec3(-.02,.36,-.2); a.xy=mat2(cos(.3),sin(.3),-sin(.3),cos(.3))*a.xy; vec3 b=p-vec3(.06,-.34,.2); b.xy=mat2(cos(.12),-sin(.12),sin(.12),cos(.12))*b.xy; float A=tk(a),B=tk(b); vec2 r=A<B?vec2(A,1.):vec2(B,2.); float s=star5(b.xy-vec2(-.4,0.),.36,.45); s=max(s-.02,abs(b.z-.1)-.05)-.02; if(s<r.x) r=vec2(s,3.); return r; }${M(`m.rough=.16; m.alb=id<1.5?vec3(1.,.66,.05):id<2.5?vec3(.93,.08,.2):vec3(1.,.93,.82);`)}` },
  "a-cake": { bg: "#fbe3e8", step: 0.7, tilt: [0.34, 0.4], glsl: `
    vec2 map(vec3 p){ p.y+=.2; float R=length(p.xz),a=atan(p.z,p.x); float low=max(R-1.12,abs(p.y+.42)-.34)-.06; vec2 r=vec2(low,1.); float top=max(R-.76,abs(p.y-.2)-.3)-.06; if(top<r.x) r=vec2(top,1.);
      float dr=.13*sin(a*9.)+.05*sin(a*5.+1.); float i1=max(abs(R-1.19)-.05,abs(p.y+.06+dr*.5)-.13-dr*.4)-.035; i1=min(i1,max(R-1.17,abs(p.y+.02)-.05)-.045); if(i1*.8<r.x) r=vec2(i1*.8,2.); float i2=max(abs(R-.83)-.05,abs(p.y-.5+dr*.4)-.12-dr*.35)-.035; i2=min(i2,max(R-.81,abs(p.y-.55)-.05)-.045); if(i2*.8<r.x) r=vec2(i2*.8,3.);
      for(int i=0;i<3;i++){ float k=float(i)*2.094+.5; vec3 c=p-vec3(cos(k)*.36,.86,sin(k)*.36); float cd=length(vec2(length(c.xz),max(abs(c.y)-.25,0.)))-.06; if(cd<r.x) r=vec2(cd,4.); vec3 f=c-vec3(0,.44,0); f.y*=.62; float fl=length(f)-.085; if(fl<r.x) r=vec2(fl,5.); }
      float pl=max(R-1.42,abs(p.y+.88)-.03)-.03; if(pl<r.x) r=vec2(pl,6.); return r; }${M(`m.rough=.22; m.alb=id<1.5?vec3(.99,.9,.78):id<2.5?vec3(.95,.22,.42):id<3.5?vec3(.98,.98,.99):id<4.5?vec3(.2,.45,1.):id<5.5?vec3(1.,.62,.05):vec3(.95,.96,1.);`)}` },
  "a-circle": { bg: "#fde7df", step: 0.8, tilt: [0.62, 0.4], glsl: `
    vec2 map(vec3 p){ float t=length(vec2(length(p.xz)-1.,p.y))-.12; vec2 r=vec2(t,1.); for(int i=0;i<5;i++){ float a=float(i)*1.2566+.3; vec3 q=p-vec3(cos(a),.14,sin(a)); float hd=length(q-vec3(0,.52,0))-.2; vec3 b=q; b.y=max(b.y,0.); float bd=(length(b/vec3(1.,1.3,1.))-.27)*.85; bd=max(bd,-q.y-.02); float d=min(hd,bd); if(d<r.x) r=vec2(d,2.+mod(float(i),3.)); }
      vec3 h=p-vec3(0,.34,0); h.z*=1.5; h.x=abs(h.x); float ht=length(h-vec3(.17,.1,0))-.24; ht=smin(ht,box3((h-vec3(0,-.12,0))*mat3(.7071,.7071,0,-.7071,.7071,0,0,0,1),vec3(.17))-.07,.16)*.66; if(ht<r.x) r=vec2(ht,5.); return r; }${M(`m.rough=.15; m.alb=id<1.5?vec3(1.,.72,.24):id<2.5?vec3(.1,.35,1.):id<3.5?vec3(1.,.3,.14):id<4.5?vec3(.05,.65,.42):vec3(.95,.06,.22); if(id<1.5){m.metal=1.;m.rough=.14;}`)}` },
  "a-house": { bg: "#e3f0d0", step: 0.85, tilt: [0.28, 0.62], glsl: `
    vec2 map(vec3 p){ p.y+=.1; float b=box3(p-vec3(0,-.1,0),vec3(1.02,.86,.62)-.06)-.06; vec2 r=vec2(b,1.); float rf=box3(p-vec3(0,.84,0),vec3(1.16,.1,.76)-.05)-.05; if(rf<r.x) r=vec2(rf,2.); rf=box3(p-vec3(-.5,1.08,-.1),vec3(.3,.18,.28)-.05)-.05; if(rf<r.x) r=vec2(rf,1.);
      vec2 g=vec2((fract(p.x*1.72+.5)-.5)/1.72,(fract((p.y+.12)*1.75)-.5)/1.75); if(p.y>-.5&&p.y<.7&&abs(p.x)<.9){ float w=box3(vec3(g.x,g.y,abs(p.z)-.62),vec3(.17,.16,.05)-.02)-.02; if(w<r.x) r=vec2(w,sin(floor(p.x*1.72+.5)*7.+floor((p.y+.12)*1.75)*3.)>.1?3.:4.); }
      float dr=box3(p-vec3(0,-.72,.64),vec3(.2,.26,.06)-.03)-.03; if(dr<r.x) r=vec2(dr,5.); float gr=box3(p-vec3(0,-1.03,.06),vec3(1.4,.06,1.)-.04)-.04; if(gr<r.x) r=vec2(gr,6.); vec3 t=p-vec3(1.14,-.4,.6); float tr=length(t-vec3(0,.2,0))-.32; if(tr<r.x) r=vec2(tr,7.); float tk=max(length(t.xz)-.06,abs(t.y+.3)-.3); if(tk<r.x) r=vec2(tk,5.); return r; }${M(`m.rough=.2; m.alb=id<1.5?vec3(1.,.55,.38):id<2.5?vec3(.98,.96,.92):id<3.5?vec3(1.,.8,.25):id<4.5?vec3(.25,.5,.9):id<5.5?vec3(.45,.2,.08):id<6.5?vec3(.35,.68,.14):vec3(.1,.55,.2);`)}` },
  "a-plate": { bg: "#fff0cf", step: 0.8, tilt: [0.8, 0.35], glsl: `
    float bowl(vec3 p,float r){ float d=abs(length(p-vec3(0,r*.35,0))-r)-.03; return max(d,p.y-r*.35)-.012; }
    vec2 map(vec3 p){ p.y+=.1; float R=length(p.xz); float pl=max(R-1.36,abs(p.y)-.03)-.035; float rim=length(vec2(R-1.36,p.y-.08))-.07; vec2 r=vec2(min(pl,rim),1.); vec4 c[3]; c[0]=vec4(-.62,.05,-.52,.38);c[1]=vec4(.22,.05,-.8,.36);c[2]=vec4(.86,.05,-.2,.34); for(int i=0;i<3;i++){ float w=c[i].w; vec3 q=p-vec3(c[i].x,w*.72,c[i].z); float b=bowl(q,w); if(b<r.x) r=vec2(b,1.); float f=max(length(q-vec3(0,w*.35,0))-w+.05,q.y-w*.12+.015*sin(q.x*22.)*sin(q.z*19.)); if(f<r.x) r=vec2(f,2.+float(i)); }
      float ro=9.; for(int i=0;i<3;i++){ vec3 q=p-vec3(-.42+.05*float(i),.1+.075*float(i),.48-.03*float(i)); float a=max(length(q.xz)-.5,abs(q.y+.02*sin(q.x*9.+float(i))*cos(q.z*8.))-.018)-.02; ro=min(ro,a);} if(ro<r.x) r=vec2(ro,5.); vec3 k=p-vec3(.52,.06,.5); k.y*=1.45; float ri=length(k)-.4+.02*sin(p.x*30.)*sin(p.z*28.)*sin(p.y*30.); ri=max(ri*.7,-p.y+.03); if(ri<r.x) r=vec2(ri,6.); return r; }${M(`m.rough=.18; if(id<1.5){m.alb=vec3(.86,.88,.92);m.metal=1.;m.rough=.16;}else{m.alb=id<2.5?vec3(1.,.55,.04):id<3.5?vec3(.2,.5,.1):id<4.5?vec3(.98,.96,.92):id<5.5?vec3(.93,.68,.36):vec3(.99,.97,.93); if(id>4.5){m.rough=.55;m.coat=.4;}}`)}` },
  "a-trophy": { bg: "#fff0cf", step: 0.7, tilt: [0.16, 0.42], glsl: `
    vec2 map(vec3 p){ p.y-=.08; float R=length(p.xz),y=p.y; float w=.16+.62*smoothstep(-.42,.5,y)-.05*smoothstep(.5,.9,y); float cup=max(abs(R-w)-.045,abs(y-.34)-.68); cup=min(cup,max(R-w,abs(y+.2)-.16)); vec2 r=vec2(cup*.75-.01,1.); float lip=length(vec2(R-.74,y-1.02))-.06; if(lip<r.x) r=vec2(lip,1.); float st=max(R-(.1+.2*smoothstep(-.6,-.92,y)),abs(y+.62)-.32)-.02; if(st*.8<r.x) r=vec2(st*.8,1.);
      vec3 h=vec3(abs(p.x)-.76,p.y-.46,p.z); float hd=length(vec2(length(h.xy*vec2(1.,.8))-.32,h.z))-.065; hd=max(hd,-(R-.62)); if(hd<r.x) r=vec2(hd,1.); float bs=box3(p-vec3(0,-1.1,0),vec3(.52,.2,.52)-.06)-.06; if(bs<r.x) r=vec2(bs,2.); float pl=box3(p-vec3(0,-1.1,.52),vec3(.28,.09,.03)-.02)-.02; if(pl<r.x) r=vec2(pl,1.); return r; }${M(`m.rough=.13; if(id<1.5){m.alb=vec3(1.,.67,.18);m.metal=1.;}else{m.alb=vec3(.08,.1,.32);}`)}` },
  "a-fest": { bg: "#e9e2fb", step: 0.75, tilt: [0.2, 0.42], glsl: `
    vec2 map(vec3 p){ p.y+=.12; float R=length(p.xz),a=atan(p.z,p.x),y=p.y; float seg=floor(a*12./6.28318+.5); float fl=.035*abs(cos(a*6.)); float cone=(R-(1.34-1.12*pow(clamp((y-.18)/1.02,0.,1.),.72))+fl*(1.2-y))*.62; cone=max(cone,max(.16-y,y-1.2)); vec2 r=vec2(cone,mod(seg+24.,2.)<.5?1.:2.); float val=max(R-1.22,abs(y-.08)-.12)-.02; val=max(val,-(R-1.12)); float sc=.09*abs(sin(a*12.)); val=max(val,-(y-(-.04+sc*.9))*.8); if(val<r.x) r=vec2(val,3.);
      float wl=max(abs(R-1.06)-.03,abs(y+.5)-.56); float dr=abs(a-1.2); wl=max(wl,-max(.32-0.*y,-1.)*step(1.,0.)); if(wl<r.x) r=vec2(wl,mod(seg+24.,2.)<.5?3.:2.); float d=max(length(vec2(p.x-.0,max(p.y+.55,0.)*.9))-.36,abs(p.z-1.06)-.12); d=max(d,-1.06-y); if(d<r.x) r=vec2(d,4.); float po=max(length(p.xz)-.03,abs(y-1.36)-.24); if(po<r.x) r=vec2(po,5.); vec3 f=p-vec3(.24,1.48+.03*sin(p.x*12.),0.); float fg=box3(f,vec3(.22,.12,.015))-.015; if(fg<r.x) r=vec2(fg,4.); float ba=max(R-1.42,abs(y+1.08)-.03)-.03; if(ba<r.x) r=vec2(ba,6.); return r; }${M(`m.rough=.2; m.alb=id<1.5?vec3(.95,.1,.24):id<2.5?vec3(.99,.96,.92):id<3.5?vec3(1.,.68,.06):id<4.5?vec3(.28,.1,.75):id<5.5?vec3(1.,.7,.2):vec3(.42,.72,.2);`)}` },
  "a-class": { bg: "#dff3e8", step: 0.85, tilt: [0.16, 0.5], glsl: `
    vec2 map(vec3 p){ float b=box3(p,vec3(.98,1.22,.12)-.1)-.1; vec2 r=vec2(b,1.); float pg=box3(p-vec3(0,-.08,.1),vec3(.8,1.,.06)-.04)-.04; if(pg<r.x) r=vec2(pg,2.); float cl=box3(p-vec3(0,1.12,.14),vec3(.34,.13,.1)-.06)-.06; if(cl<r.x) r=vec2(cl,3.);
      for(int i=0;i<3;i++){ float y=.42-float(i)*.52; vec3 q=p-vec3(-.48,y,.18); float bx=box3(q,vec3(.15,.15,.05)-.04)-.04; if(bx<r.x) r=vec2(bx,i<2?4.:5.); float ln=box3(p-vec3(.24,y,.17),vec3(.38,.05,.03)-.02)-.03; if(ln<r.x) r=vec2(ln,5.); if(i<2){ vec2 k=q.xy; float t1=length(k-vec2(-.05,-.02)-vec2(-.05,.05)*clamp(dot(k-vec2(-.05,-.02),vec2(-.05,.05))/.005,0.,1.)); float t2=length(k-vec2(-.05,-.02)-vec2(.14,.12)*clamp(dot(k-vec2(-.05,-.02),vec2(.14,.12))/.034,0.,1.)); float tk=max(min(t1,t2)-.028,abs(q.z-.07)-.03); if(tk<r.x) r=vec2(tk,2.); } } return r; }${M(`m.rough=.16; m.alb=id<1.5?vec3(.05,.55,.4):id<2.5?vec3(.99,.99,.97):id<3.5?vec3(1.,.7,.25):id<4.5?vec3(.05,.65,.35):vec3(.78,.84,.82); if(id>2.5&&id<3.5){m.metal=1.;}`)}` },
};
