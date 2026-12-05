// bun track02/verify/loadertest.ts: opens the debug site build in headless Chrome, presses Enter at the setup screen, and prints the loading bar's progress values with timestamps
// (window.__bar, filled by compose() in debug builds) to show the bar moves steadily and never sits still. Needs `bun track02/build.ts --site --debug --no-pack`. Cleans its profile.
const prof = `/private/tmp/orblab-t02-loadertest-${Date.now()}`, port = 9300 + Math.floor(Math.random() * 500);
const web = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: req => new Response(Bun.file(`${import.meta.dir}/../dist${new URL(req.url).pathname}`)) });
const chrome = Bun.spawn(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--enable-gpu", "--autoplay-policy=no-user-gesture-required", "--window-size=800,800", "about:blank"], { stdout: "ignore", stderr: "ignore" });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let ws!: WebSocket, id = 0; const wait = new Map<number, (v: any) => void>();
const guard = setTimeout(() => { console.error("timed out"); chrome.kill(); web.stop(true); process.exit(1); }, 120_000);
try {
  let tab: any;
  for (let i = 0; i < 50 && !tab; i++) { await sleep(200); try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t: any) => t.type == "page"); } catch {} }
  ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  ws.onmessage = e => { const m = JSON.parse(e.data as string); wait.get(m.id)?.(m.result); };
  const send = (method: string, params: object = {}) => new Promise<any>(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send("Page.enable");
  await send("Page.navigate", { url: `http://127.0.0.1:${web.port}/track02.site.debug.html?r=${Date.now()}` }); await sleep(2500);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  let bars: any[] = [];
  for (let i = 0; i < 80; i++) { await sleep(500); bars = JSON.parse((await send("Runtime.evaluate", { expression: "JSON.stringify(window.__bar||[])" })).result.value); if (bars.some(b => b[0] == "s" && b[1] >= 1) || bars.filter(b => b[0] == "s").length && !(i % 1000)) { } if (bars.length && bars[bars.length - 1][0] == "s" && bars[bars.length - 1][1] > .99) break; }
  let maxGap = 0; for (let i = 1; i < bars.length; i++) maxGap = Math.max(maxGap, bars[i][2] - bars[i - 1][2]);
  const z = bars.filter(b => b[0] == "z"), s = bars.filter(b => b[0] == "s");
  console.log(`zeros bar: ${z.length} updates, ${z[0]?.[1]} -> ${z.at(-1)?.[1]}, ${z.length ? z.at(-1)[2] - z[0][2] : 0} ms`);
  console.log(`sound bar: ${s.length} updates, ${s[0]?.[1]} -> ${s.at(-1)?.[1]}, ${s.length ? s.at(-1)[2] - s[0][2] : 0} ms`);
  console.log(`longest gap between bar updates: ${maxGap} ms`);
  console.log("values:", bars.map(b => b[0] + b[1]).filter((_, i) => i % Math.ceil(bars.length / 40) == 0).join(" "));
} finally { clearTimeout(guard); ws?.close(); chrome.kill(); await chrome.exited; await sleep(300); Bun.spawnSync(["rm", "-rf", prof]); web.stop(true); }
