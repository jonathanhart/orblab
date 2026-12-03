# Plan: Chrome-free renderer (straight to file)

Status: **proposed, not started.** Written 2026-12-03 14:44 EST at the end of a session, to reconvene on.

## Why

Video renders go through a Chrome tab (`#render=`): Chrome replays the take, each frame is read
back (2D canvas + WebGL), the layers are blended in JavaScript, and ~1 MB per frame is POSTed to
ffmpeg. That copying, not the shader, is the bottleneck: a 90 s video takes ~15+ min, and the
orb is drawn at 480 px then scaled up to 1080. Jonathan wants rendering that doesn't involve
Chrome and goes straight to file.

## Facts checked (2026-12-03)

- Machine: Apple M3 Pro, Metal 4.
- Deno 2.9.8 is installed (`/opt/homebrew/bin/deno`) and has WebGPU built in (headless, on Metal).
- Bun 1.3.6 has no WebGPU (`navigator.gpu` is absent), so it can't render on the GPU headless.

## Recommendation: one TypeScript engine, two hosts

Live = the Orb Lab page in Chrome. Offline = a headless Deno command rendering on the GPU to a
video file. Both import the same sim code and the same WebGPU (WGSL) shaders, so the video
always matches what was seen live.

### Phase 1: pull the sim out of the page
`sim.ts`, no DOM: seeded clock (60 Hz ticks, samples at 48 kHz), lattice and crossings, sequencer,
bass (orb centre in the lattice), Rhodes chords (fabric wave trains under the pivot), kick,
field equations (surface, pivot, pitch/roll/spin), take record/replay/ops.
**Gate:** replaying `take-20261203-105045` outside Chrome produces exactly the notes Chrome does.

### Phase 2: one GPU renderer
`render.ts` + WGSL, every layer as GPU passes: hex field (port of the current GLSL: rigid prisms
on the fabric surface, exact cell walk, 2×2 AA), chord ribbons, note boxes (x green, y red,
z gold), the orb (dots as instanced sprites, threads, glow, trails, radial-blur rays, amber
palette LUT), composite (backdrop screen orb, boxes over).
**Gate:** side-by-side frames match the current look.

### Phase 3: offline renderer
`offline.ts` (Deno): replay a take, render natively at 1080×1920, read frames back from the GPU,
stream to ffmpeg's hardware encoder (`h264_videotoolbox`). Keep the existing MIDI export, audio
(Logic WAV or stand-in synth), sync check and mux steps from `tools/bounce.ts`.
**Gate:** 90 s renders in a few minutes or less; sync check still 0 drift; notes match.

### Phase 4: live page on the GPU renderer
Smoother, sharper live sets; same pixels as the videos.

## Alternatives considered, not recommended

- Bun + Skia canvas (@napi-rs/canvas) + headless GL: keeps CPU drawing, about as slow as now.
- Native Swift/Metal app: fastest, but a second codebase in another language; live and video drift.

## Open decisions for Jonathan

1. His rule is "bun always". Bun can't do headless GPU rendering. **Is Deno OK for the offline
   renderer only?** Everything else stays bun.
2. **Go ahead with phase 1?** Stop after each phase's gate.

## Notes

- Pixels may differ very slightly between Chrome's WebGPU and Deno's (both Metal); notes are
  identical either way (CPU sim).
- Expect a few long sessions; the orb's 2D-canvas look (rays, trails, palette) is the bulk of
  the port.
- Live-set follow-ups discussed (not in this plan): MIDI scheduled a few ms ahead with Web MIDI
  timestamps (today notes land up to ~16 ms late on the 60 Hz tick), MIDI clock / Ableton Link
  sync, performance mode (fullscreen, MIDI controller knobs), 1080p live.
