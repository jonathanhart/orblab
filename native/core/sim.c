// See sim.h. Everything here mirrors demo/src/sim.ts line for line; build with -ffp-contract=off (V8 never fuses).
#include <math.h>
#include <string.h>
#include <stdint.h>
#include "sim.h"
#include "fdlibm.h"
#include "score.h"

#define sin v8_sin
#define cos v8_cos
#define exp v8_exp
#define acos v8_acos

Knobs S;
Note notes[MAXN]; int nnotes;
Item items[MAXPTS]; int npts;
int edges[MAXEDGES][2]; int nedges;
Flash flashes[200]; int nflashes;

static const double TAU = 2 * 3.141592653589793, PI = 3.141592653589793, TICK = 1.0 / 60;
static double fract(double x) { return x - floor(x); }
static double clamp(double x, double a, double b) { return fmin(b, fmax(a, x)); } // no NaN in the sim, so fmin/fmax equal Math.min/max
double sim_smooth(double a, double b, double x) { double t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
#define smooth sim_smooth

static uint32_t rngState = 1;
static double rnd(void) {
  rngState += 0x6D2B79F5u;
  uint32_t x = rngState;
  x = (uint32_t)((int32_t)(x ^ (x >> 15)) * (int32_t)(x | 1)); // Math.imul
  x ^= x + (uint32_t)((int32_t)(x ^ (x >> 7)) * (int32_t)(x | 61));
  return (double)(uint32_t)(x ^ (x >> 14)) / 4294967296.0;
}

static double THETA[MAXPTS], PHI[MAXPTS];
static double U[3][3];
static void buildPoints(void) {
  double n = S.count;
  int rows = (int)fmax(4, js_round(sqrt(n / 2))), cols = (int)fmax(4, js_round(n / rows));
  npts = 0; nedges = 0;
  for (int r = 0; r < rows; r++)
    for (int c = 0; c < cols; c++) {
      THETA[npts] = TAU * c / cols; PHI[npts] = PI * (r + 0.5) / rows; npts++;
      int i = r * cols + c;
      edges[nedges][0] = i; edges[nedges][1] = r * cols + (c + 1) % cols; nedges++;
      if (r + 1 < rows) { edges[nedges][0] = i; edges[nedges][1] = (r + 1) * cols + c; nedges++; }
    }
  double v[3][3] = {{0.8, 0.6, 0}, {-0.3, 0.5, 0.81}, {0.1, -0.9, 0.42}};
  for (int i = 0; i < 3; i++) { double l = v8_hypot3(v[i][0], v[i][1], v[i][2]); for (int j = 0; j < 3; j++) U[i][j] = v[i][j] / l; }
}

// ---------- listening ----------
static float raw[NB], bands[NB];
typedef struct { double o[3], t0; } Ripple;
static Ripple ripples[16]; static int nrip;
static double lastKick, lowAvg, lowPrev, aud_high; double aud_loud;

// ---------- sequencer ----------
// The key and the scale are data (score.h, or sim_set_scale for tests): root pitch class, and semitone offsets of any length.
// Everything that assumed 7 degrees derives from LEN; every pitch is relative to the root KEY.
// The release has them as constants (the compiler folds them); the test tools build with -DT1VAR to override them (opts.h).
static const int CHORD0[4] = {SCORE_CHORD0};
#ifdef T1VAR
static int SC[16] = {SCORE_SCALE}, LEN = SCORE_SCALE_LEN, KEY = SCORE_KEY, CSTEP = 2;
static int ovr;
#else
static const int SC[] = {SCORE_SCALE}, LEN = SCORE_SCALE_LEN, KEY = SCORE_KEY, CSTEP = 2;
#endif
static const int AXIS_BASE[3] = {36, 60, 48};
// Field heading per scale degree: a full turn over one octave, 2*pi/LEN rounded to 7 decimals (for LEN 7 that is 0.8975979, the
// literal the page has always used, so Track 01 is unchanged).
#ifdef T1VAR
static double KEY_STEP = 0.8975979;
void sim_set_scale(int key, const int *scale, int len) { KEY = key; LEN = len; for (int i = 0; i < len; i++) SC[i] = scale[i]; ovr = 1; }
#else
static const double KEY_STEP = 0.8975979;
#endif
int sim_key(void) { return KEY; }
int sim_scale_len(void) { return LEN; }
double sim_key_step(void) { return KEY_STEP; }
typedef struct { int on; int note, vel; double at, t; } Key;
typedef struct { int used; int note, vel, plane, axis; double at[3], pan, z; } Pend;
static struct {
  double acc; int stepN, bassHits; double kickT0, bassT0; int bassDeg; double keyFrom, keyTo, keyDur, bassKeyT0;
  Key keys[4]; double keysOffT[4], keysOffVel[4]; int keysNote[4];
  int32_t prevK[MAXPTS * 3]; float prevC[MAXPTS * 3]; int prevInit;
  Pend pend[3][128]; int npend[3];
} SEQ;

static int planeOf(double c) {
  double g = S.gridSize, oct = floor(c / (6 * g)), semis = (c - oct * 6 * g) / (g / 2);
  int d = 0;
  while (d + 1 < LEN && SC[d + 1] <= semis) d++;
  return (int)(oct * LEN + d);
}
static int mod7(int k) { return ((k % LEN) + LEN) % LEN; }
static double floordiv7(int k) { return floor((double)k / LEN); }
double planeCoord(int k) { return floordiv7(k) * 6 * S.gridSize + SC[mod7(k)] * S.gridSize / 2; }
static int planeNote(int axis, int k) { double n = AXIS_BASE[axis] + KEY + 12 * floordiv7(k) + SC[mod7(k)]; return (int)fmax(0, fmin(127, n)); }
void swimCentre(double t, double *c) { c[0] = S.swim * 1.7 * sin(0.21 * t); c[1] = S.swim * 1.1 * sin(0.17 * t + 1.3); c[2] = S.swim * 1.4 * sin(0.13 * t + 2.1); }
static double panOf(double x) { return js_round(clamp(x, -1, 1) * 1000) / 1000; }

static double t0;
static double at(double late) { return js_round((S.t - late - t0) * SR); }
static void push(int len, double a, double b, double c, double d, double e, double f, double g) {
  Note *n = &notes[nnotes++]; n->len = len; n->v[0] = a; n->v[1] = b; n->v[2] = c; n->v[3] = d; n->v[4] = e; n->v[5] = f; n->v[6] = g;
}

static void detectCrossings(void) {
  int n = npts;
  if (!SEQ.prevInit) { for (int i = 0; i < n * 3; i++) { SEQ.prevK[i] = INT32_MIN; SEQ.prevC[i] = 0; } SEQ.prevInit = 1; }
  double C[3]; swimCentre(S.t, C);
  for (int i = 0; i < n; i++) {
    Item *it = &items[i];
    int voice = fract(i * 0.6180339887) < S.voices && it->bright > 0.3;
    double w[3] = {it->x1 + C[0], it->y2 + C[1], it->z2 + C[2]};
    for (int a = 0; a < 3; a++) {
      int k = planeOf(w[a]), j = i * 3 + a; int32_t pk = SEQ.prevK[j];
      if (voice && pk != INT32_MIN && k != pk) {
        int plane = k > pk ? k : pk;
        double speed = fabs(w[a] - (double)SEQ.prevC[j]) / fmax(TICK, 1.0 / 240);
        int vel = (int)js_round(fmax(20, fmin(127, 30 + 60 * fmin(1, it->bright) + 40 * fmin(1, speed / 2))));
        int note = planeNote(a, plane);
        Pend *p = 0; for (int q = 0; q < SEQ.npend[a]; q++) if (SEQ.pend[a][q].note == note) p = &SEQ.pend[a][q];
        if (!p || p->vel < vel) {
          if (!p) p = &SEQ.pend[a][SEQ.npend[a]++];
          p->note = note; p->vel = vel; p->at[0] = w[0]; p->at[1] = w[1]; p->at[2] = w[2]; p->plane = plane; p->axis = a;
          p->pan = panOf(it->x1); p->z = panOf(it->z2);
        }
      }
      SEQ.prevK[j] = k; SEQ.prevC[j] = (float)w[a];
    }
  }
}

static void fireStep(double stepDur, double late) {
  double durS = js_round(stepDur * S.noteLen * SR);
  for (int a = 0; a < 3; a++) {
    int n = SEQ.npend[a]; Pend *p = SEQ.pend[a];
    // stable sort by velocity, descending (insertion sort is stable)
    for (int i = 1; i < n; i++) { Pend x = p[i]; int j = i - 1; while (j >= 0 && p[j].vel < x.vel) { p[j + 1] = p[j]; j--; } p[j + 1] = x; }
    int take = n < (int)S.poly ? n : (int)S.poly;
    for (int i = 0; i < take; i++) {
      push(7, at(late), a, p[i].note, p[i].vel, durS, p[i].pan, p[i].z);
      Flash *f = &flashes[nflashes++]; f->axis = a; f->plane = p[i].plane; memcpy(f->at, p[i].at, sizeof f->at); f->t0 = S.t; f->v = p[i].vel / 127.0;
    }
    SEQ.npend[a] = 0;
  }
  if (nflashes > 160) { memmove(flashes, flashes + (nflashes - 160), 160 * sizeof(Flash)); nflashes = 160; }
}

double fieldKey(double t) {
  double k = fmin(1, fmax(0, t - SEQ.bassKeyT0) / SEQ.keyDur), sm = k * k * k * (k * (6 * k - 15) + 10);
  return SEQ.keyFrom + (SEQ.keyTo - SEQ.keyFrom) * sm;
}
static void turnField(int d, double tk) {
  double from = fieldKey(tk), to = d * KEY_STEP, delta = fmod(fmod(to - from, TAU) + TAU + PI, TAU) - PI;
  SEQ.keyFrom = from; SEQ.keyTo = from + delta; SEQ.keyDur = fmax(1.2, S.keyTurn * fabs(delta) / PI);
  SEQ.bassDeg = d; SEQ.bassKeyT0 = tk;
}
static void fireBass(double stepDur, double late) {
  double sc[3]; swimCentre(S.t - late, sc);
  int k = planeOf(sc[0]), d = mod7(k);
  int note = 36 + KEY + SC[d] % 12; double dur = 16 * stepDur * 0.92;
  push(6, at(late), 3, note, js_round(40 + 87 * S.bass), js_round(dur * SR), 0, 0);
  if (d != SEQ.bassDeg) turnField(d, S.t - late);
  SEQ.bassT0 = S.t - late; SEQ.bassHits++;
}

double fieldPitch(double t) { return 0.14 * sin(0.23 * t) + 0.06 * sin(0.61 * t + 2.0); }
void fieldCam(double t, double *o) { double C[3]; swimCentre(t, C); o[0] = C[0] * 1.6; o[1] = C[2] * 1.6 + 0.6 * t; }
static void fieldPivot(double t, double *o) {
  double c[2]; fieldCam(t, c);
  double fy = -0.82 + fieldPitch(t), l = v8_hypot3(0.12, fy, 1), k = -4 / (fy / l);
  o[0] = c[0] + 0.12 / l * k; o[1] = c[1] - 3.4 + 1 / l * k;
}
static void fieldWaves(const double *c, double t, double *out) {
  double key = fieldKey(t);
  for (int i = 0; i < 4; i++) {
    double a = key + i * 1.73 + 0.6 * sin(t * (0.05 + 0.03 * i) + i * 2.1);
    double k = 0.34 + 0.17 * i, w = (0.26 - 0.04 * i) * (i % 2 == 0 ? 1 : -1);
    out[i] = sin((c[0] * cos(a) + c[1] * sin(a)) * k + t * w + i * 1.7);
  }
}
static void keyOff(int i, double atS) {
  Key *v = &SEQ.keys[i];
  if (!v->on) return;
  push(6, v->at, 4, v->note, v->vel, atS - v->at, 0, 0);
  SEQ.keysOffT[i] = S.t; SEQ.keysOffVel[i] = v->vel; v->on = 0;
}
static void fireKeys(double late) {
  double atS = at(late), piv[2], waves[4]; fieldPivot(S.t - late, piv); fieldWaves(piv, S.t - late, waves);
    for (int i = 0; i < 4; i++) {
    double s = waves[i]; Key *v = &SEQ.keys[i]; int had = v->on, deg = SEQ.bassDeg + CSTEP * (i + 1);
    int note = (int)fmin(127, 48 + KEY + SC[deg % LEN] + 12 * floor((double)deg / LEN));
    int on = had ? s > 0.1 : s > 0.3;
    if (had && (!on || v->note != note)) keyOff(i, atS);
    if (on && !SEQ.keys[i].on) {
      v->on = 1; v->note = note; v->vel = (int)js_round(fmax(20, fmin(110, (30 + 70 * s) * S.keys))); v->at = atS; v->t = S.t - late;
      SEQ.keysNote[i] = note;
    }
  }
}
static void keysRelease(void) { for (int i = 0; i < 4; i++) keyOff(i, at(0)); }
void keysGlow(double t, double *o) {
  for (int i = 0; i < 4; i++) { Key *v = &SEQ.keys[i];
    o[i] = v->on ? fmin(1, fmax(0, t - v->t) / 0.25) * v->vel / 110 : (SEQ.keysOffVel[i] / 110) * exp(-1.5 * fmax(0, t - SEQ.keysOffT[i])); }
}
static struct { double y[4]; double t; int has; } RIB;
void ribbons(double t, double *y, double *k, double *beat) {
  double mid = 0; for (int i = 0; i < 4; i++) mid += SEQ.keysNote[i]; mid /= 4;
  double c60 = 60 + KEY, c66 = 66 + KEY; // the register's centre and the lean, relative to the key's root
  double dt = !RIB.has ? -1 : t - RIB.t, e = (dt < 0 || dt > 1) ? 1 : 1 - exp(-dt / 0.15);
  for (int i = 0; i < 4; i++) { double target = (SEQ.keysNote[i] - mid) * 0.024 + (mid - c66) * 0.006; RIB.y[i] += (target - RIB.y[i]) * e; }
  RIB.t = t; RIB.has = 1;
  double stepDur = 60 / S.tempo / 4, beats = (SEQ.stepN - 1 + SEQ.acc / stepDur) / 4;
  for (int i = 0; i < 4; i++) { y[i] = RIB.y[i]; k[i] = 18 * pow(2, (SEQ.keysNote[i] - c60) / 24.0); }
  *beat = beats - floor(beats);
}
double fieldSpin(double t) { return 0.55 * sin(0.11 * t + 0.4 * sin(0.037 * t)) + 0.15 * sin(0.23 * t + 2); } // easy breezy: a slow sway, no bass lurch
double hitT(void) { return SEQ.bassT0; }
double fieldKeyDeg(void) { return fieldKey(S.t) / KEY_STEP; }
double roll_(double t) { return 0.05 * sin(0.13 * t + 0.7) + 0.02 * sin(0.29 * t); }

static void tickSequencer(double dt) {
  double stepDur = 60 / S.tempo / 4;
  SEQ.acc += dt;
  while (SEQ.acc >= stepDur) {
    SEQ.acc -= stepDur;
    if (SEQ.stepN % 16 == 0) fireBass(stepDur, SEQ.acc);
    if (SEQ.stepN % 4 == 0) fireKeys(SEQ.acc);
    if (SEQ.stepN % 4 == 0 && SEQ.stepN >= 64) {
      double dur = stepDur * 0.9;
      push(6, at(SEQ.acc), 5, 36, js_round((SEQ.stepN % 16 == 0 ? 127 : 108) * S.kick), js_round(dur * SR), 0, 0);
      SEQ.kickT0 = S.t - SEQ.acc;
    }
    SEQ.stepN++;
    fireStep(stepDur, SEQ.acc);
  }
}

static void analyse(double dt) {
  double tt = S.t, beat = 60 / S.tempo, ph = (tt - SEQ.kickT0) / beat; int kickOn = ph < 1.5;
  double cutoff = 0.4 + 0.25 * sin(tt * 0.9) + 0.1 * sin(tt * 2.7);
  for (int b = 0; b < NB; b++) {
    double x = (double)b / NB, q = (x - cutoff) / 0.035;
    raw[b] = (float)(0.25 * exp(-x * 3) + 0.9 * exp(-(q * q)) + (kickOn && x < 0.12 ? exp(-ph * 9) : 0) + (kickOn && x > 0.8 ? 0.6 * exp(-fabs(ph - 0.5) * 30) : 0));
  }
  double loud = 0, high = 0, top = 0.05;
  for (int b = 0; b < NB; b++) top = fmax(top, raw[b]);
  for (int b = 0; b < NB; b++) {
    double r = raw[b] / top, e = r * r;
    bands[b] = (float)((double)bands[b] + (e - (double)bands[b]) * fmin(1, dt * 25));
    loud += raw[b] / (double)NB;
    if (b >= NB - 10) high += bands[b] / 10.0;
  }
  aud_loud = loud; aud_high = high;
  double low = ((double)raw[0] + raw[1] + raw[2] + raw[3]) / 4, rise = low - lowPrev;
  lowPrev = low;
  if (low > lowAvg * 1.3 && rise > 0.03 && low > 0.2 && S.t - lastKick > 0.22) {
    lastKick = S.t;
    double z = rnd() * 2 - 1, a = rnd() * TAU, r = sqrt(1 - z * z);
    Ripple *p = &ripples[nrip++]; p->o[0] = r * cos(a); p->o[1] = z; p->o[2] = r * sin(a); p->t0 = S.t;
    if (nrip > 8) { memmove(ripples, ripples + 1, 8 * sizeof(Ripple)); nrip = 8; }
  }
  lowAvg += (low - lowAvg) * fmin(1, dt * 3);
  int m = 0; for (int i = 0; i < nrip; i++) if (S.t - ripples[i].t0 < 3) ripples[m++] = ripples[i];
  nrip = m;
}

static double ca, sa, cb, sb, Fz;
void projectRot(double x1, double y2, double z2, Item *q) {
  double den = S.dist + z2; q->x1 = x1; q->y2 = y2; q->z2 = z2; q->scale = S.dist / den; q->sx = CX + Fz * x1 / den; q->sy = CX - Fz * y2 / den;
}
void project(double x, double y, double z, Item *q) {
  double x1 = x * ca - z * sa, z1 = x * sa + z * ca;
  projectRot(x1, y * cb - z1 * sb, y * sb + z1 * cb, q);
}

static void computeItems(void) {
  double t = S.t, a = t * S.spin, b = S.tilt;
  ca = cos(a); sa = sin(a); cb = cos(b); sb = sin(b);
  Fz = 150 * sqrt(S.dist * S.dist - 1);
  for (int i = 0; i < npts; i++) {
    double th = THETA[i];
    double ph = PHI[i] + S.flow * 0.2 * sin(3 * th + 1.6 * t);
    th += S.flow * 0.25 * sin(2.5 * ph - 1.1 * t);
    double sp = sin(ph), bx = sp * cos(th), by = cos(ph), bz = sp * sin(th);
    double s = S.freq, tt = t * S.speed;
    double d0 = bx * U[0][0] + by * U[0][1] + bz * U[0][2];
    double d1 = bx * U[1][0] + by * U[1][1] + bz * U[1][2];
    double d2 = bx * U[2][0] + by * U[2][1] + bz * U[2][2];
    double v = (sin(s * d0 + 1.1 * tt) + sin(s * d1 - 0.9 * tt) + sin(s * d2 + 0.6 * tt)) / 3;
    double bright = smooth(S.threshold - 0.12, S.threshold + 0.12, v), rad = 1 + S.bumps * v; int hot = v > 0.8;
    int band = (int)fmin(NB - 1, fmax(0, floor((1 - ph / PI) * NB))); double e = bands[band];
    double rip = 0;
    for (int ri = 0; ri < nrip; ri++) {
      Ripple *r = &ripples[ri];
      double d = acos(fmax(-1, fmin(1, bx * r->o[0] + by * r->o[1] + bz * r->o[2]))), age = t - r->t0, q = (d - 2.2 * age) / 0.18;
      rip += exp(-(q * q)) * exp(-1.2 * age);
    }
    int spark = band > NB * 0.72 && fract(sin(i * 12.9898 + floor(t * 14) * 78.233) * 43758.5453) < aud_high * S.sparkle * 0.12 ? 1 : 0;
    bright = fmin(1.2, bright * S.patternMix + S.bandGain * 0.9 * e + S.kickGain * rip + spark);
    rad += 0.05 * S.bandGain * e + 0.08 * S.kickGain * rip;
    hot = hot || e > 0.92 || rip > 0.6 || spark > 0;
    double x = bx * rad, y = by * rad, z = bz * rad;
    Item *it = &items[i]; project(x, y, z, it);
    it->x = x; it->y = y; it->z = z; it->rad = rad; it->hot = hot;
    it->bright = bright * (it->z2 > 0 ? 1 - 0.55 * fmin(1, it->z2) : 1);
  }
}

static int k;
int sim_tickNow(void) { return k; }
void sim_reset(void) {
  S = (Knobs){ SCORE_S }; S.t = SCORE_T;
  buildPoints();
  rngState = (uint32_t)SCORE_SEED ? (uint32_t)SCORE_SEED : 1;
  memset(&SEQ, 0, sizeof SEQ);
  SEQ.kickT0 = -99; SEQ.bassT0 = -9; SEQ.bassKeyT0 = -9; SEQ.keyDur = 1;
  for (int i = 0; i < 4; i++) { SEQ.keysOffT[i] = -9; }
#ifdef T1VAR
  if (!ovr) { KEY = SCORE_KEY; LEN = SCORE_SCALE_LEN; static const int sc[] = {SCORE_SCALE}; for (int i = 0; i < LEN; i++) SC[i] = sc[i]; }
  CSTEP = (int)js_round((double)LEN / 3); // chord voices stack every CSTEP-th scale degree: 2 (thirds) for 5-7 notes, 3 for 8-10, 4 for 11-12
  KEY_STEP = js_round(TAU / LEN * 1e7) / 1e7;
#endif
  for (int i = 0; i < 4; i++) SEQ.keysNote[i] = 60 + KEY + CHORD0[i];
  memset(&RIB, 0, sizeof RIB);
  memset(raw, 0, sizeof raw); memset(bands, 0, sizeof bands); nrip = 0;
  lastKick = -9; lowAvg = 0; lowPrev = 0; aud_loud = 0; aud_high = 0;
  t0 = S.t; k = 0; nnotes = 0; nflashes = 0;
}
void sim_tick(void) {
  if (k == SCORE_OP_TICK) S.voices = SCORE_OP_VAL;
  S.t += TICK;
  analyse(TICK);
  tickSequencer(TICK);
  computeItems();
  detectCrossings();
  k++;
}
void sim_finish(void) { keysRelease(); }

/** The beads at the current clock without ticking (the page's first(): take time 0). */
void sim_items(void) { computeItems(); }

/** When each chord voice was struck (-99 when it is silent), and when the kick last hit: for the ribbons. */
void sim_plucks(double *o) { for (int i = 0; i < 4; i++) o[i] = SEQ.keys[i].on ? SEQ.keys[i].t : -99; }
double sim_kickT(void) { return SEQ.kickT0; }
