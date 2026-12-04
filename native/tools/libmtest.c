#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <stdlib.h>
#include "../core/fdlibm.h"
static double d(const char *h) { uint64_t u = strtoull(h, 0, 16); double x; memcpy(&x, &u, 8); return x; }
int main(int c, char **v) {
  FILE *f = fopen(v[1], "r"); char fn[16], a[32], b[32], c2[32], e[32]; long bad = 0, n = 0; char line[256];
  while (fgets(line, 256, f)) {
    double got, want, x;
    if (sscanf(line, "%15s %31s %31s %31s %31s", fn, a, b, c2, e) < 3) continue;
    x = d(a);
    if (!strcmp(fn, "hypot")) { want = d(e); got = v8_hypot3(x, d(b), d(c2)); }
    else { want = d(b);
      got = !strcmp(fn, "sin") ? v8_sin(x) : !strcmp(fn, "cos") ? v8_cos(x) : !strcmp(fn, "exp") ? v8_exp(x) : v8_acos(x); }
    n++;
    if (memcmp(&got, &want, 8)) { if (bad++ < 5) printf("DIFF %s %.17g got %.17g want %.17g\n", fn, x, got, want); }
  }
  printf("%ld inputs, %ld mismatches\n", n, bad); return bad != 0;
}
