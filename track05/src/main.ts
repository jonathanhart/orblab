// Track 05, "4.27": P vs NP, played. A real SAT solver works through random 3-SAT puzzles, and everything you see and hear is its search:
// each puzzle grows a tree (every guess a fork, every forced move a twig, every contradiction a red spark, every back-up a branch going dark),
// the camera rides the frontier down into the tree, and when an answer is found it is checked in one pass and the whole tree lights up.
// The puzzles climb through the phase transition at alpha ~ 4.27 rules per switch, where search is hardest, and the curve of how hard each
// one was draws itself in the corner. Finding is hard. Checking is easy. Whether that gap is real is P vs NP, the open question.
declare const DEBUG: boolean;
import { at, done, last, setSeed, SEED, STEP, BAR, N, ALPHA, type Puzzle } from "./score";
import { Synth, SR, CH, CHN, struggle, phase, chord, note, deg, KEY } from "./music";
import WORKER from "worker:./worker.ts";

export const DUR = 500; // for the test hooks: about one sweep. The page itself never ends
const qs = new URLSearchParams(location.search);
setSeed(qs.has("seed") ? +qs.get("seed")! || 1 : 1 + Math.floor(Math.random() * 1e6));
const cv = document.getElementById("c") as HTMLCanvasElement, hud = document.getElementById("h") as HTMLCanvasElement, hx = hud.getContext("2d")!;
const gl = cv.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: DEBUG })!;
// One shader for everything: quads in pixels, each a glowing line (its across-distance) or a spark (its distance from the centre)
const sh = (type: number, src: string) => { const o = gl.createShader(type)!; gl.shaderSource(o, src); gl.compileShader(o); if (DEBUG && !gl.getShaderParameter(o, gl.COMPILE_STATUS)) { fetch("http://127.0.0.1:4322/error", { method: "POST", body: gl.getShaderInfoLog(o)! }); throw new Error(gl.getShaderInfoLog(o)!); } return o; };
const prog = gl.createProgram()!;
gl.attachShader(prog, sh(gl.VERTEX_SHADER, "attribute vec2 p,u;attribute float w;attribute vec4 c;uniform vec2 r;varying vec2 U;varying float W;varying vec4 C;void main(){U=u;W=w;C=c;gl_Position=vec4(p/r*2.-1.,0,1);}"));
const FS = "precision mediump float;varying vec2 U;varying float W;varying vec4 C;void main(){float l=length(U),d=l/W;float k=exp(-d*d),g=.55*exp(-d*.28)*smoothstep(1.,.3,l);vec3 c=max(mix(vec3(dot(C.rgb,vec3(.3,.59,.11))),C.rgb,1.45),0.),v=c*C.a*(k+g);float m=max(max(v.r,v.g),v.b)+1e-4;v*=(1.-exp(-m))/m;gl_FragColor=vec4(v,clamp(k*C.a*1.6,0.,1.));}";
gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
["p", "u", "w", "c"].forEach((n, i) => gl.bindAttribLocation(prog, i, n));
gl.linkProgram(prog);
// The hair: the fine web each filament keeps forking into, drawn by the GPU from one buffer per puzzle, instanced: each hair is drawn 11 times,
// once as itself and 10 times as a twig sprouting from it, the twigs made up in the shader from a hash (no memory, a hundred times the
// branches of the filaments). The vertex shader does the camera (the same as P in draw), grows each hair after the note that made it, sinks
// it to an ember when its branch dies, turns it gold when the answer is found, and dims it with distance.
// Per hair: A, B its ends; Z born, dies; K colour, strength. Per vertex: S side, end, which twig (0 the hair itself).
// m: aim x y z, distance; n: cos sin of spin and tilt; o: focal length, roll cos sin, T; j: time since the verdict, solved, pixel scale, fade
const hp = gl.createProgram()!, IA = gl.getExtension("ANGLE_instanced_arrays"), SB = gl.createBuffer();
gl.attachShader(hp, sh(gl.VERTEX_SHADER, "attribute vec3 A,B,S;attribute vec2 Z;attribute vec4 K;uniform vec4 m,n,o,j,k;uniform vec2 r;uniform float u;uniform mat3 M,E;uniform vec3 F;varying vec2 U;varying float W;varying vec4 C;" +
  "vec3 Q(vec3 p){return p+.7*sin(p.yzx*.6+o.w*vec3(.15,.12,.1))+.25*sin(p.zxy*1.7-o.w*vec3(.23,.19,.21));}vec3 P(vec3 p){vec3 d=(Q(p*E+F)-m.xyz)*M;d+=.035*m.w*sin(d.yzx*2.5/m.w+o.w*vec3(1.3,1.1,.9));float x=d.x*n.x-d.y*n.y,y=d.x*n.y+d.y*n.x,v=y*n.z-d.z*n.w,q=m.w-(y*n.w+d.z*n.z);return vec3(r*.5+vec2(x*o.y-v*o.z,x*o.z+v*o.y)*o.x/q,q);}" +
  "float H(float x){return fract(sin(x)*43758.5453);}" +
  "void main(){float T=o.w,bn=Z.x,ka=K.a;vec3 a0=A,b0=B;" +
  "if(S.z>0.){float q=dot(A,vec3(12.9898,78.233,37.719))+S.z*7.13;vec3 d=B-A;float L=max(length(d),1e-5);a0=A+d*H(q);" +
  "b0=a0+normalize(d/L*.6+vec3(H(q+1.),H(q+2.),H(q+3.))-.5+1e-4)*L*(.4+.6*H(q+4.));bn+=.12+.3*H(q+5.);ka*=.3;}" +
  "float g=clamp((T-bn)/.3,0.,1.);vec3 a=P(a0),b=P(mix(a0,b0,g));vec2 d=b.xy-a.xy;float L=length(d);d=L>0.?d/L:vec2(1,0);" +
  "float e=m.w/mix(a.z,b.z,S.y),nr=clamp(e,.3,4.),h=j.z*.7*nr*5.;U=vec2(S.x,0);W=.2;" +
  "vec3 c=K.rgb;float al=ka*(1.+2.*exp(-(T-bn)*6.)),f=exp(-(T-Z.y)*1.5);" +
  "if(T>=Z.y){c=vec3(.3+.7*f,.05+.1*f,.3-.25*f)+c*.2;al=ka*(.4+.6*f);}else if(j.y>.5&&j.x>0.){float g2=clamp((j.x-H(A.x*7.+A.y)*1.8)/1.2,0.,1.);c=mix(c,vec3(1.,.72,.3),g2);al*=1.+.5*g2;}" +
  "float sk=u+.9*exp(-pow((length(a0-k.xyz)-k.w*6.)/.7,2.))*exp(-k.w*2.5);if(T>=Z.y)al+=ka*.5*sk;c=mix(c,vec3(.82,.66,.46),clamp((1.-e)*1.1,0.,.5));C=vec4(c*(1.+.5*sk)+vec3(.12,.08,.04)*sk,.7*al*j.w*(1.+.7*sk)*clamp(.25+.75*e,0.,1.3));gl_Position=T<bn||min(a.z,b.z)<m.w*.04?vec4(2,2,2,1):vec4((mix(a.xy,b.xy,S.y)+vec2(-d.y,d.x)*S.x*h)/r*2.-1.,0,1);}"));
gl.attachShader(hp, sh(gl.FRAGMENT_SHADER, FS)); ["A", "B", "Z", "K", "S"].forEach((n, i) => gl.bindAttribLocation(hp, i, n)); gl.linkProgram(hp);
const [hM, hN, hO, hR, hJ, hU, hK, hX, hE, hF] = ["m", "n", "o", "r", "j", "u", "k", "M", "E", "F"].map(n => gl.getUniformLocation(hp, n));
{ const v: number[] = []; for (let t = 0; t < 11; t++) for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) v.push(a, b, t); gl.bindBuffer(gl.ARRAY_BUFFER, SB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); }
const VB = gl.createBuffer(), QB = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, QB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
const uR = gl.getUniformLocation(prog, "r");
// The glow: the scene is drawn into a texture (half float where the GPU has it, so a hot core can go past white), shrunk to a quarter and a
// sixteenth, each blurred, and all three added back. Everything on screen glows, the brighter the wider.
const post = (f: string) => { const o = gl.createProgram()!; gl.attachShader(o, sh(gl.VERTEX_SHADER, "attribute vec2 q;varying vec2 v;void main(){v=q*.5+.5;gl_Position=vec4(q,0,1);}"));
  gl.attachShader(o, sh(gl.FRAGMENT_SHADER, "precision mediump float;varying vec2 v;uniform sampler2D s,b,c,G;uniform vec2 d;" + f)); gl.bindAttribLocation(o, 0, "q"); gl.linkProgram(o); return o; };
// The background, under the glow (which paints over it, so the colours keep their colour on a bright ground): a tunnel of desert sand, honey and rose, swirling and forever zooming in,
// turning with the camera, swelling on every kick and warming toward wine as the search struggles; a ripple rings out from each note, a
// verdict sends a shockwave, and each gold answer is stamped into it from the picture itself (G), fading over ten seconds or so.
// e: camera, T, struggle; f: kick, clap, note flash, note age; g: note x, y, verdict age, solved; d: aspect, chord.
// It dances with everything: each note's ripple bends the sand round where it landed, the kick lunges the tunnel in and throws a ring out
// from the centre, the clap kinks the swirl, the twist and wobble breathe, the bands slide at the struggle's pace, and the rose accents drift
// through the bar's chord (eased in on the downbeat). e.x is spin plus roll, whole-turn safe (every angle term is a whole multiple of it).
const pComp = post("uniform vec4 e,f,g,N[24];uniform float H;uniform vec4 Q,Y;uniform mat3 L;" +
  // the web we are lost in, as a distance field: rods along three axes in every cell of space, folded three times (each fold turned and
  // 2.17 times finer), the whole of it bent by a slow drifting warp. In the lattice's own turning frame, anchored in the world (Y.xyz: the
  // focus, Y.w: the size of a cell)
  "float wf(vec3 p){p+=.6*sin(p.yzx*1.3+e.z*vec3(.21,.17,.13))+.2*sin(p.zxy*3.7-e.z*vec3(.3,.26,.34));float d=1e3,s=1.;for(int i=0;i<2;i++){vec3 q=mod(p+1.,2.)-1.;d=min(d,(min(min(length(q.xy),length(q.yz)),length(q.zx))-.015)*s);p=mat3(.8,.36,-.48,-.6,.48,-.64,0.,.8,.6)*p*2.17+vec3(.7,1.3,.4);s/=2.17;}return d;}" +
  "void main(){vec2 p=(v-.5)*vec2(d.x,1.);float n=length(p-g.xy),h=0.;vec2 P=vec2(0);for(int i=0;i<24;i++){vec4 m=N[i];vec2 o=p-m.xy;float D=length(o)+.02,k=fract(m.w),u=D*(12.+28.*k)-m.z*(5.+9.*k),E=exp(-m.z*1.1-D*(.8+1.5*k))*(1.-exp(-m.z*12.))*(1.+.4*step(1.,m.w))*step(.001,m.w),s=sin(u)*E;P+=(o*s+vec2(-o.y,o.x)*cos(u*.7)*E*.5)/D*.06;h+=s;}p+=P/(1.+length(P)*4.);" +
  // the sand is a space round you, not a tunnel: read by the direction each pixel looks (rd, from the same camera as the tree: L takes the
  // camera's frame to the lattice's, Q: roll cos sin, the distance, the focal length over the height), so it turns and drifts as the camera
  // swims, flows on its own, faster as the search struggles, and never zooms; the note waves bend it (p is already rippled)
  "float r=length(p)+1e-3,T=e.z;vec2 sc=vec2(p.x,-p.y);vec3 ro=vec3(0,0,Q.z)*L,rd=normalize(vec3((sc.x*Q.x+sc.y*Q.y)/Q.w,(sc.y*Q.x-sc.x*Q.y)/Q.w,-1.))*L,u=rd*2.5+.35*sin(rd.yzx*4.+T*vec3(.13,.11,.09))+vec3(0,T*.22,0),ac=vec3(0);" +
  "float s1=sin(u.x*3.+u.y*2.+T*.07+f.y*.4)*.5+.5,s2=sin(u.y*4.-u.z*3.+T*(.1+.3*e.w))*.5+.5,s3=sin(u.z*5.+u.x*2.-T*.11+d.y*1.7)*.5+.5;" +
  "vec3 z=(mix(vec3(.62,.48,.34),vec3(.86,.74,.54),s1*s2)+mix(vec3(.8,.55,.5),.55+.4*cos(d.y*.9+vec3(0,2.1,4.2)),.35)*s3*.2)*(.86+.14*exp(-r*1.6))*(1.+.18*f.x+.05*f.z+.06*H)+vec3(1.,.93,.8)*exp(-r*2.5)*(.08+.2*H);z=mix(z,z*vec3(1.,.8,.78),e.w*.5)*(1.+.3*h)+vec3(1.,.8,.5)*max(h,0.)*.12" +
  "+vec3(.9,.7,.45)*smoothstep(.02,0.,abs(r-(1.-f.x)*1.2))*f.x*.12" +
  "+vec3(.8,.5,.22)*smoothstep(.012,0.,abs(n-f.w*.9))*exp(-f.w*4.)*.2+(g.w>.5?vec3(1.,.75,.3):vec3(1.,.2,.2))*smoothstep(.03,0.,abs(r-g.z*.7))*exp(-g.z*1.5)*.18" +
  ";" +
  // and we fall through it, for ever: the web streams up past us (and the sand flows up), the tree falling with us
  // the ray (rd, above), marched through the web: each rod a crisp core one pixel wide at its distance, a soft glow round it, hues
  // drifting through space, the far ones melting into the sand; it beats with the heart (H) and lights up under the note waves (h)
  "float t=Q.z*.15,al=0.,px=1./(Q.w*900.);" +
  "for(int i=0;i<20;i++){vec3 p=ro+rd*t+Y.xyz+vec3(0,T*1.2,0);float dd=wf(p/Y.w)*Y.w,fw=px*t*1.5+.002*Y.w,st=max(dd*.75,fw*.5+.015*Y.w),k=smoothstep(fw,0.,dd)+.25*exp(-max(dd,0.)/(.05*Y.w))*st/Y.w,fo=exp(-t/(3.*Q.z))*smoothstep(.2*Q.z,.8*Q.z,t);" +
  "vec3 hc=.55+.45*cos(6.2832*(dot(p,vec3(.05,.03,.04))/Y.w+vec3(0,.33,.67)+e.z*.02));hc=mix(hc,vec3(1.,.82,.55),.35);float a=clamp(k*fo*(.35+.5*H+.4*max(h,0.)),0.,1.)*(1.-al);ac+=hc*a;al+=a;if(al>.95)break;t+=st;}" +
  "z=z*(1.-.15*al)+ac*.7;gl_FragColor=vec4(z*.82+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.,1);}");
const uE = gl.getUniformLocation(pComp, "e"), uH = gl.getUniformLocation(pComp, "H"), uQ = gl.getUniformLocation(pComp, "Q"), uY = gl.getUniformLocation(pComp, "Y"), uL = gl.getUniformLocation(pComp, "L"), uN = gl.getUniformLocation(pComp, "N"), uF = gl.getUniformLocation(pComp, "f"), uG = gl.getUniformLocation(pComp, "g");
let rw = 0, rh = 0;
const pass = (o: WebGLProgram, dx: number, dy: number) => { gl.useProgram(o); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, rw, rh);
  gl.uniform2f(gl.getUniformLocation(o, "d"), dx, dy); gl.drawArrays(gl.TRIANGLES, 0, 3); };
/** Colour: a cosine rainbow, h going once round from 0 to 1 */
const K_NS = [1.2, .7, 1.8, .6], K_SZ = [14, 10, 30, 0, 12, 7, 0, 16, 10, 9, 22], K_ST = [26, 22, 30, 40, 26, 16, 50, 26, 22, 18, 22], K_FL = [4, 4, 3, 5, 5, 9, 2, 4, 4, 6, 1.5],
  K_AZ = [0, 0, 3.4, 0, 1.2, 2.2, 0, 4, 0, -.9, 5.2], K_SS = [34, 24, 44, 22], K_SR = [70, 34, 110, 55], K_HT = [1.4, .6, 2.2, .8], K_OM = [.12, .03, .22, -.14];
// the rules' colours (gold kept, violet open, red broken, gold when solved), made once
const RC_OK = [1, .78, .35, .3], RC_KEPT = [1, .8, .45, .16], RC_OPEN = [.65, .55, 1, .1], RC_BAD = [.9, .3, .3, .2], RC_BR = [1, .25, .2, .3];
const C3_0 = [1, .3, .15], C3_1 = [.6, .4, 1], C3_2 = [1, .85, .6], C3_3 = [1, .4, .8], C3_4 = [.4, 1, 1], C3_5 = [.55, .3, 1], C3_6 = [1, 1, 1], C3_7 = [1, .3, .2], C3_8 = [1, .8, .35], C3_9 = [1, .35, .2]; // colours, made once
const ring = (n: number) => { const R = Array.from({ length: 64 }, () => new Array(n).fill(0)); let i = 0; return () => R[i++ & 63]; };
const r3 = ring(3), r3b = ring(3), r4 = ring(4), r5 = ring(5), r3c = ring(3), r3d = ring(3);
const hue = (h: number) => { const o = r3(), a = 2 * Math.PI * h; o[0] = .5 + .5 * Math.cos(a); o[1] = .5 + .5 * Math.cos(a - 2.0944); o[2] = .5 + .5 * Math.cos(a - 4.1888); return o; };
const hsh = (j: number, s: number) => { const v = Math.sin(j * 12.9898 + s * 78.233) * 43758.5453; return v - Math.floor(v); };
let V = new Float32Array(9 * 6 * 4096), nv = 0;
function put(x: number, y: number, u: number, v: number, cw: number, r: number, g: number, b: number, a: number) { V[nv] = x; V[nv + 1] = y; V[nv + 2] = u; V[nv + 3] = v; V[nv + 4] = cw; V[nv + 5] = r; V[nv + 6] = g; V[nv + 7] = b; V[nv + 8] = a; nv += 9; }
const quad = (ax: number, ay: number, bx: number, by: number, hw: number, core: number, r: number, g: number, b: number, a: number) => {
  // a line from a to b, hw pixels either side (a spark when a == b: a square hw across)
  let dx = bx - ax, dy = by - ay; const L = Math.hypot(dx, dy); if (L) { dx /= L; dy /= L; } else dx = 1; const nx = -dy * hw, ny = dx * hw, sp = ax == bx && ay == by;
  const ex = sp ? dx * hw : 0, ey = sp ? dy * hw : 0;
  if (nv + 54 > V.length) { const W = new Float32Array(V.length * 2); W.set(V); V = W; }
  // the four corners (across, and along for a spark, in units of hw), as two triangles 0 1 2, 0 2 3, written straight into V
  const q = sp ? 1 : 0, cw = core / hw;
  const x0 = ax - nx - ex, y0 = ay - ny - ey, x1 = ax + nx - ex, y1 = ay + ny - ey, x2 = bx + nx + ex, y2 = by + ny + ey, x3 = bx - nx + ex, y3 = by - ny + ey;
  put(x0, y0, -1, -q, cw, r, g, b, a); put(x1, y1, 1, -q, cw, r, g, b, a); put(x2, y2, 1, q, cw, r, g, b, a); put(x0, y0, -1, -q, cw, r, g, b, a); put(x2, y2, 1, q, cw, r, g, b, a); put(x3, y3, -1, q, cw, r, g, b, a);
};

// The tree's shape, worked out once per puzzle: each guess forks (true to the right, false to the left), each forced move is a short twig
// carrying on, and each level of guessing is .8 the size of the one before, so the tree is a fractal and the camera's zoom is its depth
// Every note splits: each branch, the moment it grows, throws out a fan of filaments that fork again, and the tighter the search is packed
// around it (forced moves tumbling in 32nds, contradictions close by) the more of them, the wider and the deeper they fork. A contradiction
// cracks open in red, all directions. The filaments live and die with the branch they came from.
// In 3D: the music lifts the tree. Each branch climbs or dives by the pitch of the note it plays (a melody is a mountain range), and the
// filaments fan out in every direction, a contradiction bursting as a sphere.
type Fil = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; o: number; l: number; red: boolean; leaf: boolean; a: number; e: number; L: number };
type Shape = { x: number[]; y: number[]; z: number[]; th: number[]; g: number[]; die: number[]; born: number[]; box: number[]; ch: number[]; cs: number[]; tip: number; path: number[]; fil: Fil[]; hair: Float32Array; hb?: WebGLBuffer | null };
const shapes = new Map<Puzzle, Shape>();
// Each puzzle grows out of the last one's answer: its root sits on the tip of the gold path, so the trees chain into one living thing, each
// built on the answer before it (after an impossible one, the next starts where that one did)
const roots = new Map<Puzzle, number[]>();
function root(p: Puzzle): number[] {
  let r = roots.get(p); if (r) return r;
  const q = p.t0 > 0 ? at(p.t0 - 1e-3).p : p;
  if (q == p) r = [0, 0, 0]; else { const s = shape(q), k = q.ok ? s.tip : 0; r = [s.x[k], s.y[k], s.z[k]]; }
  roots.set(p, r); return r;
}
function shape(p: Puzzle): Shape {
  let s = shapes.get(p); if (s) return s;
  const o0 = root(p), n = p.nodes.length, x = [o0[0]], y = [o0[1]], z = [o0[2]], g = [0], th = [Math.PI / 2], die = new Array(n).fill(1e9), born = new Array(n).fill(p.ts), ch = new Array(n).fill(0);
  p.ev.forEach((e, i) => { if (e.k < 2) born[e.node] = p.t[i]; }); // every birth first: a back-up must not reach branches not grown yet
  // in 3D, not on a sheet: each branch has a direction, and a guess forks it in a plane that turns by the golden angle at every level (true
  // one way, false the other), the way a plant fills space; a forced move bends off toward its own side; th is the heading seen from above
  const D3 = [[0, 1, 0]];
  for (let j = 1; j < n; j++) {
    const o = p.nodes[j], u = o.up, k = Math.pow(.92, g[u]), d = D3[u], l = o.guess ? k : .38 * k, b = o.guess ? .9 * (u ? 1 : 1.3) + (hsh(j, 1) - .5) * .4 : .3 + .5 * hsh(j, 1);
    const f = o.guess ? g[u] * 2.39996 + hsh(u, 4) * 6.283 : hsh(j, 4) * 6.283, rf = Math.abs(d[2]) < .9 ? [0, 0, 1] : [1, 0, 0];
    let e1 = [d[1] * rf[2] - d[2] * rf[1], d[2] * rf[0] - d[0] * rf[2], d[0] * rf[1] - d[1] * rf[0]]; const el = Math.hypot(e1[0], e1[1], e1[2]); e1 = e1.map(v => v / el);
    const e2 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]], sd = o.v > 0 ? -1 : 1;
    const nd = [0, 1, 2].map(i => d[i] * Math.cos(b) + sd * Math.sin(b) * (Math.cos(f) * e1[i] + Math.sin(f) * e2[i])); D3.push(nd);
    th.push(Math.atan2(nd[1], nd[0])); x.push(x[u] + l * nd[0]); y.push(y[u] + l * nd[1]); g.push(g[u] + (o.guess ? 1 : 0));
    z.push(z[u] + l * nd[2] + l * (note(o.v, chord(born[j])) - 80) / 12 * .4); // and its note lifts it: up for high, down for low (80 is mid-range)
  }
  p.ev.forEach((e, i) => {
    if (e.k == 3) for (let j = e.node; j < n && born[j] <= p.t[i]; j++) if (die[j] > p.t[i]) die[j] = p.t[i]; // a back-up: the guess and all that grew from it (the search is depth first, so that is the run of branches after it)
  });
  if (!p.ok) for (let j = 0; j < n; j++) die[j] = Math.min(die[j], p.te);
  // the answer: the branch still alive at the end, from its tip back to the root
  let tip = n - 1; while (tip > 0 && die[tip] < 1e8) tip--; const path: number[] = []; if (p.ok) for (let j = tip; j > 0; j = p.nodes[j].up) path.push(j);
  // how chaotic each note is: steps packed within half a second of it, contradictions counting triple
  p.ev.forEach((e, i) => { if (e.k > 1) return; let c = 0; for (let k = Math.max(0, i - 12); k < Math.min(p.ev.length, i + 13); k++) if (Math.abs(p.t[k] - p.t[i]) < .5) c += p.ev[k].k == 2 ? 3 : 1; ch[e.node] = Math.min(1, Math.max(0, (c - 5) / 12)); });
  const fil: Fil[] = [];
  // how far the sprays reach: the first filament against the branch it leaves (STR[0]) and each level against the last (STR[1]), long enough to fill the screen
  const STR = [5, .8];
  // a fan of filaments leaving (x0, y0, z0) heading a (around) and el (up); "all" is a burst every way, spread over a sphere (the golden angle)
  const spray = (o: number, x0: number, y0: number, z0: number, a: number, el: number, l: number, lv: number, t: number, c: number, red: boolean, all = false) => {
    const m = all ? 7 : lv ? 2 : 2 + Math.round(c * 4), sp = (lv ? 1.1 : 1.6) * (1 + c);
    for (let i = 0; i < m; i++) {
      const b = a + (all ? i * 2.39996 : (m > 1 ? i / (m - 1) - .5 : 0) * sp) + (hsh(o * 31 + i, lv + 7) - .5) * (.4 + c), e = all ? Math.asin(2 * (i + .5) / m - 1) : el + (hsh(o * 13 + i, lv + 5) - .5) * (1.2 + c),
        L = l * (.55 + .4 * hsh(o * 17 + i, lv + 3)), ce = Math.cos(e), x1 = x0 + L * Math.cos(b) * ce, y1 = y0 + L * Math.sin(b) * ce, z1 = z0 + L * Math.sin(e);
      const deeper = lv < (red ? 1 : c > .45 ? 3 : c > .1 ? 2 : 1);
      fil.push({ x0, y0, z0, x1, y1, z1, t: t + lv * .07 + i * .012, o, l: lv, red, leaf: !deeper, a: b, e, L });
      if (deeper) spray(o, x1, y1, z1, b, e, L * STR[1], lv + 1, t, c, red);
    }
  };
  for (let j = 1; j < n; j++) { const u = p.nodes[j].up; spray(j, x[j], y[j], z[j], th[j], Math.atan2(z[j] - z[u], Math.hypot(x[j] - x[u], y[j] - y[u])), (p.nodes[j].guess ? .34 : .24) * STR[0] * Math.pow(.92, g[j]) * (1 + ch[j] * .8), 0, born[j], ch[j], false); }
  p.ev.forEach((e, i) => { if (e.k == 2) spray(e.node, x[e.node], y[e.node], z[e.node], hsh(i, 9) * 6.3, 0, .3 * STR[0] * Math.pow(.92, g[e.node]), 0, p.t[i], 1, true, true); });
  const box = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y), Math.min(...z), Math.max(...z)];
  // the hair: from the tip of every last filament, three finer ones, and three from each of those (two levels, or one if a huge puzzle would
  // pass the budget), 12 floats each (the GPU makes the quads and the twigs)
  const leaves = fil.filter(f => f.leaf), deep = leaves.length * 12 <= 45000, per = deep ? 12 : 3, hair = new Float32Array(leaves.length * per * 12);
  let hv = 0;
  const put = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, t: number, d: number, c: number[], al: number) => {
    hair.set([x0, y0, z0, x1, y1, z1, t, d, c[0], c[1], c[2], al], hv); hv += 12; };
  const fork = (f: Fil, k: number, x0: number, y0: number, z0: number, a: number, el: number, l: number, lv: number, t: number) => {
    for (let i = 0; i < 3; i++) {
      const b = a + (i - 1) * 1.1 + (hsh(k * 7 + i, lv + 11) - .5) * 1.2, e = el + (hsh(k * 5 + i, lv + 13) - .5) * 1.8, L = l * (.7 + .5 * hsh(k * 11 + i, lv + 17)), ce = Math.cos(e),
        x1 = x0 + L * Math.cos(b) * ce, y1 = y0 + L * Math.sin(b) * ce, z1 = z0 + L * Math.sin(e);
      put(x0, y0, z0, x1, y1, z1, t + i * .02, die[f.o], f.red ? [1, .3, .15] : hue(Math.abs(p.nodes[f.o].v) / N * .8 + g[f.o] * .05 + (lv + 3) * .09 + t * .03 + i * .04), f.red ? .45 : .32);
      if (deep && lv == 0) fork(f, k * 3 + i + 1, x1, y1, z1, b, e, L * .85, 1, t + .12);
    }
  };
  leaves.forEach((f, k) => fork(f, k * 13 + f.o, f.x1, f.y1, f.z1, f.a, f.e, f.L * 1.05, 0, f.t + .22));
  // running sums of the branch points in the order they grow (weight, then weighted x, y, z, x²+y²+z²), for the centre and spread of the tree at
  // any moment, each point weighted by how frantic the search was round it: the stains, where the web piles up, pull the camera in
  const cs = [0, 0, 0, 0, 0]; for (let j = 0; j < n; j++) { const q = .05 + ch[j] * ch[j], k = j * 5; cs.push(cs[k] + q, cs[k + 1] + q * x[j], cs[k + 2] + q * y[j], cs[k + 3] + q * z[j], cs[k + 4] + q * (x[j] * x[j] + y[j] * y[j] + z[j] * z[j])); }
  shapes.set(p, s = { x, y, z, th, g, die, born, box, ch, cs, tip, path, fil, hair });
  if (shapes.size > 12) { const [k0, v0] = shapes.entries().next().value!; if (v0.hb) gl.deleteBuffer(v0.hb); shapes.delete(k0); } // only the last few puzzles: a run never ends
  return s;
}
/** Where the camera wants to be at T: [x, y, log size, z, heading x, y, z, action] (action: how thick the notes are landing; it stays well back
 * and dives in as it rises). The camera operator reads the score ahead (it is all worked out
 * already): it heads for where the next two seconds of the search will happen, centred .35 s ahead, so it is always where the notes are, arriving as they land, and it
 * faces the way the search is moving. Between searches, the heart of the stains grown so far (each branch point weighted by how frantic the
 * search was round it), with no heading. */
function aim(T: number): number[] {
  const { p } = at(T), s = shape(p), i = last(p, T);
  if (T >= p.ts && i >= 0 && T < p.te) {
    let W = 0, X = 0, Y = 0, Z = 0, R = 0, hx = 0, hy = 0, hz = 0, q = -1, A = 0;
    for (let k = Math.max(0, last(p, T - 1)); k < p.ev.length && p.t[k] < T + 2; k++) {
      const e = p.ev[k], n = e.k == 3 ? p.nodes[e.node].up : e.node, w = Math.exp(-Math.pow((p.t[k] - T - .35) / .7, 2)), x = s.x[n], y = s.y[n], z = s.z[n];
      if (Math.abs(p.t[k] - T - .2) < .6) A++; W += w; X += w * x; Y += w * y; Z += w * z; R += w * (x * x + y * y + z * z);
      if (q >= 0) { hx += w * (x - s.x[q]); hy += w * (y - s.y[q]); hz += w * (z - s.z[q]); } q = n;
    }
    X /= W; Y /= W; Z /= W; const r = Math.sqrt(Math.max(0, R / W - X * X - Y * Y - Z * Z)), hl = Math.hypot(hx, hy, hz) || 1;
    return [X, Y, Math.log(Math.max(.35, r + .5 * Math.pow(.8, s.g[q]))), Z, hx / hl, hy / hl, hz / hl, Math.min(1, A / 6)];
  }
  if (p.ok && T >= p.te && s.path.length) { // found: the gold path, looking along it to its tip, where the next tree will grow
    let X = 0, Y = 0, Z = 0, R = 0; for (const j of s.path) { X += s.x[j]; Y += s.y[j]; Z += s.z[j]; R += s.x[j] ** 2 + s.y[j] ** 2 + s.z[j] ** 2; }
    const m = s.path.length; X /= m; Y /= m; Z /= m; const r = Math.sqrt(Math.max(0, R / m - X * X - Y * Y - Z * Z)), t = s.tip, hx = s.x[t] - s.x[0], hy = s.y[t] - s.y[0], hz = s.z[t] - s.z[0], hl = Math.hypot(hx, hy, hz) || 1;
    return [X * .6 + s.x[t] * .4, Y * .6 + s.y[t] * .4, Math.log(Math.max(.6, r * 1.3)), Z * .6 + s.z[t] * .4, hx / hl, hy / hl, hz / hl, 0];
  }
  let lo = 1, hi = p.nodes.length;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s.born[m - 1] <= T) lo = m; else hi = m - 1; } // how many branch points have grown
  const c = s.cs, k = lo * 5, q = c[k], x = c[k + 1] / q, y = c[k + 2] / q, z = c[k + 3] / q, r = Math.sqrt(Math.max(0, c[k + 4] / q - x * x - y * y - z * z));
  return [x, y, Math.log(Math.max(.6, r)), z, 0, 0, 0, 0];
}
/** How the search has turned the lattice by T, as a rotation vector: every step nudges it about its switch's own axis (a guess firmly, a clash
 * hardest, a back-up back, a forced move barely), eased in over .8 s and kept, so its turn is the history of the search: it moves exactly
 * when the music does and rests in the silences. Nothing turns on a clock. Earlier puzzles' pushes are summed once and remembered (OMB) */
const push = (z: Puzzle, k: number, o: number[], f: number) => { const e = z.ev[k]; if (e.k > 3) return; const s = e.k == 2 ? e.c * 3 + 1 : Math.abs(e.v), a = [hsh(s, 5) - .5, hsh(s, 6) - .5, hsh(s, 7) - .5],
  r = K_OM[e.k] * f / (Math.hypot(a[0], a[1], a[2]) || 1); for (let i = 0; i < 3; i++) o[i] += r * a[i]; };
const OMB = new Map<Puzzle, number[]>();
function omBase(p: Puzzle): number[] { let b = OMB.get(p); if (b) return b; const q = p.t0 > 0 ? at(p.t0 - 1e-3).p : p; if (q == p) b = [0, 0, 0]; else { b = omBase(q).slice(); for (let k = 0; k < q.ev.length; k++) push(q, k, b, 1); } OMB.set(p, b); return b; }
function om(T: number) { const p = at(T).p, o = omBase(p).slice(); for (let k = 0; k < p.ev.length && p.t[k] <= T; k++) { const x = Math.min(1, (T - p.t[k]) / .8); push(p, k, o, x * x * (3 - 2 * x)); } return o; }
/** A rotation vector as a matrix (row-major 3x3) */
const rod = (w: number[]) => { const t = Math.hypot(w[0], w[1], w[2]) || 1e-9, [a, b, c] = w.map(v => v / t), s = Math.sin(t), q = 1 - Math.cos(t);
  return [1 - q * (b * b + c * c), -s * c + q * a * b, s * b + q * a * c, s * c + q * a * b, 1 - q * (a * a + c * c), -s * a + q * b * c, -s * b + q * a * c, s * a + q * b * c, 1 - q * (a * a + b * b)]; };
/** The heart: a slow lub-dub, once a second (beats one and three of the bar), the lub then a softer dub a fifth of a second later; the lattice
 * swells with it, the web brightens, and a light from the heart of the tunnel breathes with it */
const heart = (T: number) => { const x = T % (BAR / 2), e = (y: number) => y < 0 ? 0 : (1 - Math.exp(-y * 25)) * Math.exp(-y * 7); return e(x) + .6 * e(x - .22); };
/** How far the camera has swung round in the breakdowns by T: the calm (1 - action, squared, so only real lulls count) summed over time on a
 * half-second grid, remembered as it grows (a pure function of T: a video frame is the page's), and read between the grid points */
const CALM = [0];
/** The heat at T (0..1): how hard the notes are coming (guesses and clashes weigh most), from the last few seconds and the next half second
 *  (the score is known), so a smooth function of T */
function heatAt(T: number) { const { p, q } = at(T); let ht = 0;
  for (const z of [q, p]) if (z) for (let k = Math.max(0, last(z, T - 3)); k < z.ev.length && z.t[k] < T + .8; k++) { const e = z.ev[k], d = z.t[k] - T; if (e.k > 3) continue;
    ht += Math.exp(-d * d / (d > 0 ? .125 : 2)) * K_HT[e.k]; }
  return 1 - Math.exp(-ht / 3); }
/** The loop, in turns: the camera tumbles round the lattice end over end, over the top and under the belly and on round, never resting and
 *  with no up or down (no gravity); the heavy notes drive it faster and bring it in, diving. Integrated on a 10 Hz grid and kept, so it is a
 *  pure function of T. */
/** Every voice the synth plays, step by step (32nds): [kind, pitch (midi), loudness, pan, delay (s)]. The synth's own schedule() is run
 *  here with its voice calls caught instead of sounded, and its struggle carried the same way render() carries it, so this is exactly
 *  what is heard. Kinds as music.ts (0 bell, 1 pluck, 2 bass, 3 kick, 4 clap, 5 hat, 6 boom, 7 stab, 8 glide, 9 tick), and 10 the pad
 *  taking up the bar's chord. Kept as it grows. */
const HEARD: number[][][] = [], ear = new Synth(0);
let ears: number[][] = [];
ear.v = (k: number, m: number, a: number, pan: number) => { ears.push([k, m, a, pan, ear.dl]); };
ear.vs = { push: (o: { f: number; a: number; pan: number; t: number }) => ears.push([9, 69 + 12 * Math.log2(o.f / 440), o.a, o.pan, -o.t]) } as any;
function heard(st: number) { while (HEARD.length <= st) { const i = HEARD.length; ears = []; ear.st += (struggle(i * STEP) - ear.st) * .25; ear.schedule(i);
  if (i % 32 == 0) for (const d of [0, 2, 4, 6]) ears.push([10, KEY + deg(chord(i * STEP) + d), .1, (d - 3) * .2, 0]); HEARD.push(ears); } return HEARD[st]; }
const LOOP = [0], ORB = [0], APART = [0];
/** How far apart the stars have drifted (0 together): they wander off through the slow parts, and every answer found draws them back
 *  together over a couple of seconds (and then they start drifting off again). Same grid as the loop. */
function apart(T: number) { loop(T); const k = Math.max(0, T * 10), i = k | 0; return APART[i] + (APART[i + 1] - APART[i]) * (k - i); }
/** The orbit, in turns: the camera always circles the lattice, faster in the slow moments when it is pulled right out. Same grid as the loop. */
function orbit(T: number) { loop(T); const k = Math.max(0, T * 10), i = k | 0; return ORB[i] + (ORB[i + 1] - ORB[i]) * (k - i); }
function loop(T: number) { const k = Math.max(0, T * 10), i = k | 0;
  while (LOOP.length < i + 2) { const h = heatAt(LOOP.length / 10), c = LOOP[LOOP.length - 1];
    LOOP.push(c + .0045 * (1 - .55 * h * h)); // never at rest, no up or down: always tumbling round, the heavy notes driving it faster
    ORB.push(ORB[ORB.length - 1] + .0018 + (1 - h) ** 2 * .0022);
    { const t = APART.length / 10, z = at(t).p, a = APART[APART.length - 1]; APART.push(z.ok && t > z.te && t - z.te < 2.5 ? a * .93 : Math.min(3, a + (1 - h) ** 2 * .012)); } }
  return LOOP[i] + (LOOP[i + 1] - LOOP[i]) * (k - i); }
function swing(T: number) { const k = Math.max(0, T * 2), i = k | 0; while (CALM.length < i + 2) { const q = Math.max(0, 1 - cam(CALM.length * .5)[7] * 2.5); CALM.push(CALM[CALM.length - 1] + q * q * .5); } return CALM[i] + (CALM[i + 1] - CALM[i]) * (k - i); }
/** The camera: the aim over 3 s either side (the score is known ahead; the heading, which way the search is going, over a wider bell than the place, so the camera turns slower than it travels), sampled on a fixed grid so a note landing never ticks it, a bell curve wide enough that a new puzzle, an answer or a turn in
 * the search is swum into, never jumped; a pure function of time, so a video frame is the page's */
function cam(T: number) { const c = [0, 0, 0, 0, 0, 0, 0, 0], ws = [0, 0]; const g = Math.round(T * 10); for (let k = -30; k <= 30; k++) { const t = (g + k) / 10, a = aim(t), w = [.6, 1].map(s => Math.exp(-Math.pow((t - T) / s, 2) / 2)); ws[0] += w[0]; ws[1] += w[1]; for (let j = 0; j < 8; j++) c[j] += a[j] * w[+(j > 3 && j < 7)]; } return c.map((v, j) => v / ws[+(j > 3 && j < 7)]); }

// The title and end cards, demoscene ANSI (as Track 03's): 5x7 letters of VGA text-mode cells shaded down each letter over a ░ shadow
const FT = "AehhvhhhNhpljhhhDuhhhhhuEvgguggvBuhhuhhuRuhhukihOehhhhheSfgge11uPuhhugggVhhhhha4Yhha4444Zv1248gv426aiv222eh168gv7v124888.00000cc"; // a letter, then its 7 rows (5 bits each, base 32)
// glow for the 2D layers too: the layer, blurred, added back onto itself twice
const glo = document.createElement("canvas"), gc = glo.getContext("2d")!;
const glow = (k: HTMLCanvasElement, r: number) => { const gw = Math.max(1, k.width >> 2), gh = Math.max(1, k.height >> 2);
  if (glo.width != gw || glo.height != gh) { glo.width = gw; glo.height = gh; } else gc.clearRect(0, 0, gw, gh);
  gc.filter = `blur(${Math.max(1, r / 4)}px)`; gc.drawImage(k, 0, 0, gw, gh); gc.filter = "none";
  const c = k.getContext("2d")!; c.save(); c.globalAlpha = 1; c.globalCompositeOperation = "lighter"; c.drawImage(glo, 0, 0, k.width, k.height); c.drawImage(glo, 0, 0, k.width, k.height); c.restore(); };
const vga = (i: number) => { const v = (m: number) => (i & m ? 170 : 0) + (i & 8 ? 85 : 0); return `rgb(${v(4)},${i == 6 ? 85 : v(2)},${v(1)})`; };
const card = (id: string, lines: [string, number, number[]][]) => { const k = document.getElementById(id) as HTMLCanvasElement, tx = k.getContext("2d")!;
  lines.forEach(([s, y, g]) => { for (const sd of [1, 0]) [...s].forEach((ch, i) => { let o = 0; while (o < FT.length && FT[o] != ch) o += 8; const f = FT.slice(o + 1);
    if (ch > " ") for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (parseInt(f[r], 32) >> 4 - c & 1) {
      const X = ((81 - s.length * 6 >> 1) + i * 6 + c + sd) * 9, Y = y + (r + sd) * 8;
      if (sd) { tx.fillStyle = vga(8); for (let p = 0; p < 8; p += 2) for (let q = p & 2; q < 9; q += 4) tx.fillRect(X + q, Y + p, 1, 1); }
      else { tx.fillStyle = vga(g[r]); tx.fillRect(X, Y, 9, 8); } } }); }); glow(k, 3); return k; };
const tc = card("t", [["4.27", 250, [15, 11, 11, 3, 9, 1, 1]], ["P VS NP", 380, [15, 14, 14, 6, 12, 4, 4]]]);
const ec = card("e", [["DARED BY", 280, [15, 7, 7, 7, 8, 8, 8]], ["ENZO", 376, [15, 10, 10, 2, 2, 3, 3]]]);
const TOY = matchMedia("(pointer: coarse)").matches, TAPS: number[][] = []; // a touch screen: the toy; where fingers came down, and when
let dsD = 0, dsT = -1, QZ = 1, eqOn = true, eqT = -1e9, gk = 0, tt = -9, te = -1e9, endT = 1e9, orc = -9, dz = -9, lastT = 0;
// what the viewer has done to the camera (spin a, tilt p, zoom z, pan x y w), all easing back to 0, and the last frame's view, for panning
let drag = { a: 0, p: 0, z: 0, x: 0, y: 0, w: 0, r: 0 }, view = { cy: 1, sy: 0, cp: 1, sp: 0, D: 1, f: 1, cr: 1, sr: 0 };

let W = 0, H = 0;
let NP: number[] | null = null; // where the newest note's branch is on screen (0..1), for the score's thread
let flew = -1e9; // when someone last touched it (the hint that it is live bows out for a while after)
let VM = [1, 0, 0, 0, 1, 0, 0, 0, 1]; // the lattice's own turn and stretch, last frame (for panning)
/** The camera, for proj and segm (filled once a frame in draw; see there). */
const CV = new Float64Array(25);
/** A point on screen: [x, y, how much nearer than the aim], or null behind the camera. The warp, the lattice's turn, the wobble, the camera. */
function proj(x: number, y: number, z: number) {
  const T = CV[12], u = x + .7 * Math.sin(y * .6 + T * .15) + .25 * Math.sin(z * 1.7 - T * .23) - CV[9], v = y + .7 * Math.sin(z * .6 + T * .12) + .25 * Math.sin(x * 1.7 - T * .19) - CV[10], t = z + .7 * Math.sin(x * .6 + T * .1) + .25 * Math.sin(y * 1.7 - T * .21) - CV[11];
  const d0 = CV[0] * u + CV[1] * v + CV[2] * t, d1 = CV[3] * u + CV[4] * v + CV[5] * t, d2 = CV[6] * u + CV[7] * v + CV[8] * t, WA = CV[13], WF = CV[14];
  const dx = d0 + WA * Math.sin(d1 * WF + T * 1.3), dy = d1 + WA * Math.sin(d2 * WF + T * 1.1), dz = d2 + WA * Math.sin(d0 * WF + T * .9), x1 = dx * CV[15] - dy * CV[16], y1 = dx * CV[16] + dy * CV[15], y2 = y1 * CV[17] - dz * CV[18], D = CV[19], dp = D - (y1 * CV[18] + dz * CV[17]);
  if (dp < D * .04) return null; const o = r3b(), k = CV[22] / dp; o[0] = CV[23] / 2 + (x1 * CV[20] - y2 * CV[21]) * k; o[1] = CV[24] / 2 + (x1 * CV[21] + y2 * CV[20]) * k; o[2] = D / dp; return o;
}
/** A line on screen, or null off screen or behind the camera: [x0, y0, x1, y1, how much thicker for being near]. */
function segm(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const a = proj(x0, y0, z0); if (!a) return null; const ax = a[0], ay = a[1], an = a[2], b = proj(x1, y1, z1); if (!b) return null; const w = CV[23], h = CV[24];
  if (Math.max(ax, b[0]) < -50 || Math.min(ax, b[0]) > w + 50 || Math.max(ay, b[1]) < -50 || Math.min(ay, b[1]) > h + 50) return null;
  const o = r5(); o[0] = ax; o[1] = ay; o[2] = b[0]; o[3] = b[1]; o[4] = Math.min(4, Math.max(.3, (an + b[2]) / 2)); return o;
}
/** The stars' own constants, worked out once (they were hashed afresh every frame): per star, its 4 random numbers. */
const SKC = new Float64Array(480 * 4); for (let j = 0; j < 480; j++) { SKC[j * 4] = hsh(j, 16); SKC[j * 4 + 1] = hsh(j, 17); SKC[j * 4 + 2] = hsh(j, 13); SKC[j * 4 + 3] = hsh(j, 15); }
/** Where each switch is for the web this frame (x y z, by switch number). */
const WSP = new Float64Array((24 + 1) * 3), WPT = new Float64Array(4 * 3);
/** The rules' web: every rule a woven triangle of arcs between its three switches, each switch where the search last set it (on its branch),
 *  or, still open, floating in a cloud of possibility round the focus. Kept rules glow gold, open ones a faint violet, a broken one flares red
 *  the moment it breaks, all gold once solved. Number-only: the projection and the line quads written out in place. */
function web(cls: number[][], sv: Int8Array, bk: number, ok: boolean, na0: number, px: number, pulse: number) {
  const T = CV[12], WA = CV[13], WF = CV[14], Dc = CV[19], hw2 = CV[23] / 2, hh2 = CV[24] / 2, W = CV[23], H = CV[24];
  for (let ci = 0; ci < cls.length; ci++) { const cl = cls[ci];
    let kept = false, set = 0; for (let q = 0; q < 3; q++) { const vq = sv[Math.abs(cl[q])]; if (vq * Math.sign(cl[q]) > 0) kept = true; if (vq) set++; }
    const st = kept ? 2 : set == 3 ? 0 : 1, br = ci == bk, fb = br ? Math.exp(-na0 * 2) : 0, C = ok ? RC_OK : br ? RC_BR : st == 2 ? RC_KEPT : st == 1 ? RC_OPEN : RC_BAD, al = (br ? .3 + 1.6 * fb : C[3]) * (1 + 3 * pulse), core0 = (1 + 2 * fb) * px;
    for (let k = 0; k < 3; k++) { const A = Math.abs(cl[k]) * 3, B = Math.abs(cl[(k + 1) % 3]) * 3;
      // the edge's four points, projected (WPT: x, y, nearness; nearness < 0 behind the camera)
      for (let i = 0; i < 4; i++) { const X = WSP[A] + (WSP[B] - WSP[A]) * i / 3, Y = WSP[A + 1] + (WSP[B + 1] - WSP[A + 1]) * i / 3, Z = WSP[A + 2] + (WSP[B + 2] - WSP[A + 2]) * i / 3;
        const pu = X + .7 * Math.sin(Y * .6 + T * .15) + .25 * Math.sin(Z * 1.7 - T * .23) - CV[9], pv = Y + .7 * Math.sin(Z * .6 + T * .12) + .25 * Math.sin(X * 1.7 - T * .19) - CV[10], pt = Z + .7 * Math.sin(X * .6 + T * .1) + .25 * Math.sin(Y * 1.7 - T * .21) - CV[11];
        const d0 = CV[0] * pu + CV[1] * pv + CV[2] * pt, d1 = CV[3] * pu + CV[4] * pv + CV[5] * pt, d2 = CV[6] * pu + CV[7] * pv + CV[8] * pt;
        const ex = d0 + WA * Math.sin(d1 * WF + T * 1.3), ey = d1 + WA * Math.sin(d2 * WF + T * 1.1), ez = d2 + WA * Math.sin(d0 * WF + T * .9), x1 = ex * CV[15] - ey * CV[16], y1 = ex * CV[16] + ey * CV[15], y2 = y1 * CV[17] - ez * CV[18], dp = Dc - (y1 * CV[18] + ez * CV[17]);
        const kf = CV[22] / dp; WPT[i * 3] = hw2 + (x1 * CV[20] - y2 * CV[21]) * kf; WPT[i * 3 + 1] = hh2 + (x1 * CV[21] + y2 * CV[20]) * kf; WPT[i * 3 + 2] = dp < Dc * .04 ? -1 : Dc / dp; }
      for (let i = 0; i < 3; i++) { const ax = WPT[i * 3], ay = WPT[i * 3 + 1], an = WPT[i * 3 + 2], bx = WPT[i * 3 + 3], by = WPT[i * 3 + 4], bn = WPT[i * 3 + 5];
        if (an < 0 || bn < 0 || Math.max(ax, bx) < -50 || Math.min(ax, bx) > W + 50 || Math.max(ay, by) < -50 || Math.min(ay, by) > H + 50) continue;
        const nr = Math.min(4, Math.max(.3, (an + bn) / 2)), core = core0 * nr, hwd = core * 6, hf = Math.min(.25, Math.max(0, (1 - nr) * .7)), aa = al * Math.min(1.3, .25 + .75 * nr);
        const cr = C[0] + (.82 - C[0]) * hf, cg = C[1] + (.66 - C[1]) * hf, cb = C[2] + (.46 - C[2]) * hf, cw = core / hwd;
        let dx = bx - ax, dy = by - ay; const L = Math.sqrt(dx * dx + dy * dy); if (L) { dx /= L; dy /= L; } else dx = 1; const nx = -dy * hwd, ny = dx * hwd;
        if (nv + 54 > V.length) { const W2 = new Float32Array(V.length * 2); W2.set(V); V = W2; }
        for (let q = 0; q < 6; q++) { const c4 = LQC[q], side = c4 == 1 || c4 == 2 ? 1 : -1, px_ = c4 < 2 ? ax : bx, py_ = c4 < 2 ? ay : by;
          V[nv] = px_ + side * nx; V[nv + 1] = py_ + side * ny; V[nv + 2] = side; V[nv + 3] = 0; V[nv + 4] = cw; V[nv + 5] = cr; V[nv + 6] = cg; V[nv + 7] = cb; V[nv + 8] = aa; nv += 9; } } } }
}
/** A line quad's corners as two triangles, 0 1 2, 0 2 3 (0, 1 at the start, 2, 3 at the end; 1 and 2 on the + side). */
const LQC = [0, 1, 2, 0, 2, 3];
/** The notes sounding now, for the sky: 8 numbers each (x y z, age, weight, r g b), up to 28. */
const NSB = new Float64Array(28 * 8);
/** The sky: a field of stars hangs round the search (fixed in its space, so they swing past as the camera flies), and every one of them lights
 *  on every note: each note sends a ripple out through the whole field from where it was played, every star flashing in the note's colour as
 *  the wave reaches it (a guess bright, a clash brightest); between notes they glow faintly, twinkling. Through the slow parts they drift apart
 *  (ap), and each answer found draws them back. And every joint of the lattice glows up the same way as each ripple passes through it. */
const SPX = [-1, 1, 1, -1, 1, -1], SPY = [-1, -1, 1, -1, 1, 1]; // a sprite's corners, as two triangles
function sky(T: number, c: number[], ap: number, nn: number, s: Shape, p: Puzzle, px: number) {
  const WA = CV[13], WF = CV[14], Dc = CV[19], hw2 = CV[23] / 2, hh2 = CV[24] / 2;
  for (let j = 0; j < 480; j++) {
    const y0 = 1 - 2 * (j + .5) / 480, th = j * 2.39996 + ap * 1.2 * (SKC[j * 4] - .5), y = Math.max(-1, Math.min(1, y0 + ap * .25 * (SKC[j * 4 + 1] - .5))), rr = Math.sqrt(1 - y * y), R = (3 + 4 * SKC[j * 4 + 2]) * (1 + ap * (.3 + .7 * SKC[j * 4 + 3])), X = c[0] + R * rr * Math.cos(th), Yy = c[1] + R * y, Z = c[3] + R * rr * Math.sin(th);
    let br = .1 * (.6 + .4 * Math.sin(T * 3 + j * 1.7)), r = .9 * br, g = .8 * br, b = .7 * br;
    for (let q = 0; q < nn * 8; q += 8) { const dx = X - NSB[q], dy = Yy - NSB[q + 1], dz = Z - NSB[q + 2], ag = NSB[q + 3] - Math.sqrt(dx * dx + dy * dy + dz * dz) / 14; if (ag < 0) continue;
      const fl = NSB[q + 4] * Math.exp(-ag * 4) * Math.min(1, ag * 40); br += fl; r += fl * NSB[q + 5]; g += fl * NSB[q + 6]; b += fl * NSB[q + 7]; }
    const pu = X + .7 * Math.sin(Yy * .6 + T * .15) + .25 * Math.sin(Z * 1.7 - T * .23) - CV[9], pv = Yy + .7 * Math.sin(Z * .6 + T * .12) + .25 * Math.sin(X * 1.7 - T * .19) - CV[10], pt = Z + .7 * Math.sin(X * .6 + T * .1) + .25 * Math.sin(Yy * 1.7 - T * .21) - CV[11];
    const d0 = CV[0] * pu + CV[1] * pv + CV[2] * pt, d1 = CV[3] * pu + CV[4] * pv + CV[5] * pt, d2 = CV[6] * pu + CV[7] * pv + CV[8] * pt;
    const ex = d0 + WA * Math.sin(d1 * WF + T * 1.3), ey = d1 + WA * Math.sin(d2 * WF + T * 1.1), ez = d2 + WA * Math.sin(d0 * WF + T * .9), x1 = ex * CV[15] - ey * CV[16], y1 = ex * CV[16] + ey * CV[15], y2 = y1 * CV[17] - ez * CV[18], dp = Dc - (y1 * CV[18] + ez * CV[17]);
    if (dp < Dc * .04) continue; const kf = CV[22] / dp, ox = hw2 + (x1 * CV[20] - y2 * CV[21]) * kf, oy = hh2 + (x1 * CV[21] + y2 * CV[20]) * kf, on = Dc / dp;
    const m = Math.max(.6, Math.min(2, on)) * px, k = 1 / br; { const sh = 12 * m, cw = (2 * m * (1 + Math.min(2, br))) / sh, sr = .1 + .9 * r * k, sg = .1 + .9 * g * k, sb = .1 + .9 * b * k, sa = 2.2 * Math.min(3, br); if (nv + 54 > V.length) { const W2 = new Float32Array(V.length * 2); W2.set(V); V = W2; }
      for (let q = 0; q < 6; q++) { const cx = SPX[q], cz = SPY[q]; V[nv] = ox + cx * sh; V[nv + 1] = oy + cz * sh; V[nv + 2] = cx; V[nv + 3] = cz; V[nv + 4] = cw; V[nv + 5] = sr; V[nv + 6] = sg; V[nv + 7] = sb; V[nv + 8] = sa; nv += 9; } } }
  for (let j = 1; j < p.nodes.length; j++) { if (s.born[j] > T) break; const X = s.x[j], Yy = s.y[j], Z = s.z[j];
    let br = .25, r = .25 * .9, g = .25 * .8, b = .25 * .6;
    for (let q = 0; q < nn * 8; q += 8) { const dx = X - NSB[q], dy = Yy - NSB[q + 1], dz = Z - NSB[q + 2], ag = NSB[q + 3] - Math.sqrt(dx * dx + dy * dy + dz * dz) / 10; if (ag < 0) continue;
      const fl = NSB[q + 4] * 1.6 * Math.exp(-ag * 3.5) * Math.min(1, ag * 40); br += fl; r += fl * NSB[q + 5]; g += fl * NSB[q + 6]; b += fl * NSB[q + 7]; }
    const pu = X + .7 * Math.sin(Yy * .6 + T * .15) + .25 * Math.sin(Z * 1.7 - T * .23) - CV[9], pv = Yy + .7 * Math.sin(Z * .6 + T * .12) + .25 * Math.sin(X * 1.7 - T * .19) - CV[10], pt = Z + .7 * Math.sin(X * .6 + T * .1) + .25 * Math.sin(Yy * 1.7 - T * .21) - CV[11];
    const d0 = CV[0] * pu + CV[1] * pv + CV[2] * pt, d1 = CV[3] * pu + CV[4] * pv + CV[5] * pt, d2 = CV[6] * pu + CV[7] * pv + CV[8] * pt;
    const ex = d0 + WA * Math.sin(d1 * WF + T * 1.3), ey = d1 + WA * Math.sin(d2 * WF + T * 1.1), ez = d2 + WA * Math.sin(d0 * WF + T * .9), x1 = ex * CV[15] - ey * CV[16], y1 = ex * CV[16] + ey * CV[15], y2 = y1 * CV[17] - ez * CV[18], dp = Dc - (y1 * CV[18] + ez * CV[17]);
    if (dp < Dc * .04) continue; const kf = CV[22] / dp, ox = hw2 + (x1 * CV[20] - y2 * CV[21]) * kf, oy = hh2 + (x1 * CV[21] + y2 * CV[20]) * kf, on = Dc / dp;
    const m = Math.max(.7, Math.min(2.5, on)) * px, k = 1 / br, dead = T >= s.die[j] ? .5 : 1;
    { const sh = 16 * m, cw = (2.6 * m * (1 + Math.min(2.5, br))) / sh, sr = .15 + .85 * r * k, sg = .15 + .85 * g * k, sb = .15 + .85 * b * k, sa = 2.4 * Math.min(3.5, br) * dead; if (nv + 54 > V.length) { const W2 = new Float32Array(V.length * 2); W2.set(V); V = W2; }
      for (let q = 0; q < 6; q++) { const cx = SPX[q], cz = SPY[q]; V[nv] = ox + cx * sh; V[nv + 1] = oy + cz * sh; V[nv + 2] = cx; V[nv + 3] = cz; V[nv + 4] = cw; V[nv + 5] = sr; V[nv + 6] = sg; V[nv + 7] = sb; V[nv + 8] = sa; nv += 9; } } }
}
/** Draw the moment T: the tree, the sparks, and the readout. */
export function draw(T: number, w: number, h: number) {
  if (cv.width != w || cv.height != h) { cv.width = w; cv.height = h; } W = w; H = h; lastT = T;
  const { p, q } = at(T), s = shape(p), c = cam(T), o3 = om(T), px = Math.max(1, h / 900);
  // the camera, in 3D: in the action, just behind it and facing the way the search is heading (between searches, slowly revolving inside the
  // stains), drifting a little (time alone, so a video frame matches the page), plus whatever the viewer has done. P is a point on screen:
  // [x, y, how much nearer than the aim] (null behind the camera)
  // Each new puzzle picks a shot, and the shot is the bell-curve blend of the picks over 3 s either side, so short puzzles never snap from a
  // half-blended shot and nothing ever cuts: [turn off, tilt, distance]: riding behind, tracking alongside, from below, close in, overhead
  const SHOT = [[0, 1.2, .5], [1.4, 1.1, .7], [-.9, 1.9, .55], [.5, 1.3, .3], [0, .5, 1]], pick = (z: Puzzle) => SHOT[Math.floor(hsh(Math.round(z.t0 * 16), 3) * 5)];
  const shot = [0, 0, 0]; let sw = 0; const g5 = Math.round(T * 5); for (let k = -20; k <= 20; k++) { const t = (g5 + k) / 5, v = pick(at(t).p), w = Math.exp(-Math.pow(t - T, 2) / 2); sw += w; for (let i = 0; i < 3; i++) shot[i] += v[i] * w; }
  for (let i = 0; i < 3; i++) shot[i] /= sw;
  // facing: wherever the search has turned the lattice (o3), steered toward the search's heading as much as it has one. Steered by the sine of the angle between them, so it
  // never flips: when the search doubles back, the camera sways rather than whipping round (blending the two as vectors let them cancel)
  const hl = Math.min(1, Math.hypot(c[4], c[5]) * 2), rv = Math.atan2(-Math.cos(o3[1]), -Math.sin(o3[1])), fc = rv + hl * .8 * Math.sin(Math.atan2(-c[4], -c[5]) - rv);
  // the breakdowns: when the notes thin out it pulls back (D, below) and swings round the cloud to a new point of view, up or down as well
  // as round, and the cloud turns with it; when the action comes back it dives in from there. sg: how far it has swung, all told
  // vertigo: the dolly zoom, always going one way or the other: the camera closes in while the lens widens just as much (vz), so the tree
  // stays its size and the space round it stretches and breathes, and you never quite know how deep anything is
  // and it flies, like a dove: wide swooping arcs round the cloud and back (never a spin), rising and falling, diving close and sweeping out,
  // gliding past the tree rather than staring at it; slow waves at odd rates, so the flight never repeats (fl: round, up, in, and the glide)
  const fl = [1.2 * Math.sin(T * .05 + .6 * Math.sin(T * .031)), .6 * Math.sin(T * .043 + 1), Math.exp(.6 * Math.sin(T * .067 + 2)), .3 * Math.sin(T * .071), .3 * Math.sin(T * .059 + 1), .25 * Math.sin(T * .083 + 2)];
  // and at the bottom of each dive it goes in for a kiss: it leans close, its head tilts, and the notes may slip off the edges a while (ks)
  const ks = Math.min(1, Math.max(0, (.95 - fl[2]) / .4)) ** 2;
  // and it orbits, without bounds: round the cloud once every two minutes or so, and over the top once every 75 s, on over the pole and
  // down the other side (the camera is matrices, not a look-at, so it never flips): looking up becomes looking down, in time
  const sg = swing(T), yaw = T * .02 + 2 * Math.PI * orbit(T) + fc + shot[0] + .5 * Math.sin(o3[0]) + .3 * sg + fl[0] + drag.a, lp = loop(T), pit = 2 * Math.PI * lp + .55 * Math.sin(2 * Math.PI * lp) + shot[1] - .4 * Math.atan(c[6]) * hl + .3 * Math.sin(T * .04) + .45 * Math.sin(sg * .45) + fl[1] + drag.p;
  // gimbal lock, for real: the moments the orbit passes a pole (looking straight down or straight up), when spin and roll are one axis
  gk = Math.exp(-Math.pow(((pit % Math.PI) + Math.PI) % Math.PI - Math.PI / 2, 2) / .015);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), vz = Math.exp(.45 * Math.sin(T * .11 + .5 * Math.sin(T * .05))), D0 = 3 * vz * Math.exp(drag.z), FL = .55 * Math.min(h, w * .62) / vz, ax = c[0] + fl[3] * 2.6 + drag.x, ay = c[1] + fl[4] * 2.6 + drag.y, az = c[3] + fl[5] * 2.6 + drag.w;
  // and it leans as the search pushes the lattice: a gentle roll, never a spiral
  const roll = .35 * Math.sin(o3[2] * .8) + .3 * ks + Math.PI * lp + T * .025 + .2 * Math.sin(T * .19) + drag.r, cr = Math.cos(roll), sr = Math.sin(roll);
  // The lattice moves too, in its own frame (so it tumbles against the sand, which turns only with the camera): around the focus it turns only
  // as the search pushes it (o3: every note a nudge about its switch's axis, kept), and it breathes: it stretches along three axes that the
  // same pushes turn, each swelling while another squeezes, and beats like a heart (heart, above).
  // M (row-major, 3x3) = turn · frame · stretch · frame⁻¹. A pure function of T, like the camera.
  const rot = (a: number, i: number, j: number) => { const m = [1, 0, 0, 0, 1, 0, 0, 0, 1]; m[i * 4] = m[j * 4] = Math.cos(a); m[i * 3 + j] = -Math.sin(a); m[j * 3 + i] = Math.sin(a); return m; };
  const mul = (a: number[], b: number[]) => a.map((_, k) => { const i = k / 3 | 0, j = k % 3; return a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; });
  const hb = heart(T), sc = Math.exp(.1 * Math.sin(T * .23)) * (1 + .07 * hb);
  const fq = rod([o3[1] * .7, o3[2] * .7, o3[0] * .7]), sx = [0, 2.1, 4.2].map((o, i) => sc * Math.exp(.22 * Math.sin(T * (.13 + .04 * i) + o)));
  const M = mul(rod(o3),
    mul(fq.map((v, k) => v * sx[k % 3]), [0, 3, 6, 1, 4, 7, 2, 5, 8].map(k => fq[k]))); VM = M;
  // and space itself is warped: two layers of sine fields (a big slow one that snakes the spine, a small quick one that kinks it), drifting so
  // the bends crawl along the tree; the camera looks at the warped focus, so it stays on the action (as in the hair's shader, Q)
  const Wp = (x: number, y: number, z: number) => [x + .7 * Math.sin(y * .6 + T * .15) + .25 * Math.sin(z * 1.7 - T * .23), y + .7 * Math.sin(z * .6 + T * .12) + .25 * Math.sin(x * 1.7 - T * .19), z + .7 * Math.sin(x * .6 + T * .1) + .25 * Math.sin(y * 1.7 - T * .21)], wa = Wp(ax, ay, az);
  // every note on screen: each note sounding now (the last 1.5 s, and the next 1.5: the score is known) asks the camera to stand far enough back that it
  // lands inside the frame (whatever the roll); each ask swells in before its note and ebbs after, so the camera backs off and comes in
  // gliding, never jumping. D: the swim (D0), or further when the notes need it
  let Dm = 0; const fit = Math.min(w, h) * .55 / FL;
  for (const z of [q, p]) if (z) { const zs = shape(z); for (let k = Math.max(0, last(z, T - 2)); k < z.ev.length && z.t[k] < T + 1.4; k++) { const e = z.ev[k], a = T - z.t[k]; if (e.k > 3) continue;
    const n = e.k == 3 ? z.nodes[e.node].up : e.node, X0 = zs.x[n], Y0 = zs.y[n], Z0 = zs.z[n], u = X0 + .7 * Math.sin(Y0 * .6 + T * .15) + .25 * Math.sin(Z0 * 1.7 - T * .23) - wa[0], v = Y0 + .7 * Math.sin(Z0 * .6 + T * .12) + .25 * Math.sin(X0 * 1.7 - T * .19) - wa[1], t = Z0 + .7 * Math.sin(X0 * .6 + T * .1) + .25 * Math.sin(Y0 * 1.7 - T * .21) - wa[2], dx = M[0] * u + M[1] * v + M[2] * t, dy = M[3] * u + M[4] * v + M[5] * t, dz = M[6] * u + M[7] * v + M[8] * t;
    const x1 = dx * cy - dy * sy, y1 = dx * sy + dy * cy, sw = a < 0 ? Math.max(0, 1 + a / .7) : a > 1 ? Math.max(0, 1 - (a - 1) / 1) : 1;
    Dm = Math.max(Dm, sw * sw * (3 - 2 * sw) * (y1 * sp + dz * cp + Math.hypot(x1, y1 * cp - dz * sp) / fit)); } }
  // dv: how hard it is diving round the loop (its speed, in turns a second, over a second either side). It only comes in close while it
  // dives through the turn; everything else, slow or busy, is watched from out wide
  const bel = Math.sin(Math.PI * (lp - Math.floor(lp))) ** 2, dv = heatAt(T) ** 1.3; // dives with the heavy notes // bel: how far round under the belly
  const D1 = Math.min(D0 * 1.3, Math.max(D0, Dm * 1.08 * (1 - .6 * ks))) ;
  let reach = 2.5; for (const z of [q, p]) if (z) { const zs = shape(z); for (let j = 1; j < zs.x.length && zs.born[j] <= T; j += 2) reach = Math.max(reach, Math.hypot(zs.x[j] - c[0], zs.y[j] - c[1], zs.z[j] - c[3])); } // (the last puzzle too: its tree is still there round the new one)
  const Dc = D1 * .95 * (1 - .1 * bel), Do = Math.min(D1 * 1.9, Math.max(D1 * 1.5, vz * 1.2 * reach)), Dt = Dc + (Do - Dc) * (1 - dv) ** 1.5;
  if (dsT >= 0 && T > dsT && T - dsT < .5) dsD += (Dt - dsD) * (1 - Math.exp(-(T - dsT) / 2.2)); else dsD = Dt; dsT = T;
  const D = Math.max(dsD, Dm * 1.06); // in close only while it dives round the loop, and never so close a note is lost
  view = { cy, sy, cp, sp, D, f: FL, cr, sr }; if (DEBUG) (view as any).dbg = [yaw, pit, roll, dv, D, hl, c[4], c[5], c[6], shot[0], 0, lp, D0, Dm];
  // and it wobbles: sine waves run through the cloud along all three axes (a few waves across the view, sized by the camera's distance so the
  // wobble reads the same near or far), as in the hair's shader
  const WA = .035 * D, WF = 2.5 / D;
  for (let i = 0; i < 9; i++) CV[i] = M[i]; CV[9] = wa[0]; CV[10] = wa[1]; CV[11] = wa[2]; CV[12] = T; CV[13] = WA; CV[14] = WF; CV[15] = cy; CV[16] = sy; CV[17] = cp; CV[18] = sp; CV[19] = D; CV[20] = cr; CV[21] = sr; CV[22] = FL; CV[23] = w; CV[24] = h;
  const P = proj;
  nv = 0;
  const ph = phase(p, T), ok = ph == 2, k = T - p.te, i0 = last(p, T), fr = i0 >= 0 ? (p.ev[i0].k == 3 ? p.nodes[p.ev[i0].node].up : p.ev[i0].node) : 0;
  const win = ok ? Math.exp(-Math.max(0, k - .5) / 1.6) : 0;
  // every note is a shock: a flash through the whole tree, and a bright front racing out through the branches from where it was played; the
  // dead ones answer it too (they are still alive), and every kick adds a little
  const ne = i0 >= 0 && T < p.te + .1 ? p.ev[i0] : null, nn = ne ? (ne.k == 3 ? p.nodes[ne.node].up : ne.node) : 0, na0 = ne ? T - p.t[i0] : 9;
  const pulse = (ne ? .8 * Math.exp(-na0 * 9) * (ne.k == 2 ? 1.4 : 1) : 0) + (T > BAR ? .1 * Math.exp(-(T % (BAR / 4)) * 5) : 0) + .22 * hb, shk = [s.x[nn], s.y[nn], s.z[nn], na0];
  const shock = (j: number) => 1.6 * pulse + 2.2 * Math.exp(-Math.pow((Math.hypot(s.x[j] - shk[0], s.y[j] - shk[1], s.z[j] - shk[2]) - na0 * 6) / .7, 2)) * Math.exp(-na0 * 2.5);
  if (0 && q) { const r = shape(q), f = 1 - (T - p.t0) / BAR; for (let j = 1; j < q.nodes.length; j++) { const u = q.nodes[j].up, gold = q.ok && r.die[j] > 1e8;
    quad(w / 2 + (r.x[u] - r.box[0] - (r.box[2] - r.box[0]) / 2) * h / 4 * f, h * .2 + (r.y[u] - r.box[1]) * h / 4 * f, w / 2 + (r.x[j] - r.box[0] - (r.box[2] - r.box[0]) / 2) * h / 4 * f, h * .2 + (r.y[j] - r.box[1]) * h / 4 * f, 6 * px, 1.6 * px, gold ? 1 : .5, gold ? .75 : .25, gold ? .3 : .6, f * f * .8); } }
  // a branch's colour at T: its switch's hue, drifting with depth and time; dead ones flash red and sink to an ember; the answer's go gold
  const tint = (j: number, b: number, lv: number, red: boolean): number[] => {
    const fresh = Math.exp(-(T - b) * 5);
    let [r, g, bl] = red ? [1, .25 + .3 * hsh(j, lv), .1] : hue(Math.abs(p.nodes[j].v) / N * .8 + s.g[j] * .05 + lv * .09 + T * .03 + (T - dz < 5 ? (T - dz) * (2 + lv + s.g[j] * .3) : 0)), a = 1; // (for 5 s after someone types enzo, a disco)
    if (T >= s.die[j]) { const f = Math.exp(-(T - s.die[j]) * 1.5); [r, g, bl] = [r * .25 + .3 + .7 * f, g * .2 + .05 + .1 * f, bl * .3 + .3 - .25 * f]; a = .45 + .7 * f;
      if (!p.ok && T >= p.te) { [r, g, bl] = [.9, .15 + .2 * hsh(j, 2), .25]; a = .5 * Math.exp(-(T - p.te) * .6) + .2; } }
    else if (ok && !red) { const d = s.g[j] / Math.max(1, s.g[fr]), wave = Math.exp(-Math.pow((d - k * 2) * 4, 2)), m = Math.min(1, Math.max(0, (k - d * 1.3) / 1.1));
      [r, g, bl] = [r + (1 - r) * m, g + (.7 + .15 * hsh(j, lv) - g) * m, bl + (.25 + .2 * lv / 3 - bl) * m]; a = a + (.8 + win - a) * m + 2.5 * wave; } // the colours arrive at gold: a tide up the tree, root to tips, each branch blending from its own colour
    const sk = shock(j); if (T >= s.die[j]) a += .5 * sk;
    const o = r4(); o[0] = r * (1 + .5 * sk) + fresh + .12 * sk; o[1] = g * (1 + .5 * sk) + fresh + .08 * sk; o[2] = bl * (1 + .5 * sk) + fresh + .04 * sk; o[3] = (a + fresh * 2.5) * (1 + .8 * sk); return o;
  };
  // a line on screen, or null when it is off screen or behind the camera; [x0, y0, x1, y1, how much thicker for being near]
  const seg = segm;
  // a branch bent through the warp: n pieces, each its own line (the warp curves what was a straight stick)
  const bend = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, n: number, f: (q: number[]) => void) => { for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, q = seg(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, z0 + (z1 - z0) * a, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b, z0 + (z1 - z0) * b); if (q) f(q); } };
  const fog = (n: number) => Math.min(1.3, .25 + .75 * n); // deep water: the far side of the tree dims, what swims past glows
  // and air: the further past the focus, the more a strand takes the sand's colour (as the hair's shader does), so distance reads as depth
  const hz = (n: number, r: number, g: number, b: number) => { const f = Math.min(.25, Math.max(0, (1 - n) * .7)), o = r3c(); o[0] = r + (.82 - r) * f; o[1] = g + (.66 - g) * f; o[2] = b + (.46 - b) * f; return o; };
  for (const f of s.fil) {
    if (f.t > T) continue;
    const gr = Math.min(1, (T - f.t) / .22), q4 = seg(f.x0, f.y0, f.z0, f.x0 + (f.x1 - f.x0) * gr, f.y0 + (f.y1 - f.y0) * gr, f.z0 + (f.z1 - f.z0) * gr); if (!q4) continue;
    const tc = tint(f.o, f.t, f.l + 1, f.red), core = Math.max(.5, (1.2 - .25 * f.l) * px * q4[4]) * (1 + 1.5 * Math.exp(-(T - f.t) * 6)), hc = hz(q4[4], tc[0], tc[1], tc[2]);
    quad(q4[0], q4[1], q4[2], q4[3], core * 9, core, hc[0], hc[1], hc[2], tc[3] * (f.red ? .8 : .55 - .1 * f.l) * (1 + s.ch[f.o] * .6) * fog(q4[4]));
  }
  for (let j = 1; j < p.nodes.length; j++) {
    const b = s.born[j]; if (b > T) break;
    const u = p.nodes[j].up, gr = Math.min(1, (T - b) / .1), gs = p.nodes[j].guess, tc = tint(j, b, 0, false), r = tc[0], g = tc[1], bl = tc[2], a = tc[3];
    bend(s.x[u], s.y[u], s.z[u], s.x[u] + (s.x[j] - s.x[u]) * gr, s.y[u] + (s.y[j] - s.y[u]) * gr, s.z[u] + (s.z[j] - s.z[u]) * gr, 4, q4 => { const core = (gs ? 2.4 : 1.5) * px * q4[4] * (1 + 2 * Math.exp(-(T - b) * 5));
      const hc = hz(q4[4], r, g, bl); quad(q4[0], q4[1], q4[2], q4[3], core * 11, core, hc[0], hc[1], hc[2], a * (gs ? 1 : .8) * fog(q4[4])); });
    // and its note: a spark at the branch's tip the moment it plays, in its colour, fading over a second
    if (T - b < 1.2) { const o = P(s.x[j], s.y[j], s.z[j]); if (o) { const m = Math.max(.9, Math.min(2.5, o[2])), f = Math.exp(-(T - b) * 3.5); quad(o[0], o[1], o[0], o[1], (gs ? 26 : 18) * px * m, (gs ? 3.5 : 2.5) * px * m * (1 + f), .5 + r * .5, .5 + g * .5, .5 + bl * .5, 2.4 * f); } }
  }
  // The rules: what makes it hard. Each rule ties three switches together, so the one line of the search is caught in a web: every rule a
  // woven triangle of arcs between its three switches, each switch where the search last set it (on its branch), or, still open, floating in
  // a cloud of possibility round the focus. Kept rules glow gold, open ones a faint violet, and a broken one flares red the moment it breaks
  { const sv = new Int8Array(N + 1), sn = new Int32Array(N + 1), tr: number[] = [];
    for (let i = 0; i <= i0; i++) { const e = p.ev[i]; if (e.k < 2) { const v = Math.abs(e.v); sv[v] = Math.sign(e.v); sn[v] = e.node; tr.push(v); }
      if (e.k == 3) while (tr.length && sn[tr[tr.length - 1]] >= e.node) sv[tr.pop()!] = 0; }
    const sat = (l: number) => { const v = Math.abs(l), o = r3d(); if (sv[v]) { o[0] = s.x[sn[v]]; o[1] = s.y[sn[v]]; o[2] = s.z[sn[v]]; return o; }
      const y = 1 - 2 * (v - .5) / N, r = Math.sqrt(1 - y * y), a = v * 2.39996 + T * .03; o[0] = c[0] + 2.2 * r * Math.cos(a); o[1] = c[1] + 2.2 * y; o[2] = c[3] + 2.2 * r * Math.sin(a); return o; };
    const bk = ne && ne.k == 2 && na0 < 1 ? ne.c : -1;
    for (let v = 1; v <= N; v++) { const o = v * 3; if (sv[v]) { WSP[o] = s.x[sn[v]]; WSP[o + 1] = s.y[sn[v]]; WSP[o + 2] = s.z[sn[v]]; }
      else { const y = 1 - 2 * (v - .5) / N, r = Math.sqrt(1 - y * y), an = v * 2.39996 + T * .03; WSP[o] = c[0] + 2.2 * r * Math.cos(an); WSP[o + 1] = c[1] + 2.2 * y; WSP[o + 2] = c[3] + 2.2 * r * Math.sin(an); } }
    web(p.cl, sv, bk, ok, na0, px, pulse); }
  // the last puzzle lingers (a solved one longer), and its answer's gold path stays lit, the new tree growing out of its tip
  // a gold answer never leaves: it settles into the backdrop (the last two, the older dimmer) that each new tree grows over
  const pv = p.t0 > 0 ? at(p.t0 - 1e-3).p : p, pfd = pv.ok ? Math.max(.45, Math.exp(-(T - p.t0) / 12)) : Math.exp(-(T - p.t0) / 5), pv2 = pv.t0 > 0 ? at(pv.t0 - 1e-3).p : pv;
  // and the gold lights the space round it: a soft gaussian glow off every gold answer (this one once found, the last two behind), fading away
  // into the latte, breathing with the notes
  for (const [z, pz, a] of [[s, p, ok ? 1 : 0], [shape(pv), pv, pv != p && pv.ok ? pfd : 0], [shape(pv2), pv2, pv2 != pv && pv2.ok ? .4 : 0]] as [Shape, Puzzle, number][])
    if (a) z.path.forEach((j, i) => { if (i % 2) return; const o = P(z.x[j], z.y[j], z.z[j]); if (o) quad(o[0], o[1], o[0], o[1], h * .3 * Math.min(2, o[2]), h * .12 * Math.min(2, o[2]), 1, .62, .25, .07 * a * (1 + .5 * pulse)); });
  if (pv != p && pv.ok) { const r = shape(pv); for (const j of r.path) { const u = pv.nodes[j].up; bend(r.x[u], r.y[u], r.z[u], r.x[j], r.y[j], r.z[j], 4, q4 => quad(q4[0], q4[1], q4[2], q4[3], 9 * px * q4[4], 2 * px * q4[4], 1, .72, .3, (.6 + .6 * pulse) * pfd * fog(q4[4]))); } }
  // sparks: the frontier, contradictions (at a node: its point on screen, and how near)
  const at3 = (n: number) => P(s.x[n], s.y[n], s.z[n]);
  const fp = at3(fr); NP = fp && [fp[0] / w, fp[1] / h];
  if (ph == 1 && fp) { const [r, g, bl] = hue(Math.abs(p.nodes[fr].v) / N * .8 + s.g[fr] * .05 + T * .03), m = Math.max(.9, Math.min(1.6, fp[2])); quad(fp[0], fp[1], fp[0], fp[1], 40 * px * m, 6 * px * m * (1 + .3 * Math.sin(T * 25)), .5 + r * .5, .5 + g * .5, .5 + bl * .5, 1.6); }
  for (let i = i0; i >= 0 && p.t[i] > T - .8; i--) if (p.ev[i].k == 2) { const o = at3(p.ev[i].node), f = Math.exp(-(T - p.t[i]) * 4); if (o) { const m = Math.max(.9, Math.min(3, o[2])); quad(o[0], o[1], o[0], o[1], 60 * px * m, (8 + 30 * (1 - f)) * px * m, 1, .2, .15, 2.5 * f); } }
  if (T >= p.te && T - p.te < 1.5) { const f = Math.exp(-(T - p.te) * 2), o = at3(ok ? fr : 0); if (o) quad(o[0], o[1], o[0], o[1], h * .5, h * (.03 + .2 * (1 - f)), ok ? 1 : .9, ok ? .8 : .1, ok ? .4 : .2, 1.2 * f); }
  const star = (X: number, Y: number, sz: number, r: number, g: number, b: number, f: number, sd: number) => {
    if (f < .02) return; sz *= 1.5; const L = sz * (1.4 + 3.2 * f), t0 = .3 * Math.sin(sd) + T * .2;
    quad(X, Y, X, Y, sz * .9, sz * .18 * (1 + 2 * f), 1, 1, 1, 6 * f); // the hot white point
    quad(X, Y, X, Y, sz * 1.8, sz * .4, r, g, b, 3 * f); // its colour round it
    for (let k = 0; k < 8; k++) { const a = t0 + k * Math.PI / 4, l = k % 2 ? L * .45 : L; quad(X - l * Math.cos(a), Y - l * Math.sin(a), X + l * Math.cos(a), Y + l * Math.sin(a), Math.min(sz * .1, 4 * px), Math.min(sz * .025, 1 * px) + .7 * px, .4 + .6 * r, .4 + .6 * g, .4 + .6 * b, 3.6 * f); } };
  for (let i = TAPS.length - 1; i >= 0; i--) { const tp = TAPS[i], a = (performance.now() - tp[2]) / 1000; if (a > 1.6) { TAPS.splice(i, 1); continue; }
    const X = tp[0] * w / innerWidth, Y = tp[1] * h / innerHeight, [r, g, b] = hue(tp[3]), f = Math.exp(-a * 2.5), rr = h * .18 * (1 - Math.exp(-a * 4));
    star(X, Y, 46 * px, r, g, b, f, tp[3] * 9);
    for (let k = 0; k < 20; k++) { const t0 = k / 20 * 6.2832, t1 = (k + 1) / 20 * 6.2832; quad(X + rr * Math.cos(t0), Y + rr * Math.sin(t0), X + rr * Math.cos(t1), Y + rr * Math.sin(t1), 6 * px, 1.6 * px, r, g, b, 1.6 * f); } }
  // every note is a little supernova where it was played: a white-hot flash, a shockwave ring racing out, and ejecta flung every way in its
  // switch's colour, slowing as they go. A guess is the big one, a forced pluck a small one, a clash blows up red and widest, and a back-up
  // runs backwards: the ring falls in and the ejecta are pulled home (a branch giving up)
  for (let i = i0; i >= 0 && T - p.t[i] < 1.1; i--) { const e = p.ev[i]; if (e.k > 3) continue;
    const a = T - p.t[i], n = e.k == 3 ? p.nodes[e.node].up : e.node, o = at3(n); if (!o) continue;
    if (o[0] < 0 || o[0] > w || o[1] < 0 || o[1] > h) { const ed = 14 * px, X = Math.min(w - ed, Math.max(ed, o[0])), Y = Math.min(h - ed, Math.max(ed, o[1])), [r, g, b] = e.k == 2 ? C3_0 : hue(Math.abs(e.v) / N * .8 + T * .03);
      quad(X, Y, X, Y, 16 * px, 3 * px, r, g, b, 2.5 * Math.exp(-a * 3) * (.6 + .4 * Math.sin(T * 30))); continue; }
    const m = Math.max(.7, Math.min(2.5, o[2])) * px, R = K_SR[e.k] * m, inv = e.k == 3, f = Math.exp(-a * 3), gr = inv ? Math.exp(-a * 4) : 1 - Math.exp(-a * 5);
    const [r, g, b] = e.k == 2 ? C3_0 : inv ? C3_1 : hue(Math.abs(e.v) / N * .8 + s.g[n] * .05 + T * .03);
    quad(o[0], o[1], o[0], o[1], R * .9, R * .12 * (1 + 2 * Math.exp(-a * 9)), .6 + .4 * r, .6 + .4 * g, .6 + .4 * b, 3 * Math.exp(-a * 7)); // the flash
    star(o[0], o[1], K_SS[e.k] * m, r, g, b, Math.exp(-a * 4.5), i); // and its star
    const rr = R * gr, ns = 16; // the ring
    for (let k = 0; k < ns; k++) { const t0 = k / ns * 6.2832, t1 = (k + 1) / ns * 6.2832; quad(o[0] + rr * Math.cos(t0), o[1] + rr * Math.sin(t0), o[0] + rr * Math.cos(t1), o[1] + rr * Math.sin(t1), 5 * m, 1.3 * m, r, g, b, 1.6 * f); }
    const ne = e.k == 1 ? 6 : 11; // the ejecta
    for (let k = 0; k < ne; k++) { const th = (k + hsh(i * 7 + k, 4)) / ne * 6.2832, v = .6 + .8 * hsh(i * 13 + k, 5), d1 = R * 1.5 * v * gr, d0 = d1 * (inv ? 1.25 : .7), cs = Math.cos(th), sn = Math.sin(th);
      quad(o[0] + d0 * cs, o[1] + d0 * sn, o[0] + d1 * cs, o[1] + d1 * sn, 4 * m, 1.1 * m, .1 + .9 * r, .1 + .9 * g, .1 + .9 * b, 2 * f * (.5 + .5 * v)); } }
  // and every other voice you hear has its place too, round the lattice (so they swing past with the camera): up for pitch, across for its
  // pan, each kind its own mark. The kick is a ring thrown out round the heart of it, the clap a pink spray, the hats little cyan blinks high
  // up, the bass a deep violet orb low down, a boom a great white swell, the check's ticks a gold run climbing across, the answer's chord gold
  // bells, the pad's chord four soft lanterns at the change. (The search's own notes are the supernovas at their branches, above.)
  for (let st = Math.floor(T / STEP), k0 = st; st >= 0 && st > k0 - 22; st--) for (const [kd, m, am, pan, dl] of heard(st)) {
    if (kd == 1 || kd == 8 || (kd == 0 && am > .2) || (kd == 7 && am < .15)) continue; // the search's notes: drawn at their branches
    const a = T - st * STEP - dl; if (a < 0 || a > 1.3) continue;
    const el = kd == 3 || kd == 6 ? 0 : kd == 5 ? 1.6 : kd == 2 ? -1.6 : Math.max(-1.4, Math.min(1.6, (m - 66) / 14)), az = pan * 1.6 + K_AZ[kd] + hsh(st, kd) * .3;
    const sr = Math.min(1, D * .16), R = kd == 3 || kd == 6 ? 0 : 3.3 * sr, o = P(c[0] + R * Math.cos(az), c[1] + el * 1.4 * sr, c[3] + R * Math.sin(az)); if (!o) continue; // (the shell shrinks as the camera comes in, so it is always in front of it)
    const mm = Math.max(.7, Math.min(2.2, o[2])) * px, fl = Math.exp(-a * K_FL[kd]);
    const [r, g, b] = kd == 3 ? C3_2 : kd == 4 ? C3_3 : kd == 5 ? C3_4 : kd == 2 ? C3_5 : kd == 6 ? C3_6 : kd == 7 ? C3_7 : kd == 9 || kd == 0 ? C3_8 : hue(m / 12);
    if (kd == 3 || kd == 6) { const rr = (kd == 6 ? h * .5 : h * .22) * (1 - Math.exp(-a * 4)) * mm / px; for (let q = 0; q < 24; q++) { const t0 = q / 24 * 6.2832, t1 = (q + 1) / 24 * 6.2832; quad(o[0] + rr * Math.cos(t0), o[1] + rr * Math.sin(t0), o[0] + rr * Math.cos(t1), o[1] + rr * Math.sin(t1), 6 * mm, 1.6 * mm, r, g, b, 1.4 * fl * (.5 + am)); } }
    else if (kd == 4) for (let q = 0; q < 8; q++) { const t = q / 8 * 6.2832 + hsh(st, q), d = 40 * mm * (1 - Math.exp(-a * 6)); quad(o[0], o[1], o[0] + d * Math.cos(t), o[1] + d * Math.sin(t), 4 * mm, 1.2 * mm, r, g, b, 2 * fl); }
    star(o[0], o[1], K_ST[kd] * mm, r, g, b, Math.exp(-a * 5) * (kd == 10 ? .6 : 1), st * 11 + kd);
    const sz = K_SZ[kd] * mm * (.6 + am);
    quad(o[0], o[1], o[0], o[1], sz * 2, sz * .22 * (1 + 2 * fl), .15 + .85 * r, .15 + .85 * g, .15 + .85 * b, 2.6 * fl * (kd == 10 ? .6 : 1)); }
  // and the sky answers: a field of stars hangs round the search (fixed in its space, so they swing past as the camera flies), and every one
  // of them lights on every note: each note sends a ripple out through the whole field from where it was played, every star flashing in the
  // note's colour as the wave reaches it (a guess bright, a clash brightest), and between notes they glow faintly, twinkling
  { let nn = 0; const ap = apart(T);
    for (let i = i0; i >= 0 && T - p.t[i] < 1.4 && nn < 28; i--) { const e = p.ev[i]; if (e.k > 3) continue; const n = e.k == 3 ? p.nodes[e.node].up : e.node, o = nn * 8, cl = e.k == 2 ? C3_9 : hue(Math.abs(e.v) / N * .8 + T * .03);
      NSB[o] = s.x[n]; NSB[o + 1] = s.y[n]; NSB[o + 2] = s.z[n]; NSB[o + 3] = T - p.t[i]; NSB[o + 4] = K_NS[e.k]; NSB[o + 5] = cl[0]; NSB[o + 6] = cl[1]; NSB[o + 7] = cl[2]; nn++; }
    sky(T, c, ap, nn, s, p, px); }
  if (orc >= 0 && T - orc < 4 && p.ok) { const f = 1 - (T - orc) / 4; let n = p.nodes.length - 1; while (n > 0 && s.die[n] < 1e8) n--; for (; n > 0; n = p.nodes[n].up) { const u = p.nodes[n].up, q4 = seg(s.x[u], s.y[u], s.z[u], s.x[n], s.y[n], s.z[n]); if (q4) quad(q4[0], q4[1], q4[2], q4[3], 14 * px, 3 * px, 1, .85, .3, 2 * f); } }
  rw = w; rh = h;
  // No textures anywhere: the background (sand and the ray-marched web) is drawn straight onto the screen, then the lattice over it, every
  // strand exact, each laying its colour over the sand as much as it is bright (its own glow is in its shader), so the faint little sparks and
  // notes keep their colour on a light ground)
  gl.bindBuffer(gl.ARRAY_BUFFER, VB); gl.bufferData(gl.ARRAY_BUFFER, V.subarray(0, nv), gl.DYNAMIC_DRAW);
  const lattice = () => { gl.useProgram(prog); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.uniform2f(uR, w, h);
  gl.bindBuffer(gl.ARRAY_BUFFER, VB); [2, 2, 1, 4].reduce((o, n, i) => (gl.enableVertexAttribArray(i), gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o * 4), o + n), 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, nv / 9);
  // the hair, and the last puzzle's lingering for a few seconds in the same space, so each new tree grows inside the glowing ruins of the one before
    const hairs = (z: Shape, pz: Puzzle, fade: number) => { if (!IA || !z.hair.length || fade < .02) return;
    if (!z.hb) { z.hb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, z.hb); gl.bufferData(gl.ARRAY_BUFFER, z.hair, gl.STATIC_DRAW); }
    gl.useProgram(hp); gl.bindBuffer(gl.ARRAY_BUFFER, z.hb); [3, 3, 2, 4].reduce((o, n, i) => (gl.enableVertexAttribArray(i), gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, o * 4), IA.vertexAttribDivisorANGLE(i, 1), o + n), 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, SB); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 0, 0);
    gl.uniform4f(hM, wa[0], wa[1], wa[2], D); gl.uniformMatrix3fv(hX, false, M); gl.uniform4f(hN, cy, sy, cp, sp); gl.uniform4f(hO, FL, cr, sr, T); gl.uniform2f(hR, w, h); gl.uniform4f(hJ, T - pz.te, pz.ok ? 1 : 0, px, fade); gl.uniform1f(hU, pulse); gl.uniformMatrix3fv(hE, false, [1, 0, 0, 0, 1, 0, 0, 0, 1]); gl.uniform3f(hF, 0, 0, 0); gl.uniform4f(hK, shk[0], shk[1], shk[2], shk[3]);
    IA.drawArraysInstancedANGLE(gl.TRIANGLES, 0, 66, z.hair.length / 12);
    for (let i = 0; i < 4; i++) IA.vertexAttribDivisorANGLE(i, 0); gl.disableVertexAttribArray(4); };

  if (pv2 != pv && pv2.ok) hairs(shape(pv2), pv2, .2);
  if (pv != p) hairs(shape(pv), pv, .7 * pfd);
  hairs(s, p, 1); };
  // the background: the sand and the web, one full-screen pass
  gl.disable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, QB); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); for (let i = 1; i < 4; i++) gl.disableVertexAttribArray(i);
  // the background dances (pure functions of T, so a video frame matches the page): the kick on every beat, the clap on 2 and 4 once it is tense
  const x = struggle(T), kk = T > BAR && !(ph == 3 && k >= 0 && k < BAR) ? Math.exp(-(T % (BAR / 4)) * 5) * (.5 + .5 * x) : 0, cl = x > .35 ? Math.exp(-((T + BAR / 4) % (BAR / 2)) * 6) : 0;
  const na = i0 >= 0 ? T - p.t[i0] : 9, fx = fp ? fp[0] / w : .5, fy = fp ? 1 - fp[1] / h : .5;
  // every note is a wave, pinned where it was played (re-projected every frame, so it swims with the camera), the last 24 of them interfering:
  // its pitch sets its ripple (high notes tight and quick, low ones wide and slow), it pushes and swirls the sand, a clash rings harder (the
  // whole part of w; its fraction is the pitch), and in the last 1.5 s of a puzzle they all age fast and ebb away before the next takes over
  const NW = new Float32Array(96), tl = Math.max(0, 1.5 - p.t1 + T) * 3.3;
  for (let k = i0, j = 0; k >= 0 && j < 24 && T - p.t[k] < 4; k--) { const e = p.ev[k], n = e.k == 3 ? p.nodes[e.node].up : e.node, o = at3(n);
    if (o) NW.set([(o[0] / w - .5) * w / h, .5 - o[1] / h, T - p.t[k] + tl, Math.min(.99, Math.max(.01, (note(p.nodes[n].v, chord(p.t[k])) - 50) / 40)) + (e.k == 2 ? 1 : 0)], j++ * 4); }
  gl.useProgram(pComp); gl.uniform1f(uH, hb); gl.uniform4fv(uN, NW); gl.uniform4f(uE, yaw + roll, pit * .8 - c[1] * .4, T, x); gl.uniform4f(uF, kk, cl, Math.exp(-na * 10), na); gl.uniform4f(uG, (fx - .5) * w / h, fy - .5, k >= 0 ? k : 99, p.ok ? 1 : 0);
  const cb = Math.min(1, (T % BAR) / BAR * 4), ch0 = chord(T - BAR); 
  // the web's camera: L takes the camera's frame back to the lattice's (the transpose of camera · lattice turn), Q: roll, distance, focal length
  const C = [cy, -sy, 0, sy * cp, cy * cp, -sp, sy * sp, cy * sp, cp], CM = mul(C, M); gl.useProgram(pComp); gl.uniformMatrix3fv(uL, false, [0, 3, 6, 1, 4, 7, 2, 5, 8].map(i => CM[i]));
  gl.uniform4f(uQ, cr, sr, D, FL / h); gl.uniform4f(uY, wa[0], wa[1], wa[2], 3); pass(pComp, w / h, ch0 + (chord(T) - ch0) * cb);
  lattice(); gl.disable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, QB); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); for (let i = 1; i < 4; i++) gl.disableVertexAttribArray(i);
  readout(T, p, i0);
  tc.style.opacity = String(Math.max(1 - Math.min(1, Math.max(0, (T - 1.5) / 2.5)), T - tt < 5 ? Math.min(1, (T - tt) * 2, (5 - (T - tt)) / 2) : 0));
  ec.style.opacity = String(Math.max(Math.min(1, Math.max(0, (T - endT + 4) / 1.5)), te < 0 ? 0 : (a => Math.max(0, Math.min(1, a / .8, (6.5 - a) / 1.5)))((performance.now() - te) / 1000))); // (Esc: the card, then it goes again on the web; the app quits under it)
}

// the readout: what the solver is doing, the rules (one cell each: kept, open, broken), and the hardness curve, every puzzle so far
const val = new Int8Array(N + 1);
const BLURB = ["guess", "forced", "contradiction", "back up"];
function readout(T: number, p: Puzzle, i0: number) {
  const hs_ = Math.min(2, devicePixelRatio, Math.sqrt(2.6e6 / innerWidth / innerHeight)), w = Math.round(innerWidth * hs_), h = Math.round(innerHeight * hs_), u = h / 60, x = hx;
  if (hud.width != w || hud.height != h) { hud.width = w; hud.height = h; }
  x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; x.textAlign = "start"; x.setLineDash([]); x.clearRect(0, 0, w, h); x.font = `${u * 1.15}px Menlo,Consolas,monospace`; x.textBaseline = "top";
  if (DEBUG && qs.has("dbg")) { const d = (view as any).dbg || []; x.fillStyle = "#0f0"; x.fillText(`T=${T.toFixed(1)} dv=${(+d[3]).toFixed(2)} D=${(+d[4]).toFixed(2)} lp=${(+d[11]).toFixed(2)} D0=${(+d[12]).toFixed(2)} Dm=${(+d[13]).toFixed(2)}`, u * 2.5, h * .5); }
  const show = TOY ? 0 : Math.min(1, Math.max(0, (T - 3) / 2)); if (!show) return; // (the toy has no readouts) x.globalAlpha = show;
  // the switches as the search has them at T: replay its steps (a back-up clears its guess and everything forced after it)
  val.fill(0); const trail: number[][] = [];
  for (let i = 0; i <= i0; i++) { const e = p.ev[i];
    if (e.k < 2) { val[Math.abs(e.v)] = Math.sign(e.v); trail.push([Math.abs(e.v), e.node]); }
    if (e.k == 3) while (trail.length && trail[trail.length - 1][1] >= e.node) val[trail.pop()![0]] = 0; }
  let kept = 0; const st = p.cl.map(c => { let o = 0; for (const l of c) { const s = val[Math.abs(l)] * Math.sign(l); if (s > 0) return (kept++, 2); if (!s) o++; } return o ? 1 : 0; });
  const ph = phase(p, T), cx = u * 2.5;
  x.fillStyle = "#5ff"; x.fillText(`3-SAT   ${N} switches   ${p.m} rules   ${(p.m / N).toFixed(2)} rules per switch`, cx, u * 2);
  const e = p.ev[i0], n = i0 + 1;
  x.fillStyle = ph == 3 ? "#f55" : ph == 2 ? "#fd5" : "#aaa";
  x.fillText(ph == 0 ? "a new puzzle" : ph == 1 ? `step ${n}   ${BLURB[e.k]}${e.k < 2 ? `  x${Math.abs(e.v)} = ${e.v > 0 ? 1 : 0}` : e.k == 2 ? `  rule ${e.c + 1} broken` : ""}` :
    ph == 2 ? `FOUND in ${n} steps.  CHECKED in 1 pass: ${p.m} of ${p.m} rules kept` : `NO ANSWER EXISTS.  it took ${n} steps to prove it`, cx, u * 3.6);
  // the switches: a row of 24 cells
  for (let v = 1; v <= N; v++) { x.fillStyle = val[v] > 0 ? "#5ff" : val[v] < 0 ? "#a5f" : "#333"; x.fillRect(cx + (v - 1) * u * 1.4, u * 5.4, u * 1.1, u * .9); }
  // the rules: one cell each, along the bottom (the check, when solved, ticks across them in half a second)
  const cw = Math.min(u * 1.4, (w - 2 * cx - u * 14) / p.m), ck = ph == 2 ? (T - p.te) / (BAR / 4) : 0, bk = e && e.k == 2 && T - p.t[i0] < .5 ? e.c : -1;
  p.cl.forEach((_, j) => { x.fillStyle = j == bk ? "#f33" : ph == 2 && j / p.m < ck ? "#fd5" : ph == 3 && T > p.te ? "#511" : st[j] == 2 ? "#1a6" : st[j] == 1 ? "#334" : "#a22";
    x.fillRect(cx + j * cw, h - u * 3.2, Math.max(1, cw * .8), u * 1.2); });
  x.fillStyle = "#888"; x.fillText(`rules kept ${ph == 2 ? p.m : kept}/${p.m}`, cx, h - u * 5);
  // the equation, and each note's part in it: the puzzle is one formula, phi = every rule (a or b or c) at once. Under each step, the rules its
  // switch sits in, every switch coloured as the search has it (cyan true, violet false, grey open; the step's own switch gold), and a line
  // saying what the step did to the formula and the sound it made
  const eqa = eqOn ? Math.min(1, (performance.now() - eqT) / 300) : Math.max(0, 1 - (performance.now() - eqT) / 300); // any key puts the equation away, any key brings it back
  if (eqa > .01) { x.globalAlpha = show * eqa; const SB = "₀₁₂₃₄₅₆₇₈₉", xs = (l: number) => (l < 0 ? "¬" : "") + "x" + [...String(Math.abs(l))].map(d => SB[+d]).join(""), NM = "C C# D D# E F F# G G# A A# B".split(" ");
    const bw = u * 36, x0 = w - cx - bw, lh = u * 1.7, y0 = u * 4.4;
    x.globalAlpha = show * .6; x.fillStyle = "#00040a"; x.fillRect(x0 - u * .8, u * 1.3, bw + u * 1.6, lh * 2.6); x.globalAlpha = show;
    x.font = `${u * 1.35}px Menlo,Consolas,monospace`;
    if (ph == 1 && e && e.k < 4) {
      const v = Math.abs(e.v), cl = e.k == 2 ? [e.c] : p.cl.map((c, j) => c.some(l => Math.abs(l) == v) ? j : -1).filter(j => j >= 0);
      let X = x0, Y = y0 - lh, kp = 0, sq = 0;
      for (const j of cl.slice(0, 1)) { const c = p.cl[j], parts: [string, string][] = [["(", "#567"]];
        c.forEach((l, i) => { const sv = val[Math.abs(l)] * Math.sign(l); if (Math.abs(l) == v && e.k < 2) sv > 0 ? kp++ : sq++;
          parts.push([xs(l), Math.abs(l) == v && e.k != 2 ? "#fd5" : e.k == 2 ? "#f55" : sv > 0 ? "#5ff" : sv < 0 ? "#a6f" : "#778"]); if (i < 2) parts.push([" ∨ ", "#567"]); });
        parts.push([")", "#567"]);
        const wd = parts.reduce((a, [t]) => a + x.measureText(t).width, 0); if (X + wd > x0 + bw) { X = x0; Y += lh; if (Y > y0) break; }
        for (const [t, col] of parts) { x.fillStyle = col; x.fillText(t, X, Y); X += x.measureText(t).width; } }
      const nt = note(e.v, chord(p.t[i0])), nn = NM[nt % 12] + ((nt / 12 | 0) - 1);
      x.fillStyle = e.k == 2 ? "#f77" : "#fe9";
      x.fillText(e.k == 0 ? `guess ${xs(v)} = ${e.v > 0 ? 1 : 0}  ·  keeps ${kp}, squeezes ${sq}  ·  ♪ ${nn}` :
        e.k == 1 ? `forced ${xs(v)} = ${e.v > 0 ? 1 : 0}  ·  keeps ${kp}, squeezes ${sq}  ·  ♪ ${nn}` :
        e.k == 2 ? `rule ${e.c + 1}: all false, φ breaks  ·  ♪ ${p.cl[e.c].map(l => { const m = KEY + 13 + deg(Math.abs(l) % 14); return NM[m % 12]; }).join(" ")}` :
        `back up: undo ${xs(v)}  ·  ♪ glide from ${nn}`, x0, y0 + lh * .2); }
    else if (ph == 2) { x.fillStyle = "#fd5"; x.fillText(`φ = 1   all ${p.m} rules kept, checked in one pass`, x0, y0 - lh); }
    else if (ph == 3) { x.fillStyle = "#f66"; x.fillText(`φ = 0 for every setting: no answer exists`, x0, y0 - lh); }
    x.font = `${u * 1.15}px Menlo,Consolas,monospace`; x.globalAlpha = show; }
  x.globalAlpha = show;
  { const fw = u * 25, fx = w - cx - fw, fy = h - u * 9.2, ns = ph == 0 ? 0 : i0 + 1, all = Math.log(2 ** N);
    x.globalAlpha = show * .55; x.fillStyle = "#00040a"; x.fillRect(fx - u * .7, fy - u * .6, fw + u * 1.4, u * 6.1);
    x.font = `${u * .95}px Menlo,Consolas,monospace`; x.globalAlpha = show * .8;
    x.fillStyle = "#89a"; x.fillText(ph == 3 ? `find   none: ${ns} steps to prove it` : `find   ${ns} step${ns == 1 ? "" : "s"} of 2²⁴ = 16,777,216`, fx, fy);
    x.fillStyle = "#5ff"; x.fillRect(fx, fy + u * 1.3, Math.max(1, fw * Math.log(1 + ns) / all), u * .3);
    x.fillStyle = "#89a"; x.fillText(ph == 2 ? `check  ${p.m} rules, 1 pass: done` : `check  ${p.m} rules, 1 pass`, fx, fy + u * 2.1);
    x.fillStyle = "#fd5"; x.fillRect(fx, fy + u * 3.4, Math.max(1, fw * Math.log(1 + p.m) / all), u * .3);
    x.fillStyle = "#567"; x.fillText("P = NP ?  is finding ever as quick as checking", fx, fy + u * 4.3);
    x.font = `${u * 1.15}px Menlo,Consolas,monospace`; x.globalAlpha = show; }
  if (orc >= 0 && T - orc < 4) { x.globalAlpha = Math.min(1, 4 - (T - orc)); x.fillStyle = "#fd5"; x.font = `${u * 1.6}px Menlo,monospace`; x.textAlign = "center";
    x.fillText(p.ok ? "ORACLE: here is the answer, for free. if only P = NP." : "ORACLE: there is no answer. proving that is the hard part.", w / 2, h * .82); x.textAlign = "start"; }
  // up front: it is live. It comes and goes: eight seconds in every fifty, and not for forty seconds after anyone has touched it (never in
  // a video, where nobody can)
  const hp = T % 50, hw = hp > 5 && hp < 13 ? Math.min(1, (hp - 5) / 1.2, (13 - hp) / 1.2) : 0;
  if (hw > 0 && performance.now() - flew > 40000 && endT > 1e8) { x.globalAlpha = hw * (.75 + .25 * Math.sin(T * 2)); x.fillStyle = "#fff"; x.textAlign = "center"; x.font = `${u * 1.5}px Menlo,monospace`;
    x.fillText("this is live, not a video  \u00b7  drag to fly through it", w / 2, u * 9); x.textAlign = "start"; x.font = `${u * 1.15}px Menlo,Consolas,monospace`; x.globalAlpha = show; }
  if (gk > .5) { x.globalAlpha = gk * (.6 + .4 * Math.sin(T * 30)); x.fillStyle = "#fd5"; x.fillText("GIMBAL LOCK", cx, u * 7.2); }
  if (QZ > .8) glow(hud, u * .35);
}

const hs = location.hash;
if (DEBUG && hs.length > 1) {
  const post = (path: string, b: BodyInit) => fetch("http://127.0.0.1:4322" + path, { method: "POST", body: b });
  addEventListener("error", e => post("/error", String(e.error?.stack || e.message))); addEventListener("unhandledrejection", e => post("/error", String(e.reason?.stack || e.reason)));
  // the picture with the HUD and the cards over it, as one image
  const shot = (type: string, q?: number) => { const k = document.createElement("canvas"), x = k.getContext("2d")!; k.width = W; k.height = H; x.drawImage(cv, 0, 0);
    if (!hs.includes("@reels")) x.drawImage(hud, 0, 0, W, H);
    // @reels (an upright video for Instagram and Facebook): the HUD is laid out landscape (tools/video.ts sizes the window so), then its pieces
    // are pinned to the upright frame's edges as the landscape HUD is to its own: the puzzle top left with the equation right under it, the rules
    // along the bottom with the count bottom left and find/check bottom right, the oracle centred above
    else { const w = hud.width, h = hud.height, u = h / 60, M = 60, S = W - 2 * M,
        put = (sx: number, sy: number, sw: number, sh: number, dy: number, dw: number, a = 0) => (x.drawImage(hud, sx, sy, sw, sh, M + (S - dw) * a, dy, dw, dw * sh / sw), dw * sh / sw);
      const top = H * .06 + put(u, u * 1.5, u * 47, u * 5.2, H * .06, S) + 16; put(w - u * 39.8, u * 1.2, u * 39.6, u * 4.6, top, S * .9, 1); // the puzzle line and switches, the equation under them
      let y = H * .94; const up = (sx: number, sy: number, sw: number, sh: number, dw: number, gap: number, a = 0) => { y -= dw * sh / sw + gap; put(sx, sy, sw, sh, y, dw, a); };
      up(u * 2, h - u * 3.4, w - u * 18.5, u * 1.6, S, 0); up(u * 2, h - u * 5.3, u * 14, u * 1.7, S * .4, 6); up(w - u * 28.2, h - u * 9.9, u * 28, u * 6.3, S * .8, 20, 1); // the rules and how many are kept, find/check
      up(w / 2 - u * 26, h * .82 - u * .3, u * 52, u * 2.2, S, 16, .5); } // the oracle (now and then)
    for (const c of [tc, ec]) if (+c.style.opacity > 0) { x.globalAlpha = +c.style.opacity; x.imageSmoothingEnabled = false; const s = Math.min(W, H); x.drawImage(c, (W - s) / 2, (H - s) / 2, s, s); } return k.toDataURL(type, q); };
  const size = () => { const [a, b] = (hs.split("@")[1] || "1280x720").split("x").map(Number); hud.style.width = a / devicePixelRatio + "px"; return [a, b]; };
  // #frames=10,30,50[@WxH][@spin,tilt,zoom]: those instants as PNGs, optionally from where a viewer has turned the camera
  if (hs.startsWith("#frames=")) (async () => { const [w, h] = size(), v = (hs.split("@")[2] || "0,0,0").split(",").map(Number); drag.a = v[0]; drag.p = v[1]; drag.z = v[2]; for (const t of hs.slice(8).split("@")[0].split(",").map(Number)) { draw(t, w, h); await post(`/frame?t=${t}`, shot("image/png").split(",")[1]); } })();
  // #camtrace=<seconds>: how hard the camera moves, frame to frame at 30 fps: turn (degrees a second), aim slide and zoom (distances a second)
  if (hs.startsWith("#camtrace")) (async () => { const end = +hs.slice(10) || 240;
    const rows: number[][] = []; let pc = cam(0), pD = 1; draw(0, 64, 36); pD = view.D; let pd = (view as any).dbg;
    for (let i = 1; i < end * 30; i++) { const t = i / 30; draw(t, 64, 36); const c = cam(t);
      const d0 = (view as any).dbg, wr = (x: number) => Math.abs(Math.atan2(Math.sin(x), Math.cos(x))); rows.push([t, (wr(d0[0] - pd[0]) + Math.abs(d0[1] - pd[1]) + wr(d0[2] - pd[2])) * 30 * 57.3, Math.hypot(c[0] - pc[0], c[1] - pc[1], c[3] - pc[3]) / view.D * 30, Math.abs(Math.log(view.D / pD)) * 30]); (rows.at(-1) as any).d = [pd.map((x: number) => +x.toFixed(3)), d0.map((x: number) => +x.toFixed(3))]; pc = c; pD = view.D; pd = d0; }
    const top = (j: number) => { const s = [...rows].sort((a, b) => b[j] - a[j]); return { max: s[0][j].toFixed(1), at: s[0][0].toFixed(2), p99: s[Math.floor(s.length * .01)][j].toFixed(1), p50: s[s.length >> 1][j].toFixed(2), worst: s.slice(0, 3).map(r => r[0].toFixed(3) + "s:" + r[j].toFixed(0) + " " + JSON.stringify((r as any).d)) }; };
    await post("/perf", JSON.stringify({ turn: top(1), slide: top(2), zoom: top(3) })); })();
  // #perf: ms per frame at 1080p and 2160p at several moments
  if (hs.startsWith("#perf")) (async () => { const out: Record<string, number> = {}, px = new Uint8Array(4);
    for (const [w, h] of [[1920, 1080], [3840, 2160]]) for (const t of [20, 60, 120, 160, 200]) { draw(t, w, h); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t0 = performance.now(); for (let i = 0; i < 20; i++) { draw(t + i / 60, w, h); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } out[`${h}p_t${t}`] = Math.round((performance.now() - t0) / 20 * 100) / 100; }
    await post("/perf", JSON.stringify(out)); })();
  // #video=<fps>@WxH@<end>: every frame as a JPEG, for tools/video.ts
  if (hs.startsWith("#video=")) (async () => { const [f, , e] = hs.slice(7).split("@"), [w, h] = size(), fps = +f || 30, end = +e || DUR; endT = end;
    for (let i = 0; i < end * fps; i++) { draw(i / fps, w, h); await post(`/vframe?i=${i}`, shot("image/jpeg", .93).split(",")[1]); } await post("/vdone", ""); })();
  // #bounce=<from>@<seconds>: the music alone, as a WAV
  if (hs.startsWith("#bounce=")) (async () => { const [f, d] = hs.slice(8).split("@").map(Number), sy = new Synth(f || 0), n = Math.round((d || 60) / CH), L = new Float32Array(CHN), R = new Float32Array(CHN), pcm = new Int16Array(n * CHN * 2);
    for (let i = 0; i < n; i++) { sy.render(L, R); for (let j = 0; j < CHN; j++) { pcm[(i * CHN + j) * 2] = L[j] * 32767; pcm[(i * CHN + j) * 2 + 1] = R[j] * 32767; } }
    await post("/wav", new Blob([pcm])); await post("/perf", JSON.stringify({ seconds: n * CH })); })();
} else {
  // the audio clock is the clock (as Track 03): the synth runs in a worker a quarter second at a time, queued about a second ahead, and the
  // picture shows what is being heard. Where the browser wants a touch first, the picture runs on its own and the music joins, in step.
  const fit = () => { const s = Math.min(devicePixelRatio, Math.sqrt(2.6e6 / innerWidth / innerHeight)) * QZ; W = Math.round(innerWidth * s); H = Math.round(innerHeight * s); };
  fit(); addEventListener("resize", fit);
  console.log(`synja · 4.27 · seed ${SEED} (play it again: ?seed=${SEED})`);
  const ctx = new AudioContext({ sampleRate: SR }), btn = document.getElementById("m")!, master = ctx.createGain(), wk = new Worker(URL.createObjectURL(new Blob([WORKER])));
  let from = 0, gen = 0, base = 0, k = 0, asked = 0, srcs: AudioBufferSourceNode[] = [];
  const restart = (f: number) => { for (const n of srcs) n.stop(); srcs = []; from = Math.round(f / STEP) * STEP; gen++; base = ctx.currentTime + .5; k = 0; asked = 0; wk.postMessage({ from, gen, seed: SEED }); };
  wk.onmessage = e => { const m = e.data; if (m.gen != gen) return;
    const b = ctx.createBuffer(2, CHN, SR); b.copyToChannel(m.L, 0); b.copyToChannel(m.R, 1);
    if (base + k * CH < ctx.currentTime + .03) base = ctx.currentTime + .08 - k * CH; // late (the worker warming up): the schedule waits for it
    const n = ctx.createBufferSource(); n.buffer = b; n.connect(master); n.start(base + k * CH); k++;
    srcs.push(n); n.onended = () => { const i = srcs.indexOf(n); if (i >= 0) srcs.splice(i, 1); }; };
  const pump = () => { while (base + asked * CH < ctx.currentTime + 1.2) { wk.postMessage({ more: 1 }); asked++; } };
  master.connect(ctx.destination);
  // sound is on by default, every visit (a mute lasts only the visit). Browsers hold the sound until the first touch, so until then the
  // first touch anywhere (the mute button too: it starts the sound, it does not mute it) lets it out (iOS counts only the end of a tap)
  // no mute: the music is the piece (Jonathan, 2026-12-08: "THE MUSIC MUST BE ON BY DEFAULT"). The one button only appears while the browser holds the sound back
  // the piece never plays without its sound: where the browser holds the sound back, it waits on the title with one button in the middle, and
  // the click that lets the sound out starts the piece from the top
  const show = () => { const on = ctx.state == "running"; btn.textContent = "▶ click anywhere to begin"; btn.className = on ? "" : "go"; btn.style.display = on ? "none" : ""; };
  ctx.onstatechange = () => { show(); if (ctx.state != "running") wake(); };
  const AT = Math.max(0, +(qs.get("at") || 0)); let started = false; restart(AT);
  // the sound is fed from a timer, not the frame loop: a browser stops drawing frames in a hidden or covered tab, and the music must not stop with it
  setInterval(() => { if (ctx.state == "running" && started) pump(); }, 100);
  let fl = performance.now(), fe = 16, lastF = performance.now(), errs = 0, rq = 0;
  const go = () => { const nw = performance.now(), dt = Math.min(500, nw - fl); fl = nw; fe += (dt - fe) * .1;
    if (fe > 34 && QZ > .35) { QZ *= .85; fe = 20; fit(); } else if (fe < 13 && QZ < 1) { QZ = Math.min(1, QZ * 1.03); fe = 16; fit(); } // slow: fewer pixels; quick: back up
    rq = requestAnimationFrame(go); lastF = nw;
    if (ctx.state == "running") { if (!started) { started = true; restart(AT); show(); } pump(); }
    try { draw(started ? Math.max(0, ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - base + from) : 0, W, H); }
    catch (er) { (window as any).synjaErr = [errs, String((er as Error)?.stack || er)]; if (errs++ < 5) console.error("synja 4.27: a frame failed (skipped):", er); } }; go();
  setInterval(() => { if (document.visibilityState == "visible" && performance.now() - lastF > 1500) { lastF = performance.now(); cancelAnimationFrame(rq); rq = requestAnimationFrame(go); } }, 1000);
  cv.addEventListener("webglcontextlost", e => { e.preventDefault(); console.error("synja 4.27: the GPU dropped the picture (WebGL context lost)"); }); // (the picture shows what is heard now, not what was just handed to the speakers)
  function wake() { if (ctx.state != "running") ctx.resume().then(show, () => {}); }
  for (const k of ["pointerdown", "pointerup", "click", "touchend", "keydown"]) addEventListener(k, wake, { passive: true }); wake(); show();
  btn.addEventListener("pointerdown", e => { e.stopPropagation(); wake(); });
  // you can go IN it: drag to spin and tilt, the wheel or a pinch to fly in and out, right-drag, shift-drag or two fingers to pan, a double
  // click to come home. Leave it alone a few seconds and it drifts back to the show.
  const pts = new Map<number, number[]>(), zc = (z: number) => Math.max(-2.5, Math.min(3, z));
  let tl = performance.now(), touched = 0;
  // (back through the lattice's own turn, VM: its transpose undoes the turn, near enough for a finger with the stretch)
  const panBy = (sx: number, sy: number) => { const v = view, k = v.D / v.f, dx = sx * v.cr + sy * v.sr, dy = sy * v.cr - sx * v.sr, a = (v.cy * dx + v.cp * v.sy * dy) * k, b = (v.cp * v.cy * dy - v.sy * dx) * k, c = -v.sp * dy * k;
    drag.x -= VM[0] * a + VM[3] * b + VM[6] * c; drag.y -= VM[1] * a + VM[4] * b + VM[7] * c; drag.w -= VM[2] * a + VM[5] * b + VM[8] * c; };
  let va = 0, vp = 0, lm = 0;
  addEventListener("pointerdown", e => { te = -1e9; if (e.pointerType == "touch" || TOY) TAPS.push([e.clientX, e.clientY, performance.now(), (performance.now() / 1700) % 1]); va = vp = 0; flew = performance.now(); pts.set(e.pointerId, [e.clientX, e.clientY, e.button == 2 || e.shiftKey ? 1 : 0]); cv.setPointerCapture(e.pointerId); touched = performance.now(); });
  addEventListener("pointermove", e => { const o = pts.get(e.pointerId); if (!o) return; touched = performance.now();
    const dx = e.clientX - o[0], dy = e.clientY - o[1], r = W / innerWidth, s = 2 / innerHeight;
    if (pts.size == 2) { const [a, b] = [...pts.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); o[0] = e.clientX; o[1] = e.clientY; drag.z = zc(drag.z - Math.log(Math.hypot(a[0] - b[0], a[1] - b[1]) / (d0 || 1))); panBy(dx * r / 2, dy * r / 2); return; }
    o[0] = e.clientX; o[1] = e.clientY;
    if (o[2]) panBy(dx * r, dy * r); else { const ms = Math.max(8, performance.now() - lm); lm = performance.now(); drag.a += dx * s * 1.4; drag.p = Math.max(-3, Math.min(3, drag.p - dy * s * 1.4)); va = va * .6 + .4 * dx * s * 1.4 / ms; vp = vp * .6 - .4 * dy * s * 1.4 / ms; } });
  const up = (e: PointerEvent) => { pts.delete(e.pointerId); drag.a -= Math.round(drag.a / (2 * Math.PI)) * 2 * Math.PI; };
  addEventListener("pointerup", up); addEventListener("pointercancel", up); cv.addEventListener("contextmenu", e => e.preventDefault());
  cv.addEventListener("wheel", e => { e.preventDefault(); flew = performance.now(); touched = performance.now(); drag.z = zc(drag.z + e.deltaY * .0015); }, { passive: false });
  cv.addEventListener("dblclick", () => { touched = 0; });
  const ease = () => { const now = performance.now(), dt = Math.min(50, now - tl), f = !pts.size && now - touched > (TOY ? 6000 : 2500) ? Math.exp(-(now - tl) / 1500) : 1;
    if (!pts.size && (va || vp)) { drag.a += va * dt; drag.p = Math.max(-3, Math.min(3, drag.p + vp * dt)); const k = Math.exp(-dt / 900); va *= k; vp *= k; if (Math.abs(va) + Math.abs(vp) < 1e-5) va = vp = 0; else touched = now; } tl = now; for (const k in drag) (drag as any)[k] *= f; requestAnimationFrame(ease); }; ease();
  // keys: t the title again, Esc the end card and goodbye; and type p, n, p for the oracle, or the name of the friend who dared it
  let typed = "";
  addEventListener("keydown", e => { wake(); typed = (typed + e.key).slice(-4).toLowerCase();
    if (typed.endsWith("pnp")) orc = lastT;
    if (typed == "enzo") { dz = lastT; te = performance.now(); } // the credits: DARED BY ENZO, for whoever types his name
    if (e.key == "t") tt = lastT;
    if (e.key == "Escape") { if (location.protocol == "file:") { te = performance.now(); setTimeout(() => console.log("T5QUIT"), 3e3); } else te = -1e9; } }); // Esc: in the app, the goodbye card and quit; on the web it only ever puts the card away
}
