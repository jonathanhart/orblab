// The score: the whole piece is a run of puzzles, and each puzzle's search, step by step, is its music and its picture. Nothing here is
// composed by hand except the tempo and how long each kind of step lasts: how long a puzzle plays is how hard it was to solve.
// A sweep climbs alpha (rules per switch) from easy (1) through the hard middle (4.27, the phase transition) to hopeless (16), a puzzle per
// stop; then a new sweep starts with new puzzles, for ever. The picture plots every finished puzzle, so the hardness curve draws itself.
import { rng, puzzle, search, type Ev, type Node } from "./sat";

export const STEP = 7 / 32, BAR = 7, N = 24, START = 14; // about 34 bpm, swung (2026-12-08: slow way down, a bit of laziness): a 32nd is 7/32 s, a bar 7 s; 24 switches; the first puzzle on the third bar
export const ALPHA = [1, 1.5, 2, 2.5, 3, 3.5, 3.8, 4.1, 4.27, 4.27, 4.27, 4.5, 4.8, 5.2, 6, 7, 9, 12, 16];
/** How long each kind of step lasts: a guess a 16th, a forced move a 32nd (they tumble), a contradiction an 8th (it stings), a back-up a 16th. */
const LEN = [2, 1, 4, 2];
/** The swing: each pair of 32nds splits 64/36 instead of evenly, so an off-beat step sounds (and shows) SWD late. */
export const SWING = .64, SWD = (2 * SWING - 1) * STEP, swung = (u: number) => u + (Math.round(u / STEP) & 1 ? SWD : 0);
export let SEED = 1;
export const setSeed = (s: number) => { SEED = s; sweeps.length = 0; };

export type Puzzle = { a: number; m: number; cl: number[][]; ok: boolean; ev: Ev[]; nodes: Node[]; t: number[]; t0: number; ts: number; te: number; t1: number; answer: number[]; sweep: number };
const sweeps: Puzzle[][] = [];
/** Sweep k, its puzzles timed: each starts on a bar, plays a bar of its rules appearing, then its search, then a bar and a half for the verdict. */
function sweep(k: number): Puzzle[] {
  while (sweeps.length <= k) {
    const j = sweeps.length, prev = sweeps[j - 1]; let t = prev ? prev[prev.length - 1].t1 : START;
    sweeps.push(ALPHA.map((a, i) => {
      const r = rng((SEED * 7919 + j * 104729 + i * 1301) >>> 0 || 1); for (let w = 0; w < 9; w++) r();
      const m = Math.round(a * N), cl = puzzle(N, m, r), s = search(N, cl), ts = t + BAR, times: number[] = [];
      let u = ts; for (const e of s.ev) { times.push(swung(u)); if (e.k < 4) u += LEN[e.k] * STEP; }
      const te = times[times.length - 1], p: Puzzle = { a, m, cl, ok: s.ok, ev: s.ev, nodes: s.nodes, t: times, t0: t, ts, te, t1: Math.ceil((te + 1.5 * BAR) / BAR) * BAR, answer: s.val, sweep: j };
      t = p.t1; return p;
    }));
  }
  return sweeps[k];
}
/** The puzzle playing at time T (the last one started), and the previous one. */
export function at(T: number): { p: Puzzle; q?: Puzzle } {
  let k = 0; while (sweep(k)[ALPHA.length - 1].t1 <= T) k++;
  const s = sweep(k), i = Math.max(0, s.findIndex(p => p.t1 > T));
  return { p: s[i], q: i ? s[i - 1] : k ? sweep(k - 1)[ALPHA.length - 1] : undefined };
}
/** All finished puzzles before T (for the curve): alpha, steps, solvable. */
export function done(T: number) {
  const o: Puzzle[] = [];
  for (let k = 0; ; k++) { for (const p of sweep(k)) { if (p.te > T) return o; o.push(p); } }
}
/** The index of the last step at or before T (-1: none yet). */
export function last(p: Puzzle, T: number) { let lo = 0, hi = p.t.length; while (lo < hi) { const m = lo + hi >> 1; if (p.t[m] <= T + 1e-9) lo = m + 1; else hi = m; } return lo - 1; }
/** The steps that start on 32nd number s, with their puzzle. */
export function stepsAt(s: number): { p: Puzzle; e: Ev; i: number }[] {
  const T = s * STEP, { p } = at(T), o: { p: Puzzle; e: Ev; i: number }[] = [];
  for (let i = last(p, T - STEP / 2) + 1; i < p.t.length && p.t[i] < T + STEP / 2; i++) o.push({ p, e: p.ev[i], i });
  return o;
}
