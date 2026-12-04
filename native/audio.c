// native --audio out.f32: the notes the sim plays, synthesised, 90 s, L then R as float32 (the layout demo/verify.ts writes).
#include <stdio.h>
#include <stdlib.h>
#include "core/sim.h"
#include "core/synth.h"
int main(int argc, char **argv) {
  sim_reset();
  for (int i = 0; i < TICKS; i++) sim_tick();
  sim_finish();
  int cap = 4800000; float *L = calloc(cap, 4), *R = calloc(cap, 4);
  int frames = synth(notes, nnotes, S.depth, L, R, 0);
  synth_finish(L, R);
  int N = TICKS * SR / 60;
  FILE *f = fopen(argv[1], "wb"); fwrite(L, 4, N, f); fwrite(R, 4, N, f); fclose(f);
  fprintf(stderr, "frames %d, wrote %d per channel\n", frames, N);
  return 0;
}
