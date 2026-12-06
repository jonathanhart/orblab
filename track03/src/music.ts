// Track 03's music, synthesized live and for ever, in step with the flight (flight.ts). 120 bpm: a doorway's dance (28 s) is 14 bars.
// The two lovers are two voices. The Mandelbrot voice plays the orbit of the doorway's c (0, c, c*c + c, ...); the Julia voice plays the
// orbit of a point beside c, as far from it as the view is wide. Wide, the two orbits part at once and the voices go their own ways;
// diving, the Julia orbit shadows c's for longer and longer; at the kiss they sing in unison, because there the two sets are one.
// A note's pitch is where its orbit point lies: its angle picks the chord tone, its distance from 0 the octave.
// Around them: the groove follows the dance (a build on the dive, a drop for the kiss, all in on the plunge, a breakdown on the pull back),
// a pad on the chords, a bass, risers on the zoom, and a reverb. Every doorway is in its own key.
import { meeting, door, keys, mix, SEED, CYC, T0, ss, type C } from "./flight";
/** The music keeps its own clock, whatever the picture does: its doorway changes every 28 s, and the Julia voice's distance from c follows
 *  the zoom the music was written against (the published 28 s dance), so the slower picture never slows the melody. */
function musicView(T: number): [C, number] {
  const mt = meeting(T), lm = Math.log(Math.hypot(...mt.A.m));
  if (T < 40) return [T < T0 ? mt.B.c0 : door(0), .6 * Math.exp(lm)]; // the meeting (40 .. 43: handing over to the dance, as the picture did)
  const n = Math.floor((T - T0) / CYC), u = T - T0 - n * CYC;
  const ld = keys([[0, Math.log(1.5)], [1.5, Math.log(1.4)], [9, Math.log(2.5e-3)], [10.5, Math.log(1.6e-3)], [14, Math.log(2e-5)], [15, Math.log(1.6e-5)], [20, Math.log(4e-3)], [23.5, Math.log(1.5)], [CYC, Math.log(1.5)]], u);
  return [door(n), .6 * Math.exp(mix(lm, ld, ss(40, 43, T)))];
}

export const SR = 44100, STEP = 0.125, CH = 0.25, CHN = SR * CH; // a 16th at 120 bpm; the audio is made a quarter second at a time
const TAU = 2 * Math.PI;
const NZ = new Float32Array(1 << 16); { let x = 0x9E3779B9; for (let i = 0; i < NZ.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; NZ[i] = (x >>> 0) / 2 ** 31 - 1; } }
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const SCALE = [0, 2, 3, 5, 7, 8, 10], PROG = [0, 5, 2, 6, 3, 4, 6], KEYS = [0, 5, -2, 3, -4, 1, -5]; // minor; i VI III VII iv v VII, a chord per 4 s; a key per doorway
const deg = (d: number) => SCALE[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);

/** Where the music is at time T: the doorway, the place in its dance, the key, the chord, and how much of each section is sounding. */
function where(T: number) {
  const n = T < T0 ? 0 : Math.floor((T - T0) / CYC), u = T < T0 ? T - T0 : T - T0 - n * CYC;
  const key = 50 + KEYS[(n + SEED % 7) % KEYS.length], // the seed starts the key walk somewhere else
    slot = T < T0 ? Math.floor(((T - T0) / 4 % 7 + 7) % 7) : Math.min(6, Math.floor(u / 4)), chord = PROG[slot];
  const build = T < T0 ? 0 : ss(5, 6, u) * (1 - ss(8.6, 9, u)), kiss = T < T0 ? 0 : ss(8.8, 9.1, u) * (1 - ss(10.3, 10.6, u));
  const full = T < T0 ? 0 : ss(10.4, 10.6, u) * (1 - ss(14.8, 15.2, u)), brk = T < T0 ? 0 : ss(14.8, 15.2, u) * (1 - ss(19.3, 19.7, u));
  const intro = T < T0 ? ss(0, 3, T) : 1; // the music flows from the first seconds and never stops
  return { n, u, key, chord, build, kiss, full, brk, calm: Math.max(0, 1 - build - kiss - full - brk), intro };
}
/** The note for orbit point z over the chord: its angle picks the chord tone, its distance from 0 the octave. */
function pitch(z: C, key: number, chord: number) {
  const tone = Math.floor((Math.atan2(z[1], z[0]) / TAU + .5) * 4) % 4, r = Math.hypot(z[0], z[1]);
  return key + 12 + deg(chord + 2 * tone) + (r < .35 ? 12 : r > 1.25 ? -12 : 0);
}
/** The first k points of the orbit of z0 under z*z + c (escaped points stay put, far out). */
function orbit(z0: C, c: C, k: number) {
  const o: C[] = []; let z = z0;
  for (let i = 0; i < k; i++) { o.push(z); if (z[0] * z[0] + z[1] * z[1] < 1e4) z = [z[0] * z[0] - z[1] * z[1] + c[0], 2 * z[0] * z[1] + c[1]]; }
  return o;
}

/** The lovers' notes on step s (-1: none), and how loud: shared by the synth and by the picture (each note lights its own bulbs).
 *  Each bar starts both orbits again, so c's preperiod comes back as a pickup and its cycle as the ostinato. */
export function melody(s: number, from = 0) {
  const T = from + s * STEP, w = where(T), [c, eps] = musicView(T);
  const k = Math.min(16, (s % 16) + 1), bar = Math.floor(s / 16), th = w.n * 1.3 + bar * .9 + (SEED % 1000) * .37; // where beside c the Julia voice's point sits: turned by the seed
  const vIn = w.intro * (T < T0 ? ss(1.5, 5, T) : 1), jIn = T < T0 ? ss(8, 12, T) : 1; // the Julia voice comes in as its set does
  if (w.kiss > .5) { if (s % 2) return { m: -1, j: -1, am: 0, aj: 0 }; const m = pitch(orbit([0, 0], c, 17)[k], w.key, w.chord); return { m, j: m, am: .22, aj: .18 }; } // the kiss: in unison
  if (s % (w.full + w.build > .5 ? 1 : 2)) return { m: -1, j: -1, am: 0, aj: 0 }; // 16ths on the dive and the plunge, 8ths otherwise
  const mo = orbit([0, 0], c, 17), jo = orbit([c[0] + eps * Math.cos(th), c[1] + eps * Math.sin(th)], c, 17);
  return { m: pitch(mo[k], w.key, w.chord), j: pitch(jo[k], w.key, w.chord), am: .32 * vIn, aj: .26 * vIn * jIn };
}
/** The kick on step s (0: none) and the boom (the kiss lands on one, the plunge on another): shared by the synth and the picture's pulse. */
export function kick(s: number, from = 0) {
  const T = from + s * STEP, w = where(T), b16 = s % 16, beat = b16 % 4 == 0;
  const boom = T >= T0 && Math.abs(w.u - 9) < STEP / 2 ? 1 : T >= T0 && Math.abs(w.u - 10.5) < STEP / 2 ? .8 : 0;
  let k = 0;
  if (w.full > .5) k = beat ? 1 : 0;
  else if (w.build > .5) k = w.u > 7 && beat ? .55 : w.u > 7.8 && s % 2 == 1 ? .3 : 0; // the build lifts, it doesn't blast
  else if (w.brk > .5) k = beat ? .55 * Math.max(.35, 1 - (w.u - 15) / 3) : 0;
  else if (T > 3) k = b16 == 0 || b16 == 8 ? .35 * w.intro : 0;
  return { k, boom };
}
/** How much is going on at time T (0 calm .. 1 the plunge): how wildly the fibres wave. */
export function energy(T: number) { const w = where(T); return w.intro * (.25 * w.calm + .7 * w.build + .5 * w.kiss + 1 * w.full + .55 * w.brk); }
/** Harmony as colour: each chord (i VI III VII iv v VII) turns the palette its own way round the wheel; the change glides over .4 s
 *  (a circular mean of the last .4 s of chords), so a new chord repaints the fabric without a jump. */
const CHORD_HUE = [0, 2.2, 4.1, 1.1, 3.2, 5.3, 1.1];
export function chordHue(T: number) {
  let x = 0, y = 0;
  for (let i = 0; i < 9; i++) { const w = where(T - i * .05), h = CHORD_HUE[PROG.indexOf(w.chord)] ?? 0; x += Math.cos(h); y += Math.sin(h); }
  return Math.atan2(y, x);
}
type Voice = { kind: number; f: number; t: number; a: number; pan: number; dk: number; e: number; g: number; gk: number; ph: number; lp: number; rv: number; gate: number; ai: number; sus: number; rk: number };
/** The melodic voices' ADSR: attack (s), decay (s, to 1/e of the way down to sustain), sustain (level), release (s, to 1/e).
 *  The Mandelbrot bell, the Julia pluck, the bass. */
const ADSR = [[.03, .35, .4, .3], [.02, .28, .35, .25], [.025, .3, .7, .15]];
/** The synth: a continuous stream from time `from`, rendered a block at a time. Same input, same samples, every run. */
export class Synth {
  i = 0; step = -1; vs: Voice[] = []; from: number; w = where(0);
  // pad: two chords crossfading; filters; the reverb's lines
  pad = [0, 0, 0, 0, 0, 0, 0, 0]; padF: number[] = []; padOld: number[] = []; padX = 1; plp = [0, 0]; plb = [0, 0];
  rz = [0, 0]; rzb = [0, 0];
  cl = [1557, 1617, 1491, 1422].map(n => new Float32Array(n)); cr = [1580, 1640, 1514, 1445].map(n => new Float32Array(n)); cp = [0, 0, 0, 0]; cpr = [0, 0, 0, 0]; cd = [0, 0, 0, 0, 0, 0, 0, 0];
  al = [new Float32Array(225), new Float32Array(556)]; ar = [new Float32Array(248), new Float32Array(579)]; ap = [0, 0, 0, 0];
  constructor(from = 0) { this.from = from; }
  /** A note: its amplitude decays by dk each sample (dec seconds to 1/e), its second envelope by gk. */
  note(kind: number, m: number, a: number, pan: number, dec: number, rv: number) {
    // drums: one exponential decay (and a second for pitch); melodic voices: the ADSR, held for .6 of dec, then released
    const per = [1, 1, 1, 1 / 7, 1 / 18, 1 / 60, 1 / 1.6][kind], sec = [1, 1, 1, 1 / 28, 1, 1, 1 / 6][kind], env = ADSR[kind];
    this.vs.push({ kind, f: mtof(m), t: 0, a, pan, dk: Math.exp(-1 / ((env ? env[1] : per) * SR)), e: env ? 0 : 1, g: 1, gk: Math.exp(-1 / (sec * SR)), ph: 0, lp: 0, rv,
      gate: env ? dec * .6 : 0, ai: env ? 1 / (env[0] * SR) : 0, sus: env ? env[2] : 0, rk: env ? Math.exp(-1 / (env[3] * SR)) : 0 });
  }
  /** What starts on step s (a 16th). */
  schedule(s: number) {
    const T = this.from + s * STEP, w = where(T), b16 = s % 16, beat = b16 % 4 == 0;
    // the chord: the pad turns to it when it changes
    const pf = [0, 2, 4, 6].map(d => mtof(w.key + deg(w.chord + d)));
    if (pf[0] != this.padF[0]) { this.padOld = this.padF.length ? this.padF : pf; this.padF = pf; this.padX = 0; }
    const mel = melody(s, this.from), kiss = w.kiss > .5;
    if (mel.m >= 0) this.note(0, mel.m, mel.am, kiss ? -.15 : -.35, kiss ? 1.1 : .55 + .3 * w.calm, kiss ? .45 : .4);
    if (mel.j >= 0) this.note(1, mel.j, mel.aj, kiss ? .15 : .35, kiss ? 1.1 : .45 + .3 * w.calm, kiss ? .45 : .4);
    // bass: a note per chord when calm, 8ths on the dive and the plunge (octaves on the off-beats in the plunge), halves in the breakdown
    const root = w.key - 12 + deg(w.chord);
    if (w.full > .5) { if (s % 2 == 0) this.note(2, root + (s % 4 == 2 ? 12 : 0), .5, 0, .22, 0); }
    else if (w.build > .5) { if (s % 2 == 0) this.note(2, root, .35 + .3 * ((w.u - 5) / 4), 0, .2, 0); }
    else if (w.brk > .5) { if (b16 % 8 == 0) this.note(2, root, .4, 0, 1.2, 0); }
    else if (w.kiss > .5) { if (b16 == 0) this.note(2, root, .4, 0, 1.6, 0); }
    else if (s % 8 == 0) this.note(2, root, .35 * w.intro, 0, 1.4, 0); // calm: a bass note every half bar, so it never thins out
    // drums
    const kk = kick(s, this.from); if (kk.k) this.note(3, 0, kk.k, 0, 0, 0); if (kk.boom) this.note(6, 0, kk.boom, 0, 0, .8 - .3 * (kk.boom < 1 ? 1 : 0));
    if (w.full > .5) { if (b16 == 4 || b16 == 12) this.note(4, 0, .55, 0, 0, .3); if (s % 2 == 1) this.note(5, 0, .3 + .15 * (s % 4 == 2 ? 1 : 0), .2, 0, 0); }
    else if (w.build > .5) { this.note(5, 0, .06 + .1 * (w.u - 5) / 4, -.2, 0, 0); }
    else if (w.brk > .5) { if (s % 2 == 1) this.note(5, 0, .14, .2, 0, 0); }
    else if (T > 3) { if (s % 2 == 1) this.note(5, 0, .1 * w.intro, .2, 0, 0); } // calm: a soft pulse keeps it moving
  }
  /** Render the next block into L and R. */
  render(L: Float32Array, R: Float32Array) {
    const dt = 1 / SR;
    for (let j = 0; j < L.length; j++, this.i++) {
      const s = Math.floor(this.i * dt / STEP);
      if (s != this.step) { this.step = s; this.schedule(s); }
      if ((this.i & 63) == 0) this.w = where(this.from + this.i * dt);
      const w = this.w;
      let l = 0, r = 0, sl = 0, sr = 0;
      for (let v = this.vs.length - 1; v >= 0; v--) {
        const o = this.vs[v], e = o.e; let x = 0;
        if (o.kind == 0) { o.ph += o.f * dt; x = Math.sin(TAU * o.ph + 1.3 * e * Math.sin(TAU * 2 * o.ph)) * e; } // the Mandelbrot voice: a soft FM bell
        else if (o.kind == 1) { o.ph = (o.ph + o.f * dt) % 1; o.lp += (.04 + .28 * e) * ((2 * o.ph - 1) - o.lp); x = o.lp * e * 1.4; } // the Julia voice: a warm, dark plucked saw
        else if (o.kind == 2) { o.ph = (o.ph + o.f * dt) % 1; o.lp += .08 * ((2 * o.ph - 1) - o.lp); x = (o.lp * .4 + .8 * Math.sin(TAU * o.ph)) * e; } // bass, rounder
        else if (o.kind == 3) { o.ph += (45 + 110 * o.g) * dt; x = Math.sin(TAU * o.ph) * o.e * .9; } // kick, soft, no click
        else if (o.kind == 4) { const n = NZ[(this.i * 3 + v) & 65535]; o.lp += .35 * (n - o.lp); x = (n - o.lp) * o.e; } // clap
        else if (o.kind == 5) { const n = NZ[(this.i * 7 + v * 31) & 65535]; o.lp += .6 * (n - o.lp); x = (n - o.lp) * o.e * .65; } // hat
        else { o.ph += (32 + 40 * o.g) * dt; x = Math.sin(TAU * o.ph) * o.e * 1.1 + NZ[(this.i * 5) & 65535] * o.g * .25; } // boom
        x *= o.a; o.t += dt; o.g *= o.gk;
        if (o.ai == 0) o.e *= o.dk; // drums
        else if (o.t * SR * o.ai < 1) o.e = o.t * SR * o.ai; // attack: a straight rise
        else if (o.t < o.gate) o.e = o.sus + (o.e - o.sus) * o.dk; // decay towards sustain while held
        else o.e *= o.rk; // release
        l += x * (1 - o.pan) * .7; r += x * (1 + o.pan) * .7; sl += x * o.rv; sr += x * o.rv;
        if (o.e < 2e-3 && (o.ai == 0 || o.t > o.gate)) { this.vs[v] = this.vs[this.vs.length - 1]; this.vs.pop(); }
      }
      // the pad: four saws per chord, two detuned, crossfading to a new chord over a second, through a lowpass that opens on the dive
      this.padX = Math.min(1, this.padX + dt);
      const pv = (.16 * w.calm + .1 * w.build + .18 * w.kiss + .07 * w.full + .22 * w.brk) * w.intro;
      let px = 0; const nf = this.padF, of = this.padOld, gx = this.padX;
      for (let q = 0; q < 4 && nf.length; q++) {
        this.pad[q * 2] = (this.pad[q * 2] + nf[q] * 1.003 * dt) % 1; px += (2 * this.pad[q * 2] - 1) * gx;
        if (gx < 1) { this.pad[q * 2 + 1] = (this.pad[q * 2 + 1] + of[q] * 1.003 * dt) % 1; px += (2 * this.pad[q * 2 + 1] - 1) * (1 - gx); }
      }
      for (let q = 0; q < 4; q++) if (this.padF[q]) { this.cd[q] = (this.cd[q] + this.padF[q] * .997 * dt) % 1; px += (2 * this.cd[q] - 1) * this.padX; }
      const cut = Math.min(.5, (300 + 2500 * w.build + 1800 * w.kiss + 600 * w.brk) / SR * TAU);
      this.plp[0] += cut * (px - this.plp[0]); this.plp[1] += cut * (this.plp[0] - this.plp[1]);
      const pad = this.plp[1] * pv * .25; l += pad; r += pad; sl += pad * 1.2; sr += pad * 1.2;
      // risers: noise through a band that climbs over the dive and falls over the pull back
      const ru = w.build > 0 ? (w.u - 5) / 4 : w.brk > 0 ? 1 - (w.u - 15) / 4.5 : -1;
      if (ru >= 0) {
        const f = 200 * Math.pow(40, Math.min(1, ru)), g = Math.min(.9, f / SR * TAU), n = NZ[(this.i * 11) & 65535];
        this.rz[0] += g * (n - this.rz[0] - this.rz[1] * .3); this.rz[1] += g * this.rz[0];
        const x = this.rz[0] * .22 * (w.build * ru + w.brk * (1 - ru) * .7); l += x; r += x * .8; sl += x * .5; sr += x * .5;
      }
      // the reverb: four damped combs and two allpasses a side (Schroeder), the right side's lines a little longer
      let wl = 0, wr = 0;
      for (let q = 0; q < 4; q++) {
        const a = this.cl[q], p = this.cp[q], y = a[p]; this.cd[4 + q] += .3 * (y - this.cd[4 + q]); a[p] = sl * .12 + this.cd[4 + q] * .84; this.cp[q] = (p + 1) % a.length; wl += y;
        const b = this.cr[q], pr = this.cpr[q], yr = b[pr]; b[pr] = sr * .12 + yr * .84 * .985 + 0; this.cpr[q] = (pr + 1) % b.length; wr += yr;
      }
      for (let q = 0; q < 2; q++) {
        const a = this.al[q], p = this.ap[q], y = a[p]; a[p] = wl + y * .5; wl = y - wl * .5; this.ap[q] = (p + 1) % a.length;
        const b = this.ar[q], pr = this.ap[2 + q], yr = b[pr]; b[pr] = wr + yr * .5; wr = yr - wr * .5; this.ap[2 + q] = (pr + 1) % b.length;
      }
      L[j] = .4 * Math.tanh((l + wl * .45) * .55); R[j] = .4 * Math.tanh((r + wr * .45) * .55); // gentle: less drive, more room; the output at .4 (20% down, then half again)
    }
  }
}
