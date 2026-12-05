// bun track02/verify/bounce.ts   writes track02/verify/track02.wav (16-bit stereo, 44.1 kHz) with the same code the demo plays, and prints levels and a determinism check.
import { plan, synth, SR, ST, NS, LAYOUT } from "../src/music";
const dir = import.meta.dir;
const run = () => { const g = synth(plan()); let r; while (!(r = g.next()).done); return r.value as Float32Array[]; };
const t0 = performance.now(), [L, R] = run(), ms = Math.round(performance.now() - t0);
const h = (a: Float32Array) => Bun.hash(new Uint8Array(a.buffer));
console.log(`synth ${ms} ms, ${L.length / SR} s, hash ${h(L)} ${h(R)}`);
const [L2] = run(); console.log(`second run hash ${h(L2)}: ${h(L2) == h(L) ? "identical" : "DIFFERENT"}`);
const n = L.length, pcm = new Int16Array(n * 2);
for (let i = 0; i < n; i++) { pcm[2 * i] = Math.round(L[i] * 32767); pcm[2 * i + 1] = Math.round(R[i] * 32767); }
const hd = Buffer.alloc(44); hd.write("RIFF"); hd.writeUInt32LE(36 + n * 4, 4); hd.write("WAVEfmt ", 8); hd.writeUInt32LE(16, 16); hd.writeUInt16LE(1, 20); hd.writeUInt16LE(2, 22);
hd.writeUInt32LE(SR, 24); hd.writeUInt32LE(SR * 4, 28); hd.writeUInt16LE(4, 32); hd.writeUInt16LE(16, 34); hd.write("data", 36); hd.writeUInt32LE(n * 4, 40);
await Bun.write(`${dir}/track02.wav`, Buffer.concat([hd, Buffer.from(pcm.buffer)]));
for (let b = 0; b < 160; b += 8) { let s = 0, pk = 0; for (let i = b * 16 * ST * SR | 0; i < (b + 8) * 16 * ST * SR; i++) { s += L[i] * L[i]; pk = Math.max(pk, Math.abs(L[i])); } console.log(`bars ${String(b).padStart(3)}-${b + 7}: rms ${Math.sqrt(s / (8 * 16 * ST * SR)).toFixed(3)} peak ${pk.toFixed(2)}`); }

// left/right balance (RMS L / RMS R; 1 = centred, under 1 = right-heavy) overall and per changeup section
const rms = (a: Float32Array, i0: number, i1: number) => { let s = 0; for (let i = i0; i < i1; i++) s += a[i] * a[i]; return Math.sqrt(s / (i1 - i0)); };
console.log(`overall L/R ${(rms(L, 0, n) / rms(R, 0, n)).toFixed(3)}`);
for (let i = 0; i < LAYOUT.length; i++) { const a = Math.round((i ? LAYOUT[i][0] : 0) * 16 * ST * SR), b = Math.min(n, Math.round((i + 1 < LAYOUT.length ? LAYOUT[i + 1][0] : 160) * 16 * ST * SR)); console.log(`bar ${String(LAYOUT[i][0]).padStart(4)} side ${String(LAYOUT[i][1]).padStart(2)}: L/R ${(rms(L, a, b) / rms(R, a, b)).toFixed(3)}  (L ${rms(L, a, b).toFixed(3)} R ${rms(R, a, b).toFixed(3)})`); }
// mono below 120 Hz: side (L-R)/2 against mid (L+R)/2, both one-pole lowpassed at 120 Hz
let ls = 0, lm = 0, ss = 0, mm = 0; const k = 1 - Math.exp(-2 * Math.PI * 120 / SR);
for (let i = 0; i < n; i++) { ls += k * ((L[i] - R[i]) / 2 - ls); lm += k * ((L[i] + R[i]) / 2 - lm); ss += ls * ls; mm += lm * lm; }
console.log(`under 120 Hz: side energy / mid energy = ${(ss / mm).toExponential(2)} (${(10 * Math.log10(ss / mm)).toFixed(1)} dB)`);
