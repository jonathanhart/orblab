// bun demo/build.ts [--debug] [--site] [--no-pack]
// Writes demo/dist/track01.html: the release, one self-contained file (no network requests), the JS packed with
// Roadroller so it unpacks itself at load. The release is dist/TRACK01 (written at the end); the build FAILS if it is over 16384 bytes (a 16K intro).
//   dist/track01.plain.html   the same page unpacked, for comparison
//   dist/track01.debug.html   (--debug) adds the #check / #frames / #perf modes, see demo/verify.ts
//   dist/track01.site.html    (--site) the page synja.com serves: the release plus drag-to-orbit (SITE is true; in the release it is false and the
//                             drag code is not in the bundle at all). Packed like the release but with no size limit.
//   dist/track01.site.debug.html  (--site --debug) the same with the debug modes, for verify.ts with PAGE=site
import { brotliCompressSync, gzipSync } from "node:zlib";
import { mkdir } from "node:fs/promises";

const dir = import.meta.dir, LIMIT = 16384; // hard limit: bytes on disk of the release (the launcher script lives outside it)

// The release's group name lives in demo/group.txt (gitignored), never in a tracked file.
const GROUP = (await Bun.file(`${dir}/group.txt`).text().catch(() => "")).trim();
Bun.spawnSync(["bun", `${dir}/tools/mkans.ts`]); // (re)writes the ANSI files the launcher prints at exit

const KEEP = new Set(`float int bool void vec2 vec3 vec4 mat2 sampler2D const uniform attribute varying precision highp mediump lowp if else for return break continue discard out in inout true false
  abs sign sqrt pow exp log sin cos acos floor fract mod min max clamp mix smoothstep length dot cross normalize reflect texture2D step main gl_FragCoord gl_FragColor gl_Position
  ivec2 ivec3 ivec4 bvec2 bvec3 bvec4 equal notEqual lessThan greaterThan any all not`.split(/\s+/));
/** Shorten every GLSL name that is not a keyword, a built-in, a swizzle or a uniform (the page sets those by name). */
function rename(src: string) {
  const keep = new Set(KEEP);
  for (const m of src.matchAll(/uniform[^;]*;/g)) for (const n of m[0].match(/[A-Za-z_]\w*/g)!) keep.add(n);
  keep.add("p"); // the vertex attribute
  const count = new Map<string, number>();
  for (const m of src.matchAll(/(?<![\w.])[A-Za-z_]\w*/g)) if (!keep.has(m[0])) count.set(m[0], (count.get(m[0]) ?? 0) + 1);
  const used = new Set(keep), map = new Map<string, string>();
  const gen = function* () { for (const n of "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ") yield n; for (const a of "abcdefghijklmnopqrstuvwxyz") for (const b of "abcdefghijklmnopqrstuvwxyz") yield a + b; }();
  for (const [n] of [...count].sort((a, b) => b[1] * b[0].length - a[1] * a[0].length)) { let g; do g = gen.next().value!; while (used.has(g) || count.has(g) && !map.has(g) && false); used.add(g); map.set(n, g); }
  return src.replace(/(?<![\w.])[A-Za-z_]\w*/g, n => map.get(n) ?? n);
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
const glslMin = (src: string) => rename(glsl(src));

/** main.ts, sim.ts and hex.glsl have site-only code (the synja.com drag, the equation overlay). Release: the marked regions go; site: the marks go and the code stays. See main.ts. */
const siteMarks = (t: string, site: boolean) => site
  ? t.replace(/^[ \t]*\/\/#site-(?:begin|end)\n/gm, "").replace(/^([ \t]*)\/\/#site /gm, "$1").replace(/\/\*s([^]*?)\*\//g, "$1")
  : t.replace(/^[ \t]*\/\/#site-begin\n[^]*?^[ \t]*\/\/#site-end\n/gm, "").replace(/^[ \t]*\/\/#site .*\n/gm, "").replace(/\/\*s[^]*?\*\//g, "");
async function bundle(debug: boolean, site = false) {
  const r = await Bun.build({
    entrypoints: [`${dir}/src/main.ts`], minify: true, target: "browser", format: "iife",
    define: { DEBUG: String(debug) },
    plugins: [{ name: "demo", setup(b) {
      // Knob names (S.count, S.flow...) are one-letter properties in the release: the sources stay readable.
      b.onLoad({ filter: site ? /src\/(sim|synth|main|score|eq|show)\.ts$/ : /src\/(sim|synth|main|score|eq)\.ts$/ } /* show.ts only for the site, so the release bundle is untouched */, async a => {
        let t = await Bun.file(a.path).text();
        if (/(main|sim|show)\.ts$/.test(a.path)) t = siteMarks(t, site);
        const keys = [...(/S: \{([^}]*)\}/.exec(await Bun.file(`${dir}/src/score.ts`).text())![1].matchAll(/(\w+):/g))].map(m => m[1]);
        const short = new Map(keys.map((k, i) => [k, "abcdefghijklmnopqrsuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"[i]])); // (no "t": S.t is the clock)
        t = t.replace(/\bS\.(\w+)/g, (m, k) => short.has(k) ? "S." + short.get(k) : m);
        if (a.path.endsWith("score.ts")) t = t.replace(/S: \{([^}]*)\}/, (_, inner) => "S: {" + inner.replace(/(\w+):/g, (_m, k) => short.get(k) + ":") + "}").replace(/\[(\d+),"(\w+)"/g, (m, n, k) => `[${n},"${short.get(k) ?? k}"`);
        // The engine's own field names (SEQ.stepN, AUD.bands...) likewise, in sim.ts only.
        if (a.path.endsWith("sim.ts") && !process.env.NOSEQ) {
          const names = "acc stepN bassHits kickT0 bassT0 bassDeg keyFrom keyTo keyDur bassKeyT0 keysOffT keysOffVel keysNote prevK prevC pend flashes ripples lastKick lowAvg lowPrev loud high bands raw".split(" ");
          const sh = (i: number) => "$" + i.toString(36);
          names.forEach((n, i) => { t = t.replace(new RegExp("(\\.|\\b)" + n + "(?=\\b)(?!\\()", "g"), (m, dot, off) => (dot == "." || /^\s*[:,}]|^: /.test(t.slice(off + m.length, off + m.length + 2)) ? dot + sh(i) : m)); });
        }
        return { contents: t, loader: "ts" };
      });
      b.onLoad({ filter: /\.glsl$/ }, async a => ({ contents: glslMin(siteMarks(await Bun.file(a.path).text(), site)), loader: "text" }));
      for (const [ns, load] of Object.entries({
        group: async () => JSON.stringify(GROUP),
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

/** Only the glyphs the page prints (the characters inside string literals of the screens), rows 2-14 only, as hex. */
async function font() {
  const vga: Record<string, number[]> = await Bun.file(`${dir}/src/vga.json`).json();
  let used = GROUP + "0123456789%";
  for (const f of ["art", "show", "main"]) for (const m of (await Bun.file(`${dir}/src/${f}.ts`).text()).matchAll(/"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) used += m[1] ?? m[2];
  const cs = [...new Set(used)].filter(c => c in vga && c.charCodeAt(0) < 127).sort().join("");
  return { c: cs, d: [...cs].map(c => vga[c].slice(2, 15).map(b => b.toString(16).padStart(2, "0")).join("")).join("") };
}

const page = (js: string, site = false) =>
  `<meta charset=utf-8>${site ? "<meta name=viewport content=\"width=device-width,initial-scale=1\">" : ""}<title>Track 01</title><style>body{margin:0;background:#000;overflow:hidden}canvas{position:fixed;inset:0;margin:auto;${site ? "touch-action:none;" : ""}width:min(100vw,100vh);height:min(100vw,100vh)}${site ? "#c{width:100vw;height:100vh;height:100dvh}" : ""}#k{width:min(100vw,133vh);height:min(75vw,100vh);image-rendering:pixelated}</style><canvas id=c width=480 height=480 hidden></canvas><canvas id=k width=720 height=400></canvas><script>${js}</script>`;

const kb = (n: number) => (n / 1024).toFixed(2) + " KB";
function sizes(name: string, html: string) {
  const raw = Buffer.byteLength(html), gz = gzipSync(html, { level: 9 }).length, br = brotliCompressSync(html).length;
  console.log(`${name.padEnd(22)} raw ${String(raw).padStart(6)} (${kb(raw)})   gzip ${String(gz).padStart(6)} (${kb(gz)})   brotli ${String(br).padStart(6)} (${kb(br)})`);
  return gz;
}

await mkdir(`${dir}/dist`, { recursive: true });
const js = await bundle(false), plain = page(js);
await Bun.write(`${dir}/dist/track01.plain.html`, plain);
sizes("track01.plain.html", plain);
if (Bun.argv.includes("--debug")) {
  const dbg = page(await bundle(true));
  await Bun.write(`${dir}/dist/track01.debug.html`, dbg);
  sizes("track01.debug.html", dbg);
}

/** Roadroller: a context-mixing packer for the JS; the page then unpacks itself at load. */
function roadroller(src: string) {
  const tmp = `${dir}/dist/.packme.js`;
  return Bun.write(tmp, src).then(async () => {
    const p = Bun.spawnSync(["bunx", "roadroller", process.env.RR ?? "-O2", "-D", tmp, "-o", `${tmp}.rr`], { stderr: "pipe", stdout: "pipe" });
    if (p.exitCode) { console.error("roadroller failed:", p.stderr.toString().slice(-500)); process.exit(1); }
    return Bun.file(`${tmp}.rr`).text();
  });
}
// The site page: the same, plus drag to orbit (the release is built from main.ts without the site-marked code).
if (Bun.argv.includes("--site")) {
  const sj = await bundle(false, true), sp = await roadroller(sj);
  await Bun.write(`${dir}/dist/track01.site.html`, page(Bun.argv.includes("--no-pack") ? sj : sp, true));
  sizes("track01.site.html", page(sp, true));
  if (Bun.argv.includes("--debug")) await Bun.write(`${dir}/dist/track01.site.debug.html`, page(await bundle(true, true), true));
}
let release = plain;
if (!Bun.argv.includes("--no-pack")) {
  release = page(await roadroller(js));
}
await Bun.write(`${dir}/dist/track01.html`, release);
const gz = sizes("track01.html (release)", release), disk = Buffer.byteLength(release);
console.log(`  (the page alone, ${disk} bytes; the release is TRACK01 below)`);
// (The page alone may now go over: the release is dist/TRACK01, checked below.)

// The executable: dist/TRACK01, one file that is the 16K intro. A shell header (like a Linux 4K's dropper) unpacks
// the gzipped page plus the end ANSI into a temp dir, opens the page in its own chromeless Chrome (a throwaway
// profile, never your own Chrome), waits for the demo to log T1QUIT (or the window to be closed), closes that
// Chrome, prints the end ANSI to the terminal and cleans up. The LIMIT applies to this file too.
const ans = await Bun.file(`${dir}/${GROUP ? "dist/" : ""}credits.utf8.ans`).text();
const head = (n: number) => `#!/bin/sh
# ${GROUP ? GROUP + ": " : ""}track 01. a 16K intro for macOS and Google Chrome. Esc quits.
t=\`mktemp -d "\${TMPDIR:-/tmp}/track01-\${TRACK01_CHROME_FLAGS:+test-}XXXX"\`||exit 1
q(){ pkill -f "user-data-dir=$t";sleep 1;rm -rf "$t";}
trap 'q;exit 130' INT TERM
tail -n +${n} "$0"|gunzip>"$t/p"&&sed 1q "$t/p">"$t/t.html"||{ q;exit 1;}
set -- \`osascript -l JavaScript -e 'ObjC.import("AppKit");f=$.NSScreen.mainScreen.visibleFrame;s=Math.round(f.size.height)-30;Math.round((f.size.width-s)/2)+" "+s'\`
open -n\${TRACK01_CHROME_FLAGS:+g}a "Google Chrome" --args --app="file://$t/t.html" --user-data-dir="$t" --window-position=\${1:-0},30 --window-size=\${2:-900},\${2:-900} --autoplay-policy=no-user-gesture-required --no-first-run --no-default-browser-check --enable-logging --v=0 $TRACK01_CHROME_FLAGS||{ q;exit 1;}
i=0;until pgrep -f "user-data-dir=$t">/dev/null;do sleep .2;i=$((i+1));[ $i -gt 100 ]&&{ echo "track01: Chrome didn't start";q;exit 1;};done
while pgrep -f "user-data-dir=$t">/dev/null&&! grep -qs T1QUIT "$t/chrome_debug.log";do sleep .5;done
pkill -f "user-data-dir=$t";sed 1d "$t/p";q;exit 0
`;
const lines = head(0).split("\n").length; // the payload starts on the line after the header
const exe = Buffer.concat([Buffer.from(head(lines)), gzipSync(release + "\n" + ans, { level: 9 })]);
await Bun.write(`${dir}/dist/TRACK01`, exe);
Bun.spawnSync(["chmod", "755", `${dir}/dist/TRACK01`]);
console.log(`TRACK01 (executable)   ${exe.length} bytes on disk: ${exe.length <= LIMIT ? "ok, " + (LIMIT - exe.length) + " to spare" : "OVER BY " + (exe.length - LIMIT)}`);
if (exe.length > LIMIT) { console.error(`FAIL: TRACK01 is ${exe.length} bytes, over the ${LIMIT} limit`); process.exit(1); }
