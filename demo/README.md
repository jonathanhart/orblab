# Track 01 intro

A size-coded demo of Track 01 that behaves like a 90s PC demo: a text-mode setup screen, a loading bar, a title card, the 90-second piece (sound and graphics generated in the browser), BBS-style ANSI credits, and an exit to a DOS prompt. One HTML file of at most 16384 bytes on disk (a 16K intro: the JS is packed with Roadroller and unpacks itself), no network requests. `bun demo/build.ts` fails if the release is over.

## Run it

The release is the executable `demo/dist/TRACK01` (at most 16384 bytes): a shell header, like a Linux 4K dropper, followed by the gzipped page and end ANSI. It unpacks to a temp dir, opens its own chromeless Chrome, waits for the demo to quit, prints the end ANSI and cleans up. `~/.local/bin/track01` links to it. The Bun launcher below is still there for development.

```sh
bun demo/build.ts          # writes demo/dist/track01.html (the packed release) and fails if it is over 16384 bytes
demo/track01               # serve it, open it fullscreen in its own Chrome, quit back to the shell like a demo
```

`track01` is symlinked into `~/.local/bin` (which is on the PATH), so from anywhere:

```sh
ln -s ~/orblab/demo/track01 ~/.local/bin/track01   # once
track01 [--windowed] [--low]
```

It serves the page on a random localhost port, starts Chrome with a separate throwaway profile (your own Chrome and tabs are untouched), and when the demo quits it closes that Chrome and prints the end ANSI into the terminal. Ctrl-C closes it too. The built page also works opened straight from a file; it just stays at the DOS prompt.

Keys: Enter or click starts from the setup screen; arrows pick options; Esc quits; during the piece any key jumps to the credits; `f` or double-click toggles fullscreen.

## Layout

- `src/art.ts` draws the title card and the credits (frame, shade gradients, the big letters from a bitmap font) at runtime; `tools/mkans.ts` writes the same cells out as `.ans` files for the terminal.
- `src/score.ts` is the whole piece (seed, start state, knob moves); `sim.ts` is the engine cut down to what Track 01 uses; `synth.ts` the stand-in synth; `hex.glsl` the field and the final composite.
- `src/textmode.ts` and `show.ts` are the VGA text-mode renderer (9x16 cells, 16 colours, the IBM font for the glyphs used, block characters as exact patterns) and the screens. `src/vga.json` is the font (see `tools/mkfont.ts`).
- `credits.ans` / `intro.ans` are real ANSI files (CP437, SGR, SAUCE) generated from `src/art.ts`; `*.utf8.ans` are the same in UTF-8 for `cat`. They are not shipped in the page.
- The release's group name is kept out of tracked files: put it in `demo/group.txt` (gitignored) and the build adds it to the setup screen, title card, credits and exit text (the ANSI files then go to `demo/dist/`).

## Checks

- `bun demo/verify.ts check|frames|perf` drives the debug build (`bun demo/build.ts --debug`) in Chrome (needs `bun serve.ts` running); `bun demo/verify-audio.ts` compares the audio with the reference synth WAV.
- `bun demo/tools/e2e.ts` runs the launcher and the real page in headless Chrome, end to end, with screenshots in `demo/verify/`.

## The site build: drag to orbit

`bun demo/build.ts --site` also writes `dist/track01.site.html`, which is what synja.com serves (`bun site/build.ts` copies it). It is the release plus
drag-to-orbit: mouse or touch drag swings the camera round the orb (sideways = yaw, up and down = pitch, limited so you cannot go under the field),
and on release it eases back to the scripted camera in about a second. The field and the orb turn together; the ribbons are the music's and stay put.
Only during the piece; keys still skip, clicks still start. The 16K release has none of this: `main.ts` marks the site-only code (`//#site-begin`
.. `//#site-end`, `//#site <code>`, `/*s<code>*/`) and `build.ts` leaves it out of the release bundle, which is byte-for-byte the same JS as before.
`bun demo/tools/dragtest.ts` drives the drag with real input events from a headless Chrome (needs `--site --debug` and `bun serve.ts`).

## The equations

`EQUATIONS.md` derives what the piece computes (the clock, the bead lattice and its motion, the plane-crossing rule, the hex field, the bass, the chords, the kick), each tied to the code. `bun demo/tools/eqcheck.ts` (about 20 s, no browser) proves it:
it writes every equation out again from the document, runs the sim for the whole 90 s and compares. The site build also typesets them on the picture as each becomes audible (`src/eq.ts`, drawn with Canvas2D into a small texture once per change,
composited in `hex.glsl`'s last pass; the `//#site` marks now also work in `sim.ts` and `hex.glsl`). The 16K release does not carry them: even one static line costs about 260 bytes against the ~40 free, the whole overlay about 1.5 KB.

To run `verify.ts` beside another checkout: `PORT=4331 bun serve.ts`, then `SERVE_PORT=4331 LISTEN_PORT=4332 bun demo/verify.ts ...`.
