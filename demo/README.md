# Track 01 intro

A size-coded demo of Track 01: one HTML file that composes and plays the 90-second piece in the browser.

- `bun demo/build.ts` writes `dist/track01.html` and prints raw / gzip / brotli sizes (fails over 56 KB gzip). `--debug` adds `track01.debug.html`, `--pack` tries Roadroller.
- `src/score.ts` is the whole piece (seed, start state, knob moves); `sim.ts` is the engine cut down to what Track 01 uses; `synth.ts` the stand-in synth; `hex.glsl` the field and the final composite.
- `bun demo/verify.ts check|frames|perf|play` drives the debug build in Chrome (needs `bun serve.ts` running); `bun demo/verify-audio.ts` compares the audio with the reference synth WAV.
