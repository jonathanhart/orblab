// bun demo/tools/eqcheck.ts
// Proves demo/EQUATIONS.md against the code. Every equation in that document is written out again here, independently, from the document (not copied
// from sim.ts), and the sim is run for the whole 90 s (5400 ticks) with each prediction compared with what it actually did. Exit code 1 if anything differs.
//   planes     k(c) and n(k) against planeOf / planeNote over a sweep
//   beads      the lattice, the flowing net, the pattern v, the radius, the rotation and the brightness of all 1404 beads, every tick, against the sim's numbers
//   listening  the orb's band energies and the kick-ripple trigger
//   crossings  the voice rule, the velocity, "the 3 loudest per axis per 16th": which bead notes sound, step by step, with their pitch, velocity, pan and depth
//   clock      every note on the grid round(48000 (j+1) 3/26)
//   bass       d = k(x of the swim centre) mod 7, n = 36 + s_d; the field heading turns the short way, eased by the smootherstep
//   chords     the Rhodes: deg, n, the 0.3 / 0.1 hysteresis, the velocity, on every beat; the four waves and the pivot against the document's closed forms
//   kick       times, velocities, durations
//   shader     the constants quoted in the document are the ones in hex.glsl
// It reads sim.ts as text and writes a copy with a few names exported into demo/dist/.eqcheck (gitignored); sim.ts itself is untouched.
import { mkdir } from "node:fs/promises";

const src = import.meta.dir + "/../src", out = import.meta.dir + "/../dist/.eqcheck";
await mkdir(out, { recursive: true });
await Bun.write(`${out}/score.ts`, await Bun.file(`${src}/score.ts`).text());
await Bun.write(`${out}/sim.ts`, (await Bun.file(`${src}/sim.ts`).text()) + "\nexport { SEQ, IT, AUD, SC, planeOf, planeNote, fieldWaves, fieldPivot, KEY_STEP };\n");
const sim: any = await import(`${out}/sim.ts`);
const { SCORE } = await import(`${out}/score.ts`);
const hex = await Bun.file(`${src}/hex.glsl`).text();

let bad = 0;
const check = (name: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "   " + detail : ""}`); if (!ok) bad++; };
const SR = 48000, TAU = 2 * Math.PI, fract = (x: number) => x - Math.floor(x), clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// ---- the document's constants ----
const SC = [0, 2, 3, 5, 7, 8, 10], LEN = 7, N0 = [36, 60, 48], g = 0.5, TEMPO = 130, T16 = 60 / (4 * TEMPO), T0 = SCORE.t;
const kOf = (c: number) => { const oct = Math.floor(c / (6 * g)), semis = (c - oct * 6 * g) / (g / 2); let d = 0; for (let e = 0; e < LEN; e++) if (SC[e] <= semis) d = e; return LEN * oct + d; }; // 7 oct + max{ d : s_d <= semis }
const nOf = (a: number, k: number) => clamp(N0[a] + 12 * Math.floor(k / LEN) + SC[((k % LEN) + LEN) % LEN], 0, 127);
const swim = (t: number) => [1.7 * Math.sin(0.21 * t), 1.1 * Math.sin(0.17 * t + 1.3), 1.4 * Math.sin(0.13 * t + 2.1)]; // swim = 1
const pitch = (t: number) => 0.14 * Math.sin(0.23 * t) + 0.06 * Math.sin(0.61 * t + 2);
const pivot = (t: number) => { const C = swim(t), q = 0.82 - pitch(t); return [1.6 * C[0] + 0.48 / q, 1.6 * C[2] + 0.6 * t - 3.4 + 4 / q]; };
const Wi = (i: number, c: number[], t: number, H: number) => { const a = H + 1.73 * i + 0.6 * Math.sin(t * (0.05 + 0.03 * i) + 2.1 * i), k = 0.34 + 0.17 * i, w = (0.26 - 0.04 * i) * (i % 2 ? -1 : 1); return Math.sin(k * (c[0] * Math.cos(a) + c[1] * Math.sin(a)) + w * t + 1.7 * i); };

// ---------- the sim, tick by tick ----------
const rows = Math.max(4, Math.round(Math.sqrt(SCORE.S.count / 2))), cols = Math.max(4, Math.round(SCORE.S.count / rows)), NB = rows * cols;
const U = [[0.8, 0.6, 0], [-0.3, 0.5, 0.81], [0.1, -0.9, 0.42]].map(v => { const l = Math.hypot(...v); return v.map(c => c / l); });
sim.reset(); sim.first();
// ---------- planes ----------
{
  let rs = 12345; const r = () => (rs = (rs * 1664525 + 1013904223) >>> 0) / 4294967296;
  let ok = true;
  for (let i = 0; i < 200000; i++) { const c = (r() - 0.5) * 40; if (kOf(c) !== sim.planeOf(c)) { ok = false; break; } }
  check("k(c) = 7⌊c/6g⌋ + max{ d : s_d ≤ (c − 6g⌊c/6g⌋)/(g/2) }", ok, "200000 random c in [−20, 20]");
  ok = true;
  for (let k = -40; k <= 40; k++) for (let a = 0; a < 3; a++) if (nOf(a, k) !== sim.planeNote(a, k)) ok = false;
  check("n = clamp(n_0 + 12⌊k/7⌋ + s_(k mod 7), 0, 127)", ok, "k in [−40, 40], axes x y z");
}
check("LEN = 7 degrees (C minor, s = 0 2 3 5 7 8 10); the octave is 6g = 3; KEY_STEP = 2π/7", sim.SC.join() === SC.join() && sim.KEY_STEP === 0.8975979 && Math.abs(TAU / 7 - 0.8975979) < 1e-7);

const S = sim.S, SEQ = sim.SEQ, IT = sim.IT, AUD = sim.AUD, notes: number[][] = sim.notes;
check("lattice: 26 rows × 54 columns = 1404 beads", rows === 26 && cols === 54 && sim.beads() === 1404, `document ${rows}×${cols}, sim ${sim.beads()}`);

let errBead = 0, errBright = 0, errRaw = 0, errClock = 0, errW = 0, errPivot = 0, spawnBad = 0, spawns = 0, lowPrev = 0, lowAvg = 0, lastKick = -9;
const pk = new Int32Array(NB * 3).fill(-2147483648), pc = new Float32Array(NB * 3); // prevC is a Float32Array in the sim
const pend: Map<number, { vel: number; pan: number; z: number }>[] = [new Map(), new Map(), new Map()];
let steps = 0, beadWant = 0, beadGot = 0, stepBad = 0, tieBad = 0, firstBad = "", gridBad = 0, bassN = 0, bassBad = 0, bassFirst = "", turnBad = 0;
let turns = 0, kicks = 0, kickBad = 0, beats = 0, chordBad = 0, chordFirst = "", strikes = 0, held = 0;
const pendPan: Record<number, number[]> = {};
const keyOn = [false, false, false, false], keyNote = [0, 0, 0, 0], keyAt = [0, 0, 0, 0];
for (let tk = 0; tk < SCORE.ticks; tk++) {
  const pendBefore = pend.map(m => new Map(m)), stepBefore = SEQ.stepN, nBefore = notes.length, kickBefore = SEQ.kickT0, degBefore = SEQ.bassDeg;
  sim.tick(0);
  const t = S.t;
  errClock = Math.max(errClock, Math.abs(t - (T0 + (tk + 1) / 60)));
  // -- listening: the band energies the beads glow with, and when a kick ripple is dropped
  { const beat = 60 / S.tempo, ph = (t - kickBefore) / beat, kickOn = ph < 1.5, cutoff = 0.4 + 0.25 * Math.sin(t * 0.9) + 0.1 * Math.sin(t * 2.7);
    for (let b = 0; b < 48; b++) {
      const x = b / 48;
      errRaw = Math.max(errRaw, Math.abs(0.25 * Math.exp(-x * 3) + 0.9 * Math.exp(-(((x - cutoff) / 0.035) ** 2)) + (kickOn && x < 0.12 ? Math.exp(-ph * 9) : 0) + (kickOn && x > 0.8 ? 0.6 * Math.exp(-Math.abs(ph - 0.5) * 30) : 0) - AUD.raw[b]));
    }
    const low = (AUD.raw[0] + AUD.raw[1] + AUD.raw[2] + AUD.raw[3]) / 4, rise = low - lowPrev; lowPrev = low;
    const spawn = low > lowAvg * 1.3 && rise > 0.03 && low > 0.2 && t - lastKick > 0.22;
    if (spawn) { lastKick = t; spawns++; }
    lowAvg += (low - lowAvg) * Math.min(1, 3 / 60);
    if ((AUD.lastKick === t) !== spawn) spawnBad++; }
  // -- the beads, and the crossings this tick (applied to the pending set after the step below)
  const A = t * S.spin, ca = Math.cos(A), sa = Math.sin(A), cb = Math.cos(S.tilt), sb = Math.sin(S.tilt), C = swim(t);
  const cross: [number, number, number, number][] = [];
  for (let i = 0; i < NB; i++) {
    const r = Math.floor(i / cols), c = i % cols, th0 = TAU * c / cols, ph0 = Math.PI * (r + 0.5) / rows;
    const phi = ph0 + 0.2 * S.flow * Math.sin(3 * th0 + 1.6 * t), th = th0 + 0.25 * S.flow * Math.sin(2.5 * phi - 1.1 * t);
    const bx = Math.sin(phi) * Math.cos(th), by = Math.cos(phi), bz = Math.sin(phi) * Math.sin(th), tt = t * S.speed;
    const d = U.map(u => bx * u[0] + by * u[1] + bz * u[2]);
    const v = (Math.sin(S.freq * d[0] + 1.1 * tt) + Math.sin(S.freq * d[1] - 0.9 * tt) + Math.sin(S.freq * d[2] + 0.6 * tt)) / 3;
    const band = Math.min(47, Math.max(0, Math.floor((1 - phi / Math.PI) * 48))), e = AUD.bands[band];
    let rip = 0;
    for (const q of AUD.ripples) rip += Math.exp(-(((Math.acos(clamp(bx * q.o[0] + by * q.o[1] + bz * q.o[2], -1, 1)) - 2.2 * (t - q.t0)) / 0.18) ** 2)) * Math.exp(-1.2 * (t - q.t0));
    const spark = band > 48 * 0.72 && fract(Math.sin(i * 12.9898 + Math.floor(t * 14) * 78.233) * 43758.5453) < AUD.high * S.sparkle * 0.12 ? 1 : 0;
    const rho = 1 + S.bumps * v + 0.05 * S.bandGain * e + 0.08 * S.kickGain * rip;
    let B = Math.min(1.2, smooth(S.threshold - 0.12, S.threshold + 0.12, v) * S.patternMix + S.bandGain * 0.9 * e + S.kickGain * rip + spark);
    const x = bx * rho, y = by * rho, z = bz * rho, x1 = x * ca - z * sa, z1 = x * sa + z * ca, y2 = y * cb - z1 * sb, z2 = y * sb + z1 * cb;
    B *= z2 > 0 ? 1 - 0.55 * Math.min(1, z2) : 1;
    errBead = Math.max(errBead, Math.abs(x1 - IT[i * 4]), Math.abs(y2 - IT[i * 4 + 1]), Math.abs(z2 - IT[i * 4 + 2]));
    errBright = Math.max(errBright, Math.abs(B - IT[i * 4 + 3]));
    const voice = fract(i * 0.6180339887) < S.voices && IT[i * 4 + 3] > 0.3, w = [x1 + C[0], y2 + C[1], z2 + C[2]];
    for (let a = 0; a < 3; a++) {
      const k = kOf(w[a]), j = i * 3 + a;
      if (voice && pk[j] !== -2147483648 && k !== pk[j]) {
        const plane = Math.max(k, pk[j]), speed = Math.abs(w[a] - pc[j]) * 60, bright = IT[i * 4 + 3];
        cross.push([i, a, plane, Math.round(clamp(30 + 60 * Math.min(1, bright) + 40 * Math.min(1, speed / 2), 20, 127))]);
        pendPan[i * 3 + a] = [Math.round(clamp(x1, -1, 1) * 1000) / 1000, Math.round(clamp(z2, -1, 1) * 1000) / 1000];
      }
      pk[j] = k; pc[j] = w[a];
    }
  }
  // -- a step fired this tick
  if (SEQ.stepN !== stepBefore) {
    const j = stepBefore, fired = notes.slice(nBefore), at = Math.round(SR * (j + 1) * 3 / 26), tev = t - SEQ.acc; // the event's own time: the tick's clock less the overshoot
    steps++;
    const want: string[] = [], got: string[] = [];
    for (let a = 0; a < 3; a++)
      for (const [n, ev] of [...pendBefore[a].entries()].sort((p, q) => q[1].vel - p[1].vel).slice(0, S.poly)) want.push([a, n, ev.vel, Math.round(T16 * S.noteLen * SR), ev.pan, ev.z, at].join());
    for (const n of fired) if (n[1] < 3) got.push([n[1], n[2], n[3], n[4], n[5], n[6], n[0]].join());
    beadWant += want.length; beadGot += got.length;
    if (want.slice().sort().join("|") !== got.slice().sort().join("|")) {
      const key = (s: string) => s.split(",").filter((_, q) => q === 0 || q === 2).join(":"); // equal velocities may be ordered differently: compare (axis, velocity)
      if (want.map(key).sort().join() === got.map(key).sort().join()) tieBad++; else { stepBad++; firstBad ||= `step ${j}: want ${want.join(" ; ")}   got ${got.join(" ; ")}`; }
    }
    for (const n of fired) if (n[1] !== 4 && n[0] !== at) gridBad++;
    if (j % 16 === 0) { // the bass
      bassN++;
      const kb = kOf(swim(tev)[0]), dd = ((kb % LEN) + LEN) % LEN, bn = fired.find(n => n[1] === 3);
      if (!(bn && bn[2] === 36 + SC[dd] && bn[3] === Math.round(40 + 87 * S.bass) && bn[4] === Math.round(16 * T16 * 0.92 * SR) && bn[0] === at && SEQ.bassDeg === dd)) { bassBad++; bassFirst ||= `step ${j}: d ${dd}, bass ${bn}, sim d ${SEQ.bassDeg}`; }
      if (dd !== degBefore) { // the heading only turns when the degree changes
      const from = SEQ.keyFrom, delta = ((dd * 0.8975979 - from) % TAU + TAU + Math.PI) % TAU - Math.PI, dur = Math.max(1.2, S.keyTurn * Math.abs(delta) / Math.PI), u = 0.37;
      if (!(Math.abs(SEQ.keyTo - (from + delta)) < 1e-12 && Math.abs(SEQ.keyDur - dur) < 1e-12 && Math.abs(SEQ.bassKeyT0 - tev) < 1e-9)) turnBad++;
      if (Math.abs(sim.fieldKey(tev + u * dur) - (from + delta * (6 * u ** 5 - 15 * u ** 4 + 10 * u ** 3))) > 1e-12) turnBad++;
      turns++; }
    }
    const kk = fired.find(n => n[1] === 5), wantKick = j >= 64 && j % 4 === 0; // the kick
    if (!!kk !== wantKick || (kk && !(kk[2] === 36 && kk[3] === Math.round((j % 16 === 0 ? 127 : 108) * S.kick) && kk[4] === Math.round(T16 * 0.9 * SR) && kk[0] === at))) kickBad++;
    if (wantKick) kicks++;
    if (j % 4 === 0) { // the chords, on the beat
      beats++;
      const H = sim.fieldKey(tev), P = pivot(tev), W = sim.fieldWaves(sim.fieldPivot(tev), tev), d = SEQ.bassDeg;
      errPivot = Math.max(errPivot, Math.abs(P[0] - sim.fieldPivot(tev)[0]), Math.abs(P[1] - sim.fieldPivot(tev)[1]));
      for (let i = 0; i < 4; i++) {
        errW = Math.max(errW, Math.abs(Wi(i, sim.fieldPivot(tev), tev, H) - W[i]));
        const v = SEQ.keys[i], deg = d + 2 * (i + 1), note = Math.min(127, 48 + SC[deg % LEN] + 12 * Math.floor(deg / LEN));
        const on = keyOn[i] ? W[i] > 0.1 : W[i] > 0.3, strike = on && (!keyOn[i] || keyNote[i] !== note); // a changed pitch lets go, and strikes again if still above 0.3's held level
        let ok = !!v === on;
        if (ok && v) { ok = v.note === note; if (strike) { ok = ok && v.at === at && v.vel === Math.round(clamp((30 + 70 * W[i]) * S.keys, 20, 110)); strikes++; } else { ok = ok && v.at === keyAt[i]; held++; } }
        if (!ok) { chordBad++; chordFirst ||= `step ${j} voice ${i}: W ${W[i].toFixed(3)} was ${keyOn[i]} want ${on}/${note} got ${v ? JSON.stringify(v) : "off"}`; }
        keyOn[i] = !!v; keyNote[i] = v ? v.note : 0; keyAt[i] = v ? v.at : 0;
      }
    }
    pend.forEach(m => m.clear());
  }
  for (const [i, a, plane, vel] of cross) {
    const note = nOf(a, plane), prev = pend[a].get(note), [pan, z] = pendPan[i * 3 + a];
    if (!prev || prev.vel < vel) pend[a].set(note, { vel, pan, z });
  }
}

const tol = (x: number, e: number) => x < e;
check("clock: the sim's t is t_0 + k/60, t_0 = 1295/60 s", tol(errClock, 1e-9) && Math.abs(T0 - 1295 / 60) < 1e-9, `max error ${errClock.toExponential(1)} s over 5400 ticks, t_0 = ${T0}`);
check("clock: every bead, bass and kick note is at sample round(48000 (j+1) 3/26)", gridBad === 0 && steps === 779, `${steps} steps fired, ${gridBad} off the grid`);
check("listening: the 48 band energies and the kick-ripple trigger", tol(errRaw, 1e-6) && spawnBad === 0, `max error ${errRaw.toExponential(1)}; ${spawns} ripples, ${spawnBad} disagreements`);
check("beads: lattice, flow, pattern v, radius, spin and tilt reproduce the sim's rotated positions", tol(errBead, 1e-9), `all 1404 beads × 5400 ticks, max error ${errBead.toExponential(1)}`);
check("beads: brightness (pattern, bands, ripples, sparkle, front dimming)", tol(errBright, 1e-9), `max error ${errBright.toExponential(1)}`);
check("crossings: the bead notes of every 16th step (pitch, velocity, pan, depth) are the 3 loudest crossings per axis", stepBad === 0 && beadWant === beadGot, `${beadGot} bead notes in ${steps} steps; ${stepBad} steps differ${tieBad ? ", " + tieBad + " ordered differently among equal velocities" : ""}${firstBad ? "  FIRST: " + firstBad : ""}`);
check("bass: d = k(x_orb) mod 7, n = 36 + s_d, v = round(40 + 87·0.8), and the heading turns by the shortest way to d·0.8975979 (≈ 2π/7), eased by 6u⁵ − 15u⁴ + 10u³", bassBad === 0 && turnBad === 0 && bassN === 49, `${bassN} bass notes, ${turns} key turns${bassFirst ? "  FIRST: " + bassFirst : ""}`);
check("field: W_i (the four waves) and the pivot's closed form", tol(errW, 1e-9) && tol(errPivot, 1e-9), `W_i max error ${errW.toExponential(1)}, pivot ${errPivot.toExponential(1)}, ${beats} beats`);
check("chords: deg_i = d + 2(i+1), n_i, on above 0.3 and held above 0.1, v = round(clamp((30 + 70 W)·0.7, 20, 110))", chordBad === 0, `${beats} beats × 4 voices: ${strikes} strikes, ${held} holds${chordFirst ? "  FIRST: " + chordFirst : ""}`);
check("kick: from step 64 (bar 5, t = 7.5 s), every 4th step, n = 36, v = round(0.9·127) on the bar and round(0.9·108) between", kickBad === 0 && kicks === 179, `${kicks} kicks`);

// the constants the document quotes from hex.glsl
const has = (s: string) => hex.includes(s);
const quoted = [
  "float a = uKey * 0.8975979 + fi * 1.73 + 0.6 * sin(uT * (0.05 + 0.03 * fi) + fi * 2.1);",
  "float k = 0.34 + 0.17 * fi, w = (0.26 - 0.04 * fi) * (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0);",
  "return sin(dot(c, vec2(cos(a), sin(a))) * k + uT * w + fi * 1.7);",
  "h += (0.34 / (1.0 + 0.45 * fi)) * trainWave(fi, c);",
  "vec2 src = gPivot + 7.0 * vec2(sin(uT * 0.05 + fj * 2.0), cos(uT * 0.04 + fj * 3.0));",
  "h += 0.2 * sin(d * 0.85 - uT * (0.8 + 0.3 * fj)) * exp(-d * 0.07);",
  "h += age >= 0.0 ? 0.55 * exp(-pow((d - age * 2.4) / 1.1, 2.0)) * exp(-age * 0.7) : 0.0;",
  "float age = uT - uHitT, d = length(c - gPivot);",
  "const float R = 0.40;", "const float L = 0.9;",
  "vec3 up = normalize(vec3(-g.x, 1.0, -g.y));",
  "vec3 P = vec3(c.x, h, c.y) - up * L;",
  "surface(c + vec2(0.25, 0.0)) - surface(c - vec2(0.25, 0.0))",
  "vec2 N0 = vec2(1.0, 0.0), N1 = vec2(0.5, 0.8660254), N2 = vec2(-0.5, 0.8660254);",
  "vec3 ro = vec3(uCam.x, 4.0, uCam.y - 3.4);",
  "vec3 fw = normalize(vec3(0.12, -0.82 + uPitch, 1.0))",
];
const missing = quoted.filter(q => !has(q));
check("shader: the field's constants are the ones in hex.glsl", missing.length === 0, missing.length ? "MISSING: " + missing.join(" | ") : `${quoted.length} lines matched`);
const simSrc = await Bun.file(src + "/sim.ts").text();
const simQuoted = [
  "const a = key + i * 1.73 + 0.6 * Math.sin(t * (0.05 + 0.03 * i) + i * 2.1);",
  "const k = 0.34 + 0.17 * i, w = (0.26 - 0.04 * i) * (i % 2 === 0 ? 1 : -1);",
  "fieldPitch = (t: number) => 0.14 * Math.sin(0.23 * t) + 0.06 * Math.sin(0.61 * t + 2.0)",
  "return [C[0] * 1.6, C[2] * 1.6 + 0.6 * t]",
  "const on = v ? s > 0.1 : s > 0.3;",
  "const note = Math.min(127, 48 + SC[deg % 7] + 12 * Math.floor(deg / 7));",
  "deg = SEQ.bassDeg + [2, 4, 6, 8][i]",
  "const note = 36 + SC[d] % 12, dur = 16 * stepDur * 0.92;",
  "const KICK_FROM_STEP = 64, KEY_STEP = 0.8975979;",
  "const AXIS_BASE = [36, 60, 48];",
  "const stepDur = 60 / S.tempo / 4;",
];
const synthSrc = await Bun.file(src + "/synth.ts").text();
const synthQuoted = [
  "kp = (kp + (48 + 102 * Math.exp(-t / 0.03)) / SR) % 1;",
  "y = (Math.tanh(1.6 * Math.sin(pi2 * kp)) * Math.exp(-t / 0.18) + (t < 0.002 ? 0.4 : 0)) * 0.55 * v;",
  "const f = 440 * 2 ** ((note - 69) / 12)",
];
const miss2 = [...simQuoted.filter(q => !simSrc.includes(q)), ...synthQuoted.filter(q => !synthSrc.includes(q))];
check("sim.ts, synth.ts: the lines the document quotes are there", miss2.length === 0, miss2.length ? "MISSING: " + miss2.join(" | ") : `${simQuoted.length + synthQuoted.length} lines matched`);
console.log(bad ? `\n${bad} FAILED` : "\nall equations match the code");
process.exit(bad ? 1 : 0);
