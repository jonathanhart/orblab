#include <math.h>
#include <stdint.h>
#include <string.h>
#include "fdlibm.h"

// V8 is built for arm64 with fused multiply-add contraction inside these C++ functions (found by test: contraction off mismatches ~0.4%, on matches
// bit for bit); its Math.hypot is generated code and not fused. The sim itself runs as JS in V8, never fused: build everything else with -ffp-contract=off.
#pragma clang fp contract(on)

static int32_t hi(double x) { uint64_t u; memcpy(&u, &x, 8); return (int32_t)(u >> 32); }
static double mk(uint32_t h, uint32_t l) { uint64_t u = ((uint64_t)h << 32) | l; double x; memcpy(&x, &u, 8); return x; }

double js_round(double x) { double r = floor(x); return (x - r >= 0.5) ? r + 1 : r; }

static double k_sin(double x, double y, int iy) {
  static const double half = 0.5, S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03,
    S3 = -1.98412698298579493134e-04, S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
  int32_t ix = hi(x) & 0x7fffffff;
  if (ix < 0x3e400000) { if ((int)x == 0) return x; }
  double z = x * x, v = z * x, r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  if (iy == 0) return x + v * (S1 + z * r);
  return x - ((z * (half * y - v * r) - y) - v * S1);
}
static double k_cos(double x, double y) {
  static const double one = 1.0, C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05,
    C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
  int32_t ix = hi(x) & 0x7fffffff;
  if (ix < 0x3e400000) { if ((int)x == 0) return one; }
  double z = x * x, r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  if (ix < 0x3FD33333) return one - (0.5 * z - (z * r - x * y));
  double qx = ix > 0x3fe90000 ? 0.28125 : mk((uint32_t)(ix - 0x00200000), 0);
  double iz = 0.5 * z - qx, a = one - qx;
  return a - (iz - (z * r - x * y));
}
static const double invpio2 = 6.36619772367581382433e-01, pio2_1 = 1.57079632673412561417e+00, pio2_1t = 6.07710050650619224932e-11,
  pio2_2 = 6.07710050630396597660e-11, pio2_2t = 2.02226624879595063154e-21, pio2_3 = 2.02226624871116645580e-21, pio2_3t = 8.47842766036889956997e-32;

// n*pi/2 high words (fdlibm's npio2_hw table), computed.
static int32_t npio2(int n) { return hi((double)n * 1.5707963267948966); }

/** Medium-size argument reduction (|x| up to about 1.6e6); returns n, remainder in y[0]+y[1]. Larger args never occur in the sim. */
static int rem_pio2(double x, double *y) {
  int32_t hx = hi(x), ix = hx & 0x7fffffff;
  double z, w, t, r, fn;
  int n;
  if (ix <= 0x3fe921fb) { y[0] = x; y[1] = 0; return 0; }
  if (ix < 0x4002d97c) {
    if (hx > 0) {
      z = x - pio2_1;
      if (ix != 0x3ff921fb) { y[0] = z - pio2_1t; y[1] = (z - y[0]) - pio2_1t; }
      else { z -= pio2_2; y[0] = z - pio2_2t; y[1] = (z - y[0]) - pio2_2t; }
      return 1;
    } else {
      z = x + pio2_1;
      if (ix != 0x3ff921fb) { y[0] = z + pio2_1t; y[1] = (z - y[0]) + pio2_1t; }
      else { z += pio2_2; y[0] = z + pio2_2t; y[1] = (z - y[0]) + pio2_2t; }
      return -1;
    }
  }
  if (ix <= 0x413921fb) {
    t = fabs(x);
    n = (int32_t)(t * invpio2 + 0.5);
    fn = (double)n;
    r = t - fn * pio2_1;
    w = fn * pio2_1t;
    if (n < 32 && ix != npio2(n)) { y[0] = r - w; }
    else {
      int32_t j = ix >> 20, high, i;
      y[0] = r - w;
      high = hi(y[0]);
      i = j - ((high >> 20) & 0x7ff);
      if (i > 16) {
        t = r; w = fn * pio2_2; r = t - w; w = fn * pio2_2t - ((t - r) - w); y[0] = r - w;
        high = hi(y[0]); i = j - ((high >> 20) & 0x7ff);
        if (i > 49) { t = r; w = fn * pio2_3; r = t - w; w = fn * pio2_3t - ((t - r) - w); y[0] = r - w; }
      }
    }
    y[1] = (r - y[0]) - w;
    if (hx < 0) { y[0] = -y[0]; y[1] = -y[1]; return -n; }
    return n;
  }
  y[0] = y[1] = 0; return -1000000; // out of range: never reached by the sim
}

double v8_sin(double x) {
  double y[2];
  int32_t ix = hi(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) return k_sin(x, 0.0, 0);
  if (ix >= 0x7ff00000) return x - x;
  int n = rem_pio2(x, y);
  if (n == -1000000) return sin(x);
  switch (n & 3) {
    case 0: return k_sin(y[0], y[1], 1);
    case 1: return k_cos(y[0], y[1]);
    case 2: return -k_sin(y[0], y[1], 1);
    default: return -k_cos(y[0], y[1]);
  }
}
double v8_cos(double x) {
  double y[2];
  int32_t ix = hi(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) return k_cos(x, 0.0);
  if (ix >= 0x7ff00000) return x - x;
  int n = rem_pio2(x, y);
  if (n == -1000000) return cos(x);
  switch (n & 3) {
    case 0: return k_cos(y[0], y[1]);
    case 1: return -k_sin(y[0], y[1], 1);
    case 2: return -k_cos(y[0], y[1]);
    default: return k_sin(y[0], y[1], 1);
  }
}

double v8_exp(double x) {
  static const double one = 1.0, halF[2] = {0.5, -0.5}, huge = 1.0e+300, twom1000 = 9.33263618503218878990e-302,
    o_threshold = 7.09782712893383973096e+02, u_threshold = -7.45133219101941108420e+02,
    ln2HI[2] = {6.93147180369123816490e-01, -6.93147180369123816490e-01}, ln2LO[2] = {1.90821492927058770002e-10, -1.90821492927058770002e-10},
    invln2 = 1.44269504088896338700e+00, P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03,
    P3 = 6.61375632143793436117e-05, P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;
  double y, hi_ = 0.0, lo_ = 0.0, c, t, twopk;
  int32_t k = 0, xsb;
  uint32_t hx = (uint32_t)hi(x);
  xsb = (hx >> 31) & 1; hx &= 0x7fffffff;
  if (hx >= 0x40862E42) {
    if (hx >= 0x7ff00000) return exp(x);
    if (x > o_threshold) return huge * huge;
    if (x < u_threshold) return twom1000 * twom1000;
  }
  if (hx > 0x3fd62e42) {
    if (hx < 0x3FF0A2B2) { hi_ = x - ln2HI[xsb]; lo_ = ln2LO[xsb]; k = 1 - xsb - xsb; }
    else { k = (int)(invln2 * x + halF[xsb]); t = k; hi_ = x - t * ln2HI[0]; lo_ = t * ln2LO[0]; }
    x = hi_ - lo_;
  } else if (hx < 0x3e300000) {
    if (huge + x > one) return one + x;
  } else { k = 0; }
  t = x * x;
  if (k >= -1021) twopk = mk(0x3ff00000 + ((uint32_t)k << 20), 0);
  else twopk = mk(0x3ff00000 + ((uint32_t)(k + 1000) << 20), 0);
  c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (k == 0) return one - ((x * c) / (c - 2.0) - x);
  y = one - ((lo_ - (x * c) / (2.0 - c)) - hi_);
  if (k >= -1021) {
    if (k == 1024) return y * 2.0 * 8.98846567431158e307;
    return y * twopk;
  }
  return y * twopk * twom1000;
}

double v8_acos(double x) {
  static const double one = 1.0, pi = 3.14159265358979311600e+00, pio2_hi = 1.57079632679489655800e+00, pio2_lo = 6.12323399573676603587e-17,
    pS0 = 1.66666666666666657415e-01, pS1 = -3.25565818622400915405e-01, pS2 = 2.01212532134862925881e-01, pS3 = -4.00555345006794114027e-02,
    pS4 = 7.91534994289814532176e-04, pS5 = 3.47933107596021167570e-05, qS1 = -2.40339491173441421878e+00, qS2 = 2.02094576023350569471e+00,
    qS3 = -6.88283971605453293030e-01, qS4 = 7.70381505559019352791e-02;
  double z, p, q, r, w, s, c, df;
  int32_t hx = hi(x), ix = hx & 0x7fffffff;
  if (ix >= 0x3ff00000) {
    uint32_t l; memcpy(&l, (char *)&x, 4); // low word (little endian)
    if (((ix - 0x3ff00000) | l) == 0) return hx > 0 ? 0.0 : pi + 2.0 * pio2_lo;
    return (x - x) / (x - x);
  }
  if (ix < 0x3fe00000) {
    if (ix <= 0x3c600000) return pio2_hi + pio2_lo;
    z = x * x;
    p = z * (pS0 + z * (pS1 + z * (pS2 + z * (pS3 + z * (pS4 + z * pS5)))));
    q = one + z * (qS1 + z * (qS2 + z * (qS3 + z * qS4)));
    r = p / q;
    return pio2_hi - (x - (pio2_lo - x * r));
  } else if (hx < 0) {
    z = (one + x) * 0.5;
    p = z * (pS0 + z * (pS1 + z * (pS2 + z * (pS3 + z * (pS4 + z * pS5)))));
    q = one + z * (qS1 + z * (qS2 + z * (qS3 + z * qS4)));
    s = sqrt(z); r = p / q; w = r * s - pio2_lo;
    return pi - 2.0 * (s + w);
  } else {
    z = (one - x) * 0.5; s = sqrt(z);
    uint64_t u; memcpy(&u, &s, 8); u &= 0xffffffff00000000ULL; memcpy(&df, &u, 8);
    c = (z - df * df) / (s + df);
    p = z * (pS0 + z * (pS1 + z * (pS2 + z * (pS3 + z * (pS4 + z * pS5)))));
    q = one + z * (qS1 + z * (qS2 + z * (qS3 + z * qS4)));
    r = p / q; w = r * s + c;
    return 2.0 * (df + w);
  }
}

#pragma clang fp contract(off)
// V8's Math.hypot (builtins/math.tq): scale by the largest, Kahan-sum the squares.
double v8_hypot3(double a, double b, double c) {
  double v[3] = {fabs(a), fabs(b), fabs(c)}, mx = 0, sum = 0, comp = 0;
  for (int i = 0; i < 3; i++) if (v[i] > mx) mx = v[i];
  if (mx == 0) return 0;
  for (int i = 0; i < 3; i++) {
    double n = v[i] / mx, summand = n * n - comp, pre = sum + summand;
    comp = (pre - sum) - summand; sum = pre;
  }
  return sqrt(sum) * mx;
}
