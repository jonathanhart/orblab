// Orb Lab's engine, cut down to what Track 01 uses (index.html at step 9: no UI, no song mode, no MIDI,
// no take recording). Same fixed 60 Hz tick, same seeded RNG, same math, same order of operations,
// so the notes and the picture are the ones the lab made.
import { SCORE } from "./score";

export const SR = 48000, TICK = 1 / 60, TICKS = SCORE.ticks, W = 480, CX = W / 2;
export const S: Record<string, number> = {};
// The notes, [sample, axis, note, velocity, duration in samples, pan, depth]; axis 0-2 the beads, 3 bass, 4 Rhodes, 5 kick.
export const notes: number[][] = [];

// ---------- the random numbers: mulberry32, only the kick ripples use them ----------
let rngState = 1;
const rand = () => {
  rngState = (rngState + 0x6D2B79F5) >>> 0;
  let x = rngState;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};

const TAU = 2 * Math.PI, fract = (x: number) => x - Math.floor(x);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- canvases: A is the trail buffer, B and C ping-pong the radial blur, FL holds the coloured note boxes ----------
const mk = () => Object.assign(document.createElement("canvas"), { width: W, height: W });
export const A = mk(), FL = mk();
const B = mk(), C = mk();
const actx = A.getContext("2d")!, bctx = B.getContext("2d")!, cctx = C.getContext("2d")!, fctx = FL.getContext("2d")!;
const AXIS_RGB = [null, [168, 230, 176], [255, 40, 24]]; // x pastel green, y hot red (added as light, see hex.glsl); z stays gold (through the palette)

// The glow sprite: bright in the middle, fading to nothing, stamped once per dot.
const SOFT = Object.assign(document.createElement("canvas"), { width: 64, height: 64 });
{
  const g = SOFT.getContext("2d")!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [o, a] of [[0, 1], [0.18, 0.75], [0.45, 0.18], [1, 0]]) r.addColorStop(o, `rgba(255,255,255,${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
}

// ---------- points on a ball: a latitude/longitude net, and the threads between neighbours ----------
//   x = sin(phi) cos(theta)   y = cos(phi)   z = sin(phi) sin(theta)
const THETA: number[] = [], PHI: number[] = [], EDGES: number[][] = [];
function buildPoints() {
  const n = S.count, rows = Math.max(4, Math.round(Math.sqrt(n / 2))), cols = Math.max(4, Math.round(n / rows));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      THETA.push(TAU * c / cols); PHI.push(Math.PI * (r + 0.5) / rows);
      const i = r * cols + c;
      EDGES.push([i, r * cols + (c + 1) % cols]);            // along the ring (latitude)
      if (r + 1 < rows) EDGES.push([i, (r + 1) * cols + c]); // down the meridian (longitude)
    }
}
// Three wave directions for the living pattern.
const U = [[0.8, 0.6, 0], [-0.3, 0.5, 0.81], [0.1, -0.9, 0.42]].map(v => { const l = Math.hypot(...v); return v.map(c => c / l); });

// ---------- the orb "hears" a built-in signal: a 303-style sweep plus the kick that is actually playing ----------
const NB = 48, FMIN = 35, FMAX = 14000;
const AUD = { raw: new Float32Array(NB), bands: new Float32Array(NB), ripples: [] as { o: number[]; t0: number }[],
  lastKick: -9, lowAvg: 0, lowPrev: 0, loud: 0, high: 0 };

function analyse(dt: number) {
  const raw = AUD.raw, tt = S.t, beat = 60 / S.tempo, ph = (tt - SEQ.kickT0) / beat, kickOn = ph < 1.5;
  const cutoff = 0.4 + 0.25 * Math.sin(tt * 0.9) + 0.1 * Math.sin(tt * 2.7);
  for (let b = 0; b < NB; b++) {
    const x = b / NB;
    raw[b] = 0.25 * Math.exp(-x * 3) + 0.9 * Math.exp(-(((x - cutoff) / 0.035) ** 2))
      + (kickOn && x < 0.12 ? Math.exp(-ph * 9) : 0) + (kickOn && x > 0.8 ? 0.6 * Math.exp(-Math.abs(ph - 0.5) * 30) : 0);
  }
  // Each ring compared with the loudest band right now, squared, so the strongest sounds stand out.
  let loud = 0, high = 0, top = 0.05;
  for (let b = 0; b < NB; b++) top = Math.max(top, raw[b]);
  for (let b = 0; b < NB; b++) {
    const e = (raw[b] / top) ** 2;
    AUD.bands[b] += (e - AUD.bands[b]) * Math.min(1, dt * 25);
    loud += raw[b] / NB;
    if (b >= NB - 10) high += AUD.bands[b] / 10;
  }
  AUD.loud = loud; AUD.high = high;
  // A kick is the lowest bands jumping well above their running average; it drops a stone somewhere on the ball.
  const low = (raw[0] + raw[1] + raw[2] + raw[3]) / 4, rise = low - AUD.lowPrev;
  AUD.lowPrev = low;
  if (low > AUD.lowAvg * 1.3 && rise > 0.03 && low > 0.2 && S.t - AUD.lastKick > 0.22) {
    AUD.lastKick = S.t;
    const z = rand() * 2 - 1, a = rand() * TAU, r = Math.sqrt(1 - z * z);
    AUD.ripples.push({ o: [r * Math.cos(a), z, r * Math.sin(a)], t0: S.t });
    if (AUD.ripples.length > 8) AUD.ripples.shift();
  }
  AUD.lowAvg += (low - AUD.lowAvg) * Math.min(1, dt * 3);
  AUD.ripples = AUD.ripples.filter(r => S.t - r.t0 < 3);
}

// ---------- the key-shaped lattice: planes sit at the notes of a scale ----------
const SC = [0, 2, 3, 5, 7, 8, 10]; // C minor
const AXIS_BASE = [36, 60, 48];
const KICK_FROM_STEP = 64, KEY_STEP = 0.8975979; // radians of field heading per scale degree
const SEQ = {
  acc: 0, stepN: 0, bassHits: 0, kickT0: -99, bassT0: -9, bassDeg: 0, keyFrom: 0, keyTo: 0, keyDur: 1, bassKeyT0: -9,
  keys: [null, null, null, null] as ({ note: number; vel: number; at: number; t: number } | null)[],
  keysOffT: [-9, -9, -9, -9], keysOffVel: [0, 0, 0, 0], keysNote: [60, 64, 67, 71],
  prevK: new Int32Array(0), prevC: new Float32Array(0),
  pend: [new Map<number, any>(), new Map<number, any>(), new Map<number, any>()],
  flashes: [] as { axis: number; plane: number; at: number[]; t0: number; v: number }[],
};
/** Plane index along one axis: whole steps get a full gap, half steps half a gap, an octave spans 6 gaps. */
function planeOf(c: number) {
  const g = S.gridSize, oct = Math.floor(c / (6 * g)), semis = (c - oct * 6 * g) / (g / 2);
  let d = 0;
  while (d + 1 < 7 && SC[d + 1] <= semis) d++;
  return oct * 7 + d;
}
const planeCoord = (k: number) => Math.floor(k / 7) * 6 * S.gridSize + SC[((k % 7) + 7) % 7] * S.gridSize / 2;
const planeNote = (axis: number, k: number) => Math.max(0, Math.min(127, AXIS_BASE[axis] + 12 * Math.floor(k / 7) + SC[((k % 7) + 7) % 7]));
export const swimCentre = (t: number) => [S.swim * 1.7 * Math.sin(0.21 * t), S.swim * 1.1 * Math.sin(0.17 * t + 1.3), S.swim * 1.4 * Math.sin(0.13 * t + 2.1)];
const panOf = (x: number) => Math.round(clamp(x, -1, 1) * 1000) / 1000;

let t0 = 0;
const at = (late: number) => Math.round((S.t - late - t0) * SR);

/** Called once per tick with every bead's rotated (orb-centred) position: a bead crossing a plane is a note. */
function detectCrossings(items: Item[]) {
  const n = items.length;
  if (SEQ.prevK.length !== n * 3) { SEQ.prevK = new Int32Array(n * 3).fill(-2147483648); SEQ.prevC = new Float32Array(n * 3); }
  const C = swimCentre(S.t);
  for (let i = 0; i < n; i++) {
    const it = items[i], voice = fract(i * 0.6180339887) < S.voices && it.bright > 0.3;
    const w = [it.x1 + C[0], it.y2 + C[1], it.z2 + C[2]];
    for (let a = 0; a < 3; a++) {
      const k = planeOf(w[a]), j = i * 3 + a, pk = SEQ.prevK[j];
      if (voice && pk !== -2147483648 && k !== pk) {
        const plane = k > pk ? k : pk; // the plane between the two cells
        const speed = Math.abs(w[a] - SEQ.prevC[j]) / Math.max(TICK, 1 / 240);
        const vel = Math.round(Math.max(20, Math.min(127, 30 + 60 * Math.min(1, it.bright) + 40 * Math.min(1, speed / 2))));
        const note = planeNote(a, plane), m = SEQ.pend[a], prev = m.get(note);
        if (!prev || prev.vel < vel) m.set(note, { vel, at: [w[0], w[1], w[2]], plane, axis: a, pan: panOf(it.x1), z: panOf(it.z2) });
      }
      SEQ.prevK[j] = k; SEQ.prevC[j] = w[a];
    }
  }
}

/** On the 16th grid: release the strongest few crossings. */
function fireStep(stepDur: number, late: number) {
  const durS = Math.round(stepDur * S.noteLen * SR);
  for (let a = 0; a < 3; a++) {
    const chosen = [...SEQ.pend[a].entries()].sort((p, q) => q[1].vel - p[1].vel).slice(0, S.poly);
    for (const [note, ev] of chosen) {
      notes.push([at(late), a, note, ev.vel, durS, ev.pan, ev.z]);
      SEQ.flashes.push({ axis: a, plane: ev.plane, at: ev.at, t0: S.t, v: ev.vel / 127 });
    }
    SEQ.pend[a].clear();
  }
  if (SEQ.flashes.length > 160) SEQ.flashes.splice(0, SEQ.flashes.length - 160);
}

// Field heading eased (no jolt at either end) from one key to the next: S.keyTurn seconds for a half turn.
function turnField(d: number, tk: number) {
  const from = fieldKey(tk), to = d * KEY_STEP, delta = ((to - from) % TAU + TAU + Math.PI) % TAU - Math.PI;
  SEQ.keyFrom = from; SEQ.keyTo = from + delta; SEQ.keyDur = Math.max(1.2, S.keyTurn * Math.abs(delta) / Math.PI);
  SEQ.bassDeg = d; SEQ.bassKeyT0 = tk;
}
export function fieldKey(t: number) {
  const k = Math.min(1, Math.max(0, t - SEQ.bassKeyT0) / SEQ.keyDur), sm = k * k * k * (k * (6 * k - 15) + 10);
  return SEQ.keyFrom + (SEQ.keyTo - SEQ.keyFrom) * sm;
}

/** Once a bar: the bass plays the x-plane the orb's centre is in. */
function fireBass(stepDur: number, late: number) {
  const k = planeOf(swimCentre(S.t - late)[0]), d = ((k % 7) + 7) % 7;
  const note = 36 + SC[d] % 12, dur = 16 * stepDur * 0.92;
  notes.push([at(late), 3, note, Math.round(40 + 87 * S.bass), Math.round(dur * SR), 0]);
  if (d !== SEQ.bassDeg) turnField(d, S.t - late);
  SEQ.bassT0 = S.t - late; SEQ.bassHits++;
}

// Rhodes chords from the fabric's waves: four wave trains roll across the hex field (trainWave in the
// shader), each one voice of a chord, the 3rd, 5th, 7th and 9th over the bass.
export const fieldPitch = (t: number) => 0.14 * Math.sin(0.23 * t) + 0.06 * Math.sin(0.61 * t + 2.0);
export const fieldCam = (t: number) => { const C = swimCentre(t); return [C[0] * 1.6, C[2] * 1.6 + 0.6 * t]; };
/** The field point under the centre of the screen. */
function fieldPivot(t: number) {
  const [cx, cz] = fieldCam(t), fy = -0.82 + fieldPitch(t), l = Math.hypot(0.12, fy, 1), k = -4 / (fy / l);
  return [cx + 0.12 / l * k, cz - 3.4 + 1 / l * k];
}
function fieldWaves(c: number[], t: number) {
  const key = fieldKey(t), out = [];
  for (let i = 0; i < 4; i++) {
    const a = key + i * 1.73 + 0.6 * Math.sin(t * (0.05 + 0.03 * i) + i * 2.1);
    const k = 0.34 + 0.17 * i, w = (0.26 - 0.04 * i) * (i % 2 === 0 ? 1 : -1);
    out.push(Math.sin((c[0] * Math.cos(a) + c[1] * Math.sin(a)) * k + t * w + i * 1.7));
  }
  return out;
}
function keyOff(i: number, atS: number) {
  const v = SEQ.keys[i];
  if (!v) return;
  notes.push([v.at, 4, v.note, v.vel, atS - v.at, 0]);
  SEQ.keysOffT[i] = S.t; SEQ.keysOffVel[i] = v.vel; SEQ.keys[i] = null;
}
const keysRelease = () => { for (let i = 0; i < 4; i++) keyOff(i, at(0)); };
function fireKeys(late: number) {
  const atS = at(late), waves = fieldWaves(fieldPivot(S.t - late), S.t - late);
  for (let i = 0; i < 4; i++) {
    const s = waves[i], v = SEQ.keys[i], deg = SEQ.bassDeg + [2, 4, 6, 8][i];
    const note = Math.min(127, 48 + SC[deg % 7] + 12 * Math.floor(deg / 7));
    const on = v ? s > 0.1 : s > 0.3; // in on a crest, out on the trough
    if (v && (!on || v.note !== note)) keyOff(i, atS);
    if (on && !SEQ.keys[i]) {
      SEQ.keys[i] = { note, vel: Math.round(Math.max(20, Math.min(110, (30 + 70 * s) * S.keys))), at: atS, t: S.t - late };
      SEQ.keysNote[i] = note;
    }
  }
}
/** How much each chord voice glows on the fabric right now (0..1). */
/** When each chord voice was last struck (picture only: the ribbons pluck), and when the kick last hit. */
export const plucks = () => SEQ.keys.map(v => v ? v.t : -99);
export const kickT = () => SEQ.kickT0;
export const keysGlow = (t: number) => SEQ.keys.map((v, i) => v ? Math.min(1, Math.max(0, t - v.t) / 0.25) * v.vel / 110 : (SEQ.keysOffVel[i] / 110) * Math.exp(-1.5 * Math.max(0, t - SEQ.keysOffT[i])));

/** Where each chord ribbon sits on screen, how tightly it waves, and where in the beat we are (0..1). */
const RIB = { y: [0, 0, 0, 0], t: null as number | null };
export function ribbons(t: number) {
  const mid = SEQ.keysNote.reduce((a, n) => a + n, 0) / 4;
  const target = SEQ.keysNote.map(n => (n - mid) * 0.024 + (mid - 66) * 0.006);
  const dt = RIB.t === null ? -1 : t - RIB.t, e = dt < 0 || dt > 1 ? 1 : 1 - Math.exp(-dt / 0.15);
  for (let i = 0; i < 4; i++) RIB.y[i] += (target[i] - RIB.y[i]) * e;
  RIB.t = t;
  const stepDur = 60 / S.tempo / 4, beats = (SEQ.stepN - 1 + SEQ.acc / stepDur) / 4;
  return { y: RIB.y, k: SEQ.keysNote.map(n => 18 * 2 ** ((n - 60) / 24)), beat: beats - Math.floor(beats) };
}
/** The field's slow sway (picture only; the notes never read it): easy and breezy, a long lazy swing with a
 *  little drift on top, no jolts on the bass. At most about ±40 degrees, never faster than ~10 degrees a second. */
export function fieldSpin(t: number) {
  return 0.55 * Math.sin(0.11 * t + 0.4 * Math.sin(0.037 * t)) + 0.15 * Math.sin(0.23 * t + 2);
}
export const hitT = () => SEQ.bassT0;
export const fieldKeyDeg = () => fieldKey(S.t) / KEY_STEP; // the shader takes it in scale degrees
export const roll = (t: number) => 0.05 * Math.sin(0.13 * t + 0.7) + 0.02 * Math.sin(0.29 * t); // a gentle tilt, like a glider

function tickSequencer(dt: number) {
  const stepDur = 60 / S.tempo / 4;
  SEQ.acc += dt;
  while (SEQ.acc >= stepDur) {
    SEQ.acc -= stepDur;
    if (SEQ.stepN % 16 === 0) fireBass(stepDur, SEQ.acc);
    if (SEQ.stepN % 4 === 0) fireKeys(SEQ.acc);
    if (SEQ.stepN % 4 === 0 && SEQ.stepN >= KICK_FROM_STEP) { // four on the floor after four bars
      const dur = stepDur * 0.9;
      notes.push([at(SEQ.acc), 5, 36, Math.round((SEQ.stepN % 16 === 0 ? 127 : 108) * S.kick), Math.round(dur * SR), 0]);
      SEQ.kickT0 = S.t - SEQ.acc;
    }
    SEQ.stepN++;
    fireStep(stepDur, SEQ.acc);
  }
}

// ---------- one frame of the orb ----------
type Item = { x1: number; y2: number; z2: number; scale: number; sx: number; sy: number; x: number; y: number; z: number; rad: number; bright: number; hot: boolean };

/** level 0: only the sim (notes); 1: also the trail buffer; 2: the whole picture. Returns the canvas to show. */
function render(ticking: boolean, level: number) {
  const t = S.t, a = t * S.spin, b = S.tilt, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  const F = 150 * Math.sqrt(S.dist * S.dist - 1); // the outline stays 150 px wide at any camera distance
  const projectRot = (x1: number, y2: number, z2: number) => { const den = S.dist + z2; return { x1, y2, z2, scale: S.dist / den, sx: CX + F * x1 / den, sy: CX - F * y2 / den }; };
  const project = (x: number, y: number, z: number) => {
    const x1 = x * ca - z * sa, z1 = x * sa + z * ca;
    return projectRot(x1, y * cb - z1 * sb, y * sb + z1 * cb);
  };
  const items: Item[] = new Array(THETA.length);
  for (let i = 0; i < THETA.length; i++) {
    // The net flows: every ring ripples with a travelling wave, so the threads curve and never sit rigid.
    let th = THETA[i];
    const ph = PHI[i] + S.flow * 0.2 * Math.sin(3 * th + 1.6 * t);
    th += S.flow * 0.25 * Math.sin(2.5 * ph - 1.1 * t);
    const sp = Math.sin(ph), bx = sp * Math.cos(th), by = Math.cos(ph), bz = sp * Math.sin(th);
    // A living pattern: three waves through space; v = (sin(k p.u1 + 1.1t) + sin(k p.u2 - 0.9t) + sin(k p.u3 + 0.6t)) / 3
    const s = S.freq, tt = t * S.speed;
    const d0 = bx * U[0][0] + by * U[0][1] + bz * U[0][2];
    const d1 = bx * U[1][0] + by * U[1][1] + bz * U[1][2];
    const d2 = bx * U[2][0] + by * U[2][1] + bz * U[2][2];
    const v = (Math.sin(s * d0 + 1.1 * tt) + Math.sin(s * d1 - 0.9 * tt) + Math.sin(s * d2 + 0.6 * tt)) / 3;
    let bright = smooth(S.threshold - 0.12, S.threshold + 0.12, v), rad = 1 + S.bumps * v, hot = v > 0.8;
    // Listening: each ring of the ball glows with its band; kick ripples spread over the surface; hi-hat sparkle.
    const band = Math.min(NB - 1, Math.max(0, Math.floor((1 - ph / Math.PI) * NB))), e = AUD.bands[band];
    let rip = 0;
    for (const r of AUD.ripples) {
      const d = Math.acos(Math.max(-1, Math.min(1, bx * r.o[0] + by * r.o[1] + bz * r.o[2]))), age = t - r.t0;
      rip += Math.exp(-(((d - 2.2 * age) / 0.18) ** 2)) * Math.exp(-1.2 * age);
    }
    const spark = band > NB * 0.72 && fract(Math.sin(i * 12.9898 + Math.floor(t * 14) * 78.233) * 43758.5453) < AUD.high * S.sparkle * 0.12 ? 1 : 0;
    bright = Math.min(1.2, bright * S.patternMix + S.bandGain * 0.9 * e + S.kickGain * rip + spark);
    rad += 0.05 * S.bandGain * e + 0.08 * S.kickGain * rip;
    hot = hot || e > 0.92 || rip > 0.6 || spark > 0;
    const x = bx * rad, y = by * rad, z = bz * rad, q = project(x, y, z);
    items[i] = { ...q, x, y, z, rad, bright: bright * (q.z2 > 0 ? 1 - 0.55 * Math.min(1, q.z2) : 1), hot };
  }
  if (ticking) detectCrossings(items);
  if (!level) return A;

  // Light trails: fade the last frame instead of erasing it, then add light.
  actx.globalCompositeOperation = "source-over";
  actx.globalAlpha = 1 - S.trails; actx.fillStyle = "#000"; actx.fillRect(0, 0, W, W);
  actx.globalAlpha = 1; actx.globalCompositeOperation = "lighter";
  const fresh = 1 - S.trails;
  // Threads between neighbours: curves that hug the ball, bent through the point halfway between the two dots.
  actx.strokeStyle = "#fff";
  const LEVELS = 10, buckets = Array.from({ length: LEVELS }, () => new Path2D()), used = new Array(LEVELS).fill(false);
  for (let e = 0; e < EDGES.length; e++) {
    const [i, j] = EDGES[e], A1 = items[i], B1 = items[j], w = Math.min(A1.bright, B1.bright);
    if (w <= 0.02) continue;
    let mx = (A1.x + B1.x) / 2, my = (A1.y + B1.y) / 2, mz = (A1.z + B1.z) / 2;
    const ml = Math.hypot(mx, my, mz) || 1, mr = (A1.rad + B1.rad) / 2;
    mx *= mr / ml; my *= mr / ml; mz *= mr / ml;
    const M = project(mx, my, mz);
    let cx = 2 * M.sx - (A1.sx + B1.sx) / 2, cy = 2 * M.sy - (A1.sy + B1.sy) / 2;
    // Curl: bend the link sideways too, swaying over time.
    const dx = B1.sx - A1.sx, dy = B1.sy - A1.sy, sway = S.curl * 0.6 * Math.sin(e * 0.73 + t * 1.3);
    cx += -dy * sway; cy += dx * sway;
    const k = Math.min(LEVELS - 1, Math.floor(Math.min(1, S.lines * w * (0.55 * fresh)) * LEVELS));
    buckets[k].moveTo(A1.sx, A1.sy); buckets[k].quadraticCurveTo(cx, cy, B1.sx, B1.sy); used[k] = true;
  }
  for (let k = 0; k < LEVELS; k++) {
    if (!used[k]) continue;
    const alpha = (k + 0.5) / LEVELS;
    actx.globalAlpha = alpha * 0.14; actx.lineWidth = 1.5 + 5 * S.lineGlow; actx.stroke(buckets[k]); // neon halo
    actx.globalAlpha = alpha; actx.lineWidth = 1.1; actx.stroke(buckets[k]);                          // thin core
  }
  // Each dot is a soft blob; additive blending adds the light up and clips to white.
  for (const it of items) {
    if (it.bright <= 0.01) continue;
    const size = S.glow * it.scale * (it.hot ? 2.2 : 1);
    actx.globalAlpha = Math.min(1, S.glowGain * it.bright * (it.hot ? 1.8 : 1)) * fresh;
    actx.drawImage(SOFT, it.sx - size / 2, it.sy - size / 2, size, size);
  }
  actx.globalAlpha = 1; actx.globalCompositeOperation = "source-over";

  // The invisible lattice shows itself only where a note was struck: a small patch of that plane.
  fctx.clearRect(0, 0, W, W);
  if (SEQ.flashes.length) {
    const C0 = swimCentre(t), h = 0.16;
    actx.globalCompositeOperation = "lighter"; actx.strokeStyle = "#fff"; actx.lineWidth = 1.2;
    fctx.lineWidth = 1.6; fctx.shadowBlur = 6;
    for (const fl of SEQ.flashes) {
      const age = t - fl.t0;
      if (age > 0.7 || age < 0) continue;
      const pc = planeCoord(fl.plane), corners = [];
      for (const [du, dv] of [[-h, -h], [h, -h], [h, h], [-h, h]]) {
        const w = [fl.at[0], fl.at[1], fl.at[2]];
        w[fl.axis] = pc; w[(fl.axis + 1) % 3] += du; w[(fl.axis + 2) % 3] += dv;
        corners.push(projectRot(w[0] - C0[0], w[1] - C0[1], w[2] - C0[2]));
      }
      const rgb = AXIS_RGB[fl.axis], g = rgb ? fctx : actx;
      if (rgb) {
        fctx.strokeStyle = fctx.shadowColor = `rgb(${rgb})`;
        // Red boxes hit like the note: as bright as it was struck, then a fast fall (green keeps its even fade).
        const red = fl.axis == 2, d = 1 - age / 0.7;
        g.globalAlpha = red ? (0.3 + 0.7 * fl.v) * d * d : 0.95 * d;
        fctx.lineWidth = red ? 1.4 + 1.6 * fl.v : 1.6; fctx.shadowBlur = red ? 14 : 6;
      }
      else g.globalAlpha = 0.85 * (1 - age / 0.7);
      g.beginPath(); corners.forEach((p, i2) => i2 ? g.lineTo(p.sx, p.sy) : g.moveTo(p.sx, p.sy)); g.closePath(); g.stroke();
    }
    actx.globalAlpha = 1; actx.globalCompositeOperation = "source-over"; fctx.globalAlpha = 1;
  }
  if (level < 2) return A;

  // Light rays: a radial blur. Each pass averages the blur with a copy of itself zoomed from the centre
  // by s^(2^i); the rays are then added onto the sharp image once, at their own strength.
  bctx.globalCompositeOperation = "source-over"; bctx.globalAlpha = 1; bctx.drawImage(A, 0, 0);
  let src = B, sctx = bctx, dst = C, dctx = cctx, s = S.rays + 0.03 * S.kickGain * AUD.loud;
  for (let i = 0; i < S.passes; i++) {
    dctx.globalCompositeOperation = "source-over"; dctx.globalAlpha = 1; dctx.drawImage(src, 0, 0);
    dctx.globalAlpha = 0.5;
    const w = W * s;
    dctx.drawImage(src, CX - w / 2, CX - w / 2, w, w);
    [src, sctx, dst, dctx] = [dst, dctx, src, sctx];
    s = s * s;
  }
  dctx.globalCompositeOperation = "source-over"; dctx.globalAlpha = 1; dctx.drawImage(A, 0, 0);
  dctx.globalCompositeOperation = "lighter"; dctx.globalAlpha = S.rayGain; dctx.drawImage(src, 0, 0);
  dctx.globalCompositeOperation = "source-over"; dctx.globalAlpha = 1;
  return dst;
}

// ---------- the clock ----------
let k = 0;
/** The same clean slate every time: seed, start state, lattice, sequencer, listening state, trail buffer. */
export function reset() {
  Object.assign(S, SCORE.S, { t: SCORE.t });
  THETA.length = PHI.length = EDGES.length = 0; buildPoints();
  rngState = SCORE.seed >>> 0 || 1;
  Object.assign(SEQ, { acc: 0, stepN: 0, bassHits: 0, kickT0: -99, bassT0: -9, bassDeg: 0, keyFrom: 0, keyTo: 0, keyDur: 1, bassKeyT0: -9,
    keys: [null, null, null, null], keysOffT: [-9, -9, -9, -9], keysOffVel: [0, 0, 0, 0], keysNote: [60, 64, 67, 71], prevK: new Int32Array(0), flashes: [] });
  SEQ.pend.forEach(m => m.clear());
  RIB.t = null;
  AUD.raw.fill(0); AUD.bands.fill(0); AUD.ripples = [];
  AUD.lastKick = -9; AUD.lowAvg = 0; AUD.lowPrev = 0; AUD.loud = 0; AUD.high = 0;
  actx.globalCompositeOperation = "source-over"; actx.globalAlpha = 1; actx.fillStyle = "#000"; actx.fillRect(0, 0, W, W);
  t0 = S.t; k = 0; notes.length = 0;
}
/** Take time 0, before the first tick. */
export const first = () => render(false, 2);
/** One tick of the sim. level: 0 sim only, 1 + trail buffer, 2 + whole picture (returns the canvas holding it). */
export function tick(level: number) {
  for (const [tk, key, v] of SCORE.ops) if (tk === k) S[key] = v;
  S.t += TICK;
  analyse(TICK);
  tickSequencer(TICK);
  const out = render(true, level);
  k++;
  return out;
}
/** The sim, headless, to the end of the score: yields its progress (0..1) as it goes and returns the notes it plays. */
export function* play() {
  reset();
  for (let i = 0; i < TICKS; i++) { tick(0); if (i % 270 == 0) yield i / TICKS; }
  keysRelease();
  return notes;
}
export const tickNow = () => k;
