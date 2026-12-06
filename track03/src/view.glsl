precision highp float;
// The lovers: the Mandelbrot set and a Julia set, one equation z -> z*z + c, each drawn only as threads, and the two woven together.
// A set's threads: its equipotentials (level lines of the escape time) and its external rays (lines of constant arg z at escape),
// which split in two going inward. Inside, the contours of the orbit's closest pass to 0. Along the edge, a glow from the distance estimate.
// Each of the two layers is a slice of the 4-D family (z0, c): z0 = k w, c = (1-k) w + k c0; k = 0 is the Mandelbrot set, k = 1 the Julia
// set of c0. A layer's view is a centre (done on the CPU, in doubles: the reference orbit uZ / uY) plus the complex factor m: w = centre + m uv.
// Pixels iterate only their offset from the reference (perturbation), so the dive into c = i can go on for ever without losing precision.
uniform vec2 uRes;
uniform vec4 uT;              // time, the beat flash, the wave amount, -
uniform vec4 uAP, uAQ, uBP, uBQ; // per layer, P: m (x, y), k, presence; Q: the reference's c (for after it escapes), its length, -
uniform vec2 uZ[200], uY[200]; // the two references' orbits (zero past their ends)
const float TAU = 6.2831853, R2 = 1e5;
vec2 cm(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
/** A thread across the field x (a line at each integer); g = how much x changes per pixel. Core, soft halo, faded out where too dense. */
float thread(float x, float g) {
  float d = abs(fract(x + .5) - .5) / max(g, 1e-6);
  return (smoothstep(1.3, .2, d) + .2 * exp(-d * .3)) * smoothstep(.45, .1, g);
}
/** One set at this pixel. Out: its threads' light (rays, equipotentials or inner contours), the edge glow, and the thread index for the weave. */
void set(bool b, vec2 uv, vec4 P, vec4 Q, out float ray, out float eq, out float glow, out float id) {
  float T = uT.x, k = P.z, pix = length(P.xy) / (.5 * uRes.y);
  vec2 w = cm(P.xy, uv), d = k * w, dc = (1. - k) * w, dz = vec2(k, 0.), z = vec2(0.), zt = vec2(1.), dt = vec2(1.);
  float n = -1., tr = 1e9;
  for (int i = 0; i < 200; i++) {
    float fi = float(i), m = step(Q.z - 1., fi); // m: past the reference's end, the pixel iterates z itself
    vec2 Z = b ? uY[i] : uZ[i];
    z = Z + d;
    float q = dot(z, z);
    if (q > R2) { n = fi; break; }
    if (fi > 0. && q < tr) { tr = q; zt = z; dt = dz; }
    dz = 2. * cm(z, dz) + vec2(1. - k, 0.);
    d = mix(d, z, m);
    d = cm(2. * Z * (1. - m) + d, d) + dc + m * Q.xy;
  }
  ray = 0.; eq = 0.; glow = 0.; id = 0.;
  if (n >= 0.) {
    float lz = log(dot(z, z)) * .5, az = length(dz);
    float t = 1. - log2(lz / log(sqrt(R2)));        // inside the escape band: 0 at its outer edge, 1 at its inner edge
    float nu = n - 1. + t, gn = az / (length(z) * lz * log(2.)) * pix;
    float a = atan(z.y, z.x) / TAU + .5, ga = az / length(z) / TAU * pix;
    float wav = uT.z * sin(3.14159 * t);              // waves vanish at the band edges, so the threads stay joined across them
    float ax = a * 7. + wav * .35 * sin(TAU * (nu * .5 - T * .3)), j = floor(ax + .5);
    ray = thread(ax, ga * 7.) * mix(1., smoothstep(0., .7, t), mod(j, 2.)); // the new half of the rays grows in
    float ex = nu * 2. - T * .45 + wav * .25 * sin(TAU * (a * 3. + T * .2)), l = floor(ex + .5);
    eq = thread(ex, gn * 2.) * (1. + .6 * smoothstep(.85, 1., fract(ex * .5 + .25)));
    // within one set: chequered over and under at each crossing
    float over = mod(j + l, 2.);
    ray *= 1. - over * .85 * smoothstep(.2, .9, eq); eq *= 1. - (1. - over) * .85 * smoothstep(.2, .9, ray);
    glow = exp(-length(z) * lz / max(az, 1e-20) / pix * .35);
    id = j + l;
  } else {
    float x = log(tr) * 1.1 - T * .25;
    eq = thread(x, length(dt) / max(length(zt), 1e-20) * pix * 2.2) * .5; id = floor(x + .5);
  }
}
void main() {
  vec2 uv = (gl_FragCoord.xy - .5 * uRes) / (.5 * uRes.y);
  float ra, ea, ga, ia, rb, eb, gb, ib;
  set(false, uv, uAP, uAQ, ra, ea, ga, ia);
  if (uBP.w > 0.) set(true, uv, uBP, uBQ, rb, eb, gb, ib); else { rb = 0.; eb = 0.; gb = 0.; ib = 0.; }
  // the lovers' weave: where a thread of one crosses a thread of the other, they take turns passing over
  float A = max(ra, ea) * uAP.w, B = max(rb, eb) * uBP.w, over = mod(ia + ib, 2.);
  float sa = 1. - (1. - over) * .9 * smoothstep(.15, .8, B), sb = 1. - over * .9 * smoothstep(.15, .8, A);
  vec3 mv = vec3(.3, .38, 1.), gold = vec3(1., .72, .3), rose = vec3(1., .2, .5), peach = vec3(1., .62, .55), edge = vec3(1., .85, .92);
  vec3 col = (mv * ra + gold * ea * .9) * uAP.w * sa + (rose * rb + peach * eb * .9) * uBP.w * sb;
  col += edge * (ga * uAP.w + gb * uBP.w) * (1. + uT.y);
  gl_FragColor = vec4(1. - exp(-col * 1.4), 1.);
}
