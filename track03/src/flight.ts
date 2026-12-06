// The flight: where both sets are seen from at every moment. Pure functions of time, shared by the picture (main.ts) and the music (music.ts).
import { deep } from "./hp";
export const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export type C = [number, number];
export const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const polar = (r: number, th: number): C => [r * Math.cos(th), r * Math.sin(th)];
export const RHO = Math.hypot(4, 4), RARG = Math.PI / 4, LOOP = 4, LR = Math.log(RHO);
/** The integral of ss(a, b, .) from -inf to T: lets a speed ease in and out with no kink in the motion it drives. */
export const iss = (a: number, b: number, T: number) => { if (T < a) return 0; if (T > b) return (b - a) / 2 + T - b; const x = (T - a) / (b - a); return (b - a) * (x * x * x - x * x * x * x / 2); };
/** The main cardioid's edge at angle th: the c whose fixed point has multiplier e^(i th). */
export const card = (th: number): C => [Math.cos(th) / 2 - Math.cos(2 * th) / 4, Math.sin(th) / 2 - Math.sin(2 * th) / 4];
/** Tan Lei's similarity at c = i: an offset dc from i in the Mandelbrot set and the offset lam dc from i in the Julia set of i land on the
 *  same orbit, so near i the Julia set is the Mandelbrot set scaled and turned by lam. lam = lim (d z_n / d c) / (d z_n / d z), in doubles. */
export const LAM = (() => { let z: C = [0, 0], dc: C = [0, 0], w: C = [0, 1], dw: C = [1, 0];
  for (let n = 0; n < 24; n++) { dc = cmul([2 * z[0], 2 * z[1]], dc); dc[0] += 1; z = cmul(z, z); z[1] += 1; if (n) { dw = cmul([2 * w[0], 2 * w[1]], dw); w = cmul(w, w); w[1] += 1; } }
  const q = dw[0] * dw[0] + dw[1] * dw[1]; return [(dc[0] * dw[0] + dc[1] * dw[1]) / q, (dc[1] * dw[0] - dc[0] * dw[1]) / q] as C; })();

export type Layer = { centre: C; m: C; k: number; c0: C; on: number; hp?: C }; // hp: centred on this doorway: use its high-precision orbit (hp.ts)
/** The meeting (T < 43). A, the Mandelbrot set; B, the Julia set of c0. They meet, B dances as c0 walks A's edge, and both dive into c = i. */
export function meeting(T: number): { A: Layer; B: Layer } {
  const dive = ss(30, 36, T);
  // the endless zoom: every LOOP seconds |rho| deeper and turned arg rho, which brings the same picture back
  // the dive: its depth (log of the zoom) is the integral of a speed that eases in, rushes, and settles to one |rho| per LOOP seconds, so it
  // never jerks, turning arg rho per |rho| of depth. It never steps back: the references at c = i are exact (0, i, -1+i, -i, ...), so the
  // offsets keep full precision as deep as a float goes (1e-30 and more), a true zoom with no loop and no seam
  const depth = LR / LOOP * iss(33, 36, T) + .6 * (iss(33, 37, T) - iss(40, 46, T));
  let lsA = Math.log(1.35) - depth, rA = T * .03 - .12 * RARG * depth / LR;
  const sA = Math.exp(lsA);
  const d0 = door(0), L0 = SEED ? lamAt(d0) : LAM; rA += ROT; // seed 0: i, the canonical meeting
  const A: Layer = { centre: [mix(-0.6, d0[0], dive), mix(0, d0[1], dive)], m: polar(sA, rA), k: 0, c0: [0, 0], on: 1 - ss(Math.log(4e-3), Math.log(2.5e-4), lsA) }; // the same rule as the dance: wide is Mandelbrot, deep is Julia
  // Julia's c walks the cardioid's edge to the root of the 1/3 bulb, into the bulb's heart, then out its antenna to i (whose rays, 1/6 and
  // ..., sit in the 1/3 limb): it stays on or near the set all the way, so the Julia set never shatters in one frame
  // Seeded, c walks a stretch of the edge that the seed picks, then (hidden: off the set the Julia set turns to dust) to the first doorway
  let c0 = card(mix(WALK[0], WALK[1], ss(10, SEED ? 30 : 26, T)) * Math.PI);
  const B3: C = [-0.12256, 0.74486], s1 = SEED ? 0 : ss(26, 30, T), s2 = ss(30, 35.5, T);
  c0 = [mix(mix(c0[0], B3[0], s1), d0[0], s2), mix(mix(c0[1], B3[1], s1), d0[1], s2)];
  // B's view eases from its own into A's turned by Tan Lei's lam, in log scale and angle, so it never rushes through zero
  // B, the Julia set: only seen deep (zoom depth is Julia), so it is always laid onto A by Tan Lei's lam at the first doorway; c walks the
  // cardioid for the Julia voice's melody and reaches the doorway (35.5 s) long before the zoom is deep enough to show it (about 40.5 s)
  const B: Layer = { centre: [d0[0] + L0[0] * (A.centre[0] - d0[0]) - L0[1] * (A.centre[1] - d0[1]), d0[1] + L0[0] * (A.centre[1] - d0[1]) + L0[1] * (A.centre[0] - d0[0])], m: cmul(L0, A.m), k: 1, c0, on: 1 - A.on };
  return { A, B };
}

/** The doorways: Misiurewicz points, where (Tan Lei) the Mandelbrot set and that point's Julia set are, deep enough, the same picture.
 *  A tour round the set's upper half, back to i, for ever. */
export const DOORS: C[] = [[0, 1], [-0.101096363846, 0.956286510809], [-0.228155493654, 1.115142508040], [-0.607031022616, 0.605251381279],
  [-1.283657575168, 0.347724691421], [0.419643377607, 0.606290729207], [0.343906995973, 0.700620020235]];
/** lam at a doorway c: lim (d z_n / d c) / (d z_n / d z_1) along c's orbit, the turn and scale that lay its Julia set onto the Mandelbrot set. */
export const lam = (c: C): C => { let z: C = [...c], dc: C = [1, 0], dz: C = [1, 0];
  for (let n = 0; n < 120 && Math.hypot(...dz) < 1e9; n++) { dc = cmul([2 * z[0], 2 * z[1]], dc); dc[0] += 1; dz = cmul([2 * z[0], 2 * z[1]], dz); z = cmul(z, z); z[0] += c[0]; z[1] += c[1]; }
  const q = dz[0] * dz[0] + dz[1] * dz[1]; return [(dc[0] * dz[0] + dc[1] * dz[1]) / q, (dc[1] * dz[0] - dc[0] * dz[1]) / q]; };
/** More doorways, for the seeded tours: low-preperiod Misiurewicz points round the set (a seed may take any of them, or its mirror image). */
const EXTRA: C[] = [[-1.222863787130, 0.316882263887], [-0.636754346582, 0.685031297084], [-0.506294458196, 0.683991968089], [-0.238434140427, 0.886444399894],
  [-0.173006716092, 1.062752280849], [0.037133672330, 0.806378316492], [0.164679751708, 0.630301832272], [-1.052512804250, 0.356273677113],
  [-1.771257023356, 0.066161509080], [-1.419116186458, 0.125695435849], [-0.696240968615, 0.438754598050]];
const POOL: C[] = [...DOORS.slice(1), ...EXTRA];
/** The seed: 0 is the canonical journey (the seven doorways in order, the video, the tests); any other seed is its own journey, the same
 *  every time it is played (?seed=N), and every launch picks a new one. */
export let SEED = 0;
export const rng = (s: number) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; // mulberry32
const laps = new Map<number, C[]>(), lams = new Map<C, C>(); // lams keyed by the doorway array itself: no allocation per frame
export let ROT = 0, WALK = [0.15, 2 / 3], FIRST: C = [0, 1];
export function setSeed(s: number) {
  SEED = s >>> 0; laps.clear(); ROT = 0; WALK = [0.15, 2 / 3]; FIRST = [0, 1];
  if (!SEED) return;
  const r = rng(SEED * 31 + 17), a = .1 + r() * 1.8, dir = r() < .5 ? -1 : 1, p = POOL[Math.floor(r() * POOL.length)];
  // never across angle 1 (c = -3/4, where the cardioid pinches and the Julia set pinches off in an instant): each walk keeps to one side
  const lo = a < 1 ? .05 : 1.1, hi = a < 1 ? .9 : 1.95, a0 = Math.max(lo, Math.min(hi, a));
  WALK = [a0, Math.max(lo, Math.min(hi, a0 + dir * (.35 + r() * .3)))]; ROT = r() * 2 * Math.PI; FIRST = [p[0], r() < .5 ? -p[1] : p[1]];
}
/** Doorway n of the dance (n = 0 is always i, where the meeting ends): seeded, each lap of the pool shuffled again, each doorway maybe mirrored. */
export function door(n: number): C {
  if (SEED == 0) return DOORS[((n % DOORS.length) + DOORS.length) % DOORS.length];
  if (n <= 0) return FIRST; // the first doorway: where the meeting's kiss happens
  const L = POOL.length, lap = Math.floor((n - 1) / L);
  let o = laps.get(lap);
  if (!o) { const r = rng(SEED * 7919 + lap); o = POOL.map(c => [c[0], r() < .5 ? -c[1] : c[1]] as C); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } laps.set(lap, o); }
  return o[(n - 1) % L];
}
export const lamAt = (c: C): C => { let l = lams.get(c); if (!l) lams.set(c, l = lam(c)); return l; };
/** Piecewise smoothstep through keys [u, v]: still at every key (the slowdowns), never a kink. */
export const keys = (k: number[][], u: number) => { let i = 0; while (i < k.length - 2 && u > k[i + 1][0]) i++; return mix(k[i][1], k[i + 1][1], ss(k[i][0], k[i + 1][0], u)); };
export const CYC = 28, T0 = 30; // the music's cycle: 14 bars at 120 bpm
// The picture's cycle: one doorway every two music cycles (56 s), slow; offset so a doorway's kiss (u = 37) lands on the music's kiss at 40 s
export const FCYC = 56, FT0 = 3;
/** One doorway's dance (u = 0 .. CYC): glide over from the last doorway while wide, an over-the-top dive, a slowdown for the kiss as the
 *  Julia set weaves in, the Mandelbrot set lets go and the Julia set dives on, deeper, a stop, a brief pull back as the Mandelbrot set
 *  returns, then out wide for the next glide. */
export function dance(T: number): { A: Layer; B: Layer } {
  const n = Math.floor((T - FT0) / FCYC), u = T - FT0 - n * FCYC;
  const c = door(n), prev = door(n - 1), L = lamAt(c);
  // deeper and deeper: each doorway's plunge goes five orders of magnitude further than the last (1e-5, 1e-10, ... 1e-25), as deep as its
  // orbit allows within the shader's iterations
  const D = Math.max(deep(c).floor, Math.pow(10, -5 * Math.min(5, n + 1)));
  const ls = keys([[0, Math.log(1.5)], [1.5, Math.log(1.4)], [37, Math.log(2.5e-3)], [38.5, Math.log(1.6e-3)], [48, Math.log(D)], [49, Math.log(D * 1.3)], [52.5, Math.log(4e-3)], [54, Math.log(1.5)], [FCYC, Math.log(1.5)]], u); // a long slow glide down into the doorway, the kiss on the music's kiss, a 10 s plunge, the rise // the rise reaches Julia's whole shape by 23.5
  // pulled all the way back, the view drifts to the middle of the whole set and holds there a breath; diving, it comes back onto the doorway
  // the drift is linear in the scale, so on screen it never moves faster than the zoom; the glide between doorways happens while all the
  // way out, where the view is held on the middle of the set anyway
  const g = ss(0, 1.5, u), wd = Math.max(0, Math.min(1, (Math.exp(ls) - .003) / (1.4 - .003))), on = g >= 1 && wd == 0; // on: exactly on the doorway
  const t: C = on ? c : [mix(mix(prev[0], c[0], g), -.6, wd), mix(mix(prev[1], c[1], g), 0, wd)];
  const m = polar(Math.exp(ls), T * .03 + ROT - .12 * RARG / LR * (Math.log(1.35) - ls)); // turning (gently) as it goes deeper, unwinding as it pulls back
  // zoom depth IS the Julia set (Tan Lei): wide, the Mandelbrot set; diving into c it dissolves into c's Julia set, the two woven round the
  // kiss; deep, only Julia; pulling back, Julia dissolves into Mandelbrot again. A function of the scale, so it can never jump
  // On the rise she stays: the Julia set pulls all the way out until her whole shape fills the screen (each doorway's Julia set is her own),
  // holds there a breath, and only then, both whole, hands back to Mandelbrot (25.6 .. 27.6) for the glide to the next doorway
  const jd = Math.max(ss(Math.log(4e-3), Math.log(2.5e-4), ls), ss(48, 49, u) * (1 - ss(54.6, 55.9, u)));
  const A: Layer = { centre: t, m, k: 0, c0: [0, 0], on: 1 - jd, hp: on ? c : undefined };
  // her view: laid on Mandelbrot's by Tan Lei's lam while deep; rising, it eases onto her whole set (centre 0), linear in the scale so it
  // never outruns the zoom
  const wj = Math.max(0, Math.min(1, (Math.exp(ls) - .003) / (1.4 - .003))), bc: C = [c[0] + L[0] * (t[0] - c[0]) - L[1] * (t[1] - c[1]), c[1] + L[0] * (t[1] - c[1]) + L[1] * (t[0] - c[0])];
  const bd = cmul(L, m), bw = polar(Math.exp(ls) * 1.1, Math.atan2(m[1], m[0]));
  const ad = Math.atan2(bd[1], bd[0]); let aw = Math.atan2(bw[1], bw[0]); aw += Math.round((ad - aw) / (2 * Math.PI)) * 2 * Math.PI;
  const bm = polar(Math.exp(mix(Math.log(Math.hypot(...bd)), Math.log(Math.hypot(...bw)), wj)), mix(ad, aw, wj));
  const B: Layer = { centre: [mix(bc[0], 0, wj), mix(bc[1], 0, wj)], m: bm, k: 1, c0: c, on: jd, hp: on && wj == 0 ? c : undefined };
  return { A, B };
}
export const lerpL = (a: Layer, b: Layer, w: number): Layer => {
  const la = Math.log(Math.hypot(...a.m)), lb = Math.log(Math.hypot(...b.m)), aa = Math.atan2(a.m[1], a.m[0]);
  let ab = Math.atan2(b.m[1], b.m[0]); ab += Math.round((aa - ab) / (2 * Math.PI)) * 2 * Math.PI;
  return { centre: [mix(a.centre[0], b.centre[0], w), mix(a.centre[1], b.centre[1], w)], m: polar(Math.exp(mix(la, lb, w)), mix(aa, ab, w)), k: b.k, c0: b.c0, on: mix(a.on, b.on, w), hp: b.hp };
};
/** The flight at time T: the meeting, handing over (40 .. 43, both at i) to the doorways' dance, which goes on for ever. */
export function state(T: number): { A: Layer; B: Layer } {
  if (T < 40) return meeting(T);
  const d = dance(T); if (T > 43) return d;
  const mt = meeting(T), w = ss(40, 43, T);
  return { A: lerpL(mt.A, d.A, w), B: lerpL(mt.B, d.B, w) };
}

