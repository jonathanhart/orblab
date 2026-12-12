// Orb Lab, Track 01: the intro. Click, the page runs the sim headless to collect the notes, synthesises them
// into one AudioBuffer, then plays it and draws the orb from the audio clock (sim tick = floor(time x 60)).
import { S, SR, TICKS, W, play, reset, first, tick, tickNow, notes, fieldCam, fieldKeyDeg, fieldPitch, fieldSpin, hitT, keysGlow, ribbons, roll, plucks, kickT, hook, EDGES, rayZoom, TW, MAXF, DATA, beads } from "./sim";
import { synth } from "./synth";
import FS from "./hex.glsl";
import ORB from "./orb.glsl";
import { h, opts, setup, loading, intro, credits, dos } from "./show";
import { k } from "./textmode";
//#site import { eqInit, eqUp } from "./eq";

declare const DEBUG: boolean;

const cv = document.getElementById("c") as HTMLCanvasElement;
const gl = cv.getContext("webgl", { antialias: false, alpha: false })!;
gl.getExtension("OES_texture_float"); // the orb's data texture (the vertex shaders read it)
gl.getExtension("EXT_blend_minmax");

// ---------- two programs. The field: one fullscreen triangle, the hex field, the ribbons, and the orb composited over them.
// The orb: orb.glsl draws the threads, dots and note boxes into a trail buffer, from a small data texture. ----------
const mk = (vs: string, fs: string) => {
  const pr = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const o = gl.createShader(type)!;
    gl.shaderSource(o, src); gl.compileShader(o);
    if (DEBUG && !gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)!);
    gl.attachShader(pr, o);
  }
  gl.bindAttribLocation(pr, 0, "p"); gl.linkProgram(pr);
  return pr;
};
const field = mk("attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}", FS), orb = mk(...(ORB.split("@@") as [string, string]));
let cur = field;
const use = (pr: WebGLProgram) => gl.useProgram(cur = pr);
const u = (n: string, ...v: number[]) => (gl as any)["uniform" + v.length + "f"](gl.getUniformLocation(cur, n), ...v);
const tri = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
/** Texture unit i holds: 0 the trail buffer, 1 the note boxes, 2 the data. The first two are render targets. */
const tex = (i: number, w: number, hh: number, type: number, filter: number) => {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, filter);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, hh, 0, gl.RGBA, type, null);
  return t;
};
const target = (i: number, w = W, hh = W, filter = gl.LINEAR) => { const f = gl.createFramebuffer(); tex(i, w, hh, gl.UNSIGNED_BYTE, filter); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0); return f; };
const fboA = target(0), fboFL = target(1), fboL = target(3), fboC = target(4, 256, 128, gl.NEAREST) ;
tex(2, TW, 4, gl.FLOAT, gl.NEAREST);
use(field); [0, 1].forEach(i => gl.uniform1i(gl.getUniformLocation(field, i ? "uFL" : "uOrb"), i));
const cells = (i: number) => gl.uniform1i(gl.getUniformLocation(field, "uCell"), i); // the cell map (unit 4); while it is the render target the sampler points elsewhere
//#site use(field); eqInit(gl, field); // the equation overlay (eq.ts): its texture on unit 5
use(orb); gl.uniform1i(gl.getUniformLocation(orb, "uD"), 2);
const layer = (i: number) => gl.uniform1i(gl.getUniformLocation(orb, "uL"), i); // the threads' layer (unit 3); while it is the render target the sampler points elsewhere
layer(3);
const clear = (f: WebGLFramebuffer, a: number) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.clearColor(0, 0, 0, a); gl.clear(gl.COLOR_BUFFER_BIT); };
let vbo: WebGLBuffer | null, nIdx = [0, 0]; // the static vertices: every thread (10 vertices), every dot (4), every note box slot (4); their triangles
function geometry(nb: number) {
  const v: number[] = [], ix: number[] = [], ne = EDGES.length;
  EDGES.forEach(([i, j], e) => { for (let c = 0; c < 10; c++) v.push(i, j, e, c); for (let s = 0; s < 4; s++) { const b = e * 10 + 2 * s; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } });
  const quad = (id: number) => { const b = v.length / 4; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) v.push(id, x, y, 0); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  for (let i = 0; i < nb; i++) quad(i);
  for (let i = 0; i < MAXF; i++) quad(i);
  nIdx = [ne * 24, nb * 6];
  vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
}
let nb = 0;
hook.clear = () => { clear(fboA, 1); clear(fboFL, 0); };
/** One tick's picture: fade the trail buffer, add the threads, dots and the plain boxes to it; at level 2 also draw the coloured boxes. */
hook.paint = (level, nf) => {
  const t = S.t, a = t * S.spin, F = 150 * Math.sqrt(S.dist * S.dist - 1);
  if (nb != beads()) geometry(nb = beads());
  gl.viewport(0, 0, W, W);
  use(orb); gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TW, 4, gl.RGBA, gl.FLOAT, DATA);
  u("uP", Math.cos(a/*s- dr[0] + dr[9]*/), Math.sin(a/*s- dr[0] + dr[9]*/), Math.cos(S.tilt/*s+ 0.6 * dr[1] + dr[10]*/), Math.sin(S.tilt/*s+ 0.6 * dr[1] + dr[10]*/)); u("uQ", S.dist, F, 1 - S.trails, S.lines); u("uR", S.curl, S.lineGlow, S.glow, S.glowGain); u("uT", S.t);
  gl.enable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
  gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  u("uM", 0); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  layer(2); clear(fboL, 1); gl.blendEquation(0x8008); u("uM", 1); gl.drawElements(gl.TRIANGLES, nIdx[0], gl.UNSIGNED_SHORT, 0);
  gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
  gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); layer(3); u("uM", 4); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  u("uM", 2); gl.drawElements(gl.TRIANGLES, nIdx[1], gl.UNSIGNED_SHORT, nIdx[0] * 2);
  u("uM", 3); u("uS", 1); gl.drawElements(gl.TRIANGLES, nf * 6, gl.UNSIGNED_SHORT, (nIdx[0] + nIdx[1]) * 2);
  if (level > 1) {
    clear(fboFL, 0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); u("uS", 2);
    gl.drawElements(gl.TRIANGLES, nf * 6, gl.UNSIGNED_SHORT, (nIdx[0] + nIdx[1]) * 2);
  }
  gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
};
let W2 = W; // the field's backing store (the orb buffers stay W)
//#site let H2 = 0; // site: the picture takes the screen's shape (0: square) with the square's pixel count; the orb square sits in the middle, the field fills the rest
//#site const fit = () => { const a = Math.sqrt(Math.min(2.4, Math.max(innerWidth / innerHeight, 1 / 2.4))); cv.width = W2 = Math.round(W * a); cv.height = H2 = Math.round(W / a); };
let AA = 2; // rays per pixel on the hex field (the reference render used 4); the page drops to 1 if the frame rate can't hold

/** Draw the frame for the sim's current tick (the orb is already in its buffers). */
function show(fade = 1) {
  use(field); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const t = S.t, rib = ribbons(t);
  u("uRes", W2, /*sH2 || */W2); u("uT", t); u("uHitT", hitT()); u("uAA", AA); u("uKey", fieldKeyDeg());
  u("uVoices", ...keysGlow(t)); u("uRibY", ...rib.y); u("uRibK", ...rib.k); u("uBeat", rib.beat); u("uPluck", ...plucks()); u("uKick", kickT());
  u("uBright", 0.75 * S.bass); u("uSpin", fieldSpin(t)/*s+ dr[0]*/); u("uPitch", fieldPitch(t)/*s+ dr[1]*/); u("uRoll", roll(t)); u("uCam", ...fieldCam(t)); u("uFade", fade); u("uRay", rayZoom(), S.rayGain);
  //#site eqUp(gl, tickNow() / 60);
  cells(0); u("uCp", 1); gl.bindFramebuffer(gl.FRAMEBUFFER, fboC); gl.viewport(0, 0, 256, 128); gl.drawArrays(gl.TRIANGLES, 0, 3);
  cells(4); u("uCp", 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W2, /*sH2 || */W2); gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** Run the sim up to tick `target`, drawing only what shows: the last ~20 ticks feed the light trails. */
function advance(target: number) {
  for (let n = target - tickNow(); n > 0; n--) tick(n > 20 ? 0 : n > 1 ? 1 : 2);
}

// ---------- the show: setup > loading > title card > the piece > credits > DOS ----------
const st = { shown: 0, loops: 0, T: 0, AA: 0 };
const pause = () => new Promise<void>(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const drain = <T>(g: Generator<number, T>) => { let r; while (!(r = g.next()).done); return r.value; };
/** Which screen is up: the orb (WebGL) or text mode. */
const screenOf = (c: HTMLCanvasElement) => { cv.hidden = c != cv; k.hidden = c != k; document.body.style.cursor = c == cv ? "none" : "";
  //#site if (c == cv) document.body.style.cursor = "grab";
  //#site dr.fill(0); dr[4] = -1; dr[8] = +(c == cv); // a new screen starts from the scripted camera, and only the orb screen takes drags
};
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
  //#site fit(); onresize = fit;
  AA = opts.hi ? 1 : 2;
  reset(); first(); show();
  const src = ctx.createBufferSource(), t0 = ctx.currentTime + 0.2;
  src.buffer = buf!; if (opts.snd < 2) src.connect(ctx.destination); // "No sound" plays silent on the same clock
  src.start(t0);
  h.key = e => { if ("key" in e) esc = true; }; esc = false; // any key jumps to the credits (clicks do not)
  return new Promise<boolean>(res => {
    let slow = 16, prev = performance.now(), lastFade = 1;
    const loop = () => {
      const T = ctx.currentTime - t0 - (ctx.outputLatency || 0), now = performance.now();
      if (esc) { esc = false; src.stop(); return res(false); }
      //#site ease(Math.min(0.05, (now - prev) / 1000));
      slow = 0.95 * slow + 0.05 * (now - prev); prev = now;
      if (slow > 24 && AA > 1) { AA >>= 1; slow = 16; }
      // The piece is 90 s; the picture fades out with the sound over the last 1.5 s.
      const n = tickNow(), fade = Math.min(1, Math.max(0, (buf!.duration - T) / 1.5));
      advance(Math.min(TICKS, Math.max(0, Math.floor(T * 60))));
      if (tickNow() > n || fade !== lastFade) { show(lastFade = fade); if (DEBUG) st.shown++; }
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
//#site-begin
// (Site-only code is marked, and demo/build.ts keeps it only for `--site`: `//#site-begin` .. `//#site-end` lines go with everything between them in the
// release, `//#site <code>` is a line of code on the site and gone from the release, `/*s<code>*/` likewise inline. The release is built from this
// file with all of that removed, which leaves exactly the text it had before the site code existed.)
{
  // ---------- synja.com only: drag to orbit the camera around the orb, and it glides back when you let go ----------
  // dr: 0 yaw, 1 pitch (radians off the scripted camera), 2 and 3 their velocities, 4 the pointer that holds the drag (-1 none), 5 and 6 its last
  // position, 8 whether the orb screen is up. Yaw turns the field about its pivot (uSpin) and the orb the opposite way (uP), pitch tips the field's
  // view (uPitch) and the orb a little with it, so the two stay locked. The ribbons are the music's, flat on the glass: they stay put.
  // Released, each eases home like a critically damped spring (about a second). Pointer events with capture, so mouse and touch are the same;
  // touch-action:none on the canvas (build.ts) keeps a phone from scrolling. Nothing here allocates per frame.
  // 9 and 10: the orb's own turn (its grid), yaw and tip, on top of the camera's: unlimited, so you can spin the lattice right round.
  var dr = new Float64Array(11);
  const lose = (e: PointerEvent) => { if (e.pointerId == dr[4]) { dr[4] = -1; document.body.style.cursor = "grab"; } };
  cv.addEventListener("pointerdown", e => {
    if (!dr[8] || dr[4] >= 0) return;
    dr[4] = e.pointerId; dr[5] = e.clientX; dr[6] = e.clientY; dr[2] = dr[3] = 0;
    cv.setPointerCapture(e.pointerId); document.body.style.cursor = "grabbing";
  });
  cv.addEventListener("pointermove", e => {
    if (e.pointerId != dr[4]) return;
    const q = 3 / cv.clientWidth; // a drag across the picture is three radians
    dr[0] = Math.max(-1.3, Math.min(1.3, dr[0] - (e.clientX - dr[5]) * q)); // dragging right takes the near ground with it (a positive yaw swings it left)
    dr[1] = Math.max(-0.5, Math.min(0.4, dr[1] - (e.clientY - dr[6]) * q)); // the lower limit keeps the camera above the field; the upper keeps the pivot ahead of it
    dr[9] += 2 * (e.clientX - dr[5]) * q; dr[10] += 2 * (e.clientY - dr[6]) * q; // the grid turns twice as far as the camera swings, and the way your hand goes
    dr[5] = e.clientX; dr[6] = e.clientY;
  });
  cv.addEventListener("pointerup", lose); cv.addEventListener("pointercancel", lose);
  var ease = (dt: number) => {
    if (dr[4] >= 0) return;
    const e = Math.exp(-6 * dt);
    for (let i = 0; i < 2; i++) { const x = dr[i], v = dr[i + 2], j = v + 6 * x; dr[i] = (x + j * dt) * e; dr[i + 2] = (v - 6 * j * dt) * e; }
    // the grid unwinds the short way round (never several turns back) and a little slower than the camera
    const g = Math.exp(-3 * dt); for (let i = 9; i < 11; i++) dr[i] = (dr[i] - 2 * Math.PI * Math.round(dr[i] / (2 * Math.PI))) * g;
  };
}
//#site-end
const fs = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
addEventListener("keydown", e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || /^(Meta|Shift|Alt|Control|CapsLock)$/.test(e.key)) return; // Cmd-Tab away, or a key held down, is not "press any key"
  if (e.key == "Escape") esc = true; if (e.key == "f") fs(); else h.key?.(e); });
addEventListener("click", e => h.key?.(e));
addEventListener("dblclick", fs);
if (!DEBUG || !location.hash) main();

// ---------- checks, only in the debug build ----------
if (DEBUG) {
  const LISTEN = "http://127.0.0.1:" + (new URLSearchParams(location.search).get("lp") ?? 4322), h = location.hash;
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
  // #frames=15,45,75[@px]: draw those instants (seconds) and post each as a PNG; @px renders a bigger backing store (share images).
  if (h.startsWith("#frames=")) (async () => {
    AA = 4; // as the reference render
    const [list, px] = h.slice(8).split("@");
    if (px) { cv.width = cv.height = +px; W2 = +px; }
    screenOf(cv);
    //#site { const d = new URLSearchParams(location.search).get("drag")?.split(",").map(Number); if (d) { dr[0] = d[0]; dr[1] = d[1]; dr[9] = d[2] || 0; dr[10] = d[3] || 0; } } // ?drag=yaw,pitch[,gridYaw,gridTip]: render a dragged view
    reset(); first();
    for (const sec of list.split(",").map(Number)) {
      advance(Math.round(sec * 60));
      show();
      const png = cv.toDataURL("image/png").split(",")[1];
      await post(`/frame?t=${sec}`, png);
    }
    document.title = "frames done";
  })();
  // #video=<fps>@<px>: for demo/tools/video.ts. First the piece's sound (the same 90 s the page plays, the last 1.5 s faded) as raw floats, left
  // then right; then every frame at its exact instant as a JPEG, the picture fading out with the sound, the way the page shows it.
  if (h.startsWith("#video=")) (async () => {
    const [f, p] = h.slice(7).split("@"), fps = +f || 60, px = +p || 1080;
    AA = 4; cv.width = cv.height = px; W2 = px; screenOf(cv);
    const got = drain(play()), [l, r] = drain(synth(got)), N = TICKS / 60 * SR, F = 1.5 * SR;
    for (const c of [l, r]) for (let i = N - F; i < N; i++) c[i] *= (N - i) / F;
    await post("/audio", new Blob([l.subarray(0, N), r.subarray(0, N)]));
    reset(); first();
    for (let i = 0, n = Math.round(TICKS / 60 * fps); i < n; i++) {
      const T = i / fps; advance(Math.min(TICKS, Math.floor(T * 60))); show(Math.min(1, Math.max(0, (TICKS / 60 - T) / 1.5)));
      await post(`/vframe?i=${i}`, cv.toDataURL("image/jpeg", 0.95).split(",")[1]);
    }
    await post("/vdone", "");
  })();
  // #perf: ms per frame (sim + orb passes + shader, waiting for the GPU) at each AA; then where it goes (forcing a GPU wait after each
  // part), then the field shader alone at bigger backing stores.
  if (h === "#perf") (async () => {
    const px = new Uint8Array(4), out: Record<string, number> = {}, sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    reset(); first(); advance(2700);
    for (const aa of [4, 2, 1]) {
      AA = aa; const t = performance.now();
      for (let i = 0; i < 120; i++) { tick(2); show(); sync(); }
      out["aa" + aa] = ms(t) / 120;
      let tk = 0, pt = 0, sh = 0;
      for (let i = 0; i < 120; i++) {
        const t1 = performance.now(); tick(2); const t2 = performance.now(); sync(); const t3 = performance.now(); show(); sync(); const t4 = performance.now();
        tk += t2 - t1; pt += t3 - t2; sh += t4 - t3;
      }
      out["tickCPU_aa" + aa] = tk / 120; out["orbGPUwait_aa" + aa] = pt / 120; out["field_aa" + aa] = sh / 120;
    }
    let t = performance.now();
    for (let i = 0; i < 120; i++) tick(0);
    out.simOnly = ms(t) / 120;
    // bigger backing stores, field only (orb buffers stay 480: they are sampled)
    for (const n of [480, 1080, 2160]) for (const aa of [1, 2]) {
      cv.width = cv.height = n; W2 = n; AA = aa;
      for (let i = 0; i < 3; i++) { tick(2); show(); sync(); }
      t = performance.now();
      for (let i = 0; i < 30; i++) { tick(2); show(); sync(); }
      out[`frame_${n}_aa${aa}`] = ms(t) / 30;
    }
    await post("/perf", JSON.stringify(out));
    document.title = "perf done";
  })();
  // #drag: the orb screen with the site's drag code live, for demo/tools/dragtest.ts (which sends real mouse and touch events through the DevTools
  // protocol); the title shows the drag state (yaw, pitch, velocities, pointer, ...) so the test can read it.
  //#site if (h === "#drag") { screenOf(cv); reset(); first(); show(); let p = performance.now(); const l = () => { const n = performance.now(); ease(Math.min(0.05, (n - p) / 1000)); p = n; document.title = Array.from(dr, v => v.toFixed(3)).join(" "); requestAnimationFrame(l); }; l(); }
  // #run=<size>: the piece's picture for its full 90 s on requestAnimationFrame, the way the page plays it (default AA, the same drop
  // to one ray if the frames run slow), no audio; posts the rAF-to-rAF times. Meant for a headless Chrome (a background tab is throttled).
  if (h.startsWith("#run")) (async () => {
    const n = +h.slice(5) || W, d: number[] = [], drops: number[] = [];
    cv.width = cv.height = n; W2 = n; screenOf(cv); AA = 2; reset(); first(); show();
    await new Promise<void>(res => {
      const t0 = performance.now(); let prev = t0, slow = 16, shown = 0;
      const loop = () => {
        const now = performance.now(), T = (now - t0) / 1000;
        d.push(now - prev); slow = 0.95 * slow + 0.05 * (now - prev); prev = now;
        if (slow > 24 && AA > 1) { AA >>= 1; slow = 16; drops.push(T); }
        //#site if (location.hash.endsWith("wave")) { dr[0] = 0.9 * Math.sin(T * 1.7); dr[1] = 0.25 * Math.sin(T * 1.1) - 0.1; } // #run=480wave: a drag that never stops, for the frame times
        const k0 = tickNow(); advance(Math.min(TICKS, Math.floor(T * 60)));
        if (tickNow() > k0) { show(); shown++; }
        T < 90 ? requestAnimationFrame(loop) : res();
      };
      loop();
    });
    const v = d.slice(30).sort((a, b) => a - b), q = (p: number) => Math.round(v[Math.floor(p * (v.length - 1))] * 100) / 100;
    await post("/perf", JSON.stringify({ size: n, frames: d.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), over16_7: v.filter(x => x > 16.7).length, over20: v.filter(x => x > 20).length, over33: v.filter(x => x > 33.4).length, aaDrops: drops }));
    document.title = "run done";
  })();
  addEventListener("error", e => post("/error", String(e.error?.stack || e.message)));
  addEventListener("unhandledrejection", e => post("/error", String(e.reason?.stack || e.reason)));
}
