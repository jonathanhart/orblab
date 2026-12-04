// VGA text mode: 9x16 cells, 16 colours, the IBM font for the glyphs the demo uses, block characters as exact patterns
// (demo/src/textmode.ts). The screen is an RGBA buffer 720 wide.
#ifndef TM_H
#define TM_H
#include <stdint.h>
#define COLS 80
#define TMW 720
#define TMMAXH 656
extern uint32_t tm_buf[TMW * TMMAXH]; extern int tm_h;
void tm_init(void);
void tm_screen(int rows);
void tm_put(int x, int y, int ch, int fg, int bg);
void tm_text(int x, int y, const char *s, int fg, int bg);
void tm_clear(int bg);
/** Rows from pixel offset `off`, 720x400, with an optional blinking cursor (cx < 0: none). */
void tm_view(uint32_t *out, int off, int cx, int cy, int cursor_on);
#define CH_FULL 0x2588
#define CH_UP 0x2580
#define CH_LO 0x2584
#define CH_LEFT 0x258C
#define CH_RIGHT 0x2590
#define CH_LT 0x2591
#define CH_MD 0x2592
#define CH_DK 0x2593
#endif
