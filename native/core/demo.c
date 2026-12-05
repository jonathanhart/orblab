// The show, as demo/src/main.ts + show.ts: setup > loading > title card > the piece > credits > DOS, text mode and the orb.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "sim.h"
#include "synth.h"
#include "raster.h"
#include "tm.h"
#include "art.h"
#include "plat.h"
#include "data.h"

static char TITLE[64];
static struct { int snd, hi, loop; } opts = {1, 0, 1}; // indexes into the setup lists
static int esc, quitting;
static uint32_t scr[TMW * 400];
static float *L, *R; static int have_buf;
static int piece_aa = 2;

#ifdef T1TEST
#define LOG(...) do { fprintf(stderr, "[%.1f] ", plat_now() - t1_log0); fprintf(stderr, __VA_ARGS__); fputc('\n', stderr); } while (0)
static double t1_log0;
#else
#define LOG(...) ((void)0)
#endif
static void show_text(int off, int cx, int cy) { tm_view(scr, off, cx, cy, (int)(plat_now() * 1000 / 265) & 1); plat_present_text(scr); }

/** One frame of waiting: present what is on the text screen, take events. Returns the event type seen (key events set `esc` for Esc). */
static int pump(Ev *e, int off, int cx, int cy) {
  int got = 0;
  while (plat_poll(e)) {
    if (e->type == EV_CLOSE) { quitting = 1; return EV_CLOSE; }
    if (e->type == EV_KEY && e->key == K_ESC) esc = 1;
    LOG("event type %d key %d ch %d", e->type, e->key, e->ch); got = e->type; break;
  }
  show_text(off, cx, cy);
  return got;
}

// ---------- setup ----------
static const char *LISTS[3][3] = {
  {"Gravis UltraSound      port 240, irq 11, dma 1", "Sound Blaster 16       port 220, irq 5, dma 1", "No sound"},
  {"High  (2 rays)", "Low   (1 ray)", 0}, {"Yes", "No", 0}};
static const int LN[3] = {3, 2, 2};
static const int POS[3][4] = {{17, 6, 15, 5}, {17, 11, 15, 10}, {42, 11, 40, 10}};
static const char *HEAD[3] = {"Sound device", "Detail", "Loop"};
static int *optp(int g) { return g == 0 ? &opts.snd : g == 1 ? &opts.hi : &opts.loop; }

static void setup_draw(int focus) {
  tm_screen(25);
  for (int y = 1; y < 24; y++) for (int x = 0; x < COLS; x++) tm_put(x, y, CH_LT, 9, 1);
  char blank[COLS + 1]; memset(blank, ' ', COLS); blank[COLS] = 0;
  tm_text(0, 0, blank, 0, 7); tm_text(1, 0, TITLE, 0, 7); tm_text(COLS - 6, 0, "Setup", 0, 7);
  tm_text(0, 24, blank, 0, 7); tm_text(1, 24, "Arrows: choose   Enter: start   Esc: quit", 0, 7);
  int X = 12, Y = 3, w = 56, hh = 16;
  for (int y = 0; y <= hh; y++) for (int x = 0; x <= w; x++) tm_put(X + x, Y + y, ' ', 0, 7);
  for (int y = 1; y <= hh + 1; y++) for (int x = 0; x < 2; x++) tm_put(X + w + 1 + x, Y + y, ' ', 7, 0);
  for (int x = 2; x <= w + 2; x++) tm_put(X + x, Y + hh + 1, ' ', 7, 0);
  for (int x = 0; x <= w; x++) { tm_put(X + x, Y, CH_LO, 7, 1); tm_put(X + x, Y + hh, CH_UP, 7, 1); }
  for (int y = 1; y < hh; y++) { tm_put(X, Y + y, CH_RIGHT, 7, 1); tm_put(X + w, Y + y, CH_LEFT, 7, 1); }
  tm_text(X + 24, Y + 1, " Setup ", 14, 7);
  for (int g = 0; g < 3; g++) {
    tm_text(POS[g][2], POS[g][3], HEAD[g], 4, 7);
    for (int i = 0; i < LN[g]; i++) {
      int on = *optp(g) == i, fo = g == focus && on; char s[96]; snprintf(s, sizeof s, "(%c) %s", on ? '*' : ' ', LISTS[g][i]);
      tm_text(POS[g][0], POS[g][1] + i, s, fo ? 15 : 0, fo ? 2 : 7);
    }
  }
  tm_text(X + 21, Y + 12, "<  Start  >", 15, 2);
}
/** 1 start, 0 Esc. */
static int setup(void) {
  int focus = 0; Ev e; LOG("setup");
  for (;;) {
    setup_draw(focus);
    int t = pump(&e, 0, -1, 0);
    if (t == EV_CLOSE) return 0;
    if (t == EV_CLICK) {
      int cx = (int)(e.x * COLS), cy = (int)((e.y - 0.125) / 0.75 * 25), g = -1;
      if (e.y >= 0.125 && e.y < 0.875) for (int k = 0; k < 3; k++) if (cy >= POS[k][1] && cy < POS[k][1] + LN[k] && cx >= POS[k][0] && cx < POS[k][0] + 46) g = k;
      if (g < 0) return 1;
      focus = g; *optp(g) = cy - POS[g][1];
    } else if (t == EV_KEY) {
      if (e.key == K_ENTER) return 1;
      if (e.key == K_ESC) return 0;
      if (e.key == K_UP || e.key == K_DOWN) { int v = *optp(focus) + (e.key == K_UP ? -1 : 1); *optp(focus) = v < 0 ? 0 : v > LN[focus] - 1 ? LN[focus] - 1 : v; }
      else if (e.key == K_LEFT || e.key == K_RIGHT || e.key == K_TAB) focus = (focus + (e.key == K_LEFT ? 2 : 1)) % 3;
    }
  }
}

// ---------- loading ----------
static int ly;
static int line(const char *s, int fg) { tm_text(3, ly++, s, fg, 0); return ly - 1; }
static void bar(int r, double p) {
  const int n = 32; double f = p * n; static const int sh[4] = {CH_LT, CH_MD, CH_DK, CH_FULL};
  for (int i = 0; i < n; i++) tm_put(37 + i, r, i < f ? sh[(int)fmin(3, floor((f - i) * 4))] : CH_LT, i < f ? 11 : 1, 0);
  char b[8]; snprintf(b, sizeof b, "%3d%%", (int)floor(p * 100 + 0.5)); tm_text(70, r, b, 7, 0);
}
static int beat(double ms) { double t0 = plat_now(); Ev e; while (plat_now() - t0 < ms / 1000) { pump(&e, 0, -1, 0); if (esc || quitting) return 0; } return !esc; }
/** The page's step(): the bar is never ahead of the real work nor faster than `ms` for the whole. work() does a slice and returns 0..1. */
static int step(int row, double (*work)(void), double ms) {
  double s0 = plat_now(), p = 0; Ev e;
  for (;;) {
    int done = 0;
    if (p < 1) { p = work(); done = p >= 1; } else done = 1;
    double shown = fmin(p, (plat_now() - s0) * 1000 / ms);
    bar(row, shown);
    pump(&e, 0, -1, 0);
    if (esc || quitting) return 0;
    if (done && shown >= 1) return 1;
  }
}
static int wk_i; static SynthJob job;
static double work_sim(void) { // ~0.2 s slices of the headless sim
  double t0 = plat_now();
  do { if (wk_i < TICKS) { sim_tick(); wk_i++; } } while (wk_i < TICKS && plat_now() - t0 < 0.008);
  if (wk_i >= TICKS) { sim_finish(); return 1; }
  return (double)wk_i / TICKS;
}
static double work_synth(void) {
  if (synth_step(&job, 40)) return 1;
  return (double)job.q / job.count;
}
static int compose(void) {
  LOG("loading");
  tm_screen(25); tm_clear(0); ly = 2;
  line(TITLE, 15); ly++;
  line("initializing...", 7); if (!beat(1800)) return 0;
  { char b[64]; snprintf(b, sizeof b, "sound: %d Hz stereo, software mixing", SR); line(b, 7); } if (!beat(1400)) return 0;
  sim_reset(); wk_i = 0;
  if (!step(line("precalculating lattice...", 7), work_sim, 8000)) return 0;
  if (!beat(1800)) return 0;
  { char b[64]; snprintf(b, sizeof b, "rendering %d notes...", nnotes); int row = line(b, 7);
    if (!L) { L = calloc(4800000, 4); R = calloc(4800000, 4); }
    synth_start(&job, notes, nnotes, S.depth, L, R);
    if (!step(row, work_synth, 10000)) return 0; }
  synth_finish(L, R); have_buf = 1;
  line("ready.", 10); if (!beat(2500)) return 0;
  double t0 = plat_now(); Ev e; while (plat_now() - t0 < 0.4) pump(&e, 0, -1, 0);
  LOG("loaded");
  return 1;
}

// ---------- title card ----------
static int art_draw(int rows) { tm_screen(rows); for (int i = 0; i < rows * COLS; i++) tm_put(i % COLS, i / COLS, art_cells[i].ch, art_cells[i].fg, art_cells[i].bg); return rows; }
static void intro(void) {
  LOG("title card");
  art_intro(GROUP); art_draw(25); double t0 = plat_now(); Ev e;
  for (;;) { int t = pump(&e, 0, -1, 0); if (t == EV_CLOSE || t == EV_KEY || t == EV_CLICK) return; if (plat_now() - t0 > 6) return; }
}

// ---------- the piece ----------
static void orb_frame(OrbFrame *f, double fade) {
  double t = S.t, ry[4], rk[4], beatp, kg[4], cam[2];
  ribbons(t, ry, rk, &beatp); keysGlow(t, kg); fieldCam(t, cam);
  f->t = (float)t; f->hitT = (float)hitT(); f->key = (float)fieldKeyDeg(); f->keyStep = (float)sim_key_step();
  for (int i = 0; i < 4; i++) { f->voices[i] = (float)kg[i]; f->ribY[i] = (float)ry[i]; f->ribK[i] = (float)rk[i]; }
  f->beat = (float)beatp; f->bright = (float)(0.75 * S.bass); f->spin = (float)fieldSpin(t); f->pitch = (float)fieldPitch(t); f->roll = (float)roll_(t);
  f->cam[0] = (float)cam[0]; f->cam[1] = (float)cam[1]; f->fade = (float)fade;
  { double pl[4]; sim_plucks(pl); for (int i = 0; i < 4; i++) f->pluck[i] = (float)pl[i]; f->kick = (float)sim_kickT(); }
}
static void advance(int target) {
  int n = target - sim_tickNow();
  for (; n > 0; n--) { sim_tick(); int lv = n > 20 ? 0 : n > 1 ? 1 : 2; if (lv) raster_tick(lv); }
}
/** 1 when it ends, 0 when a key is pressed (straight to the credits). */
static int piece(void) {
  LOG("piece");
  piece_aa = opts.hi ? 1 : 2;
  sim_reset(); raster_reset(); sim_items(); raster_tick(2);
  OrbFrame f; orb_frame(&f, 1); f.aa = piece_aa; plat_present_orb(orb_img, fl_img, &f);
  plat_audio_start(L, R, TICKS * SR / 60, opts.snd == 2);
  double dur = TICKS / 60.0, t0 = plat_now() + 0.2, slow = 16, prev = plat_now() * 1000, lastFade = 1; Ev e;
  for (;;) {
    while (plat_poll(&e)) {
      if (e.type == EV_CLOSE) { quitting = 1; plat_audio_stop(); return 0; }
      if (e.type == EV_KEY) { LOG("piece key at T=%.2f", plat_audio_time()); plat_audio_stop(); return 0; } // any key jumps to the credits
    }
    double at = plat_audio_time(), T = at >= 0 ? at : plat_now() - t0, now = plat_now() * 1000;
    slow = 0.95 * slow + 0.05 * (now - prev); prev = now;
    if (slow > 24 && piece_aa > 1) { piece_aa >>= 1; slow = 16; }
    int n = sim_tickNow(); double fade = fmin(1, fmax(0, (dur - T) / 1.5));
    advance((int)fmin(TICKS, fmax(0, floor(T * 60))));
    OrbFrame fr; orb_frame(&fr, fade); fr.aa = piece_aa;
    if (sim_tickNow() > n || fade != lastFade) { lastFade = fade; }
    plat_present_orb(orb_img, fl_img, &fr);
    if (T >= dur) { LOG("piece ended T=%.2f", T); plat_audio_stop(); return 1; }
  }
}

// ---------- credits ----------
static void credits(void) {
  LOG("credits");
  int rows = art_credits(GROUP); art_draw(rows); tm_screen(rows); // blank, typed in
  double t0 = plat_now(); int n = 0; Ev e;
  for (;;) {
    double t = (plat_now() - t0) * 1000; int to = (int)fmin(rows * COLS, floor(t * 0.24));
    for (; n < to; n++) { Cell *c = &art_cells[n]; tm_put(n % COLS, n / COLS, c->ch, c->fg, c->bg); }
    int cy = n / COLS, off = (int)fmax(0, fmin(rows * 16 - 400, (cy + 1) * 16 - 400));
    int tt = pump(&e, off, n < rows * COLS ? n % COLS : -1, cy);
    if (tt == EV_CLOSE || tt == EV_KEY || tt == EV_CLICK) return;
  }
}

// ---------- the exit to DOS ----------
static const char PROMPT[] = "C:\\DEMOS\\TRACK01>";
static char dout[96][96]; static int nout; static char cmd[64];
static void dpush(const char *s) { if (nout < 96) snprintf(dout[nout++], 96, "%s", s); }
static int cury, curx;
static void dos_draw(void) {
  tm_screen(25); tm_clear(0);
  char all[100][96]; int n = 0, i;
  for (i = 0; i < nout; i++) memcpy(all[n++], dout[i], 96);
  snprintf(all[n++], 96, "%s%s", PROMPT, cmd);
  int top = n > 25 ? n - 25 : 0;
  for (i = top; i < n; i++) { char s[COLS + 1]; snprintf(s, sizeof s, "%s", all[i]); tm_text(0, i - top, s, 7, 0); }
  int l = strlen(PROMPT) + strlen(cmd); curx = l < COLS - 1 ? l : COLS - 1; cury = n - 1 - top;
}
static void dos_reset(void) {
  nout = 0; cmd[0] = 0; dpush(""); dpush("Track 01");
  if (GROUP[0]) { char s[96]; snprintf(s, sizeof s, "%s: code, music and graphics", GROUP); dpush(s); }
  dpush(SLOGAN); dpush("");
}
/** A real prompt: TRACK01 runs it again, EXIT / Esc quits (it waits as long as it takes); DIR, CLS, VER, HELP answer like DOS.
 *  1: quit, 0: run again. */
static int dos(void) {
  LOG("dos"); dos_reset(); dos_draw();
  Ev e;
  for (;;) {
    int tt = pump(&e, 0, curx, cury);
    if (tt == EV_CLOSE) return 1;
    if (tt != EV_KEY) continue;
    if (e.key == K_ESC) return 1;
    int len = strlen(cmd);
    if (e.key == K_BACK) { if (len) cmd[len - 1] = 0; }
    else if (e.key == K_ENTER) {
      char c[64], line[96]; int k = 0; for (int i = 0; cmd[i] && k < 63; i++) c[k++] = cmd[i] >= 'A' && cmd[i] <= 'Z' ? cmd[i] + 32 : cmd[i]; c[k] = 0;
      while (k && c[k - 1] == ' ') c[--k] = 0; char *t = c; while (*t == ' ') t++;
      snprintf(line, sizeof line, "%s%s", PROMPT, cmd); dpush(line); cmd[0] = 0;
      if (!strcmp(t, "track01") || !strcmp(t, "track01.exe")) return 0;
      if (!strcmp(t, "exit") || !strcmp(t, "quit")) return 1;
      if (!strcmp(t, "cls")) nout = 0;
      else if (!strcmp(t, "dir")) {
        char v[96], up[32]; const char *g = GROUP[0] ? GROUP : "TRACK01"; int i = 0; for (; g[i] && i < 31; i++) up[i] = g[i] >= 'a' && g[i] <= 'z' ? g[i] - 32 : g[i]; up[i] = 0;
        dpush(""); snprintf(v, sizeof v, " Volume in drive C is %s", up); dpush(v); dpush(" Directory of C:\\DEMOS\\TRACK01"); dpush("");
        dpush("TRACK01  EXE      <16K  12-04-26"); dpush("        1 file(s)"); dpush("");
      }
      else if (!strcmp(t, "ver")) { char v[96]; snprintf(v, sizeof v, "%s DOS 1.0", GROUP[0] ? GROUP : "demo"); dpush(""); dpush(v); dpush(""); }
      else if (!strcmp(t, "help")) { dpush("TRACK01  run it again"); dpush("DIR      list files"); dpush("CLS      clear the screen"); dpush("VER      version"); dpush("EXIT     quit"); }
      else if (*t) dpush("Bad command or file name");
    } else if (e.ch >= 32 && e.ch < 127 && len < 60) { cmd[len] = e.ch; cmd[len + 1] = 0; }
    dos_draw();
  }
}

int demo_run(void) {
#ifdef T1TEST
  t1_log0 = plat_now();
#endif
  tm_init(); snprintf(TITLE, sizeof TITLE, GROUP[0] ? "%s - Track 01" : "Track 01", GROUP);
  for (;;) {
    esc = 0;
    int o = setup(), ended = 0;
    if (quitting) break;
    if (o) {
      if (have_buf || compose()) {
        intro();
        if (quitting) break;
        if (!esc) { do ended = piece(); while (ended && opts.loop == 0 && !quitting); }
        if (quitting) break;
        if (!esc || ended) credits();
        if (quitting) break;
      }
      if (quitting) break;
    }
    if (dos() || quitting) break;
  }
  LOG("exit");
  return 0;
}

/** The end ANSI, printed to the terminal after the window is gone. */
void demo_end_ansi(void) { static char out[80 * 41 * 40]; int rows = art_credits(GROUP); int n = art_ansi(art_cells, rows, out); fwrite(out, 1, n, stdout); fflush(stdout); }

#ifdef T1CAP
// ---------- headless captures for checking (--frame, --text, --notes, --audio) ----------
/** One orb frame at take time `sec`, as the page's #frames mode draws it. */
void demo_frame(double sec, int aa, uint8_t *rgb) {
  sim_reset(); raster_reset(); sim_items(); raster_tick(2);
  advance((int)floor(sec * 60 + 0.5));
  OrbFrame f; orb_frame(&f, 1); f.aa = aa;
  if (getenv("T1DEBUG")) fprintf(stderr, "voices %.3f %.3f %.3f %.3f ribY %.3f %.3f %.3f %.3f ribK %.2f %.2f %.2f %.2f beat %.3f\n", f.voices[0], f.voices[1], f.voices[2], f.voices[3], f.ribY[0], f.ribY[1], f.ribY[2], f.ribY[3], f.ribK[0], f.ribK[1], f.ribK[2], f.ribK[3], f.beat);
  if (getenv("T1V")) { float v[4] = {0, 0, 0, 1}; sscanf(getenv("T1V"), "%f,%f,%f,%f", v, v + 1, v + 2, v + 3); memcpy(f.voices, v, 16); }
  plat_capture_orb(orb_img, fl_img, &f, rgb);
}
void demo_capture_text(const char *name, uint32_t *out) {
  tm_init(); snprintf(TITLE, sizeof TITLE, GROUP[0] ? "%s - Track 01" : "Track 01", GROUP);
  int off = 0, cx = -1, cy = 0;
  if (!strcmp(name, "setup")) setup_draw(0);
  else if (!strcmp(name, "intro")) { art_intro(GROUP); art_draw(25); }
  else if (!strncmp(name, "credits", 7)) { int rows = art_credits(GROUP); art_draw(rows); if (!strcmp(name, "credits")) off = rows * 16 - 400; }
  else if (!strcmp(name, "dos")) { dos_reset(); dos_draw(); cx = curx; cy = cury; }
  tm_view(out, off, cx, cy, 1);
}
/** The note log as JSON, the take's own format (checknotes.ts). */
void demo_capture_notes(const char *path) {
  FILE *f = fopen(path, "w"); sim_reset(); for (int i = 0; i < TICKS; i++) sim_tick(); sim_finish();
  fputc('[', f);
  for (int i = 0; i < nnotes; i++) { fprintf(f, "%s[", i ? "," : ""); for (int j = 0; j < notes[i].len; j++) fprintf(f, "%s%.17g", j ? "," : "", notes[i].v[j]); fputc(']', f); }
  fputs("]\n", f); fclose(f);
}
/** The audio exactly as compose() renders it (sim, then synth_start/synth_step/synth_finish): L then R as float32 (cmpaudio.ts). */
void demo_capture_audio(const char *path) {
  sim_reset(); for (int i = 0; i < TICKS; i++) sim_tick(); sim_finish();
  L = calloc(4800000, 4); R = calloc(4800000, 4);
  synth_start(&job, notes, nnotes, S.depth, L, R); while (!synth_step(&job, 40)) {}
  synth_finish(L, R);
  FILE *f = fopen(path, "wb"); int n = TICKS * SR / 60; fwrite(L, 4, n, f); fwrite(R, 4, n, f); fclose(f);
}
#endif
