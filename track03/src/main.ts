// Track 03 (working title "z² + c, a love story"): the Mandelbrot set and the Julia set, one equation, drawn only as woven threads.
// This first cut is the look and the flight, no sound yet: they meet, one turns into the other through the 4-D family, the Julia set
// dances as its c walks the Mandelbrot set's edge, and they dive together into c = i, where the two look alike (Tan Lei) and the
// zoom repeats itself for ever: near i both sets are self-similar under rho = 4(1+i), so every |rho| = 5.66x deeper, turned 45 degrees,
// the picture comes back.
import VIEW from "./view.glsl";
declare const DEBUG: boolean;

export const DUR = 60;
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
const uRes = U("uRes"), uT = U("uT"), uAP = U("uAP"), uAQ = U("uAQ"), uBP = U("uBP"), uBQ = U("uBQ"), uZ = U("uZ"), uY = U("uY");

const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
type C = [number, number];
const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const polar = (r: number, th: number): C => [r * Math.cos(th), r * Math.sin(th)];
const RHO = Math.hypot(4, 4), RARG = Math.PI / 4, LOOP = 4, S0 = 0.02;
/** The main cardioid's edge at angle th: the c whose fixed point has multiplier e^(i th). */
const card = (th: number): C => [Math.cos(th) / 2 - Math.cos(2 * th) / 4, Math.sin(th) / 2 - Math.sin(2 * th) / 4];
/** Tan Lei's similarity at c = i: an offset dc from i in the Mandelbrot set and the offset lam dc from i in the Julia set of i land on the
 *  same orbit, so near i the Julia set is the Mandelbrot set scaled and turned by lam. lam = lim (d z_n / d c) / (d z_n / d z), in doubles. */
const LAM = (() => { let z: C = [0, 0], dc: C = [0, 0], w: C = [0, 1], dw: C = [1, 0];
  for (let n = 0; n < 24; n++) { dc = cmul([2 * z[0], 2 * z[1]], dc); dc[0] += 1; z = cmul(z, z); z[1] += 1; if (n) { dw = cmul([2 * w[0], 2 * w[1]], dw); w = cmul(w, w); w[1] += 1; } }
  const q = dw[0] * dw[0] + dw[1] * dw[1]; return [(dc[0] * dw[0] + dc[1] * dw[1]) / q, (dc[1] * dw[0] - dc[0] * dw[1]) / q] as C; })();

type Layer = { centre: C; m: C; k: number; c0: C; on: number };
/** The flight at time T. A, the Mandelbrot set; B, the Julia set of c0. They meet, B dances as c0 walks A's edge, and both dive into c = i. */
export function state(T: number): { A: Layer; B: Layer } {
  const dive = ss(30, 36, T);
  // the endless zoom: every LOOP seconds |rho| deeper and turned arg rho, which brings the same picture back
  let sA = Math.exp(mix(Math.log(1.35), Math.log(S0), ss(34, 42, T))), rA = T * .03;
  if (T > 42) { const u = (T - 42) / LOOP, f = u - Math.floor(u); sA = S0 * Math.pow(RHO, -f); rA -= RARG * f; }
  const A: Layer = { centre: [mix(-0.6, 0, dive), mix(0, 1, dive)], m: polar(sA, rA), k: 0, c0: [0, 0], on: 1 };
  let c0 = card(mix(0.15, 2.1, ss(10, 30, T)) * Math.PI);
  c0 = [mix(c0[0], 0, dive), mix(c0[1], 1, dive)];
  const own = polar(1.3, -T * .05), wed = cmul(LAM, A.m), j = ss(34, 40, T);
  const B: Layer = { centre: [0, mix(0, 1, dive)], m: [mix(own[0], wed[0], j), mix(own[1], wed[1], j)], k: 1, c0, on: ss(8, 14, T) };
  return { A, B };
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

export function draw(T: number, size: number) {
  const { A, B } = state(T), qa = reference(A, refA), qb = reference(B, refB);
  gl.viewport(0, 0, size, size);
  gl.uniform2f(uRes, size, size); gl.uniform4f(uT, T, 0, 1, 0);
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
  // #run=<px>: the whole flight on requestAnimationFrame, frame-time percentiles
  if (hs.startsWith("#run")) (async () => {
    const n = +hs.slice(5) || 1080, dt: number[] = []; seed(n);
    await new Promise<void>(res => { const t0 = performance.now(); let prev = t0;
      const loop = () => { const now = performance.now(), T = (now - t0) / 1000; dt.push(now - prev); prev = now; draw(T, n); T < DUR ? requestAnimationFrame(loop) : res(); }; loop(); });
    const v = dt.slice(30).sort((a, b) => a - b), q = (p: number) => Math.round(v[Math.floor(p * (v.length - 1))] * 100) / 100;
    await post("/perf", JSON.stringify({ size: n, frames: dt.length, p50: q(.5), p95: q(.95), p99: q(.99), max: q(1), over20: v.filter(x => x > 20).length }));
  })();
} else {
  fit(); addEventListener("resize", fit);
  const t0 = performance.now(), go = () => { draw(((performance.now() - t0) / 1000) % DUR, size); requestAnimationFrame(go); }; go();
}
