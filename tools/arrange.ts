// A longer piece from a take: replays the take, keeps the sim running past where it stopped, and
// arranges what follows into songs joined by DJ-style transitions (breakdown, then a drop into a
// new key), ending in an outro. Then bounces it (tools/bounce.ts) and makes a smaller share copy.
//   bun tools/arrange.ts <take> [--minutes 7] [--full] [--dry]   (--dry: write the take and tracklist, no bounce)
// The recorded part plays exactly as recorded: every arrangement move lands after it. The moves
// are ordinary knob ops in the take, so the result replays and re-bounces like any other take.
import type { Take } from "./take2mid";

const root = `${import.meta.dir}/..`;
const src = Bun.argv[2]?.replace(/^.*\//, "").replace(/\.json$/, "");
if (!src) { console.error("usage: bun tools/arrange.ts <take> [--minutes 7] [--full]"); process.exit(1); }
const minAt = Bun.argv.indexOf("--minutes"), MINUTES = minAt > 0 ? Number(Bun.argv[minAt + 1]) : 7;
const FULL = Bun.argv.includes("--full"); // full-quality hex field (4 rays per pixel): about 4× slower

const tk: Take = await Bun.file(`${root}/takes/${src}.json`).json();
const S = tk.start.S as Record<string, unknown>;
const step = 60 / (S.tempo as number) / 4;
// The sequencer's step n fires at take time (n + 1) steps, so bar b starts there with n = 16b.
// A move goes in one tick before its bar line, so the bar's first step already hears it.
const barSec = (b: number) => (16 * b + 1) * step;
const barTick = (b: number) => Math.floor(barSec(b) * tk.tickHz) - 1;
const totalBars = Math.round(MINUTES * 60 / (16 * step));
const recordedBars = Math.ceil(tk.ticks / tk.tickHz / (16 * step));

// The arrangement, in bars, as fractions of the piece so --minutes stretches it. Each song after
// the first moves a fourth up (the keys share six of their seven notes, so the drop lands
// smoothly) and changes mode. A breakdown takes the kick out and lets the Rhodes swell for eight
// bars; the drop brings everything back in the new key.
const at = (f: number) => Math.max(recordedBars, Math.round(f * totalBars / 4) * 4);
const homeRoot = Number(S.root);
const key = (up: number) => String((homeRoot + up) % 12);
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
type Move = { bar: number; label?: string; set: Record<string, unknown>; reset?: boolean };
const groove = { kick: S.kick, bass: S.bass, keys: S.keys };
const breakdown = { kick: 0, bass: 0.45, keys: 1, voices: 0.08 };
const b1 = at(0.28), b2 = at(0.6), outro = at(0.86);
const moves: Move[] = [
  { bar: b1, label: "breakdown", set: breakdown },
  { bar: b1 + 4, set: { voices: 0.12 } },
  { bar: b1 + 8, label: `song 2: ${NAMES[(homeRoot + 5) % 12]} dorian`, set: { ...groove, root: key(5), scale: "dorian", voices: 0.15, gridSize: 0.45 }, reset: true },
  { bar: b2, label: "breakdown", set: breakdown },
  { bar: b2 + 4, set: { voices: 0.12 } },
  { bar: b2 + 8, label: `song 3: ${NAMES[(homeRoot + 10) % 12]} minor`, set: { ...groove, kick: 1, bass: 0.85, root: key(10), scale: "minor", voices: 0.18, gridSize: 0.5, swim: 1.2 }, reset: true },
  { bar: outro, label: "outro", set: { kick: 0 } },
  { bar: outro + 8, set: { bass: 0.4, voices: 0.1 } },
  { bar: outro + 16, set: { bass: 0, keys: 0.4, voices: 0.06 } },
  { bar: outro + 24, set: { keys: 0, voices: 0.04 } }, // the orb keeps glittering to the end
].filter(m => m.bar < totalBars);

const ops = [...tk.ops];
for (const m of moves) {
  const tick = barTick(m.bar);
  for (const [k, v] of Object.entries(m.set)) ops.push([tick, "p", k, v]);
  if (m.reset) ops.push([tick, "e", "resetLattice", undefined]); // a new scale needs its lattice rebuilt
}
const name = `${src}-${MINUTES}m`;
const ticks = Math.round(barSec(totalBars) * tk.tickHz);
await Bun.write(`${root}/takes/${name}.json`, JSON.stringify({ ...tk, name, ticks, ops,
  extendedFrom: { name: src, ticks: tk.ticks, cutSample: Math.round(tk.ticks / tk.tickHz * tk.sampleRate) } }));

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
console.log(`arrange   ${src} (${(tk.ticks / tk.tickHz).toFixed(1)}s, as recorded) → ${name} (${mmss(ticks / tk.tickHz)}, ${totalBars} bars at ${S.tempo} BPM)`);
console.log(`  0:00  song 1: ${NAMES[homeRoot]} ${S.scale}`);
for (const m of moves) if (m.label) console.log(`  ${mmss(barSec(m.bar))}  ${m.label}`);
await Bun.write(`${root}/takes/${name}.tracklist.txt`, [`0:00  song 1: ${NAMES[homeRoot]} ${S.scale}`,
  ...moves.filter(m => m.label).map(m => `${mmss(barSec(m.bar))}  ${m.label}`)].join("\n") + "\n");

if (Bun.argv.includes("--dry")) process.exit(0);

// Bounce: video, MIDI, audio, sync and silence checks. It stops, writing nothing, if a check fails.
const bounce = Bun.spawn(["bun", `${import.meta.dir}/bounce.ts`, name, ...(FULL ? [] : ["--preview"])], { stdout: "inherit", stderr: "inherit" });
if (await bounce.exited !== 0) { console.error("bounce failed: no share copy made"); process.exit(1); }

// Share copy: two-pass H.264 at 5 Mbps (visually close to the master at about a third the size).
const master = `${root}/takes/${name}${FULL ? "" : ".preview"}.mp4`, share = `${root}/takes/${name}.share.mp4`;
const log = `${root}/takes/.${name}.x264`;
const ff = async (args: string[]) => { const p = Bun.spawn(["ffmpeg", "-v", "error", "-y", ...args], { stderr: "inherit" }); if (await p.exited !== 0) throw new Error("ffmpeg failed"); };
await ff(["-i", master, "-c:v", "libx264", "-preset", "slow", "-b:v", "5000k", "-pass", "1", "-passlogfile", log, "-an", "-f", "null", "/dev/null"]);
await ff(["-i", master, "-c:v", "libx264", "-preset", "slow", "-b:v", "5000k", "-maxrate", "8000k", "-bufsize", "10000k", "-pass", "2", "-passlogfile", log,
  "-profile:v", "high", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "copy", "-movflags", "+faststart", share]);
for (const f of [`${log}-0.log`, `${log}-0.log.mbtree`]) await Bun.file(f).delete().catch(() => {});
console.log(`share     ${share.replace(root + "/", "")}  ${(Bun.file(share).size / 1e6).toFixed(0)} MB`);
