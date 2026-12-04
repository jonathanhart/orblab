// A song's breath rate: the pulse its motion should move at. Finds the beat period from how the
// sound's energy rises at note onsets (spectral flux), by autocorrelation, so a slow piece breathes
// slowly and a fast one quickly.
//   bun tools/breath.ts <audio file>
const SR = 11025, HOP = 256, WIN = 1024; // ~23 ms hops: fine enough for beats, cheap for long files

export async function breathOf(path: string) {
  const p = Bun.spawn(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", String(SR), "-f", "f32le", "-"], { stdout: "pipe" });
  const pcm = new Float32Array(await new Response(p.stdout).arrayBuffer());
  if (await p.exited !== 0) throw new Error(`ffmpeg couldn't read ${path}`);

  // Onset strength: summed rise in band energy from one hop to the next (only rises count).
  const BANDS = 24, nHop = Math.floor((pcm.length - WIN) / HOP);
  const flux = new Float32Array(nHop);
  let prev = new Float32Array(BANDS);
  for (let h = 0; h < nHop; h++) {
    const e = new Float32Array(BANDS), o = h * HOP;
    // Cheap band energies: a bank of one-pole bandpasses would do too; a strided DFT is enough here.
    for (let b = 0; b < BANDS; b++) {
      const f = 40 * Math.pow(4000 / 40, b / (BANDS - 1)), w = 2 * Math.PI * f / SR;
      let re = 0, im = 0;
      for (let i = 0; i < WIN; i += 2) { const x = pcm[o + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN)); re += x * Math.cos(w * i); im += x * Math.sin(w * i); }
      e[b] = Math.log1p(100 * Math.hypot(re, im));
    }
    let s = 0;
    for (let b = 0; b < BANDS; b++) s += Math.max(0, e[b] - prev[b]);
    flux[h] = s; prev = e;
  }
  // Remove the slow trend so only the pulse remains.
  const mean = flux.reduce((a, b) => a + b, 0) / nHop;
  for (let h = 0; h < nHop; h++) flux[h] -= mean;

  // Autocorrelate over 30–200 BPM and lean gently toward ~90 BPM (a listener's tactus) so a double or half tempo rarely wins.
  const hopSec = HOP / SR, best = { bpm: 0, score: -Infinity };
  for (let bpm = 30; bpm <= 200; bpm += 0.25) {
    const lag = 60 / bpm / hopSec, l0 = Math.floor(lag), fr = lag - l0;
    let ac = 0;
    for (let h = 0; h + l0 + 1 < nHop; h++) ac += flux[h] * (flux[h + l0] * (1 - fr) + flux[h + l0 + 1] * fr);
    const score = ac / (nHop - l0) * Math.exp(-0.5 * (Math.log2(bpm / 90) / 1.5) ** 2);
    if (score > best.score) Object.assign(best, { bpm, score });
  }
  // Breath: how the sim's motion clock should run against the 130 BPM it was tuned at.
  return { bpm: best.bpm, seconds: pcm.length / SR, breath: best.bpm / 130 };
}

if (import.meta.main) {
  const path = Bun.argv[2];
  if (!path) { console.error("usage: bun tools/breath.ts <audio file>"); process.exit(1); }
  const r = await breathOf(path);
  console.log(`${path.replace(/^.*\//, "")}  ${r.seconds.toFixed(1)}s  pulse ${r.bpm.toFixed(1)} BPM  breath ×${r.breath.toFixed(3)} (motion runs at ${(r.breath * 100).toFixed(0)}% of the 130 BPM tuning)`);
}
