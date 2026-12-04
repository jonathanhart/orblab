// One command from a recorded take to a shareable, synced MP4.
//   bun tools/bounce.ts <take name | takes/<take>.json> [--fps 30] [--length <seconds>]
// --length longer than the take extends it: takes/<take>-<n>s.json replays the take and keeps the
// sim running past where the recording stopped, with the last knob settings; the recorded part
// is checked to still play exactly as recorded.
//
// 1. video: Chrome replays the take from its seed and knob log and streams each frame here,
//    straight into ffmpeg; nothing is screen-recorded. The replay also hands back its notes.
// 2. take → .mid + timeline (tools/take2mid.ts), with per-note pan as CC10
// 3. audio: takes/<take>.wav if you bounced it from Logic (bounce from bar 1, sync track on),
//    otherwise a stand-in rendered from the same notes (tools/synth.ts), in stereo
// 4. sync check on the audio: both sync clicks found where the timeline says, same offset at
//    the start and the end (no drift)
// 5. mux: audio cut at the take's first sample, video frame 0 = take time 0, 1080×1920 H.264 +
//    AAC 48 kHz, -14 LUFS, BT.709, faststart
import { takeToMidi, type Take } from "./take2mid";
import { renderTakeAudio, wav } from "./synth";
import { rename } from "node:fs/promises";

const root = `${import.meta.dir}/..`;
const arg = Bun.argv[2];
if (!arg) { console.error("usage: bun tools/bounce.ts <take> [--fps 30] [--length <seconds>]"); process.exit(1); }
let name = arg.replace(/^.*\//, "").replace(/\.json$/, "");
const PREVIEW = Bun.argv.includes("--preview"); // 1 ray per pixel on the hex field: ~4× faster, rougher edges
const lenAt = Bun.argv.indexOf("--length"), LENGTH = lenAt > 0 ? Number(Bun.argv[lenAt + 1]) : 0;
const fpsAt = Bun.argv.indexOf("--fps"), FPS = fpsAt > 0 ? Number(Bun.argv[fpsAt + 1]) : 30;
if (LENGTH) {
  const src: Take = await Bun.file(`${root}/takes/${name}.json`).json();
  if (LENGTH * src.tickHz > src.ticks) {
    const ext = `${name}-${LENGTH}s`, cutSample = Math.round(src.ticks / src.tickHz * src.sampleRate);
    await Bun.write(`${root}/takes/${ext}.json`, JSON.stringify({ ...src, name: ext, ticks: Math.round(LENGTH * src.tickHz),
      extendedFrom: { name, ticks: src.ticks, cutSample } }));
    console.log(`0 extend   ${name} (${(src.ticks / src.tickHz).toFixed(1)}s) → ${ext} (${LENGTH}s)`);
    name = ext;
  }
}
const base = `${root}/takes/${name}`;
const OUT = { w: 1080, h: 1920 };
const MAX_GAP_SEC = 2; // longest silence allowed inside a take before the bounce calls it broken

const run = async (cmd: string[], input?: Uint8Array) => {
  const p = Bun.spawn(cmd, { stdin: input ? "pipe" : "ignore", stdout: "pipe", stderr: "pipe" });
  if (input) { p.stdin!.write(input); p.stdin!.end(); }
  const [out, err, code] = await Promise.all([new Response(p.stdout).arrayBuffer(), new Response(p.stderr).text(), p.exited]);
  if (code !== 0) throw new Error(`${cmd[0]} exited ${code}\n${err.slice(-2000)}`);
  return { out: new Uint8Array(out), err };
};

const tk: Take = await Bun.file(`${base}.json`).json();

// ---------- 1. video: Chrome replays the take, frames stream into ffmpeg ----------
const rawVideo = `${base}${PREVIEW ? ".preview" : ""}.video.mp4`;
let ff: ReturnType<typeof Bun.spawn> | null = null, frameBytes = 0, got = 0, expected = 0;
let done!: (v: { sent: number; hash: string; notesOk: boolean; notes: Take["notes"] }) => void, fail!: (e: Error) => void;
const rendered = new Promise<{ sent: number; hash: string; notesOk: boolean; notes: Take["notes"] }>((res, rej) => { done = res; fail = rej; });
const server = Bun.serve({
  hostname: "127.0.0.1", port: 0,
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (req.method === "POST" && path === "/render/start") {
      const m = await req.json() as { take: string; w: number; h: number; fps: number; frames: number };
      frameBytes = m.w * m.h * 4; expected = m.frames;
      ff = Bun.spawn(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${m.w}x${m.h}`, "-r", String(m.fps), "-i", "-",
        "-c:v", "libx264", "-preset", "fast", "-crf", "12", "-pix_fmt", "yuv444p", rawVideo], { stdin: "pipe", stderr: "inherit" });
      return new Response("ok");
    }
    if (req.method === "POST" && path === "/render/frame") {
      const buf = new Uint8Array(await req.arrayBuffer());
      if (!ff || buf.length !== frameBytes) return new Response("bad frame", { status: 400 });
      const sink = ff.stdin as import("bun").FileSink;
      sink.write(buf); await sink.flush(); // flush per frame: ffmpeg's pace is the page's pace
      lastFrame = Date.now();
      if (++got % 60 === 0) process.stdout.write(`\r1 video    ${got}/${expected} frames`);
      return new Response("ok");
    }
    if (req.method === "POST" && path === "/render/fail") {
      fail(new Error("the render page hit an error:\n" + (await req.text()).slice(0, 1500)));
      return new Response("ok");
    }
    if (req.method === "POST" && path === "/render/end") {
      const m = await req.json() as { sent: number; hash: string; notesOk: boolean; notes: Take["notes"] };
      (ff!.stdin as import("bun").FileSink).end();
      const code = await ff!.exited;
      code === 0 ? done(m) : fail(new Error(`ffmpeg exited ${code}`));
      return new Response("ok");
    }
    const file = Bun.file(`${root}/${path === "/" ? "index.html" : path.slice(1)}`);
    return (await file.exists()) ? new Response(file) : new Response("not found", { status: 404 });
  },
});
// A fresh tab in the background; rendering is driven by fetch, not animation frames, so it runs unfocused.
const url = `http://127.0.0.1:${server.port}/?r=${Date.now()}#render=${name}&fps=${FPS}${PREVIEW ? "&aa=1" : ""}`;
await run(["open", "-g", "-a", "Google Chrome", url]);
// Give up only if the page stalls (no frame for 2 minutes), not after a fixed time: long takes
// legitimately take a long time.
let lastFrame = Date.now();
const timeout = setInterval(() => { if (Date.now() - lastFrame > 120_000) fail(new Error(`render stalled: no frame for 2 minutes at ${got}/${expected} (is Chrome open?)`)); }, 5000);
const r = await rendered;
clearInterval(timeout);
const port = server.port; // read before stop(): a stopped server no longer reports its port
server.stop();
// Close the render tab: left open, it keeps running the orb and the shader in the background.
await run(["osascript", `${import.meta.dir}/close-render-tabs.applescript`, `127.0.0.1:${port}/`]).catch(e => console.error("couldn't close the render tab:", e.message));
console.log(`\r1 video    ${r.sent}/${expected} frames from Chrome, replay hash ${r.hash}, notes ${r.notes.length}/${tk.notes.length} ${r.notesOk ? "MATCH" : "MISMATCH"}`);

// The replay's notes are the take's notes regenerated by the same sim. When a take predates a
// field the sim now logs (like pan), the replay fills it in, so old takes pick up new features.
// A take recorded before a feature existed (its start state lacks that knob) can't replay note
// for note once the feature feeds back into the music (e.g. the orb hears the kick, which changes
// which beads cross). Such a take is re-performed by the current sim, and the output says so.
// A song take (tools/song.ts) is the orb performing a recording: no notes of its own to check,
// no MIDI, and the audio is the recording itself, from its first sample.
const song = (tk as Take & { song?: { audio: string } }).song;
const newer = Object.keys(r.startS).filter(k => !(k in tk.start.S) && k !== "t" && k !== "playing");
if (song) r.notesOk = true;
else if (!r.notesOk && newer.length) {
  console.log(`  note      ${name} predates ${newer.join(", ")}: re-performed by the current sim, not note for note`);
  r.notesOk = true;
}
if (!song && r.notesOk && (r.notes.length !== tk.notes.length || r.notes.some((n, i) => n.length > tk.notes[i].length))) {
  tk.notes = r.notes;
  for (const k in r.startS) if (!(k in tk.start.S) && k !== "t" && k !== "playing") tk.start.S[k] = r.startS[k];
  await Bun.write(`${base}.json`, JSON.stringify(tk));
  console.log(`  upgraded  ${name}.json with what the sim now plays (pan, bass)`);
}

const takeSec = tk.ticks / tk.tickHz;
let wavPath = "", audioStartSec = 0, audioSR = tk.sampleRate;
if (song) {
  wavPath = `${root}/${song.audio}`;
  console.log(`3 audio    ${song.audio}  ← the recording (song mode: no MIDI, no sync clicks)`);
} else {
// ---------- 2. MIDI + timeline ----------
const { midi, timeline: tl } = takeToMidi(tk);
await Bun.write(`${base}.mid`, midi);
await Bun.write(`${base}.timeline.json`, JSON.stringify(tl, null, 2));
console.log(`2 midi     ${name}.mid  ${tk.notes.length} notes, ${takeSec.toFixed(2)}s at ${tl.tempo} BPM`);

// ---------- 3. audio ----------
wavPath = `${base}.wav`; let audioSource = "Logic bounce";
if (!(await Bun.file(wavPath).exists())) {
  wavPath = `${base}.synth.wav`; audioSource = "stand-in synth (no takes/" + name + ".wav from Logic yet)";
  await Bun.write(wavPath, wav(renderTakeAudio(tk, tl), tl.sampleRate));
}
console.log(`3 audio    ${wavPath.replace(root + "/", "")}  ← ${audioSource}`);

// ---------- 4. sync check (audio side) ----------
// Decode whatever the WAV is (Logic writes 24-bit or float) to mono f32 at the take's rate.
const pcm = new Float32Array((await run(["ffmpeg", "-v", "error", "-i", wavPath, "-ac", "1", "-ar", String(tl.sampleRate), "-f", "f32le", "-"])).out.buffer);
const findClick = (sec: number) => {
  const sr = tl.sampleRate, a = Math.max(0, Math.round((sec - 0.1) * sr)), b = Math.min(pcm.length, Math.round((sec + 0.1) * sr));
  let peak = 0;
  for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(pcm[i]));
  for (let i = a; i < b; i++) if (Math.abs(pcm[i]) >= peak * 0.5) return (i - Math.round(sec * sr)) / sr; // onset vs expected, seconds
  return NaN;
};
const offs = tl.syncClicksSec.map(findClick);
const drift = offs[1] - offs[0];
const syncOk = offs.every(o => Math.abs(o) < 1 / FPS) && Math.abs(drift) < 0.001;
console.log(`4 sync     click offsets ${offs.map(o => (o * 1000).toFixed(3) + " ms").join(", ")}  drift ${(drift * 1000).toFixed(3)} ms  ${syncOk ? "OK" : "FAIL"}`);

// A failed check stops here: nothing is muxed, so no MP4 that looks finished but isn't is left
// behind (an extended take whose replay mismatched kept only the recorded notes: music stopped at
// the cut while the picture ran on).
const fails: string[] = [];
if (!r.notesOk) fails.push("step 1: the replay's notes don't match the take");
if (!syncOk) fails.push("step 4: sync clicks off or drifting");
// The music has to cover the picture: the last note must start near the end of the take.
const lastNoteSec = Math.max(...tk.notes.map(n => n[0])) / tk.sampleRate;
if (takeSec - lastNoteSec > MAX_GAP_SEC) fails.push(`notes end at ${lastNoteSec.toFixed(1)}s of a ${takeSec.toFixed(1)}s take`);
if (fails.length) { console.error("FAILED, no MP4 written:\n  " + fails.join("\n  ")); process.exit(1); }
audioStartSec = tl.takeStartSec; audioSR = tl.sampleRate;
}

// ---------- 5. mux ----------
// Video frame 0 is take time 0, so the audio is cut at the take's first sample; both run the
// take's length plus one frame.
const durSec = r.sent / FPS;
// A take's WAV is at the take's rate, so it's cut to the sample; a recording at whatever rate it has.
const startSample = Math.round(audioStartSec * audioSR), endSample = startSample + Math.round(durSec * audioSR);
const cut = song ? `atrim=start=0:duration=${durSec}` : `atrim=start_sample=${startSample}:end_sample=${endSample}`;
// Write beside the target and rename over it: a player that has the old video open keeps its own
// copy instead of reading a file that is being rewritten under it (one frozen frame, no sound).
const outPath = `${base}${PREVIEW ? ".preview" : ""}.mp4`, tmpPath = `${base}.tmp.mp4`;
const scale = Math.min(OUT.w, OUT.h); // the orb is square: fill the width, centre it on black
await run(["ffmpeg", "-v", "error", "-y", "-i", rawVideo, "-i", wavPath,
  "-filter_complex",
  `[0:v]scale=${scale}:${scale}:flags=lanczos,pad=${OUT.w}:${OUT.h}:(ow-iw)/2:(oh-ih)/2:black,format=yuv420p,setsar=1,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv[v];` +
  `[1:a]${cut},asetpts=PTS-STARTPTS,loudnorm=I=-14:TP=-1:LRA=11,aresample=${tk.sampleRate}[a]`,
  "-map", "[v]", "-map", "[a]",
  "-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-crf", "17", "-r", String(FPS),
  "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
  "-c:a", "aac", "-b:a", "256k", "-ar", String(tk.sampleRate),
  "-movflags", "+faststart", tmpPath]);
// Check what was actually muxed, not just its duration: the audio must not go quiet anywhere
// while the picture runs. Only then does it replace the previous MP4.
const quiet = [...(await run(["ffmpeg", "-v", "info", "-i", tmpPath, "-map", "0:a", "-af", `silencedetect=n=-50dB:d=${MAX_GAP_SEC}`, "-f", "null", "-"])).err
  .matchAll(/silence_start: ([\d.]+)/g)].map(m => Number(m[1])).filter(t => t < durSec - MAX_GAP_SEC && !song);
if (quiet.length) {
  console.error(`FAILED, no MP4 written: the muxed audio goes silent at ${quiet.map(t => t.toFixed(1) + "s").join(", ")} of ${durSec.toFixed(1)}s (left in ${tmpPath.replace(root + "/", "")})`);
  process.exit(1);
}
await rename(tmpPath, outPath);

const probe = JSON.parse(new TextDecoder().decode((await run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", outPath])).out));
const v = probe.streams.find((s: any) => s.codec_type === "video"), a = probe.streams.find((s: any) => s.codec_type === "audio");
console.log(`5 mux      ${outPath.replace(root + "/", "")}  ${v.width}x${v.height} ${v.codec_name} ${v.r_frame_rate}fps ${v.nb_frames} frames ${Number(v.duration).toFixed(3)}s | ${a.codec_name} ${a.sample_rate}Hz ${Number(a.duration).toFixed(3)}s`);
console.log(`  audio     no silence over ${MAX_GAP_SEC}s in ${durSec.toFixed(1)}s`);
// QuickTime keeps the replaced file's old copy in any window it already has open, and `open` on
// the same path just brings that stale window forward. Close it, then open the new file.
const qtName = outPath.replace(/^.*\//, "");
await run(["osascript", "-e", `if application "QuickTime Player" is running then tell application "QuickTime Player" to close (every document whose name is "${qtName}") saving no`])
  .catch(e => console.error("couldn't close the old QuickTime window:", e.message));
await run(["open", "-a", "QuickTime Player", outPath]);
console.log("done");
