// bun native/tools/cmpaudio.ts ref.f32 native.f32: max abs difference, RMS of the difference, correlation, per channel.
const a = new Float32Array(await Bun.file(Bun.argv[2]).arrayBuffer()), b = new Float32Array(await Bun.file(Bun.argv[3]).arrayBuffer());
if (a.length !== b.length) throw new Error(`length ${a.length} vs ${b.length}`);
const N = a.length / 2;
for (const [name, o] of [["L", 0], ["R", N]] as const) {
  let mx = 0, at = 0, sd = 0, saa = 0, sbb = 0, sab = 0, pk = 0;
  for (let i = 0; i < N; i++) {
    const x = a[o + i], y = b[o + i], d = Math.abs(x - y);
    if (d > mx) { mx = d; at = i; }
    sd += d * d; saa += x * x; sbb += y * y; sab += x * y; pk = Math.max(pk, Math.abs(x));
  }
  console.log(`${name}: max |diff| ${mx.toExponential(3)} at sample ${at} (ref peak ${pk.toFixed(4)}), rms diff ${Math.sqrt(sd / N).toExponential(3)}, ref rms ${Math.sqrt(saa / N).toFixed(5)}, correlation ${(sab / Math.sqrt(saa * sbb)).toFixed(9)}`);
}
