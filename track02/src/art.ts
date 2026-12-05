// The title card and the credits, drawn by code instead of shipped as ANSI files: a block-character frame, shade
// gradients and the big gradient letters from a tiny bitmap font. Returns 80-column cells [char, fg, bg].
// tools/mkans.ts turns the same cells into .ans files.
export type Cell = [string, number, number];
const W = 80;

// 7x12 letters, one row per word: each letter is 12 rows, ' ' separates letters inside a row-major string.
const FONT: Record<string, string> = {
  B: "######. ##...## ##...## ##...## ##...## ######. ######. ##...## ##...## ##...## ##...## ######.",
  L: "##..... ##..... ##..... ##..... ##..... ##..... ##..... ##..... ##..... ##..... ####### #######",
  A: "..###.. .#####. ##...## ##...## ##...## ##...## ####### ####### ##...## ##...## ##...## ##...##",
  S: ".#####. ##...## ##..... ##..... .####.. ..####. .....## .....## .....## ##...## ##...## .#####.",
  P: "######. ##...## ##...## ##...## ##...## ######. ##..... ##..... ##..... ##..... ##..... ##.....",
  H: "##...## ##...## ##...## ##...## ##...## ####### ####### ##...## ##...## ##...## ##...## ##...##",
  E: "####### ##..... ##..... ##..... ##..... ######. ######. ##..... ##..... ##..... ##..... #######",
  M: "##...## ###.### ####### ####### ##.#.## ##.#.## ##...## ##...## ##...## ##...## ##...## ##...##",
  Y: "##...## ##...## .##.##. .##.##. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###..",
  T: "####### ####### ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###..",
  R: "######. ##...## ##...## ##...## ##...## ######. ####... ##.##.. ##..##. ##...## ##...## ##...##",
  C: ".#####. ##...## ##..... ##..... ##..... ##..... ##..... ##..... ##..... ##..... ##...## .#####.",
  K: "##...## ##..##. ##.##.. ####... ###.... ###.... ####... ##.##.. ##..##. ##...## ##...## ##...##",
  I: "####### ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. #######",
  N: "##...## ###..## ####.## ##.#### ##..### ##...## ##...## ##...## ##...## ##...## ##...## ##...##",
  "2": ".#####. ##...## .....## .....## ....##. ...##.. ..##... .##.... ##..... ##..... ##...## #######",
  "0": ".#####. ##...## ##..### ##.#### ##.#.## ####.## ###..## ##...## ##...## ##...## ##...## .#####.",
  "1": "..###.. .####.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ####### #######",
};
const FIRE = [15, 14, 14, 6, 6, 4]; // white-hot at the top, through amber to red: the orb's colours

class Art {
  c: Cell[];
  constructor(public H: number) { this.c = Array.from({ length: W * H }, () => [" ", 7, 0] as Cell); }
  set(x: number, y: number, ch: string, fg: number, bg = 0) { if (x >= 0 && x < W) this.c[y * W + x] = [ch, fg, bg]; }
  str(x: number, y: number, s: string, fg: number, bg = 0) { [...s].forEach((ch, i) => this.set(x + i, y, ch, fg, bg)); }
  mid(y: number, s: string, fg: number, bg = 0) { this.str(Math.round((W - s.length) / 2), y, s, fg, bg); }
  /** Big letters, two pixel rows per cell with the half blocks, a gradient face and a dotted drop shadow. */
  logo(word: string, y0: number) {
    const lit = new Set<number>(), PX = word.length * 8 - 1, x0 = Math.round((W - PX) / 2) - 1;
    [...word].forEach((l, i) => l != " " && FONT[l].split(" ").forEach((r, y) => [...r].forEach((p, x) => p == "#" && lit.add((i * 8 + x) * 99 + y))));
    const at = (x: number, y: number) => lit.has(x * 99 + y), sh = (x: number, y: number) => at(x - 1, y - 1) || at(x - 2, y - 2);
    for (let cy = 0; cy < 7; cy++) for (let x = 0; x < PX + 2; x++) {
      const t = at(x, cy * 2), b = at(x, cy * 2 + 1), col = FIRE[Math.min(cy, 5)];
      this.set(x0 + x, y0 + cy, t && b ? "█" : t ? "▀" : b ? "▄" : sh(x, cy * 2) || sh(x, cy * 2 + 1) ? "▒" : " ", t || b ? col : 8);
    }
  }
  /** A thick bar of blocks, lit on the outside and shaded inside, with a gradient in each corner. */
  frame() {
    const H = this.H, B = 1, L = 9;
    for (let x = 0; x < W; x++) { this.set(x, 0, "▄", B); this.set(x, 1, "▀", L); this.set(x, H - 2, "▄", L); this.set(x, H - 1, "▀", B); }
    for (let y = 2; y < H - 2; y++) for (const [x, ch, fg] of [[0, "█", B], [1, "▓", L], [2, "░", B]] as const) { this.set(x, y, ch, fg); this.set(W - 1 - x, y, ch, fg); }
    for (const x of [2, W - 3]) for (const y of [2, H - 3]) for (const [d, ch] of [[1, "▒"], [2, "░"]] as const) {
      const dx = x < 40 ? d : -d, dy = y < 20 ? d : -d;
      this.set(x + dx, y, ch, B); this.set(x, y + dy, ch, B);
    }
  }
  /** The classic glow bar: bright in the middle, fading out. */
  fade(y: number, fg: number, w = 60) { for (let i = 0; i < w; i++) { const d = Math.abs(i - (w - 1) / 2) / (w / 2); this.set(Math.round((W - w) / 2) + i, y, "█▓▒░"[d < 0.35 ? 0 : d < 0.55 ? 1 : d < 0.75 ? 2 : 3], fg); } }
  /** A blue section bar with shaded ends. */
  bar(y: number, label: string) {
    const w = 44, x0 = Math.round((W - w) / 2);
    for (let i = 0; i < w; i++) this.set(x0 + i, y, " ", 15, 1);
    this.mid(y, label, 15, 1);
    for (let i = 0; i < 3; i++) { this.set(x0 - 1 - i, y, "▓▒░"[i], 1); this.set(x0 + w + i, y, "▓▒░"[i], 1); }
  }
}
export const SLOGAN = "watch from your ears, listen from your eyes";

export function credits(group: string): Cell[] {
  const a = new Art(37);
  a.frame();
  a.mid(2, "the primes are a drum pattern made of the zeta zeros", 11);
  a.fade(3, 4);
  a.logo("RIEMANN", 4);
  a.fade(11, 6, 56);
  a.mid(13, "(Bernhard Riemann, 1859)", 11);
  a.bar(15, "The explicit formula");
  a.mid(17, "Bernhard Riemann, 1859", 15); a.mid(18, "Hans von Mangoldt, 1895", 15); a.mid(19, "Carl Ludwig Siegel, 1932 (the Riemann-Siegel formula)", 7);
  a.bar(21, "Sound");
  a.mid(23, "649 zeros of zeta, found at load, summed: a hit is a wave's height", 13);
  a.bar(25, "Picture");
  a.mid(27, "log |zeta(s)| worked out per pixel, flying up Re(s) = 1/2", 11);
  a.mid(33, "All the people who helped inspire me to keep alive.", 14);
  if (group) a.mid(34, `a ${group} production`, 8);
  a.mid(a.H - 1, ` ${SLOGAN} `, 15);
  return a.c;
}

export function intro(group: string): Cell[] {
  const a = new Art(25);
  a.frame();
  if (group) a.mid(4, `${group} presents`, 11);
  a.logo("TRACK 02", 6);
  a.fade(14, 6, 56);
  a.mid(17, "the primes are a drum pattern", 11);
  a.mid(18, "made of the zeta zeros", 11);
  a.mid(21, "press any key", 8);
  return a.c;
}
