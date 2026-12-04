// Track 01 as data: the whole piece is this seed plus the knob moves.
// Copied from tracks/01/take-20261203-105045-90s.json (seed, start state, ops, ticks); the 6880-note log is left out.
// ops are [tick, knob, value]: at that tick the knob is set before the tick runs. Everything else in S is the start state (lat/long net, minor scale, key C, axes xyz and 16th-note timing are baked into the code).
export const SCORE = {
  seed: 2450008022,
  ticks: 5400, // 60 Hz sim ticks: 90 s
  t: 21.583333333333393, // the sim clock at take time 0
  S: {
    count: 1400, lines: 0.35, slide: 0, flow: 0.6, curl: 0.25, lineGlow: 0.8,
    trails: 0.3, bandGain: 1, kickGain: 1, sparkle: 0.8, patternMix: 0.35, voices: 0.08,
    poly: 3, tempo: 130, gridSize: 0.5, swim: 1, noteLen: 1, spin: 0.35,
    tilt: 0.45, dist: 2.6, freq: 4.2, speed: 1, threshold: -0.3, bumps: 0.06,
    glow: 14, glowGain: 0.42, rays: 1.03, passes: 3, rayGain: 0.9, warmth: 1,
    bass: 0.8, keys: 0.7, kick: 0.9, depth: 0.75, keyTurn: 4,
  },
  ops: [[895,"voices",0.15]] as [number, string, number][],
};
