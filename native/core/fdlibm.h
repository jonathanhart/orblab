// The exact math V8 uses (src/base/ieee754.cc: fdlibm), so the chaotic sim reproduces the browser's notes bit for bit.
#ifndef FDLIBM_H
#define FDLIBM_H
double v8_sin(double x);
double v8_cos(double x);
double v8_exp(double x);
double v8_acos(double x);
double v8_hypot3(double a, double b, double c);
double js_round(double x);
#endif
