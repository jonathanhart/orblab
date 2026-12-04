// bun demo/tools/ans2png.ts [in.utf8.ans] [out.png]
// Software-renders an ANSI file the way the demo does (VGA 9x16 cells, block characters as exact patterns) to a PNG,
// so the art can be judged without a browser. Needs demo/src/vga.json (see mkfont.ts) and ffmpeg.
const dir = import.meta.dir + "/..", inp = Bun.argv[2] ?? `${dir}/credits.utf8.ans`, out = Bun.argv[3] ?? `${dir}/verify/credits-full.png`;
const font: Record<string, number[]> = await Bun.file(`${dir}/src/vga.json`).json();
const text = await Bun.file(inp).text();
const pal = (i: number) => [0, 1, 2].map(k => { const m = [4, 2, 1][k]; return (i & m ? 170 : 0) + (i & 8 ? 85 : 0); }).map((v, k) => (i === 6 && k === 1 ? 85 : v));
const blk: Record<string, number[]> = {
  "█": Array(16).fill(255), "▀": Array.from({ length: 16 }, (_, y) => y < 8 ? 255 : 0), "▄": Array.from({ length: 16 }, (_, y) => y >= 8 ? 255 : 0),
  "▌": Array(16).fill(0xF0), "▐": Array(16).fill(0x0F),
  "░": Array.from({ length: 16 }, (_, y) => y & 1 ? 0x88 : 0x22), "▒": Array.from({ length: 16 }, (_, y) => y & 1 ? 0xAA : 0x55), "▓": Array.from({ length: 16 }, (_, y) => y & 1 ? 0x77 : 0xDD),
};
const cells: [string, number, number][] = []; let fg = 7, bg = 0, bold = 0, r = 0, c = 0;
for (let i = 0; i < text.length; i++) {
  const ch = text[i];
  if (ch === "\x1b") { const j = text.indexOf("m", i); for (const p of text.slice(i + 2, j).split(";")) { const n = +p; if (!n) fg = 7, bg = 0, bold = 0; else if (n === 1) bold = 1; else if (n < 38) fg = n - 30; else bg = n - 40; } i = j; }
  else if (ch === "\n") { c = 0; r++; }
  else if (ch !== "\r") cells[r * 80 + c++] = [ch, fg | bold * 8, bg];
}
const rows = r, px = new Uint8Array(720 * rows * 16 * 3);
cells.forEach(([ch, f, b], i) => {
  const cx = (i % 80) * 9, cy = Math.floor(i / 80) * 16, g = blk[ch] ?? font[ch] ?? Array(16).fill(0), dup = ch in blk;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 9; x++) {
    const on = x < 8 ? g[y] >> (7 - x) & 1 : dup ? g[y] & 1 : 0, col = pal(on ? f : b), o = ((cy + y) * 720 + cx + x) * 3;
    px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2];
  }
});
await Bun.write(out + ".rgb", px);
Bun.spawnSync(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `720x${rows * 16}`, "-i", out + ".rgb", "-vf", "scale=iw*2:ih*2:flags=neighbor", out]);
Bun.spawnSync(["rm", out + ".rgb"]);
console.log(`${out}: ${rows} rows`);
