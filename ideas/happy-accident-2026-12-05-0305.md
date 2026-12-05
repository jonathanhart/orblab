# Happy accident, 2026-12-05 03:05

![the accident](happy-accident-2026-12-05-0305.png)

Hex prisms blown out to white with cyan and yellow edges, the orb a dark smeared hole with inky blue blobs, the chord ribbons
black with magenta edges. It is not a bug in Track 01's renderer. It is the right-hand panel of
`demo/verify/side-15.png`: the "difference x8" image that `demo/tools/imgdiff.ts` writes, shown at t = 15 s, from the one build
where the new cell map was addressed wrongly. Jonathan's screenshot is that panel (480 px wide, cropped a little at the bottom).
The Track 01 renderer never drew this; two pictures were subtracted and the result was amplified.

## Recipe (all of it)

1. Picture A: `demo/verify/before/demo-15.png`, the untouched Track 01 at 15 s (commit 217628a's parent shader, 4 rays per pixel).
2. Picture B: the same instant from the build between 487b8c5 and aeefea6 that had the cell-map lookup half a texel wrong. The
   field then reads each prism's height and slope from the wrong texels, so the prisms lean at random: B is a darker, jagged field
   (the middle panel of that `side-15.png`, mean difference 36/255 against A).
3. The panel is, per pixel and per colour channel, `min(255, 8 * abs(A - B))` with alpha 255. From `imgdiff.ts`:

```ts
for (let c = 0; c < 3; c++) { const e = Math.abs(a.d[i + c] - b.d[i + c]); diff[i + c] = Math.min(255, e * 8); }
diff[i + 3] = 255;
```

   Where A and B agree the pixel is black (the orb's centre, the ribbons where both are green-on-green); where the field differs
   by more than 32/255 in a channel it clips to full white. That is why the prisms are white, the ribbons (bright in both, so
   they cancel) are black, and the magenta edge is the ribbon's glow, which A has in red and blue but B has darker.

## The bug that made B (one line in `cellAt`, `demo/src/hex.glsl`)

Wrong (texel centre counted twice, so every lookup lands on the neighbouring texel pair):

```glsl
vec2 t = vec2(mod(j, 128.0), mod(m, 128.0)) + 0.5;
vec4 a = texture2D(uCell, vec2(2.0 * t.x, t.y) / vec2(256.0, 128.0)), b = texture2D(uCell, vec2(2.0 * t.x + 1.0, t.y) / vec2(256.0, 128.0));
```

Right (what shipped in aeefea6):

```glsl
vec2 t = vec2(mod(j, 128.0) * 2.0 + 0.5, mod(m, 128.0) + 0.5) / vec2(256.0, 128.0);
vec4 a = texture2D(uCell, t), b = texture2D(uCell, t + vec2(1.0 / 256.0, 0.0));
```

(With the wrong line, `uCell` also ran with `uL`/`uCell` defaulting to unit 0 for one draw, which Chrome logged as a feedback loop;
that is not part of the look.)

## To make it a look for a track

The look is "the difference of two renderings of the same instant, amplified x8". As a shader it needs both images live: render
the field twice (say with and without a perturbation such as the half-texel offset above, or a different `uT`), then
`gl_FragColor = vec4(min(vec3(1.0), 8.0 * abs(a - b)), 1.0)`. Perturbing the cell lookup by a fraction of a texel
(`+ vec2(0.5 / 256.0, 0.0)`) is the knob that sets how wrong the prisms lean. Not in Track 01.
