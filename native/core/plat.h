// What the demo needs from a platform layer (macOS: mac/mac.c; Windows later).
#ifndef PLAT_H
#define PLAT_H
#include <stdint.h>
enum { EV_KEY = 1, EV_CLICK, EV_CLOSE };
enum { K_OTHER = 1, K_ENTER, K_ESC, K_UP, K_DOWN, K_LEFT, K_RIGHT, K_TAB, K_BACK };
typedef struct { int type, key, ch; double x, y; } Ev; // click: x, y in 0..1 of the window's square content, y down
typedef struct { float t, hitT, key, keyStep, voices[4], ribY[4], ribK[4], pluck[4], kick, beat, bright, spin, pitch, roll, cam[2], fade; int aa; } OrbFrame;

double plat_now(void);                                   // seconds, monotonic
int plat_poll(Ev *e);                                    // next event or 0
void plat_present_text(const uint32_t *rgba720x400);     // show a text-mode screen (also waits for the next frame)
void plat_present_orb(const uint8_t *orb, const uint8_t *fl, const OrbFrame *f); // draw the orb picture
void plat_audio_start(const float *L, const float *R, int n, int silent);
double plat_audio_time(void);                            // seconds of the piece played, or -1 if the audio device is not running
void plat_audio_stop(void);
/** Offscreen GL for --frame: render one orb frame and return its 480x480 RGB (top row first). */
void plat_capture_orb(const uint8_t *orb, const uint8_t *fl, const OrbFrame *f, uint8_t *rgb);
void plat_exit_window(void);                             // close the window before the end ANSI goes to the terminal
#endif
