// bun demo/verify.ts check | frames [seconds,...] | perf | audio
// Opens the debug build in Chrome in a background tab (open -g, like tools/bounce.ts), through serve.ts
// (127.0.0.1:4321) so the page can fetch the take, and collects what the page posts to a tiny listener on 4322.
//   check   runs the headless sim, compares its notes with the take (6880/6880), times it, and sends the synthesised audio
//   frames  draws the demo at those instants (default 15,45,75) and writes demo/verify/demo-<t>.png
//   perf    ms per frame at each hex-field quality, where it goes, and at bigger backing stores
//   run [px]  the whole 90 s of picture on requestAnimationFrame (HEADLESS=1): frame-time percentiles and AA drops
// `audio` is part of `check`: it compares the page's audio with the reference stand-in synth WAV.
import { mkdir } from "node:fs/promises";

const SP = process.env.SERVE_PORT ?? 4321, LP = +(process.env.LISTEN_PORT ?? 4322); // SERVE_PORT / LISTEN_PORT: a second checkout can verify beside the first (serve.ts: PORT)
const stamp = Date.now(); // tells this run's page from any older tab still posting
const dir = import.meta.dir, root = `${dir}/..`, out = `${dir}/verify`;
const mode = Bun.argv[2] ?? "check", args = Bun.argv[3] ?? "15,45,75";
await mkdir(out, { recursive: true });

const run = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" });
let finish!: (v: unknown) => void;
const done = new Promise(r => (finish = r));
const got: Record<string, unknown> = {};
const frames = mode === "frames" ? args.split("@")[0].split(",") : [];

const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
const server = Bun.serve({
  hostname: "127.0.0.1", port: LP,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    const body = new Uint8Array(await req.arrayBuffer());
    const text = () => new TextDecoder().decode(body);
    if (url.pathname === "/check") { got.check = JSON.parse(text()); }
    else if (url.pathname === "/audio") { await Bun.write(`${out}/demo-audio.f32`, body); got.audio = body.length; }
    else if (url.pathname === "/frame") {
      const t = url.searchParams.get("t")!;
      await Bun.write(`${out}/demo-${t}.png`, Buffer.from(text(), "base64"));
      got["frame" + t] = true;
    }
    else if (url.pathname === "/play") got.play = JSON.parse(text());
    else if (url.pathname === "/perf") got.perf = JSON.parse(text());
    else if (url.pathname === "/error") { if (!text().includes(`r=${stamp}`)) console.error("(ignored an error from an older page)"); else { console.error("PAGE ERROR", text()); finish("error"); } }
    if (mode === "check" && got.check && got.audio) finish("ok");
    if (mode === "frames" && frames.every(t => got["frame" + t])) finish("ok");
    if ((mode === "perf" || mode === "run") && got.perf) finish("ok");
    if (mode === "play" && got.play) finish("ok");
    return new Response("ok", { headers: cors });
  },
});

// PAGE=site: the site build's debug page (demo/dist/track01.site.debug.html); QS=drag=0.6,-0.2 adds query parameters (the page reads them in debug builds only).
const page = `http://127.0.0.1:${SP}/demo/dist/track01.${process.env.PAGE == "site" ? "site." : ""}debug.html?r=${stamp}&lp=${LP}${process.env.QS ? "&" + process.env.QS : ""}#${mode === "frames" ? "frames=" + args : mode === "run" ? "run=" + (Bun.argv[3] ?? "480") : mode}`;
// HEADLESS=1: a separate headless Chrome with its own profile (never touches your windows); handy for timing, since a background tab is throttled.
const prof = `/private/tmp/orblab-verify-profile-${Date.now()}`;
let headless: ReturnType<typeof Bun.spawn> | undefined; // the headless Chrome, killed when the run ends
const o = process.env.HEADLESS
  ? (headless = Bun.spawn(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", "--user-data-dir=" + prof, "--autoplay-policy=no-user-gesture-required", "--enable-gpu", page], { stdout: "ignore", stderr: "ignore" }), { exitCode: 0, stderr: "" })
  : run(["open", "-g", "-a", "Google Chrome", page]);
if (o.exitCode) throw new Error("could not open Chrome: " + o.stderr);
const timer = setTimeout(() => { console.error("timed out waiting for the page"); finish("timeout"); }, 300_000);
const result = await done;
clearTimeout(timer);
server.stop(true);
headless?.kill();
if (!process.env.HEADLESS) run(["osascript", `${root}/tools/close-render-tabs.applescript`, "demo/dist/track01.debug.html"]);
console.log(result === "ok" ? "" : `result: ${result}`);
console.log(JSON.stringify(got, null, 2));
if (result !== "ok") process.exit(1);
