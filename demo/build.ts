// bun demo/build.ts [--debug] [--pack]
// Writes demo/dist/track01.html: one self-contained file, no network requests.
// --debug also writes track01.debug.html (adds the #check / #frames / #perf modes, see demo/verify.ts).
// --pack also tries Roadroller (bunx) and writes track01.packed.html. The build fails if gzip is over the limit.
import { brotliCompressSync, gzipSync } from "node:zlib";
import { mkdir } from "node:fs/promises";

const dir = import.meta.dir, LIMIT = 16384; // hard limit: gzip of the dist HTML (the launcher script lives outside it)

// The release's group name lives in demo/group.txt (gitignored), never in a tracked file.
const GROUP = (await Bun.file(`${dir}/group.txt`).text().catch(() => "")).trim();
Bun.spawnSync(["bun", `${dir}/tools/mkans.ts`]); // (re)writes the ANSI files, to dist/ when there is a group name
const ansDir = GROUP ? `${dir}/dist` : dir;

/** ANSI -> the compact stream the page reads: every character is one cell, and "\x01" + fg (hex) + bg (digit) starts a colour run. */
function compact(src: string) {
  let fg = 7, bg = 0, bold = 0, out = "", cur = "";
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch == "\x1b") { const j = src.indexOf("m", i); for (const p of src.slice(i + 2, j).split(";")) { const n = +p; if (!n) fg = 7, bg = 0, bold = 0; else if (n == 1) bold = 1; else if (n < 38) fg = n - 30; else bg = n - 40; } i = j; }
    else if (ch != "\r" && ch != "\n") { const c = "\x01" + (fg | bold * 8).toString(16) + bg; if (c != cur) out += cur = c; out += ch; }
  }
  return out;
}

/** GLSL: drop comments, collapse whitespace, trim number spellings (0.5 -> .5, 1.0 -> 1.). */
const glsl = (src: string) => src
  .replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "")
  .replace(/\s+/g, " ")
  .replace(/ ?([{}()\[\];,=<>?:*\/&|!]) ?/g, "$1")
  .replace(/ ?([+-]) ?/g, (m, op, i, s) => (s[i - 1] === op || s[i + m.length] === op || /[a-z_\d.]e$/i.test(s.slice(0, i))) ? m : op)
  .replace(/(\d)\.0(?!\d)/g, "$1.")
  .replace(/(^|[^\w.])0\.(\d)/g, "$1.$2")
  .trim();

async function bundle(debug: boolean) {
  const r = await Bun.build({
    entrypoints: [`${dir}/src/main.ts`], minify: true, target: "browser", format: "iife",
    define: { DEBUG: String(debug) },
    plugins: [{ name: "demo", setup(b) {
      b.onLoad({ filter: /\.glsl$/ }, async a => ({ contents: glsl(await Bun.file(a.path).text()), loader: "text" }));
      for (const [ns, load] of Object.entries({
        group: async () => JSON.stringify(GROUP),
        ans: async (n: string) => JSON.stringify(compact(await Bun.file(`${ansDir}/${n}.utf8.ans`).text())),
        font: async () => JSON.stringify(await font()),
      })) {
        b.onResolve({ filter: new RegExp(`^${ns}:`) }, a => ({ path: a.path.slice(ns.length + 1), namespace: ns }));
        b.onLoad({ filter: /.*/, namespace: ns }, async a => ({ contents: `export default ${await load(a.path)}`, loader: "js" }));
      }
    } }],
  });
  if (!r.success) throw new Error(r.logs.join("\n"));
  return (await r.outputs[0].text()).replace(/;\s*$/, "").replace(/<\/script/gi, "<\\/script");
}

/** Only the glyphs the page can print (every character in the sources and the art), packed as base64: 16 row bytes each. */
async function font() {
  const vga: Record<string, number[]> = await Bun.file(`${dir}/src/vga.json`).json();
  let used = GROUP + (await Array.fromAsync(new Bun.Glob("src/*.ts").scan({ cwd: dir }), async p => Bun.file(`${dir}/${p}`).text())).join("");
  for (const n of ["credits", "intro"]) used += await Bun.file(`${ansDir}/${n}.utf8.ans`).text();
  const cs = [...new Set(used)].filter(c => c in vga).sort().join("");
  return { c: cs, d: Buffer.from([...cs].flatMap(c => vga[c])).toString("base64") };
}

const page = (js: string) =>
  `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Orb Lab - Track 01</title>` +
  `<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}` +
  `canvas{position:fixed;inset:0;margin:auto;width:min(100vw,100vh);height:min(100vw,100vh)}` +
  `#k{width:min(100vw,133.33vh);height:min(75vw,100vh);image-rendering:pixelated}</style>` +
  `<canvas id=c width=480 height=480 hidden></canvas><canvas id=k width=720 height=400></canvas><script>${js}</script>`;

const kb = (n: number) => (n / 1024).toFixed(2) + " KB";
function sizes(name: string, html: string) {
  const raw = Buffer.byteLength(html), gz = gzipSync(html, { level: 9 }).length, br = brotliCompressSync(html).length;
  console.log(`${name.padEnd(22)} raw ${String(raw).padStart(6)} (${kb(raw)})   gzip ${String(gz).padStart(6)} (${kb(gz)})   brotli ${String(br).padStart(6)} (${kb(br)})`);
  return gz;
}

await mkdir(`${dir}/dist`, { recursive: true });
const js = await bundle(false), html = page(js);
await Bun.write(`${dir}/dist/track01.html`, html);
const gz = sizes("track01.html", html);
console.log(`  limit ${kb(LIMIT)} gzip: ${gz <= LIMIT ? "ok" : "OVER THE LIMIT"}`);

if (Bun.argv.includes("--debug")) {
  const dbg = page(await bundle(true));
  await Bun.write(`${dir}/dist/track01.debug.html`, dbg);
  sizes("track01.debug.html", dbg);
}

if (Bun.argv.includes("--pack")) {
  // Roadroller: context-mixing packer for the JS; the page then unpacks itself at load.
  const tmp = `${dir}/dist/.packme.js`;
  await Bun.write(tmp, js);
  const p = Bun.spawnSync(["bunx", "roadroller", "-O2", tmp, "-o", `${tmp}.rr`], { stderr: "pipe", stdout: "pipe" });
  if (p.exitCode) console.log("roadroller failed:", p.stderr.toString().slice(-500));
  else {
    const packed = page(await Bun.file(`${tmp}.rr`).text());
    await Bun.write(`${dir}/dist/track01.packed.html`, packed);
    sizes("track01.packed.html", packed);
  }
}

if (gz > LIMIT) { console.error(`FAIL: ${kb(gz)} gzip is over the ${kb(LIMIT)} limit`); process.exit(1); }
