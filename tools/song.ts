// The orb performs a recording: one command from an audio file to a synced orb video.
//   bun tools/song.ts <audio file> [--seconds N] [--full] [--dry]
// Needs the song's notes from basic-pitch in songs/<name>/ first (it prints the command if not).
// Then it reads the song's key, measures its breath (its own pulse: the orb's motion runs at
// breath × the pace it was tuned at), precomputes what the orb hears from the recording (the same
// 48 bands the page's analyser makes, one row per tick), and writes takes/song-<name>.json, a take
// the page replays in song mode. Then tools/bounce.ts renders it with the recording as the audio.
//   --seconds N  only the first N seconds (a quick look)   --full  full-quality hex field   --dry  no render
import { copyFile, mkdir } from "node:fs/promises";

const root = `${import.meta.dir}/..`;
const arg = Bun.argv[2];
if (!arg) { console.error("usage: bun tools/song.ts <audio file> [--seconds N] [--full] [--dry]"); process.exit(1); }
const flag = (f: string) => Bun.argv.indexOf(f) > 0 ? Bun.argv[Bun.argv.indexOf(f) + 1] : undefined;
const SECONDS = flag("--seconds") ? Number(flag("--seconds")) : 0;

// ---------- the song's files ----------
const ext = arg.replace(/^.*\./, "").toLowerCase();
const name = arg.replace(/^.*\//, "").replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const audio = `songs/${name}.${ext}`, dir = `${root}/songs/${name}`;
await mkdir(dir, { recursive: true });
if (!(await Bun.file(`${root}/${audio}`).exists())) await copyFile(arg, `${root}/${audio}`);
const csv = `${dir}/${name}_basic_pitch.csv`;
if (!(await Bun.file(csv).exists())) {
  console.error(`No notes yet for ${name}. Extract them, then run this again:\n  cd ${root}/songs && uvx --python 3.11 --with 'setuptools<81' --from 'basic-pitch[onnx]' basic-pitch --save-note-events ${name} ${name}.${ext}`);
  process.exit(2);
}

// ---------- notes ----------
type N = { t: number; end: number; pitch: number; vel: number };
const notes: N[] = (await Bun.file(csv).text()).trim().split("\n").slice(1)
  .map(l => l.split(",").map(Number)).map(([t, end, pitch, vel]) => ({ t, end, pitch, vel })).sort((a, b) => a.t - b.t);

// ---------- key: Krumhansl–Schmuckler on how long each pitch class sounds ----------
// The lattice only has minor-family scales, so a major key plays as its relative minor (same notes).
const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const pc = new Array(12).fill(0);
for (const n of notes) pc[n.pitch % 12] += n.end - n.t;
const corr = (prof: number[], tonic: number) => {
  const x = pc.map((_, i) => pc[(i + tonic) % 12]), mx = x.reduce((a, b) => a + b) / 12, my = prof.reduce((a, b) => a + b) / 12;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < 12; i++) { sxy += (x[i] - mx) * (prof[i] - my); sxx += (x[i] - mx) ** 2; syy += (prof[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
};
let key = { tonic: 0, major: true, r: -2 };
for (let t = 0; t < 12; t++) for (const major of [true, false]) { const r = corr(major ? MAJ : MIN, t); if (r > key.r) key = { tonic: t, major, r }; }
const latticeRoot = key.major ? (key.tonic + 9) % 12 : key.tonic;

// ---------- breath: the pulse of the note onsets, by autocorrelation ----------
const G = 0.01, dur = Math.max(...notes.map(n => n.end));
const onset = new Float32Array(Math.ceil(dur / G) + 1);
for (const n of notes) onset[Math.round(n.t / G)] += n.vel / 127;
let best = { bpm: 90, s: -Infinity };
for (let bpm = 40; bpm <= 200; bpm += 0.25) {
  const lag = 60 / bpm / G, l0 = Math.floor(lag), fr = lag - l0;
  let ac = 0;
  for (let i = 0; i + l0 + 1 < onset.length; i++) if (onset[i]) ac += onset[i] * (onset[i + l0] * (1 - fr) + onset[i + l0 + 1] * fr);
  const s = ac / (onset.length - l0) * Math.exp(-0.5 * (Math.log2(bpm / 90) / 1.5) ** 2);
  if (s > best.s) best = { bpm, s };
}
const breath = best.bpm / 130; // the orb was tuned at 130 BPM

// ---------- what the orb hears: the page analyser's 48 bands, one row per tick ----------
// Same as the live page: 4096-point FFT (Blackman), magnitudes smoothed 0.55 frame to frame, the
// loudest bin in each band in dB, -90 dB → 0 and -20 dB → 1. Stored ×180 as bytes.
const SR = 44100, FFT = 4096, NB = 48, FMIN = 35, FMAX = 14000, TICK_HZ = 60;
const p = Bun.spawn(["ffmpeg", "-v", "error", "-i", `${root}/${audio}`, "-ac", "1", "-ar", String(SR), "-f", "f32le", "-"], { stdout: "pipe" });
const pcm = new Float32Array(await new Response(p.stdout).arrayBuffer());
const audioSec = pcm.length / SR, lengthSec = SECONDS ? Math.min(SECONDS, audioSec) : audioSec;
const ticks = Math.floor(lengthSec * TICK_HZ);
const win = new Float32Array(FFT).map((_, i) => 0.42 - 0.5 * Math.cos(2 * Math.PI * i / FFT) + 0.08 * Math.cos(4 * Math.PI * i / FFT));
const re = new Float64Array(FFT), im = new Float64Array(FFT), smooth = new Float64Array(FFT / 2);
const bands = new Uint8Array((ticks + 1) * NB), hzPerBin = SR / FFT;
function fft() { // in place, radix 2
  for (let i = 1, j = 0; i < FFT; i++) { let bit = FFT >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= FFT; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < FFT; i += len) { let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      } }
  }
}
for (let k = 0; k <= ticks; k++) {
  const end = Math.round(k / TICK_HZ * SR); // the analyser sees the most recent FFT samples
  for (let i = 0; i < FFT; i++) { const s = end - FFT + i; re[i] = s >= 0 && s < pcm.length ? pcm[s] * win[i] : 0; im[i] = 0; }
  fft();
  for (let i = 0; i < FFT / 2; i++) smooth[i] = 0.55 * smooth[i] + 0.45 * Math.hypot(re[i], im[i]) / FFT;
  for (let b = 0; b < NB; b++) {
    const f0 = FMIN * (FMAX / FMIN) ** (b / NB), f1 = FMIN * (FMAX / FMIN) ** ((b + 1) / NB);
    const i0 = Math.max(1, Math.floor(f0 / hzPerBin)), i1 = Math.max(i0 + 1, Math.ceil(f1 / hzPerBin));
    let m = 0;
    for (let i = i0; i < i1 && i < FFT / 2; i++) m = Math.max(m, smooth[i]);
    const db = 20 * Math.log10(m + 1e-12);
    bands[k * NB + b] = Math.min(255, Math.round(Math.max(0, (db + 90) / 70) * 180));
  }
}

// ---------- the notes as the page wants them: [t, pitch, vel, dur, pan, depth] ----------
// The recording's notes have no stereo place (basic-pitch is mono), so they sit like a piano's:
// low notes left, high right. Depth by loudness within the song: its loudest notes at the front.
const inLen = notes.filter(n => n.t < lengthSec);
const vels = inLen.map(n => n.vel).sort((a, b) => a - b), rank = (v: number) => vels.findIndex(x => x >= v) / Math.max(1, vels.length - 1);
const pageNotes = inLen.map(n => [+n.t.toFixed(4), n.pitch, n.vel, +(n.end - n.t).toFixed(3),
  +Math.max(-0.8, Math.min(0.8, (n.pitch - 60) / 30)).toFixed(3), +(1 - 2 * rank(n.vel)).toFixed(3)]);

// ---------- the song take ----------
// The look starts from the acid take (step 9, its palette and field), with the song's key, no kick
// and no generated music (the sequencer stays off: every note comes from the recording).
const look = await Bun.file(`${root}/takes/take-20261203-105045-90s.json`).json();
const takeName = `song-${name}${SECONDS ? `-${SECONDS}s` : ""}`;
const take = {
  version: 1, name: takeName, sampleRate: 48000, tickHz: TICK_HZ, seed: 1 + (name.length * 7919) % 100000, ticks,
  start: { S: { ...look.start.S, root: String(latticeRoot), scale: "minor", kick: 0, voices: 0.04 }, t: look.start.t, seqOn: false },
  ops: [], notes: [],
  song: { audio, breath, bpm: best.bpm, key: `${NAMES[key.tonic]} ${key.major ? "major" : "minor"}`, notes: pageNotes, bands: Buffer.from(bands).toString("base64") },
};
await Bun.write(`${root}/takes/${takeName}.json`, JSON.stringify(take));
console.log(`song      ${name}: ${lengthSec.toFixed(1)}s of ${audioSec.toFixed(1)}s, ${pageNotes.length} notes, key ${take.song.key} (r ${key.r.toFixed(2)}; lattice ${NAMES[latticeRoot]} minor)`);
console.log(`  breath  pulse ${best.bpm.toFixed(1)} BPM → motion at ×${breath.toFixed(3)} of the 130 BPM tuning`);
console.log(`  take    takes/${takeName}.json`);
if (Bun.argv.includes("--dry")) process.exit(0);

const bounce = Bun.spawn(["bun", `${import.meta.dir}/bounce.ts`, takeName, ...(Bun.argv.includes("--full") ? [] : ["--preview"])], { stdout: "inherit", stderr: "inherit" });
process.exit(await bounce.exited);
