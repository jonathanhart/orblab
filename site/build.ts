// bun site/build.ts: copies the release page (demo/dist/track01.html, built by `bun demo/build.ts`) to site/public/index.html.
// Deploy with `bunx wrangler deploy` from site/.
const root = import.meta.dir + "/..", page = Bun.file(`${root}/demo/dist/track01.html`);
if (!(await page.exists())) throw new Error("no demo/dist/track01.html: run `bun demo/build.ts` first");
// The share tags live only on the site copy, never in the 16K release.
const og = `<meta name=description content="watch from your ears, listen from your eyes"><meta property=og:title content="synja · Track 01"><meta property=og:description content="watch from your ears, listen from your eyes. A 16K intro: the music and the picture come from one set of equations."><meta property=og:url content="https://synja.com/"><meta property=og:type content=website><meta property=og:image content="https://synja.com/og.jpg"><meta property=og:image:width content=1200><meta property=og:image:height content=630><meta name=twitter:card content=summary_large_image><meta name=twitter:image content="https://synja.com/og.jpg">`;
const html = await page.text();
if (!html.includes("</title>")) throw new Error("no </title> to put the share tags after");
await Bun.write(`${import.meta.dir}/public/index.html`, html.replace("</title>", "</title>" + og));
await Bun.write(`${import.meta.dir}/public/og.jpg`, Bun.file(`${import.meta.dir}/static/og.jpg`));
await Bun.write(`${import.meta.dir}/public/404.html`, `<meta charset=utf-8><title>synja</title><body style="background:#000;color:#aaa;font:16px monospace;padding:2em">Bad command or file name<br><br><a href="/" style="color:#5ff">C:\\&gt; TRACK01</a>`);
console.log(`site/public/index.html ${page.size} bytes`);
