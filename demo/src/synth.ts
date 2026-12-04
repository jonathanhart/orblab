// The stand-in synth from tools/synth.ts, rendered in the page: lead / mid / bass / Rhodes FM / kick,
// every note laid where it was struck. Same voices and numbers; the sync clicks are left out.
import { SR, S } from "./sim";

/** A bead struck near the front plays at its full velocity, one at the back softer (and darker). */
const depthVel = (vel: number, z = -1, amount: number) => Math.max(1, Math.round(vel * (1 - 0.7 * amount * (Math.max(-1, Math.min(1, z)) + 1) / 2)));

/** Stereo, one Float32Array per ear. Each bead note sits where it was struck, left to right (equal-power pan). */
export function* synth(notes: number[][]): Generator<number, Float32Array[]> {
  const depth = S.depth, pi2 = 2 * Math.PI;
  const len = (axis: number, dur: number) => Math.ceil((axis === 5 ? 0.45 : dur + (axis === 4 ? 1.2 : 0.02)) * SR);
  let frames = 0;
  for (const [s, axis, , , durS] of notes) frames = Math.max(frames, s + len(axis, Math.max(0.06, durS / SR)));
  const L = new Float32Array(frames), Rt = new Float32Array(frames);

  let done = 0;
  for (const [s, axis, note, rawVel, durS, pan = 0, z] of notes) {
    if (done++ % 344 == 0) yield done / notes.length;
    const vel = depthVel(rawVel, z, depth);
    const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
    const f = 440 * 2 ** ((note - 69) / 12), v = vel / 127, dur = Math.max(0.06, durS / SR), n = len(axis, dur);
    let ph = 0, lp = 0, bp = 0, kp = 0;
    // The beads' filter: far = 0 on the near face, 1 deep at the back.
    const far = z === undefined ? 0 : (Math.max(-1, Math.min(1, z)) + 1) / 2 * depth;
    for (let i = 0; i < n; i++) {
      const t = i / SR, j = s + i;
      let y: number, l: number, r: number;
      if (axis === 5) {
        // Kick: a sine diving from 150 Hz to 48 Hz with a short click, gone in about a third of a second.
        kp = (kp + (48 + 102 * Math.exp(-t / 0.03)) / SR) % 1;
        y = (Math.tanh(1.6 * Math.sin(pi2 * kp)) * Math.exp(-t / 0.18) + (t < 0.002 ? 0.4 : 0)) * 0.55 * v;
        l = r = y;
      } else if (axis === 4) {
        // Rhodes: a two-operator FM tine (bright attack mellowing out), a slow decay while held,
        // a short release, and the suitcase tremolo panning it gently left and right.
        const rel = t < dur ? 1 : Math.exp(-(t - dur) / 0.35), idx = 0.35 + 1.8 * Math.exp(-t / 0.35);
        y = Math.sin(pi2 * f * t + idx * Math.sin(pi2 * f * t)) * Math.min(1, t / 0.003) * Math.exp(-t / 2.4) * rel * 0.11 * v;
        const trem = 0.5 + 0.35 * Math.sin(pi2 * 4.6 * t);
        l = y * (1 - trem) * 1.4; r = y * trem * 1.4;
      } else if (axis === 3) {
        // Bass: a sine with an 808-style pitch drop and a touch of drive, held for most of the bar.
        bp = (bp + f * (1 + 0.5 * Math.exp(-t / 0.012)) / SR) % 1;
        y = Math.tanh(2.2 * Math.sin(pi2 * bp)) * Math.min(1, t / 0.004) * Math.exp(-1.2 * t / dur) * 0.32 * v;
        l = r = y;
      } else {
        ph = (ph + f / SR) % 1;
        const osc = axis === 0 ? 2 * ph - 1 : axis === 1 ? (ph < 0.5 ? 1 : -1) : 1 - 4 * Math.abs(ph - 0.5);
        // One-pole lowpass sweeping down over the note, like a filter envelope.
        const cut = (axis === 0 ? 300 + 2500 * v : 2400 * (1 - 0.6 * far)) * (axis === 0 ? 180 / (300 + 2500 * v) : 900 / 2400) ** Math.min(1, t / dur);
        lp += (osc - lp) * (1 - Math.exp(-pi2 * cut / SR));
        y = lp * Math.min(1, t / 0.005) * Math.exp(-6.9 * t / dur) * 0.12 * v;
        l = y * gl; r = y * gr;
      }
      L[j] += l; Rt[j] += r;
    }
  }
  let peak = 0;
  for (let i = 0; i < frames; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rt[i]));
  if (peak > 0.98) for (let i = 0; i < frames; i++) { L[i] *= 0.98 / peak; Rt[i] *= 0.98 / peak; }
  return [L, Rt];
}
