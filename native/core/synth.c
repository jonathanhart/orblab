// demo/src/synth.ts in C: the stand-in synth, every note laid where it was struck.
#include <math.h>
#include "synth.h"
#include "fdlibm.h"

static double clampd(double x, double a, double b) { return fmin(b, fmax(a, x)); }

void synth_start(SynthJob *j, const Note *notes, int count, double depth, float *L, float *Rt) {
  int frames = 0;
  for (int q = 0; q < count; q++) {
    int axis = (int)notes[q].v[1]; double s = notes[q].v[0], durS = notes[q].v[4];
    double dur = fmax(0.06, durS / SR), len = ceil((axis == 5 ? 0.45 : dur + (axis == 4 ? 1.2 : 0.02)) * SR);
    int f = (int)(s + len); if (f > frames) frames = f;
  }
  for (int i = 0; i < frames; i++) L[i] = Rt[i] = 0;
  j->notes = notes; j->count = count; j->depth = depth; j->L = L; j->R = Rt; j->q = 0; j->frames = frames;
}

/** Synthesise up to `n` more notes; returns 1 when all are done (and the level is set). */
int synth_step(SynthJob *j, int n) {
  const double pi2 = 2 * 3.141592653589793;
  const Note *notes = j->notes; int count = j->count, frames = j->frames; double depth = j->depth; float *L = j->L, *Rt = j->R;
  int end = j->q + n < count ? j->q + n : count;
  for (int q = j->q; q < end; q++) {
    const Note *nt = &notes[q];
    int s = (int)nt->v[0], axis = (int)nt->v[1], note = (int)nt->v[2]; double rawVel = nt->v[3], durS = nt->v[4];
    double pan = nt->len > 5 ? nt->v[5] : 0; int hasz = nt->len > 6; double z = hasz ? nt->v[6] : -1;
    double vel = fmax(1, js_round(rawVel * (1 - 0.7 * depth * (clampd(z, -1, 1) + 1) / 2)));
    double gl = cos((pan + 1) * 3.141592653589793 / 4), gr = sin((pan + 1) * 3.141592653589793 / 4);
    double f = 440 * pow(2, (note - 69) / 12.0), v = vel / 127, dur = fmax(0.06, durS / SR);
    int n = (int)ceil((axis == 5 ? 0.45 : dur + (axis == 4 ? 1.2 : 0.02)) * SR);
    double ph = 0, lp = 0, bp = 0, kp = 0;
    double far = !hasz ? 0 : (clampd(z, -1, 1) + 1) / 2 * depth;
    for (int i = 0; i < n; i++) {
      double t = (double)i / SR, y, l, r; int j = s + i;
      if (axis == 5) {
        kp = fmod(kp + (48 + 102 * exp(-t / 0.03)) / SR, 1);
        y = (tanh(1.6 * sin(pi2 * kp)) * exp(-t / 0.18) + (t < 0.002 ? 0.4 : 0)) * 0.55 * v;
        l = r = y;
      } else if (axis == 4) {
        double rel = t < dur ? 1 : exp(-(t - dur) / 0.35), idx = 0.35 + 1.8 * exp(-t / 0.35);
        y = sin(pi2 * f * t + idx * sin(pi2 * f * t)) * fmin(1, t / 0.003) * exp(-t / 2.4) * rel * 0.11 * v;
        double trem = 0.5 + 0.35 * sin(pi2 * 4.6 * t);
        l = y * (1 - trem) * 1.4; r = y * trem * 1.4;
      } else if (axis == 3) {
        bp = fmod(bp + f * (1 + 0.5 * exp(-t / 0.012)) / SR, 1);
        y = tanh(2.2 * sin(pi2 * bp)) * fmin(1, t / 0.004) * exp(-1.2 * t / dur) * 0.32 * v;
        l = r = y;
      } else {
        ph = fmod(ph + f / SR, 1);
        double osc = axis == 0 ? 2 * ph - 1 : axis == 1 ? (ph < 0.5 ? 1 : -1) : 1 - 4 * fabs(ph - 0.5);
        double cut = (axis == 0 ? 300 + 2500 * v : 2400 * (1 - 0.6 * far)) * pow(axis == 0 ? 180 / (300 + 2500 * v) : 900 / 2400.0, fmin(1, t / dur));
        lp += (osc - lp) * (1 - exp(-pi2 * cut / SR));
        y = lp * fmin(1, t / 0.005) * exp(-6.9 * t / dur) * 0.12 * v;
        l = y * gl; r = y * gr;
      }
      L[j] = (float)(L[j] + l); Rt[j] = (float)(Rt[j] + r);
    }
  }
  j->q = end;
  if (end < count) return 0;
  double peak = 0;
  for (int i = 0; i < frames; i++) { peak = fmax(peak, fabs(L[i])); peak = fmax(peak, fabs(Rt[i])); }
  if (peak > 0.98) for (int i = 0; i < frames; i++) { L[i] = (float)(L[i] * (0.98 / peak)); Rt[i] = (float)(Rt[i] * (0.98 / peak)); }
  return 1;
}

int synth(const Note *notes, int count, double depth, float *L, float *Rt, void (*progress)(double)) {
  SynthJob j; synth_start(&j, notes, count, depth, L, Rt);
  while (!synth_step(&j, 344)) if (progress) progress((double)j.q / count);
  return j.frames;
}

void synth_finish(float *L, float *R) {
  const int N = TICKS * SR / 60, F = 3 * SR / 2;
  for (int i = N - F; i < N; i++) { double g = (double)(N - i) / F; L[i] = (float)(L[i] * g); R[i] = (float)(R[i] * g); }
}
