// Renders the club sculptures with a small path tracer on this PC's graphics card.
// node scripts/sculptures/render.mts <out folder> [size] [samples] [form,form | clubs | logos | logo-rangmanch,logo-mac] [frames]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { LOGOS } from "../../src/college/college.ts";
import { FORMS, LOGO, type Form } from "./forms.ts";
import { resolve, shader } from "./shader.ts";

const [out, size = "900", spp = "256", only = "", frames = "1"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
await page.setContent("<canvas></canvas>");
await page.evaluate(`window.setup=(S)=>{
  const c=document.querySelector("canvas"); c.width=c.height=S; const g=c.getContext("webgl2",{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
  g.getExtension("EXT_color_buffer_float"); g.getExtension("EXT_float_blend"); g.bindVertexArray(g.createVertexArray());
  const vs="#version 300 es\\nvoid main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }";
  const prog=(fs)=>{ const p=g.createProgram(); for(const [t,s] of [[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]]){ const h=g.createShader(t); g.shaderSource(h,s); g.compileShader(h); if(!g.getShaderParameter(h,g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(h)); g.attachShader(p,h);} g.linkProgram(p); if(!g.getProgramParameter(p,g.LINK_STATUS)) throw new Error("link "+g.getProgramInfoLog(p)); return p; };
  const tex=g.createTexture(); g.bindTexture(g.TEXTURE_2D,tex); g.texStorage2D(g.TEXTURE_2D,1,g.RGBA32F,S,S); g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST); g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST);
  const fb=g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER,fb); g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,tex,0);
  g.viewport(0,0,S,S);
  let P,Q; window.load=(fs,rs)=>{ P=prog(fs); Q=prog(rs); };
  const tick=()=>new Promise(r=>setTimeout(r));
  // An official logo becomes a field: the colour of its nearest painted point, and how far away its edge is. Its shapes and colours stay as they are.
  g.getExtension("OES_texture_float_linear");
  window.logo=async(url)=>{ const N=1024, im=new Image(); im.src=url; await im.decode(); const k=document.createElement("canvas"); k.width=k.height=N; const x=k.getContext("2d"); x.drawImage(im,0,0,N,N); const px=x.getImageData(0,0,N,N).data;
    const on=(i)=>px[i*4+3]>127; let a=N,b=N,c2=0,d2=0; for(let i=0;i<N*N;i++) if(on(i)){ const X=i%N,Y=i/N|0; a=Math.min(a,X); c2=Math.max(c2,X); b=Math.min(b,Y); d2=Math.max(d2,Y); }
    const mx=(a+c2)/2,my=(b+d2)/2; let far=0; for(let i=0;i<N*N;i++) if(on(i)) far=Math.max(far,Math.hypot(i%N-mx,(i/N|0)-my));
    // Exact distances (Felzenszwalb and Huttenlocher), first down, then across, keeping the nearest point.
    const near=(hit)=>{ const D=new Float64Array(N*N), W=new Int32Array(N*N), f=new Float64Array(N), v=new Int32Array(N), z=new Float64Array(N+1);
      const line=(o,s,first)=>{ const w=new Int32Array(N); for(let q=0;q<N;q++){ const i=o+q*s; f[q]=first?(hit(i)?0:1e12):D[i]; w[q]=first?i:W[i]; }
        let n=0; v[0]=0; z[0]=-1e20; z[1]=1e20; for(let q=1;q<N;q++){ let s2; do{ const r=v[n]; s2=(f[q]+q*q-f[r]-r*r)/(2*q-2*r); }while(s2<=z[n]&&n-->0); n++; v[n]=q; z[n]=s2; z[n+1]=1e20; }
        n=0; for(let q=0;q<N;q++){ while(z[n+1]<q) n++; const i=o+q*s; D[i]=(q-v[n])**2+f[v[n]]; W[i]=w[v[n]]; } };
      for(let X=0;X<N;X++) line(X,N,true); for(let Y=0;Y<N;Y++) line(Y*N,1,false); return [D,W]; };
    const [out,who]=near(on),[ins]=near(i=>!on(i)), F=new Float32Array(N*N*4), li=(v)=>(v/255)**2.2;
    for(let i=0;i<N*N;i++){ const j=who[i]*4; F[i*4]=li(px[j]); F[i*4+1]=li(px[j+1]); F[i*4+2]=li(px[j+2]); F[i*4+3]=(Math.sqrt(out[i])-Math.sqrt(ins[i]))/far; }
    const t=g.createTexture(); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D,t); g.texStorage2D(g.TEXTURE_2D,1,g.RGBA32F,N,N); g.texSubImage2D(g.TEXTURE_2D,0,0,0,N,N,g.RGBA,g.FLOAT,F); for(const q of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D,q,g.LINEAR); for(const q of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D,q,g.CLAMP_TO_EDGE); g.activeTexture(g.TEXTURE0);
    g.useProgram(P); g.uniform1i(g.getUniformLocation(P,"L"),1); g.uniform3f(g.getUniformLocation(P,"fit"),mx/N,my/N,far/N); };
  window.draw=async({spp,turn,tilt,bg,zoom})=>{ const u=(p,n)=>g.getUniformLocation(p,n);
    g.bindFramebuffer(g.FRAMEBUFFER,fb); g.clearColor(0,0,0,0); g.clear(g.COLOR_BUFFER_BIT); g.useProgram(P); g.enable(g.BLEND); g.blendFunc(g.ONE,g.ONE);
    g.uniform2f(u(P,"R"),S,S); g.uniform1f(u(P,"turn"),turn); g.uniform2f(u(P,"tilt"),...tilt); g.uniform3f(u(P,"bg"),...bg); g.uniform1f(u(P,"zoom"),zoom);
    for(let i=0;i<spp;i++){ g.uniform1f(u(P,"seed"),i+1); g.drawArrays(g.TRIANGLES,0,3); if(i%8==7){ g.finish(); await tick(); } }
    g.disable(g.BLEND); g.bindFramebuffer(g.FRAMEBUFFER,null); g.useProgram(Q); g.uniform1f(u(Q,"n"),spp); g.drawArrays(g.TRIANGLES,0,3); g.finish();
    return c; };
  // One frame gives a large still and a small thumbnail. More frames give one sheet, six across, for spinning.
  window.bake=async(o,n,S)=>{ const cv=(w)=>{ const k=document.createElement("canvas"); k.width=k.height=w; const x=k.getContext("2d"); x.imageSmoothingQuality="high"; return [k,x]; };
    if(n===1){ await draw({...o,turn:0}); const [k,x]=cv(240); const [h,y]=cv(S/2); y.drawImage(c,0,0,S/2,S/2); const big=c.toDataURL("image/webp",.88); if(o.small){ await draw({...o,tilt:o.small,turn:0}); y.clearRect(0,0,S/2,S/2); y.drawImage(c,0,0,S/2,S/2); } x.drawImage(h,0,0,240,240); return {"":big,"-s":k.toDataURL("image/webp",.86)}; }
    const [k,x]=cv(S*6); for(let i=0;i<n;i++){ await draw({...o,turn:i/n*Math.PI*2}); x.drawImage(c,i%6*S,Math.floor(i/6)*S); } return {"-spin":k.toDataURL("image/webp",.72)}; };
}`);
await page.evaluate(`setup(${size})`);
const lin = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
const logos = Object.keys(LOGOS).map((slug): [string, Form] => [`logo-${slug}`, { ...LOGO, bg: "#ffffff" }]);
for (const [name, f] of [...Object.entries(FORMS), ...logos]) {
  if (only === "logos" ? !name.startsWith("logo-") : only === "clubs" ? /^(a|logo)-/.test(name) : only && !only.split(",").includes(name)) continue;
  const t0 = Date.now();
  try { await page.evaluate(([a, b]) => (window as never as { load(a: string, b: string): void }).load(a, b), [shader(f.glsl, f.step ?? 0.9), resolve(name.startsWith("logo-"))]); }
  catch (e) { console.log(name, "FAILED", String(e).slice(0, 600)); continue; }
  if (name.startsWith("logo-")) await page.evaluate(u => (window as never as { logo(u: string): Promise<void> }).logo(u), "data:image/png;base64," + readFileSync(new URL(`logos/${name.slice(5)}.png`, import.meta.url)).toString("base64"));
  const base = { small: f.small, spp: +spp, tilt: f.tilt ?? [0.3, 0.5], bg: lin(f.bg), zoom: (f.zoom ?? 1) * 0.97 };
  const files = await page.evaluate(([o, n, S]) => (window as never as { bake(o: unknown, n: number, S: number): Promise<Record<string, string>> }).bake(o, n, S), [base, +frames, +size] as const);
  for (const [suffix, url] of Object.entries(files)) writeFileSync(`${out}/${name}${suffix}.webp`, Buffer.from(url.split(",")[1], "base64"));
  console.log(name, ((Date.now() - t0) / 1000).toFixed(1) + "s");
}
await browser.close();
