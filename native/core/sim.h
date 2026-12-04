// Orb Lab's engine for Track 01, ported from demo/src/sim.ts: same fixed 60 Hz tick, same seeded RNG, same order of operations.
#ifndef SIM_H
#define SIM_H
#include <stdint.h>
#define SR 48000
#define TICKS 5400
#define W 480
#define CX 240
#define NB 48
#define MAXN 20000
#define NPTS 1400
#define MAXPTS 1600
#define MAXEDGES 3300

typedef struct { double count, lines, slide, flow, curl, lineGlow, trails, bandGain, kickGain, sparkle, patternMix, voices, poly, tempo, gridSize,
  swim, noteLen, spin, tilt, dist, freq, speed, threshold, bumps, glow, glowGain, rays, passes, rayGain, warmth, bass, keys, kick, depth, keyTurn, t; } Knobs;
extern Knobs S;
// [sample, axis, note, velocity, duration in samples, pan, depth]; len 6 for bass/Rhodes/kick, 7 for beads.
typedef struct { double v[7]; int len; } Note;
extern Note notes[MAXN]; extern int nnotes;

typedef struct { double x1, y2, z2, scale, sx, sy, x, y, z, rad, bright; int hot; } Item;
extern Item items[MAXPTS]; extern int npts;
extern int edges[MAXEDGES][2]; extern int nedges;
typedef struct { int axis, plane; double at[3], t0, v; } Flash;
extern Flash flashes[]; extern int nflashes;

void sim_reset(void);
void sim_set_scale(int key, const int *scale, int len); // before sim_reset: override the score's key and scale (tests)
int sim_key(void); int sim_scale_len(void); double sim_key_step(void);
void sim_tick(void);           // one tick; fills items[] (the bead positions) either way
void sim_finish(void);         // release the held Rhodes notes at the end
void sim_items(void);          // fill items[] for the current clock without a tick
void sim_plucks(double *o); double sim_kickT(void);
int sim_tickNow(void);
void project(double x, double y, double z, Item *q);
void projectRot(double x1, double y2, double z2, Item *q);
void swimCentre(double t, double *c);
double planeCoord(int k);
// visual state for the shader
double fieldKeyDeg(void), fieldSpin(double t), fieldPitch(double t), roll_(double t), hitT(void);
void fieldCam(double t, double *c);
void keysGlow(double t, double *o);
void ribbons(double t, double *y, double *k, double *beat);
// listening state used by the rays
extern double aud_loud;
double sim_smooth(double a, double b, double x);
#endif
