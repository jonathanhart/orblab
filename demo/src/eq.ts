// Track 01's equations on screen: the site build only (main.ts imports this under a //#site mark, so the 16K release does not contain it).
// demo/EQUATIONS.md derives every line below from the code; this file only draws them.
//
// Each line is typeset once with Canvas2D into one row of a small texture (unit 5) and uploaded only when its text changes (the live values: once a
// beat at most; the rest once at load). A frame costs one uniform array (the nine row opacities); hex.glsl composites the texture in the existing pass.
import { S, notes, liveStep, liveDeg, liveKeys } from "./sim";

const ROWS = 9, RW = 960, RH = 32, SIZE = 25, MAXW = 930; // texture pixels: two per screen pixel at 480, so a 2x2 average is exact when it is minified
const SC = [0, 2, 3, 5, 7, 8, 10], FAM = '"Times New Roman", Georgia, serif';
const T16 = 60 / 4; // seconds per 16th = T16 / tempo
const BAR = 16 * T16 / 130; // seconds per bar at the score's 130 bpm
const T0 = T16 / 130; // the first step fires one 16th in: the beads, the bass and the first chord sound then; the kick comes in at bar 5
const grp = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, " ");
// [when it first sounds (s), the equation (_x subscript, ^x superscript), a live value that ticks]
const LINES: [number, string, ((step: number) => string)?][] = [
  [T0, "n = round(48000 (j+1) T_{16}),   T_{16} = 3/26 s", s => `j = ${s - 1}   n = ${grp(Math.round(48000 * s * T16 / S.tempo))}`],
  [T0, "k = 7⌊c/3⌋ + max{ d : s_d ≤ 4(c − 3⌊c/3⌋) },    s = 0 2 3 5 7 8 10"],
  [T0, "n = n_0 + 12⌊k/7⌋ + s_{k mod 7},    n_0 = 36 · 60 · 48  (x · y · z)", () => { for (let i = notes.length; i--;) if (notes[i][1] < 3) return `last ${"xyz"[notes[i][1]]}  n = ${notes[i][2]}`; return ""; }],
  [T0 + BAR, "h(c) = Σ_{i<4} A_i sin( k_i c·(cos a_i, sin a_i) + w_i t + 1.7i ) + swells + ring"],
  [T0 + BAR, "a_i = H(t) + 1.73i + 0.6 sin( (0.05+0.03i) t + 2.1i ),    A_i = 0.34/(1+0.45i)"],
  [T0 + BAR, "bass, each bar:  d = k(x_{orb}) mod 7,   n = 36 + s_d,   H → 2πd/7", () => `d = ${liveDeg()}   n = ${36 + SC[liveDeg()]}`],
  [T0 + 2 * BAR, "chord:  deg_i = d + 2(i+1),   2 = round(7/3);   voice i in at W_i(pivot) > 0.3, out below 0.1"],
  [T0 + 2 * BAR, "n_i = 48 + s_{deg_i mod 7} + 12⌊deg_i/7⌋", () => liveKeys().join(" · ")],
  [T0 + 4 * BAR, "kick, bar 5 on:   f = 48 + 102 e^{−t/0.03} Hz,   y = tanh(1.6 sin 2πφ) e^{−t/0.18}"],
];

const cv = document.createElement("canvas"); cv.width = RW; cv.height = RH;
const c2 = cv.getContext("2d")!;
type Run = [string, number, number, boolean]; // text, size, baseline shift, italic
/** Split a line into runs: words (2+ letters) upright, single Latin or Greek letters italic, _x and ^x small and shifted. */
function runs(s: string, size = SIZE, dy = 0, out: Run[] = []) {
  for (const m of s.matchAll(/([A-Za-z]{2,})|([A-Za-zα-ωπ])|([_^])(\{[^}]*\}|.)|([^])/gsu)) {
    if (m[3]) runs(m[4].replace(/^\{|\}$/g, ""), size * 0.68, dy + (m[3] == "_" ? 0.2 : -0.36) * size, out);
    else out.push([m[0], size, dy, !!m[2]]);
  }
  return out;
}
/** Lay a line out from x on baseline y at scale k (drawing it, or just measuring); returns where it ends. */
function lay(s: string, x: number, y: number, k: number, draw: boolean) {
  for (const [t, sz, dy, it] of runs(s)) {
    c2.font = `${it ? "italic " : ""}${sz * k}px ${FAM}`;
    if (draw) c2.fillText(t, x, y + dy * k);
    x += c2.measureText(t).width;
  }
  return x;
}
const loc: { e?: WebGLUniformLocation | null } = {};
const rowTx: string[] = Array(ROWS).fill("");
let lastBeat = -1;
const A = new Float32Array(ROWS);

/** Typeset one row and upload it (nothing if its text is what the texture already holds). */
function put(gl: WebGLRenderingContext, row: number, eq: string, live: string) {
  const text = eq + "\u0000" + live;
  if (rowTx[row] == text) return;
  rowTx[row] = text;
  c2.clearRect(0, 0, RW, RH); c2.textBaseline = "alphabetic";
  const gap = live ? 30 : 0, w = lay(eq, 0, 0, 1, false) + gap + (live ? lay(live, 0, 0, 1, false) : 0), k = Math.min(1, MAXW / w); // a line that would run off the picture shrinks to fit
  // a dark glass behind the line that fades out to the right, so the equation reads over the bright field
  const g = c2.createLinearGradient(0, 0, w * k + 90, 0);
  g.addColorStop(0, "rgba(10,5,2,0.62)"); g.addColorStop(0.7, "rgba(10,5,2,0.4)"); g.addColorStop(1, "rgba(10,5,2,0)");
  c2.fillStyle = g; c2.fillRect(0, 0, RW, RH);
  for (const pass of [0, 1]) {
    c2.shadowColor = pass ? "transparent" : "rgb(8,4,2)"; c2.shadowBlur = pass ? 0 : 6;
    c2.fillStyle = "rgb(255,214,150)"; const x = lay(eq, 10, 22, k, true);
    c2.fillStyle = "rgb(255,242,214)"; if (live) lay(live, x + gap * k, 22, k, true);
  }
  gl.activeTexture(gl.TEXTURE5);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row * RH, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
}

/** Once, with the field program in use: the texture on unit 5, every line drawn. */
export function eqInit(gl: WebGLRenderingContext, prog: WebGLProgram) {
  gl.activeTexture(gl.TEXTURE5);
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, RW, RH * ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.uniform1i(gl.getUniformLocation(prog, "uEq"), 5);
  loc.e = gl.getUniformLocation(prog, "uE");
  LINES.forEach(([, eq, live], i) => put(gl, i, eq, live ? live(1) : ""));
}

/** Every frame (field program in use): the row opacities; and, when the beat has turned, the lines whose live value changed. t: piece time in seconds. */
export function eqUp(gl: WebGLRenderingContext, t: number) {
  const step = liveStep(), beat = step >> 2;
  if (beat != lastBeat) { lastBeat = beat; LINES.forEach(([, eq, live], i) => live && put(gl, i, eq, live(step))); }
  LINES.forEach(([t0], i) => {
    const a = t - t0, k = Math.min(1, Math.max(0, a / 2.5));
    A[i] = a < 0 ? 0 : 0.9 * k * k * (3 - 2 * k) * (0.7 + 0.3 * Math.exp(-a / 5)); // fades in over 2.5 s, then settles back a little
  });
  gl.uniform1fv(loc.e!, A);
}
