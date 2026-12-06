// bun track03/verify.ts frames [t1,t2@px] | perf | run [px]      (HEADLESS Chrome only: it never touches your windows)
// Serves dist/ on a free port, opens the debug build (bun track03/build.ts --debug --no-pack) in a headless Chrome with its own profile, collects what the
// page posts to a listener on 4322, and stops both when done (or after the timeout).
import { mkdir } from "node:fs/promises";
const stamp = Date.now(), dir = import.meta.dir, out = `${dir}/verify`;
const mode = Bun.argv[2] ?? "frames", args = Bun.argv[3] ?? (mode == "run" ? "1080" : "5,25,39,50");
await mkdir(out, { recursive: true });
let finish!: (v: unknown) => void; const done = new Promise(r => (finish = r)), got: Record<string, unknown> = {};
const frames = mode === "frames" ? args.split("@")[0].split(",") : [];
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
const listen = Bun.serve({ hostname: "127.0.0.1", port: 4322, async fetch(req) {
  const url = new URL(req.url); if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (url.pathname === "/wav") { await Bun.write(`${out}/bounce.wav`, await req.arrayBuffer()); return new Response("ok", { headers: cors }); }
  const text = await req.text();
  if (url.pathname === "/frame") { const t = url.searchParams.get("t")!; await Bun.write(`${out}/t03-${t}.png`, Buffer.from(text, "base64")); got["frame" + t] = true; }
  else if (url.pathname === "/log") console.log(text);
  else if (url.pathname === "/perf") got.perf = JSON.parse(text);
  else if (url.pathname === "/error") { console.error("PAGE ERROR", text); finish("error"); }
  if (mode === "frames" && frames.every(t => got["frame" + t])) finish("ok");
  if (mode !== "frames" && got.perf) finish("ok");
  return new Response("ok", { headers: cors });
} });
const web = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: req => new Response(Bun.file(`${dir}/dist${new URL(req.url).pathname}`)) });
const page = `http://127.0.0.1:${web.port}/track03.${process.env.PAGE == "site" ? "site." : ""}debug.html?r=${stamp}${process.env.QS ? "&" + process.env.QS : ""}#${mode === "frames" ? "frames=" + args : mode === "run" ? "run=" + args : mode}`;
const prof = `/private/tmp/orblab-t03-profile-${stamp}`;
const chrome = Bun.spawn(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", `--user-data-dir=${prof}`, "--autoplay-policy=no-user-gesture-required", "--enable-gpu", page], { stdout: "ignore", stderr: "ignore" });
const timer = setTimeout(() => { console.error("timed out"); finish("timeout"); }, +(process.env.TIMEOUT ?? 240) * 1000);
let result = "error"; try { result = await done; } finally { clearTimeout(timer); listen.stop(true); web.stop(true); chrome.kill(); await chrome.exited; await Bun.sleep(300); Bun.spawnSync(["rm", "-rf", prof]); }
console.log(JSON.stringify(got, null, 2)); if (result !== "ok") { console.log("result:", result); process.exit(1); }
