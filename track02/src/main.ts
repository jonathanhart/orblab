// Track 02: setup > loading (zeros, then the sum, then the sound) > title card > the piece > credits > DOS.
// The picture is two GPU passes per frame and nothing else: a small float texture of zeta(s) over the window ahead of the camera (field.glsl),
// then the landscape (view.glsl). The JS per frame sets a dozen uniforms from precomputed arrays; it allocates nothing.
import { zeros, theta } from "./zeta";
import { plan, synth, camT, SR, ST, DUR, NS, LAYOUT, type Plan } from "./music";
import FIELD from "./field.glsl";
import VIEW from "./view.glsl";
import { h, opts, setup, loading, intro, credits, dos } from "./show";
import { k } from "../../demo/src/textmode";

declare const DEBUG: boolean;
if (DEBUG) addEventListener("error", e => fetch("http://127.0.0.1:4322/error", { method: "POST", body: String(e.error?.stack || e.message) }));
const cv = document.getElementById("c") as HTMLCanvasElement;
const gl = cv.getContext("webgl", { antialias: false, alpha: false })!;
for (const e of ["OES_texture_float", "OES_texture_float_linear", "WEBGL_color_buffer_float"]) if (!gl.getExtension(e) && DEBUG) throw new Error("no " + e);

const mk = (fs: string) => {
  const pr = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}"], [gl.FRAGMENT_SHADER, fs]] as const) {
    const o = gl.createShader(type)!;
    gl.shaderSource(o, src); gl.compileShader(o);
    if (DEBUG && !gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error((type == gl.VERTEX_SHADER ? "V " : src.includes("uQ") ? "view " : "field ") + gl.getShaderInfoLog(o)!);
    gl.attachShader(pr, o);
  }
  gl.bindAttribLocation(pr, 0, "p"); gl.linkProgram(pr);
  if (DEBUG && !gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)!);
  return pr;
};
const field = mk(FIELD), view = mk(VIEW);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const ZW = 128, ZH = 512;
const zt = gl.createTexture(), fbo = gl.createFramebuffer();
gl.bindTexture(gl.TEXTURE_2D, zt);
for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ZW, ZH, 0, gl.RGBA, gl.FLOAT, null);
gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, zt, 0);
const loc = (pr: WebGLProgram, n: string) => gl.getUniformLocation(pr, n);
const fC = loc(field, "uC"), fS = loc(field, "uS"), vR = loc(view, "uRes"), vA = loc(view, "uA"), vH = loc(view, "uH"), vJ = loc(view, "uJ"), vQ = loc(view, "uQ"), vM = loc(view, "uM"), vL = loc(view, "uL"), vK = loc(view, "uK");
gl.useProgram(view); gl.uniform1i(loc(view, "uZ"), 0); gl.uniform1i(loc(view, "uE"), 1); gl.uniform1i(loc(view, "uF"), 2);
gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
// ---------- the equations: text drawn with Canvas2D into two small canvases, uploaded only when the line changes (never per frame) ----------
const text2d = (w: number, hh: number, unit: number) => {
  const c = document.createElement("canvas"); c.width = w; c.height = hh;
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.textBaseline = "alphabetic";
  gl.activeTexture(gl.TEXTURE0);
  return (lines: [string, number, number, number][], al = -1) => { // [text, x, baseline y, size]; x^{sup} and x_{sub} are laid out here; al: -1 left, 1 right, 0 centred
    x.clearRect(0, 0, w, hh);
    for (let [s, px, py, z] of lines) {
      const parts = s.split(/([\^_]\{[^}]*\})/).map(g => { const u = g[1] == "{"; return [u ? g.slice(2, -1) : g, u ? z * .62 : z, u ? (g[0] == "^" ? -.4 : .22) * z : 0] as const; });
      let wd = 0; for (const [q, sz] of parts) { x.font = sz + "px Times,serif"; wd += x.measureText(q).width; }
      if (al >= 0) px = al ? w - px - wd : (w - wd) / 2;
      for (const [q, sz, dy] of parts) { x.font = sz + "px Times,serif"; x.fillText(q, px, py + dy); px += x.measureText(q).width; }
    }
    gl.activeTexture(gl.TEXTURE0 + unit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.activeTexture(gl.TEXTURE0);
  };
};
const eqs = text2d(1024, 256, 1), tick = text2d(512, 96, 2);
const rho = (k: number, g: number, al: number) => tick([[`ρ_{${k}} = ½ + ${g.toFixed(6)}i`, 8, 40, 34], [`S = ${(k - theta(g) / Math.PI - 1).toFixed(3)}   heading ${(hd[Math.min(hd.length - 1, P.join[k - 1] / ST * 4 | 0)] * 57.3).toFixed(0)}°`, 8, 86, 34]], al);
// [bar, lines]: each equation appears when its idea is heard
const EQ: [number, [string, number, number, number][]][] = [
  [0.7, [["ζ(s) = Σ n^{−s}", 20, 150, 110]]],
  [3, [["ζ(s) = Σ n^{−s}", 20, 100, 90], ["= Π (1 − p^{−s})^{−1}", 20, 215, 90]]],
  [6, [["Re(s) = ½", 20, 100, 100], ["ρ = ½ + iγ,  ζ(ρ) = 0", 20, 215, 90]]],
  [9, [["ψ(x) = x − Σ x^{ρ}/ρ − log 2π − ½ log(1 − x^{−2})", 10, 100, 54], ["−Σ cos(γ ln x)  →  spikes at x = p^{k}", 10, 205, 70]]],
  [16, [["−Σ cos(γ ln x) ≈ Λ(x)/√x", 20, 110, 90], ["Λ(p^{k}) = ln p", 20, 225, 80]]],
  [24, [["N(t) = θ(t)/π + 1 + S(t)", 14, 110, 78], ["heading ∝ S(t) = (1/π) arg ζ(½ + it)", 14, 225, 48]]],
  [28, [["Z(t) = e^{iθ(t)} ζ(½ + it)", 20, 110, 90], ["Z(γ) = 0", 20, 225, 90]]],
  [40, [["x = 2 + 4·bar + step", 20, 110, 90], ["a hit where −Σ cos(γ ln x) > ½", 20, 225, 80]]],
  [44, [["ζ(½ + iγ) = 0", 20, 150, 110]]],
  [52, [["ζ(s) = Σ n^{−s}", 20, 150, 110]]],
];
// The look, by bar: [bar, look] with 0 mono-to-hues (the palette follows the zero count), 1 the phase wheel, 2 thermal, 3 the overexposed negative.
// Each cut flickers between the old look and the new for 0.4 s and spikes the tearing and colour split, and lands on a bar line.
const MODES = [[0, 0], [6, 1], [9, 2], [20, 1], [28, 0], [34, 2], [40, 1], [44, 3], [52, 0]];
let ci = -1, tk = 0, mi = 0, li = -1, tkT = 0, ei = -1;
// Every state of the equation panel (each cue, each hop) is drawn and uploaded once, while loading, into its own texture; during the piece a hop only binds the next one.
const EV = [...new Set([...EQ.map(e => e[0]), ...LAYOUT.map(l => l[0])])].sort((a, b) => a - b), eqT: WebGLTexture[] = [];

// ---------- the piece's data, built at load ----------
let P: Plan, hd: Float32Array, hT: Float32Array, hV: Float32Array, hN: Float32Array, hi = 0, ji = 0;
const gate = (s: number) => Math.min(1, Math.max(0, (s / 16 - 3) / 5));
function prepareEq() {
  for (const b of EV) {
    const t = gl.createTexture()!; eqT.push(t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    let c = -1, l = 0; EQ.forEach((e, i) => { if (e[0] <= b) c = i; }); LAYOUT.forEach((e, i) => { if (e[0] <= b) l = i; });
    eqs(c < 0 ? [] : EQ[c][1], LAYOUT[l][1]);
  }
  gl.activeTexture(gl.TEXTURE0);
}
function prepare() {
  if (!eqT.length) prepareEq();
  P = plan(zeros(1000));
  // HEADING = S(t), the zero-count wobble. N(t), the zeros up to height t, is theta(t)/pi + 1 + S(t): theta/pi is the smooth staircase, S(t) = (1/pi) arg zeta(1/2 + it) is what is left over,
  // stepping +1 at each zero and drifting down between them, always hovering about 0 (the hypothesis keeps it small). Along the camera's path S = (zeros passed) - theta(t)/pi - 1.
  // Band-passed (6 s minus 30 s one-pole lowpasses, so it has no bias), scaled by its own slow RMS, mapped to at most 40 degrees and slew-limited to 5 degrees a second.
  hd = new Float32Array(P.kf.length);
  { const dt = ST / 4, a1 = 1 - Math.exp(-dt / 6), a3 = 1 - Math.exp(-dt / 30), a2 = a3, lim = 5 * Math.PI / 180 * dt; let l1 = 0, l3 = 0, am = .02, h = 0;
    for (let i = 0; i < hd.length; i++) {
      const tc = camT(P, i * dt), S = tc < 10 ? 0 : Math.floor(P.kf[i]) - theta(tc) / Math.PI - 1;
      l1 += (S - l1) * a1; l3 += (S - l3) * a3; const b = l1 - l3; am += (Math.abs(b) - am) * a2;
      h += Math.max(-lim, Math.min(lim, Math.max(-1, Math.min(1, b / (.7 * am + .005))) * .7 - h)); hd[i] = h;
    } }
  hT = Float32Array.from(P.hits, x => x.s * ST); hV = Float32Array.from(P.hits, x => Math.min(1, x.a * 1.4) * gate(x.s)); hN = Float32Array.from(P.hits, x => x.n);
}
/** Draw the frame for audio time T (seconds). */
function draw(T: number, n: number, fade = 1) {
  while (hi + 1 < hT.length && hT[hi + 1] <= T) hi++;
  while (ji < P.join.length && P.join[ji] <= T) ji++;
  const tc = camT(P, T), bar = T / (16 * ST), beat = 4 * ST;
  const hage = T >= hT[hi] ? T - hT[hi] : 99, jage = ji ? T - P.join[ji - 1] : 99;
  // the equation panel hops side and row at every changeup (LAYOUT), the ticker takes the opposite corner, and the picture leans away from the panel
  const ci0 = ci, li0 = li;
  while (ci + 1 < EQ.length && EQ[ci + 1][0] * 16 * ST <= T) ci++;
  while (li + 1 < LAYOUT.length && LAYOUT[li + 1][0] * 16 * ST <= T) li++;
  const [lb, sd, row] = LAYOUT[Math.max(li, 0)], W = sd ? .74 : .98, ts = sd || -1, tl = li < 0 ? 0 : lb * 16 * ST;
  let ee = ei; while (ee + 1 < EV.length && EV[ee + 1] * 16 * ST <= T) ee++;
  if (ee != ei) { ei = ee; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, eqT[ei]); gl.activeTexture(gl.TEXTURE0); }
  if (li != li0) { tk = 0; tkT = T; } // (the ticker's upload waits a few frames after the panel's, and is at most 16 a second: no frame does both)
  if (ji && ji != tk && T - tkT > .06) { tk = ji; tkT = T; rho(ji, P.G[ji - 1], -ts); }
  const lean = (li > 0 ? -LAYOUT[li - 1][1] : 0) + (-sd - (li > 0 ? -LAYOUT[li - 1][1] : 0)) * (1 - Math.exp(-(T - tl) * .6)); // eases over a few seconds
  const hi2 = Math.min(NS * 4 - 1, T / ST * 4), h0 = hd[hi2 | 0], yaw = h0 + (hd[(hi2 | 0) + 1] - h0) * (hi2 % 1) + .06 * lean; // heading: S(t), see prepare()
  const qa = T - Math.max(tl, ci < 0 ? 0 : EQ[ci][0] * 16 * ST);
  const Kc = P.kf[Math.min(NS * 4, T / ST * 4 | 0)];
  while (mi + 1 < MODES.length && MODES[mi + 1][0] * 16 * ST <= T) mi++;
  const ma = T - MODES[mi][0] * 16 * ST, look = ma < .4 && (ma * 18 | 0) & 1 ? MODES[Math.max(0, mi - 1)][1] : MODES[mi][1];
  const kick = bar >= 8 && bar < 52 && !(bar >= 40 && bar < 44);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, ZW, ZH); gl.useProgram(field);
  gl.uniform3f(fC, tc, Math.ceil((tc + 24) / 4) + 14, 0); gl.uniform2f(fS, ZW, ZH); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, n, n); gl.useProgram(view);
  gl.uniform2f(vR, n, n);
  gl.uniform4f(vA, T, tc, fade, kick ? T % beat : -1);
  gl.uniform4f(vH, hage, hV[hi] || 0, hN[hi] || 0, Math.max(mi ? .9 * Math.exp(-ma / .25) : 0, li > 0 ? .9 * Math.exp(-(T - tl) / .25) : 0, bar >= 52 ? .5 : bar >= 44 || bar >= 32 && bar < 40 ? .25 : 0)); gl.uniform4f(vM, look, lean, yaw, 0);
  gl.uniform4f(vL, sd < 0 ? .03 : sd ? .97 - W : (1 - W) / 2, row == 1 ? .965 - W / 4 : row ? .5 - W / 8 : .12, W, 0); gl.uniform4f(vK, ts > 0 ? .46 : .04, row == 1 ? .03 : .9, 0, 0);
  gl.uniform4f(vQ, qa, ji ? jage : 99, Kc < 8 ? Math.max(1, Math.floor(Kc)) : 0, Math.min(1, Math.max(0, (bar - 43.5) * .5)) * Math.min(1, Math.max(0, (52.5 - bar) * .5)));
  gl.uniform4f(vJ, jage, ji ? P.G[ji - 1] - tc : 0, Kc * .011, Math.min(1, Kc / 8) * Math.min(1, Math.max(0, 1 - (bar - 52) / 3.5))); // (the palette follows the zero count the music uses: hues join one per zero, drain as they leave)
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
let size = 1080;
const reset = () => { hi = ji = tk = mi = tkT = 0; ci = li = ei = -1; };

// ---------- the show ----------
const pause = () => new Promise<void>(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const screenOf = (c: HTMLCanvasElement) => { cv.hidden = c != cv; k.hidden = c != k; document.body.style.cursor = c == cv ? "none" : ""; };
const quit = () => { console.log("T2QUIT"); if (/^http/.test(location.protocol)) fetch("/quit").catch(() => {}); };
let buf: AudioBuffer | undefined, ctx: AudioContext, esc = false;

async function compose() {
  const ui = loading(), beat = async (ms: number) => { await sleep(ms); return !esc; };
  ui.line("initializing..."); if (!await beat(1500)) return false;
  ui.line(`sound: ${SR} Hz stereo, software mixing`); if (!await beat(1200)) return false;
  await pause(); ui.bar(ui.line("finding the zeros of zeta..."), 0.5); await pause();
  const t0 = performance.now(); prepare(); ui.line(`${P.G.length} zeros found, ${P.hits.length} hits summed`, 7); await pause();
  const r = ui.line("rendering..."), g = synth(P);
  let o; while (!(o = g.next()).done) { ui.bar(r, o.value); await pause(); if (esc) return false; }
  ui.bar(r, 1);
  const [l, rt] = o.value; buf = ctx.createBuffer(2, l.length, SR); buf.copyToChannel(l, 0); buf.copyToChannel(rt, 1);
  ui.line("ready.", 10); if (!await beat(1800)) return false;
  console.log(`composed ${P.hits.length} hits in ${Math.round(performance.now() - t0)} ms`);
  return true;
}

function piece() {
  screenOf(cv);
  cv.width = cv.height = size = opts.hi ? 540 : 1080; reset(); draw(0, size);
  const src = ctx.createBufferSource(), t0 = ctx.currentTime + 0.2;
  src.buffer = buf!; if (opts.snd < 2) src.connect(ctx.destination);
  src.start(t0);
  h.key = e => { if ("key" in e) esc = true; }; esc = false;
  return new Promise<boolean>(res => {
    let n = 0;
    const loop = () => {
      const T = ctx.currentTime - t0 - (ctx.outputLatency || 0);
      if (esc) { esc = false; src.stop(); return res(false); }
      if (T > 0) { if (T < hT[hi]) reset(); draw(T, size, Math.min(1, T / 1.5, (DUR - T) / 2.5)); }
      if (DEBUG) n++;
      if (T < buf!.duration) requestAnimationFrame(loop); else res(true);
    };
    loop();
  });
}

async function main() {
  for (;;) {
    screenOf(k); esc = false;
    const o = await setup();
    let ended = false;
    if (o) {
      ctx ||= new AudioContext({ sampleRate: SR }); ctx.resume();
      if (buf || await compose()) {
        await intro();
        if (!esc) { do ended = await piece(); while (ended && opts.loop == 0); }
        screenOf(k);
        if (!esc || ended) await credits();
      }
    }
    await dos(quit);
  }
}
const fs = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
addEventListener("keydown", e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || /^(Meta|Shift|Alt|Control|CapsLock)$/.test(e.key)) return;
  if (e.key == "Escape") esc = true; if (e.key == "f") fs(); else h.key?.(e); });
addEventListener("click", e => h.key?.(e));
addEventListener("dblclick", fs);
if (!DEBUG || !location.hash) main();

// ---------- checks, only in the debug build (see verify.ts) ----------
if (DEBUG) {
  const LISTEN = "http://127.0.0.1:4322", hs = location.hash;
  const post = (path: string, body: BodyInit) => fetch(LISTEN + path, { method: "POST", body });
  const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const seed = (n: number) => { cv.width = cv.height = n; size = n; screenOf(cv); prepare(); reset(); };
  // #frames=15,45,75[@px]: draw those instants (seconds) and post each as a PNG
  if (hs.startsWith("#frames=")) (async () => {
    const [list, p] = hs.slice(8).split("@"); seed(+p || 540);
    for (const sec of list.split(",").map(Number)) { reset(); draw(sec, size); await post(`/frame?t=${sec}`, cv.toDataURL("image/png").split(",")[1]); }
    document.title = "frames done";
  })();
  // #perf: ms per frame (both passes, waiting for the GPU) at 480, 1080 and 2160, at three moments; and the field pass alone
  if (hs === "#perf") (async () => {
    const out: Record<string, number> = {}; seed(480);
    for (const n of [480, 1080, 2160]) for (const sec of [10, 50, 80]) {
      cv.width = cv.height = size = n; reset(); draw(sec, n); sync();
      const t = performance.now(); for (let i = 0; i < 30; i++) { draw(sec, n); sync(); }
      out[`frame_${n}_t${sec}`] = Math.round((performance.now() - t) / 30 * 100) / 100;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, ZW, ZH); gl.useProgram(field);
    for (const sec of [10, 50, 80]) { const tc = camT(P, sec); gl.uniform3f(fC, tc, Math.ceil((tc + 24) / 4) + 14, 0); gl.uniform2f(fS, ZW, ZH); gl.drawArrays(gl.TRIANGLES, 0, 3); sync();
      const t = performance.now(); for (let i = 0; i < 30; i++) { gl.drawArrays(gl.TRIANGLES, 0, 3); sync(); } out["fieldpass_t" + sec] = Math.round((performance.now() - t) / 30 * 100) / 100; }
    await post("/perf", JSON.stringify(out)); document.title = "perf done";
  })();
  // #run=<size>: the whole piece's picture on requestAnimationFrame, the way the page plays it (no audio): frame-time percentiles
  if (hs.startsWith("#run")) (async () => {
    const n = +hs.slice(5) || 1080, d: number[] = [], late: number[][] = []; seed(n);
    await new Promise<void>(res => {
      const t0 = performance.now(); let prev = t0;
      const loop = () => { const now = performance.now(), T = (now - t0) / 1000; d.push(now - prev); if (now - prev > 20) late.push([Math.round(T * 100) / 100, Math.round(now - prev)]); prev = now; draw(T, n); T < DUR ? requestAnimationFrame(loop) : res(); };
      loop();
    });
    const v = d.slice(30).sort((a, b) => a - b), q = (p: number) => Math.round(v[Math.floor(p * (v.length - 1))] * 100) / 100;
    await post("/perf", JSON.stringify({ size: n, frames: d.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), over16_7: v.filter(x => x > 16.7).length, over20: v.filter(x => x > 20).length, over33: v.filter(x => x > 33.4).length, late }));
    document.title = "run done";
  })();
  addEventListener("error", e => post("/error", String(e.error?.stack || e.message)));
  addEventListener("unhandledrejection", e => post("/error", String(e.reason?.stack || e.reason)));
}
