// bun demo/tools/mkans.ts
// Authors the two text-mode screens as real ANSI files: 80 columns, 16-colour VGA, CP437 block characters, SGR codes, a SAUCE record.
//   credits.ans / credits.utf8.ans   the BBS-style credits (CP437 bytes for a viewer; UTF-8 so `cat` works in a modern terminal)
//   intro.ans / intro.utf8.ans       the title card
// The words come from demo/CREDITS.md, verbatim. The demo draws the .utf8.ans files itself (src/show.ts).
// The release's group name is not in the tracked files: put it in demo/group.txt (gitignored). With it, the files are
// written to demo/dist/ with "<group> presents" / "a <group> production" lines and the SAUCE group field; without it
// they are written to demo/ with those spots left blank.
const dir = import.meta.dir + "/..", W = 80;
const GROUP = (await Bun.file(`${dir}/group.txt`).text().catch(() => "")).trim();
const outDir = GROUP ? `${dir}/dist` : dir;
await Bun.$`mkdir -p ${outDir}`;
type Cell = { ch: string; fg: number; bg: number };

class Art {
  rows: Cell[][] = [];
  constructor(public H: number) { for (let y = 0; y < H; y++) this.row(y); }
  row = (y: number) => this.rows[y] ??= Array.from({ length: W }, () => ({ ch: " ", fg: 7, bg: 0 }));
  set = (x: number, y: number, ch: string, fg: number, bg = 0) => { if (x >= 0 && x < W) Object.assign(this.row(y)[x], { ch, fg, bg }); };
  str = (x: number, y: number, s: string, fg: number, bg = 0) => [...s].forEach((c, i) => this.set(x + i, y, c, fg, bg));
  centre = (y: number, s: string, fg: number, bg = 0) => this.str(Math.round((W - s.length) / 2), y, s, fg, bg);
}

// ---------- the logo: 7x12 pixel letters, two pixel rows per cell with the half blocks ----------
const GLYPH: Record<string, string> = {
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
  "0": ".#####. ##...## ##..### ##.#### ##.#.## ####.## ###..## ##...## ##...## ##...## ##...## .#####.",
  "1": "..###.. .####.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ..###.. ####### #######",
  " ": "....... ....... ....... ....... ....... ....... ....... ....... ....... ....... ....... .......",
};
const FIRE = [15, 14, 14, 6, 6, 4]; // white-hot at the top, down through amber to red: the orb's colours
/** Big letters with a gradient face and a dotted drop shadow. */
function logo(a: Art, word: string, y0: number) {
  const LW = 7, GAP = 1, PX = word.length * (LW + GAP) - GAP, lit = new Set<string>();
  [...word].forEach((l, i) => GLYPH[l].split(" ").forEach((r, y) => [...r].forEach((c, x) => c === "#" && lit.add(`${i * (LW + GAP) + x},${y}`))));
  const at = (x: number, y: number) => lit.has(`${x},${y}`), sh = (x: number, y: number) => at(x - 1, y - 1) || at(x - 2, y - 2);
  const x0 = Math.round((W - PX) / 2) - 1;
  for (let cy = 0; cy <= 6; cy++) for (let x = 0; x < PX + 2; x++) {
    const top = at(x, cy * 2), bot = at(x, cy * 2 + 1), s = sh(x, cy * 2) || sh(x, cy * 2 + 1), col = FIRE[Math.min(cy, 5)];
    if (top && bot) a.set(x0 + x, y0 + cy, "█", col);
    else if (top) a.set(x0 + x, y0 + cy, "▀", col);
    else if (bot) a.set(x0 + x, y0 + cy, "▄", col);
    else if (s) a.set(x0 + x, y0 + cy, "▒", 8);
  }
}
/** The frame: a thick bar of blocks, lit on the outside, shaded inside, with a gradient in each corner. */
function frame(a: Art, B = 1, B2 = 9) {
  const H = a.H, { set } = a;
  for (let x = 0; x < W; x++) { set(x, 0, "▄", B); set(x, 1, "▀", B2); set(x, H - 2, "▄", B2); set(x, H - 1, "▀", B); }
  for (let y = 2; y < H - 2; y++) { set(0, y, "█", B); set(1, y, "▓", B2); set(2, y, "░", B); set(W - 1, y, "█", B); set(W - 2, y, "▓", B2); set(W - 3, y, "░", B); }
  for (const [x, dx] of [[2, 1], [W - 3, -1]] as const) for (const [y, dy] of [[2, 1], [H - 3, -1]] as const) { set(x + dx, y, "▒", B); set(x + dx * 2, y, "░", B); set(x, y + dy, "▒", B); set(x, y + dy * 2, "░", B); }
}
/** A horizontal fade, bright in the middle: the classic glow bar. */
function fade(a: Art, y: number, fg: number, w = 60) { for (let i = 0; i < w; i++) { const d = Math.abs(i - (w - 1) / 2) / (w / 2); a.set(Math.round((W - w) / 2) + i, y, d < 0.35 ? "█" : d < 0.55 ? "▓" : d < 0.75 ? "▒" : "░", fg); } }
function bar(a: Art, y: number, label: string) {
  const w = 44, x0 = Math.round((W - w) / 2);
  for (let i = 0; i < w; i++) a.set(x0 + i, y, " ", 15, 1);
  a.centre(y, label, 15, 1);
  for (let i = 1; i <= 3; i++) { a.set(x0 - i, y, "▓▒░"[i - 1], 1); a.set(x0 + w - 1 + i, y, "▓▒░"[i - 1], 1); }
}
const SLOGAN = "watch from your ears, listen from your eyes";

// ---------- the credits ----------
const c = new Art(41);
frame(c);
c.centre(2, "inspired first and foremost by", 11);
fade(c, 3, 4);
logo(c, "BLASPHEMY", 4);
fade(c, 11, 6, 56);
c.centre(13, "(Moral Hard Candy demo)", 11);
bar(c, 15, "First and foremost");
c.centre(17, "Stefan Mylleager", 15);
c.centre(18, "Kaspar Daugaard", 15);
c.centre(19, "and others I couldn't hunt down", 7);
bar(c, 21, "Muse");
c.centre(23, "Amanda, for being my muse", 13);
bar(c, 25, "Props");
c.centre(27, "Dennis Prevost      Judson White      James Christopher", 11);
bar(c, 29, "Also");
["Adam Lindsay", "Daniel Caves", "Trev Stadelman", "Sarah Marathe", "Tima Marathe", "Raj Marathe", "MARK BREWSTER", "Nima Nejad", "Jared F", "Raynelle"]
  .forEach((n, i) => c.str(i < 5 ? 17 : 45, 31 + (i % 5), n, 3));
c.centre(37, "All the people who helped inspire me to keep alive.", 14);
if (GROUP) c.centre(38, `a ${GROUP} production`, 8);
c.centre(c.H - 1, ` ${SLOGAN} `, 15, 0);

// ---------- the intro card (80x25) ----------
const n = new Art(25);
frame(n);
if (GROUP) n.centre(4, `${GROUP} presents`, 11); // only here, never next to the BLASPHEMY logo
logo(n, "TRACK 01", 6);
fade(n, 14, 6, 56);
n.centre(16, "by Jonathan Hart", 15);
n.centre(19, SLOGAN, 14);
n.centre(21, "press any key", 8);

// ---------- out ----------
const CP437: Record<string, number> = { "█": 0xDB, "▀": 0xDF, "▄": 0xDC, "▌": 0xDD, "▐": 0xDE, "░": 0xB0, "▒": 0xB1, "▓": 0xB2 };
const sgr = (c: Cell) => `\x1b[0;${c.fg > 7 ? "1;" : ""}${30 + (c.fg & 7)};${40 + c.bg}m`;
const build = (art: Art, enc: (c: string) => number[]) => {
  const out: number[] = [], put = (s: string) => out.push(...[...s].flatMap(c => enc(c)));
  for (const r of art.rows) {
    let cur = "";
    for (const c of r) { const s = sgr(c); if (s !== cur) { put(s); cur = s; } put(c.ch); }
    put("\x1b[0m\r\n");
  }
  return out;
};
const ascii = (c: string) => { const n = c.charCodeAt(0); if (n < 128) return [n]; if (c in CP437) return [CP437[c]]; throw new Error("no CP437 for " + c); };
async function write(name: string, art: Art, title: string) {
  const bytes = build(art, ascii);
  // SAUCE 00: the metadata record every ACiD pack carried, after a Ctrl-Z.
  const sauce = new Uint8Array(128), dv = new DataView(sauce.buffer), pad = (o: number, s: string, n: number) => { for (let i = 0; i < n; i++) sauce[o + i] = i < s.length ? s.charCodeAt(i) : 32; };
  pad(0, "SAUCE", 5); pad(5, "00", 2); pad(7, title, 35); pad(42, "Jonathan Hart", 20); pad(62, GROUP, 20); pad(82, "20261204", 8);
  dv.setUint32(90, bytes.length, true); sauce[94] = 1; sauce[95] = 1; dv.setUint16(96, W, true); dv.setUint16(98, art.rows.length, true);
  await Bun.write(`${outDir}/${name}.ans`, new Uint8Array([...bytes, 0x1a, ...sauce]));
  await Bun.write(`${outDir}/${name}.utf8.ans`, new Uint8Array(build(art, c => [...new TextEncoder().encode(c)])));
  console.log(`${outDir.replace(dir, "demo")}/${name}.ans: ${art.rows.length} rows x ${W}, ${bytes.length} bytes + SAUCE`);
}
await write("credits", c, "BLASPHEMY credits");
await write("intro", n, "Track 01");
