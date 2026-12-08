// bun demo/tools/video.ts [fps] [px] [out.mp4]      (defaults 60, 1080, takes/synja-01.mp4)
// Renders Track 01 to a video: the title card (4 s), the 90 s piece and the credits (8 s), like track02/tools/video.ts. Every frame of the piece
// is drawn at its exact instant in a headless Chrome (the debug build, #video) and streamed as a JPEG straight into ffmpeg (no frames on disk);
// the page also posts the piece's sound, the same 90 s it plays. The title card and the credits are the ANSI art (demo/tools/ans2png.ts).
// Needs: bun demo/build.ts --debug (for dist/track01.debug.html), ffmpeg.
import { mkdir, rm } from "node:fs/promises";
const dir = import.meta.dir + "/..", root = dir + "/..", stamp = Date.now(), SR = 48000;
const fps = +(Bun.argv[2] ?? 60), px = +(Bun.argv[3] ?? 1080), out = Bun.argv[4] ?? `${root}/takes/synja-01.mp4`;
const tmp = `/private/tmp/orblab-t01-video-${stamp}`, prof = `/private/tmp/orblab-t01-vprofile-${stamp}`;
await mkdir(tmp, { recursive: true }); await mkdir(out.replace(/\/[^/]+$/, ""), { recursive: true });
let chrome: ReturnType<typeof Bun.spawn> | undefined, listen: ReturnType<typeof Bun.serve> | undefined, web: ReturnType<typeof Bun.serve> | undefined;
try {
  // 1. the picture: JPEGs into ffmpeg as they arrive; the sound arrives first, as raw floats
  const enc = Bun.spawn(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", `${tmp}/picture.mp4`], { stdin: "pipe", stderr: "inherit" });
  let frames = 0, last = performance.now(), finish!: (v: string) => void; const done = new Promise<string>(r => (finish = r));
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  listen = Bun.serve({ hostname: "127.0.0.1", port: 4322, async fetch(req) {
    const url = new URL(req.url); if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (url.pathname === "/vframe") {
      enc.stdin.write(Buffer.from(await req.text(), "base64")); await enc.stdin.flush(); frames++;
      if (frames % (fps * 10) === 0) { const now = performance.now(); console.log(`${frames / fps} s rendered (${((now - last) / (fps * 10)).toFixed(1)} ms/frame)`); last = now; }
    } else if (url.pathname === "/audio") {
      const f = new Float32Array(await req.arrayBuffer()), n = f.length >> 1, pcm = new Int16Array(2 * n);
      for (let i = 0; i < n; i++) { pcm[2 * i] = Math.round(Math.max(-1, Math.min(1, f[i])) * 32767); pcm[2 * i + 1] = Math.round(Math.max(-1, Math.min(1, f[n + i])) * 32767); }
      const hd = new DataView(new ArrayBuffer(44)), w = (o: number, s: string) => [...s].forEach((c, i) => hd.setUint8(o + i, c.charCodeAt(0)));
      w(0, "RIFF"); hd.setUint32(4, 36 + pcm.byteLength, true); w(8, "WAVEfmt "); hd.setUint32(16, 16, true); hd.setUint16(20, 1, true); hd.setUint16(22, 2, true);
      hd.setUint32(24, SR, true); hd.setUint32(28, SR * 4, true); hd.setUint16(32, 4, true); hd.setUint16(34, 16, true); w(36, "data"); hd.setUint32(40, pcm.byteLength, true);
      await Bun.write(`${tmp}/sound.wav`, Buffer.concat([Buffer.from(hd.buffer), Buffer.from(pcm.buffer)])); console.log(`sound: ${(n / SR).toFixed(1)} s`);
    } else if (url.pathname === "/error") { console.error("PAGE ERROR", await req.text()); finish("error"); }
    else if (url.pathname === "/vdone") finish("ok");
    return new Response("ok", { headers: cors });
  } });
  // the page fetches the take from /tracks/01/, so the server's root is the repo's
  web = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: async req => { const f = Bun.file(`${root}${new URL(req.url).pathname}`); return (await f.exists()) ? new Response(f) : new Response("", { status: 404 }); } });
  const page = `http://127.0.0.1:${web.port}/demo/dist/track01.debug.html?r=${stamp}#video=${fps}@${px}`;
  chrome = Bun.spawn(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", `--user-data-dir=${prof}`, "--enable-gpu", page], { stdout: "ignore", stderr: "ignore" });
  const timer = setTimeout(() => finish("timeout"), 3 * 3600 * 1000);
  const result = await done; clearTimeout(timer);
  enc.stdin.end(); await enc.exited;
  if (result !== "ok") throw new Error(result);
  console.log(`${frames} frames`);

  // 2. title card, the piece, the credits
  Bun.spawnSync(["bun", `${dir}/tools/ans2png.ts`, `${dir}/intro.utf8.ans`, `${tmp}/intro.png`]);
  Bun.spawnSync(["bun", `${dir}/tools/ans2png.ts`, `${dir}/credits.utf8.ans`, `${tmp}/credits.png`]);
  const fit = `scale=${px}:${px}:force_original_aspect_ratio=decrease:flags=neighbor,pad=${px}:${px}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,fps=${fps},format=yuv420p`;
  const f = Bun.spawnSync(["ffmpeg", "-loglevel", "error", "-y",
    "-loop", "1", "-t", "4", "-i", `${tmp}/intro.png`, "-i", `${tmp}/picture.mp4`, "-i", `${tmp}/sound.wav`, "-loop", "1", "-t", "8", "-i", `${tmp}/credits.png`,
    "-f", "lavfi", "-t", "4", "-i", `anullsrc=r=${SR}:cl=stereo`, "-f", "lavfi", "-t", "8", "-i", `anullsrc=r=${SR}:cl=stereo`,
    "-filter_complex", `[0:v]${fit}[a];[1:v]setsar=1,format=yuv420p[b];[3:v]${fit}[c];[2:a]atrim=0:${frames / fps},asetpts=PTS-STARTPTS[s];[a][4:a][b][s][c][5:a]concat=n=3:v=1:a=1[v][au]`,
    "-map", "[v]", "-map", "[au]", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", out], { stderr: "inherit" });
  if (f.exitCode) throw new Error("ffmpeg concat failed");
  console.log(`wrote ${out}`);
} finally {
  listen?.stop(true); web?.stop(true); if (chrome) { chrome.kill(); await chrome.exited; }
  await Bun.sleep(300); await rm(prof, { recursive: true, force: true }); await rm(tmp, { recursive: true, force: true });
}
