// bun demo/tools/mkans.ts
// Writes the title card and the credits as real ANSI files: 80 columns, 16-colour VGA, CP437 block characters, SGR codes,
// a SAUCE record. The art itself is drawn by src/art.ts (the demo draws the same cells at runtime; nothing here is shipped
// in the demo). The launcher prints credits.utf8.ans to the terminal when the demo quits.
//   credits.ans / credits.utf8.ans   CP437 bytes for an ANSI viewer; UTF-8 so `cat` works in a modern terminal
//   intro.ans / intro.utf8.ans       the title card
// The release's group name is not in the tracked files: put it in demo/group.txt (gitignored). With it, the files go to
// demo/dist/ with the "<group> presents" / "a <group> production" lines and the SAUCE group field; without it, to demo/.
import { credits, intro, type Cell } from "../src/art";
const dir = import.meta.dir + "/..", W = 80;
const GROUP = (await Bun.file(`${dir}/group.txt`).text().catch(() => "")).trim();
const outDir = GROUP ? `${dir}/dist` : dir;
await Bun.$`mkdir -p ${outDir}`;

const CP437: Record<string, number> = { "█": 0xDB, "▀": 0xDF, "▄": 0xDC, "▌": 0xDD, "▐": 0xDE, "░": 0xB0, "▒": 0xB1, "▓": 0xB2 };
const sgr = (c: Cell) => `\x1b[0;${c[1] > 7 ? "1;" : ""}${30 + (c[1] & 7)};${40 + c[2]}m`;
const build = (cells: Cell[], enc: (c: string) => number[]) => {
  const out: number[] = [], put = (s: string) => out.push(...[...s].flatMap(enc));
  for (let y = 0; y < cells.length / W; y++) {
    let cur = "";
    for (const c of cells.slice(y * W, y * W + W)) { const s = sgr(c); if (s != cur) { put(s); cur = s; } put(c[0]); }
    put("\x1b[0m\r\n");
  }
  return out;
};
const ascii = (c: string) => { const n = c.charCodeAt(0); if (n < 128) return [n]; if (c in CP437) return [CP437[c]]; throw new Error("no CP437 for " + c); };
async function write(name: string, cells: Cell[], title: string) {
  const bytes = build(cells, ascii);
  // SAUCE 00: the metadata record every ACiD pack carried, after a Ctrl-Z.
  const sauce = new Uint8Array(128), dv = new DataView(sauce.buffer), pad = (o: number, s: string, n: number) => { for (let i = 0; i < n; i++) sauce[o + i] = i < s.length ? s.charCodeAt(i) : 32; };
  pad(0, "SAUCE", 5); pad(5, "00", 2); pad(7, title, 35); pad(42, "Jonathan Hart", 20); pad(62, GROUP, 20); pad(82, "20261204", 8);
  dv.setUint32(90, bytes.length, true); sauce[94] = 1; sauce[95] = 1; dv.setUint16(96, W, true); dv.setUint16(98, cells.length / W, true);
  await Bun.write(`${outDir}/${name}.ans`, new Uint8Array([...bytes, 0x1a, ...sauce]));
  await Bun.write(`${outDir}/${name}.utf8.ans`, new Uint8Array(build(cells, c => [...new TextEncoder().encode(c)])));
  console.log(`${outDir.replace(dir, "demo")}/${name}.ans: ${cells.length / W} rows x ${W}, ${bytes.length} bytes + SAUCE`);
}
await write("credits", credits(GROUP), "BLASPHEMY credits");
await write("intro", intro(GROUP), "Track 01");
