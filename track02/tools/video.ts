// bun track02/tools/video.ts [fps] [px] [end] [out.mp4]      (defaults 60, 1080, the whole piece, takes/synja-02-zeta-seeking-zero.mp4)
// Renders Track 02 to a video the way synja.com/02 plays it: the site flight (its dives into zeros, the celebrations, the rare zeros' shimmer), every frame drawn at its exact
// instant in a headless Chrome (the debug site build, #video), streamed as JPEGs straight into ffmpeg (no frames on disk). The sound is the piece (verify/bounce.ts) with the
// celebration and shimmer dings mixed in at the moments the page played them. Then the title screen (4 s) in front and the credits (8 s) behind, both from the ANSI art.
// Needs: bun track02/build.ts --site --debug (for dist/track02.site.debug.html), ffmpeg.
import { mkdir, rm } from "node:fs/promises";
const dir = import.meta.dir + "/..", root = dir + "/..", stamp = Date.now();
const fps = +(Bun.argv[2] ?? 60), px = +(Bun.argv[3] ?? 1080), end = Bun.argv[4] ?? "", out = Bun.argv[5] ?? `${root}/takes/synja-02-zeta-seeking-zero.mp4`;
const tmp = `/private/tmp/orblab-t02-video-${stamp}`, prof = `/private/tmp/orblab-t02-vprofile-${stamp}`;
await mkdir(tmp, { recursive: true }); await mkdir(out.replace(/\/[^/]+$/, ""), { recursive: true });
const SR = 44100;

let chrome: ReturnType<typeof Bun.spawn> | undefined, listen: ReturnType<typeof Bun.serve> | undefined, web: ReturnType<typeof Bun.serve> | undefined;
try {
  // 1. the picture: JPEGs into ffmpeg as they arrive
  const enc = Bun.spawn(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", `${tmp}/picture.mp4`], { stdin: "pipe", stderr: "inherit" });
  const dings: [number, Float32Array][] = [];
  let frames = 0, last = performance.now(), finish!: (v: string) => void; const done = new Promise<string>(r => (finish = r));
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  listen = Bun.serve({ hostname: "127.0.0.1", port: 4322, async fetch(req) {
    const url = new URL(req.url); if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (url.pathname === "/vframe") {
      enc.stdin.write(Buffer.from(await req.text(), "base64")); await enc.stdin.flush(); frames++;
      if (frames % (fps * 10) === 0) { const now = performance.now(); console.log(`${frames / fps} s rendered (${((now - last) / (fps * 10)).toFixed(1)} ms/frame)`); last = now; }
    } else if (url.pathname === "/ding") { const t = +url.searchParams.get("t")!; dings.push([t, new Float32Array(await req.arrayBuffer())]); console.log(`ding at ${t.toFixed(2)} s`); }
    else if (url.pathname === "/error") { console.error("PAGE ERROR", await req.text()); finish("error"); }
    else if (url.pathname === "/vdone") finish("ok");
    else if (url.pathname === "/log") console.log(await req.text());
    return new Response("ok", { headers: cors });
  } });
  web = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: async req => { const f = Bun.file(`${dir}/dist${new URL(req.url).pathname}`); return (await f.exists()) ? new Response(f) : new Response("", { status: 404 }); } });
  const page = `http://127.0.0.1:${web.port}/track02.site.debug.html?r=${stamp}#video=${fps}@${px}${end ? "@" + end : ""}`;
  chrome = Bun.spawn(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", `--user-data-dir=${prof}`, "--autoplay-policy=no-user-gesture-required", "--enable-gpu", page], { stdout: "ignore", stderr: "ignore" });
  const timer = setTimeout(() => finish("timeout"), 3 * 3600 * 1000);
  const result = await done; clearTimeout(timer);
  enc.stdin.end(); await enc.exited;
  if (result !== "ok") throw new Error(result);
  console.log(`${frames} frames, ${dings.length} dings`);

  // 2. the sound: the piece plus the dings
  const wav = Buffer.from(await Bun.file(`${dir}/verify/track02.wav`).arrayBuffer()), pcm = new Int16Array(wav.buffer, wav.byteOffset + 44, (wav.length - 44) >> 1), n = pcm.length >> 1;
  const mix = new Float32Array(pcm.length); for (let i = 0; i < pcm.length; i++) mix[i] = pcm[i] / 32767;
  for (const [t, f] of dings) { const m = f.length >> 1, o = Math.round(t * SR); for (let q = 0; q < m && o + q < n; q++) { mix[2 * (o + q)] += f[q]; mix[2 * (o + q) + 1] += f[m + q]; } }
  const o16 = new Int16Array(mix.length); for (let i = 0; i < mix.length; i++) o16[i] = Math.round(Math.tanh(mix[i]) * 32767);
  const hd = Buffer.from(wav.subarray(0, 44)); await Bun.write(`${tmp}/sound.wav`, Buffer.concat([hd, Buffer.from(o16.buffer)]));

  // 3. title screen, the piece, the credits
  Bun.spawnSync(["bun", `${root}/demo/tools/ans2png.ts`, `${dir}/dist/intro.utf8.ans`, `${tmp}/intro.png`]);
  Bun.spawnSync(["bun", `${root}/demo/tools/ans2png.ts`, `${dir}/dist/credits.utf8.ans`, `${tmp}/credits.png`]);
  const fit = `scale=${px}:${px}:force_original_aspect_ratio=decrease:flags=neighbor,pad=${px}:${px}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,fps=${fps},format=yuv420p`;
  const f = Bun.spawnSync(["ffmpeg", "-loglevel", "error", "-y",
    "-loop", "1", "-t", "4", "-i", `${tmp}/intro.png`, "-i", `${tmp}/picture.mp4`, "-i", `${tmp}/sound.wav`, "-loop", "1", "-t", "8", "-i", `${tmp}/credits.png`,
    "-f", "lavfi", "-t", "4", "-i", `anullsrc=r=${SR}:cl=stereo`, "-f", "lavfi", "-t", "8", "-i", `anullsrc=r=${SR}:cl=stereo`,
    "-filter_complex", `[0:v]${fit}[a];[1:v]setsar=1,format=yuv420p[b];[3:v]${fit}[c];[2:a]atrim=0:${frames / fps},asetpts=PTS-STARTPTS[s];[a][4:a][b][s][c][5:a]concat=n=3:v=1:a=1[v][au]`,
    "-map", "[v]", "-map", "[au]", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", out], { stderr: "inherit" });
  if (f.exitCode) throw new Error("ffmpeg concat failed");
  console.log(`wrote ${out}`);
} finally {
  listen?.stop(true); web?.stop(true); if (chrome) { chrome.kill(); await chrome.exited; }
  await Bun.sleep(300); await rm(prof, { recursive: true, force: true }); await rm(tmp, { recursive: true, force: true });
}
