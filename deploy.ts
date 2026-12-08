// bun deploy.ts [05 03 ...]     (or double-click DEPLOY.command): builds the tracks and synja.com, checks Track 05 renders, deploys, confirms.
// With no tracks named it rebuilds every track that has a page. Uncommitted changes are reported, never blocking: the site is what's on disk.
// Steps: 1. each track's build  2. site/build.ts  3. a headless frame of Track 05 (no page errors)  4. wrangler deploy  5. synja.com serves
// exactly the files just built. Any step failing stops it, with that step's output.
import { $ } from "bun";
const root = import.meta.dir;
const BUILDS: Record<string, string[]> = {
  "01": ["bun", "demo/build.ts", "--site"], "02": ["bun", "track02/build.ts", "--site"], "03": ["bun", "track03/build.ts"], "05": ["bun", "track05/build.ts"],
};
const want = Bun.argv.slice(2).map(s => s.padStart(2, "0")), tracks = want.length ? want : Object.keys(BUILDS);
for (const t of tracks) if (!BUILDS[t]) { console.error(`no track ${t} (have ${Object.keys(BUILDS).join(" ")})`); process.exit(1); }
const t0 = performance.now(), say = (s: string) => console.log(`\x1b[36m[${((performance.now() - t0) / 1000).toFixed(0).padStart(3)} s]\x1b[0m ${s}`);
/** Run a step with a time limit; on failure print its output and stop. */
async function run(label: string, cmd: string[], cwd = root, secs = 300) {
  say(label);
  const p = Bun.spawn(cmd, { cwd, stdout: "pipe", stderr: "pipe" }), timer = setTimeout(() => p.kill(), secs * 1000);
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]); clearTimeout(timer);
  if (code) { console.error(`\x1b[31m✗ ${label} failed (exit ${code})\x1b[0m\n${out}${err}`.trimEnd()); process.exit(1); }
  const tail = (out + err).trim().split("\n").filter(Boolean).slice(-2); for (const l of tail) console.log(`        ${l}`);
}

const dirty = (await $`git status --short`.cwd(root).quiet().text()).trim();
if (dirty) say(`note: ${dirty.split("\n").length} uncommitted change(s); deploying what's on disk anyway`);
for (const t of tracks) await run(`build track ${t}`, BUILDS[t]);
await run("build synja.com", ["bun", "site/build.ts"]);
if (tracks.includes("05")) await run("check track 05 renders (headless)", ["bun", "track05/verify.ts", "frames", "20@640x360"], root, 120);
await run("deploy to synja.com", ["bunx", "wrangler", "deploy"], `${root}/site`, 240);

// confirm: the live pages are byte-for-byte what was just built (a few tries: the edge can take a moment)
const pages = ["", ...tracks.map(t => `${t}/`)], hash = (b: ArrayBuffer) => new Bun.CryptoHasher("sha256").update(b).digest("hex");
say("confirm synja.com serves the new build");
for (const pg of pages) {
  const local = Bun.file(`${root}/site/public/${pg}index.html`); if (!(await local.exists())) continue;
  const want = hash(await local.arrayBuffer()); let ok = false;
  for (let i = 0; i < 6 && !ok; i++) { const r = await fetch(`https://synja.com/${pg}?v=${Date.now()}`, { headers: { "cache-control": "no-cache" } }).catch(() => null); ok = !!r && r.ok && hash(await r.arrayBuffer()) == want; if (!ok) await Bun.sleep(5000); }
  console.log(`        ${ok ? "\x1b[32m✓\x1b[0m" : "\x1b[31m✗\x1b[0m"} https://synja.com/${pg}`); if (!ok) { console.error("live page doesn't match the build yet; try again in a minute"); process.exit(1); }
}
say(`\x1b[32mdeployed.\x1b[0m easy to check, hard to find.`);
