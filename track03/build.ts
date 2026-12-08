// bun track03/build.ts: dist/track03.html (the piece) and dist/track03.debug.html (with the #frames / #perf / #run hooks for verify.ts).
// dist/TRACK03: the executable. A shell header unpacks the gzipped page into a temp dir and opens it in its own chromeless Chrome (a throwaway
// profile, never your own). The dance never ends: it runs until you close the window or press Esc. Same dropper as Track 02's.
// The 16K goal is a goal, not a rule: the build warns over it.
import { mkdir } from "node:fs/promises";
import { gzipSync } from "node:zlib";
const dir = import.meta.dir;
// the synth's worker, bundled first (a build can't start another from inside its plugins)
const wb = await Bun.build({ entrypoints: [`${dir}/src/worker.ts`], minify: true, target: "browser", format: "iife" });
if (!wb.success) throw new Error(wb.logs.join("\n"));
const WORKER = await wb.outputs[0].text();
async function bundle(debug: boolean) {
  const r = await Bun.build({ entrypoints: [`${dir}/src/main.ts`], minify: true, target: "browser", format: "iife", define: { DEBUG: String(debug) },
    plugins: [{ name: "glsl", setup(b) {
      // the shader without its comments and spaces (they are the notes for people; the GPU needs none of it). # lines keep their own line
      b.onLoad({ filter: /\.glsl$/ }, async a => ({ loader: "text", contents: (await Bun.file(a.path).text()).split("\n").map(l => l.replace(/\/\/.*/, "")).reduce((o, l) => o + (/^\s*#/.test(l) ? "\n" + l.trim() + "\n" : " " + l), "")
        .replace(/[ \t]+/g, " ").replace(/ ?([=+\-*\/,;(){}<>?:!&|\[\]]) ?/g, "$1").replace(/\n /g, "\n").trim() }));
      // worker:./x.ts is that file bundled on its own, as a string (the page starts it from a Blob)
      b.onResolve({ filter: /^worker:/ }, a => ({ path: `${dir}/src/${a.path.slice(9)}`, namespace: "worker" }));
      b.onLoad({ filter: /.*/, namespace: "worker" }, () => ({ contents: `export default ${JSON.stringify(WORKER)}`, loader: "js" }));
    } }] });
  if (!r.success) throw new Error(r.logs.join("\n"));
  return (await r.outputs[0].text()).replace(/<\/script/gi, "<\\/script");
}
const page = (js: string) => `<meta charset=utf-8><title>Mandelbrot meets Julia</title><style>body{margin:0;background:#000;overflow:hidden}canvas{position:fixed;inset:0;margin:auto;touch-action:none;cursor:grab;width:min(100vw,100vh);height:min(100vw,100vh)}#c{width:100vw;height:100vh}#t,#e{pointer-events:none;image-rendering:pixelated}</style><canvas id=c width=1080 height=1080></canvas><canvas id=t width=720 height=720></canvas><canvas id=e width=720 height=720 style=opacity:0></canvas><button id=m style="position:fixed;top:8px;right:8px;z-index:99;font:13px/1.35 'SF Mono',Menlo,Consolas,monospace;padding:3px 9px;background:rgba(0,0,0,.72);color:#5ff;border:1px solid #055;cursor:pointer">♪ on</button><script>${js}</script>`;
await mkdir(`${dir}/dist`, { recursive: true });
await Bun.write(`${dir}/dist/track03.debug.html`, page(await bundle(true)));
const js = await bundle(false), packed = Bun.argv.includes("--no-pack") ? js : await roadroller(js), release = page(packed);
await Bun.write(`${dir}/dist/track03.html`, release); console.log(`track03.html ${Buffer.byteLength(release)} B`);
async function roadroller(src: string) {
  const tmp = `${dir}/dist/.packme.js`; await Bun.write(tmp, src);
  const p = Bun.spawnSync(["bunx", "roadroller", "-O2", "-D", tmp, "-o", `${tmp}.rr`], { stderr: "pipe", stdout: "pipe" });
  if (p.exitCode) { console.error("roadroller failed:", p.stderr.toString().slice(-500)); process.exit(1); }
  return Bun.file(`${tmp}.rr`).text();
}
const head = (n: number) => `#!/bin/sh
t=\`mktemp -d "\${TMPDIR:-/tmp}/track03-XXXX"\`||exit 1
q(){ pkill -f "user-data-dir=$t";sleep 1;rm -rf "$t";}
trap 'q;exit 130' INT TERM
tail -n +${n} "$0"|gunzip>"$t/t.html"||{ q;exit 1;}
set -- \`osascript -l JavaScript -e 'ObjC.import("AppKit");f=$.NSScreen.mainScreen.visibleFrame;s=Math.round(f.size.height)-30;Math.round((f.size.width-s)/2)+" "+s'\`
open -na "Google Chrome" --args --app="file://$t/t.html" --user-data-dir="$t" --window-position=\${1:-0},30 --window-size=\${2:-900},\${2:-900} --autoplay-policy=no-user-gesture-required --no-first-run --no-default-browser-check --enable-logging --v=0||{ q;exit 1;}
i=0;until pgrep -f "user-data-dir=$t">/dev/null;do sleep .2;i=$((i+1));[ $i -gt 100 ]&&{ echo "track03: Chrome didn't start";q;exit 1;};done
while pgrep -f "user-data-dir=$t">/dev/null&&! grep -qs T3QUIT "$t/chrome_debug.log";do sleep .5;done
echo "synja - mandelbrot meets julia - z^2 + c, forever";q;exit 0
`;
const lines = head(0).split("\n").length, exe = Buffer.concat([Buffer.from(head(lines)), gzipSync(release, { level: 9 })]);
await Bun.write(`${dir}/dist/TRACK03`, exe); Bun.spawnSync(["chmod", "755", `${dir}/dist/TRACK03`]);
// dist/TRACK03.zip: the same file as TRACK03.command, for downloads. A browser download loses the run permission and a bare file opens in a
// text editor; a zip keeps the permission, and macOS opens a .command in Terminal on a double-click (first time: right-click, Open).
{ const st = `${dir}/dist/.zip`; Bun.spawnSync(["rm", "-rf", st, `${dir}/dist/TRACK03.zip`]); Bun.spawnSync(["mkdir", "-p", st]);
  await Bun.write(`${st}/TRACK03.command`, exe); Bun.spawnSync(["chmod", "755", `${st}/TRACK03.command`]);
  Bun.spawnSync(["zip", "-q", "-X", `${dir}/dist/TRACK03.zip`, "TRACK03.command"], { cwd: st }); Bun.spawnSync(["rm", "-rf", st]); }
console.log(`TRACK03 (executable) ${exe.length} B${exe.length > 16384 ? " (over the 16K goal by " + (exe.length - 16384) + ")" : ", " + (16384 - exe.length) + " under the 16K goal"}`);
