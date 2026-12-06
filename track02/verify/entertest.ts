// bun track02/verify/entertest.ts: in the real flow (setup, load, title, piece) checks that Enter restarts the piece from 0 and another key goes to the credits (window.__T, debug builds).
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
  const key = (k: string, code: number) => send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code: k, windowsVirtualKeyCode: code, text: k == "Enter" ? "\r" : k }).then(() => send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code: k, windowsVirtualKeyCode: code }));
  const val = async (e: string) => (await send("Runtime.evaluate", { expression: e })).result.value;
  for (let i = 0; i < 90 && !(await val("window.__bar&&window.__bar.length>0&&window.__bar.at(-1)[0]=='s'&&window.__bar.at(-1)[1]>.9")); i++) await sleep(500);
  await sleep(6000); await key("a", 65); // the title card: any key starts the piece
  await sleep(7000); const t1 = await val("window.__T");
  await key("Enter", 13); await sleep(1500); const t2 = await val("window.__T");
  console.log(`before Enter T=${(+t1).toFixed(2)} s; 1.5 s after Enter T=${(+t2).toFixed(2)} s (expect < 3: restarted from the beginning)`);
  await key("x", 88); await sleep(1500);
  console.log("after another key: picture hidden =", await val("document.getElementById('c').hidden"), "(expect true: the credits)");
} finally { clearTimeout(guard); ws?.close(); chrome.kill(); await chrome.exited; await sleep(300); Bun.spawnSync(["rm", "-rf", prof]); web.stop(true); }
