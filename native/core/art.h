// The title card and the credits drawn by code (demo/src/art.ts): 80-column cells.
#ifndef ART_H
#define ART_H
#include <stdint.h>
typedef struct { uint16_t ch; uint8_t fg, bg; } Cell;
extern Cell art_cells[80 * 41];
/** Fill art_cells with the title card (25 rows) or the credits (41 rows); returns the rows. */
int art_intro(const char *group);
int art_credits(const char *group);
extern const char SLOGAN[];
/** The cells as ANSI text (UTF-8, SGR colours, CRLF) into out; returns its length. */
int art_ansi(const Cell *c, int rows, char *out);
#endif
