// The orb's 2D picture, the canvas parts of the page (demo/src/sim.ts render): the trail buffer, the light threads, the glow dots,
// the note boxes, and the radial blur. Software, 8-bit like the canvases it replaces.
#ifndef RASTER_H
#define RASTER_H
#include <stdint.h>
#include "sim.h"
extern uint8_t orb_img[W * W];      // level 2 result: the orb with its rays, grey (the shader reads .r)
extern uint8_t fl_img[W * W * 4];   // level 2 result: the coloured note boxes, straight RGBA
void raster_reset(void);            // trail buffer black
/** Draw the current sim state. level 1: trail buffer only; level 2: the whole picture (orb_img, fl_img). */
void raster_tick(int level);
#endif
