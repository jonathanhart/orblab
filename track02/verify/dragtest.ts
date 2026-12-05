// bun track02/verify/dragtest.ts: drives the site build's drag with REAL input events from a headless Chrome over the DevTools protocol (trusted pointer events, so setPointerCapture
// and touch-action behave as for a person). Needs `bun track02/build.ts --site --debug --no-pack`. Serves dist/ on a free port, prints what the page's drag state does, stops both.
const prof = `/private/tmp/orblab-t02-dragtest-${Date.now()}`, port = 9300 + Math.floor(Math.random() * 500);
const web = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: req => new Response(Bun.file(`${import.meta.dir}/../dist${new URL(req.url).pathname}`)) });
const chrome = Bun.spawn(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--enable-gpu", "--window-size=800,800", "about:blank"], { stdout: "ignore", stderr: "ignore" });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let ws!: WebSocket, id = 0; const wait = new Map<number, (v: any) => void>();
const guard = setTimeout(() => { console.error("timed out"); chrome.kill(); web.stop(true); process.exit(1); }, 240_000);
try {
  let tab: any;
  for (let i = 0; i < 50 && !tab; i++) { await sleep(200); try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t: any) => t.type == "page"); } catch {} }
  ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  ws.onmessage = e => { const m = JSON.parse(e.data as string); wait.get(m.id)?.(m.result); };
  const send = (method: string, params: object = {}) => new Promise<any>(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const state = async () => ((await send("Runtime.evaluate", { expression: "document.title" })).result.value as string).split(" ").map(Number); // lv: 0-2 X Y t, 3-5 forward, 6-8 up, 15 live, 16 last input, 17 pointer, 21 autopilot level, 22 time
  const mouse = (type: string, x: number, y: number, extra = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type == "mouseReleased" ? 0 : 1, clickCount: 1, ...extra });
  const ang = (a: number[], b: number[]) => Math.acos(Math.max(-1, Math.min(1, a[3] * b[3] + a[4] * b[4] + a[5] * b[5])));
  const f3 = (v: number) => v.toFixed(3);
  await send("Page.enable");
  // does a drag turn the view, at several moments of the piece, and after a lost capture (the pointer taken away without a pointerup)?
  for (const at of [20, 100, 200, 280]) {
    await send("Page.navigate", { url: `http://127.0.0.1:${web.port}/track02.site.debug.html?r=${Date.now()}#drag=${at}` }); await sleep(3500);
    const rect = JSON.parse((await send("Runtime.evaluate", { expression: "JSON.stringify(document.getElementById('c').getBoundingClientRect())" })).result.value);
    const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
    const drag = async (label: string) => {
      await mouse("mousePressed", cx, cy); await sleep(60); const s0 = await state();
      for (let i = 1; i <= 10; i++) { await mouse("mouseMoved", cx + 10 * i, cy - 5 * i); await sleep(16); }
      const s = await state(); await mouse("mouseReleased", cx + 100, cy - 50); await sleep(150);
      console.log(`t=${at} s ${label}: turned ${f3(ang(s0, s))} rad (expect ~0.5), pointer after release ${(await state())[17]}`);
    };
    await drag("first drag");
    await sleep(2500); await drag("second drag, 2.5 s later");
    // a lost capture: press, then take the capture away with no pointerup
    await mouse("mousePressed", cx, cy); await sleep(60);
    const rc = await send("Runtime.evaluate", { expression: "(()=>{const c=document.getElementById('c'),had=c.hasPointerCapture(1);c.releasePointerCapture(1);return had+' '+c.hasPointerCapture(1)})()" }); await mouse("mouseMoved", cx + 3, cy); await sleep(100);
    console.log(`t=${at} s after a lost capture: pointer ${(await state())[17]} (expect -1)`);
    await mouse("mouseReleased", cx, cy); await sleep(100); await drag("drag after the lost capture");
    // the button released where the page never hears (no pointerup, no capture event): the next move with no button ends the drag
    await mouse("mousePressed", cx, cy); await sleep(60); await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: cx + 5, y: cy, buttons: 0 }); await sleep(100);
    console.log(`t=${at} s after a missed release: pointer ${(await state())[17]} (expect -1)`); await mouse("mouseReleased", cx, cy); await sleep(100); await drag("drag after the missed release");
  }
  const rect = JSON.parse((await send("Runtime.evaluate", { expression: "JSON.stringify(document.getElementById('c').getBoundingClientRect())" })).result.value);
  const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
  const cursor = async () => (await send("Runtime.evaluate", { expression: "document.body.style.cursor" })).result.value;
  await mouse("mousePressed", cx, cy); await sleep(60); let s0 = await state();
  for (let i = 1; i <= 10; i++) { await mouse("mouseMoved", cx + 10 * i, cy - 5 * i); await sleep(16); }
  let s = await state(); console.log("held: cursor", await cursor(), "autopilot", f3(s[21]));
  await mouse("mouseReleased", cx + 100, cy - 50); await sleep(3000); const s3 = await state();
  console.log("3 s after release: turned from the held pose by", f3(ang(s, s3)), "rad (expect ~0: it keeps its orientation), moved", f3(Math.hypot(s3[0] - s[0], s3[1] - s[1], s3[2] - s[2])), "units, autopilot", f3(s3[21]));
  await sleep(10000); s = await state(); console.log("13 s after release: autopilot", f3(s[21]), "(expect ~0 until 12 s)");
  await sleep(6000); s = await state(); console.log("19 s after release: autopilot", f3(s[21]), "(expect rising)");
  await sleep(6000); s = await state(); console.log("25 s after release: autopilot", f3(s[21]), "(expect 1)");
  await mouse("mousePressed", cx, cy); await sleep(60); s = await state(); console.log("touched again: autopilot", f3(s[21]), "(expect 0 at once)"); await mouse("mouseReleased", cx, cy); await sleep(300);
  const y0 = (await state())[1]; await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: cx, y: cy, deltaX: 0, deltaY: -300 }); await sleep(100); const y1 = (await state())[1]; await sleep(2000);
  console.log("wheel up 300: altitude", f3(y0), "->", f3(y1), "; 2 s later", f3((await state())[1]), "(stays up)");
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx, y: cy, id: 1 }] }); await sleep(60); const t0 = await state();
  for (let i = 1; i <= 8; i++) { await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cx - 12 * i, y: cy + 6 * i, id: 1 }] }); await sleep(16); }
  s = await state(); console.log("touch drag: turned", f3(ang(t0, s)), "rad, pointer", s[17]);
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(500); console.log("touch released: pointer", (await state())[17]);
  // the dive: G (or space) held falls toward the nearest zero, and neither key skips to the credits
  await send("Page.navigate", { url: `http://127.0.0.1:${web.port}/track02.site.debug.html?r=${Date.now()}#drag=100` }); await sleep(3500);
  const key = (type: string, k: string) => send("Input.dispatchKeyEvent", { type, key: k, code: k == " " ? "Space" : "KeyG", text: type == "keyDown" ? k : undefined, windowsVirtualKeyCode: k == " " ? 32 : 71 });
  for (const k of ["g", " "]) {
    await mouse("mousePressed", cx, cy); await mouse("mouseReleased", cx, cy); await sleep(200); // a touch: the flight is live, the autopilot off
    let p = await state(); await sleep(2000); const idle = await state();
    const near = (v: number[]) => Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2]);
    await key("keyDown", k); await sleep(2000); const dv = await state(); await key("keyUp", k); await sleep(200);
    console.log(`dive key '${k === " " ? "space" : k}': 2 s idle |X| ${f3(Math.abs(p[0]))} -> ${f3(Math.abs(idle[0]))}; 2 s held |X| ${f3(Math.abs(idle[0]))} -> ${f3(Math.abs(dv[0]))} (expect shrinking toward the critical line), height ${f3(idle[1])} -> ${f3(dv[1])}; still on the picture: ${await send("Runtime.evaluate", { expression: "String(!document.getElementById('c').hidden)" }).then(r => r.result.value)} (expect true)`);
  }
} finally { clearTimeout(guard); ws?.close(); chrome.kill(); web.stop(true); await sleep(300); Bun.spawnSync(["rm", "-rf", prof]); }
