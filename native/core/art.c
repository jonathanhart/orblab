#include <math.h>
#include <string.h>
#include <stdio.h>
#include "art.h"
#include "tm.h"

#define W 80
Cell art_cells[W * 41]; static int H;
const char SLOGAN[] = "watch from your ears, listen from your eyes";

// 7x12 letters, rows separated by spaces, '#' lit.
static const char *FONTS[][2] = {
  {"B", "######. ##...## ##...## ##...## ##...## ######. ######. ##...## ##...## ##...## ##...## ######."},
  {"L", "##..... ##..... ##..... ##..... ##..... ##..... ##..... ##..... ##..... ##..... ####### #######"},
  {"A", "..###.. .#####. ##...## ##...## ##...## ##...## ####### ####### ##...## ##...## ##...## ##...##"},
  {"S", ".#####. ##...## ##..... ##..... .####.. ..####. .....## .....## .....## ##...## ##...## .#####."},
  {"P", "######. ##...## ##...## ##...## ##...## ######. ##..... ##..... ##..... ##..... ##..... ##....."},
  {"H", "##...## ##...## ##...## ##...## ##...## ####### ####### ##...## ##...## ##...## ##...## ##...##"},
  {"E", "####### ##..... ##..... ##..... ##..... ######. ######. ##..... ##..... ##..... ##..... #######"},
  {"M", "##...## ###.### ####### ####### ##.#.## ##.#.## ##...## ##...## ##...## ##...## ##...## ##...##"},
  {"Y", "##...## ##...## .##.##. .##.##. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.."},
  {"T", "####### ####### ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.."},
  {"R", "######. ##...## ##...## ##...## ##...## ######. ####... ##.##.. ##..##. ##...## ##...## ##...##"},
  {"C", ".#####. ##...## ##..... ##..... ##..... ##..... ##..... ##..... ##..... ##..... ##...## .#####."},
  {"K", "##...## ##..##. ##.##.. ####... ###.... ###.... ####... ##.##.. ##..##. ##...## ##...## ##...##"},
  {"0", ".#####. ##...## ##..### ##.#### ##.#.## ####.## ###..## ##...## ##...## ##...## ##...## .#####."},
  {"1", "..###.. .####.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ####### #######"},
};
static const int FIRE[6] = {15, 14, 14, 6, 6, 4};

static int rnd(double v) { return (int)floor(v + 0.5); }
static void set(int x, int y, int ch, int fg, int bg) { if (x >= 0 && x < W && y >= 0 && y < H) { Cell *c = &art_cells[y * W + x]; c->ch = ch; c->fg = fg; c->bg = bg; } }
static void str(int x, int y, const char *s, int fg, int bg) { for (int i = 0; s[i]; i++) set(x + i, y, (unsigned char)s[i], fg, bg); }
static void mid(int y, const char *s, int fg, int bg) { str(rnd((W - (int)strlen(s)) / 2.0), y, s, fg, bg); }
static void begin(int h) { H = h; for (int i = 0; i < W * h; i++) { art_cells[i].ch = ' '; art_cells[i].fg = 7; art_cells[i].bg = 0; } }

static void logo(const char *word, int y0) {
  static unsigned char lit[100][12]; memset(lit, 0, sizeof lit);
  int n = strlen(word), PX = n * 8 - 1, x0 = rnd((W - PX) / 2.0) - 1;
  for (int i = 0; i < n; i++) if (word[i] != ' ') {
    const char *g = 0; for (unsigned f = 0; f < sizeof FONTS / sizeof *FONTS; f++) if (FONTS[f][0][0] == word[i]) g = FONTS[f][1];
    int y = 0, x = 0; for (; *g; g++) { if (*g == ' ') { y++; x = 0; } else { if (*g == '#') lit[i * 8 + x][y] = 1; x++; } }
  }
#define AT(x, y) ((x) >= 0 && (y) >= 0 && lit[x][y])
#define SH(x, y) (AT((x) - 1, (y) - 1) || AT((x) - 2, (y) - 2))
  for (int cy = 0; cy < 7; cy++) for (int x = 0; x < PX + 2; x++) {
    int t = AT(x, cy * 2), b = AT(x, cy * 2 + 1), col = FIRE[cy < 5 ? cy : 5];
    set(x0 + x, y0 + cy, t && b ? CH_FULL : t ? CH_UP : b ? CH_LO : (SH(x, cy * 2) || SH(x, cy * 2 + 1)) ? CH_MD : ' ', (t || b) ? col : 8, 0);
  }
}
static void frame(void) {
  int B = 1, L = 9;
  for (int x = 0; x < W; x++) { set(x, 0, CH_LO, B, 0); set(x, 1, CH_UP, L, 0); set(x, H - 2, CH_LO, L, 0); set(x, H - 1, CH_UP, B, 0); }
  for (int y = 2; y < H - 2; y++) for (int k = 0; k < 3; k++) { int ch = k == 0 ? CH_FULL : k == 1 ? CH_DK : CH_LT, fg = k == 1 ? L : B; set(k, y, ch, fg, 0); set(W - 1 - k, y, ch, fg, 0); }
  int xs[2] = {2, W - 3}, ys[2] = {2, H - 3};
  for (int a = 0; a < 2; a++) for (int b = 0; b < 2; b++) for (int d = 1; d <= 2; d++) {
    int x = xs[a], y = ys[b], ch = d == 1 ? CH_MD : CH_LT, dx = x < 40 ? d : -d, dy = y < 20 ? d : -d;
    set(x + dx, y, ch, B, 0); set(x, y + dy, ch, B, 0);
  }
}
static void fade(int y, int fg, int w) {
  static const int cs[4] = {CH_FULL, CH_DK, CH_MD, CH_LT};
  for (int i = 0; i < w; i++) { double d = fabs(i - (w - 1) / 2.0) / (w / 2.0); set(rnd((W - w) / 2.0) + i, y, cs[d < 0.35 ? 0 : d < 0.55 ? 1 : d < 0.75 ? 2 : 3], fg, 0); }
}
static void bar(int y, const char *label) {
  int w = 44, x0 = rnd((W - w) / 2.0);
  for (int i = 0; i < w; i++) set(x0 + i, y, ' ', 15, 1);
  mid(y, label, 15, 1);
  static const int sh[3] = {CH_DK, CH_MD, CH_LT};
  for (int i = 0; i < 3; i++) { set(x0 - 1 - i, y, sh[i], 1, 0); set(x0 + w + i, y, sh[i], 1, 0); }
}

int art_credits(const char *group) {
  char buf[96]; begin(41); frame();
  mid(2, "inspired first and foremost by", 11, 0);
  fade(3, 4, 60);
  logo("BLASPHEMY", 4);
  fade(11, 6, 56);
  mid(13, "(Moral Hard Candy demo)", 11, 0);
  bar(15, "First and foremost");
  mid(17, "Stefan Mylleager", 15, 0); mid(18, "Kaspar Daugaard", 15, 0); mid(19, "and others I couldn't hunt down", 7, 0);
  bar(21, "Muse");
  mid(23, "Amanda, for being my muse", 13, 0);
  bar(25, "Props");
  mid(27, "Dennis Prevost      Judson White      James Christopher", 11, 0);
  bar(29, "Also");
  static const char *names[10] = {"Adam Lindsay", "Daniel Caves", "Trev Stadelman", "Sarah Marathe", "Tima Marathe", "Raj Marathe", "MARK BREWSTER", "Nima Nejad", "Jared F", "Raynelle"};
  for (int i = 0; i < 10; i++) str(i < 5 ? 17 : 45, 31 + i % 5, names[i], 3, 0);
  mid(37, "All the people who helped inspire me to keep alive.", 14, 0);
  if (group[0]) { snprintf(buf, sizeof buf, "a %s production", group); mid(38, buf, 8, 0); }
  snprintf(buf, sizeof buf, " %s ", SLOGAN); mid(H - 1, buf, 15, 0);
  return H;
}
int art_intro(const char *group) {
  char buf[96]; begin(25); frame();
  if (group[0]) { snprintf(buf, sizeof buf, "%s presents", group); mid(4, buf, 11, 0); }
  logo("TRACK 01", 6);
  fade(14, 6, 56);
  mid(16, "by Jonathan Hart", 15, 0);
  mid(19, SLOGAN, 14, 0);
  mid(21, "press any key", 8, 0);
  return H;
}

int art_ansi(const Cell *c, int rows, char *out) {
  char *o = out; char cur[24] = "";
  for (int y = 0; y < rows; y++) {
    cur[0] = 0;
    for (int x = 0; x < W; x++) {
      const Cell *k = &c[y * W + x]; char s[24];
      snprintf(s, sizeof s, "\x1b[0;%s%d;%dm", k->fg > 7 ? "1;" : "", 30 + (k->fg & 7), 40 + k->bg);
      if (strcmp(s, cur)) { o += sprintf(o, "%s", s); strcpy(cur, s); }
      int ch = k->ch;
      if (ch < 128) *o++ = ch; else { *o++ = 0xE0 | (ch >> 12); *o++ = 0x80 | ((ch >> 6) & 63); *o++ = 0x80 | (ch & 63); }
    }
    o += sprintf(o, "\x1b[0m\r\n");
  }
  *o = 0; return o - out;
}
