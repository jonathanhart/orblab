// native --notes: run the sim headless and print the note log as JSON (the take's own format).
//   notes [--key N --scale a,b,c]
#include <stdio.h>
#include <string.h>
#include "core/sim.h"
#include "core/opts.h"
int main(int argc, char **argv) {
  opts_scale(argc, argv);
  sim_reset();
  for (int i = 0; i < TICKS; i++) sim_tick();
  sim_finish();
  printf("[");
  for (int i = 0; i < nnotes; i++) {
    printf("%s[", i ? "," : "");
    for (int j = 0; j < notes[i].len; j++) printf("%s%.17g", j ? "," : "", notes[i].v[j]);
    printf("]");
  }
  printf("]\n");
  return 0;
}
