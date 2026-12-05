// Track 02's music, offline into two Float32Arrays: 300 s (160 bars at 128 bpm). The drums are not a pattern anyone wrote: step s of bar b stands for the integer
// x = 2 + 4b + (s mod 16), so the pattern scrolls a beat per bar, and a step fires when Riemann's explicit formula says x is a prime power:
//     sum over zeros of  -cos(gamma ln x)   spikes at ln p^k, with weight (ln p) / sqrt(p^k)
// The sum is taken over the zeros that have joined by then (Hann-tapered so each one fades in), so the track begins as a drone and the
// primes sharpen out of it as zeros are added. No list of primes anywhere: a hit's loudness is the summed wave's height.
import { zeros } from "./zeta";
export const SR = 44100, BPM = 128, ST = 60 / BPM / 4, BARS = 160, NS = BARS * 16, DUR = NS * ST, TAU = 2 * Math.PI;
export const HZ = 55 / 14.134725141734693; // zeros into hearing: gamma_1 is an A at 55 Hz
export const GAMMA_MAX = 2700;
/** The arc, in bars (1 bar = 1.875 s): drone and first zeros 0-32 (1:00), the primes emerge 32-80 (2:30), the locked groove 80-112 (3:30), breakdown 112-128 (4:00),
 *  climax 128-150 (4:40), the zeros leave 150-160 (5:00). */
export const SEC = { emerge: 32, groove: 80, brk: 112, climax: 128, outro: 150 };
/** Bars where an equation changes, and where the look changes ([bar, look]: 0 mono-to-hues, 1 phase wheel, 2 thermal, 3 negative). Together they are the changeups. */
export const EQB = [0.7, 6, 14, 32, 44, 56, 68, 80, 96, 112, 128, 140, 150];
export const MODES = [[0, 0], [14, 1], [32, 2], [48, 1], [64, 0], [80, 2], [92, 1], [104, 0], [112, 1], [120, 2], [128, 3], [150, 0]];
const CUE = [...new Set([...EQB, ...MODES.map(m => m[0])])].filter(b => b > 0).sort((a, b) => a - b);
/** The changeups: [bar, side, row]. The equation panel moves to the side (-1 left, 1 right, 0 centre) and row (1 top, 0 bottom, .5 middle) at each; the sound pans to the same side. */
export const LAYOUT: number[][] = CUE.map((b, i) => b == SEC.climax ? [b, 0, .5] : [b, i % 2 ? 1 : -1, (i >> 1) & 1 ? 0 : 1]);
export const sideAt = (bar: number) => { let s = -1; for (const [b, sd] of LAYOUT) if (b <= bar) s = sd; return s; };
export const gate = (bar: number) => Math.min(1, Math.max(0, (bar - SEC.emerge) / 12)); // the zero-driven hits fade in over bars 32-44

export interface Hit { s: number; n: number; a: number } // step, the integer x, the wave's height there (about ln p / sqrt(p) for a prime p)
export interface Plan { G: number[]; kf: number[]; hits: Hit[]; join: number[]; leave: number[] }

/** Zeros joined, as a fractional count, at every quarter step; the hits that follow from the zeros present; when each zero joins and leaves. */
export function plan(G = zeros(GAMMA_MAX)): Plan {
  const cnt = (g: number) => { let i = 0; while (i < G.length && G[i] <= g) i++; return i < G.length && i ? i + (g - G[i - 1]) / (G[i] - G[i - 1]) : i; };
  const req = (b: number) => cnt(Math.min(GAMMA_MAX, 4 * (17 + 4 * b))); // enough zeros to resolve the largest x on screen
  const k32 = .5 + .9 * SEC.emerge, r80 = req(SEC.groove);
  const K = (b: number) => b < SEC.emerge ? .5 + .9 * b : b < SEC.groove ? k32 * (r80 / k32) ** ((b - SEC.emerge) / (SEC.groove - SEC.emerge)) : b < SEC.outro ? req(b) : req(SEC.outro) * Math.max(0, 1 - (b - SEC.outro) / 9) ** 2;
  const kf: number[] = [];
  for (let i = 0; i <= NS * 4; i++) kf.push(Math.min(G.length, K(i / 64)));
  const join: number[] = [], leave: number[] = [];
  for (let i = 0; i <= NS * 4; i++) { const k = Math.floor(kf[i]); while (join.length < k) join.push(i / 4 * ST); if (i && k < Math.floor(kf[i - 1])) leave[k] = i / 4 * ST; }
  const hits: Hit[] = [];
  for (let s = 0; s < NS; s++) {
    const n = 2 + 4 * (s >> 4) + (s & 15), f = kf[s * 4], Gam = f < 1 ? 0 : G[Math.floor(f) - 1] + (f % 1) * (G[Math.min(G.length - 1, Math.floor(f))] - G[Math.floor(f) - 1]);
    if (f < 2) continue;
    let sum = 0;
    for (let k = 0; k < G.length && G[k] < Gam; k++) { const w = Math.cos(Math.PI / 2 * G[k] / Gam) ** 2; sum += w * Math.cos(G[k] * Math.log(n)); }
    const a = -4 * Math.PI / Gam * sum;
    if (a > 0.15) hits.push({ s, n, a });
  }
  return { G, kf, hits, join, leave };
}

const noise = new Float32Array(1 << 16); { let x = 0x2545F491; for (let i = 0; i < noise.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; noise[i] = (x >>> 0) / 2 ** 31 - 1; } } // seeded: the same every run

/** Stereo. Yields progress 0..1. */
export function* synth(p: Plan): Generator<number, Float32Array[]> {
  const N = Math.round(DUR * SR), L = new Float32Array(N), R = new Float32Array(N);
  const at = (t: number) => Math.round(t * SR), tanh = Math.tanh, B = 16 * ST; // B: one bar in seconds
  const add = (t: number, n: number, f: (u: number, i: number) => number, pan = 0) => { // one voice laid at time t
    const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4), i0 = at(t);
    for (let i = 0; i < n && i0 + i < N; i++) { const y = f(i / SR, i0 + i); L[i0 + i] += y * gl; R[i0 + i] += y * gr; }
  };
  const kicks: number[] = [];
  const kick = (t: number, v: number, f0 = 46) => { kicks.push(t); let ph = 0; add(t, at(0.4), u => { ph += (f0 + 100 * Math.exp(-u / 0.03)) / SR; return (tanh(1.8 * Math.sin(TAU * ph)) * Math.exp(-u / 0.16) + (u < 0.002 ? 0.5 : 0)) * v; }); };
  const hat = (t: number, v: number, len: number, pan: number, o: number) => { let a = 0; add(t, at(len * 5), (u, i) => { const x = noise[(i + o) & 65535]; const y = x - a; a = x; return y * Math.exp(-u / len) * v; }, pan); };
  const click = (t: number, v: number, pan: number, o: number) => { let lp = 0, bp = 0; add(t, at(0.12), (u, i) => { lp += 0.35 * bp; bp += 0.35 * (noise[(i + o) & 65535] - lp - 0.3 * bp); return bp * (Math.exp(-u / 0.035) + (u > 0.02 && u < 0.03 ? 0.5 : 0)) * v * 2; }, pan); };
  const zap = (t: number, v: number, f: number, pan: number) => { let ph = 0; add(t, at(0.2), u => { ph += f * (1 + 4 * Math.exp(-u / 0.02)) / SR; return tanh(3 * Math.sin(TAU * ph)) * Math.exp(-u / 0.06) * v; }, pan); };
  const inBrk = (b: number) => b >= SEC.brk && b < SEC.climax - 4, riser = (b: number) => b >= SEC.climax - 4 && b < SEC.climax;

  // ---- the drums that come from the zeros
  for (const { s, n, a } of p.hits) {
    const bar = s / 16, t = s * ST, v = Math.min(1, a * 1.4) * gate(bar), sd = sideAt(bar), pan = sd * .6 + Math.sin(n * 2.4) * (sd ? .35 : .95), o = n * 977;
    if (v <= 0) continue;
    if (a > 0.5) { zap(t, 0.16 * v, 330 + (n % 7) * 40, pan); hat(t, 0.16 * v, 0.03, -pan, o); if (bar >= SEC.emerge + 12) kick(t, 0.5 * v, 40); }
    else if (a > 0.3) click(t, 0.34 * v, pan, o);
    else hat(t, 0.2 * v, n % 4 == 3 ? 0.12 : 0.025, pan, o); // primes 3 mod 4 ring open, 1 mod 4 stay closed
  }
  yield 0.1;
  // ---- the steady part, evolving by section: a 4/4 kick from bar 36 (louder from 48, ghost kicks in the groove, doubled in the climax), claps and an offbeat sub from 48,
  // nothing but the drone in the breakdown, a rolling riser into the climax, and a fill (a rising click roll and a crash) at every changeup
  for (let s = 36 * 16; s < SEC.outro * 16; s++) {
    const b = s >> 4, j = s & 15, t = s * ST, brk = inBrk(b), rs = riser(b);
    if (!brk && !rs && j % 4 == 0) kick(t, b < 48 ? 0.5 : b >= SEC.climax ? 0.95 : 0.85);
    if (rs && (b < SEC.climax - 2 ? j % 4 == 0 || j % 4 == 2 : j % 2 == 0 || (b == SEC.climax - 1 && j > 11))) kick(t, 0.35 + 0.1 * (b - SEC.climax + 4) + 0.01 * j);
    if (b >= SEC.groove && b < SEC.brk && b % 2 == 1 && j == 14) kick(t, 0.5);
    if (b >= SEC.climax && b % 2 == 1 && j == 10) kick(t, 0.6);
    if (b >= 48 && (j == 4 || j == 12) && !brk) click(t, b >= SEC.climax ? 0.22 : 0.16, 0, s * 311);
    if (b >= SEC.climax && j == 15 && b % 2 == 0) click(t, 0.12, .4, s * 17);
    if (b >= 48 && j % 4 == 2 && !brk && !rs) { let ph = 0; add(t, at(0.2), u => { ph += 55 * (1 + 0.4 * Math.exp(-u / 0.01)) / SR; return tanh(2.5 * Math.sin(TAU * ph)) * Math.min(1, u / 0.003) * Math.exp(-u / 0.09) * 0.4; }); }
    if (brk && j % 8 == 4 && b % 2 == 0) hat(t, 0.1, .15, sideAt(b) * .6, s * 7); // a thin open hat over the breakdown's drone
  }
  for (const c of CUE) { // the fill before each changeup, and its crash
    if (c < 14) continue;
    const s0 = Math.round(c * 16), sd = sideAt(c);
    for (let i = 0; i < 6; i++) click((s0 - 6 + i) * ST, .08 + .035 * i, sd * .7, (s0 + i) * 131);
    hat(s0 * ST, .13, .5, -sd * .5, s0 * 29);
  }
  yield 0.3;
  // ---- each zero joining rings once, at its own pitch
  for (let k = 0; k < p.join.length; k++) { const f = Math.min(5000, p.G[k] * HZ); let ph = 0; if (k > 400) break; const sd = sideAt(p.join[k] / B); add(p.join[k], at(0.25), u => { ph += f / SR; return Math.sin(TAU * ph) * Math.exp(-u / 0.07) * Math.min(1, u / 0.002) * 0.07 / (1 + k / 30); }, sd * .7 + Math.sin(k * 1.7) * (sd ? .3 : .95)); }
  yield 0.4;
  // ---- the drone: the 24 lowest zeros as tones, rendered sample by sample with its own mix: distorted harder as the track goes on, ducked under the kick.
  // The voicing changes by section (each zero's weight is smoothed): all of them while the zeros arrive, even ones while the primes emerge, every third one in the groove,
  // only the lowest ten in the breakdown, everything in the climax. Tones under 120 Hz stay in the middle; the others pan slowly, each its own way.
  const KD = 24, ks = kicks.sort((a, b) => a - b);
  const cr = new Float64Array(KD), ci = new Float64Array(KD), lr = new Float64Array(KD), li = new Float64Array(KD), zr = new Float64Array(KD), zi = new Float64Array(KD), mr = new Float64Array(KD), mi = new Float64Array(KD);
  const gg = new Float64Array(KD), ev = new Float64Array(KD), gl = new Float64Array(KD).fill(Math.SQRT1_2), gr = new Float64Array(KD).fill(Math.SQRT1_2), low = new Uint8Array(KD), j0 = new Float64Array(KD), l0 = new Float64Array(KD), ge = new Float64Array(KD).fill(1);
  for (let k = 0; k < KD; k++) {
    const w = TAU * p.G[k] * HZ / SR, lw = TAU * (0.07 + 0.045 * (k % 5)) / SR;
    cr[k] = Math.cos(w); ci[k] = Math.sin(w); lr[k] = Math.cos(lw); li[k] = Math.sin(lw); zr[k] = Math.cos(k * 2.1); zi[k] = Math.sin(k * 2.1); mr[k] = 1;
    gg[k] = 0.16 / (1 + k * 0.5); low[k] = p.G[k] * HZ < 120 ? 1 : 0; j0[k] = p.join[k] ?? DUR; l0[k] = p.leave[k + 1] ?? DUR;
  }
  let kn = 0, duck = 0;
  for (let i = 0; i < N; i++) {
    const T = i / SR;
    if (!(i & 255)) { // every 256 samples: each voice's weight and pan
      const b = T / B;
      for (let k = 0; k < KD; k++) {
        const tg = b < SEC.emerge ? 1 : b < SEC.groove ? (k % 2 ? .6 : 1) : b < SEC.brk ? (k % 3 ? .45 : 1.2) : b < SEC.climax ? (k < 10 ? 1.4 : .25) : 1.2;
        ge[k] += (tg - ge[k]) * 0.03;
        ev[k] = Math.min(1, Math.max(0, (T - j0[k]) / 1.5)) * Math.min(1, Math.max(0, (l0[k] + 2 - T) / 2)) * ge[k] * gg[k];
        if (!low[k]) { const pn = 0.9 * Math.sin(k * 1.3 + T * (0.06 + 0.015 * (k % 4))); gl[k] = Math.cos((pn + 1) * Math.PI / 4); gr[k] = Math.sin((pn + 1) * Math.PI / 4); }
      }
      if (!(i & 0x3ffff)) yield 0.4 + 0.4 * i / N;
    }
    let dl = 0, dr = 0;
    for (let k = 0; k < KD; k++) {
      if (T < j0[k] - 0.01) break; // voices join in order
      let r = zr[k] * cr[k] - zi[k] * ci[k]; zi[k] = zr[k] * ci[k] + zi[k] * cr[k]; zr[k] = r; r = mr[k] * lr[k] - mi[k] * li[k]; mi[k] = mr[k] * li[k] + mi[k] * lr[k]; mr[k] = r;
      const e = ev[k]; if (e > 1e-5) { const y = zi[k] * e * (0.65 + 0.35 * mr[k]); dl += y * gl[k]; dr += y * gr[k]; }
    }
    while (kn < ks.length && ks[kn] <= T) { duck = 1; kn++; }
    duck *= 0.99975;
    const d = 1.2 + 3 * Math.min(1, T / 120) + (T / B >= SEC.climax && T / B < SEC.outro ? 0.8 : 0), gn = 1 - 0.75 * duck;
    L[i] += tanh(d * dl) * gn * 0.6; R[i] += tanh(d * dr) * gn * 0.6;
  }
  yield 0.8;
  // ---- the glitch passes
  const crush = (a: number, b: number, hold: number, bits: number) => { // bitcrush over bars a..b: sample-and-hold plus a coarse level
    const q = 2 ** bits;
    for (let i = at(a * B); i < at(b * B) && i < N; i++) { const h = i - i % hold; L[i] = Math.round(L[h] * q) / q; R[i] = Math.round(R[h] * q) / q; }
  };
  crush(60, 64, 4, 7); crush(96, 100, 3, 7); crush(SEC.brk, SEC.climax, 4, 6); crush(134, 148, 3, 7); crush(156, 160, 8, 5);
  const stutter = (s0: number, beats: number, slice: number) => { // repeat the first `slice` sixteenths of the section
    const a = at(s0 * ST), n = at(slice * ST), e = Math.min(N, a + at(beats * 4 * ST));
    for (let i = a + n; i < e; i++) { L[i] = L[a + (i - a) % n]; R[i] = R[a + (i - a) % n]; }
  };
  for (const [b, bt, sl] of [[47.5, 2, 2], [79.5, 2, 2], [95.5, 2, 1], [111, 4, 1], [119.5, 2, 2], [127.5, 2, 1], [139.5, 2, 2], [149.5, 2, 1], [155, 1, 1]]) stutter(Math.round(b * 16), bt, sl);
  let pk = 0;
  for (let i = 0; i < N; i++) { L[i] = tanh(1.3 * L[i]); R[i] = tanh(1.3 * R[i]); pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); }
  const F = at(2.5), gk = 0.95 / pk; // normalise, fade out
  for (let i = 0; i < N; i++) { const f = i > N - F ? (N - i) / F : 1; L[i] *= gk * f; R[i] *= gk * f; }
  return [L, R];
}

/** The camera's height up the critical line: the ordinate of the newest zero, fractionally (so it flies at the pace the zeros join). */
export const camT = (p: Plan, T: number) => {
  const q = Math.min(NS * 4 - 1, Math.max(0, T / ST * 4)), i = q | 0, k = p.kf[i] + (q - i) * (p.kf[i + 1] - p.kf[i]), j = k | 0;
  const g = (m: number) => m < 1 ? 0 : p.G[Math.min(m, p.G.length) - 1];
  return g(j) + (k - j) * (g(j + 1) - g(j));
};
