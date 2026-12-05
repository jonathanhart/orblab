// bun track02/verify/bounce.ts   writes track02/verify/track02.wav (16-bit stereo, 44.1 kHz) with the same code the demo plays, and prints levels and a determinism check.
import { plan, synth, SR, ST, NS } from "../src/music";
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
for (let b = 0; b < 56; b += 4) { let s = 0, pk = 0; for (let i = b * 16 * ST * SR | 0; i < (b + 4) * 16 * ST * SR; i++) { s += L[i] * L[i]; pk = Math.max(pk, Math.abs(L[i])); } console.log(`bars ${String(b).padStart(2)}-${b + 3}: rms ${Math.sqrt(s / (4 * 16 * ST * SR)).toFixed(3)} peak ${pk.toFixed(2)}`); }
