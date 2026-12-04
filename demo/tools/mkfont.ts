// bun demo/tools/mkfont.ts <path to PerfectDOSVGA437.ttf> [baseline]
// One-off: rasterises ASCII 32-126 plus box-drawing and a few symbols of Perfect DOS VGA 437 in Chrome (background tab, like verify.ts) and writes demo/src/vga.json ({char: 16 row bytes}).
const [ttf, base = "12"] = Bun.argv.slice(2), dir = import.meta.dir;
let done!: (v: number[][]) => void;
const got = new Promise<number[][]>(r => (done = r));
const server = Bun.serve({ hostname: "127.0.0.1", port: 4323, async fetch(req) {
  const h = { "access-control-allow-origin": "*" }, p = new URL(req.url).pathname;
  if (p === "/font.ttf") return new Response(Bun.file(ttf), { headers: h });
  if (p === "/glyphs") { done(await req.json()); return new Response("ok", { headers: h }); }
  return new Response("", { headers: h });
} });
Bun.spawnSync(["open", "-g", "-a", "Google Chrome", `http://127.0.0.1:4321/demo/tools/fontprobe.html?base=${base}&r=${Date.now()}`]);
const g = await got; server.stop(true);
Bun.spawnSync(["osascript", `${dir}/../../tools/close-render-tabs.applescript`, "demo/tools/fontprobe.html"]);
const chars = [...Array(95)].map((_, i) => String.fromCharCode(32 + i)).concat([..."─│┌┐└┘├┤┬┴┼═║╔╗╚╝╠╣╦╩╬♥►◄↑↓■•←→"]);
await Bun.write(`${dir}/../src/vga.json`, JSON.stringify(Object.fromEntries(chars.map((c, i) => [c, g[i]]))));
for (const ch of ["═", "╔", "♥"]) { console.log(ch); for (const b of g[chars.indexOf(ch)]) console.log(b.toString(2).padStart(8, "0").replace(/0/g, ".").replace(/1/g, "#")); }
