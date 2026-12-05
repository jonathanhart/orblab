// bun track02/build.ts [--debug] [--no-pack]
// dist/track02.html: the page, its JS packed with Roadroller; dist/TRACK02: the executable (a sh dropper plus the gzipped page and end ANSI),
// which must be at most 16384 bytes on disk or the build fails. The same pipeline as demo/build.ts (Track 01), without the site build.
import { brotliCompressSync, gzipSync } from "node:zlib";
import { mkdir } from "node:fs/promises";

const dir = import.meta.dir, LIMIT = 16384;
const GROUP = (await Bun.file(`${dir}/group.txt`).text().catch(() => "")).trim(); // gitignored: the release's group name
Bun.spawnSync(["bun", `${dir}/tools/mkans.ts`]);

const KEEP = new Set(`float int bool void vec2 vec3 vec4 mat2 sampler2D const uniform attribute varying precision highp mediump lowp if else for return break continue discard out in inout true false
  abs sign sqrt pow exp log sin cos acos atan floor ceil fract mod min max clamp mix smoothstep length dot cross normalize reflect texture2D step main gl_FragCoord gl_FragColor gl_Position`.split(/\s+/));
/** Shorten every GLSL name that is not a keyword, a built-in, a swizzle or a uniform (the page sets those by name). */
function rename(src: string) {
  const keep = new Set(KEEP);
  for (const m of src.matchAll(/uniform[^;]*;/g)) for (const n of m[0].match(/[A-Za-z_]\w*/g)!) keep.add(n);
  keep.add("p");
  const count = new Map<string, number>();
  for (const m of src.matchAll(/(?<![\w.])[A-Za-z_]\w*/g)) if (!keep.has(m[0])) count.set(m[0], (count.get(m[0]) ?? 0) + 1);
  const used = new Set(keep), map = new Map<string, string>();
  const gen = function* () { for (const n of "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ") yield n; for (const a of "abcdefghijklmnopqrstuvwxyz") for (const b of "abcdefghijklmnopqrstuvwxyz") yield a + b; }();
  for (const [n] of [...count].sort((a, b) => b[1] * b[0].length - a[1] * a[0].length)) { let g; do g = gen.next().value!; while (used.has(g)); used.add(g); map.set(n, g); }
  return src.replace(/(?<![\w.])[A-Za-z_]\w*/g, n => map.get(n) ?? n);
}
const glsl = (src: string) => src
  .replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "").replace(/\s+/g, " ")
  .replace(/ ?([{}()\[\];,=<>?:*\/&|!]) ?/g, "$1")
  .replace(/ ?([+-]) ?/g, (m, op, i, s) => (s[i - 1] === op || s[i + m.length] === op || /[a-z_\d.]e$/i.test(s.slice(0, i))) ? m : op)
  .replace(/(\d)\.0(?!\d)/g, "$1.").replace(/(^|[^\w.])0\.(\d)/g, "$1.$2").trim();

// The landscape's two hues besides magenta: C1 for the phase bands, C2 for the zero rings and the prime-hit flashes. PAL=A|B|C picks (default A).
const PAL = ({ A: ["vec3(0,.85,1)", "vec3(1,.7,.1)"], B: ["vec3(.25,.15,1)", "vec3(.6,1,0)"], C: ["vec3(0,.8,.7)", "vec3(1,.4,.2)"] } as Record<string, string[]>)[process.env.PAL ?? "A"];
async function bundle(debug: boolean) {
  const r = await Bun.build({
    entrypoints: [`${dir}/src/main.ts`], minify: true, target: "browser", format: "iife", define: { DEBUG: String(debug) },
    plugins: [{ name: "demo", setup(b) {
      b.onLoad({ filter: /\.glsl$/ }, async a => ({ contents: rename(glsl((await Bun.file(a.path).text()).replace(/\bC1\b/g, PAL[0]).replace(/\bC2\b/g, PAL[1]))), loader: "text" }));
      for (const [ns, load] of Object.entries({ group: async () => JSON.stringify(GROUP), font: async () => JSON.stringify(await font()) })) {
        b.onResolve({ filter: new RegExp(`^${ns}:`) }, a => ({ path: a.path.slice(ns.length + 1), namespace: ns }));
        b.onLoad({ filter: /.*/, namespace: ns }, async a => ({ contents: `export default ${await load(a.path)}`, loader: "js" }));
      }
    } }],
  });
  if (!r.success) throw new Error(r.logs.join("\n"));
  return (await r.outputs[0].text()).replace(/;\s*$/, "").replace(/<\/script/gi, "<\\/script");
}
/** Only the glyphs the page prints (characters inside string literals of the screens), rows 2-14, as hex. Font: Track 01's. */
async function font() {
  const vga: Record<string, number[]> = await Bun.file(`${dir}/../demo/src/vga.json`).json();
  let used = GROUP + "0123456789%";
  for (const f of ["art", "show", "main"]) for (const m of (await Bun.file(`${dir}/src/${f}.ts`).text()).matchAll(/"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) used += m[1] ?? m[2];
  const cs = [...new Set(used)].filter(c => c in vga && c.charCodeAt(0) < 127).sort().join("");
  return { c: cs, d: [...cs].map(c => vga[c].slice(2, 15).map(b => b.toString(16).padStart(2, "0")).join("")).join("") };
}
const page = (js: string) => `<meta charset=utf-8><title>Track 02</title><style>body{margin:0;background:#000;overflow:hidden}canvas{position:fixed;inset:0;margin:auto;width:min(100vw,100vh);height:min(100vw,100vh)}#k{width:min(100vw,133vh);height:min(75vw,100vh);image-rendering:pixelated}</style><canvas id=c width=1080 height=1080 hidden></canvas><canvas id=k width=720 height=400></canvas><script>${js}</script>`;
const sizes = (name: string, html: string) => { const raw = Buffer.byteLength(html); console.log(`${name.padEnd(24)} raw ${raw}  gzip ${gzipSync(html, { level: 9 }).length}  brotli ${brotliCompressSync(html).length}`); };

await mkdir(`${dir}/dist`, { recursive: true });
const js = await bundle(false), plain = page(js);
await Bun.write(`${dir}/dist/track02.plain.html`, plain); sizes("track02.plain.html", plain);
if (Bun.argv.includes("--debug")) await Bun.write(`${dir}/dist/track02.debug.html`, page(await bundle(true)));

async function roadroller(src: string) {
  const tmp = `${dir}/dist/.packme.js`; await Bun.write(tmp, src);
  const p = Bun.spawnSync(["bunx", "roadroller", process.env.RR ?? "-O2", "-D", tmp, "-o", `${tmp}.rr`], { stderr: "pipe", stdout: "pipe" });
  if (p.exitCode) { console.error("roadroller failed:", p.stderr.toString().slice(-500)); process.exit(1); }
  return Bun.file(`${tmp}.rr`).text();
}
const release = Bun.argv.includes("--no-pack") ? plain : page(await roadroller(js));
await Bun.write(`${dir}/dist/track02.html`, release); sizes("track02.html (release)", release);

// The executable: a shell header unpacks the gzipped page plus the end ANSI into a temp dir, opens the page in its own chromeless Chrome
// (a throwaway profile, never your own), waits for the demo to log T2QUIT, closes that Chrome and prints the end ANSI. As Track 01's.
const ans = await Bun.file(`${dir}/${GROUP ? "dist/" : ""}credits.utf8.ans`).text();
const head = (n: number) => `#!/bin/sh
# ${GROUP ? GROUP + ": " : ""}track 02. a 16K intro for macOS and Google Chrome. Esc quits.
t=\`mktemp -d "\${TMPDIR:-/tmp}/track02-\${TRACK02_CHROME_FLAGS:+test-}XXXX"\`||exit 1
q(){ pkill -f "user-data-dir=$t";sleep 1;rm -rf "$t";}
trap 'q;exit 130' INT TERM
tail -n +${n} "$0"|gunzip>"$t/p"&&sed 1q "$t/p">"$t/t.html"||{ q;exit 1;}
set -- \`osascript -l JavaScript -e 'ObjC.import("AppKit");f=$.NSScreen.mainScreen.visibleFrame;s=Math.round(f.size.height)-30;Math.round((f.size.width-s)/2)+" "+s'\`
open -n\${TRACK02_CHROME_FLAGS:+g}a "Google Chrome" --args --app="file://$t/t.html" --user-data-dir="$t" --window-position=\${1:-0},30 --window-size=\${2:-900},\${2:-900} --autoplay-policy=no-user-gesture-required --no-first-run --no-default-browser-check --enable-logging --v=0 $TRACK02_CHROME_FLAGS||{ q;exit 1;}
i=0;until pgrep -f "user-data-dir=$t">/dev/null;do sleep .2;i=$((i+1));[ $i -gt 100 ]&&{ echo "track02: Chrome didn't start";q;exit 1;};done
while pgrep -f "user-data-dir=$t">/dev/null&&! grep -qs T2QUIT "$t/chrome_debug.log";do sleep .5;done
pkill -f "user-data-dir=$t";sed 1d "$t/p";q;exit 0
`;
const lines = head(0).split("\n").length;
const exe = Buffer.concat([Buffer.from(head(lines)), gzipSync(release + "\n" + ans, { level: 9 })]);
await Bun.write(`${dir}/dist/TRACK02`, exe);
Bun.spawnSync(["chmod", "755", `${dir}/dist/TRACK02`]);
console.log(`TRACK02 (executable)   ${exe.length} bytes on disk: ${exe.length <= LIMIT ? "ok, " + (LIMIT - exe.length) + " to spare" : "OVER BY " + (exe.length - LIMIT)}`);
if (exe.length > LIMIT) { console.error(`FAIL: TRACK02 is ${exe.length} bytes, over the ${LIMIT} limit`); process.exit(1); }
