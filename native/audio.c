// native audio: the notes the sim plays, synthesised.
//   audio out.f32                      90 s, L then R as float32 (the layout demo/verify.ts writes)
//   audio --wav out.wav --secs N [--key K --scale a,b,c]   the first N seconds as a 16-bit stereo WAV
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "core/sim.h"
#include "core/synth.h"
#include "core/opts.h"
int main(int argc, char **argv) {
  const char *wav = 0; double secs = 90;
  for (int i = 1; i + 1 < argc; i++) { if (!strcmp(argv[i], "--wav")) wav = argv[i + 1]; if (!strcmp(argv[i], "--secs")) secs = atof(argv[i + 1]); }
  opts_scale(argc, argv);
  sim_reset();
  for (int i = 0; i < TICKS; i++) sim_tick();
  sim_finish();
  int cap = 4800000; float *L = calloc(cap, 4), *R = calloc(cap, 4);
  int frames = synth(notes, nnotes, S.depth, L, R, 0);
  synth_finish(L, R);
  int N = TICKS * SR / 60;
  if (!wav) { FILE *f = fopen(argv[1], "wb"); fwrite(L, 4, N, f); fwrite(R, 4, N, f); fclose(f); fprintf(stderr, "frames %d, wrote %d per channel\n", frames, N); return 0; }
  int n = (int)(secs * SR); if (n > N) n = N;
  int fade = SR / 2; // a half-second fade so the cut doesn't click
  FILE *f = fopen(wav, "wb"); unsigned bytes = n * 4, hdr[11] = {0x46464952, 36 + bytes, 0x45564157, 0x20746d66, 16, 0x20001, SR, SR * 4, 0x100004, 0x61746164, bytes};
  unsigned short *h16 = (unsigned short *)hdr; (void)h16;
  fwrite(hdr, 4, 11, f);
  for (int i = 0; i < n; i++) {
    double g = i > n - fade ? (double)(n - i) / fade : 1; short s[2];
    for (int c = 0; c < 2; c++) { double v = (c ? R[i] : L[i]) * g * 32767; s[c] = (short)(v > 32767 ? 32767 : v < -32768 ? -32768 : v); }
    fwrite(s, 2, 2, f);
  }
  fclose(f); return 0;
}
