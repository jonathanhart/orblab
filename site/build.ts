// bun site/build.ts: builds synja.com into site/public/.
//   /        the home: the menu (since 2026-12-12; the map puzzle, Track 05 and Track 03 before that)
//   /menu/   the same menu (site/jukebox.html, also at /jukebox/ for old links): a 90s ANSI demo menu of everything live, in rooms:
//            ORBLAB (art: the tracks), THINKABOT (interactive ideas), RECENT (live projects elsewhere), GITHUB (the sources), then the videos and downloads (ETC)
//   /que/    the thinkabot map puzzle, with the synja logo top right leading to the menu
//   /dl/     the macOS releases as zips (TRACKnn.zip from each track's build)
//   /01/     Track 01's site page (demo/dist/track01.site.html, from `bun demo/build.ts --site`: the release plus drag and equations)
//   /02/     Track 02's site page (track02/dist/track02.site.html, from `bun track02/build.ts --site`: the release plus drag)
//   /03/     Track 03 (track03/dist/track03.html, from `bun track03/build.ts`)
//   /05/     Track 05 (track05/dist/track05.html, from `bun track05/build.ts`). Track 04 has no page yet.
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
  { n: "05", name: "4.27", size: "18K", len: "∞", keys: "4.27 427 four p vs np p np sat 3-sat satisfiability puzzle puzzles solver search tree switches rules phase transition hard enzo", page: `${root}/track05/dist/track05.html`, build: "bun track05/build.ts", video: "https://media.synja.com/05/4.27-v2-1080p.mp4", og: "05/og.jpg", title: "4.27 · P vs NP, played", vw: 1920,
    desc: "P vs NP, played: a real solver hunts through random puzzles, and every guess, dead end and back-up is a note. Easy to check, hard to find." },
];
// THINKABOT's room: the interactive ideas. The puzzle page itself is built in ~/thinkabot (out/<topic>/map.html, gitignored there);
// QUE below names where to copy it from. keys feed the menu's prompt, so they must never hint at a puzzle's answer.
const THINK = [
  { code: "QUE", name: "common ground", meta: "map puzzle", href: "/que/", keys: "que common ground map puzzle world countries riddle guess think" },
];
const QUE = `${process.env.HOME}/thinkabot/out/common-ground`; // map.html + og.png, from `bun map/build.ts` and `bun map/shot.ts` there
// The menu's last box: everything that is not a page of its own. [code, label, link, opens in a new tab]
const ZIPS = ["03", "05"]; // tracks with a macOS release zip, served from /dl/
const EXTRAS = [
  ["_CV", "jonathan hart on LinkedIn", "https://www.linkedin.com/in/jonathan-hart/", 1],
  ...TRACKS.filter(t => (t as { video?: string }).video).map(t => ["VID", `${t.n}  the video (1080p)`, (t as { video?: string }).video!, 1]),
  ...ZIPS.map(n => ["ZIP", `TRACK${n}.zip  for macOS`, `/dl/TRACK${n}.zip`, 0]),
  ["WWW", "synja on YouTube", "https://www.youtube.com/@synja", 1],
];
// RECENT: live projects beyond synja, each opening in a new tab. [code, site (shown), name (for the prompt), link]
const RECENT = [
  ["UWD", "unitedwedance.tv", "united we dance", "https://www.unitedwedance.tv/"],
  ["IDL", "idleworship.me", "idle worship", "https://idleworship.me"],
  ["PHN", "thephenom.app", "phenom", "https://thephenom.app"],
  ["MLT", "molten.art", "molten", "https://molten.art"],
  ["TAG", "tagalong.shop", "tagalong", "https://tagalong.shop/"],
];
// GITHUB: the code behind both rooms (all of it open source).
const SOURCES = [
  ["SRC", "orblab: the art's code", "https://github.com/jonathanhart/orblab", 1],
  ["SRC", "thinkabot: the ideas' code", "https://github.com/jonathanhart/thinkabot", 1],
];
const slogan = "watch from your ears, listen from your eyes";
const og = (title: string, desc: string, url: string, img = "https://synja.com/og.jpg") =>
  `<meta name=description content="${slogan}"><meta property=og:title content="${title}"><meta property=og:description content="${desc}"><meta property=og:url content="${url}"><meta property=og:type content=website><meta property=og:image content="${img}"><meta property=og:image:width content=1200><meta property=og:image:height content=630><meta name=twitter:card content=summary_large_image><meta name=twitter:image content="${img}">`;

const menuSrc = await Bun.file(`${dir}/menu.html`).text();
const menu = (cur: string) => { const v = (TRACKS.find(t => t.n == cur) as { video?: string } | undefined)?.video;
  return menuSrc.replace("<!--TRACKS-->", TRACKS.map(t => `<a href=/${t.n}/${t.n == cur ? " class=on" : ""}>${t.n}  ${t.name}</a>`).join("") + (v ? `<a href="${v}" target=_blank rel=noopener>▶   the video</a>` : "") + `<a href=/menu/>..  menu</a><a href="https://www.youtube.com/@synja" target=_blank rel=noopener>▶   synja on YouTube</a>`); };

for (const t of TRACKS) {
  const f = Bun.file(t.page);
  if (!(await f.exists())) throw new Error(`no ${t.page}: run \`${t.build}\` first`);
  const html = await f.text();
  if (!html.includes("</title>")) throw new Error(`no </title> in ${t.page}`);
  const v = (t as { video?: string }).video, ogv = v && (t as { ogVideo?: boolean }).ogVideo !== false ? `<meta property=og:video content="${v}"><meta property=og:video:type content=video/mp4><meta property=og:video:width content=${(t as { vw?: number }).vw ?? 1080}><meta property=og:video:height content=1080>` : "";
  const out = html.replace("</title>", "</title>" + og(`synja · ${(t as { title?: string }).title ?? "Track " + t.n}`, `${slogan}. ${t.desc}`, `https://synja.com/${t.n}/`, (t as { og?: string }).og ? `https://synja.com/${(t as { og?: string }).og}` : undefined) + ogv) + menu(t.n);
  await Bun.write(`${dir}/public/${t.n}/index.html`, out);
  console.log(`site/public/${t.n}/index.html ${out.length} bytes (page ${f.size})`);
}
// The menu's rooms: [code, name, meta, link, opens in a new tab, prompt keywords]; a null code is a row you can't pick.
const ROOMS = [
  { title: "ORBLAB", tag: "art", sub: "sound and picture from one set of equations",
    rows: [...TRACKS.map(t => [t.n, t.name, `${t.size} ${t.len}`, `/${t.n}/`, 0, t.keys]), [null, "--- coming soon ---"]] },
  { title: "THINKABOT", tag: "ideas", sub: "ideas you can poke, and they poke back",
    rows: THINK.map(i => [i.code, i.name, i.meta, i.href, 0, i.keys]) },
  { title: "RECENT", tag: "work", sub: "live projects out in the world",
    rows: RECENT.map(([code, site, name, href]) => [code, site, "", href, 1, name + " " + site + " recent work"]) },
  { title: "GITHUB", tag: "code", sub: "every line of it, open source", rows: SOURCES.map(([code, label, href, ext]) => [code, label, "", href, ext, "github source code git repo"]) },
  { title: "ETC", tag: "", sub: "", rows: EXTRAS.map(([code, label, href, ext]) => [code, label, "", href, ext, ""]) },
];
const menuPage = (await Bun.file(`${dir}/jukebox.html`).text()).replace("/*ROOMS*/", JSON.stringify(ROOMS)).replace("<!--OG-->", og("synja", `${slogan}. Everything synja: art in ORBLAB, interactive ideas in THINKABOT.`, "https://synja.com/menu/"));
await Bun.write(`${dir}/public/index.html`, menuPage.replace(`content="https://synja.com/menu/"`, `content="https://synja.com/"`)); // the home (since 2026-12-12)
await Bun.write(`${dir}/public/menu/index.html`, menuPage);
await Bun.write(`${dir}/public/jukebox/index.html`, menuPage.replace(`content="https://synja.com/menu/"`, `content="https://synja.com/jukebox/"`));

// The home: the puzzle, plus the synja logo top right (it leads to the menu). The logo lives here, not in thinkabot's
// template, which stays free of any one site.
for (const f of ["map.html", "og.png"]) if (!(await Bun.file(`${QUE}/${f}`).exists())) throw new Error(`no ${QUE}/${f}: build the puzzle in ~/thinkabot first`);
const sjy = `<a id=sjy href=/menu/ title="everything synja: the menu"><img src=/logo.png alt="synja: the menu"></a><style>#sjy{position:absolute;top:12px;right:max(16px,calc(50% - 548px));z-index:5;width:clamp(92px,13vw,168px);line-height:0;transition:transform .25s}#sjy:hover,#sjy:focus-visible{transform:rotate(-4deg) scale(1.06)}#sjy img{width:100%;height:auto;display:block}@media (max-width:1100px){header{padding-right:clamp(92px,13vw,168px)}}@media (max-width:640px){header{padding-right:80px}#sjy{width:76px;top:8px;right:10px}}</style>`;
const que = await Bun.file(`${QUE}/map.html`).text();
if (!que.includes("<body>")) throw new Error(`no <body> in ${QUE}/map.html`);
const withLogo = que.replace("<body>", "<body>" + sjy);
await Bun.write(`${dir}/public/que/index.html`, withLogo);
await Bun.write(`${dir}/public/que/og.png`, Bun.file(`${QUE}/og.png`));
console.log(`site/public/que/index.html ${withLogo.length} bytes (the puzzle)`);
await Bun.write(`${dir}/public/og.jpg`, Bun.file(`${dir}/static/og.jpg`));
for (const n of ZIPS) { const z = Bun.file(`${root}/track${n}/dist/TRACK${n}.zip`); if (!(await z.exists())) throw new Error(`no TRACK${n}.zip: run \`bun track${n}/build.ts\` first`); await Bun.write(`${dir}/public/dl/TRACK${n}.zip`, z); }
await Bun.write(`${dir}/public/logo.png`, Bun.file(`${dir}/static/logo.png`)); // the synja tag, pegged bottom right on every track page (menu.html) and top right on the home; a click on it opens the menu
for (const t of TRACKS as { og?: string }[]) if (t.og) await Bun.write(`${dir}/public/${t.og}`, Bun.file(`${dir}/static/${t.og}`)); // a track's own share picture
await Bun.write(`${dir}/public/404.html`, `<meta charset=utf-8><title>synja</title><body style="background:#000;color:#aaa;font:16px monospace;padding:2em">Bad command or file name<br><br><a href="/" style="color:#5ff">C:\\SYNJA&gt; _</a>`);
console.log(`site/public/menu/index.html ${menuPage.length} bytes (the menu; also /jukebox/)`);
