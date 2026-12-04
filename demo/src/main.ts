// Orb Lab, Track 01: the intro. Click, the page runs the sim headless to collect the notes, synthesises them
// into one AudioBuffer, then plays it and draws the orb from the audio clock (sim tick = floor(time x 60)).
import { S, SR, TICKS, W, A, FL, play, reset, first, tick, tickNow, notes, fieldCam, fieldKeyDeg, fieldPitch, fieldSpin, hitT, keysGlow, ribbons, roll } from "./sim";
import { synth } from "./synth";
import FS from "./hex.glsl";

declare const DEBUG: boolean;

const cv = document.getElementById("c") as HTMLCanvasElement, box = document.getElementById("m")!, msg = document.getElementById("s")!;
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
  u("uVoices", ...keysGlow(t)); u("uRibY", ...rib.y); u("uRibK", ...rib.k); u("uBeat", rib.beat);
  u("uBright", 0.75 * S.bass); u("uSpin", fieldSpin(t)); u("uPitch", fieldPitch(t)); u("uRoll", roll(t)); u("uCam", ...fieldCam(t)); u("uFade", fade);
  [orb, FL].forEach((c, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); });
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** Run the sim up to tick `target`, drawing only what shows: the last ~20 ticks feed the light trails. */
let last = A;
function advance(target: number) {
  let n = target - tickNow();
  if (n > 0) for (; n > 0; n--) last = tick(n > 20 ? 0 : n > 1 ? 1 : 2);
  return last;
}

// ---------- play ----------
const st = { shown: 0, loops: 0, T: 0, AA: 0 };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let buf: AudioBuffer | undefined, ctx: AudioContext, on = false;
async function go() {
  if (on) return;
  on = true;
  ctx ||= new AudioContext({ sampleRate: SR }); // made inside the click, so the browser lets it play
  ctx.resume();
  if (!buf) {
    msg.textContent = "composing...";
    await sleep(50);
    const t0 = performance.now();
    play();
    const [l, r] = synth(notes);
    buf = ctx.createBuffer(2, l.length, SR);
    buf.copyToChannel(l, 0); buf.copyToChannel(r, 1);
    console.log(`composed ${notes.length} notes in ${Math.round(performance.now() - t0)} ms`);
  }
  reset(); last = first(); show(last);
  const src = ctx.createBufferSource(), t0 = ctx.currentTime + 0.2;
  src.buffer = buf; src.connect(ctx.destination); src.start(t0);
  box.hidden = true; document.body.style.cursor = "none";
  let slow = 16, prev = performance.now(), lastFade = 1;
  const loop = () => {
    const T = ctx.currentTime - t0 - (ctx.outputLatency || 0), now = performance.now();
    slow = 0.95 * slow + 0.05 * (now - prev); prev = now;
    if (slow > 24 && AA > 1) { AA >>= 1; slow = 16; }
    // The sim has 90 s; after that the picture fades out as the last chords ring away.
    const n = tickNow(), fade = Math.min(1, Math.max(0, (buf!.duration - T) / (buf!.duration - TICKS / 60)));
    advance(Math.min(TICKS, Math.max(0, Math.floor(T * 60))));
    if (tickNow() > n || fade !== lastFade) { show(last, lastFade = fade); if (DEBUG) st.shown++; }
    if (DEBUG) { st.loops++; st.T = T; st.AA = AA; }
    if (T < buf!.duration) requestAnimationFrame(loop);
    else { box.hidden = false; msg.textContent = "click to play again"; document.body.style.cursor = ""; on = false; }
  };
  loop();
}
const fs = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
addEventListener("click", go);
addEventListener("keydown", e => e.key === "f" ? fs() : go());
addEventListener("dblclick", fs);

// ---------- checks, only in the debug build ----------
if (DEBUG) {
  const LISTEN = "http://127.0.0.1:4322", h = location.hash;
  const post = (path: string, body: BodyInit) => fetch(LISTEN + path, { method: "POST", body });
  const ms = (t: number) => Math.round((performance.now() - t) * 10) / 10;
  if (h === "#check") (async () => {
    msg.textContent = "checking...";
    const tk = await (await fetch("/tracks/01/take-20261203-105045-90s.json")).json();
    let t = performance.now();
    const got = play(), prepass = ms(t);
    // Same comparison as compareNotes in index.html: every field the take logged, in order.
    let bad = -1;
    const n = Math.max(tk.notes.length, got.length);
    for (let i = 0; i < n; i++) if (!tk.notes[i] || !got[i] || String(tk.notes[i]) !== String(got[i].slice(0, tk.notes[i].length))) { bad = i; break; }
    t = performance.now();
    const [l, r] = synth(got), synthMs = ms(t);
    const res = { match: bad < 0, want: tk.notes.length, got: got.length, bad, wantNote: tk.notes[bad], gotNote: got[bad], prepassMs: prepass, synthMs, samples: l.length, ua: navigator.userAgent };
    await post("/check", JSON.stringify(res));
    await post("/audio", new Blob([l, r]));
    msg.textContent = `${res.match ? "MATCH" : "MISMATCH"} ${res.got}/${res.want}`;
  })();
  // #frames=15,45,75: draw those instants (seconds) and post each as a PNG.
  if (h.startsWith("#frames=")) (async () => {
    AA = 4; // as the reference render
    reset(); last = first();
    for (const sec of h.slice(8).split(",").map(Number)) {
      last = advance(Math.round(sec * 60));
      show(last);
      const png = cv.toDataURL("image/png").split(",")[1];
      await post(`/frame?t=${sec}`, png);
    }
    msg.textContent = "frames done";
  })();
  // #perf: ms per frame (sim + canvases + shader, waiting for the GPU) at each AA.
  if (h === "#perf") (async () => {
    const px = new Uint8Array(4), out: Record<string, number> = {};
    reset(); last = first(); advance(2700);
    for (const aa of [4, 2, 1]) {
      AA = aa; const t = performance.now();
      let tk = 0;
      for (let i = 0; i < 120; i++) { const t1 = performance.now(); last = tick(2); tk += performance.now() - t1; show(last); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
      out["aa" + aa] = ms(t) / 120; out["tick2d_aa" + aa] = tk / 120;
    }
    let t = performance.now();
    for (let i = 0; i < 120; i++) tick(0);
    out.simOnly = ms(t) / 120;
    await post("/perf", JSON.stringify(out));
    msg.textContent = "perf done";
  })();
  // #play: the real path, started without a click (needs --autoplay-policy=no-user-gesture-required); reports after 20 s.
  if (h === "#play") { go(); setTimeout(() => post("/play", JSON.stringify({ ...st, ctxTime: ctx.currentTime, state: ctx.state, outputLatency: ctx.outputLatency, composeLog: 0 })), 20000); }
  addEventListener("error", e => post("/error", String(e.error?.stack || e.message)));
  addEventListener("unhandledrejection", e => post("/error", String(e.reason?.stack || e.reason)));
}
