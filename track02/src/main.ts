// Track 02: setup > loading (zeros, then the sum, then the sound) > title card > the piece > credits > DOS.
// The picture is two GPU passes per frame and nothing else: a small float texture of zeta(s) over the window ahead of the camera (field.glsl),
// then the landscape (view.glsl). The JS per frame sets a dozen uniforms from precomputed arrays; it allocates nothing.
import { zeros, theta } from "./zeta";
import { buildPath, R30, PIT } from "./cam";
//#site import { makeLive, AUTO_AFTER, AUTO_FADE } from "./live";
//#site import { rareZeros, type Rare } from "./rare";
//#site import { zeta } from "./zeta";
import { plan, synth, camT, gate, SR, ST, DUR, NS, SEC, EQB, MODES, LAYOUT, GAMMA_MAX, type Plan } from "./music";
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
const ZW = 512, ZH = 512;
const zt = gl.createTexture(), fbo = gl.createFramebuffer();
gl.bindTexture(gl.TEXTURE_2D, zt);
for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ZW, ZH, 0, gl.RGBA, gl.FLOAT, null);
gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, zt, 0);
const loc = (pr: WebGLProgram, n: string) => gl.getUniformLocation(pr, n);
const fC = loc(field, "uC"), fS = loc(field, "uS"), vR = loc(view, "uRes"), vA = loc(view, "uA"), vH = loc(view, "uH"), vJ = loc(view, "uJ"), vQ = loc(view, "uQ"), vM = loc(view, "uM"), vY = loc(view, "uY"), vX = loc(view, "uX"), vL = loc(view, "uL"), vK = loc(view, "uK"), vCr = loc(view, "uR"), vP = loc(view, "uP"), vD = loc(view, "uD"), vW = loc(view, "uW"), vN = loc(view, "uN"), vTg = loc(view, "uTg");
gl.useProgram(view); gl.uniform1i(loc(view, "uZ"), 0); gl.uniform1i(loc(view, "uE"), 1); gl.uniform1i(loc(view, "uF"), 2); gl.uniform1i(loc(view, "uG"), 3); gl.uniform1i(loc(view, "uI"), 4);
gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
// ---------- the equations: text drawn with Canvas2D into two small canvases, uploaded only when the line changes (never per frame) ----------
const text2d = (w: number, hh: number, unit: number) => {
  const c = document.createElement("canvas"); c.width = w; c.height = hh;
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.textBaseline = "alphabetic";
  gl.activeTexture(gl.TEXTURE0);
  return (lines: [string, number, number, number][], al = -1, fit = false, minW = 0) => { // [text, x, baseline y, size]; x^{sup} and x_{sub} are laid out here; al: -1 left, 1 right, 0 centred; fit: crop to the text
    x.clearRect(0, 0, w, hh);
    const rows = lines.map(([s, px, py, z]) => {
      const parts = s.split(/([\^_]\{[^}]*\})/).map(g => { const u = g[1] == "{"; return [u ? g.slice(2, -1) : g, u ? z * .62 : z, u ? (g[0] == "^" ? -.4 : .22) * z : 0] as const; });
      let wd = 0; for (const [q, sz] of parts) { x.font = sz + "px Times,serif"; wd += x.measureText(q).width; }
      return { parts, px, py, z, wd };
    });
    const PAD = 22, cw = fit ? Math.min(w, Math.max(minW, Math.ceil(Math.max(...rows.map(q => q.wd)) + 2 * PAD))) : w;
    let y0 = hh, y1 = 0;
    for (let { parts, px, py, z, wd } of rows) {
      const p0 = fit ? PAD : px; px = al > 0 ? cw - p0 - wd : al == 0 ? (cw - wd) / 2 : p0;
      for (const [q, sz, dy] of parts) { x.font = sz + "px Times,serif"; x.fillText(q, px, py + dy); px += x.measureText(q).width; }
      y0 = Math.min(y0, py - z * .9 - 10); y1 = Math.max(y1, py + z * .32 + 10);
    }
    gl.activeTexture(gl.TEXTURE0 + unit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.activeTexture(gl.TEXTURE0);
    return [cw, Math.max(0, y0 | 0), Math.min(hh, Math.ceil(y1))];
  };
};
const eqs = text2d(1024, 256, 1), tick = text2d(512, 128, 2), tagA = text2d(256, 32, 3), tagB = text2d(256, 32, 4);
/** The ticker: where the camera floats in the complex plane (s = sigma + it), the newest zero, and S(t) with the heading it makes. */
const rho = (al: number, sg: number, tt: number, S: number, roll: number, k: number, g: number) => tick([[`you are here s = ${sg.toFixed(2)} + ${tt.toFixed(1)}i`, 8, 34, 30], [`ρ_{${k}} = ½ + ${g.toFixed(6)}i`, 8, 72, 30], [`S = ${S.toFixed(3)}   roll ${roll.toFixed(0)}°`, 8, 110, 30]], al);
// The equations, one per cue bar in EQB (music.ts): each appears when its idea is heard. [text, x, baseline y, size]
type Ln = [string, number, number, number];
const EQ: [number, Ln[]][] = ([
  [["ζ(s) = Σ n^{−s}", 0, 150, 110]],
  [["ζ(s) = Σ n^{−s}", 0, 100, 90], ["= Π (1 − p^{−s})^{−1}", 0, 215, 90]],
  [["Re(s) = ½", 0, 100, 100], ["ρ = ½ + iγ,  ζ(ρ) = 0", 0, 215, 90]],
  [["ψ(x) = x − Σ x^{ρ}/ρ − log 2π − ½ log(1 − x^{−2})", 0, 100, 54], ["−Σ cos(γ ln x)  →  spikes at x = p^{k}", 0, 205, 70]],
  [["−Σ cos(γ ln x) ≈ Λ(x)/√x", 0, 110, 90], ["Λ(p^{k}) = ln p", 0, 225, 80]],
  [["N(t) = θ(t)/π + 1 + S(t)", 0, 110, 78], ["heading ∝ S(t) = (1/π) arg ζ(½ + it)", 0, 225, 48]],
  [["x = 2 + 4·bar + step", 0, 110, 90], ["a hit where −Σ cos(γ ln x) > ½", 0, 225, 80]],
  [["Z(t) = e^{iθ(t)} ζ(½ + it)", 0, 110, 90], ["Z(γ) = 0", 0, 225, 90]],
  [["1 − (sin πu / πu)²", 0, 110, 90], ["zeros repel, like heavy nuclei (Montgomery, Dyson 1973)", 0, 225, 56]],
  [["ζ(s) = 2^{s} π^{s−1} sin(πs/2) Γ(1−s) ζ(1−s)", 0, 110, 58], ["Re(s) = ½ is its own mirror", 0, 225, 58]],
  [["ζ(½ + iγ) = 0", 0, 150, 110]],
  [["ρ = ½ + iλ, H = H† ⇒ Re(ρ) = ½", 0, 110, 70], ["zeros = eigenvalues of ? (Hilbert–Pólya): still missing", 0, 225, 54]],
  [["ζ(s) = Σ n^{−s}", 0, 150, 110]],
] as Ln[][]).map((l, i) => [EQB[i], l]);
// The look, by bar (MODES in music.ts): each cut flickers between the old look and the new for 0.4 s and spikes the tearing and colour split, and lands on a bar line.
let ci = -1, mi = 0, li = -1, tkT = 0, ei = -1, tk = 0;
const eqC: number[][] = []; // each equation state's crop [width px, top, bottom]
const LT = LAYOUT.map(l => l[0] * 16 * ST), B16 = 16 * ST;
let si = -1, tagN = 0; const tagEv = [-1, -1], UN = new Float32Array(32), UT = new Float32Array(8); // the snap events: the newest one passed, the tags' events, the shaders' arrays
// Every state of the equation panel (each cue, each hop) is drawn and uploaded once, while loading, into its own texture; during the piece a hop only binds the next one.
const EV = [...new Set([...EQ.map(e => e[0]), ...LAYOUT.map(l => l[0])])].sort((a, b) => a - b), eqT: WebGLTexture[] = [];

// ---------- the piece's data, built at load ----------
let P: Plan, CP: Float32Array, NP = 0, SN: number[][] = [], hd: Float32Array, hT: Float32Array, hV: Float32Array, hN: Float32Array, hi = 0, ji = 0;
function prepareEq() {
  for (const b of EV) {
    const t = gl.createTexture()!; eqT.push(t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    let c = -1, l = 0; EQ.forEach((e, i) => { if (e[0] <= b) c = i; }); LAYOUT.forEach((e, i) => { if (e[0] <= b) l = i; });
    eqC.push(eqs(c < 0 ? [] : EQ[c][1], LAYOUT[l][1], true));
  }
  gl.activeTexture(gl.TEXTURE0);
}
/** The load work as a generator that yields its progress (0..1), so the loading bar moves honestly and the page stays alive between the pieces: the equation textures, the zeros by height
 *  (in slices of 200), the plan (the explicit formula's hits), the rare zeros, the camera's flight, the arrays. */
function* prepareG(): Generator<number> {
  if (!eqT.length) prepareEq();
  yield .02;
  const zs: number[] = [], SL = 200, n = Math.ceil((GAMMA_MAX - 10) / SL);
  for (let s = 0; s < n; s++) { const a = 10 + s * SL, b = Math.min(GAMMA_MAX, a + SL); zs.push(...zeros(b, .1, a).filter(g => g > a && g <= b)); yield .02 + .6 * (s + 1) / n; }
  P = plan(zs);
  yield .66;
  //#site RZ = rareZeros(P.G); P.rg = RZ.t;
  yield .72;
  // the camera's flight and the zero snaps, worked out once (cam.ts)
  { const f = buildPath(P); CP = f.CP; NP = f.n; SN = f.EV; }
  //#site lvf = makeLive(P);
  yield .95;
  hT = Float32Array.from(P.hits, x => x.s * ST); hV = Float32Array.from(P.hits, x => Math.min(1, x.a * 1.4) * gate(x.s / 16)); hN = Float32Array.from(P.hits, x => x.n);
  //#site buildAtlas();
}
const prepare = () => { const g = prepareG(); while (!g.next().done); };
// Palette cuts: every changeup (MODES, EQB), the first zero joins, and every 4-8 bars between; each cut picks a hue rotation and a family that differs from the last one's.
let PC: number[] = [], PV: number[] = [], pk = 0, gG = .3, gT = 0, spinA = 0, rotB = 0, rotA = 0;
const jh = (n: number) => Math.abs(Math.sin(n * 12.9898 + 4.1)) % 1;
function buildPal() {
  const raw: number[] = [...MODES.map(q => q[0] * B16), ...EQB.map(b => b * B16), ...P.join.slice(0, 14).filter(t => t < 32 * B16)];
  // between the changeups: every 1-2 bars in the groove and the climax, 2-3 in the break, 4 in the drone and the dissolve
  for (let b = 4, i = 0; b < DUR / B16; i++) { b += b < 32 || b >= SEC.outro ? 4 : b < SEC.groove ? 3 : b >= SEC.brk && b < SEC.climax ? 2 + (jh(i) > .5 ? 1 : 0) : 1 + (jh(i) > .5 ? 1 : 0); raw.push(b * B16); }
  raw.sort((a, b) => a - b); PC = []; for (const t of raw) if (t > 0 && (!PC.length || t - PC[PC.length - 1] > .7)) PC.push(t);
  let pf = 0; PV = []; PC.forEach((_, i) => { let f = [2, 0, 2, 1, 2, 3][Math.floor(jh(i * 3 + 1) * 6)]; if (f == pf) f = [2, 0, 2, 1, 2, 3][(Math.floor(jh(i * 3 + 1) * 6) + 1) % 6]; pf = f; PV.push(jh(i * 5 + 2) + (jh(i * 7 + 3) > .7 ? 1 : 0), f); }); // (a hue above 1 marks a cut that sweeps through a full turn of hue in half a second)
}
/** Draw the frame for audio time T (seconds). */
function draw(T: number, n: number, fade = 1) {
  while (hi + 1 < hT.length && hT[hi + 1] <= T) hi++;
  while (ji < P.join.length && P.join[ji] <= T) ji++;
  const tc = camT(P, T), bar = T / B16, beat = 4 * ST;
  const hage = T >= hT[hi] ? T - hT[hi] : 99, jage = ji ? T - P.join[ji - 1] : 99;
  // the equation panel hops side and row at every changeup (LAYOUT), the ticker takes the opposite corner
  const li0 = li;
  while (ci + 1 < EQ.length && EQ[ci + 1][0] * B16 <= T) ci++;
  while (li + 1 < LAYOUT.length && LT[li + 1] <= T) li++;
  const [lb, sd, row] = LAYOUT[Math.max(li, 0)], tl = li < 0 ? 0 : LT[li];
  let ee = ei; while (ee + 1 < EV.length && EV[ee + 1] * B16 <= T) ee++;
  if (ee != ei) { ei = ee; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, eqT[ei]); gl.activeTexture(gl.TEXTURE0); }
  if (li != li0) tkT = T + .1; // (the ticker's upload waits a few frames after the panel's: no frame does both)
  // ---- THE CAMERA IS A FREE BODY (cam.ts): position and frame read back from the flight worked out at load; no horizon, no up. It tumbles about all three of its axes, flying wherever it faces.
  const qi = Math.min(NP - 2, T * R30), j9 = (qi | 0) * 9, fr = qi % 1, cl = (o: number) => /*slv[15] ? lv[o] : */CP[j9 + o] + (CP[j9 + 9 + o] - CP[j9 + o]) * fr;
  const cX = cl(0), cY = cl(1), ct = cl(2); let fx = cl(3), fy = cl(4), fz = cl(5), ux = cl(6), uy = cl(7), uz = cl(8);
  { const l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l; const k = ux * fx + uy * fy + uz * fz; ux -= k * fx; uy -= k * fy; uz -= k * fz; const q = Math.hypot(ux, uy, uz); ux /= q; uy /= q; uz /= q; }
  const rx = uy * fz - uz * fy, ry = uz * fx - ux * fz, rz = ux * fy - uy * fx;
  // the snaps: each new zero (rate-limited) and each close pass over a pit; the last 8 feed the shader's rings, the last 2 get a tag pinned to the pit (at the screen's edge, pointing toward it, if it is off screen)
  while (si + 1 < SN.length && SN[si + 1][0] <= T) { si++; if (T - SN[si][0] < .3) { const e = SN[si], sl = tagN++ & 1; tagEv[sl] = si; (sl ? tagB : tagA)([[`ρ_{${e[2]}} = ½ + ${e[1].toFixed(4)}i`, 8, 24, 21]], -1); } }
  for (let q = 0; q < 8; q++) { const e = si - q >= 0 ? SN[si - q] : null, ag = e ? T - e[0] : 9; UN[q * 4] = e ? e[1] - ct : 0; UN[q * 4 + 1] = ag < 2.5 ? ag : -1; UN[q * 4 + 2] = e ? e[3] : 0; }
  for (let s = 0; s < 2; s++) {
    const e = tagEv[s] >= 0 ? SN[tagEv[s]] : null, ag = e ? T - e[0] : 9; UT[s * 4 + 2] = -1;
    if (e && ag >= 0 && ag < 1.7) {
      const dx = -cX, dy = PIT + .35 - cY, dz = e[1] - ct, xx = dx * rx + dy * ry + dz * rz, yy = dx * ux + dy * uy + dz * uz, zz = dx * fx + dy * fy + dz * fz;
      let sx = zz > .05 ? 1.15 * xx / zz : xx * 99, sy = zz > .05 ? 1.15 * yy / zz : yy * 99;
      const mm = Math.max(Math.abs(sx) / .3, Math.abs(sy) / .34, 1); sx /= mm; sy /= mm; // off screen: held at the edge, in its direction
      UT[s * 4] = .5 + sx; UT[s * 4 + 1] = .5 + sy; UT[s * 4 + 2] = ag; UT[s * 4 + 3] = e[3];
    }
  }
  if (!tk || T > tkT + .25) { tkT = T; tk = 1; let nzc = 0; for (let a = 0, b = P.G.length; a < b;) { const mid = (a + b) >> 1; if (P.G[mid] <= ct) a = mid + 1; else b = mid; nzc = a; }
    const k = Math.max(1, ji); rho(sd > 0 ? -1 : 1, .5 + cX + .5 - .5, ct, ct < 10 ? 0 : nzc - theta(ct) / Math.PI - 1, Math.atan2(ry, uy) * 57.3, k, P.G[k - 1]); if (DEBUG) { const er = gl.getError(); if (er) throw new Error("GL error " + er); } }
  const qa = T - Math.max(tl, ci < 0 ? 0 : EQ[ci][0] * B16);
  const Kc = P.kf[Math.min(NS * 4, T / ST * 4 | 0)];
  while (mi + 1 < MODES.length && MODES[mi + 1][0] * B16 <= T) mi++;
  const ma = T - MODES[mi][0] * B16, look = ma < .4 && (ma * 18 | 0) & 1 ? MODES[Math.max(0, mi - 1)][1] : MODES[mi][1];
  const kick = bar >= 36 && bar < SEC.outro && !(bar >= SEC.brk && bar < SEC.climax - 4);
  // the dance: groove by section (gentle drone, full in the groove and climax, settling in the dissolve), eased; kick envelope; the low zeros' waves; spin and rotation that hits drive
  if (!PC.length) buildPal();
  while (pk > 0 && PC[pk - 1] > T) pk--; while (pk < PC.length && PC[pk] <= T) pk++;
  const pa = pk ? T - PC[pk - 1] : 99, pi = pk && pa < .3 && ((pa * 18 | 0) & 1) ? pk - 1 : pk, hr = pi ? PV[2 * pi - 2] % 1 + (PV[2 * pi - 2] >= 1 ? Math.min(1, pa * 2) : 0) : 0, fam = pi ? PV[2 * pi - 1] : 0, cuw = pa;
  const gTar = bar < 32 ? .3 : bar < 80 ? .6 : bar < SEC.brk ? 1 : bar < SEC.climax ? .55 : bar < SEC.outro ? 1 : .3, ddt = T - gT >= 0 && T - gT < .2 ? T - gT : 0; gT = T;
  gG += (gTar - gG) * Math.min(1, ddt * 1.5); if (ddt == 0 && T < 1) gG = gTar;
  const kk = kick ? Math.exp(-(T % beat) / .14) : 0, he = (hV[hi] || 0) * Math.exp(-hage / .25), zq = Math.min(1, Kc / 2);
  spinA += ddt * (2.5 + 3 * gG + 14 * he); rotB += ddt * (.35 + .7 * gG + he * 7); rotA -= ddt * (.25 + .5 * gG + he * 5);
  const w1 = zq * Math.sin(T * 14.1347 * .25), w2 = zq * Math.sin(T * 21.022 * .25 + 1.3), nud = .004 * gG * kk;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, ZW, ZH); gl.useProgram(field);
  gl.uniform3f(fC, ct, Math.ceil((Math.abs(ct) + 14) / 4) + 14, cX + .5); gl.uniform2f(fS, ZW, ZH); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, n, /*sH2 || */n); gl.useProgram(view);
  gl.uniform2f(vR, n, /*sH2 || */n);
  gl.uniform4f(vA, T, tc, fade, kick ? T % beat : -1);
  gl.uniform4f(vH, hage, hV[hi] || 0, hN[hi] || 0, Math.max(mi ? .9 * Math.exp(-ma / .25) : 0, li > 0 ? .9 * Math.exp(-(T - tl) / .25) : 0, bar >= SEC.outro ? .5 : bar >= SEC.climax || bar >= SEC.brk && bar < SEC.climax - 4 ? .25 : 0)); gl.uniform4f(vM, look, hr, fam, 0);
  gl.uniform4f(vY, w1, w2, gG, spinA); gl.uniform4f(vX, kk, rotA, cuw, rotB);
  { // the panel's size is the text's: crop [cw, y0, y1] px of its 1024x256 canvas, scaled so the type is half what it was (the centred one 60%); the ticker opposite
    const [cw, y0, y1] = eqC[Math.max(ei, 0)] || [1024, 0, 256], sc = (sd ? .37 : .59) / 1024, w = cw * sc, hh = (y1 - y0) * sc, tw2 = .3, th = .075;
    gl.uniform4f(vL, /*sedge(*/sd < 0 ? .03 : sd ? .97 - w : (1 - w) / 2/*s, w, AX)*/, /*sedge(*/(row == 1 ? .965 - hh : row ? .5 - hh / 2 : .035) + nud/*s, hh, AY, 1)*/, w, hh); gl.uniform4f(vCr, cw / 1024, 1 - y1 / 256, 1 - y0 / 256, 0);
    gl.uniform4f(vK, /*sedge(*/sd > 0 ? .03 : .97 - tw2/*s, tw2, AX)*/, /*sedge(*/row == 1 ? .035 : .965 - th/*s, th, AY, 1)*/, tw2, th);
  }
  gl.uniform4f(vP, cX, cY, 0, 0); gl.uniform3f(vD, fx, fy, fz); gl.uniform3f(vW, ux, uy, uz); gl.uniform4fv(vN, UN); gl.uniform4fv(vTg, UT);
  //#site cYv = cY; siteFx(T, cX, ct, fx, fy, fz, ux, uy, uz, rx, ry, rz);
  gl.uniform4f(vQ, qa, ji ? jage : 99, Kc < 8 ? Math.max(1, Math.floor(Kc)) : 0, Math.min(1, Math.max(0, (bar - SEC.climax + .5) * .5)) * Math.min(1, Math.max(0, (SEC.outro + .5 - bar) * .5)));
  gl.uniform4f(vJ, jage, 0, Kc * .011, Math.min(1, Kc / 8) * Math.min(1, Math.max(0, 1 - (bar - SEC.outro) / 9))); // (the palette follows the zero count the music uses: hues join one per zero, drain as they leave)
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
let size = 1080;
//#site let H2 = 0, AX = 1, AY = 1; // site: the picture takes the screen's shape (0: square) with the square's pixel count; AX, AY: the screen in units of its short side
//#site const fit = () => { const a = Math.sqrt(Math.min(2.4, Math.max(innerWidth / innerHeight, 1 / 2.4))), b = size; cv.width = size = Math.round(b * a); cv.height = H2 = Math.round(b / a); const m = Math.min(size, H2); AX = size / m; AY = H2 / m; };
//#site const edge = (x: number, w: number, A: number, top = 0) => { const c = x + w / 2 - .5; return Math.abs(c) < .1 ? x : x + Math.sign(c) * (A - 1) / 2 - (top && c > 0 ? 40 / Math.min(innerWidth, innerHeight) : 0); }; // a panel pinned to an edge of the square moves out to the screen's edge (a top one clear of the music button)
const reset = () => { hi = ji = mi = tkT = tk = tagN = 0; ci = li = ei = si = -1; tagEv[0] = tagEv[1] = -1; };

// ---------- the show ----------
const pause = () => new Promise<void>(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const screenOf = (c: HTMLCanvasElement) => { cv.hidden = c != cv; k.hidden = c != k; document.body.style.cursor = c == cv ? "none" : "";/*s if (c == cv) document.body.style.cursor = "grab"; onPic = +(c == cv); lv[15] = 0;*/ };
const quit = () => { console.log("T2QUIT"); if (/^http/.test(location.protocol)) fetch("/quit").catch(() => {}); };
let buf: AudioBuffer | undefined, ctx: AudioContext, esc = false, out: GainNode;
const unlock = () => { if (!ctx) { ctx = new AudioContext({ sampleRate: SR }); out = ctx.createGain(); out.connect(ctx.destination); } if (ctx.state != "running") ctx.resume(); };
for (const ev of ["pointerdown", "touchend", "keydown", "click"]) addEventListener(ev, unlock, { capture: true, passive: true });
{ const b = document.createElement("button"); let on = true; b.textContent = "♪ on";
  b.style.cssText = "position:fixed;top:8px;right:8px;z-index:99;font:13px/1.35 Menlo,Consolas,monospace;padding:3px 9px;background:rgba(0,0,0,.72);color:#5ff;border:1px solid #055;cursor:pointer";
  b.addEventListener("pointerdown", e => { e.stopPropagation(); unlock(); on = !on; out.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, .03); b.textContent = on ? "♪ on" : "♪ off"; });
  b.addEventListener("click", e => e.stopPropagation()); b.addEventListener("keydown", e => e.preventDefault()); addEventListener("load", () => document.body.appendChild(b)); }

async function compose() {
  const ui = loading(), beat = async (ms: number) => { await sleep(ms); return !esc; };
  ui.line("initializing..."); if (!await beat(1500)) return false;
  ui.line(`sound: ${SR} Hz stereo, software mixing`); if (!await beat(1200)) return false;
  const t0 = performance.now(), fz = ui.line("finding the zeros of zeta..."), pg = prepareG();
  for (let q; !(q = pg.next()).done;) { ui.bar(fz, q.value); if (DEBUG) ((window as any).__bar ||= []).push(["z", +q.value.toFixed(3), Math.round(performance.now())]); await pause(); if (esc) return false; }
  ui.bar(fz, 1); ui.line(`${P.G.length} zeros found, ${P.hits.length} hits summed`, 7); await pause();
  const r = ui.line("rendering..."), g = synth(P);
  let o; while (!(o = g.next()).done) { ui.bar(r, o.value); if (DEBUG) ((window as any).__bar ||= []).push(["s", +o.value.toFixed(3), Math.round(performance.now())]); await pause(); if (esc) return false; }
  ui.bar(r, 1);
  const [l, rt] = o.value; buf = ctx.createBuffer(2, l.length, SR); buf.copyToChannel(l, 0); buf.copyToChannel(rt, 1);
  ui.line("ready.", 10); if (!await beat(1800)) return false;
  console.log(`composed ${P.hits.length} hits in ${Math.round(performance.now() - t0)} ms`);
  return true;
}

let rst = false;
function piece() {
  screenOf(cv);/*s lv[15] = 0; lv[21] = 1;*/
  cv.width = cv.height = size = opts.hi ? 540 : 1080;
  //#site fit(); const s0 = opts.hi ? 540 : 1080; onresize = () => { size = s0; fit(); };
  reset(); draw(0, size);
  const src = ctx.createBufferSource(), t0 = ctx.currentTime + 0.2;
  src.buffer = buf!; if (opts.snd < 2) src.connect(out);
  src.start(t0);
  h.key = e => { if ("key" in e) { if (e.key == "Enter") rst = true; else/*s if (e.key != "g" && e.key != " ")*/ esc = true; } }; esc = false; rst = false;
  return new Promise<boolean>(res => {
    let n = 0;
    const loop = () => {
      const T = ctx.currentTime - t0 - (ctx.outputLatency || 0);
      if (esc) { esc = false; src.stop(); return res(false); }
      if (DEBUG) (window as any).__T = T;
      if (rst) { src.stop(); return res(true); } // Enter: from the beginning (main starts the piece again)
      //#site live(T);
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
      unlock();
      if (buf || await compose()) {
        await intro();
        if (!esc) { do ended = await piece(); while (ended && (opts.loop == 0 || rst)); }
        screenOf(k);
        if (!esc || ended) await credits();
      }
    }
    await dos(quit);
  }
}
//#site-begin
// (Site-only code: build.ts --site keeps it; the 16K release is built from this file with every `//#site-begin` .. `//#site-end` block, every `//#site <code>` line and every inline
// `/*s<code>*/` removed, which leaves exactly the text it had before the site code existed.)
{
  // ---------- synja.com only: fly it yourself. A drag (or the wheel) leaves the pre-computed flight: the camera is then integrated live (live.ts) from where it was, the drag turns its own
  // frame and it flies where it points. Let go and it keeps its orientation and direction; after about 12 s of no input the autopilot fades back in over about 8 s, carrying on from there. ----------
  // lv (live.ts): the camera's position and frame in the same layout as a row of the pre-computed path, then the autopilot's state; 15 is whether it is live, 16 the last input, 17 the pointer
  // holding the drag (-1 none), 18-19 its last position, 20 shift at the start (the drag then rolls), 21 the autopilot's level, 22 the last frame time. Pointer events with capture, so mouse and touch
  // are the same; touch-action:none on the canvas (build.ts). Nothing here allocates per frame.
  var lv = new Float64Array(23), onPic = 0, lvf: ReturnType<typeof makeLive>; lv[17] = -1;
  const touch = () => { // any input: leave the scripted flight (from where it is), and hand control to the hand at once
    if (!lv[15]) { const q = Math.min(NP - 2, lv[22] * R30), j = (q | 0) * 9, fr = q % 1; for (let o = 0; o < 9; o++) lv[o] = CP[j + o] + (CP[j + 9 + o] - CP[j + o]) * fr; lv[9] = lv[10] = lv[11] = lv[12] = lv[13] = 0; lv[14] = .02; lv[15] = 1; lvf.rot(lv, 0, 0, 0); }
    lv[16] = lv[22]; lv[9] = lv[10] = lv[11] = 0; lv[21] = 0;
  };
  var live = (T: number) => { // once a frame: the live flight, with the autopilot's level (0 while steering and for 12 s after, then up over 8 s)
    const dt = Math.min(.05, Math.max(0, T - lv[22])); lv[22] = T;
    if (!lv[15]) return;
    const held = lv[17] >= 0; if (held) lv[16] = T;
    const x = Math.min(1, Math.max(0, (T - lv[16] - AUTO_AFTER) / AUTO_FADE)), auto = held ? 0 : x * x * (3 - 2 * x);
    if (dive) lv[16] = T;
    lv[21] = auto; lvf.step(lv, T, dt, auto, held, dive > 0);
  };
  var wave = (T: number) => { // for #run=1080wave: a visitor who steers hard for the first 150 s, then leaves it to the autopilot
    if (T < 150) { touch(); lv[17] = 99; lvf.rot(lv, .004 * Math.cos(T * 1.3), .003 * Math.sin(T * .9), .002 * Math.sin(T * .7)); } else lv[17] = -1;
    live(T);
  };
  // ---------- the rare zeros and the celebration (site only) ----------
  // Per frame: the nearest zero to the camera's s = sigma + it, |zeta(s)| there (a direct sum: no allocation unless near a zero, then one small array per frame), the build-up as it
  // falls, and the celebration when it drops under 0.03 (once per approach; re-armed once it is above 0.4 again). A rare zero (rare.ts) within 3 of the camera gets a shimmer, a held tag
  // and a soft chime (once per approach). Both sounds are made when they happen (the camera can be steered anywhere) and played over the music.
  var cYv = 0, RZ: Rare, zlab = text2d(256, 32, 5), rtag = text2d(384, 64, 6), celTex = gl.createTexture()!;
  const vB = loc(view, "uB"), vB2 = loc(view, "uB2"), vTr = loc(view, "uTr");
  zlab([], -1); rtag([], -1);
  gl.useProgram(view); gl.uniform1i(loc(view, "uZl"), 5); gl.uniform1i(loc(view, "uTx"), 6);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, celTex);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  // ---- numerals: the numbers the music's hits land on, drifting past in the open (an atlas of the distinct ones, drawn once at load; at most 12 on show)
  var NM = new Map<number, number>(), nmTex = gl.createTexture()!, spA = new Float64Array(96), spU = new Float32Array(48), spN = 0, spT = -9, lastHi = -1, spSeen = new Set<number>(); // the scrolling drum pattern hits each number in ~4 bars running: show each one once
  const vSp = loc(view, "uSp"), vAt = loc(view, "uAt");
  var buildAtlas = () => {
    [...new Set(hN)].sort((a, b) => a - b).forEach((n, i) => NM.set(n, i));
    const rows = Math.ceil(NM.size / 16), cvs = document.createElement("canvas"); cvs.width = 1024; cvs.height = 24 * rows;
    const x = cvs.getContext("2d")!; x.fillStyle = "#fff"; x.font = "19px Times,serif"; x.textBaseline = "alphabetic";
    NM.forEach((i, n) => x.fillText(String(n), (i % 16) * 64 + 5, (i >> 4) * 24 + 18));
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, nmTex);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cvs); gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(view); gl.uniform1i(loc(view, "uNm"), 7); gl.uniform2f(vAt, 16, rows);
  };
  var cel = -9, celC = [1024, 0, 256], celOn = 0, armC = 1, armR = 1, rT = -9, rIdx = -1, zT = -9, zv = 1, lastT = 0, vid = 0;
  /** kind 1: the celebration, a bright arpeggio in A (the track's key) from the zero's number, ending in a swell; kind 0: a soft airy shimmer pitched from gamma. */
  var ding = (kind: number, k: number, g: number) => {
    if (!ctx || opts.snd > 1) return;
    const n = (kind ? 1.9 : 1.5) * SR | 0, b = ctx.createBuffer(2, n, SR), L = b.getChannelData(0), R = b.getChannelData(1), TAU = 2 * Math.PI;
    const hz = (s: number, base: number) => base * 2 ** (s / 12);
    if (kind) {
      const root = hz([0, 2, 5, 7][k & 3], 220), notes = [0, 4, 7, 11, 14, 16, 19, 23], chord = [0, 4, 7, 14];
      notes.forEach((s, i) => { const f = hz(s, root), t0 = i * .055 | 0; for (let q = (i * .055 * SR) | 0; q < n; q++) { const t = q / SR - i * .055; if (t > 1.1) break; const y = (Math.sin(TAU * f * t) + .35 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t * 6)) * Math.exp(-t * 4) * Math.min(1, t * 400) * .13, p = (i % 2 ? .35 : -.35); L[q] += y * (1 - p) * .7; R[q] += y * (1 + p) * .7; } void t0; });
      chord.forEach((s, i) => { const f = hz(s, root * 2); for (let q = (.45 * SR) | 0; q < n; q++) { const t = q / SR - .45, y = Math.sin(TAU * f * t + i) * Math.min(1, t * 6) * Math.exp(-t * 2.2) * .09; L[q] += y; R[q] += y; } });
    } else {
      const f = 1100 + (g * 37 % 1700); let x = 12345 + k;
      for (let q = 0; q < n; q++) { const t = q / SR, e = Math.min(1, t * 8) * Math.exp(-t * 2.6); x = (x * 1664525 + 1013904223) >>> 0; const w = (x / 2 ** 31 - 1) * .25;
        let y = 0; for (let h = 0; h < 5; h++) y += Math.sin(TAU * f * [1, 1.5, 2.01, 2.7, 3.5][h] * t + h * 1.7) * (1 - h * .15) * (.6 + .4 * Math.sin(TAU * (5 + h) * t));
        y = (y * .09 + w * .05) * e; L[q] = y * (1 + Math.sin(t * 4)) * .6; R[q] = y * (1 - Math.sin(t * 4)) * .6; }
    }
    for (let q = 0; q < n; q++) { L[q] = Math.tanh(L[q] * 1.5) * .7; R[q] = Math.tanh(R[q] * 1.5) * .7; }
    if (DEBUG && vid) { const f = new Float32Array(2 * n); f.set(L); f.set(R, n); for (let q = 0; q < 2 * n; q++) f[q] *= kind ? .8 : .5; fetch(`http://127.0.0.1:4322/ding?t=${lastT}`, { method: "POST", body: f }); return; } // (#video: the sound goes to tools/video.ts, at its time in the piece)
    const s = ctx.createBufferSource(), gn = ctx.createGain(); gn.gain.value = kind ? .8 : .5; s.buffer = b; s.connect(gn); gn.connect(out); s.start();
  };
  var siteFx = (T: number, X: number, ct: number, fx: number, fy: number, fz: number, ux: number, uy: number, uz: number, rx: number, ry: number, rz: number) => {
    if (T < lastT - .5) { cel = rT = zT = -9; armC = armR = 1; rIdx = -1; celOn = 0; lastHi = -1; spA.fill(0); spU.fill(0); }
    lastT = T;
    const G = P.G; let a = 0, b = G.length; while (a < b) { const m = (a + b) >> 1; if (G[m] <= ct) a = m + 1; else b = m; }
    const j = a > 0 && (a >= G.length || ct - G[a - 1] < G[a] - ct) ? a - 1 : Math.min(a, G.length - 1), gz = G[j], d = Math.hypot(X, ct - gz), near = d < 1.5;
    if (near || T - zT > .25) { const z = zeta(X + .5, ct); zv = Math.hypot(z[0], z[1]); }
    if (T - zT > (near ? .1 : .25)) { zT = T; zlab([[`|ζ(s)| = ${zv < .1 ? zv.toFixed(4) : zv.toFixed(3)}`, 8, 24, 21]], -1); }
    // the celebration
    if (armC && near && zv < .03) {
      armC = 0; cel = T; ding(1, j + 1, gz);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, celTex); const zs = `|ζ| = ${zv.toFixed(4)}`, [bw, b0, b1] = eqs([["ζ(s) ≈ 0", 0, 150, 110], [zs, 0, 225, 80]], 0, true); eqs([["ζ(s) ≈ 0", 0, 132, 72], [zs, 0, 208, 52]], 0, true, bw); celC = [bw, b0, b1]; // the box keeps the size the 110/80 layout gives it; the text inside is drawn smaller gl.activeTexture(gl.TEXTURE0); celOn = 1;
    } else if (!armC && zv > .4) armC = 1;
    if (DEBUG && near && location.hash.startsWith("#frames")) fetch("http://127.0.0.1:4322/log", { method: "POST", body: `T=${T.toFixed(3)} d=${d.toFixed(3)} zv=${zv.toFixed(4)} armC=${armC} cel=${cel.toFixed(2)}` });
    const ca = T - cel;
    if (celOn && ca < 2.8) { // the panel says it, centred, for a while
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, celTex); gl.activeTexture(gl.TEXTURE0);
      const sc = .59 / 1024, w = celC[0] * sc, hh = (celC[2] - celC[1]) * sc;
      gl.uniform4f(vL, (1 - w) / 2, .5 - hh / 2, w, hh); gl.uniform4f(vCr, celC[0] / 1024, 1 - celC[2] / 256, 1 - celC[1] / 256, 0);
    } else if (celOn) { celOn = 0; ei = -2; } // (forces the equation panel to bind its own texture again)
    // a rare zero close by
    let ri = -1, rb = 1e9; for (let i = 0; i < RZ.t.length; i++) { const dt = Math.abs(RZ.t[i] - ct); if (dt < rb) { const dd = Math.hypot(X, dt); if (dd < rb) { rb = dd; ri = i; } } }
    if (ri >= 0 && armR && rb < 3.2) { armR = 0; rIdx = ri; rT = T; ding(0, RZ.k[ri], RZ.t[ri]); rtag([[`ρ_{${RZ.k[ri]}} = ½ + ${RZ.t[ri].toFixed(3)}i`, 6, 24, 19], [RZ.txt[ri], 6, 52, 19]], -1); }
    else if (!armR && rb > 6) armR = 1;
    const ra = rIdx >= 0 ? T - rT : -1, rOn = ra >= 0 && ra < 3.4;
    gl.uniform4f(vB, near ? Math.min(1, Math.max(0, -Math.log10(zv) / 1.7)) : 0, ca >= 0 && ca < 4 ? ca : -1, rOn ? ra : -1, 0);
    gl.uniform4f(vB2, gz - ct, rIdx >= 0 ? RZ.t[rIdx] - ct : 0, 0, 0);
    let tx = 0, ty = 0, tz = -1;
    if (rOn) { // the tag is pinned over the pit (held at the screen's edge, in its direction, if the pit is off screen)
      const dx = -X, dy = PIT + .35 - cYv, dz = RZ.t[rIdx] - ct, xx = dx * rx + dy * ry + dz * rz, yy = dx * ux + dy * uy + dz * uz, zz = dx * fx + dy * fy + dz * fz;
      let sx = zz > .05 ? 1.15 * xx / zz : xx * 99, sy = zz > .05 ? 1.15 * yy / zz : yy * 99; const mm = Math.max(Math.abs(sx) / .3, Math.abs(sy) / .34, 1); sx /= mm; sy /= mm; tx = .5 + sx; ty = .5 + sy; tz = ra;
    }
    gl.uniform4f(vTr, tx, ty, tz, 0);
    // a prime hit sets a numeral drifting in open space ahead of the camera; they slide past as it moves
    if (hi != lastHi) { if (hi > lastHi && lastHi >= 0 && hV[hi] > .3 && T - hT[hi] < .25 && T - spT > .3 && !spSeen.has(hN[hi])) { spSeen.add(hN[hi]);
      const n = hN[hi], q = (spN++ % 12) * 8, h1 = Math.abs(Math.sin(n * 12.9898)) % 1, h2 = Math.abs(Math.sin(n * 78.233 + 1)) % 1, h3 = Math.abs(Math.sin(n * 39.346 + 2)) % 1, a1 = 2 + 9 * h1, a2 = (h2 - .5) * 7, a3 = (h3 - .5) * 5;
      spA[q] = X + fx * a1 + rx * a2 + ux * a3; spA[q + 1] = cYv + fy * a1 + ry * a2 + uy * a3; spA[q + 2] = ct + fz * a1 + rz * a2 + uz * a3; spA[q + 3] = (h2 - .5) * .5; spA[q + 4] = (h3 - .5) * .5; spA[q + 5] = (h1 - .5) * .5; spA[q + 6] = T; spA[q + 7] = (NM.get(n) ?? 0) + 1; spT = T; }
      lastHi = hi; }
    for (let i = 0; i < 12; i++) {
      const q = i * 8, age = T - spA[q + 6]; let sz = 0, sx = 0, sy = 0, wv = 0;
      if (spA[q + 7] > 0 && age >= 0 && age < 7) {
        const dx = spA[q] + spA[q + 3] * age - X, dy = spA[q + 1] + spA[q + 4] * age - cYv, dz = spA[q + 2] + spA[q + 5] * age - ct, xx = dx * rx + dy * ry + dz * rz, yy = dx * ux + dy * uy + dz * uz, zz = dx * fx + dy * fy + dz * fz;
        if (zz > .6) { sx = .5 + 1.15 * xx / zz; sy = .5 + 1.15 * yy / zz; sz = .8 * 1.15 / zz; wv = spA[q + 7] - 1 + Math.min(1, age * 3) * Math.max(0, 1 - age / 7) * .99 * Math.exp(-zz * .09); }
      }
      if (sz > 0) { sz *= 1 - Math.exp(-age * 9) * Math.cos(age * 20); sx += .012 * gG * Math.sin(6.2832 * T / (4 * ST) + i); sy += .012 * gG * Math.abs(Math.sin(3.1416 * T / (4 * ST) + i)); }
      spU[i * 4] = sx; spU[i * 4 + 1] = sy; spU[i * 4 + 2] = sz; spU[i * 4 + 3] = wv;
    }
    gl.uniform4fv(vSp, spU);
  };
  var dive = 0; // G or space held: fall toward the nearest zero (these keys do not skip to the credits)
  addEventListener("keydown", e => { if (onPic && (e.key == "g" || e.key == " ")) { if (!dive) touch(); dive = 1; e.preventDefault(); } });
  addEventListener("keyup", e => { if (e.key == "g" || e.key == " ") dive = 0; });
  const lose = (e: PointerEvent) => { if (e.pointerId == lv[17]) { lv[17] = -1; lv[16] = lv[22]; document.body.style.cursor = "grab"; } };
  cv.addEventListener("pointerdown", e => {
    if (!onPic) return; // (a drag already held by a stale pointer is simply taken over: the newest press always wins)
    touch(); lv[17] = e.pointerId; lv[18] = e.clientX; lv[19] = e.clientY; lv[20] = +e.shiftKey;
    cv.setPointerCapture(e.pointerId); document.body.style.cursor = "grabbing";
  });
  cv.addEventListener("pointermove", e => {
    if (e.pointerId != lv[17]) return;
    if (!e.buttons && e.pointerType == "mouse") return lose(e); // the button came up somewhere we never heard (another window, a menu): the drag is over
    const q = 3.2 / cv.clientWidth, dx = (e.clientX - lv[18]) * q, dy = (e.clientY - lv[19]) * q; // a drag across the picture is about three radians
    if (lv[20]) lvf.rot(lv, 0, 0, dx); else lvf.rot(lv, -dx, dy, 0); // dragging right swings the view left (the scene follows your hand); down looks up; shift-drag rolls
    lv[18] = e.clientX; lv[19] = e.clientY; lv[16] = lv[22];
  });
  cv.addEventListener("pointerup", lose); cv.addEventListener("pointercancel", lose); cv.addEventListener("lostpointercapture", lose); addEventListener("blur", () => lose({ pointerId: lv[17] } as PointerEvent));
  cv.addEventListener("wheel", e => { if (!onPic) return; e.preventDefault(); touch(); lv[1] = Math.max(1.05, Math.min(60, lv[1] - e.deltaY * .004)); }, { passive: false }); // altitude stays where you leave it
}
//#site-end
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
    //#site const seq = new URLSearchParams(location.search).has("seq"); // ?seq: draw the instants in order without resetting, so a celebration or a snap can be seen mid-way
    for (const sec of list.split(",").map(Number)) { /*sif (!seq) */reset(); draw(sec, size); await post(`/frame?t=${sec}`, cv.toDataURL("image/png").split(",")[1]); }
    document.title = "frames done";
  })();
  // #perf: ms per frame (both passes, waiting for the GPU) at 480, 1080 and 2160, at three moments; and the field pass alone
  if (hs === "#perf") (async () => {
    const out: Record<string, number> = {}; seed(480);
    for (const n of [480, 1080, 2160]) for (const sec of [30, 150, 250]) {
      cv.width = cv.height = size = n; reset(); draw(sec, n); sync();
      const t = performance.now(); for (let i = 0; i < 30; i++) { draw(sec, n); sync(); }
      out[`frame_${n}_t${sec}`] = Math.round((performance.now() - t) / 30 * 100) / 100;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, ZW, ZH); gl.useProgram(field);
    for (const sec of [30, 150, 250]) { const tc = camT(P, sec); gl.uniform3f(fC, tc, Math.ceil((tc + 24) / 4) + 14, 0); gl.uniform2f(fS, ZW, ZH); gl.drawArrays(gl.TRIANGLES, 0, 3); sync();
      const t = performance.now(); for (let i = 0; i < 30; i++) { gl.drawArrays(gl.TRIANGLES, 0, 3); sync(); } out["fieldpass_t" + sec] = Math.round((performance.now() - t) / 30 * 100) / 100; }
    await post("/perf", JSON.stringify(out)); document.title = "perf done";
  })();
  // #load: the load work alone (the zeros and the plan, then the synth, then the AudioBuffer), timed, with the heap size
  if (hs === "#load") (async () => {
    const t0 = performance.now(); prepare(); const t1 = performance.now(); const g = synth(P); let o; while (!(o = g.next()).done);
    const t2 = performance.now(), a = new AudioContext({ sampleRate: SR }), b = a.createBuffer(2, o.value[0].length, SR); b.copyToChannel(o.value[0], 0); b.copyToChannel(o.value[1], 1);
    await post("/perf", JSON.stringify({ zerosAndPlanMs: Math.round(t1 - t0), synthMs: Math.round(t2 - t1), bufferMs: Math.round(performance.now() - t2), zeros: P.G.length, hits: P.hits.length, seconds: b.duration, heapMB: Math.round((performance as any).memory?.usedJSHeapSize / 1e6) }));
    document.title = "load done";
  })();
  // #run=<size>: the whole piece's picture on requestAnimationFrame, the way the page plays it (no audio): frame-time percentiles
  if (hs.startsWith("#run")) (async () => {
    const n = +hs.slice(5) || 1080, d: number[] = [], late: number[][] = []; seed(n);
    await new Promise<void>(res => {
      const t0 = performance.now(); let prev = t0;
      const loop = () => { const now = performance.now(), T = (now - t0) / 1000;/*sif (hs.endsWith("wave")) wave(T);*/ d.push(now - prev); if (now - prev > 20) late.push([Math.round(T * 100) / 100, Math.round(now - prev)]); prev = now; draw(T, n); T < DUR ? requestAnimationFrame(loop) : res(); };
      loop();
    });
    const v = d.slice(30).sort((a, b) => a - b), q = (p: number) => Math.round(v[Math.floor(p * (v.length - 1))] * 100) / 100;
    await post("/perf", JSON.stringify({ size: n, frames: d.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), over16_7: v.filter(x => x > 16.7).length, over20: v.filter(x => x > 20).length, over33: v.filter(x => x > 33.4).length, late }));
    document.title = "run done";
  })();
  //#site if (hs.startsWith("#drag")) { /* the picture screen up with the live flight and the drag, for verify/dragtest.ts (real input events); #drag=<seconds> picks the moment; the title shows the live state */ seed(540); const p0 = performance.now(), s0 = +hs.slice(6) || 120; const l = () => { const T = s0 + (performance.now() - p0) / 1000; live(T); draw(T, 540); document.title = Array.from(lv, v => v.toFixed(3)).join(" "); requestAnimationFrame(l); }; l(); }
  //#site if (hs.startsWith("#video=")) (async () => { /* the site's whole flight (the dives, the celebrations, the rare zeros) frame by frame for tools/video.ts: #video=<fps>@<px>; each frame a JPEG, each ding's sound posted with its time */ const [f, p, e] = hs.slice(7).split("@"), fps = +f || 60, end = +e || DUR; seed(+p || 1080); vid = 1; ctx ||= new AudioContext({ sampleRate: SR }); for (let i = 0; i <= end * fps; i++) { const T = i / fps; live(T); draw(T, size, Math.max(0, Math.min(1, T / 1.5, (DUR - T) / 2.5))); await post(`/vframe?i=${i}`, cv.toDataURL("image/jpeg", .93).split(",")[1]); } await post("/vdone", ""); document.title = "video done"; })();
  addEventListener("error", e => post("/error", String(e.error?.stack || e.message)));
  addEventListener("unhandledrejection", e => post("/error", String(e.reason?.stack || e.reason)));
}
