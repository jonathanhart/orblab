// bun track03/build.ts: dist/track03.html (the piece) and dist/track03.debug.html (with the #frames / #perf / #run hooks for verify.ts).
// First cut: no packing and no size goal yet; that comes once the piece exists.
import { mkdir } from "node:fs/promises";
const dir = import.meta.dir;
async function bundle(debug: boolean) {
  const r = await Bun.build({ entrypoints: [`${dir}/src/main.ts`], minify: true, target: "browser", format: "iife", define: { DEBUG: String(debug) },
    plugins: [{ name: "glsl", setup(b) { b.onLoad({ filter: /\.glsl$/ }, async a => ({ contents: await Bun.file(a.path).text(), loader: "text" })); } }] });
  if (!r.success) throw new Error(r.logs.join("\n"));
  return (await r.outputs[0].text()).replace(/<\/script/gi, "<\\/script");
}
const page = (js: string) => `<meta charset=utf-8><title>z² + c</title><style>body{margin:0;background:#000;overflow:hidden}canvas{position:fixed;inset:0;margin:auto;width:min(100vw,100vh);height:min(100vw,100vh)}</style><canvas id=c width=1080 height=1080></canvas><script>${js}</script>`;
await mkdir(`${dir}/dist`, { recursive: true });
for (const debug of [false, true]) { const html = page(await bundle(debug)); await Bun.write(`${dir}/dist/track03${debug ? ".debug" : ""}.html`, html); console.log(`track03${debug ? ".debug" : ""}.html ${Buffer.byteLength(html)} B`); }
