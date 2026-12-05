// Track 02's music, offline into two Float32Arrays. The drums are not a pattern anyone wrote: step s of bar b stands for the integer
// x = 2 + 4b + (s mod 16), so the pattern scrolls a beat per bar, and a step fires when Riemann's explicit formula says x is a prime power:
//     sum over zeros of  -cos(gamma ln x)   spikes at ln p^k, with weight (ln p) / sqrt(p^k)
// The sum is taken over the zeros that have joined by then (Hann-tapered so each one fades in), so the track begins as a drone and the
// primes sharpen out of it as zeros are added. No list of primes anywhere: a hit's loudness is the summed wave's height.
import { zeros } from "./zeta";
export const SR = 44100, BPM = 128, ST = 60 / BPM / 4, BARS = 56, NS = BARS * 16, DUR = NS * ST, TAU = 2 * Math.PI;
export const HZ = 55 / 14.134725141734693; // zeros into hearing: gamma_1 is an A at 55 Hz
export const GAMMA_MAX = 1000;

/** The changeups: [bar, side, row]. The equation panel moves to the side (-1 left, 1 right, 0 centre) and row (1 top, 0 bottom, .5 middle) at each; the sound pans to the same side. */
export const LAYOUT: number[][] = [[.7, -1, 1], [3, 1, 1], [6, -1, 0], [9, 1, 0], [16, -1, 1], [20, 1, 1], [28, -1, 0], [34, 1, 1], [40, -1, 1], [44, 0, .5], [52, 1, 0]];
export const sideAt = (bar: number) => { let s = -1; for (const [b, sd] of LAYOUT) if (b <= bar) s = sd; return s; };
export interface Hit { s: number; n: number; a: number } // step, the integer x, the wave's height there (about ln p / sqrt(p) for a prime p)
export interface Plan { G: number[]; kf: number[]; hits: Hit[]; join: number[]; leave: number[] }

/** Zeros joined, as a fractional count, at every quarter step; the hits that follow from the zeros present; when each zero joins and leaves. */
export function plan(G = zeros(GAMMA_MAX)): Plan {
  const cnt = (g: number) => { let i = 0; while (i < G.length && G[i] <= g) i++; return i < G.length && i ? i + (g - G[i - 1]) / (G[i] - G[i - 1]) : i; };
  const req = (b: number) => cnt(Math.min(GAMMA_MAX, 4 * (17 + 4 * b))); // enough zeros to resolve the largest x on screen
  const K = (b: number) => b < 8 ? 0.5 + b : b < 16 ? 8.5 * (req(16) / 8.5) ** ((b - 8) / 8) : b < 52 ? req(b) : req(52) * Math.max(0, 1 - (b - 52) / 3.5) ** 2;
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
  const N = Math.round(DUR * SR), L = new Float32Array(N), R = new Float32Array(N), DL = new Float32Array(N), DR = new Float32Array(N);
  const at = (t: number) => Math.round(t * SR), tanh = Math.tanh;
  const add = (t: number, n: number, f: (u: number, i: number) => number, pan = 0) => { // one voice laid at time t
    const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4), i0 = at(t);
    for (let i = 0; i < n && i0 + i < N; i++) { const y = f(i / SR, i0 + i); L[i0 + i] += y * gl; R[i0 + i] += y * gr; }
  };
  const kicks: number[] = [];
  const kick = (t: number, v: number, f0 = 46) => { kicks.push(t); let ph = 0; add(t, at(0.4), u => { ph += (f0 + 100 * Math.exp(-u / 0.03)) / SR; return (tanh(1.8 * Math.sin(TAU * ph)) * Math.exp(-u / 0.16) + (u < 0.002 ? 0.5 : 0)) * v; }); };
  const hat = (t: number, v: number, len: number, pan: number, o: number) => { let a = 0; add(t, at(len * 5), (u, i) => { const x = noise[(i + o) & 65535]; const y = x - a; a = x; return y * Math.exp(-u / len) * v; }, pan); };
  const click = (t: number, v: number, pan: number, o: number) => { let lp = 0, bp = 0; add(t, at(0.12), (u, i) => { lp += 0.35 * bp; bp += 0.35 * (noise[(i + o) & 65535] - lp - 0.3 * bp); return bp * (Math.exp(-u / 0.035) + (u > 0.02 && u < 0.03 ? 0.5 : 0)) * v * 2; }, pan); };
  const zap = (t: number, v: number, f: number, pan: number) => { let ph = 0; add(t, at(0.2), u => { ph += f * (1 + 4 * Math.exp(-u / 0.02)) / SR; return tanh(3 * Math.sin(TAU * ph)) * Math.exp(-u / 0.06) * v; }, pan); };

  // ---- the drums that come from the zeros
  const gate = (s: number) => Math.min(1, Math.max(0, (s / 16 - 3) / 5)); // fade the hits in over bars 3-8
  for (const { s, n, a } of p.hits) {
    const t = s * ST, v = Math.min(1, a * 1.4) * gate(s), sd = sideAt(s / 16), pan = sd * .6 + Math.sin(n * 2.4) * (sd ? .35 : .95), o = n * 977;
    if (a > 0.5) { zap(t, 0.16 * v, 330 + (n % 7) * 40, pan); hat(t, 0.16 * v, 0.03, -pan, o); if (s >> 4 > 8) kick(t, 0.5 * v, 40); }
    else if (a > 0.3) click(t, 0.34 * v, pan, o);
    else hat(t, 0.2 * v, n % 4 == 3 ? 0.12 : 0.025, pan, o); // primes 3 mod 4 ring open, 1 mod 4 stay closed
    if (s % 16 == 0 || s % 7 == 3) {} // (no hand-placed hits: nothing else here)
  }
  yield 0.15;
  // ---- the steady part: a 4/4 kick from bar 8, claps from 16, an offbeat sub from the first zero, off in the breakdown
  for (let s = 8 * 16; s < NS - 16 * 4; s++) {
    const b = s >> 4, j = s & 15, brk = b >= 40 && b < 44, t = s * ST;
    if (j % 4 == 0 && !brk) kick(t, b < 16 ? 0.6 : 0.9);
    if (b >= 16 && (j == 4 || j == 12) && !brk) click(t, 0.16, 0, s * 311);
    if (b >= 16 && j % 4 == 2 && !brk) { let ph = 0; add(t, at(0.2), u => { ph += 55 * (1 + 0.4 * Math.exp(-u / 0.01)) / SR; return tanh(2.5 * Math.sin(TAU * ph)) * Math.min(1, u / 0.003) * Math.exp(-u / 0.09) * 0.4; }); }
  }
  yield 0.3;
  // ---- each zero joining rings once, at its own pitch (the first 24 also stay as the drone)
  for (let k = 0; k < p.join.length; k++) { const f = Math.min(5000, p.G[k] * HZ); let ph = 0; add(p.join[k], at(0.25), u => { ph += f / SR; return Math.sin(TAU * ph) * Math.exp(-u / 0.07) * Math.min(1, u / 0.002) * 0.07 / (1 + k / 30); }, sideAt(p.join[k] / (16 * ST)) * .7 + Math.sin(k * 1.7) * (sideAt(p.join[k] / (16 * ST)) ? .3 : .95)); }
  yield 0.4;
  const KD = 24;
  for (let k = 0; k < KD; k++) {
    const w = TAU * p.G[k] * HZ / SR, cr = Math.cos(w), ci = Math.sin(w), lw = TAU * (0.07 + 0.045 * (k % 5)) / SR, lr = Math.cos(lw), li = Math.sin(lw);
    let zr = Math.cos(k * 2.1), zi = Math.sin(k * 2.1), mr = 1, mi = 0;
    const j0 = p.join[k] ?? DUR, l0 = p.leave[k + 1] ?? DUR, g = 0.16 / (1 + k * 0.5), low = p.G[k] * HZ < 120;
    let gl = Math.SQRT1_2, gr = gl;
    for (let i = 0; i < N; i++) {
      if (!low && !(i & 255)) { const pn = 0.9 * Math.sin(k * 1.3 + i / SR * (0.06 + 0.015 * (k % 4))); gl = Math.cos((pn + 1) * Math.PI / 4); gr = Math.sin((pn + 1) * Math.PI / 4); }
      let r = zr * cr - zi * ci; zi = zr * ci + zi * cr; zr = r; r = mr * lr - mi * li; mi = mr * li + mi * lr; mr = r;
      const T = i / SR, e = Math.min(1, Math.max(0, (T - j0) / 1.5)) * Math.min(1, Math.max(0, (l0 + 2 - T) / 2));
      if (e > 0) { const y = zi * e * g * (0.65 + 0.35 * mr); DL[i] += y * gl; DR[i] += y * gr; }
    }
    if (k % 6 == 5) yield 0.4 + 0.3 * k / KD;
  }
  // ---- mix: the drone is distorted harder as the track goes on and ducks under the kick; then the glitch passes
  let ki = 0, duck = 0;
  const ks = kicks.sort((a, b) => a - b);
  for (let i = 0; i < N; i++) {
    const T = i / SR;
    while (ki < ks.length && ks[ki] <= T) { duck = 1; ki++; }
    duck *= 0.99975;
    const d = 1.2 + 3 * Math.min(1, T / 60), gn = 1 - 0.75 * duck;
    L[i] += tanh(d * DL[i]) * gn * 0.6; R[i] += tanh(d * DR[i]) * gn * 0.6;
  }
  yield 0.8;
  const crush = (a: number, b: number, hold: number, bits: number) => { // bitcrush over bars a..b: sample-and-hold plus a coarse level
    const q = 2 ** bits;
    for (let i = at(a * 16 * ST); i < at(b * 16 * ST) && i < N; i++) { const h = i - i % hold; L[i] = Math.round(L[h] * q) / q; R[i] = Math.round(R[h] * q) / q; }
  };
  crush(32, 40, 4, 6); crush(44, 52, 3, 7); crush(54, 56, 8, 5);
  const stutter = (s0: number, beats: number, slice: number) => { // repeat the first `slice` sixteenths of the section
    const a = at(s0 * ST), n = at(slice * ST), e = Math.min(N, a + at(beats * 4 * ST));
    for (let i = a + n; i < e; i++) { L[i] = L[a + (i - a) % n]; R[i] = R[a + (i - a) % n]; }
  };
  for (const [b, bt, sl] of [[31.5, 2, 2], [39, 4, 1], [43.5, 2, 1], [47.5, 2, 2], [51, 1, 1]]) stutter(Math.round(b * 16), bt, sl);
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
