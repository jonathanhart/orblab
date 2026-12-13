// bun track05/tools/video.ts [seconds] [fps] [WxH] [out.mp4]      (defaults 250 = one sweep, 30, 1920x1080, takes/synja-05-4.27.mp4)
// Renders Track 05 to a video: every frame drawn at its exact instant in a headless Chrome (the debug build, #video), streamed as JPEGs
// straight into ffmpeg (no frames on disk); the music is the same synth run here in bun from the same puzzles, so picture and sound agree
// to the sample. The end card for Enzo fades up over the last 4 s, the sound out over the last 3 (the piece itself never ends). Frames are drawn at SS (default 1) times the size, scaled down
// (lanczos) when SS > 1. Needs: bun track05/build.ts, ffmpeg.
import { mkdir, rm } from "node:fs/promises";
import { Synth, SR, CHN } from "../src/music";
import { setSeed } from "../src/score";
const dir = import.meta.dir + "/..", root = dir + "/..", stamp = Date.now();
const SEED = +(process.env.SEED ?? 1), SS = +(process.env.SS ?? 1), secs = +(Bun.argv[2] ?? 176), fps = +(Bun.argv[3] ?? 30), [pw, ph] = (Bun.argv[4] ?? "1920x1080").split("x").map(Number), out = Bun.argv[5] ?? `${root}/takes/synja-05-4.27.mp4`;
const tmp = `/private/tmp/orblab-t05-video-${stamp}`, prof = `/private/tmp/orblab-t05-vprofile-${stamp}`;
await mkdir(tmp, { recursive: true }); await mkdir(out.replace(/\/[^/]+$/, ""), { recursive: true });
let chrome: ReturnType<typeof Bun.spawn> | undefined, listen: ReturnType<typeof Bun.serve> | undefined, web: ReturnType<typeof Bun.serve> | undefined;
try {
  // 1. the sound (puzzle SEED, default 1)
  setSeed(SEED);
  const n = Math.ceil(secs * SR / CHN), sy = new Synth(0), L = new Float32Array(CHN), R = new Float32Array(CHN), pcm = new Int16Array(n * CHN * 2);
  for (let i = 0; i < n; i++) { sy.render(L, R); for (let j = 0; j < CHN; j++) { pcm[(i * CHN + j) * 2] = Math.max(-1, Math.min(1, L[j])) * 32767; pcm[(i * CHN + j) * 2 + 1] = Math.max(-1, Math.min(1, R[j])) * 32767; } }
  const hd = new DataView(new ArrayBuffer(44)), w = (o: number, x: string) => [...x].forEach((c, i) => hd.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); hd.setUint32(4, 36 + pcm.byteLength, true); w(8, "WAVEfmt "); hd.setUint32(16, 16, true); hd.setUint16(20, 1, true); hd.setUint16(22, 2, true); hd.setUint32(24, SR, true); hd.setUint32(28, SR * 4, true); hd.setUint16(32, 4, true); hd.setUint16(34, 16, true); w(36, "data"); hd.setUint32(40, pcm.byteLength, true);
  await Bun.write(`${tmp}/sound.wav`, new Blob([hd, pcm])); console.log(`sound: ${secs} s`);
  // 2. the picture: JPEGs into ffmpeg as they arrive
  const enc = Bun.spawn(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-", "-i", `${tmp}/sound.wav`,
    "-vf", `scale=${pw}:${ph}:flags=lanczos`, "-af", `atrim=0:${secs},afade=t=out:st=${secs - 3}:d=3`,
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", "-shortest", out], { stdin: "pipe", stderr: "inherit" });
  let frames = 0, last = performance.now(), finish!: (v: string) => void; const done = new Promise<string>(r => (finish = r));
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  listen = Bun.serve({ hostname: "127.0.0.1", port: 4322, async fetch(req) {
    const url = new URL(req.url); if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (url.pathname === "/vframe") { enc.stdin.write(Buffer.from(await req.text(), "base64")); await enc.stdin.flush(); frames++;
      if (frames % (fps * 10) === 0) { const now = performance.now(); console.log(`${frames / fps} s rendered (${((now - last) / (fps * 10)).toFixed(1)} ms/frame)`); last = now; } }
    else if (url.pathname === "/error") { console.error("PAGE ERROR", await req.text()); finish("error"); }
    else if (url.pathname === "/vdone") finish("ok");
    return new Response("ok", { headers: cors });
  } });
  web = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: async req => { const f = Bun.file(`${dir}/dist${new URL(req.url).pathname}`); return (await f.exists()) ? new Response(f) : new Response("", { status: 404 }); } });
  chrome = Bun.spawn(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", `--user-data-dir=${prof}`, "--enable-gpu", process.env.REELS ? "--window-size=1920,1080" : `--window-size=${pw},${ph}`,
    `http://127.0.0.1:${web.port}/track05.debug.html?r=${stamp}&seed=${SEED}#video=${fps}@${pw * SS}x${ph * SS}@${secs}${process.env.REELS ? "@reels" : ""}`], { stdout: "ignore", stderr: "ignore" });
  const timer = setTimeout(() => finish("timeout"), 3 * 3600 * 1000);
  const result = await done; clearTimeout(timer);
  enc.stdin.end(); await enc.exited;
  if (result !== "ok") throw new Error(result);
  console.log(`${frames} frames; wrote ${out}`);
} finally {
  listen?.stop(true); web?.stop(true); if (chrome) { chrome.kill(); await chrome.exited; }
  await Bun.sleep(300); await rm(prof, { recursive: true, force: true }); await rm(tmp, { recursive: true, force: true });
}
