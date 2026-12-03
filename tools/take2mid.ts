// Turn a recorded take into a .mid for Logic, plus a timeline the video renderer and the sync
// check share.   bun tools/take2mid.ts takes/<take>.json
//
// Layout (one fixed tempo: the take's starting tempo):
//   bar 1        empty, so nothing at tick 0 gets clipped on import or bounce
//   bar 2 beat 1 sync click (track "sync"), matched by a white flash frame in the video
//   bar 3        the take starts here (take sample 0)
//   after        a second sync click on the first bar line at least one bar after the take ends,
//                so drift shows up as a different offset at the end than at the start
// Tracks x, y, z carry MIDI channels 1, 2, 3, one per orb axis, so each region drops onto its
// Serum track in Orb_Synja.logicx; track bass is channel 4 (the orb's centre, once a bar), track
// keys is channel 5 (Rhodes chords from the fabric's waves), track kick is channel 6. The sync
// track is channel 10.

export const PPQ = 960;
export const SYNC_NOTE = 76, SYNC_CH = 9;

export type Take = {
  version: number; name: string; sampleRate: number; tickHz: number; seed: number; ticks: number;
  start: { S: { tempo: number } & Record<string, unknown>; t: number; seqOn: boolean };
  ops: unknown[]; notes: [number, number, number, number, number, number?, number?][]; // [sample, axis, note, vel, durSamples, pan -1..1, depth -1 near..1 far]
};

// Hearing the sphere: a bead on the near face plays at its full velocity, one at the back of the
// orb plays softer (and, on any synth that maps velocity to brightness, darker). Same formula as
// depthVel in index.html; amount 0 leaves every note as struck.
export const DEPTH_DEFAULT = 0.75;
export const depthVel = (vel: number, z = -1, amount = DEPTH_DEFAULT) =>
  Math.max(1, Math.round(vel * (1 - 0.7 * amount * (Math.max(-1, Math.min(1, z)) + 1) / 2)));
export const depthOfTake = (tk: Take) => typeof tk.start.S.depth === "number" ? tk.start.S.depth : DEPTH_DEFAULT;

export type Timeline = {
  take: string; sampleRate: number; tempo: number; usPerQuarter: number; ppq: number;
  takeStartSec: number; takeEndSec: number; syncClicksSec: [number, number];
};

const vlq = (n: number) => {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const text = (s: string) => [...new TextEncoder().encode(s)];

type Ev = { tick: number; order: number; bytes: number[] };

function track(name: string, events: Ev[], extra: number[][] = []): number[] {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order); // on one tick: note-offs, then pan, then note-ons
  const body: number[] = [0, 0xff, 0x03, ...vlq(text(name).length), ...text(name)];
  for (const m of extra) body.push(0, ...m);
  let last = 0;
  for (const e of events) { body.push(...vlq(e.tick - last), ...e.bytes); last = e.tick; }
  body.push(0, 0xff, 0x2f, 0);
  return [...text("MTrk"), ...u32(body.length), ...body];
}

export function takeToMidi(tk: Take): { midi: Uint8Array; timeline: Timeline } {
  const tempo = tk.start.S.tempo;
  const usPerQuarter = Math.round(60e6 / tempo);
  // Seconds ↔ ticks use the rounded tempo the file actually stores, so Logic's grid and ours agree.
  const secPerTick = usPerQuarter / 1e6 / PPQ, bar = 4 * PPQ;
  const takeStartTick = 2 * bar;
  const toTick = (sample: number) => takeStartTick + Math.round(sample / tk.sampleRate / secPerTick);

  const axes: Ev[][] = [[], [], [], [], [], []];
  let lastOff = takeStartTick;
  const depth = depthOfTake(tk);
  for (const [s, axis, note, rawVel, dur, pan = 0, z] of tk.notes) {
    const vel = depthVel(rawVel, z, depth);
    const on = toTick(s), off = Math.max(on + 1, toTick(s + dur));
    axes[axis].push({ tick: on, order: 1, bytes: [0xb0 | axis, 10, Math.round(64 + 63 * pan)] });
    axes[axis].push({ tick: on, order: 2, bytes: [0x90 | axis, note, vel] });
    axes[axis].push({ tick: off, order: 0, bytes: [0x80 | axis, note, 0] });
    lastOff = Math.max(lastOff, off);
  }
  const takeEndTick = Math.max(lastOff, toTick(Math.round(tk.ticks / tk.tickHz * tk.sampleRate)));
  const endClick = (Math.ceil(takeEndTick / bar) + 1) * bar;
  const click = (t: number): Ev[] => [
    { tick: t, order: 2, bytes: [0x90 | SYNC_CH, SYNC_NOTE, 127] },
    { tick: t + PPQ / 4, order: 0, bytes: [0x80 | SYNC_CH, SYNC_NOTE, 0] },
  ];

  const header = [...text("MThd"), ...u32(6), 0, 1, 0, 8, (PPQ >> 8) & 255, PPQ & 255];
  const conductor = track(tk.name, [], [
    [0xff, 0x51, 3, (usPerQuarter >> 16) & 255, (usPerQuarter >> 8) & 255, usPerQuarter & 255],
    [0xff, 0x58, 4, 4, 2, 24, 8],
  ]);
  const bytes = [...header, ...conductor, ...track("x", axes[0]), ...track("y", axes[1]), ...track("z", axes[2]), ...track("bass", axes[3]), ...track("keys", axes[4]), ...track("kick", axes[5]),
    ...track("sync", [...click(bar), ...click(endClick)])];

  return {
    midi: new Uint8Array(bytes),
    timeline: {
      take: tk.name, sampleRate: tk.sampleRate, tempo, usPerQuarter, ppq: PPQ,
      takeStartSec: takeStartTick * secPerTick,
      takeEndSec: takeEndTick * secPerTick,
      syncClicksSec: [bar * secPerTick, endClick * secPerTick],
    },
  };
}

if (import.meta.main) {
  const path = Bun.argv[2];
  if (!path) { console.error("usage: bun tools/take2mid.ts takes/<take>.json"); process.exit(1); }
  const tk: Take = await Bun.file(path).json();
  const { midi, timeline } = takeToMidi(tk);
  const base = path.replace(/\.json$/, "");
  await Bun.write(`${base}.mid`, midi);
  await Bun.write(`${base}.timeline.json`, JSON.stringify(timeline, null, 2));
  console.log(`${base}.mid  ${tk.notes.length} notes at ${timeline.tempo} BPM, take ${timeline.takeStartSec.toFixed(3)}s → ${timeline.takeEndSec.toFixed(3)}s, sync clicks at ${timeline.syncClicksSec.map(s => s.toFixed(3)).join("s and ")}s`);
}
