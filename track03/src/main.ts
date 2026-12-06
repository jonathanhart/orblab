// Track 03, "Mandelbrot meets Julia" (z² + c, a love story): the Mandelbrot set and the Julia set, one equation, drawn only as woven threads.
// This first cut is the look and the flight, no sound yet: they meet, one turns into the other through the 4-D family, the Julia set
// dances as its c walks the Mandelbrot set's edge, and they dive together into c = i, where the two look alike (Tan Lei) and the
// zoom repeats itself for ever: near i both sets are self-similar under rho = 4(1+i), so every |rho| = 5.66x deeper, turned 45 degrees,
// the picture comes back.
import VIEW from "./view.glsl";
declare const DEBUG: boolean;

export const DUR = 3 + 56 * 5; // for the test hooks: the meeting and eight doorways. The page itself never ends
const cv = document.getElementById("c") as HTMLCanvasElement;
const gl = cv.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: DEBUG })!;
const sh = (type: number, src: string) => {
  const o = gl.createShader(type)!; gl.shaderSource(o, src); gl.compileShader(o);
  if (DEBUG && !gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)!);
  return o;
};
gl.getExtension("OES_standard_derivatives"); // fwidth, for round Christmas-light bulbs
const prog = gl.createProgram()!;
gl.attachShader(prog, sh(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}"));
gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, VIEW)); gl.linkProgram(prog); gl.useProgram(prog);
if (DEBUG && !gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)!);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const U = (n: string) => gl.getUniformLocation(prog, n);
const uRes = U("uRes"), uT = U("uT"), uAP = U("uAP"), uAQ = U("uAQ"), uBP = U("uBP"), uBQ = U("uBQ"), uZ = U("uZ"), uY = U("uY"), uW = U("uW"), uN = U("uN"), uK = U("uK"), uG = U("uG");

import { deep } from "./hp";
import { ss, mix, type C, type Layer, state, T0, CYC, FCYC, FT0, setSeed, SEED, rng } from "./flight";
import { Synth, SR, CH, CHN, melody, kick, energy, chordHue, STEP } from "./music"; // Synth here only for the #bounce hook
import WORKER from "worker:./worker.ts";
const refA = new Float32Array(400), refB = new Float32Array(400);
/** A layer's reference: its view centre's orbit in doubles. Returns the reference's c and its length (entries before it escaped). */
function reference(L: Layer, ref: Float32Array): number[] {
  // deep on a doorway: its high-precision orbit (the Julia set's z0 = c is the same orbit one step on)
  if (L.hp) { const d = deep(L.hp), o = L.k ? 2 : 0; ref.fill(0); ref.set(d.orbit.subarray(o, 400)); return [d.c[0], d.c[1], d.n - L.k, 1]; }
  let [zx, zy] = [L.k * L.centre[0], L.k * L.centre[1]];
  const cx = mix(L.centre[0], L.c0[0], L.k), cy = mix(L.centre[1], L.c0[1], L.k);
  ref.fill(0); let n = 0;
  for (; n < 200; n++) {
    ref[2 * n] = zx; ref[2 * n + 1] = zy;
    if (zx * zx + zy * zy > 1e5) break;
    [zx, zy] = [zx * zx - zy * zy + cx, 2 * zx * zy + cy];
  }
  return [cx, cy, Math.min(n + 1, 200), 0];
}

// The seed: ?seed=N plays journey N; the page picks a new one at every launch; the test hooks (#...) play 0, the canonical one, unless given ?seed
const qs = new URLSearchParams(location.search);
setSeed(qs.has("seed") ? +qs.get("seed")! : location.hash.length > 1 ? 0 : (crypto.getRandomValues(new Uint32Array(1))[0] || 1));
const HUE = SEED ? rng(SEED)() * 2 * Math.PI : 0; // and its colours turned round the wheel
/** The highs: peaks of warp, swirl and hue at each turn of the story (Julia arrives, the dance turns, the kiss), a little each loop of the dive. */
const bump = (T: number, c: number, w: number) => Math.exp(-((T - c) / w) * ((T - c) / w));
export function high(T: number) {
  const u = ((T - FT0) % FCYC + FCYC) % FCYC, door = ss(34, 38, T) * (bump(u, 37.5, 2) * .7 + bump(u, 41, 2.5) * .8 + bump(u, 52, 2.5) * .5); // the kiss, the plunge, the rise: gentler // each doorway: the kiss, the plunge, the pull back
  const p = bump(T, 11, 2.2) * .8 + bump(T, 20, 2) * .6 + bump(T, 27, 2) * .6 + bump(T, 36, 3) * 1.3 + door;
  return [.03 + .07 * p, (.5 + 1.4 * p) * Math.sin(T * .1), .02 + .05 * p, 1.4 * p * Math.sin(T * .2) + .25 * Math.sin(T * .06) + HUE]; // slow: the swirl and the hue drift
}
/** The Christmas lights: each of the lovers' notes lights its pitch class's bulbs, swelling in over 150 ms and glowing out. */
const mels = new Map<number, ReturnType<typeof melody>>(), lights = new Float32Array(12);
let lightFrom = 0; // the time the music started from (0, or 36 after the i key), so the lights follow the notes being heard
export const setLightFrom = (f: number) => { lightFrom = f; mels.clear(); kicks.clear(); };
function light(T: number) {
  lights.fill(0); const s0 = Math.floor((T - lightFrom) / STEP);
  for (let s = s0; s > s0 - 24 && s >= 0; s--) {
    let mel = mels.get(s); if (!mel) { mel = melody(s, lightFrom); mels.set(s, mel); if (mels.size > 64) mels.delete(mels.keys().next().value!); }
    const age = T - lightFrom - s * STEP, e = ss(0, .15, age) * Math.exp(-age / .6); // they swell in (no flash: no jumps) and glow out
    if (mel.m >= 0) lights[mel.m % 12] += mel.am * e * 1.8;
    if (mel.j >= 0) lights[mel.j % 12] += mel.aj * e * 1.8;
  }
  for (let i = 0; i < 12; i++) lights[i] = Math.min(1.5, lights[i]);
  return lights;
}
/** The pulse: each kick (and the booms) swells the whole fabric over 120 ms and lets it breathe out, so it never jumps. */
const kicks = new Map<number, ReturnType<typeof kick>>();
function pulse(T: number) {
  const s0 = Math.floor((T - lightFrom) / STEP); let p = 0;
  for (let s = s0; s > s0 - 12 && s >= 0; s--) {
    let k = kicks.get(s); if (!k) { k = kick(s, lightFrom); kicks.set(s, k); if (kicks.size > 64) kicks.delete(kicks.keys().next().value!); }
    const age = T - lightFrom - s * STEP, e = ss(0, .12, age);
    p += k.k * e * Math.exp(-age / .3) + k.boom * e * Math.exp(-age / .8) * 1.4;
  }
  return Math.min(1.6, p);
}
/** The last kick (its age, its strength) for the ring that runs out through the fibres, and the music's energy for how wildly they wave. */
function lastKick(T: number) {
  const s0 = Math.floor((T - lightFrom) / STEP);
  for (let s = s0; s > s0 - 16 && s >= 0; s--) { const k = kicks.get(s) ?? kick(s, lightFrom); if (k.k + k.boom > 0) return [T - lightFrom - s * STEP, Math.min(1.2, k.k + k.boom)]; }
  return [9, 0];
}
/** Drag to turn and pitch: sideways turns the view round its centre, up and down tilts the plane away from you; let go and it drifts back. */
export const drag = { x: 0, y: 0, a: 0, p: 0 }; // a: the turn, p: the pitch
export function draw(T: number, size: number) {
  gl.uniform4f(uG, 0, 0, drag.a, drag.p);
  const { A, B } = state(T), qa = reference(A, refA), qb = reference(B, refB);
  gl.viewport(0, 0, size, size);
  gl.uniform2f(uRes, size, size); const lk = lastKick(T); gl.uniform4f(uK, lk[0], lk[1], 0, 0);
  const hw = high(T), pu = pulse(T); hw[3] += chordHue(T) + .3 * pu; // colour on the beat: the chord's hue, and each kick swings it round and back
  gl.uniform4f(uT, T, pu, .7 + .9 * energy(T), Math.min(1, T / 1.5)); gl.uniform4fv(uW, hw); gl.uniform4fv(uN, light(T)); // T.w: the fade in from black
  gl.uniform4f(uAP, A.m[0], A.m[1], A.k, A.on); gl.uniform4f(uAQ, qa[0], qa[1], qa[2], qa[3]); gl.uniform2fv(uZ, refA);
  gl.uniform4f(uBP, B.m[0], B.m[1], B.k, B.on); gl.uniform4f(uBQ, qb[0], qb[1], qb[2], qb[3]); gl.uniform2fv(uY, refB);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

let size = 1080;
const fit = () => { size = Math.min(2160, Math.round(Math.min(innerWidth, innerHeight) * devicePixelRatio)); cv.width = cv.height = size; };
const hs = location.hash;
if (DEBUG && hs.length > 1 && !hs.startsWith("#record")) {
  const LISTEN = "http://127.0.0.1:4322", post = (p: string, b: BodyInit) => fetch(LISTEN + p, { method: "POST", body: b });
  const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const seed = (n: number) => { cv.width = cv.height = size = n; };
  addEventListener("error", e => post("/error", String(e.error?.stack || e.message)));
  // #frames=10,30,50[@px]: those instants as PNGs
  if (hs.startsWith("#frames=")) (async () => {
    const [list, p] = hs.slice(8).split("@"); seed(+p || 720); drag.p = +(qs.get("pitch") ?? 0); drag.a = +(qs.get("turn") ?? 0); // ?pitch=, ?turn=: test the drag
    for (const sec of list.split(",").map(Number)) { draw(sec, size); sync(); await post(`/frame?t=${sec}`, cv.toDataURL("image/png").split(",")[1]); }
  })();
  // #perf: ms per frame, waiting for the GPU, at 1080 and 2160 at several moments
  if (hs.startsWith("#perf")) (async () => { // #perf[=t1,t2,...]: those moments instead of the standard five
    const out: Record<string, number> = {};
    const at = hs.length > 6 ? hs.slice(6).split(",").map(Number) : [5, 20, 33, 45, 55];
    for (const n of [1080, 2160]) for (const sec of at) {
      seed(n); draw(sec, n); sync();
      const t = performance.now(); for (let i = 0; i < 20; i++) { draw(sec, n); sync(); }
      out[`frame_${n}_t${sec}`] = Math.round((performance.now() - t) / 20 * 100) / 100;
    }
    await post("/perf", JSON.stringify(out));
  })();
  // #video=<fps>@<px>[@end]: every frame at its exact instant as a JPEG, for tools/video.ts
  if (hs.startsWith("#video=")) (async () => {
    const [f, p, e] = hs.slice(7).split("@"), fps = +f || 60, end = +e || DUR; seed(+p || 1080);
    for (let i = 0; i < end * fps; i++) { draw(i / fps, size); await post(`/vframe?i=${i}`, cv.toDataURL("image/jpeg", .95).split(",")[1]); }
    await post("/vdone", "");
  })();
  // #jumps=<fps>@<px>[@from[@to]]: the jump detector. Every frame of the piece, and how much each differs from the one before (mean |diff| per channel,
  // 0..255); smooth motion keeps it level, a jump is a spike
  if (hs.startsWith("#jumps=")) (async () => {
    const [f, p, st, en] = hs.slice(7).split("@"), fps = +f || 30, n = +p || 320, t0 = +st || 0, t1 = +en || DUR; seed(n);
    const a = new Uint8Array(n * n * 4), b = new Uint8Array(n * n * 4), d: number[] = []; let prev = new Float32Array(0);
    for (let i = 0; i <= (t1 - t0) * fps; i++) {
      draw(t0 + i / fps, n); gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, i & 1 ? b : a);
      // compared blurred (16 px blocks, luma), so threads sliding along count little and the picture as a whole jumping counts a lot
      const B = 16, m = n / B, cur = new Float32Array(m * m), src = i & 1 ? b : a;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; cur[(y / B | 0) * m + (x / B | 0)] += src[k] + src[k + 1] + src[k + 2]; }
      if (i) { let s = 0; for (let k = 0; k < cur.length; k++) s += Math.abs(cur[k] - prev[k]); d.push(Math.round(s / (n * n * 3) * 100) / 100); }
      prev = cur;
    }
    await post("/perf", JSON.stringify({ fps, d }));
  })();
  // #bounce=<from>@<seconds>: the music alone, rendered as fast as it goes, posted as a 16-bit WAV, with its levels
  if (hs.startsWith("#bounce=")) (async () => {
    const [f, d] = hs.slice(8).split("@").map(Number), sy = new Synth(f || 0), n = Math.round((d || 60) / CH), L = new Float32Array(CHN), R = new Float32Array(CHN);
    const pcm = new Int16Array(n * CHN * 2); let peak = 0, sum = 0, bad = 0; const t = performance.now();
    for (let i = 0; i < n; i++) { sy.render(L, R); for (let j = 0; j < CHN; j++) { const a = L[j], b = R[j]; if (!isFinite(a) || !isFinite(b)) bad++; peak = Math.max(peak, Math.abs(a), Math.abs(b)); sum += a * a + b * b; pcm[(i * CHN + j) * 2] = Math.max(-1, Math.min(1, a)) * 32767; pcm[(i * CHN + j) * 2 + 1] = Math.max(-1, Math.min(1, b)) * 32767; } }
    const ms = performance.now() - t, hd = new DataView(new ArrayBuffer(44)), w = (o: number, x: string) => [...x].forEach((c, i) => hd.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF"); hd.setUint32(4, 36 + pcm.byteLength, true); w(8, "WAVEfmt "); hd.setUint32(16, 16, true); hd.setUint16(20, 1, true); hd.setUint16(22, 2, true); hd.setUint32(24, SR, true); hd.setUint32(28, SR * 4, true); hd.setUint16(32, 4, true); hd.setUint16(34, 16, true); w(36, "data"); hd.setUint32(40, pcm.byteLength, true);
    await post("/wav", new Blob([hd, pcm]));
    await post("/perf", JSON.stringify({ seconds: n * CH, renderMs: Math.round(ms), msPerChunk: Math.round(ms / n * 100) / 100, peak: Math.round(peak * 1000) / 1000, rms: Math.round(Math.sqrt(sum / (n * CHN * 2)) * 1000) / 1000, bad }));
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
  console.log(`synja · mandelbrot meets julia · seed ${SEED} (play it again: ?seed=${SEED})`);
  // the clock never wraps: the dance goes on for ever
  // the audio clock is the clock: the synth is rendered a quarter second at a time, up to a second ahead, and the picture follows what is heard.
  // Sound is on by default: the piece starts at once, and the music with it where the browser allows (the app window does). Where it wants a
  // touch first (synja.com), the picture runs on its own and the music joins, in step, at the first touch, drag, key or the sound button.
  // The synth runs in a worker; each quarter second it sends back is queued to play at its exact place, about a second ahead.
  const ctx = new AudioContext({ sampleRate: SR }), btn = document.getElementById("m")!, master = ctx.createGain(), wk = new Worker(URL.createObjectURL(new Blob([WORKER])));
  let from = 0, gen = 0, base = 0, k = 0, asked = 0, srcs: AudioBufferSourceNode[] = [];
  const restart = (f: number) => { for (const n of srcs) n.stop(); srcs = []; from = f; setLightFrom(f); gen++; base = ctx.currentTime + .5; k = 0; asked = 0; wk.postMessage({ from: f, gen, seed: SEED }); };
  wk.onmessage = e => { const m = e.data; if (m.gen != gen) return;
    const b = ctx.createBuffer(2, CHN, SR); b.copyToChannel(m.L, 0); b.copyToChannel(m.R, 1);
    // a quarter second that arrives late (the worker still warming up) would start at once, on top of the next ones: a loud scrape. So
    // if it is late, the whole schedule (and the picture with it) waits for it instead
    if (base + k * CH < ctx.currentTime + .03) base = ctx.currentTime + .08 - k * CH;
    const n = ctx.createBufferSource(); n.buffer = b; n.connect(master); if (DEBUG && tap) n.connect(tap); n.start(base + k * CH); k++;
    srcs.push(n); n.onended = () => { const i = srcs.indexOf(n); if (i >= 0) srcs.splice(i, 1); };
  };
  const pump = () => { while (base + asked * CH < ctx.currentTime + 1.2) { wk.postMessage({ more: 1 }); asked++; } };
  master.connect(ctx.destination);
  // the sound button (top right) and m: mute and unmute, gliding (no click); remembered for next time
  let muted = false; try { muted = localStorage.getItem("synja-muted") == "1"; } catch {}
  const show = () => { btn.textContent = ctx.state != "running" ? "♪ tap for sound" : muted ? "♪ off" : "♪ on"; btn.title = muted ? "unmute (m)" : "mute (m)"; };
  const setMute = (m: boolean) => { muted = m; master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, .03); try { localStorage.setItem("synja-muted", m ? "1" : "0"); } catch {} show(); };
  master.gain.value = muted ? 0 : 1;
  const p0 = performance.now(); // the picture's own clock, until the music joins
  restart(0);
  let started = false;
  // #record=<s> (debug): the page's own audio, exactly as it plays (worker, scheduling and all), captured raw and posted as float PCM
  let tap: AudioNode | undefined;
  if (DEBUG && hs.startsWith("#record")) {
    const secs = +hs.slice(8) || 4, sp = ctx.createScriptProcessor(4096, 2, 2), pcm: number[] = []; tap = sp; sp.connect(ctx.destination);
    sp.onaudioprocess = e => { const a = e.inputBuffer.getChannelData(0), b = e.inputBuffer.getChannelData(1); for (let i = 0; i < a.length; i++) pcm.push(a[i], b[i]);
      if (pcm.length >= secs * SR * 2) { sp.onaudioprocess = null; fetch("http://127.0.0.1:4322/wav", { method: "POST", body: new Float32Array(pcm).buffer }).then(() => fetch("http://127.0.0.1:4322/perf", { method: "POST", body: JSON.stringify({ recorded: pcm.length / 2 / SR }) })); } };
  }
  const go = () => { if (ctx.state == "running") { if (!started) { started = true; restart((performance.now() - p0) / 1000 + .5); show(); } pump(); } // the music joins where the picture is
    const T = started ? Math.max(0, ctx.currentTime - base + from) : (performance.now() - p0) / 1000; draw(T, size); if (clock) document.title = T.toFixed(1); requestAnimationFrame(go); }; go();
  const wake = () => { if (ctx.state != "running") ctx.resume().then(show); };
  addEventListener("pointerdown", wake); wake(); show(); // try at once: where autoplay is allowed, sound starts with the picture
  btn.addEventListener("pointerdown", e => { e.stopPropagation(); if (ctx.state != "running") { ctx.resume().then(show); if (muted) setMute(false); } else setMute(!muted); });
  let held = -1, px = 0, py = 0, last = performance.now();
  cv.addEventListener("pointerdown", e => { held = e.pointerId; px = e.clientX; py = e.clientY; cv.setPointerCapture(e.pointerId); });
  // drag sideways to turn it, up and down to pitch the plane away from you (tilt it like a table you lean over)
  cv.addEventListener("pointermove", e => { if (e.pointerId != held) return; const s = 2 / cv.clientHeight;
    drag.a += (e.clientX - px) * s * 1.6; drag.p = Math.max(-1.15, Math.min(1.15, drag.p - (e.clientY - py) * s * 1.2)); px = e.clientX; py = e.clientY; });
  const up = (e: PointerEvent) => { if (e.pointerId == held) { held = -1; drag.a -= Math.round(drag.a / (2 * Math.PI)) * 2 * Math.PI; } }; // drift home the short way round
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  const ease = () => { const now = performance.now(), k = held < 0 ? Math.exp(-(now - last) / 900) : 1; last = now; drag.a *= k; drag.p *= k; requestAnimationFrame(ease); }; ease(); // let go: it drifts home
  addEventListener("keydown", e => { wake();
    if (e.key == "i" && started) restart(36); // i: straight to the kiss at c = i, music and all
    if (e.key == "m") setMute(!muted);
    if (e.key == "Escape") console.log("T3QUIT"); }); // Esc: the executable closes its window
}
