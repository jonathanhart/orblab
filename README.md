# orblab

*watch from your ears, listen from your eyes*

Music made by geometry. A lattice of beads swims through invisible planes; every crossing is a note. The bass lives in a hex field, the Rhodes chords ride level ribbons across it, and a kick ripples the whole thing. Nothing is sequenced by hand: the score is a seed, a starting state and a few knob moves.

## Track 01: a 16K intro

**[demo/](demo/)** holds Track 01 as a 90s-style size-coded demo by synja: setup screen, loader, title card, the 90-second piece, ANSI credits and an exit to a DOS prompt. Music and graphics are generated at load time (a headless pass of the sim for the notes, an offline software synth for the audio, WebGL for the picture). The ANSI art is drawn by code too.

The release is one executable, `demo/dist/TRACK01`, at most 16384 bytes: a shell header (like a Linux 4K dropper) and the gzipped page. It needs macOS and Google Chrome.

```sh
demo/dist/TRACK01          # run it; any key skips to the credits
bun demo/build.ts          # rebuild it from demo/src (fails over 16384 bytes)
```

See [demo/README.md](demo/README.md) for how it is put together.

## Track 02: Zeta Seeking Zero

**[track02/](track02/)** is Riemann's hypothesis as a 5-minute demo: *the primes are a drum pattern made of the zeta zeros.* At load it finds the first 2,177 nontrivial zeros of ζ (Riemann–Siegel Z(t), no stored table) and synthesises the music from them: each zero is a tone, and Riemann's explicit formula sums their waves into spikes at the primes, which play the drums. The picture floats through the math with no ground and no up: ζ's contours and phase lines as 3D wires that funnel into every zero, the critical line Re(s) = ½ as a glowing axis, the camera steered by S(t), the zeros' own wobble. Rare zeros (Gram's-law breaks, close pairs, wide gaps) shimmer, and getting close to a zero celebrates. The equations ride on screen as it plays.

Play it at **[synja.com/02](https://synja.com/02/)** (drag to steer, hold G or space to fall into a zero, any key skips to the credits), or run the release: `track02/dist/TRACK02` (macOS and Google Chrome). The 16K size is a goal, not a rule: this release is a little over it.

```sh
track02/dist/TRACK02       # run it
bun track02/build.ts       # the release; --site builds the synja.com page
```

At the DOS prompt after the credits, try `RIEMANN`, `ZETA 0.5+14.1347I` and `WHY`.

## Orb Lab

`index.html` is the instrument: the orb, the knobs, the sequencer, and Web MIDI out to a DAW (Logic or Ableton through the IAC Driver).

```sh
bun serve.ts               # then open the printed localhost URL in Chrome
```

Takes you record are deterministic (seeded RNG, fixed 60 Hz tick), so a take replays note for note. `tools/bounce.ts` renders a take to video with its audio; [tracks/01/](tracks/01/) has the takes and MIDI for Track 01.

## Credits

Inspired first and foremost by BLASPHEMY (Moral Hard Candy demo). The full credits are in [demo/CREDITS.md](demo/CREDITS.md).

## License

[MIT](LICENSE)
