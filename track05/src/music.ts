// Track 05's music: the search, played. Every step the solver takes is a note, on a 32nd grid at 120 bpm, over a groove and a pad.
//   a guess:          a bell on the switch's note, an octave up for true, down for false
//   a forced move:    a soft pluck, the same note (they tumble out in 32nds: the rules doing the work)
//   a contradiction:  the broken rule's three switches together as a harsh, detuned stab, with a crack of noise
//   a back-up:        the abandoned guess falling away, a glide down
//   solved:           the check: every rule ticked off in one rising zip (a single pass, the easy half of NP), then the answer as a chord
//   proved impossible: a low boom and a dark cluster
// A switch's note is a tone of the bar's chord (i VI III VII in D minor), so the search is always in key; only contradictions clash.
// The groove follows the struggle: how many contradictions in the last bar sets the drums, the bass and how far the pad's filter opens.
import { STEP, BAR, SWD, at, stepsAt, last, type Puzzle } from "./score";

export const SR = 44100, CH = 0.25, CHN = SR * CH;
const TAU = 2 * Math.PI;
const NZ = new Float32Array(1 << 16); { let x = 0x9E3779B9; for (let i = 0; i < NZ.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; NZ[i] = (x >>> 0) / 2 ** 31 - 1; } }
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const SCALE = [0, 2, 3, 5, 7, 8, 10], PROG = [0, 5, 2, 6]; export const KEY = 50;
export const deg = (d: number) => SCALE[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
export const chord = (T: number) => PROG[Math.floor(T / BAR) & 3];
/** Switch v's note in chord c: its tone of the chord from v, the octave from v and its value. */
export const note = (v: number, c: number) => { const a = Math.abs(v) - 1; return KEY + 12 + deg(c + 2 * (a & 3)) + 12 * ((a >> 2) % 2) + (v > 0 ? 12 : 0); };
/** How hard the search is fighting at T (0..1): contradictions in the last bar. */
export function struggle(T: number) {
  const { p } = at(T); let c = 0;
  for (let i = last(p, T); i >= 0 && p.t[i] > T - BAR; i--) if (p.ev[i].k == 2) c++;
  return Math.min(1, c / 5);
}
/** Where in its puzzle T is: 0 the rules appearing, 1 searching, 2 solved, 3 proved impossible. */
export function phase(p: Puzzle, T: number) { return T < p.ts ? 0 : T < p.te ? 1 : p.ok ? 2 : 3; }

type Voice = { kind: number; f: number; t: number; a: number; pan: number; e: number; dk: number; g: number; ph: number; ph2: number; lp: number; rv: number; hold: number; f2: number; P?: Float64Array };
// The piano (kind 10), laid under the melody an octave down: three strings a note, a hair out of tune with each other so they beat, each with
// 6 partials stretched the way a stiff string stretches them (inharmonicity B), the high ones dying first; a felt hammer's thump at the start.
// Each partial is a rotating phasor (no sin per sample): P holds [re, im, cos, sin, amp, decay] for each of the 18.
const PN = 6, PS = 3, PB = .00035;
/** The synth: a continuous stream from time `from` (on the 32nd grid), a quarter second at a time. Same input, same samples, every run. */
export class Synth {
  // dl: how late this step's voices start (the swing)
  dl = 0; i = 0; step = -1; vs: Voice[] = []; s0: number; st = 0; ph = 0;
  pad = new Float64Array(8); padF = [0, 0, 0, 0]; plp = [0, 0];
  cl = [1557, 1617, 1491, 1422].map(n => new Float32Array(n)); cr = [1580, 1640, 1514, 1445].map(n => new Float32Array(n)); cp = [0, 0, 0, 0]; cd = [0, 0, 0, 0];
  al = [new Float32Array(225), new Float32Array(556)]; ap = [0, 0];
  constructor(from = 0) { this.s0 = Math.round(from / STEP); }
  /** kind 0 bell, 1 pluck, 2 bass, 3 kick, 4 clap, 5 hat, 6 boom, 7 stab, 8 glide, 9 tick; dec: seconds to 1/e; hold: seconds before it decays */
  /** A piano note: midi m, loudness a */
  piano(m: number, a: number, pan: number) {
    const f = mtof(m), P = new Float64Array(PN * PS * 6), t1 = Math.min(6, 2.6 * Math.sqrt(220 / f));
    for (let n = 1, k = 0; n <= PN; n++) for (let st = 0; st < PS; st++, k += 6) {
      const fn = n * f * Math.sqrt(1 + PB * n * n) * (1 + (st - 1) * .0007), w = TAU * fn / SR;
      P[k] = 1; P[k + 1] = 0; P[k + 2] = Math.cos(w); P[k + 3] = Math.sin(w);
      P[k + 4] = (fn < SR * .45 ? 1 : 0) * Math.pow(n, -1.25) * (n == 2 ? 1.15 : 1) / PS; P[k + 5] = Math.exp(-1 / (SR * t1 / (1 + .55 * (n - 1)))); }
    this.vs.push({ kind: 10, f, f2: 0, t: -this.dl, a, pan, e: 1, dk: Math.exp(-1 / (SR * t1)), g: 1, ph: 0, ph2: 0, lp: 0, rv: .55, hold: 0, P });
  }
  v(kind: number, m: number, a: number, pan: number, dec: number, rv: number, hold = 0, m2 = m) {
    this.vs.push({ kind, f: mtof(m), f2: mtof(m2), t: -this.dl, a, pan, e: 1, dk: Math.exp(-1 / (dec * SR)), g: 1, ph: 0, ph2: 0, lp: 0, rv, hold });
  }
  schedule(s: number) {
    this.dl = s & 1 ? SWD : 0; // an off-beat 32nd: everything it plays starts late
    const T = s * STEP, { p } = at(T), c = chord(T), ph = phase(p, T), sb = s % 32, beat = sb % 8 == 0, x = this.st;
    // the search's steps
    for (const { e, p: q, i } of stepsAt(s)) {
      if (e.k == 0) { this.v(0, note(e.v, c), .46, (Math.abs(e.v) % 5 - 2) * .2, .85, .5); this.piano(note(e.v, c) - 12, .5, (Math.abs(e.v) % 5 - 2) * .2); }
      else if (e.k == 1) { this.v(1, note(e.v, c), .34, (Math.abs(e.v) % 5 - 2) * .25, .42, .4); this.piano(note(e.v, c) - 12, .32, (Math.abs(e.v) % 5 - 2) * .25); }
      else if (e.k == 2) { for (const l of q.cl[e.c]) this.v(7, KEY + 12 + deg(Math.abs(l) % 14) + 1, .19, (Math.abs(l) % 3 - 1) * .5, .5, .35); this.v(4, 0, .4, 0, .12, .4); }
      else if (e.k == 3) this.v(8, note(e.v, c), .32, 0, .5, .45, 0, note(e.v, c) - 19);
      else if (e.k == 4) { // the check: one pass over every rule, a rising tick per rule, across one beat; then the answer
        for (let r = 0; r < q.m; r++) { const d = Math.floor(r / q.m * 14); this.vs.push({ kind: 9, f: mtof(KEY + 24 + deg(d)), f2: 0, t: -r / q.m * BAR / 4 - this.dl, a: .07, pan: r / q.m - .5, e: 1, dk: Math.exp(-1 / (.05 * SR)), g: 1, ph: 0, ph2: 0, lp: 0, rv: .5, hold: 0 }); }
        this.v(6, 0, .9, 0, .9, .8, .5);
        const on = q.answer.map((a, v) => a > 0 ? v : 0).filter(v => v).slice(0, 6);
        for (const v of on) { this.v(0, note(v, chord(T + BAR / 4)), .14, (v % 5 - 2) * .2, 1.6, .7, .5); this.piano(note(v, chord(T + BAR / 4)) - 12, .3, (v % 5 - 2) * .2); }
      }
      else { this.v(6, 0, 1, 0, 1.4, .9); for (const d of [0, 1, 3]) this.v(7, KEY - 12 + d, .16, 0, 1.2, .5); }
    }
    // the groove
    const on = T > BAR, solved = ph == 2 && T - p.te < BAR;
    if (on && beat && !(ph == 3 && T - p.te < BAR)) this.v(3, 0, .28 + .3 * x, 0, .14, 0);
    if (on && x > .35 && (sb == 8 || sb == 24)) this.v(4, 0, .2 + .18 * x, .1, .16, .35);
    if (on && sb % (x > .5 ? 2 : 4) == 2) this.v(5, 0, .04 + .06 * x, .25, .03, 0);
    const root = KEY - 12 + deg(c);
    if (on && (x > .3 ? sb % 4 == 0 : sb % 16 == 0)) this.v(2, root + (x > .6 && sb % 8 == 4 ? 12 : 0), .3, 0, x > .3 ? .18 : .9, 0);
    if (solved && sb == 0) this.v(2, root, .5, 0, 1.4, 0);
    if (sb == 0) this.padF = [0, 2, 4, 6].map(d => mtof(KEY + deg(c + d)));
  }
  render(L: Float32Array, R: Float32Array) {
    const dt = 1 / SR;
    for (let j = 0; j < L.length; j++, this.i++) {
      const s = this.s0 + Math.floor(this.i * dt / STEP);
      if (s != this.step) { this.step = s; this.st += (struggle(s * STEP) - this.st) * .25; this.schedule(s); }
      let l = 0, r = 0, w = 0;
      for (let k = this.vs.length - 1; k >= 0; k--) {
        const o = this.vs[k]; o.t += dt; if (o.t < 0) continue;
        const e = o.e; let y = 0;
        if (o.kind == 0) { o.ph += o.f * dt; y = Math.sin(TAU * o.ph + 1.2 * e * Math.sin(TAU * 2 * o.ph)) * e * Math.min(1, o.t * 300); }
        else if (o.kind == 1) { o.ph = (o.ph + o.f * dt) % 1; o.lp += (.05 + .3 * e) * (2 * o.ph - 1 - o.lp); y = o.lp * e * 1.3; }
        else if (o.kind == 2) { o.ph = (o.ph + o.f * dt) % 1; o.lp += .08 * (2 * o.ph - 1 - o.lp); y = (o.lp * .4 + .8 * Math.sin(TAU * o.ph)) * e * Math.min(1, o.t * 200); }
        else if (o.kind == 3) { o.ph += (45 + 110 * o.g) * dt; y = Math.sin(TAU * o.ph) * e; o.g *= .9993; }
        else if (o.kind == 4) { const n = NZ[(this.i * 3 + k) & 65535]; o.lp += .35 * (n - o.lp); y = (n - o.lp) * e; }
        else if (o.kind == 5) { const n = NZ[(this.i * 7 + k * 31) & 65535]; o.lp += .6 * (n - o.lp); y = (n - o.lp) * e * .65; }
        else if (o.kind == 6) { o.ph += (30 + 45 * o.g) * dt; y = Math.sin(TAU * o.ph) * e * 1.1 + NZ[(this.i * 5) & 65535] * o.g * .2; o.g *= .9996; }
        else if (o.kind == 7) { o.ph = (o.ph + o.f * dt) % 1; o.ph2 = (o.ph2 + o.f * 1.013 * dt) % 1; y = Math.tanh(3 * (o.ph + o.ph2 - 1)) * e; }
        else if (o.kind == 8) { o.ph += (o.f2 + (o.f - o.f2) * e * e) * dt; y = Math.sin(TAU * o.ph) * e; }
        else if (o.kind == 10) { const P = o.P!; for (let q = 0; q < P.length; q += 6) { const re = P[q], im = P[q + 1]; P[q] = re * P[q + 2] - im * P[q + 3]; P[q + 1] = re * P[q + 3] + im * P[q + 2]; y += P[q + 1] * P[q + 4]; P[q + 4] *= P[q + 5]; }
          y = y * Math.min(1, o.t * 600) + NZ[(this.i * 11 + k * 7) & 65535] * Math.exp(-o.t * 500) * .25; } // the strings, struck (a 2 ms rise), and the hammer's thump
        else { o.ph += o.f * dt; y = Math.sin(TAU * o.ph) * e; }
        y *= o.a; l += y * (1 - o.pan); r += y * (1 + o.pan); w += y * o.rv;
        if (o.t > o.hold) o.e *= o.dk;
        if (o.e < 2e-3) { this.vs[k] = this.vs[this.vs.length - 1]; this.vs.pop(); }
      }
      // the pad: the bar's chord on detuned saws, through a lowpass the struggle opens
      let px = 0; for (let q = 0; q < 8; q++) { const f = this.padF[q & 3]; if (!f) continue; this.pad[q] = (this.pad[q] + f * (q < 4 ? 1.003 : .997) * dt) % 1; px += 2 * this.pad[q] - 1; }
      const cut = Math.min(.5, (250 + 2200 * this.st) / SR * TAU); this.plp[0] += cut * (px - this.plp[0]); this.plp[1] += cut * (this.plp[0] - this.plp[1]);
      const pad = this.plp[1] * .03 * Math.min(1, this.i / SR / 2); l += pad; r += pad; w += pad * 1.5;
      // the reverb: four damped combs and two allpasses (Schroeder), shared, spread a little
      let wl = 0;
      for (let q = 0; q < 4; q++) { const a = this.cl[q], p = this.cp[q], y = a[p]; this.cd[q] += .3 * (y - this.cd[q]); a[p] = w * .1 + this.cd[q] * .84; this.cp[q] = (p + 1) % a.length; wl += y * (q & 1 ? 1.15 : .85); }
      for (let q = 0; q < 2; q++) { const a = this.al[q], p = this.ap[q], y = a[p]; a[p] = wl + y * .5; wl = y - wl * .5; this.ap[q] = (p + 1) % a.length; }
      const wr = this.cl[1][this.cp[1]] * .5 + wl * .5;
      L[j] = .45 * Math.tanh((l * .6 + wl * .5) * .6); R[j] = .45 * Math.tanh((r * .6 + wr * .5) * .6);
    }
  }
}
