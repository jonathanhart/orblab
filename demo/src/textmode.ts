// VGA text mode on a canvas: 9x16 cells, the 16-colour palette, the IBM font for the glyphs the demo uses,
// and the block characters drawn as exact pixel patterns so they tile with no gaps.
import FONT from "font:vga";

export const k = document.getElementById("k") as HTMLCanvasElement;
const kx = k.getContext("2d")!, buf = document.createElement("canvas"), bx = buf.getContext("2d")!;
export const COLS = 80;

const bytes = atob(FONT.d), GL: Record<string, number[]> = {};
[...FONT.c].forEach((c, i) => GL[c] = Array.from({ length: 16 }, (_, y) => bytes.charCodeAt(i * 16 + y)));
// The block and shade characters, one byte per pixel row (8 pixels, then the 9th column repeats the 8th).
const BLOCK: Record<string, (y: number) => number> = {
  "█": () => 255, "▀": y => y < 8 ? 255 : 0, "▄": y => y > 7 ? 255 : 0, "▌": () => 240, "▐": () => 15,
  "░": y => y & 1 ? 136 : 34, "▒": y => y & 1 ? 170 : 85, "▓": y => y & 1 ? 119 : 221,
};
const DUP = "└┴┬├─┼╚╔╩╦╠═╬┘┌"; // line graphics in the C0-DF range get the 9th column too

/** VGA palette: 0-7 dark, 8-15 bright; brown is the one dark yellow with half its green. */
const pal = (i: number) => { const v = (m: number) => (i & m ? 170 : 0) + (i & 8 ? 85 : 0); return `rgb(${v(4)},${i == 6 ? 85 : v(2)},${v(1)})`; };

/** A new blank screen `rows` tall. */
export function screen(rows: number) { buf.width = 720; buf.height = rows * 16; bx.fillStyle = "#000"; bx.fillRect(0, 0, 720, rows * 16); }

export function put(x: number, y: number, ch: string, fg: number, bg: number) {
  const px = x * 9, py = y * 16, b = BLOCK[ch], g = GL[ch];
  bx.fillStyle = pal(bg); bx.fillRect(px, py, 9, 16);
  if (!b && !g) return;
  bx.fillStyle = pal(fg);
  const dup = b || DUP.includes(ch);
  for (let r = 0; r < 16; r++) {
    const m = b ? b(r) : g[r], bit = (c: number) => c < 8 ? m >> 7 - c & 1 : dup ? m & 1 : 0;
    for (let c = 0; c < 9; c++) if (bit(c)) { let e = c; while (e < 9 && bit(e)) e++; bx.fillRect(px + c, py + r, e - c, 1); c = e; }
  }
}
export const text = (x: number, y: number, s: string, fg: number, bg = 0) => [...s].forEach((c, i) => put(x + i, y, c, fg, bg));
export const clear = (bg = 0) => { bx.fillStyle = pal(bg); bx.fillRect(0, 0, 720, buf.height); };

/** Show rows from `off` (in pixels) and, if given, a blinking underscore cursor at cell (cx, cy). */
export function view(off = 0, cur?: [number, number]) {
  kx.drawImage(buf, 0, off, 720, 400, 0, 0, 720, 400);
  if (cur && (Date.now() / 265 & 1)) { kx.fillStyle = pal(7); kx.fillRect(cur[0] * 9, cur[1] * 16 - off + 14, 9, 2); }
}

/** The art as cells. build.ts boils an ANSI file down to a stream where every character is one cell and
 *  "\x01" + fg (hex digit, bold folded in) + bg (digit) starts a colour run. */
export function ansi(src: string) {
  const cells: [string, number, number][] = [];
  let fg = 7, bg = 0;
  for (let i = 0; i < src.length; i++) src[i] == "\x01" ? (fg = parseInt(src[i + 1], 16), bg = +src[i + 2], i += 2) : cells.push([src[i], fg, bg]);
  return cells;
}
