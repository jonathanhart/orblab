---
project: orblab
task: Bounce a synced video of the orb graphics and the music they drive
effort: E3
phase: build
progress: 15/36
mode: algorithm
started: 2026-12-03T10:14:20-0500
updated: 2026-12-03T10:40:00-0500
---

## Problem

The orb and the music are two separate machines running on two separate clocks. The orb steps itself with the browser's `requestAnimationFrame` (variable `dt`, capped at 0.05 s) and uses `Math.random` for kick ripples. Its notes leave over Web MIDI through the IAC Driver and play in Ableton or Logic, which runs its own audio clock. A screen recording of the browser plus a recording of the DAW drifts, drops frames, and picks up MIDI jitter. Nothing exists yet that produces one file with both in it.

## Vision

You do a live take, jamming the knobs until it grooves, and hit stop. A few minutes later you have a vertical MP4. In it, every bead that crosses a plane flashes on the exact sample its note sounds, it never drifts by the end, and it looks crisp on a phone. The take you played is the take you get.

## Out of Scope

- Live streaming. This is an offline bounce only.
- Mixing and mastering the music beyond loudness normalization for the platform.
- Posting to social platforms automatically.
- Feeding the DAW's audio back into the orb as a closed loop (a possible later idea).
- Making the hosted artifact version do any of this. The bounce runs locally only.

## Principles

- **One master clock.** Sim time, counted in integer audio samples, is the only clock. Video frames and MIDI ticks are both derived from it. Nothing reads wall-clock time inside the sim.
- **Record inputs, not outputs.** A take is its seed plus every knob change, each stamped with a sim sample. Replaying the inputs regenerates the frames and the notes. Recording the screen is not a take.
- **Prove sync, don't assume it.** A click on the audio track and a flash on the video at t=0 are measured in the final file.

## Constraints

- bun and TypeScript only. ffmpeg is at `/opt/homebrew/bin/ffmpeg` (v9.0.2).
- Chrome only, because it has Web MIDI and WebCodecs.
- DAWs available: Ableton Live 10 Standard and Logic Pro.
- Exactly 30 or 60 fps, never 29.97. At 48 kHz, 30 fps gives exactly 1600 samples per frame.
- The fixed-step sim must be the same code path in live and render modes, or the take won't replay.

## Goal

`bun bounce.ts <take>` turns a recorded live take into a 1080×1920 H.264/AAC MP4. The sync marker's audio onset and its video flash line up within one frame, and the last note of the take lines up just as well, so the bounce provably has zero drift.

## Criteria

### Deterministic sim (the foundation)
- [x] ISC-1: The sim advances in a fixed step derived from the sample rate. rAF `dt` only feeds an accumulator.
- [x] ISC-2: All randomness in the sim and render paths comes from a seeded PRNG. Probe: grep `Math.random` returns 0 hits in the sim.
- [x] ISC-3: Anti: no `performance.now`, `Date`, or `audioCtx.currentTime` reads inside the sim or render paths.
- [x] ISC-4: Rendering the same seed and input log twice produces byte-identical frame hashes.
- [x] ISC-5: Per-frame alpha (trails, fades) is computed from sim time, not from a frame count.

### Live take recording
- [x] ISC-6: A Record button starts a take with a fresh seed and sim sample 0.
- [x] ISC-7: Every knob change is logged as `{sample, key, value}`.
- [x] ISC-8: Every note fired is logged as `{sample, channel, note, vel, durSamples}`.
- [x] ISC-9: Stopping writes `takes/<name>.json` to disk through the local bun server.
- [x] ISC-10: The take file holds the start state, seed, tempo, fps, and sample rate.
- [ ] ISC-11: Anti: recording a take does not change what the orb sounds or looks like live.

### MIDI export
- [x] ISC-12: `take → .mid` writes a type-1 file at 960 PPQ with a single fixed tempo.
- [x] ISC-13: A sync click note lands at tick 0, and the music starts after a pre-roll.
- [x] ISC-14: Each note's tick, converted back to samples, is within 1 ms of the logged sample.
- [x] ISC-15: Notes still held at the end of the take get note-offs.
- [x] ISC-16: The .mid has three tracks named x, y, z on channels 1, 2, 3, matching live.

### Audio bounce
- [ ] ISC-17: A DAW template project exists with the three instruments plus a click on its own track.
- [ ] ISC-18: The offline bounce starts exactly at bar 1 and includes the reverb tail.
- [ ] ISC-19: Anti: no free-running LFOs or arpeggiators in the template, so a re-bounce is identical.
- [ ] ISC-20: Two bounces of the same .mid null to silence when phase-inverted.

### Offline video render
- [ ] ISC-21: A `#render` mode replays the take frame by frame at t = n/fps with no rAF.
- [ ] ISC-22: The canvas backing store is 1080×1920 and ignores devicePixelRatio.
- [ ] ISC-23: Frames stream to ffmpeg, either as WebCodecs output or raw RGBA over a socket with backpressure.
- [ ] ISC-24: Frame 0 is a full white flash, the sync marker.
- [ ] ISC-25: The rendered frame count equals ceil(durationSamples / samplesPerFrame).
- [ ] ISC-26: Audio-reactive mode (step 8) gets its per-frame spectrum precomputed from the decoded WAV, not from the AnalyserNode.

### Mux and deliver
- [ ] ISC-27: ffmpeg muxes H.264 High (yuv420p, CRF 16–18) with AAC 48 kHz at 256 kbps or more.
- [ ] ISC-28: Output is tagged BT.709 and plays with correct color on an iPhone.
- [ ] ISC-29: Audio is normalized to about -14 LUFS with a -1 dBTP ceiling.
- [ ] ISC-30: `+faststart` is set. Probe: ffprobe shows moov before mdat.
- [ ] ISC-31: Video and audio are trimmed by the same pre-roll offset, without relying on `-shortest`.

### Sync proof
- [ ] ISC-32: `verify-sync.ts` finds the click onset sample and the flash frame in the final MP4.
- [ ] ISC-33: The click-to-flash offset is ≤ 1 frame (33 ms at 30 fps).
- [ ] ISC-34: The offset for the last note of the take equals the offset for the first note, within 1 ms. This means zero drift.
- [ ] ISC-35: Anti: the pipeline never uses screen recording or wall-clock capture.
- [ ] ISC-36: Antecedent: a 60-second test take bounces end to end with one command.

## Test Strategy

| isc | type | check | threshold | tool |
|-----|------|-------|-----------|------|
| 1–3 | static | grep sim/render paths for clocks and `Math.random` | 0 hits | rg |
| 4 | determinism | sha256 of frames from two renders | identical | bun script |
| 12–16 | unit | parse the exported .mid and compare to the take log | ≤1 ms | bun test |
| 20 | audio | phase-invert null test of two bounces | ≤ -90 dBFS | ffmpeg `amix` + `volumedetect` |
| 25, 30 | file | ffprobe frame count and atom order | exact | ffprobe |
| 28 | visual | open on phone or Interceptor screenshot | matches canvas | Interceptor |
| 32–34 | sync | onset detection vs. flash-frame luma | ≤1 frame, drift ≤1 ms | verify-sync.ts |

## Features

| name | description | satisfies | depends_on | parallelizable |
|------|-------------|-----------|------------|----------------|
| F1 Deterministic core | fixed-step sim, seeded PRNG, sample clock | 1–5 | — | no |
| F2 Take recorder | Record/Stop, input + note log, save via serve.ts | 6–11 | F1 | no |
| F3 MIDI export | take.json → .mid with click + pre-roll | 12–16 | F2 | yes (with F4) |
| F4 Offline renderer | #render mode, 1080×1920, stream to ffmpeg | 21–26 | F1, F2 | yes (with F3) |
| F5 DAW template | Ableton set, deterministic synths, click track | 17–20 | F3 | yes |
| F6 Mux + sync proof | bounce.ts orchestrates, verify-sync.ts gates | 27–36 | F3, F4, F5 | no |

## Decisions

- 2026-12-03 10:14: "Nanosecond" was reframed as sample-accurate with zero drift. A video frame lasts 16.7 to 33 ms, and an audio sample lasts 20.8 µs, which is the real resolution floor.
- 2026-12-03 10:14: The orb is the master clock. In step 9 the music *is* a function of the orb, so deriving both outputs from one replayed sim timeline beats syncing two recordings after the fact.
- 2026-12-03 10:14: Offline render was chosen over screen capture. A live capture can't guarantee no dropped frames or zero drift. A re-render can.
- 2026-12-03 10:14: Advisor pass confirmed the approach. It added: a pre-roll plus a sync marker, 960 PPQ with one fixed tempo, a ban on free-running LFOs, BT.709 tagging, and -14 LUFS.
- 2026-12-03 10:14: Open question for Jonathan: which DAW (Ableton 10 or Logic) owns the bounce, and which frame rate and aspect ratio come first.
- refined: 2026-12-03 10:20: Logic owns the bounce (Jonathan). Template is `~/Music/Logic/Orb_Synja.logicx`: 1 track, Serum 2 (AU `aumu Xf2X XFER`), 48 kHz, 120 BPM, 4/4. The .mid export carries the take's tempo, so Logic must adopt the MIDI file's tempo on import. Logic has no CLI, so the bounce step is import, then Bounce (⌘B) to a known path; UI scripting is a later option. The three orb channels (x/y/z) need routing in Logic: either Serum on all channels, or three tracks.
- refined: 2026-12-03 10:20: ISC-19/20 (bit-identical re-bounce) are at risk with Serum 2. Random oscillator phase, noise oscillators, and free-running LFOs vary between renders. That affects only the null test, not sync, because note timing comes from the .mid. Downgrade ISC-20 to "note onsets identical" unless Serum's phases are set to fixed.
- 2026-12-03 10:20: Default format is 1080×1920 vertical at 30 fps (1600 samples/frame at 48 kHz). Not yet confirmed by Jonathan.
- 2026-12-03 10:14: Delegation floor (soft) relaxed. This was a planning-only turn and the advisor was the second opinion. Forge or Engineer come in at BUILD.
- refined: 2026-12-03 10:24: Three Serum 2 tracks named x, y, z, one per orb axis (MIDI ch 1/2/3), all starting from the same settings so Jonathan can tune each. The .mid export writes one track per axis so each region drops onto its matching track.
- 2026-12-03 10:40: F1–F3 built. Sim ticks at a fixed 60 Hz; wall time only decides how many ticks run. Catch-up ticks skip drawing (notes come from bead positions alone), so live music keeps real time even when drawing is slow; replay draws every tick. Note times are logged on the 16th grid itself (fireStep gets how late the tick is), not the tick they were noticed on.
- 2026-12-03 10:40: The Start button no longer awaits AudioContext.resume(). That promise never settles without a trusted click, and only the preview synth needs it.
- 2026-12-03 10:40: ISC-11 left open. Starting a take resets the seed, lattice, ripples and trail buffer, so the first 16th after Record can lose a pending note and the trails blink once. It's cosmetic, but it is a change.
- 2026-12-03 10:40: Takes are gitignored. They're recordings, not source.

- 2026-12-04: Decision (Jonathan): the native engine (native/core/sim.c) is key- and scale-agnostic. The key (root pitch class 0-11) and the scale (semitone offsets, any length up to 12) are data in score.h (SCORE_KEY, SCORE_SCALE, SCORE_CHORD0). Everything that assumed 7 degrees derives from the scale length LEN: the plane index wraps by LEN per octave, the field heading turns 2π/LEN per degree (rounded to 7 decimals, which for LEN 7 is the 0.8975979 the page always used), and every pitch (axis bases 36/60/48, bass 36, chord register 48, ribbon lean 66, default chord 60+[0,4,7,11]) is relative to the key root. Chord rule: the four Rhodes voices stack every CSTEP-th scale degree, CSTEP = round(LEN/3), so 7 notes gives degrees +2,+4,+6,+8 (thirds, as before), 5 and 6 notes also thirds, 8-10 notes every third degree, 11-12 notes every fourth. Proof: with Track 01 (C, natural minor) the native notes stay 6880/6880 and the audio identical (max diff 5.8e-11); D dorian, F# major pentatonic, A harmonic minor, whole tone and chromatic renders emit only pitch classes of their scale (native/tools/checkscale.ts; the kick is a drum and not pitched). The JS demo is unchanged.

## Verification

- ISC-1/3: rg finds no Math.random or Date.now in index.html; performance.now only feeds live MIDI send times and PROF, not sim state.
- ISC-2/4: #selftest in Chrome via Interceptor: "SELFTEST ticks=720 ops=11 notes=891 replay1=MATCH replay2=MATCH hash1=3fab7781 hash2=3fab7781 frames=IDENTICAL".
- ISC-6–10: live take recorded via real clicks: "Saved take-20261203-103733 · 8.4s · 648 notes"; file on disk has seed, start, ops, notes.
- ISC-4 (live path): #replay=take-20261203-103733: "notes=648/648 MATCH".
- ISC-12–16: bun test tools/: 5 pass, 218 expects; worst note error under 1 ms; tracks t, x, y, z, sync; every note-on has a note-off.
- 2026-12-03 14:44: Since the plan above, built: pan by crossing position, background bass (orb centre in the lattice) with the hex-prism fabric field (exact ray tracing, rigid prisms tilted to one smooth surface, spinning pendulum-style about the screen-centre pivot), Rhodes chords from the fabric's four wave trains (lime/purple 2D ribbons), kick from bar 5, pop-out window, worker clock, take extension (`--length`), quick previews (`--preview`), fast-fail renders. Next: Chrome-free renderer, see PLAN-renderer.md (proposed; awaiting Jonathan: Deno OK? start phase 1?).
- 2026-12-04 11:10: Decision (Jonathan): every synja track generates its ANSI art in code at runtime; no ANSI is stored. Track 01 set the pattern (demo/src/art.ts) and made a 16K intro possible (16296 bytes on disk).
