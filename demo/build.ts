// bun demo/build.ts [--debug] [--pack]
// Writes demo/dist/track01.html: one self-contained file, no network requests.
// --debug also writes track01.debug.html (adds the #check / #frames / #perf modes, see demo/verify.ts).
// --pack also tries Roadroller (bunx) and writes track01.packed.html. The build fails if gzip is over the limit.
import { brotliCompressSync, gzipSync } from "node:zlib";
import { mkdir } from "node:fs/promises";

const dir = import.meta.dir, LIMIT = 56 * 1024, TARGET = 20 * 1024;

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
    plugins: [{ name: "glsl", setup: b => b.onLoad({ filter: /\.glsl$/ }, async a => ({ contents: glsl(await Bun.file(a.path).text()), loader: "text" })) }],
  });
  if (!r.success) throw new Error(r.logs.join("\n"));
  return (await r.outputs[0].text()).replace(/;\s*$/, "").replace(/<\/script/gi, "<\\/script");
}

const page = (js: string) =>
  `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Orb Lab - Track 01</title>` +
  `<style>html,body{margin:0;height:100%;background:#000;overflow:hidden;color:#ffc478;font:14px monospace;letter-spacing:.2em}` +
  `canvas{position:fixed;inset:0;margin:auto;width:min(100vw,100vh);height:min(100vw,100vh)}` +
  `#m{position:fixed;inset:0;display:grid;place-content:center;gap:1.2em;text-align:center;text-transform:uppercase}#m[hidden]{display:none}b{font-weight:400}small{font-size:11px;letter-spacing:.12em;text-transform:none;opacity:.45}#s{opacity:.7}</style>` +
  `<canvas id=c width=480 height=480></canvas><div id=m><b>orb lab - track 01</b><span id=s>click to play</span><small>watch from your ears, listen from your eyes</small></div><script>${js}</script>`;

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
console.log(`  limit ${kb(LIMIT)} gzip, target ${kb(TARGET)}: ${gz <= TARGET ? "under the target" : gz <= LIMIT ? "UNDER THE LIMIT, over the target" : "OVER THE LIMIT"}`);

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
