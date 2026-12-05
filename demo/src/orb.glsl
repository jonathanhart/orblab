attribute vec4 p;
// The orb, drawn into the trail buffer (and the note boxes into their own): one program, four jobs picked by uM.
//   0 fade the buffer      1 the threads between beads (bent strips)      2 the glow dots      3 the note boxes
//   4 add the threads' own layer to the buffer (the threads are drawn with max, so where they cross they do not add up twice, like one stroked path)
// Everything comes from a float texture the sim fills each tick: row 0 is a bead's position and radius, row 1 its
// brightness and whether it is hot, rows 2-3 the live flashes. uP/uQ/uR carry the camera and the look.
uniform float uM, uT, uS; uniform sampler2D uD, uL; uniform vec4 uP, uQ, uR;
varying vec4 vA, vB, vC, vE;
const float TW = 1536.0;
vec4 D(float i, float r) { return texture2D(uD, vec2((i + 0.5) / TW, (r + 0.5) / 4.0)); }
vec3 scr(vec3 v) { float d = uQ.x + v.z; return vec3(240.0 + uQ.y * v.x / d, 240.0 - uQ.y * v.y / d, uQ.x / d); }   // view space to pixels (and scale)
vec3 pr(vec3 v) { float x = v.x * uP.x - v.z * uP.y, z = v.x * uP.y + v.z * uP.x; return scr(vec3(x, v.y * uP.z - z * uP.w, v.y * uP.w + z * uP.z)); }   // the orb's spin and tilt, then the camera
vec4 clip(vec2 s) { return vec4(s.x / 240.0 - 1.0, 1.0 - s.y / 240.0, 0.0, 1.0); }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = vB = vC = vE = vec4(0.0);
  if (uM < 0.5 || uM > 3.5) { gl_Position = vec4(p.xy, 0.0, 1.0); return; }
  if (uM < 1.5) {
    // A thread: a quadratic curve hugging the ball through the point halfway between its two beads, as a strip of 4 segments.
    vec4 a = D(p.x, 0.0), b = D(p.y, 0.0);
    float w = min(D(p.x, 1.0).x, D(p.y, 1.0).x);
    if (w <= 0.02) return;
    vec3 A = pr(a.xyz), B = pr(b.xyz), m = a.xyz + b.xyz;
    m *= (a.w + b.w) / 2.0 / max(length(m), 1e-9);
    vec3 M = pr(m);
    vec2 c = 2.0 * M.xy - (A.xy + B.xy) / 2.0, dd = B.xy - A.xy;
    float sway = uR.x * 0.6 * sin(p.z * 0.73 + uT * 1.3);
    c += vec2(-dd.y, dd.x) * sway;
    float u = floor(p.w / 2.0) / 4.0, side = mod(p.w, 2.0) * 2.0 - 1.0;
    vec2 q = mix(A.xy, c, u), r = mix(c, B.xy, u), tg = r - q;
    tg = tg / max(length(tg), 1e-6);
    gl_Position = clip(mix(q, r, u) + vec2(-tg.y, tg.x) * side * 3.4);
    vA = vec4(side * 3.4, (min(9.0, floor(min(1.0, uQ.w * w * 0.55 * uQ.z) * 10.0)) + 0.5) / 10.0, 0.0, 0.0);   // alpha in ten steps, as the strokes were bucketed
    return;
  }
  if (uM < 2.5) {
    // A dot: a soft blob, bigger and brighter when hot.
    vec4 a = D(p.x, 0.0), b = D(p.x, 1.0);
    if (b.x <= 0.01) return;
    vec3 P = pr(a.xyz);
    float hot = b.y > 0.5 ? 1.0 : 0.0;
    gl_Position = clip(P.xy + p.yz * uR.z * P.z * (1.0 + 1.2 * hot) / 2.0);
    vA = vec4(p.yz, min(1.0, uR.w * b.x * (1.0 + 0.8 * hot)) * uQ.z, 0.0);
    return;
  }
  // A note box on its plane: four corners in view space; the quad is their bounding box plus room for the glow.
  vec4 a = D(p.x, 2.0), b = D(p.x, 3.0);
  if (b.z < 0.5 || (uS < 1.5 ? a.w > 0.5 : a.w < 0.5)) return;
  vec3 e1 = a.w < 0.5 ? vec3(0.0, 1.0, 0.0) : (a.w < 1.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)), e2 = a.w < 0.5 ? vec3(0.0, 0.0, 1.0) : (a.w < 1.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0));
  vec2 s0 = scr(a.xyz - 0.16 * e1 - 0.16 * e2).xy, s1 = scr(a.xyz + 0.16 * e1 - 0.16 * e2).xy, s2 = scr(a.xyz + 0.16 * e1 + 0.16 * e2).xy, s3 = scr(a.xyz - 0.16 * e1 + 0.16 * e2).xy;
  vec2 lo = min(min(s0, s1), min(s2, s3)), hi = max(max(s0, s1), max(s2, s3));
  float d = 1.0 - b.x / 0.7, v = b.y, ga = 0.85 * d, lw = 1.2, sg = 0.0; vec3 rgb = vec3(1.0);
  if (a.w > 0.5 && a.w < 1.5) { rgb = vec3(168.0, 230.0, 176.0) / 255.0; ga = 0.95 * d; lw = 1.6; sg = 3.0; }
  if (a.w > 1.5) { rgb = vec3(1.0, 40.0 / 255.0, 24.0 / 255.0); ga = (0.3 + 0.7 * v) * d * d; lw = 1.4 + 1.6 * v; sg = 7.0; }
  float pad = 3.0 * sg + 2.0;
  gl_Position = clip(mix(lo - pad, hi + pad, p.yz * 0.5 + 0.5));
  vA = vec4(s0, s1); vB = vec4(s2, s3); vC = vec4(ga, lw, sg, 0.0); vE = vec4(rgb, 0.0);
}
@@
precision highp float;
uniform float uM, uT, uS; uniform sampler2D uD, uL; uniform vec4 uP, uQ, uR;
varying vec4 vA, vB, vC, vE;
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a, w = p - a; return length(w - d * clamp(dot(w, d) / dot(d, d), 0.0, 1.0)); }
void main() {
  if (uM > 3.5) { vec4 l = texture2D(uL, gl_FragCoord.xy / 480.0); gl_FragColor = vec4(vec3(l.x + l.y), 1.0); return; }
  if (uM < 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, uQ.z); return; }   // 1 - trails of alpha: the buffer keeps `trails` of itself
  if (uM < 1.5) {
    float d = abs(vA.x), halo = 0.75 + 2.5 * uR.y;   // the halo stroke is 1.5 + 5 lineGlow wide at 0.14 of the alpha, the core 1.1 wide
    gl_FragColor = vec4(vA.y * 0.14 * clamp(halo + 0.5 - d, 0.0, 1.0), vA.y * clamp(1.05 - d, 0.0, 1.0), 0.0, 1.0);
    return;
  }
  if (uM < 2.5) {
    // the soft sprite: white, alpha 1 at the middle, 0.75 at 0.18, 0.18 at 0.45, 0 at the rim
    float r = length(vA.xy), g = r < 0.18 ? mix(1.0, 0.75, r / 0.18) : (r < 0.45 ? mix(0.75, 0.18, (r - 0.18) / 0.27) : mix(0.18, 0.0, (r - 0.45) / 0.55));
    gl_FragColor = vec4(vec3(vA.z * max(g, 0.0)), 1.0);
    return;
  }
  vec2 f = vec2(gl_FragCoord.x, 480.0 - gl_FragCoord.y);
  float d0 = seg(f, vA.xy, vA.zw), d1 = seg(f, vA.zw, vB.xy), d2 = seg(f, vB.xy, vB.zw), d3 = seg(f, vB.zw, vA.xy);
  float core = clamp(vC.y * 0.5 + 0.5 - min(min(d0, d1), min(d2, d3)), 0.0, 1.0) * vC.x, glow = 0.0;
  if (vC.z > 0.0) {   // shadowBlur: the stroke blurred by sigma = blur / 2
    glow = vC.y / (vC.z * 2.5066283) * (exp(-d0 * d0 / (2.0 * vC.z * vC.z)) + exp(-d1 * d1 / (2.0 * vC.z * vC.z)) + exp(-d2 * d2 / (2.0 * vC.z * vC.z)) + exp(-d3 * d3 / (2.0 * vC.z * vC.z))) * vC.x;
  }
  float a = core + min(glow, 1.0) * (1.0 - core);
  gl_FragColor = vC.z > 0.0 ? vec4(vE.rgb * a, a) : vec4(vec3(core), 1.0);
}
