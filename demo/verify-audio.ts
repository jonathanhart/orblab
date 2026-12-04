// bun demo/verify-audio.ts: compare the page's synthesised audio (demo/verify/demo-audio.f32, from `verify.ts check`)
// with the reference stand-in synth WAV the video was muxed from (takes/<take>.synth.wav, laid out with the take at
// timeline.takeStartSec).
const dir = import.meta.dir, root = `${dir}/..`;
const tl = await Bun.file(`${root}/tracks/01/take-20261203-105045-90s.timeline.json`).json();
const wav = new DataView((await Bun.file(`${root}/takes/take-20261203-105045-90s.synth.wav`).arrayBuffer()));
const mine = new Float32Array(await Bun.file(`${dir}/verify/demo-audio.f32`).arrayBuffer());
const n = mine.length / 2, off = Math.round(tl.takeStartSec * 48000);
let max = 0, se = 0, sr = 0, peakRef = 0, peakMine = 0, dot = 0, mm = 0;
for (let ch = 0; ch < 2; ch++) for (let i = 0; i < n; i++) {
  const ref = wav.getInt16(44 + ((off + i) * 2 + ch) * 2, true) / 32767, m = mine[ch * n + i];
  dot += ref * m; mm += m * m;
  peakRef = Math.max(peakRef, Math.abs(ref)); peakMine = Math.max(peakMine, Math.abs(m));
}
const gain = dot / mm; // the reference may carry a different peak-normalising scale
for (let ch = 0; ch < 2; ch++) for (let i = 0; i < n; i++) {
  const ref = wav.getInt16(44 + ((off + i) * 2 + ch) * 2, true) / 32767, m = mine[ch * n + i] * gain;
  max = Math.max(max, Math.abs(ref - m)); se += (ref - m) ** 2; sr += ref * ref;
}
console.log(`samples ${n} per channel (${(n / 48000).toFixed(2)} s), reference offset ${off}`);
console.log(`peak: reference ${peakRef.toFixed(4)}, demo ${peakMine.toFixed(4)}, best-fit gain ${gain.toFixed(5)}`);
console.log(`max abs diff ${max.toExponential(2)} (16-bit step is ${(1 / 32767).toExponential(2)}), error ${(10 * Math.log10(se / sr)).toFixed(1)} dB relative to the signal`);
