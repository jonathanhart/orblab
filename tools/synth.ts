// Stand-in for the Logic bounce: renders a take's notes and sync clicks to a WAV laid out exactly
// like the .mid (bar 1 empty, click on bar 2, take from bar 3, click after the end). It sounds like
// the page's preview synth, not Serum; it exists so the pipeline runs end to end before a Logic
// bounce is dropped in at takes/<take>.wav.
import { depthOfTake, depthVel, type Take, type Timeline } from "./take2mid";

/** Interleaved stereo; each note sits where it was struck, left to right (equal-power pan). */
export function renderTakeAudio(tk: Take, tl: Timeline): Float32Array {
  const sr = tl.sampleRate, frames = Math.ceil((tl.syncClicksSec[1] + 1) * sr), out = new Float32Array(frames * 2);
  const start = Math.round(tl.takeStartSec * sr);

  const depth = depthOfTake(tk);
  for (const [s, axis, note, rawVel, durS, pan = 0, z] of tk.notes) {
    const vel = depthVel(rawVel, z, depth);
    const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
    const f = 440 * 2 ** ((note - 69) / 12), v = vel / 127, dur = Math.max(0.06, durS / sr);
    const len = Math.ceil((axis === 5 ? 0.45 : dur + (axis === 4 ? 1.2 : 0.02)) * sr), i0 = start + Math.round(s * sr / tk.sampleRate);
    let ph = 0, lp = 0, bp = 0, kp = 0;
    for (let i = 0; i < len && i0 + i < frames; i++) {
      const t = i / sr;
      ph = (ph + f / sr) % 1;
      if (axis === 5) {
        // Kick: a sine diving from 150 Hz to 48 Hz with a short click, gone in about a third of a second.
        kp = (kp + (48 + 102 * Math.exp(-t / 0.03)) / sr) % 1;
        const y = (Math.tanh(1.6 * Math.sin(2 * Math.PI * kp)) * Math.exp(-t / 0.18) + (t < 0.002 ? 0.4 : 0)) * 0.55 * v;
        out[2 * (i0 + i)] += y; out[2 * (i0 + i) + 1] += y;
        continue;
      }
      if (axis === 4) {
        // Rhodes: a two-operator FM tine (bright attack mellowing out), a slow decay while held,
        // a short release, and the suitcase tremolo panning it gently left and right.
        const held = t < dur, rel = held ? 1 : Math.exp(-(t - dur) / 0.35);
        const idx = 0.35 + 1.8 * Math.exp(-t / 0.35);
        const y = Math.sin(2 * Math.PI * f * t + idx * Math.sin(2 * Math.PI * f * t)) * Math.min(1, t / 0.003) * Math.exp(-t / 2.4) * rel * 0.11 * v;
        const trem = 0.5 + 0.35 * Math.sin(2 * Math.PI * 4.6 * t);
        out[2 * (i0 + i)] += y * (1 - trem) * 1.4; out[2 * (i0 + i) + 1] += y * trem * 1.4;
        continue;
      }
      if (axis === 3) {
        // Bass: a sine with an 808-style pitch drop and a touch of drive, held for most of the bar.
        const fb = f * (1 + 0.5 * Math.exp(-t / 0.012));
        bp = (bp + fb / sr) % 1;
        const y = Math.tanh(2.2 * Math.sin(2 * Math.PI * bp)) * Math.min(1, t / 0.004) * Math.exp(-1.2 * t / dur) * 0.32 * v;
        out[2 * (i0 + i)] += y; out[2 * (i0 + i) + 1] += y;
        continue;
      }
      const osc = axis === 0 ? 2 * ph - 1 : axis === 1 ? (ph < 0.5 ? 1 : -1) : 1 - 4 * Math.abs(ph - 0.5);
      // One-pole lowpass sweeping down over the note, like the preview's filter envelope.
      const far = z === undefined ? 0 : (Math.max(-1, Math.min(1, z)) + 1) / 2 * depth; // 0 near face … 1 deep at the back
      const cut = (axis === 0 ? 300 + 2500 * v : 2400 * (1 - 0.6 * far)) * (axis === 0 ? 180 / (300 + 2500 * v) : 900 / 2400) ** Math.min(1, t / dur);
      lp += (osc - lp) * (1 - Math.exp(-2 * Math.PI * cut / sr));
      const env = Math.min(1, t / 0.005) * Math.exp(-6.9 * t / dur);
      const y = lp * env * 0.12 * v;
      out[2 * (i0 + i)] += y * gl; out[2 * (i0 + i) + 1] += y * gr;
    }
  }
  // Sync clicks: 4 ms of 2 kHz at full scale, sharp enough to find to the sample.
  for (const c of tl.syncClicksSec) {
    const i0 = Math.round(c * sr);
    for (let i = 0; i < 0.004 * sr; i++) { const y = 0.9 * Math.sin(2 * Math.PI * 2000 * i / sr); out[2 * (i0 + i)] += y; out[2 * (i0 + i) + 1] += y; }
  }
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  if (peak > 0.98) for (let i = 0; i < out.length; i++) out[i] *= 0.98 / peak;
  return out;
}

export function wav(samples: Float32Array, sr: number, channels = 2): Uint8Array {
  const b = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); b.setUint32(4, 36 + samples.length * 2, true); str(8, "WAVE");
  str(12, "fmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, channels, true);
  b.setUint32(24, sr, true); b.setUint32(28, sr * 2 * channels, true); b.setUint16(32, 2 * channels, true); b.setUint16(34, 16, true);
  str(36, "data"); b.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Uint8Array(b.buffer);
}
