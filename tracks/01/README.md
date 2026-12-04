# Track 01

The first finished piece: 90 seconds at 130 BPM, rendered 2026-12-04.

- `take-20261203-105045.json` is the original 30 s live take: the seed and every knob move.
- `take-20261203-105045-90s.json` is that take extended to 90 s (`bun tools/bounce.ts take-20261203-105045 --length 90`).
- `take-20261203-105045-90s.mid` is the MIDI it plays.

The take is the score. Copy the JSONs into `takes/` and run `bun tools/bounce.ts take-20261203-105045-90s` to re-render the video note for note. The rendered MP4, MIDI and stand-in synth audio are attached to the `track-01` GitHub release.
