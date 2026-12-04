#ifndef SYNTH_H
#define SYNTH_H
#include "sim.h"
/** Renders the note log to stereo floats (frames returned; L and R must hold at least 4.4 M). `progress` (may be 0) is called with 0..1 now and then. */
int synth(const Note *n, int count, double depth, float *L, float *R, void (*progress)(double));
/** Cut to exactly 90 s with the 1.5 s fade-out (as demo/src/main.ts compose()). */
void synth_finish(float *L, float *R);
#endif
