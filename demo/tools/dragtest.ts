// bun demo/tools/dragtest.ts: drives the site build's drag with REAL input events from a headless Chrome over the DevTools protocol
// (Input.dispatchMouseEvent / dispatchTouchEvent produce trusted pointer events, so setPointerCapture and touch-action behave as for a person).
// Needs `bun demo/build.ts --site --debug --no-pack` and `bun serve.ts` running. Prints what the page's drag state does.
const prof = `/private/tmp/orblab-dragtest-${Date.now()}`, port = 9300 + Math.floor(Math.random() * 500);
const chrome = Bun.spawn(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--enable-gpu", "--window-size=800,800", "about:blank"], { stdout: "ignore", stderr: "ignore" });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let ws!: WebSocket, id = 0; const wait = new Map<number, (v: any) => void>();
try {
  let tab: any;
  for (let i = 0; i < 50 && !tab; i++) { await sleep(200); try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t: any) => t.type == "page"); } catch {} }
  ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  ws.onmessage = e => { const m = JSON.parse(e.data as string); wait.get(m.id)?.(m.result); };
  const send = (method: string, params: object = {}) => new Promise<any>(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const state = async () => (await send("Runtime.evaluate", { expression: "document.title" })).result.value as string;
  const num = (s: string) => s.split(" ").map(Number);
  await send("Page.enable"); await send("Page.navigate", { url: `http://127.0.0.1:4321/demo/dist/track01.site.debug.html?r=${Date.now()}#drag` });
  await sleep(2500);
  const rect = JSON.parse((await send("Runtime.evaluate", { expression: "JSON.stringify(document.getElementById('c').getBoundingClientRect())" })).result.value);
  const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
  console.log("canvas", Math.round(rect.width), "px wide; start", await state());
  const mouse = (type: string, x: number, y: number, extra = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type == "mouseReleased" ? 0 : 1, clickCount: 1, ...extra });
  // 1. mouse drag right 100 px and up 50 px
  await mouse("mousePressed", cx, cy); await sleep(50);
  for (let i = 1; i <= 10; i++) { await mouse("mouseMoved", cx + 10 * i, cy - 5 * i); await sleep(16); }
  const held = num(await state()); console.log("mouse, held after +100px right, 50px up: yaw", held[0], "pitch", held[1], "pointer", held[4], " (expect yaw<0: right takes the near ground right; pitch>0: up looks toward the horizon)");
  await mouse("mouseReleased", cx + 100, cy - 50); await sleep(300);
  const mid = num(await state()); console.log("0.3 s after release: yaw", mid[0], "pitch", mid[1], "pointer", mid[4]);
  await sleep(1700); const end = num(await state()); console.log("2.0 s after release: yaw", end[0], "pitch", end[1]);
  // 2. clamps: a huge drag
  await mouse("mousePressed", cx, cy); for (let i = 1; i <= 20; i++) { await mouse("mouseMoved", cx - 60 * i, cy + 40 * i); await sleep(8); }
  const big = num(await state()); console.log("huge drag left/down: yaw", big[0], "pitch", big[1], "(clamps: yaw within +-1.3, pitch within -0.5..0.4)");
  await mouse("mouseReleased", cx, cy); await sleep(2200);
  // 3. touch drag
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx, y: cy, id: 1 }] }); await sleep(50);
  for (let i = 1; i <= 8; i++) { await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cx - 12 * i, y: cy + 6 * i, id: 1 }] }); await sleep(16); }
  const t = num(await state()); console.log("touch, held after 96 px left, 48 px down: yaw", t[0], "pitch", t[1], "pointer", t[4]);
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(2200);
  const te = num(await state()); console.log("touch, 2.2 s after release: yaw", te[0], "pitch", te[1], "pointer", te[4]);
} finally { ws?.close(); chrome.kill(); await sleep(300); Bun.spawnSync(["rm", "-rf", prof]); }
