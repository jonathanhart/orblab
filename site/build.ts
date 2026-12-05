// bun site/build.ts: copies the release page (demo/dist/track01.html, built by `bun demo/build.ts`) to site/public/index.html.
// Deploy with `bunx wrangler deploy` from site/.
const root = import.meta.dir + "/..", page = Bun.file(`${root}/demo/dist/track01.html`);
if (!(await page.exists())) throw new Error("no demo/dist/track01.html: run `bun demo/build.ts` first");
await Bun.write(`${import.meta.dir}/public/index.html`, page);
await Bun.write(`${import.meta.dir}/public/404.html`, `<meta charset=utf-8><title>synja</title><body style="background:#000;color:#aaa;font:16px monospace;padding:2em">Bad command or file name<br><br><a href="/" style="color:#5ff">C:\\&gt; TRACK01</a>`);
console.log(`site/public/index.html ${page.size} bytes`);
