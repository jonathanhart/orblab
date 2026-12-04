#include <string.h>
#include "tm.h"
#include "data.h"

uint32_t tm_buf[TMW * TMMAXH]; int tm_h;
static int gidx[128];

void tm_init(void) { memset(gidx, -1, sizeof gidx); for (int i = 0; FONT_CH[i]; i++) gidx[(int)FONT_CH[i]] = i; }
static uint32_t pal(int i) {
  int m4 = (i & 4 ? 170 : 0) + (i & 8 ? 85 : 0), m2 = (i & 2 ? 170 : 0) + (i & 8 ? 85 : 0), m1 = (i & 1 ? 170 : 0) + (i & 8 ? 85 : 0);
  int g = i == 6 ? 85 : m2;
  return (uint32_t)m4 | (uint32_t)g << 8 | (uint32_t)m1 << 16 | 0xFF000000u;
}
void tm_screen(int rows) { tm_h = rows * 16; for (int i = 0; i < TMW * tm_h; i++) tm_buf[i] = pal(0); }
void tm_clear(int bg) { for (int i = 0; i < TMW * tm_h; i++) tm_buf[i] = pal(bg); }

/** One byte per pixel row (8 pixels; the 9th column repeats the 8th for blocks). Returns -1 for a glyph from the font. */
static int block(int ch, int y) {
  switch (ch) {
    case CH_FULL: return 255; case CH_UP: return y < 8 ? 255 : 0; case CH_LO: return y > 7 ? 255 : 0; case CH_LEFT: return 240; case CH_RIGHT: return 15;
    case CH_LT: return y & 1 ? 136 : 34; case CH_MD: return y & 1 ? 170 : 85; case CH_DK: return y & 1 ? 119 : 221;
  }
  return -1;
}
void tm_put(int x, int y, int ch, int fg, int bg) {
  int px = x * 9, py = y * 16; uint32_t B = pal(bg), F = pal(fg);
  int isb = block(ch, 0) >= 0, gi = ch < 128 ? gidx[ch] : -1;
  for (int r = 0; r < 16; r++) {
    int m = 0;
    if (isb) m = block(ch, r); else if (gi >= 0 && r > 1 && r < 15) m = FONT_D[gi][r - 2];
    for (int c = 0; c < 9; c++) {
      int on = c < 8 ? (m >> (7 - c)) & 1 : isb ? m & 1 : 0;
      tm_buf[(py + r) * TMW + px + c] = on ? F : B;
    }
  }
}
void tm_text(int x, int y, const char *s, int fg, int bg) { for (int i = 0; s[i]; i++) tm_put(x + i, y, (unsigned char)s[i], fg, bg); }
void tm_view(uint32_t *out, int off, int cx, int cy, int cursor_on) {
  for (int y = 0; y < 400; y++) memcpy(out + y * TMW, tm_buf + (off + y) * TMW, TMW * 4);
  if (cx >= 0 && cursor_on) for (int y = cy * 16 - off + 14; y < cy * 16 - off + 16; y++) if (y >= 0 && y < 400) for (int x = cx * 9; x < cx * 9 + 9; x++) out[y * TMW + x] = pal(7);
}
