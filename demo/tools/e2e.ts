// bun demo/tools/e2e.ts [esc|natural]
// Clean up after this script only with `pkill -f track01-test-`: plain "track01-" also matches a real run of the demo.
// End to end through the real launcher and the real dist/track01.html, in a headless Chrome (so nothing takes over your
// screen), driven over the DevTools protocol: setup > Enter > loading > title card > playback > Esc > credits > DOS > quit.
// Screenshots go to demo/verify/shot-*.png; prints the launcher's exit code, whether Chrome is gone, and what it printed.
const dir = import.meta.dir + "/..", out = `${dir}/verify`, PORT = 9557, natural = Bun.argv[2] == "natural";
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const t0 = Date.now(), log = (s: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s] ${s}`);
const launcher = Bun.spawn([`${dir}/track01`], { env: { ...process.env, TRACK01_CHROME_FLAGS: `--remote-debugging-port=${PORT}` }, stdout: "pipe", stderr: "pipe" });
const printed = new Response(launcher.stdout).text();

let target: any;
for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t: any) => t.type == "page" && t.url.includes("127.0.0.1")); } catch {} }
if (!target) throw new Error("no page target");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => (ws.onopen = r));
let id = 0; const pending = new Map<number, (v: any) => void>();
ws.onmessage = m => { const d = JSON.parse(m.data as string); pending.get(d.id)?.(d.result ?? { error: d.error }); };
const cdp = (method: string, params = {}) => new Promise<any>(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const shot = async (name: string) => { let r = await cdp("Page.captureScreenshot", { format: "png" }); if (!r.data) { console.log("capture error", JSON.stringify(r)); await sleep(500); r = await cdp("Page.captureScreenshot", { format: "png" }); } await Bun.write(`${out}/shot-${name}.png`, Buffer.from(r.data, "base64")); log(`screenshot ${name}`); };
const key = async (k: string, code: number) => { for (const type of ["rawKeyDown", "keyUp"]) await cdp("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: code }); };
const ev = async (expr: string) => (await cdp("Runtime.evaluate", { expression: expr, returnByValue: true })).result.value;
const playing = () => ev("!document.getElementById('c').hidden");

await sleep(1500); await shot("1-setup");
{ // click START (cell 38,15 of the 80x25 text screen) with a real mouse event
  const r = await ev("(() => { const b = document.getElementById('k').getBoundingClientRect(); return [b.left + 38.5 / 80 * b.width, b.top + 15.5 / 25 * b.height]; })()");
  for (const type of ["mousePressed", "mouseReleased"]) await cdp("Input.dispatchMouseEvent", { type, x: r[0], y: r[1], button: "left", clickCount: 1 });
  log("clicked START at " + r.map(Math.round));
}
const tEnter = Date.now();
await sleep(2000); await shot("2-loading");
while (Date.now() - tEnter < 6500) await sleep(200);
if (!(await playing())) { await shot("3-intro"); await key(" ", 32); log("key at the title card"); }
while (!(await playing())) await sleep(200);
log("playing");
const tPlay = Date.now();
await sleep(process.env.SHORT ? 3000 : 20000); await shot("4-play");
if (natural) { while (await playing()) await sleep(1000); log("piece ended on its own"); }
else { await key("Escape", 27); log("Esc during playback"); if (process.env.SHORT) { for (let i = 0; i < 4; i++) { await sleep(1000); log(JSON.stringify(await ev("[document.getElementById('c').hidden, document.getElementById('k').hidden, document.visibilityState]"))); } } }
await sleep(5000); await shot("5-credits-mid");
await sleep(10000); await shot("5-credits-late");
await sleep(6000); await shot("6-dos");
log("waiting for the launcher to quit");
const code = await launcher.exited;
log(`launcher exited ${code}`);
await sleep(3000);
const alive = Bun.spawnSync(["pgrep", "-f", "user-data-dir=.*track01-test-"]).stdout.toString().trim();
console.log(`chrome processes left from the launcher's profile: ${alive ? alive.split("\n").length : 0}`);
const text = await printed;
await Bun.write(`${out}/launcher-stdout.ans`, text);
console.log(`terminal output: ${text.length} bytes, ${text.split("\n").length} lines; last lines:`);
console.log(text.split("\n").slice(-4).join("\n"));
process.exit(0);
