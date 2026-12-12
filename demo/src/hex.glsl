
precision highp float;
uniform vec2 uRes; uniform float uT, uHitT, uKey, uBright, uSpin, uPitch, uRoll; uniform vec4 uVoices, uRibY, uRibK; uniform float uBeat; uniform vec2 uCam;
uniform float uAA;   // rays per pixel: 4 for finished videos, 1 for quick previews
uniform sampler2D uOrb, uFL; // the orb's trail buffer (grey, before the palette) and the coloured note boxes (premultiplied), drawn by orb.glsl
uniform vec2 uRay;   // the rays: zoom per pass, gain
uniform float uFade, uCp; uniform sampler2D uCell;   // uCp: this pass fills the cell cache instead of drawing
uniform vec4 uPluck; uniform float uKick;   // when each chord voice was struck, when the kick hit
//#site uniform sampler2D uEq; uniform float uE[9];   // the equation overlay (site build only, see eq.ts): its texture, and each row's opacity
vec2 gPivot;   // the field point under the centre of the screen: the field turns about it
// A field of solid hexagonal prisms, each tilted as one rigid body, ray traced exactly.
// Every prism tilts to follow one smooth surface, so the field moves like a fabric.
// One equation per prism: carry the ray into the prism's own (rotated) frame, intersect it with an
// upright hex prism there (three pairs of parallel walls plus top and bottom), and rotate the hit
// normal back. The top is always a perfect regular hexagon, whatever the tilt.
// The ray walks the hex grid cell by cell. A tilted prism leans into its neighbours' cells but
// never two cells over (reach ≈ 0.46 + L·sin(tilt) < 1.15), so testing each visited cell's prism
// and its six neighbours' finds every prism that can touch that cell: the first hit is exact.
const vec2 HS = vec2(1.0, 1.7320508);
const float R = 0.40;                // prism inradius; cells are 0.5, the rest is the gap
const float L = 0.9;                 // prism half-length
const vec3 HAZE = vec3(0.10, 0.17, 0.34), GAP = vec3(0.025, 0.05, 0.13);
const vec3 TOP = vec3(0.62, 0.83, 1.0), WALL = vec3(0.30, 0.50, 0.86);
vec2 N0 = vec2(1.0, 0.0), N1 = vec2(0.5, 0.8660254), N2 = vec2(-0.5, 0.8660254);
vec2 cellCentre(vec2 p) {
  vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / HS.xyxy) + 0.5;
  vec4 h = vec4(p - c.xy * HS, p - (c.zw + 0.5) * HS);
  return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? c.xy * HS : (c.zw + 0.5) * HS;
}
// Rotate v about unit axis a by angle t (Rodrigues).
vec2 rot2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
vec3 rot(vec3 v, vec3 a, float t) { float c = cos(t), s = sin(t); return v * c + cross(a, v) * s + a * dot(a, v) * (1.0 - c); }
// The fabric: one smooth rolling surface that every prism sits on. Waves cross it from many
// directions: four wave trains, each with its own heading (the bass's scale degree sets where
// they start, so a key change turns them all) that keeps slowly turning, its own wavelength and
// speed, alternating which way they travel; two circular swells radiating from points that
// wander across the field; and a ring rolling outward from under the orb on each bass hit.
// No per-prism randomness: neighbours always move together.
// Wave train i's phase (−1…1) at c. The Rhodes chords read these same four waves under the orb
// (fieldWaves in the page script), one chord voice per wave.
float trainWave(float fi, vec2 c) {
  float a = uKey * 0.8975979 + fi * 1.73 + 0.6 * sin(uT * (0.05 + 0.03 * fi) + fi * 2.1);
  float k = 0.34 + 0.17 * fi, w = (0.26 - 0.04 * fi) * (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0);
  return sin(dot(c, vec2(cos(a), sin(a))) * k + uT * w + fi * 1.7);
}
float surface(vec2 c) {
  float h = 0.0;
  for (int i = 0; i < 4; i++) { float fi = float(i); h += (0.34 / (1.0 + 0.45 * fi)) * trainWave(fi, c); }
  for (int j = 0; j < 2; j++) {
    float fj = float(j);
    vec2 src = gPivot + 7.0 * vec2(sin(uT * 0.05 + fj * 2.0), cos(uT * 0.04 + fj * 3.0));
    float d = length(c - src);
    h += 0.2 * sin(d * 0.85 - uT * (0.8 + 0.3 * fj)) * exp(-d * 0.07);
  }
  float age = uT - uHitT, d = length(c - gPivot);   // the ring starts right under the orb
  h += age >= 0.0 ? 0.55 * exp(-pow((d - age * 2.4) / 1.1, 2.0)) * exp(-age * 0.7) : 0.0;
  return h;
}
// Ray vs the prism of cell c. Returns hit distance (or -1), the world normal and the hit point in
// the prism's own frame (for the rim).
// A prism's height and the fabric's slope there, (h, gx, gz) by central differences. Every pixel's ray meets the same few
// thousand prisms, so a first pass works each one out once, into a 128 x 128 wrapped map (two texels a cell, 16 bits a
// number: x in [-2, 2) as two bytes) and the rays just look them up. The cell in row m, column j sits at
// (j + (m odd ? 0.5 : 0), m * 0.866); the map holds the 128 x 128 cells nearest the pivot, far more than a ray can reach.
vec3 cellField(vec2 c) {
  return vec3(surface(c), surface(c + vec2(0.25, 0.0)) - surface(c - vec2(0.25, 0.0)), surface(c + vec2(0.0, 0.25)) - surface(c - vec2(0.0, 0.25))) * vec3(1.0, 2.0, 2.0);
}
vec3 cellAt(vec2 c) {
  float m = floor(c.y / 0.8660254 + 0.5), j = floor(c.x - 0.5 * mod(m, 2.0) + 0.5);
  vec2 t = vec2(mod(j, 128.0) * 2.0 + 0.5, mod(m, 128.0) + 0.5) / vec2(256.0, 128.0);
  vec4 a = texture2D(uCell, t), b = texture2D(uCell, t + vec2(1.0 / 256.0, 0.0));
  return vec3(a.r + a.g / 255.0, a.b + a.a / 255.0, b.r + b.g / 255.0) * 4.0 - 2.0;
}
float prism(vec2 c, vec3 ro, vec3 rd, out vec3 nW, out vec3 pL) {
  // Tilt = the fabric's normal at this prism, from the surface's slope.
  vec3 hg = cellAt(c);
  float h = hg.x; vec2 g = hg.yz;
  vec3 up = normalize(vec3(-g.x, 1.0, -g.y));
  float tilt = acos(clamp(up.y, -1.0, 1.0));
  vec3 ax = tilt > 1e-4 ? normalize(vec3(up.z, 0.0, -up.x)) : vec3(1.0, 0.0, 0.0);
  vec3 P = vec3(c.x, h, c.y) - up * L;                             // prism centre
  vec3 o = rot(ro - P, ax, -tilt), d = rot(rd, ax, -tilt);
  float tn = -1e9, tf = 1e9; vec3 nL = vec3(0.0);
  // top and bottom: |y| ≤ L
  if (abs(d.y) > 1e-6) {
    float t1 = (-L - o.y) / d.y, t2 = (L - o.y) / d.y;
    if (min(t1, t2) > tn) { tn = min(t1, t2); nL = vec3(0.0, -sign(d.y), 0.0); }
    tf = min(tf, max(t1, t2));
  } else if (abs(o.y) > L) return -1.0;
  // three pairs of walls: |xz·Nᵢ| ≤ R
  for (int i = 0; i < 3; i++) {
    vec2 N = i == 0 ? N0 : (i == 1 ? N1 : N2);
    float a = dot(o.xz, N), sp = dot(d.xz, N);
    if (abs(sp) < 1e-6) { if (abs(a) > R) return -1.0; continue; }
    float t1 = (-R - a) / sp, t2 = (R - a) / sp;
    if (min(t1, t2) > tn) { tn = min(t1, t2); nL = vec3(N.x, 0.0, N.y) * -sign(sp); }
    tf = min(tf, max(t1, t2));
  }
  if (tn > tf || tn <= 0.0) return -1.0;
  pL = o + d * tn;
  nW = rot(nL, ax, tilt);
  pL.y = nL.y > 0.5 ? 2.0 : L - pL.y;   // on the top face: 2 (marker); on a wall: depth below the top
  return tn;
}
vec3 shade(vec3 nW, vec3 pL, float t, vec2 c) {
  vec3 Lg = normalize(vec3(-0.45, 0.85, -0.3));
  vec3 col;
  if (pL.y > 1.5) {
    // Top: a perfect hexagon, lit by its own tilt, with a soft rim inside its edge.
    float e = max(max(abs(dot(pL.xz, N0)), abs(dot(pL.xz, N1))), abs(dot(pL.xz, N2)));
    float lit = clamp(dot(nW, Lg), 0.0, 1.0);
    float spec = pow(clamp(dot(reflect(-Lg, nW), vec3(0.0, 0.6, -0.8)), 0.0, 1.0), 14.0);
    col = TOP * (0.5 + 0.55 * lit) + 0.16 * spec;
    col *= 0.92 + 0.08 * smoothstep(R, R - 0.06, e);
    // Chord voices that are sounding glow faintly warm along their wave's crests.
    float glow = 0.0;
    for (int i = 0; i < 4; i++) glow += uVoices[i] * smoothstep(0.3, 1.0, trainWave(float(i), c));
    col += glow * vec3(0.30, 0.16, 0.13);
  } else {
    float wrap = clamp((dot(nW, Lg) + 0.6) / 1.6, 0.0, 1.0);
    // Stem: each wall keeps its own shade, and fades steadily darker the further it is below the
    // top (pL.y is that depth), down into the gaps. This is what gives the field its depth.
    col = WALL * (0.42 + 0.45 * wrap) * exp(-pL.y * 1.7);
    col = mix(GAP * 0.5, col, exp(-pL.y * 0.6));
  }
  return mix(col, HAZE, 1.0 - exp(-t * 0.05));
}
vec3 trace(vec2 uv) {
  vec3 ro = vec3(uCam.x, 4.0, uCam.y - 3.4);
  vec3 fw = normalize(vec3(0.12, -0.82 + uPitch, 1.0)), rt = normalize(cross(vec3(0, 1, 0), fw)), upv = cross(fw, rt);
  vec3 rd = normalize(fw * 1.25 + uv.x * rt + upv * uv.y);
  // Turn the field about the vertical axis through gPivot: the same as orbiting the camera
  // around that point, so rotate the ray instead. The point at screen centre never moves.
  float cs = cos(uSpin), sn = sin(uSpin);
  vec2 o = ro.xz - gPivot;
  ro.xz = gPivot + vec2(cs * o.x - sn * o.y, sn * o.x + cs * o.y);
  rd.xz = vec2(cs * rd.x - sn * rd.z, sn * rd.x + cs * rd.z);
  vec2 c = cellCentre(ro.xz), dn = vec2(0.0);
  float best = 1e9; vec3 bn = vec3(0.0), bp = vec3(0.0); vec2 bc = vec2(0.0);
  for (int k = 0; k < 70; k++) {
    // Leaving this cell: which wall, and how far.
    vec2 rel = ro.xz - c;
    float tExit = 1e9; vec2 nextC = c, nd = vec2(0.0);
    for (int i = 0; i < 3; i++) {
      vec2 N = i == 0 ? N0 : (i == 1 ? N1 : N2);
      float sp = dot(rd.xz, N);
      if (abs(sp) < 1e-6) continue;
      float te = ((sp > 0.0 ? 0.5 : -0.5) - dot(rel, N)) / sp;
      if (te < tExit) { tExit = te; nd = N * sign(sp); nextC = c + nd; }
    }
    // This cell's prism and its six neighbours' (any of them may lean into this cell). The step before
    // already tested four of those seven (the two cells and their two shared neighbours), so after the first
    // cell only the three beyond the wall we just crossed are new: the cell ahead and the two beside it.
    for (int j = 0; j < 7; j++) {
      vec2 cc = c;
      if (k > 0) { if (j > 2) break; cc += rot2(dn, float(j - 1) * 1.0471976); }   // the cell ahead and the two beside it
      else if (j > 0) cc += rot2(N0, float(j - 1) * 1.0471976);                     // the first cell: itself and all six
      vec3 n, p;
      float t = prism(cc, ro, rd, n, p);
      if (t > 0.0 && t < best) { best = t; bn = n; bp = p; bc = cc; }
    }
    if (best <= tExit) break;                         // nothing later can be nearer
    if (ro.y + rd.y * tExit < -3.5 || tExit > 40.0) break;
    c = nextC; dn = nd;
  }
  if (best < 1e8) return shade(bn, bp, best, bc);
  return mix(GAP, HAZE, clamp(1.0 + rd.y * 1.5, 0.0, 1.0));
}
// A chord ribbon's height at x: the voice's sine, danced by the music.
//  - every beat it swells; a slow wobble runs along it so no two crests are alike
//  - the bass rides in as an overtone that dies away
//  - the kick squeezes it like a spring (its waves bunch up on the hit and bounce back, overshooting)
//  - striking the voice plucks it like a string: a ripple runs out both ways from the centre
//  - purple voices scroll the other way: counterpoint under the lime
// v is how hard the voice is played, on the beat punch, bass the bass envelope, pk when it was struck.
float rib(float x, float k, float v, float fi, float on, float bass, float pk) {
  float ka = uT - uKick, spring = ka >= 0.0 ? exp(-ka * 6.0) * cos(ka * 26.0) : 0.0;
  float dir = mod(fi, 2.0) > 0.5 ? -1.0 : 1.0;
  float ph = x * k * (1.0 + 0.3 * spring) + dir * 6.2831853 * uBeat + 1.5707963;
  float amp = (0.05 + 0.09 * v) * (1.0 + 0.7 * on) * (0.75 + 0.25 * sin(x * 2.7 - uT * 1.3 + fi * 1.9));
  float pa = uT - pk, ring = pa >= 0.0 ? exp(-pow((abs(x) - pa * 1.1) / 0.12, 2.0)) * exp(-pa * 1.4) : 0.0;
  return amp * (sin(ph) + 0.45 * bass * sin(2.0 * ph + uT * 4.0 + fi * 2.3)) + 0.07 * ring * sin(abs(x) * 38.0 - pa * 24.0);
}
void main() {
  // Pivot: where the ray through the centre of the screen meets the field's mean surface (y = 0).
  vec3 ro0 = vec3(uCam.x, 4.0, uCam.y - 3.4), fw0 = normalize(vec3(0.12, -0.82 + uPitch, 1.0));
  gPivot = (ro0 + fw0 * (-ro0.y / fw0.y)).xz;
  if (uCp > 0.5) {   // the cell pass: this texel's cell (the one nearest the pivot that wraps to it), packed
    vec2 f = floor(gl_FragCoord.xy);
    float tx = floor(f.x / 2.0), j = tx + 128.0 * floor((floor(gPivot.x + 0.5) - tx) / 128.0 + 0.5), m = f.y + 128.0 * floor((floor(gPivot.y / 0.8660254 + 0.5) - f.y) / 128.0 + 0.5);
    vec3 v = (cellField(vec2(j + 0.5 * mod(m, 2.0), m * 0.8660254)) + 2.0) / 4.0;
    vec3 s = floor(min(v, 0.99999) * 255.0) / 255.0, r = fract(min(v, 0.99999) * 255.0);
    gl_FragColor = mod(f.x, 2.0) < 0.5 ? vec4(s.x, r.x, s.y, r.y) : vec4(s.z, r.z, 0.0, 0.0);
    return;
  }
  vec3 col = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uAA) break;
    vec2 o = uAA < 1.5 ? vec2(0.0) : vec2(i == 1 || i == 3 ? 0.25 : -0.25, i >= 2 ? 0.25 : -0.25);   // 2×2 samples per pixel
    vec2 uv = (gl_FragCoord.xy + o - 0.5 * uRes) / /*smin(uRes.x, */uRes.y/*s)*/;
    col += trace(mat2(cos(uRoll), sin(uRoll), -sin(uRoll), cos(uRoll)) * uv);   // the view rolls
  }
  col *= uBright / float(uAA);
  // The chords, flat on the screen, like lines on a stave: one level sine ribbon per voice. They
  // belong to the music, not the field: they never turn, roll or drift with it. Each sits at the
  // height of the note it is playing (higher notes higher up, gliding when the chord changes),
  // waves faster the higher the note, and scrolls right to left one wavelength per beat, so every
  // ribbon has a crest at the centre of the screen on the beat. Drawn in as the voice floats in,
  // and taller and bolder the harder it is played.
  // The lime voices are the lead: they punch on every beat (a flash and a swell that falls through the
  // beat) and burn hot. The purple voices work for them: drawn first, underneath, thinner and darker
  // in the core but with a wide violet glow, the bed the lime sits on, breathing on the off-beat.
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / /*smin(uRes.x, */uRes.y/*s)*/;
  float on = exp(-fract(uBeat) * 5.0), off = exp(-fract(uBeat + 0.5) * 5.0), bass = exp(-max(uT - uHitT, 0.0) * 2.2);
  for (int p = 0; p < 2; p++) for (int q = 0; q < 2; q++) {
    // purples (1, 3) first, then limes (0, 2) over them; picked with a mask (WebGL 1 cannot index by a computed int)
    vec4 m = vec4(equal(ivec4(0, 1, 2, 3), ivec4(2 * q + 1 - p)));
    float v = dot(uVoices, m);
    if (v < 0.003) continue;
    float k = dot(uRibK, m), y = uv.y - dot(uRibY, m);
    float fi = float(2 * q + 1 - p), pk = dot(uPluck, m), f0 = rib(uv.x, k, v, fi, on, bass, pk), f1 = rib(uv.x + 0.002, k, v, fi, on, bass, pk);
    float d = abs(y - f0) / sqrt(1.0 + pow((f1 - f0) / 0.002, 2.0));   // distance to the curve
    if (p == 1) {   // lime: the punch
      vec3 hue = vec3(0.42, 1.0, 0.24);   // green that stays green when it burns
      float wdt = (0.010 + 0.018 * v) * (1.0 + 0.45 * on);
      float core = smoothstep(wdt, wdt * 0.5, d), halo = exp(-max(d - wdt, 0.0) * 22.0);
      col = mix(col, hue * (0.95 + 0.25 * on), clamp(core * (0.7 + 0.5 * v), 0.0, 1.0)) + vec3(0.25, 0.9, 0.2) * halo * v * (0.6 + 1.2 * on);
    } else {        // purple: the bed
      vec3 hue = vec3(0.55, 0.22, 1.0);
      float wdt = 0.006 + 0.010 * v;
      float core = smoothstep(wdt, wdt * 0.55, d), halo = exp(-max(d - wdt, 0.0) * 9.0);
      col = mix(col, hue * 0.85, clamp(core * v * 0.9, 0.0, 1.0)) + hue * halo * v * (0.55 + 0.4 * off);
    }
  }
  // Compose the frame the way the page and the bounce do: the orb through the amber palette, screened
  // over the field (the orb is light on black), then the coloured note boxes over the top.
  vec2 q = gl_FragCoord.xy / uRes;
  //#site q = 0.5 + (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y); float qin = step(max(abs(q.x - 0.5), abs(q.y - 0.5)), 0.5); // site: the square orb in the middle of a screen-shaped picture
  // Light rays, a radial blur: three passes, each averaging the image with a copy zoomed about the centre, add up
  // to the mean of eight zooms (the zoom to the power 0..7) of the sharp image; the rays are added onto it once.
  float o = texture2D(uOrb, q).r/*s * qin*/, z = 1.0, ray = 0.0;
  for (int i = 0; i < 8; i++) { ray += texture2D(uOrb, (q - 0.5) / z + 0.5).r/*s * step(max(abs(q.x - 0.5), abs(q.y - 0.5)) / z, 0.5)*/; z *= uRay.x; }
  o = clamp(o + uRay.y * ray / 8.0, 0.0, 1.0) * 4.0;
  vec3 p = mix(vec3(8, 4, 2), vec3(74, 34, 12), clamp(o, 0.0, 1.0));
  p = mix(p, vec3(190, 96, 32), clamp(o - 1.0, 0.0, 1.0));
  p = mix(p, vec3(255, 196, 120), clamp(o - 2.0, 0.0, 1.0));
  p = mix(p, vec3(255, 250, 236), clamp(o - 3.0, 0.0, 1.0)) / 255.0;
  col = 1.0 - (1.0 - p) * (1.0 - clamp(col, 0.0, 1.0));
  vec4 f = texture2D(uFL, q)/*s * qin*/;
  float r = step(f.g * 2.0, f.r); // the red boxes add light; the green ones lie over the top
  gl_FragColor = vec4(mix(col * (1.0 - f.a) + f.rgb, col + f.rgb * 1.6, r) * uFade, 1.0);
  // The equations (site build): nine rows of 16 px in the top left of a 480 px picture, premultiplied, over everything; row i has opacity uE[i].
  //#site vec2 eq = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / min(uRes.x, uRes.y) * 480.0 - vec2(10.0, 12.0); eq = eq / vec2(480.0, 144.0); float ea = 0.0;
  //#site for (int i = 0; i < 9; i++) if (floor(eq.y * 9.0) == float(i)) ea = uE[i];
  //#site if (eq.x >= 0.0 && eq.x < 1.0 && eq.y >= 0.0 && eq.y < 1.0) gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - texture2D(uEq, eq).a * ea * uFade) + texture2D(uEq, eq).rgb * ea * uFade;
}