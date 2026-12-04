#include <math.h>
#include <string.h>
#include "raster.h"
#include "fdlibm.h"

uint8_t orb_img[W * W], fl_img[W * W * 4];
static uint8_t A[W * W], X[W * W], Y[W * W], cov[W * W];
static float FLf[W * W * 4]; // premultiplied
static float stroke_[W * W], shadow_[W * W], hblur_[W * W];

void raster_reset(void) { memset(A, 0, sizeof A); }

static int clampi(int v, int a, int b) { return v < a ? a : v > b ? b : v; }

// ---- strokes: capsule distance coverage, union by max ----
typedef struct { int x0, y0, x1, y1; } Box;
static Box dirty;
static void dirty_reset(void) { dirty.x0 = W; dirty.y0 = W; dirty.x1 = -1; dirty.y1 = -1; }
static void seg_cov(uint8_t *buf, float ax, float ay, float bx, float by, float hw) {
  int x0 = clampi((int)floorf(fminf(ax, bx) - hw - 1), 0, W - 1), x1 = clampi((int)ceilf(fmaxf(ax, bx) + hw + 1), 0, W - 1);
  int y0 = clampi((int)floorf(fminf(ay, by) - hw - 1), 0, W - 1), y1 = clampi((int)ceilf(fmaxf(ay, by) + hw + 1), 0, W - 1);
  float dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  if (x0 < dirty.x0) dirty.x0 = x0; if (y0 < dirty.y0) dirty.y0 = y0; if (x1 > dirty.x1) dirty.x1 = x1; if (y1 > dirty.y1) dirty.y1 = y1;
  for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
    float px = x + 0.5f - ax, py = y + 0.5f - ay, t = l2 > 0 ? (px * dx + py * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    float ex = px - t * dx, ey = py - t * dy, d = sqrtf(ex * ex + ey * ey), c = hw + 0.5f - d;
    if (c <= 0) continue;
    int v = c >= 1 ? 255 : (int)(c * 255 + 0.5f);
    if (v > buf[y * W + x]) buf[y * W + x] = (uint8_t)v;
  }
}
/** Add the coverage buffer to A as light with `alpha`, then clear it. */
static void cov_add(double alpha) {
  for (int y = dirty.y0; y <= dirty.y1; y++) for (int x = dirty.x0; x <= dirty.x1; x++) {
    int i = y * W + x; if (!cov[i]) continue;
    int a = (int)(cov[i] * alpha + 0.5); int v = A[i] + a; A[i] = v > 255 ? 255 : v; cov[i] = 0;
  }
  dirty_reset();
}
static void cov_clear(void) { for (int y = dirty.y0; y <= dirty.y1; y++) memset(cov + y * W + dirty.x0, 0, dirty.x1 - dirty.x0 + 1 > 0 ? dirty.x1 - dirty.x0 + 1 : 0); dirty_reset(); }

// ---- the glow sprite: radial gradient stops (0,1) (.18,.75) (.45,.18) (1,0) ----
static float soft(float r) {
  if (r >= 1) return 0;
  if (r < 0.18f) return 1 - 0.25f * r / 0.18f;
  if (r < 0.45f) return 0.75f - 0.57f * (r - 0.18f) / 0.27f;
  return 0.18f * (1 - r) / 0.55f;
}

typedef struct { float ax, ay, cx, cy, bx, by; int k; } Curve;
static Curve curves[MAXEDGES];

static void quad_segs(uint8_t *buf, const Curve *c, float hw) {
  float px = c->ax, py = c->ay;
  for (int s = 1; s <= 4; s++) {
    float t = s / 4.0f, u = 1 - t, x = u * u * c->ax + 2 * u * t * c->cx + t * t * c->bx, y = u * u * c->ay + 2 * u * t * c->cy + t * t * c->by;
    seg_cov(buf, px, py, x, y, hw); px = x; py = y;
  }
}

// ---- the note boxes ----
static void box_poly(Item *corners, float *xy) { for (int i = 0; i < 4; i++) { xy[2 * i] = (float)corners[i].sx; xy[2 * i + 1] = (float)corners[i].sy; } }
/** Stroke a closed quad into a float coverage buffer region; returns its box. */
static void poly_cov(float *buf, const float *xy, float hw, Box *bb) {
  int x0 = W, y0 = W, x1 = -1, y1 = -1;
  for (int i = 0; i < 4; i++) { x0 = (int)fminf(x0, xy[2 * i] - hw - 1); x1 = (int)fmaxf(x1, xy[2 * i] + hw + 2); y0 = (int)fminf(y0, xy[2 * i + 1] - hw - 1); y1 = (int)fmaxf(y1, xy[2 * i + 1] + hw + 2); }
  bb->x0 = clampi(x0, 0, W - 1); bb->x1 = clampi(x1, 0, W - 1); bb->y0 = clampi(y0, 0, W - 1); bb->y1 = clampi(y1, 0, W - 1);
  for (int y = bb->y0; y <= bb->y1; y++) for (int x = bb->x0; x <= bb->x1; x++) {
    float best = 0;
    for (int e = 0; e < 4; e++) {
      float ax = xy[2 * e], ay = xy[2 * e + 1], bx = xy[2 * ((e + 1) & 3)], by = xy[2 * ((e + 1) & 3) + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      float px = x + 0.5f - ax, py = y + 0.5f - ay, t = l2 > 0 ? (px * dx + py * dy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      float ex = px - t * dx, ey = py - t * dy, c = hw + 0.5f - sqrtf(ex * ex + ey * ey);
      if (c > best) best = c > 1 ? 1 : c;
    }
    buf[y * W + x] = best;
  }
}
static void fl_over(int i, float r, float g, float b, float a) { // straight colour, alpha a, source-over onto premultiplied FLf
  float *p = FLf + i * 4, k = 1 - a;
  p[0] = r * a + p[0] * k; p[1] = g * a + p[1] * k; p[2] = b * a + p[2] * k; p[3] = a + p[3] * k;
}
static void blur_box(const float *src, float *dst, Box bb, float sigma) {
  int R = (int)ceilf(sigma * 3), w = bb.x1 - bb.x0 + 1, h = bb.y1 - bb.y0 + 1;
  float k[64], sum = 0; for (int i = -R; i <= R; i++) { k[i + R] = expf(-0.5f * i * i / (sigma * sigma)); sum += k[i + R]; }
  for (int i = 0; i <= 2 * R; i++) k[i] /= sum;
  // horizontal into tmpb over the grown box, then vertical into dst
  for (int y = bb.y0; y <= bb.y1; y++) for (int x = bb.x0 - R; x <= bb.x1 + R; x++) {
    if (x < 0 || x >= W) continue;
    float s = 0; for (int i = -R; i <= R; i++) { int xx = x + i; if (xx >= bb.x0 && xx <= bb.x1) s += src[y * W + xx] * k[i + R]; }
    hblur_[y * W + x] = s;
  }
  for (int y = bb.y0 - R; y <= bb.y1 + R; y++) for (int x = bb.x0 - R; x <= bb.x1 + R; x++) {
    if (x < 0 || x >= W || y < 0 || y >= W) continue;
    float s = 0; for (int i = -R; i <= R; i++) { int yy = y + i; if (yy >= bb.y0 && yy <= bb.y1) s += hblur_[yy * W + x] * k[i + R]; }
    dst[y * W + x] = s;
  }
  (void)w; (void)h;
}

static void zoom_into(const uint8_t *src, uint8_t *dst, double s) { // dst = (src + src zoomed about the centre by s) / 2
  double w = W * s, o = CX - w / 2;
  for (int y = 0; y < W; y++) {
    double fy = (y + 0.5 - o) / s - 0.5; int y0 = (int)floor(fy); double ty = fy - y0; int ya = clampi(y0, 0, W - 1), yb = clampi(y0 + 1, 0, W - 1);
    for (int x = 0; x < W; x++) {
      double fx = (x + 0.5 - o) / s - 0.5; int x0 = (int)floor(fx); double tx = fx - x0; int xa = clampi(x0, 0, W - 1), xb = clampi(x0 + 1, 0, W - 1);
      double v = (src[ya * W + xa] * (1 - tx) + src[ya * W + xb] * tx) * (1 - ty) + (src[yb * W + xa] * (1 - tx) + src[yb * W + xb] * tx) * ty;
      dst[y * W + x] = (uint8_t)((src[y * W + x] + v) * 0.5 + 0.5);
    }
  }
}

void raster_tick(int level) {
  double t = S.t, fresh = 1 - S.trails;
  // fade the last frame instead of erasing it
  { int fa = (int)(255 * (1 - S.trails) + 0.5); for (int i = 0; i < W * W; i++) A[i] = (uint8_t)((A[i] * (255 - fa) + 127) / 255); }
  // threads between neighbours, bucketed by strength
  int nc = 0; const int LEVELS = 10;
  for (int e = 0; e < nedges; e++) {
    Item *A1 = &items[edges[e][0]], *B1 = &items[edges[e][1]];
    double w = fmin(A1->bright, B1->bright);
    if (w <= 0.02) continue;
    double mx = (A1->x + B1->x) / 2, my = (A1->y + B1->y) / 2, mz = (A1->z + B1->z) / 2;
    double ml = v8_hypot3(mx, my, mz); if (ml == 0) ml = 1; double mr = (A1->rad + B1->rad) / 2;
    mx *= mr / ml; my *= mr / ml; mz *= mr / ml;
    Item M; project(mx, my, mz, &M);
    double cx = 2 * M.sx - (A1->sx + B1->sx) / 2, cy = 2 * M.sy - (A1->sy + B1->sy) / 2;
    double dx = B1->sx - A1->sx, dy = B1->sy - A1->sy, sway = S.curl * 0.6 * sin(e * 0.73 + t * 1.3);
    cx += -dy * sway; cy += dx * sway;
    int k = (int)fmin(LEVELS - 1, floor(fmin(1, S.lines * w * (0.55 * fresh)) * LEVELS));
    Curve *c = &curves[nc++]; c->ax = A1->sx; c->ay = A1->sy; c->cx = cx; c->cy = cy; c->bx = B1->sx; c->by = B1->sy; c->k = k;
  }
  dirty_reset();
  for (int k = 0; k < LEVELS; k++) {
    int used = 0;
    for (int i = 0; i < nc; i++) if (curves[i].k == k) { quad_segs(cov, &curves[i], (float)(1.5 + 5 * S.lineGlow) / 2); used = 1; }
    if (!used) continue;
    double alpha = (k + 0.5) / LEVELS;
    cov_add(alpha * 0.14); // neon halo
    for (int i = 0; i < nc; i++) if (curves[i].k == k) quad_segs(cov, &curves[i], 1.1f / 2);
    cov_add(alpha);              // thin core
  }
  // each dot is a soft blob, added up
  for (int i = 0; i < npts; i++) {
    Item *it = &items[i]; if (it->bright <= 0.01) continue;
    double size = S.glow * it->scale * (it->hot ? 2.2 : 1), ga = fmin(1, S.glowGain * it->bright * (it->hot ? 1.8 : 1)) * fresh, rad = size / 2;
    int x0 = clampi((int)floor(it->sx - rad), 0, W - 1), x1 = clampi((int)ceil(it->sx + rad), 0, W - 1), y0 = clampi((int)floor(it->sy - rad), 0, W - 1), y1 = clampi((int)ceil(it->sy + rad), 0, W - 1);
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      double dx = x + 0.5 - it->sx, dy = y + 0.5 - it->sy, r = sqrt(dx * dx + dy * dy) / rad;
      int a = (int)(soft((float)r) * ga * 255 + 0.5); if (!a) continue;
      int v = A[y * W + x] + a; A[y * W + x] = v > 255 ? 255 : v;
    }
  }
  // the lattice shows itself only where a note was struck: a small patch of that plane
  if (level >= 2) memset(FLf, 0, sizeof FLf);
  if (nflashes) {
    double C0[3]; swimCentre(t, C0); const double h = 0.16;
    static const double du[4] = {-h, h, h, -h}, dv[4] = {-h, -h, h, h};
    for (int fi = 0; fi < nflashes; fi++) {
      Flash *fl = &flashes[fi]; double age = t - fl->t0;
      if (age > 0.7 || age < 0) continue;
      if (fl->axis != 0 && level < 2) continue;
      double pc = planeCoord(fl->plane); Item corners[4];
      for (int c = 0; c < 4; c++) {
        double w[3] = {fl->at[0], fl->at[1], fl->at[2]}; w[fl->axis] = pc; w[(fl->axis + 1) % 3] += du[c]; w[(fl->axis + 2) % 3] += dv[c];
        projectRot(w[0] - C0[0], w[1] - C0[1], w[2] - C0[2], &corners[c]);
      }
      float xy[8]; box_poly(corners, xy); Box bb;
      if (fl->axis == 0) { // gold: white light into the trail buffer
        poly_cov(stroke_, xy, 1.2f / 2, &bb);
        double ga = 0.85 * (1 - age / 0.7);
        for (int y = bb.y0; y <= bb.y1; y++) for (int x = bb.x0; x <= bb.x1; x++) { int a = (int)(stroke_[y * W + x] * ga * 255 + 0.5); int v = A[y * W + x] + a; A[y * W + x] = v > 255 ? 255 : v; }
      } else {
        int red = fl->axis == 2; float cr = red ? 255 : 168, cg = red ? 40 : 230, cb = red ? 24 : 176;
        double d = 1 - age / 0.7, ga = red ? (0.3 + 0.7 * fl->v) * d * d : 0.95 * d, lw = red ? 1.4 + 1.6 * fl->v : 1.6, blur = red ? 14 : 6, sigma = blur / 2;
        poly_cov(stroke_, xy, (float)lw / 2, &bb);
        int g = (int)ceil(sigma * 3);
        Box gb = { clampi(bb.x0 - g, 0, W - 1), clampi(bb.y0 - g, 0, W - 1), clampi(bb.x1 + g, 0, W - 1), clampi(bb.y1 + g, 0, W - 1) };
        blur_box(stroke_, shadow_, bb, (float)sigma);
        for (int y = gb.y0; y <= gb.y1; y++) for (int x = gb.x0; x <= gb.x1; x++) { float a = shadow_[y * W + x] * (float)ga; if (a > 0.0005f) fl_over(y * W + x, cr, cg, cb, a); }
        for (int y = bb.y0; y <= bb.y1; y++) for (int x = bb.x0; x <= bb.x1; x++) { float a = stroke_[y * W + x] * (float)ga; if (a > 0) fl_over(y * W + x, cr, cg, cb, a); }
      }
    }
  }
  if (level < 2) return;

  // light rays: a radial blur. Each pass averages the blur with a copy of itself zoomed from the centre by s^(2^i);
  // the rays are then added onto the sharp image once, at their own strength.
  uint8_t *src = X, *dst = Y; memcpy(X, A, sizeof A);
  double s = S.rays + 0.03 * S.kickGain * aud_loud;
  for (int i = 0; i < (int)S.passes; i++) { zoom_into(src, dst, s); uint8_t *tp = src; src = dst; dst = tp; s = s * s; }
  for (int i = 0; i < W * W; i++) { int v = A[i] + (int)(src[i] * S.rayGain + 0.5); orb_img[i] = (uint8_t)(v > 255 ? 255 : v); }
  // the boxes, straight (un-premultiplied) RGBA for the shader
  for (int i = 0; i < W * W; i++) {
    float *p = FLf + i * 4, a = p[3];
    if (a <= 0) { fl_img[i * 4] = fl_img[i * 4 + 1] = fl_img[i * 4 + 2] = fl_img[i * 4 + 3] = 0; continue; }
    for (int c = 0; c < 3; c++) { float v = p[c] / a; fl_img[i * 4 + c] = (uint8_t)(v >= 255 ? 255 : v + 0.5f); }
    fl_img[i * 4 + 3] = (uint8_t)(a >= 1 ? 255 : a * 255 + 0.5f);
  }
}
