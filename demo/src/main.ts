// Orb Lab, Track 01: the intro. Click, the page runs the sim headless to collect the notes, synthesises them
// into one AudioBuffer, then plays it and draws the orb from the audio clock (sim tick = floor(time x 60)).
import { S, SR, TICKS, W, A, FL, play, reset, first, tick, tickNow, notes, fieldCam, fieldKeyDeg, fieldPitch, fieldSpin, hitT, keysGlow, ribbons, roll, plucks, kickT } from "./sim";
import { synth } from "./synth";
import FS from "./hex.glsl";
import { h, opts, setup, loading, intro, credits, dos } from "./show";
import { k } from "./textmode";

declare const DEBUG: boolean;

const cv = document.getElementById("c") as HTMLCanvasElement;
const gl = cv.getContext("webgl", { antialias: false, alpha: false })!;

// ---------- one fullscreen triangle: the hex field, the ribbons, and the orb composited over them ----------
const prog = gl.createProgram()!;
for (const [type, src] of [[gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}"], [gl.FRAGMENT_SHADER, FS]] as const) {
  const o = gl.createShader(type)!;
  gl.shaderSource(o, src); gl.compileShader(o);
  if (DEBUG && !gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)!);
  gl.attachShader(prog, o);
}
gl.bindAttribLocation(prog, 0, "p"); gl.linkProgram(prog); gl.useProgram(prog);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
const u = (n: string, ...v: number[]) => (gl as any)["uniform" + v.length + "f"](gl.getUniformLocation(prog, n), ...v);
[A, FL].forEach((_, i) => {
  gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(prog, i ? "uFL" : "uOrb"), i);
});
let AA = 2; // rays per pixel on the hex field (the reference render used 4); the page drops to 1 if the frame rate can't hold

/** Draw the frame for the sim's current tick: `orb` is the canvas holding the orb. */
function show(orb: HTMLCanvasElement, fade = 1) {
  const t = S.t, rib = ribbons(t);
  u("uRes", W, W); u("uT", t); u("uHitT", hitT()); u("uAA", AA); u("uKey", fieldKeyDeg());
  u("uVoices", ...keysGlow(t)); u("uRibY", ...rib.y); u("uRibK", ...rib.k); u("uBeat", rib.beat); u("uPluck", ...plucks()); u("uKick", kickT());
  u("uBright", 0.75 * S.bass); u("uSpin", fieldSpin(t)); u("uPitch", fieldPitch(t)); u("uRoll", roll(t)); u("uCam", ...fieldCam(t)); u("uFade", fade);
  [orb, FL].forEach((c, i) => { const t1 = DEBUG ? performance.now() : 0; gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); if (DEBUG) st.up[i] += performance.now() - t1; });
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** Run the sim up to tick `target`, drawing only what shows: the last ~20 ticks feed the light trails. */
let last = A;
function advance(target: number) {
  let n = target - tickNow();
  if (n > 0) for (; n > 0; n--) last = tick(n > 20 ? 0 : n > 1 ? 1 : 2);
  return last;
}

// ---------- the show: setup > loading > title card > the piece > credits > DOS ----------
const st = { shown: 0, loops: 0, T: 0, AA: 0, up: [0, 0] };
const pause = () => new Promise<void>(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const drain = <T>(g: Generator<number, T>) => { let r; while (!(r = g.next()).done); return r.value; };
/** Which screen is up: the orb (WebGL) or text mode. */
const screenOf = (c: HTMLCanvasElement) => { cv.hidden = c != cv; k.hidden = c != k; document.body.style.cursor = c == cv ? "none" : ""; };
const quit = () => { console.log("T1QUIT"); if (/^http/.test(location.protocol)) fetch("/quit").catch(() => {}); }; // the launcher (demo/track01) listens; the executable (dist/TRACK01) watches Chrome's log for T1QUIT
let buf: AudioBuffer | undefined, ctx: AudioContext, esc = false;

/** Run the sim headless for the notes, then synthesise them; the loading screen's bars follow the real work. */
async function compose() {
  const ui = loading();
  // Anticipation: the work takes about 4 s, but each step is shown for at least its own beat, like a 90s loader.
  const beat = async (ms: number) => { await sleep(ms); return !esc; };
  /** Run a generator to the end, its bar never ahead of the real work nor faster than `ms` for the whole. */
  const step = async <T>(row: number, g: Generator<number, T>, ms: number) => {
    const s0 = performance.now(); let r: IteratorResult<number, T> | undefined, p = 0;
    for (;;) {
      if (!r?.done) { r = g.next(); p = r.done ? 1 : r.value; }
      const shown = Math.min(p, (performance.now() - s0) / ms);
      ui.bar(row, shown);
      if (esc) return;
      if (r.done && shown >= 1) return r.value;
      await (r.done ? sleep(16) : pause());
    }
  };
  ui.line("initializing..."); if (!await beat(1800)) return false;
  ui.line(`sound: ${SR} Hz stereo, software mixing`); if (!await beat(1400)) return false;
  const t0 = performance.now();
  await step(ui.line("precalculating lattice..."), play(), 8000); if (esc) return false;
  if (!await beat(1800)) return false;
  const out = await step(ui.line(`rendering ${notes.length} notes...`), synth(notes), 10000);
  if (!out) return false;
  let [l, rt] = out;
  // Exactly 90 s: the last chords fade out over the final 1.5 s instead of ringing past the end.
  const N = TICKS / 60 * SR, F = 1.5 * SR;
  buf = ctx.createBuffer(2, N, SR);
  for (const c of [l, rt]) for (let i = N - F; i < N; i++) c[i] *= (N - i) / F;
  l = l.subarray(0, N); rt = rt.subarray(0, N);
  buf.copyToChannel(l, 0); buf.copyToChannel(rt, 1);
  ui.line("ready.", 10); if (!await beat(2500)) return false;
  console.log(`composed ${notes.length} notes in ${Math.round(performance.now() - t0)} ms`);
  await sleep(400);
  return true;
}

/** Play the piece: the picture is drawn from the audio clock. Resolves true when it ends, false on a key press. */
function piece() {
  screenOf(cv);
  AA = opts.hi ? 1 : 2;
  reset(); last = first(); show(last);
  const src = ctx.createBufferSource(), t0 = ctx.currentTime + 0.2;
  src.buffer = buf!; if (opts.snd < 2) src.connect(ctx.destination); // "No sound" plays silent on the same clock
  src.start(t0);
  h.key = e => { if ("key" in e) esc = true; }; esc = false; // any key jumps to the credits (clicks do not)
  return new Promise<boolean>(res => {
    let slow = 16, prev = performance.now(), lastFade = 1;
    const loop = () => {
      const T = ctx.currentTime - t0 - (ctx.outputLatency || 0), now = performance.now();
      if (esc) { esc = false; src.stop(); return res(false); }
      slow = 0.95 * slow + 0.05 * (now - prev); prev = now;
      if (slow > 24 && AA > 1) { AA >>= 1; slow = 16; }
      // The piece is 90 s; the picture fades out with the sound over the last 1.5 s.
      const n = tickNow(), fade = Math.min(1, Math.max(0, (buf!.duration - T) / 1.5));
      advance(Math.min(TICKS, Math.max(0, Math.floor(T * 60))));
      if (tickNow() > n || fade !== lastFade) { show(last, lastFade = fade); if (DEBUG) st.shown++; }
      if (DEBUG) { st.loops++; st.T = T; st.AA = AA; }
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
      ctx ||= new AudioContext({ sampleRate: SR }); // made inside the key press or click, so the browser lets it play
      ctx.resume();
      if (buf || await compose()) {
        await intro();
        if (!esc) { do ended = await piece(); while (ended && opts.loop == 0); } // "Loop: Yes" runs it again; Esc leaves
        screenOf(k);
        if (!esc || ended) await credits();
      }
    }
    await dos(quit);
  }
}
const fs = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey || /^(Meta|Shift|Alt|Control|CapsLock)$/.test(e.key)) return; // Cmd-Tab away is not "press any key"
  if (e.key == "Escape") esc = true; if (e.key == "f") fs(); else h.key?.(e); });
addEventListener("click", e => h.key?.(e));
addEventListener("dblclick", fs);
if (!DEBUG || !location.hash) main();

// ---------- checks, only in the debug build ----------
if (DEBUG) {
  const LISTEN = "http://127.0.0.1:4322", h = location.hash;
  const post = (path: string, body: BodyInit) => fetch(LISTEN + path, { method: "POST", body });
  const ms = (t: number) => Math.round((performance.now() - t) * 10) / 10;
  if (h === "#check") (async () => {
    document.title = "checking...";
    const tk = await (await fetch("/tracks/01/take-20261203-105045-90s.json")).json();
    let t = performance.now();
    const got = drain(play()), prepass = ms(t);
    // Same comparison as compareNotes in index.html: every field the take logged, in order.
    let bad = -1;
    const n = Math.max(tk.notes.length, got.length);
    for (let i = 0; i < n; i++) if (!tk.notes[i] || !got[i] || String(tk.notes[i]) !== String(got[i].slice(0, tk.notes[i].length))) { bad = i; break; }
    t = performance.now();
    const [l, r] = drain(synth(got)), synthMs = ms(t);
    const res = { match: bad < 0, want: tk.notes.length, got: got.length, bad, wantNote: tk.notes[bad], gotNote: got[bad], prepassMs: prepass, synthMs, samples: l.length, ua: navigator.userAgent };
    await post("/check", JSON.stringify(res));
    await post("/audio", new Blob([l, r]));
    document.title = `${res.match ? "MATCH" : "MISMATCH"} ${res.got}/${res.want}`;
  })();
  // #frames=15,45,75: draw those instants (seconds) and post each as a PNG.
  if (h.startsWith("#frames=")) (async () => {
    AA = 4; // as the reference render
    screenOf(cv);
    reset(); last = first();
    for (const sec of h.slice(8).split(",").map(Number)) {
      last = advance(Math.round(sec * 60));
      show(last);
      const png = cv.toDataURL("image/png").split(",")[1];
      await post(`/frame?t=${sec}`, png);
    }
    document.title = "frames done";
  })();
  // #perf: ms per frame (sim + canvases + shader, waiting for the GPU) at each AA.
  if (h === "#perf") (async () => {
    const px = new Uint8Array(4), out: Record<string, number> = {};
    reset(); last = first(); advance(2700);
    for (const aa of [4, 2, 1]) {
      AA = aa; const t = performance.now();
      let tk = 0, sh = 0; st.up = [0, 0];
      for (let i = 0; i < 120; i++) { const t1 = performance.now(); last = tick(2); tk += performance.now() - t1; const t2 = performance.now(); show(last); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); sh += performance.now() - t2; }
      out["aa" + aa] = ms(t) / 120; out["tick2d_aa" + aa] = tk / 120; out["show_aa" + aa] = sh / 120; out["uploadOrb_aa" + aa] = st.up[0] / 120; out["uploadFL_aa" + aa] = st.up[1] / 120;
      // the shader alone: same uniforms, no uploads, wait for the GPU
      const t3 = performance.now();
      for (let i = 0; i < 120; i++) { gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
      out["gpuOnly_aa" + aa] = ms(t3) / 120;
      // the uploads alone, GPU drained after
      const t4 = performance.now();
      for (let i = 0; i < 120; i++) { [last, FL].forEach((c, j) => { gl.activeTexture(gl.TEXTURE0 + j); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); }); }
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      out["uploadsOnly_aa" + aa] = ms(t4) / 120;
    }
    let t = performance.now();
    for (let i = 0; i < 120; i++) tick(0);
    out.simOnly = ms(t) / 120;
    await post("/perf", JSON.stringify(out));
    document.title = "perf done";
  })();
  addEventListener("error", e => post("/error", String(e.error?.stack || e.message)));
  addEventListener("unhandledrejection", e => post("/error", String(e.reason?.stack || e.reason)));
}
