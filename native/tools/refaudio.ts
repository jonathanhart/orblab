// The reference: demo/src/synth.ts (the page's own synth), run headless under bun with a canvas stub, fed the take's notes.
// bun native/tools/refaudio.ts out.f32  -> L then R, 90 s, with compose()'s 1.5 s fade.
const stub: any = new Proxy(function () {}, { get: (t, p) => (p in t ? (t as any)[p] : () => stub), set: (t, p, v) => ((t as any)[p] = v, true), apply: () => stub });
(globalThis as any).document = { createElement: () => stub, getElementById: () => stub };
(globalThis as any).Path2D = class {};
const { synth } = await import("../../demo/src/synth.ts");
const { S } = await import("../../demo/src/sim.ts");
Object.assign(S, { depth: 0.75 }); // the synth reads S.depth, normally set by the sim reset
const take = await Bun.file(`${import.meta.dir}/../../tracks/01/take-20261203-105045-90s.json`).json();
const g = synth(take.notes); let r; while (!(r = g.next()).done);
const [l, rt] = r.value as Float32Array[];
const N = 5400 / 60 * 48000, F = 1.5 * 48000;
for (const c of [l, rt]) for (let i = N - F; i < N; i++) c[i] *= (N - i) / F;
await Bun.write(Bun.argv[2], new Blob([l.subarray(0, N), rt.subarray(0, N)]));
console.log("reference frames", l.length, "written", N);
