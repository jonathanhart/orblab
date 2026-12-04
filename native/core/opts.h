// --key N --scale a,b,c (semitone offsets): override the score's key and scale, for tests.
#include <stdlib.h>
#include <string.h>
static inline void opts_scale(int argc, char **argv) {
  int key = -1, sc[16], n = 0;
  for (int i = 1; i + 1 < argc; i++) {
    if (!strcmp(argv[i], "--key")) key = atoi(argv[i + 1]);
    if (!strcmp(argv[i], "--scale")) for (char *p = strtok(argv[i + 1], ","); p && n < 16; p = strtok(0, ",")) sc[n++] = atoi(p);
  }
  if (key >= 0 && n) sim_set_scale(key, sc, n);
}
