// bun site/build.ts: builds synja.com into site/public/.
//   /        the home: the HOME track's page (Track 03, Mandelbrot meets Julia, since 2026-12-06), straight in
//   /jukebox/ the jukebox (site/jukebox.html): a DOS/BBS menu of the tracks
//   /01/     Track 01's site page (demo/dist/track01.site.html, from `bun demo/build.ts --site`: the release plus drag and equations)
//   /02/     Track 02's site page (track02/dist/track02.site.html, from `bun track02/build.ts --site`: the release plus drag)
//   /03/     Track 03 (track03/dist/track03.html, from `bun track03/build.ts`)
// Each track page gets the corner menu (site/menu.html) and its share tags; none of that is in the 16K releases.
// Deploy with `bunx wrangler deploy` from site/.
const dir = import.meta.dir, root = dir + "/..";
const TRACKS = [
  // One line per track: number, name, size, length, keywords for the jukebox prompt ("play the zeta one"), its page, and its video if it has one
  // (hosted on R2 at media.synja.com: too big for the site's own files).
  { n: "01", name: "orb lattice", size: "16K", len: "1:30", keys: "orb lattice beads amber hex field rhodes", page: `${root}/demo/dist/track01.site.html`, build: "bun demo/build.ts --site",
    desc: "A 16K intro: the music and the picture come from one set of equations." },
  { n: "02", name: "zeta seeking zero", size: "18K", len: "5:00", keys: "zeta seeking zero zeros riemann hypothesis primes prime critical line math", page: `${root}/track02/dist/track02.site.html`, build: "bun track02/build.ts --site",
    desc: "A 16K intro: the primes are a drum pattern made of the zeta zeros." },
  { n: "03", name: "mandelbrot meets julia", size: "11K", len: "∞", keys: "mandelbrot meets julia juliet romeo z squared plus c mandelbrot julia fractal set sets love lovers kiss tan lei waves threads", page: `${root}/track03/dist/track03.html`, build: "bun track03/build.ts", video: "https://media.synja.com/03/mandelbrot-meets-julia-1080p.mp4", og: "03/og.jpg",
    desc: "Mandelbrot and Julia, one equation, two lovers, diving into each other for ever, drawn only as woven waves." },
];
const slogan = "watch from your ears, listen from your eyes";
const og = (title: string, desc: string, url: string, img = "https://synja.com/og.jpg") =>
  `<meta name=description content="${slogan}"><meta property=og:title content="${title}"><meta property=og:description content="${desc}"><meta property=og:url content="${url}"><meta property=og:type content=website><meta property=og:image content="${img}"><meta property=og:image:width content=1200><meta property=og:image:height content=630><meta name=twitter:card content=summary_large_image><meta name=twitter:image content="${img}">`;

const HOME = "03"; // the track synja.com opens into
const menuSrc = await Bun.file(`${dir}/menu.html`).text();
const menu = (cur: string) => { const v = (TRACKS.find(t => t.n == cur) as { video?: string } | undefined)?.video;
  return menuSrc.replace("<!--TRACKS-->", TRACKS.map(t => `<a href=/${t.n}/${t.n == cur ? " class=on" : ""}>${t.n}  ${t.name}</a>`).join("") + (v ? `<a href="${v}" target=_blank rel=noopener>▶   the video</a>` : "") + `<a href=/jukebox/>..  jukebox</a>`); };

for (const t of TRACKS) {
  const f = Bun.file(t.page);
  if (!(await f.exists())) throw new Error(`no ${t.page}: run \`${t.build}\` first`);
  const html = await f.text();
  if (!html.includes("</title>")) throw new Error(`no </title> in ${t.page}`);
  const v = (t as { video?: string }).video, ogv = v ? `<meta property=og:video content="${v}"><meta property=og:video:type content=video/mp4><meta property=og:video:width content=1080><meta property=og:video:height content=1080>` : "";
  const out = html.replace("</title>", "</title>" + og(`synja · Track ${t.n}`, `${slogan}. ${t.desc}`, `https://synja.com/${t.n}/`, (t as { og?: string }).og ? `https://synja.com/${(t as { og?: string }).og}` : undefined) + ogv) + menu(t.n);
  await Bun.write(`${dir}/public/${t.n}/index.html`, out);
  if (t.n == HOME) { const h = out.replaceAll(`https://synja.com/${t.n}/"`, `https://synja.com/"`); await Bun.write(`${dir}/public/index.html`, h); console.log(`site/public/index.html ${h.length} bytes (home: track ${t.n})`); }
  console.log(`site/public/${t.n}/index.html ${out.length} bytes (page ${f.size})`);
}
const table = JSON.stringify([...TRACKS.map(t => [t.n, t.name, t.size, t.len, t.keys]), [null, "--- coming soon ---", "", ""]]);
const home = (await Bun.file(`${dir}/jukebox.html`).text()).replace("/*TRACKS*/", table).replace("<!--OG-->", og("synja", `${slogan}. Demos by synja: pick a track.`, "https://synja.com/jukebox/"));
await Bun.write(`${dir}/public/jukebox/index.html`, home);
await Bun.write(`${dir}/public/og.jpg`, Bun.file(`${dir}/static/og.jpg`));
for (const t of TRACKS as { og?: string }[]) if (t.og) await Bun.write(`${dir}/public/${t.og}`, Bun.file(`${dir}/static/${t.og}`)); // a track's own share picture
await Bun.write(`${dir}/public/404.html`, `<meta charset=utf-8><title>synja</title><body style="background:#000;color:#aaa;font:16px monospace;padding:2em">Bad command or file name<br><br><a href="/" style="color:#5ff">C:\\SYNJA&gt; _</a>`);
console.log(`site/public/jukebox/index.html ${home.length} bytes (jukebox)`);
