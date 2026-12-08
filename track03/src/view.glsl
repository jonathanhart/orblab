#extension GL_OES_standard_derivatives : enable
precision highp float;
// The lovers: the Mandelbrot set and a Julia set, one equation z -> z*z + c, each drawn only as threads, and the two woven together.
// A set's threads: its equipotentials (level lines of the escape time) and its external rays (lines of constant arg z at escape),
// which split in two going inward. Inside, the contours of the orbit's closest pass to 0. Along the edge, a glow from the distance estimate.
// Each of the two layers is a slice of the 4-D family (z0, c): z0 = k w, c = (1-k) w + k c0; k = 0 is the Mandelbrot set, k = 1 the Julia
// set of c0. A layer's view is a centre (done on the CPU, in doubles: the reference orbit uZ / uY) plus the complex factor m: w = centre + m uv.
// Pixels iterate only their offset from the reference (perturbation), so the dive into c = i can go on for ever without losing precision.
uniform vec2 uRes;
uniform vec4 uT;              // time, the pulse (each kick swells the fabric), the wave amount (the music's energy), the fade
uniform vec4 uG;              // the drag: -, -, the turn, the pitch (the plane tilted away from you)
float gJ = 1.; // how much bigger a pixel is here than at the centre (the pitch's perspective), so threads keep their width
uniform vec4 uK;              // the last kick: its age (s), its strength
uniform vec4 uW;              // the high: liquid warp, the swirl, the breath, the hue drift
uniform vec4 uAP, uAQ, uBP, uBQ; // per layer, P: m (x, y), k, presence; Q: the reference's c (for after it escapes), its length, 1 when deep on a doorway
uniform vec2 uZ[200], uY[200]; // the two references' orbits (zero past their ends)
uniform vec2 uA; // temporal smoothing: this frame's sub-pixel shift (main.ts blends the frames)
uniform vec4 uN[3]; // the Christmas lights: how lit each of the 12 notes' bulbs is now (the lovers' notes, as they sound)
const float TAU = 6.2831853, R2 = 1e5;
vec2 cm(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
/** A thread across the field x (a line at each integer); g = how much x changes per pixel. Core, soft halo, faded out where too dense. */
float lit(float c) { vec4 k = vec4(0., 1., 2., 3.); return dot(uN[0], vec4(equal(k, vec4(c)))) + dot(uN[1], vec4(equal(k + 4., vec4(c)))) + dot(uN[2], vec4(equal(k + 8., vec4(c)))); } // note c's light, without a loop
float thread(float x, float g, float sw) { // sw: the stroke's swell now, -1..1 (from a phase that must not jump across escape bands)
  float d = abs(fract(x + .5) - .5) / max(g, 1e-6) / (1. + .55 * sw) / (1. + .3 * uT.y); // every fibre thickens on the beat // the stroke swells and thins along the thread, like ink
  return (smoothstep(1.3, .2, d) + .2 * exp(-d * .3)) * smoothstep(.45, .1, g);
}
/** One set at this pixel. Out: its threads' light (rays, equipotentials or inner contours), the edge glow, and the thread index for the weave. */
void set(bool b, vec2 uv, vec4 P, vec4 Q, out float ray, out float eq, out float glow, out float id, out float bulb, out float cls) {
  float T = uT.x * .25, k = P.z, sa = max(abs(P.x), abs(P.y)), pix = sa * length(P.xy / max(sa, 1e-37)) / (.5 * uRes.y) * gJ; // the length taken without squaring the tiny numbers: at 1e-20 their squares underflow a float
  vec2 w = cm(P.xy, uv), d = k * w, dc = (1. - k) * w, dz = vec2(k * pix, 0.), z = vec2(0.), zt = vec2(1.), dt = vec2(1.);
  float n = -1., tr = 1e9, acc = 0., per = 8., accS = 0., iS = 0., big = 0.; vec2 zs = vec2(1e9); // zs: z saved at iterations 8, 16, 32, ... (the periodicity check), with the soft sum and the iteration then
  for (int i = 0; i < 120; i++) { // 120: a pixel still going by then is drawn as inside anyway (see late)
    float fi = float(i), m = step(Q.z - 1., fi); // m: past the reference's end, the pixel iterates z itself
    vec2 Z = b ? uY[i] : uZ[i];
    z = Z + d;
    float q = dot(z, z);
    if (q > R2) { n = fi; break; }
    if (fi > 0. && Q.w < .5) { acc += exp(-q * 6.); if (q < tr) { tr = q; zt = z; dt = dz; } } // the inner threads
    // an orbit that comes back to where it was has settled into a cycle: inside for good, so stop (the soft sum carried on to the cap at the rate of its last whole cycles, the same as if it had run on: scaled by when the cycle was noticed, it jumped from pixel to pixel and frame to frame, a boiling inside the little Mandelbrot sets)
    if (Q.w < .5 && dot(z - zs, z - zs) < 1e-12 * max(q, 1e-6)) { acc += (acc - accS) / max(fi - iS, 1.) * (119. - fi); break; } // not when deep on a doorway (Q.w): there an orbit shadows the repelling cycle for a long while, which looks like settling
    if (fi == per) { zs = z; per *= 2.; accS = acc; iS = fi; }
    dz = 2. * cm(z, dz) + vec2((1. - k) * pix, 0.); // dz: d z / d(pixel), not per unit of the plane: deep down (1e-25) the per-unit one passes 1e27 and its square overflows a float
    if (abs(dz.x) + abs(dz.y) > 1e15) { dz *= 1e-15; big = 1.; } // near a rim it grows ~2.5x a step and overflowed a float within ~100 steps: inf, then NaN, a black pixel (the rims of the little Mandelbrot sets sparkled black as the zoom moved). Kept in range; big: it is enormous, the pixel is a hair from the edge
    d = mix(d, z, m);
    d = cm(2. * Z * (1. - m) + d, d) + dc + m * Q.xy;
  }
  ray = 0.; eq = 0.; glow = 0.; id = 0.; bulb = 0.; cls = 0.;
  // the inner threads: contours of how much of its orbit the pixel spends near 0 (a soft sum over every pass, so the contours flow; the
  // closest pass alone jumps from one pass to another), drawn for every pixel; their density estimated from the closest pass
  float x = -log(acc + 1e-6) * 1.1 - T * .25, inner = thread(x, length(dt) / max(length(zt), 1e-20) * 2.2, sin(T + x)) * .5;
  // a pixel still undecided at the cap: truly inside, its orbit settles and its derivative stays small; a hair from the edge (a little
  // Mandelbrot set's rim, a Julia set's branch: it never has an inside) the derivative blows up, about 1 / its distance in pixels. So
  // near an edge it glows like the edge instead of being painted inside (a fringe of black specks that boiled as the zoom moved)
  float adz = big > 0. ? 1e30 : length(dz), edge = smoothstep(.002, .05, adz);
  // the threads' fields, for every pixel (0 for one still going at the cap), so their screen derivatives come from whole quads: taken
  // inside the branch below they were undefined wherever escaped and unescaped pixels shared a quad, round every little Mandelbrot set
  float lz = log(dot(z, z)) * .5, az = adz;
  float t = 1. - log2(lz / log(sqrt(R2)));        // inside the escape band: 0 at its outer edge, 1 at its inner edge
  float nu = n - 1. + t, a = atan(z.y, z.x) / TAU + .5;
  float wav = uT.z * sin(3.14159 * t);              // waves vanish at the band edges, so the threads stay joined across them (the ray count must be even: going in, ray j becomes ray 2j)
  float ax = n >= 0. ? a * 8. + wav * (.5 + uW.x * 4.) * sin(TAU * (nu * .5 - T * .3) + sin(T * .7 + nu)) : 0.;
  float ex = n >= 0. ? nu * 2. - T * .45 + wav * (.35 + uW.x * 3.) * sin(TAU * (a * 3. + T * .2) + 1.5 * sin(T * .5 + a * TAU)) : 0.;
  float fa = fwidth(ax), fe = fwidth(ex); // how fast each field changes per screen pixel, wobble and all
  // the strokes swell and thin along each thread like ink; near the set the swell ran faster than a pixel can show and the lines broke into
  // dots that reshuffled every frame: where its phase moves more than about a radian per pixel, the swell calms
  float wr = n >= 0. ? TAU * (nu * .7 - T * .8) : 0., we = n >= 0. ? TAU * T * .4 + sin(3.14159 * t) * TAU * a * 5. : 0., sr = sin(wr) * smoothstep(1.2, .4, fwidth(wr)), se = sin(we) * smoothstep(1.2, .4, fwidth(we));
  if (n >= 0.) {
    float gn = az / (length(z) * lz * log(2.)), ga = az / length(z) / TAU, j = floor(ax + .5), l = floor(ex + .5);
    // a thread's width per pixel: its analytic density, or what the screen sees when that is more (the waves crowd the lines past the
    // estimate; there they sparkled into dots that reshuffled every frame round the little Mandelbrot sets, now they fade). fa jumps
    // at the angle's branch cut: ignored there
    ray = thread(ax, max(ga * 8., fa < 3. ? fa : 0.), sr) * mix(1., smoothstep(0., .7, t), mod(j, 2.)) ; if (ray > .01) ray *= 1. + .9 * lit(mod(j * 7., 12.)); // the new half of the rays grows in; each ray belongs to a note and flares when it sounds
    eq = thread(ex, max(gn * 2., fe), se) * (1. + .6 * smoothstep(.85, 1., fract(ex * .5 + .25))) ; if (eq > .01) eq *= 1. + .6 * lit(mod(l * 5., 12.)); // and each equipotential (looked up only on a fibre)
    // within one set: chequered over and under at each crossing
    // a bulb at every knot of the net (where a ray crosses an equipotential); each of the 12 notes owns a scattering of them
    // a round bulb, sized in pixels: how far this pixel is from the knot along each thread; gone where the net is too dense to hang lights on
    float room = smoothstep(.3, .08, max(ga * 8., gn * 2.));
    if (room > 0.) { float dr = abs(fract(ax + .5) - .5) / max(fa, 1e-6), de = abs(fract(ex + .5) - .5) / max(fe, 1e-6), r2 = dr * dr + de * de; // true screen pixels, wobble and all
      if (r2 < 150.) bulb = (exp(-r2 / 5.) + .3 * exp(-r2 / 30.)) * room * mix(1., smoothstep(0., .7, t), mod(j, 2.)); } // only where there is room for lights, and near a knot
    cls = mod(j * 7. + l * 5., 12.);
    float over = mod(j + l, 2.);
    ray *= 1. - over * .85 * smoothstep(.2, .9, eq); eq *= 1. - (1. - over) * .85 * smoothstep(.2, .9, ray);
    glow = exp(-length(z) * lz / max(az, 1e-20) * .35);
    id = ax + ex; // the weave's parity field: whole numbers on the threads, continuous between them
    // a pixel that took very long to escape looks like an inside one, so when c steps off the set the inside dissolves gradually instead
    // of flashing into glow in one frame
    float late = smoothstep(104., 118., nu); // only right at the cap: deep plunges escape late (70-100 iterations) and must stay threads. On the continuous count: on the whole one, each pixel's fade stepped as the zoom ticked it up
    ray *= 1. - late; bulb *= 1. - late; glow = mix(glow, edge, late); eq = mix(eq, inner * (1. - edge), late); id = mix(id, x, late);
  } else { eq = inner * (1. - edge); id = x; glow = edge; }
}
/** The bulbs' colours: red, green, gold, blue, white. */
vec3 xmas(float c) { float i = mod(c, 5.); return i < .5 ? vec3(1., .12, .1) : i < 1.5 ? vec3(.15, 1., .25) : i < 2.5 ? vec3(1., .72, .12) : i < 3.5 ? vec3(.25, .45, 1.) : vec3(1., .96, .85); }
void main() {
  vec2 uv = (gl_FragCoord.xy + uA.xy - .5 * uRes) / (.5 * uRes.y);
  // drag: the pitch tilts the plane away from you in perspective (a plane seen at an angle, its far side towards the horizon), then the
  // turn spins it round its centre; both act on screen coordinates, so they are exact at any depth
  float pc = cos(uG.w), ps = sin(uG.w), den = 1. - uv.y * ps / 2.4;
  float sky = smoothstep(.04, .3, den); den = max(den, .04);
  uv = vec2(uv.x, uv.y / pc) / den; gJ = 1. / (den * den);
  uv = mat2(cos(uG.z), sin(uG.z), -sin(uG.z), cos(uG.z)) * uv;
  // the fabric is liquid: a slow two-octave drift, a swirl at the heart that winds up in the transitions, and a breath
  float T = uT.x * .25, r2 = dot(uv, uv), sw = uW.y * exp(-r2 * 1.2) + T * .035 + .3 * sin(T * .2); // plus a dizzy spin and sway that never stops
  uv = mat2(cos(sw), sin(sw), -sin(sw), cos(sw)) * uv;
  uv += uW.x * vec2(sin(uv.y * 3.1 + T * .7) + .5 * sin(uv.y * 7.3 + uv.x * 2. - T * 1.1), cos(uv.x * 2.7 - T * .6) + .5 * cos(uv.x * 6.1 + uv.y * 1.7 + T * .9));
  uv *= 1. + uW.z * sin(T * 1.3 + r2 * 2.);
  float ra, ea, ga, ia, rb, eb, gb, ib, ba, ca, bb, cb;
  if (uAP.w > 0.) set(false, uv, uAP, uAQ, ra, ea, ga, ia, ba, ca); else { ra = 0.; ea = 0.; ga = 0.; ia = 0.; ba = 0.; ca = 0.; } // a hidden layer costs nothing (deep down only Julia is seen)
  if (uBP.w > 0.) set(true, uv, uBP, uBQ, rb, eb, gb, ib, bb, cb); else { rb = 0.; eb = 0.; gb = 0.; ib = 0.; bb = 0.; cb = 0.; }
  // the lovers' weave: where a thread of one crosses a thread of the other, they take turns passing over
  float A = max(ra, ea) * uAP.w, B = max(rb, eb) * uBP.w, over = .5 - .5 * cos(3.14159 * (ia + ib)); // which lover passes over: alternating at each crossing as before (0 or 1 where both threads lie on whole numbers), but continuous between: the whole-number parity flipped along hard lines that cut threads off mid-stroke, jagged, all through the merge
  float sa = 1. - (1. - over) * .9 * smoothstep(.15, .8, B), sb = 1. - over * .9 * smoothstep(.15, .8, A);
  vec3 mv = vec3(.3, .38, 1.), gold = vec3(1., .72, .3), rose = vec3(1., .2, .5), peach = vec3(1., .62, .55), edge = vec3(1., .85, .92);
  vec3 col = (mv * ra + gold * ea * .9) * uAP.w * sa + (rose * rb + peach * eb * .9) * uBP.w * sb;
  // the beat: the fibres swell, and a ring of light runs out through them from the middle with each kick
  float rr = length(uv) - uK.x * 2.4, ring = uK.y * exp(-rr * rr * 18.) * exp(-uK.x * 1.5);
  col *= 1. + .12 * uT.y + .8 * ring;
  col += edge * (ga * uAP.w + gb * uBP.w) * (1. + uT.y);
  if (ba + bb > .002) col += (xmas(ca) * ba * lit(ca) * uAP.w + xmas(cb) * bb * lit(cb) * uBP.w) * 2.4 * (1. + 1.2 * uT.y); // most pixels are nowhere near a bulb; the bulbs flare on the beat
  // the hue drifts in the highs (a rotation about the grey axis)
  float h = uW.w, ch = cos(h), sh = sin(h); vec3 kk = vec3(.57735);
  col = col * ch + cross(kk, col) * sh + kk * dot(kk, col) * (1. - ch);
  gl_FragColor = vec4((1. - exp(-max(col, 0.) * 1.4)) * uT.w * sky, 1.); // past the horizon: dark
}
