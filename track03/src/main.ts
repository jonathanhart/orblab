// Track 03 (working title "z² + c, a love story"): the Mandelbrot set and the Julia set, one equation, drawn only as woven threads.
// This first cut is the look and the flight, no sound yet: they meet, one turns into the other through the 4-D family, the Julia set
// dances as its c walks the Mandelbrot set's edge, and they dive together into c = i, where the two look alike (Tan Lei) and the
// zoom repeats itself for ever: near i both sets are self-similar under rho = 4(1+i), so every |rho| = 5.66x deeper, turned 45 degrees,
// the picture comes back.
import VIEW from "./view.glsl";
declare const DEBUG: boolean;

export const DUR = 30 + 24 * 8; // for the test hooks: the meeting and eight doorways. The page itself never ends
const cv = document.getElementById("c") as HTMLCanvasElement;
const gl = cv.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: DEBUG })!;
const sh = (type: number, src: string) => {
  const o = gl.createShader(type)!; gl.shaderSource(o, src); gl.compileShader(o);
  if (DEBUG && !gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)!);
  return o;
};
const prog = gl.createProgram()!;
gl.attachShader(prog, sh(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}"));
gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, VIEW)); gl.linkProgram(prog); gl.useProgram(prog);
if (DEBUG && !gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)!);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const U = (n: string) => gl.getUniformLocation(prog, n);
const uRes = U("uRes"), uT = U("uT"), uAP = U("uAP"), uAQ = U("uAQ"), uBP = U("uBP"), uBQ = U("uBQ"), uZ = U("uZ"), uY = U("uY"), uW = U("uW");

const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
type C = [number, number];
const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const polar = (r: number, th: number): C => [r * Math.cos(th), r * Math.sin(th)];
const RHO = Math.hypot(4, 4), RARG = Math.PI / 4, LOOP = 4, LR = Math.log(RHO);
/** The integral of ss(a, b, .) from -inf to T: lets a speed ease in and out with no kink in the motion it drives. */
const iss = (a: number, b: number, T: number) => { if (T < a) return 0; if (T > b) return (b - a) / 2 + T - b; const x = (T - a) / (b - a); return (b - a) * (x * x * x - x * x * x * x / 2); };
/** The main cardioid's edge at angle th: the c whose fixed point has multiplier e^(i th). */
const card = (th: number): C => [Math.cos(th) / 2 - Math.cos(2 * th) / 4, Math.sin(th) / 2 - Math.sin(2 * th) / 4];
/** Tan Lei's similarity at c = i: an offset dc from i in the Mandelbrot set and the offset lam dc from i in the Julia set of i land on the
 *  same orbit, so near i the Julia set is the Mandelbrot set scaled and turned by lam. lam = lim (d z_n / d c) / (d z_n / d z), in doubles. */
const LAM = (() => { let z: C = [0, 0], dc: C = [0, 0], w: C = [0, 1], dw: C = [1, 0];
  for (let n = 0; n < 24; n++) { dc = cmul([2 * z[0], 2 * z[1]], dc); dc[0] += 1; z = cmul(z, z); z[1] += 1; if (n) { dw = cmul([2 * w[0], 2 * w[1]], dw); w = cmul(w, w); w[1] += 1; } }
  const q = dw[0] * dw[0] + dw[1] * dw[1]; return [(dc[0] * dw[0] + dc[1] * dw[1]) / q, (dc[1] * dw[0] - dc[0] * dw[1]) / q] as C; })();

type Layer = { centre: C; m: C; k: number; c0: C; on: number };
/** The meeting (T < 43). A, the Mandelbrot set; B, the Julia set of c0. They meet, B dances as c0 walks A's edge, and both dive into c = i. */
function meeting(T: number): { A: Layer; B: Layer } {
  const dive = ss(30, 36, T);
  // the endless zoom: every LOOP seconds |rho| deeper and turned arg rho, which brings the same picture back
  // the dive: its depth (log of the zoom) is the integral of a speed that eases in, rushes, and settles to one |rho| per LOOP seconds, so it
  // never jerks, turning arg rho per |rho| of depth. It never steps back: the references at c = i are exact (0, i, -1+i, -i, ...), so the
  // offsets keep full precision as deep as a float goes (1e-30 and more), a true zoom with no loop and no seam
  const depth = LR / LOOP * iss(33, 36, T) + .6 * (iss(33, 37, T) - iss(40, 46, T));
  let lsA = Math.log(1.35) - depth, rA = T * .03 - RARG * depth / LR;
  const sA = Math.exp(lsA);
  const A: Layer = { centre: [mix(-0.6, 0, dive), mix(0, 1, dive)], m: polar(sA, rA), k: 0, c0: [0, 0], on: 1 };
  // Julia's c walks the cardioid's edge to the root of the 1/3 bulb, into the bulb's heart, then out its antenna to i (whose rays, 1/6 and
  // ..., sit in the 1/3 limb): it stays on or near the set all the way, so the Julia set never shatters in one frame
  let c0 = card(mix(0.15, 2 / 3, ss(10, 26, T)) * Math.PI);
  const B3: C = [-0.12256, 0.74486], s1 = ss(26, 30, T), s2 = ss(30, 35.5, T);
  c0 = [mix(mix(c0[0], B3[0], s1), 0, s2), mix(mix(c0[1], B3[1], s1), 1, s2)];
  // B's view eases from its own into A's turned by Tan Lei's lam, in log scale and angle, so it never rushes through zero
  const j = ss(34, 40, T), ls = mix(Math.log(1.3), lsA + Math.log(Math.hypot(...LAM)), j), ang = mix(-T * .05, rA + Math.atan2(LAM[1], LAM[0]), j);
  const B: Layer = { centre: [0, mix(0, 1, dive)], m: polar(Math.exp(ls), ang), k: 1, c0, on: ss(8, 14, T) * Math.max(1 - ss(30.6, 31.8, T), ss(33.2, 35.6, T)) }; // they part for a breath while c leaves the bulb (the Julia set turns to dust there), and meet again at i
  return { A, B };
}

/** The doorways: Misiurewicz points, where (Tan Lei) the Mandelbrot set and that point's Julia set are, deep enough, the same picture.
 *  A tour round the set's upper half, back to i, for ever. */
const DOORS: C[] = [[0, 1], [-0.101096363846, 0.956286510809], [-0.228155493654, 1.115142508040], [-0.607031022616, 0.605251381279],
  [-1.283657575168, 0.347724691421], [0.419643377607, 0.606290729207], [0.343906995973, 0.700620020235]];
/** lam at a doorway c: lim (d z_n / d c) / (d z_n / d z_1) along c's orbit, the turn and scale that lay its Julia set onto the Mandelbrot set. */
const lam = (c: C): C => { let z: C = [...c], dc: C = [1, 0], dz: C = [1, 0];
  for (let n = 0; n < 120 && Math.hypot(...dz) < 1e9; n++) { dc = cmul([2 * z[0], 2 * z[1]], dc); dc[0] += 1; dz = cmul([2 * z[0], 2 * z[1]], dz); z = cmul(z, z); z[0] += c[0]; z[1] += c[1]; }
  const q = dz[0] * dz[0] + dz[1] * dz[1]; return [(dc[0] * dz[0] + dc[1] * dz[1]) / q, (dc[1] * dz[0] - dc[0] * dz[1]) / q]; };
const LAMS = DOORS.map(lam);
/** Piecewise smoothstep through keys [u, v]: still at every key (the slowdowns), never a kink. */
const keys = (k: number[][], u: number) => { let i = 0; while (i < k.length - 2 && u > k[i + 1][0]) i++; return mix(k[i][1], k[i + 1][1], ss(k[i][0], k[i + 1][0], u)); };
const CYC = 24, T0 = 30;
/** One doorway's dance (u = 0 .. CYC): glide over from the last doorway while wide, an over-the-top dive, a slowdown for the kiss as the
 *  Julia set weaves in, the Mandelbrot set lets go and the Julia set dives on, deeper, a stop, a brief pull back as the Mandelbrot set
 *  returns, then out wide for the next glide. */
function dance(T: number): { A: Layer; B: Layer } {
  const n = Math.floor((T - T0) / CYC), u = T - T0 - n * CYC, N = DOORS.length;
  const c = DOORS[n % N], prev = DOORS[(n + N - 1) % N], next = DOORS[(n + 1) % N], L = LAMS[n % N];
  const wide = (a: C, b: C) => Math.log(Math.max(.06, Math.min(1.3, 1.1 * Math.hypot(a[0] - b[0], a[1] - b[1]))));
  const ls = keys([[0, wide(prev, c)], [9, Math.log(2.5e-3)], [10.5, Math.log(1.6e-3)], [14, Math.log(2e-5)], [15, Math.log(1.6e-5)], [19.5, Math.log(4e-3)], [CYC, wide(c, next)]], u);
  const g = ss(0, 5, u), t: C = [mix(prev[0], c[0], g), mix(prev[1], c[1], g)];
  const m = polar(Math.exp(ls), T * .03 - RARG / LR * (Math.log(1.35) - ls)); // turning as it goes deeper, unwinding as it pulls back
  const A: Layer = { centre: t, m, k: 0, c0: [0, 0], on: 1 - ss(11, 12, u) + ss(16, 17.5, u) };
  const B: Layer = { centre: [c[0] + L[0] * (t[0] - c[0]) - L[1] * (t[1] - c[1]), c[1] + L[0] * (t[1] - c[1]) + L[1] * (t[0] - c[0])], m: cmul(L, m), k: 1, c0: c, on: ss(9, 10.5, u) * (1 - ss(17.5, 19, u)) };
  return { A, B };
}
const lerpL = (a: Layer, b: Layer, w: number): Layer => {
  const la = Math.log(Math.hypot(...a.m)), lb = Math.log(Math.hypot(...b.m)), aa = Math.atan2(a.m[1], a.m[0]);
  let ab = Math.atan2(b.m[1], b.m[0]); ab += Math.round((aa - ab) / (2 * Math.PI)) * 2 * Math.PI;
  return { centre: [mix(a.centre[0], b.centre[0], w), mix(a.centre[1], b.centre[1], w)], m: polar(Math.exp(mix(la, lb, w)), mix(aa, ab, w)), k: b.k, c0: b.c0, on: mix(a.on, b.on, w) };
};
/** The flight at time T: the meeting, handing over (40 .. 43, both at i) to the doorways' dance, which goes on for ever. */
export function state(T: number): { A: Layer; B: Layer } {
  if (T < 40) return meeting(T);
  const d = dance(T); if (T > 43) return d;
  const mt = meeting(T), w = ss(40, 43, T);
  return { A: lerpL(mt.A, d.A, w), B: lerpL(mt.B, d.B, w) };
}

const refA = new Float32Array(400), refB = new Float32Array(400);
/** A layer's reference: its view centre's orbit in doubles. Returns the reference's c and its length (entries before it escaped). */
function reference(L: Layer, ref: Float32Array): [number, number, number] {
  let [zx, zy] = [L.k * L.centre[0], L.k * L.centre[1]];
  const cx = mix(L.centre[0], L.c0[0], L.k), cy = mix(L.centre[1], L.c0[1], L.k);
  ref.fill(0); let n = 0;
  for (; n < 200; n++) {
    ref[2 * n] = zx; ref[2 * n + 1] = zy;
    if (zx * zx + zy * zy > 1e5) break;
    [zx, zy] = [zx * zx - zy * zy + cx, 2 * zx * zy + cy];
  }
  return [cx, cy, Math.min(n + 1, 200)];
}

/** The highs: peaks of warp, swirl and hue at each turn of the story (Julia arrives, the dance turns, the kiss), a little each loop of the dive. */
const bump = (T: number, c: number, w: number) => Math.exp(-((T - c) / w) * ((T - c) / w));
export function high(T: number) {
  const u = (T - T0) % CYC, door = ss(34, 38, T) * (bump(u, 10, 1.5) * .9 + bump(u, 13, 1.5) * 1.1 + bump(u, 19.5, 2) * .6); // each doorway: the kiss, the plunge, the pull back
  const p = bump(T, 11, 2.2) * .8 + bump(T, 20, 2) * .6 + bump(T, 27, 2) * .6 + bump(T, 36, 3) * 1.3 + door;
  return [.03 + .07 * p, (.9 + 2.6 * p) * Math.sin(T * .45), .02 + .05 * p, 1.4 * p * Math.sin(T * .37) + .25 * Math.sin(T * .11)];
}
export function draw(T: number, size: number) {
  const { A, B } = state(T), qa = reference(A, refA), qb = reference(B, refB);
  gl.viewport(0, 0, size, size);
  gl.uniform2f(uRes, size, size); gl.uniform4f(uT, T, 0, 1, Math.min(1, T / 1.5)); gl.uniform4fv(uW, high(T)); // w: the fade in from black and out to black
  gl.uniform4f(uAP, A.m[0], A.m[1], A.k, A.on); gl.uniform4f(uAQ, qa[0], qa[1], qa[2], 0); gl.uniform2fv(uZ, refA);
  gl.uniform4f(uBP, B.m[0], B.m[1], B.k, B.on); gl.uniform4f(uBQ, qb[0], qb[1], qb[2], 0); gl.uniform2fv(uY, refB);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

let size = 1080;
const fit = () => { size = Math.min(2160, Math.round(Math.min(innerWidth, innerHeight) * devicePixelRatio)); cv.width = cv.height = size; };
const hs = location.hash;
if (DEBUG && hs.length > 1) {
  const LISTEN = "http://127.0.0.1:4322", post = (p: string, b: BodyInit) => fetch(LISTEN + p, { method: "POST", body: b });
  const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const seed = (n: number) => { cv.width = cv.height = size = n; };
  addEventListener("error", e => post("/error", String(e.error?.stack || e.message)));
  // #frames=10,30,50[@px]: those instants as PNGs
  if (hs.startsWith("#frames=")) (async () => {
    const [list, p] = hs.slice(8).split("@"); seed(+p || 720);
    for (const sec of list.split(",").map(Number)) { draw(sec, size); sync(); await post(`/frame?t=${sec}`, cv.toDataURL("image/png").split(",")[1]); }
  })();
  // #perf: ms per frame, waiting for the GPU, at 1080 and 2160 at several moments
  if (hs === "#perf") (async () => {
    const out: Record<string, number> = {};
    for (const n of [1080, 2160]) for (const sec of [5, 20, 33, 45, 55]) {
      seed(n); draw(sec, n); sync();
      const t = performance.now(); for (let i = 0; i < 20; i++) { draw(sec, n); sync(); }
      out[`frame_${n}_t${sec}`] = Math.round((performance.now() - t) / 20 * 100) / 100;
    }
    await post("/perf", JSON.stringify(out));
  })();
  // #video=<fps>@<px>: every frame at its exact instant as a JPEG, for tools/video.ts
  if (hs.startsWith("#video=")) (async () => {
    const [f, p] = hs.slice(7).split("@"), fps = +f || 60; seed(+p || 1080);
    for (let i = 0; i < DUR * fps; i++) { draw(i / fps, size); await post(`/vframe?i=${i}`, cv.toDataURL("image/jpeg", .93).split(",")[1]); }
    await post("/vdone", "");
  })();
  // #jumps=<fps>@<px>: the jump detector. Every frame of the piece, and how much each differs from the one before (mean |diff| per channel,
  // 0..255); smooth motion keeps it level, a jump is a spike
  if (hs.startsWith("#jumps=")) (async () => {
    const [f, p] = hs.slice(7).split("@"), fps = +f || 30, n = +p || 320; seed(n);
    const a = new Uint8Array(n * n * 4), b = new Uint8Array(n * n * 4), d: number[] = []; let prev = new Float32Array(0);
    for (let i = 0; i <= DUR * fps; i++) {
      draw(i / fps, n); gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, i & 1 ? b : a);
      // compared blurred (16 px blocks, luma), so threads sliding along count little and the picture as a whole jumping counts a lot
      const B = 16, m = n / B, cur = new Float32Array(m * m), src = i & 1 ? b : a;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; cur[(y / B | 0) * m + (x / B | 0)] += src[k] + src[k + 1] + src[k + 2]; }
      if (i) { let s = 0; for (let k = 0; k < cur.length; k++) s += Math.abs(cur[k] - prev[k]); d.push(Math.round(s / (n * n * 3) * 100) / 100); }
      prev = cur;
    }
    await post("/perf", JSON.stringify({ fps, d }));
  })();
  // #run=<px>: the whole flight on requestAnimationFrame, frame-time percentiles
  if (hs.startsWith("#run")) (async () => {
    const n = +hs.slice(5) || 1080, dt: number[] = []; seed(n);
    await new Promise<void>(res => { const t0 = performance.now(); let prev = t0;
      const loop = () => { const now = performance.now(), T = (now - t0) / 1000; dt.push(now - prev); prev = now; draw(T, n); T < DUR ? requestAnimationFrame(loop) : res(); }; loop(); });
    const v = dt.slice(30).sort((a, b) => a - b), q = (p: number) => Math.round(v[Math.floor(p * (v.length - 1))] * 100) / 100;
    await post("/perf", JSON.stringify({ size: n, frames: dt.length, p50: q(.5), p95: q(.95), p99: q(.99), max: q(1), over17: v.filter(x => x > 17.5).length, over20: v.filter(x => x > 20).length, late: dt.map((x, i) => [i, x]).filter(([, x]) => x > 17.5).map(([i, x]) => [Math.round(dt.slice(0, i).reduce((a, b) => a + b, 0) / 10) / 100, Math.round(x)]) }));
  })();
} else {
  fit(); addEventListener("resize", fit);
  const clock = location.search.includes("clock"); // ?clock: the second in the tab title, to say where something happens
  // the clock never wraps: the dance goes on for ever
  let t0 = performance.now(); const go = () => { const T = (performance.now() - t0) / 1000; draw(T, size); if (clock) document.title = T.toFixed(1); requestAnimationFrame(go); }; go();
  addEventListener("keydown", e => { if (e.key == "i") t0 = performance.now() - 36e3; if (e.key == "Escape") console.log("T3QUIT"); }); // i: straight to the kiss at c = i; Esc: the executable closes its window
}
