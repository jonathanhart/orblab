// The state of affairs in one screen: what's unpushed, each track's size against the 16K goal, the latest takes, any paid GPU still
// running, and the local to-do list (NEXT.md, kept out of git).
//
//   bun status.ts        (or double-click STATUS.command in Finder)
//
// Read-only: it changes nothing. The RunPod check reads the key from the macOS Keychain (service "runpod", account "api"), sends it
// only as a Bearer header and never prints it; without a key it says so and moves on.
import { execFileSync } from "node:child_process";
import { stat } from "node:fs/promises";
const root = import.meta.dir;
const c = { b: "\x1b[1m", d: "\x1b[2m", r: "\x1b[31m", g: "\x1b[32m", y: "\x1b[33m", c: "\x1b[36m", x: "\x1b[0m" };
const run = (cmd: string, args: string[]) => { try { return execFileSync(cmd, args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 15000 }).trimEnd(); } catch { return ""; } };
const head = (s: string) => console.log(`\n${c.b}${c.c}${s}${c.x}`);
const ago = (t: number) => { const m = (Date.now() - t) / 60000; return m < 60 ? `${m | 0}m ago` : m < 2880 ? `${(m / 60) | 0}h ago` : `${(m / 1440) | 0}d ago`; };
const kb = (n: number) => n < 1 << 20 ? `${(n / 1024).toFixed(1)} KB` : `${(n / (1 << 20)).toFixed(1)} MB`;

console.log(`${c.b}orblab status${c.x}  ${c.d}${new Date().toLocaleString()}${c.x}`);

// risks first: money that is burning right now, then work that exists only on this disk
head("Paid GPU (RunPod)");
const key = run("security", ["find-generic-password", "-s", "runpod", "-a", "api", "-w"]);
if (!key) console.log(`${c.d}no key in the Keychain; skipped${c.x}`);
else try {
  const r = await fetch("https://api.runpod.io/graphql", { method: "POST", signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query: "query { myself { clientBalance currentSpendPerHr pods { id name desiredStatus costPerHr } } }" }) });
  const m = ((await r.json()) as any).data.myself;
  const burn = m.currentSpendPerHr > 0;
  console.log(`${burn ? c.r + c.b + "SPENDING " : c.g}$${m.currentSpendPerHr.toFixed(2)}/hr${c.x}, balance $${m.clientBalance.toFixed(2)}`);
  for (const p of m.pods) console.log(`  ${c.y}${p.name ?? p.id}${c.x} ${p.desiredStatus} $${p.costPerHr}/hr`);
} catch { console.log(`${c.d}RunPod didn't answer; skipped${c.x}`); }

head("Git");
const branch = run("git", ["status", "-sb"]).split("\n")[0].replace(/^## /, "");
const ahead = run("git", ["log", "--oneline", "@{u}..HEAD"]).split("\n").filter(Boolean);
const dirty = run("git", ["status", "--porcelain"]).split("\n").filter(Boolean);
console.log(`${branch}  ${ahead.length ? c.y + ahead.length + " commit(s) not pushed" : c.g + "nothing unpushed"}${c.x}`);
if (dirty.length) {
  const by = new Map<string, number>();
  for (const l of dirty) { const top = l.slice(3).split("/")[0]; by.set(top, (by.get(top) ?? 0) + 1); }
  console.log(`${c.y}${dirty.length} uncommitted:${c.x} ${[...by].map(([k, n]) => `${k} (${n})`).join(", ")}`);
} else console.log(`${c.g}working tree clean${c.x}`);
console.log(`${c.d}last commit: ${run("git", ["log", "-1", "--format=%h %s (%cr)"])}${c.x}`);

head("Tracks");
for (const t of ["track02", "track03", "track04", "track05"]) {
  const exe = `${root}/${t}/dist/${t.toUpperCase()}`;
  const s = await stat(exe).catch(() => null);
  if (!s) { console.log(`${t}  ${c.d}no build${c.x}`); continue; }
  const over = s.size - 16384;
  console.log(`${t}  ${s.size.toLocaleString()} B  ${over > 0 ? c.r + "over 16K by " + over : c.g + -over + " under 16K"}${c.x}  ${c.d}built ${ago(s.mtimeMs)}${c.x}`);
}

head("Latest takes");
const takes = await Promise.all([...new Bun.Glob("*.mp4").scanSync(`${root}/takes`)].map(async f => ({ f, s: await stat(`${root}/takes/${f}`) })));
for (const { f, s } of takes.sort((a, b) => b.s.mtimeMs - a.s.mtimeMs).slice(0, 5)) {
  const dur = run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `takes/${f}`]);
  console.log(`${f}  ${c.d}${kb(s.size)}${dur ? ", " + Math.round(+dur) + " s" : ""}, ${ago(s.mtimeMs)}${c.x}`);
}

head("Next up (NEXT.md)");
const next = Bun.file(`${root}/NEXT.md`);
console.log(await next.exists() ? (await next.text()).trim() : `${c.d}no NEXT.md yet${c.x}`);
console.log();
