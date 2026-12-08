# orblab

Generative audio-visual pieces by synja, where the music and the picture both come from the same math. Each track is a size-coded demo: one small executable that builds its audio and graphics at load time, plus a web version on [synja.com](https://synja.com/).

| Track | Subject | Web | Release | Size |
|---|---|---|---|---|
| 01 | a lattice of beads crossing planes | — | `demo/dist/TRACK01` | 16.0 KB |
| 02 | Zeta Seeking Zero: the Riemann zeta function | [synja.com/02](https://synja.com/02/) | `track02/dist/TRACK02` | 17.0 KB |
| 03 | Mandelbrot meets Julia: z² + c | [synja.com/03](https://synja.com/03/) | `track03/dist/TRACK03` | 15.1 KB |
| 05 | 4.27: P vs NP, played | [synja.com](https://synja.com/) | `track05/dist/TRACK05` | 18.3 KB |

The releases run on macOS with Google Chrome. Everything builds with [Bun](https://bun.sh).

## Track 01

A 90-second piece in the style of a 90s intro: setup screen, loader, title card, the piece itself, ANSI credits, and an exit to a DOS prompt. A lattice of beads moves through invisible planes, and each crossing plays a note. The bass comes from a hex field and the chords from level sets across it. The notes come from a headless run of the simulation, the audio from an offline software synth, and the picture from WebGL. The ANSI art is generated too.

The release is a single file of 16,334 bytes (16.0 KB, under the 16,384-byte limit): a shell header followed by the gzipped page.

```sh
demo/dist/TRACK01          # run it; any key skips to the credits
bun demo/build.ts          # rebuild from demo/src (fails over 16,384 bytes)
```

Details are in [demo/README.md](demo/README.md).

## Track 02: Zeta Seeking Zero

A 5-minute piece built on the Riemann hypothesis. At load it computes the first 2,177 nontrivial zeros of ζ with the Riemann–Siegel Z function (no stored table). Each zero becomes a tone. Riemann's explicit formula sums those tones into spikes at the primes, and the spikes play the drums.

The picture shows ζ's contour and phase lines as 3D wireframe converging on each zero, with the critical line Re(s) = ½ as a lit axis. S(t) steers the camera. Unusual zeros (Gram's law failures, close pairs, wide gaps) are highlighted, and the equations are shown on screen as it plays.

On the web, drag to turn and pitch, hold G or space to fall into a zero, and press any key to skip to the credits. The release is 17,357 bytes (17.0 KB), slightly over the 16K target.

```sh
track02/dist/TRACK02       # run it
bun track02/build.ts       # the release; --site builds the synja.com page
```

At the DOS prompt after the credits, try `RIEMANN`, `ZETA 0.5+14.1347I` and `WHY`.

## Track 03: Mandelbrot meets Julia

An endless zoom through the Mandelbrot set and its Julia sets, both from z² + c. Nothing is filled in: each set is drawn only as lines, its equipotentials and external rays, woven over and under each other.

The camera tours Misiurewicz points. At these points, as Tan Lei proved in 1990, the Mandelbrot set and the Julia set for that c look the same when you zoom in far enough. At each stop the view dives in (down to about 10⁻²⁵, using a high-precision reference orbit and perturbation), the Julia set fades in over the Mandelbrot set, and the view pulls back out to the whole set before moving to the next point.

The music is synthesized from the same orbits. One voice follows the orbit of the current c, and the other follows a nearby point whose distance matches the current view width. As the zoom deepens, the two orbits track each other longer, and at the deepest point they play in unison.

Each launch uses a random seed that sets the opening path, the tour, the colours and the melodies; the musical rules stay the same. `?seed=N` replays a run, and `?seed=0` is the one in the video.

- Web: [synja.com/03](https://synja.com/03/) (sound is on; the browser asks for a tap first). Drag to turn and pitch, press **m** or the ♪ button to mute, and press **i** to jump to the first meeting at c = i.
- Video: [mandelbrot-meets-julia-1080p.mp4](https://media.synja.com/03/mandelbrot-meets-julia-1080p.mp4)
- Release: `track03/dist/TRACK03`, 15,458 bytes (15.1 KB), runs until you press Esc. To download it, take TRACK03.zip from the [release page](https://github.com/jonathanhart/orblab/releases/tag/track-03) and double-click `TRACK03.command` (the first time, right-click and choose Open).

```sh
track03/dist/TRACK03                  # run it
bun track03/build.ts                  # build the release and the web page
bun track03/verify.ts jumps=30@320    # check for frame-to-frame jumps (must be zero)
```

## Track 05: 4.27

P vs NP, played, and real time: nothing is pre-rendered. A real SAT solver (DPLL, 1962) works through random 3-SAT puzzles, and every step of its search is a note: a guess rings a bell, a forced move plucks, a broken rule clashes, a back-up glides away. The puzzles climb through the phase transition at 4.27 rules per switch, where half have an answer and half don't and the search is at its hardest. How long each puzzle plays is how hard it was, and the curve in the corner draws the hardness peak as it goes.

The picture is the same search. The tree grows in 3D, one branch per step, and every rule is drawn as a woven triangle between its three switches: gold when kept, violet while open, red the instant it breaks. That web of rules is what makes the problem hard. Around it, a ray-marched web of light; the camera falls through it for ever, orbits without bounds (over the poles, so looking up becomes looking down), dives in close, and breathes with a dolly-zoom vertigo. A heart beats on one and three. No textures: every strand carries its own glow.

- Web: [synja.com](https://synja.com/). It is live, not a video: drag to fly through it, scroll to move in and out, **m** mutes, **t** brings the title back. There is one more key, for anyone who types the question.
- Video: [4.27-v2-1080p.mp4](https://media.synja.com/05/4.27-v2-1080p.mp4)
- Release: `track05/dist/TRACK05`, 18,773 bytes (18.3 KB), runs until you press Esc or close the window. Over the 16K target, and worth it.

```sh
track05/dist/TRACK05                  # run it
bun track05/build.ts                  # build the release and the web page
bun track05/verify.ts camtrace        # how hard the camera moves over a sweep
```

Dared by Enzo.

## Orb Lab

`index.html` is the original instrument: the orb, its knobs, a sequencer, and Web MIDI output to a DAW (Logic or Ableton through the IAC Driver).

```sh
bun serve.ts               # then open the printed localhost URL in Chrome
```

Recorded takes are deterministic (seeded RNG, fixed 60 Hz tick), so a take replays note for note. `tools/bounce.ts` renders a take to video with audio. Takes are kept locally and are not in the repo.

## Credits

Inspired above all by BLASPHEMY's *Moral Hard Candy*. Full credits are in [demo/CREDITS.md](demo/CREDITS.md).

## License

[MIT](LICENSE)
