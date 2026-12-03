import { expect, test } from "bun:test";
import { PPQ, SYNC_CH, depthVel, takeToMidi, type Take } from "./take2mid";

// Minimal reader: just enough of SMF to get tempo, track names and note-ons with absolute ticks.
function readMidi(b: Uint8Array) {
  let p = 0;
  const u32 = () => (b[p++] << 24 | b[p++] << 16 | b[p++] << 8 | b[p++]) >>> 0;
  const vlq = () => { let n = 0, c; do { c = b[p++]; n = n * 128 + (c & 0x7f); } while (c & 0x80); return n; };
  p = 8; const format = b[p++] << 8 | b[p++], ntrk = b[p++] << 8 | b[p++], ppq = b[p++] << 8 | b[p++];
  let usPerQuarter = 0;
  const tracks: { name: string; on: { tick: number; ch: number; note: number; vel: number }[]; cc: { tick: number; ch: number; num: number; val: number }[]; off: number }[] = [];
  for (let t = 0; t < ntrk; t++) {
    p += 4; const end = u32() + p;
    const tr = { name: "", on: [] as any[], cc: [] as any[], off: 0 }; let tick = 0, status = 0;
    while (p < end) {
      tick += vlq();
      if (b[p] & 0x80) status = b[p++];
      if (status === 0xff) {
        const type = b[p++], len = vlq(), data = b.slice(p, p + len); p += len;
        if (type === 0x03) tr.name = new TextDecoder().decode(data);
        if (type === 0x51) usPerQuarter = data[0] << 16 | data[1] << 8 | data[2];
      } else {
        const hi = status & 0xf0, ch = status & 15, d1 = b[p++], d2 = b[p++];
        if (hi === 0x90 && d2 > 0) tr.on.push({ tick, ch, note: d1, vel: d2 });
        else if (hi === 0xb0) tr.cc.push({ tick, ch, num: d1, val: d2 });
        else tr.off++;
      }
    }
    tracks.push(tr);
  }
  return { format, ppq, usPerQuarter, tracks };
}

// A synthetic take at 130 BPM: off-grid sample times on purpose, all three axes, plus a held note.
const SR = 48000;
const notes: Take["notes"] = [];
for (let i = 0; i < 20; i++) notes.push([Math.round((7.38 + i * 0.4615384) * SR), 5, 36, i % 4 ? 108 : 127, Math.round(0.1 * SR), 0]); // kick
for (let i = 0; i < 12; i++) notes.push([Math.round(i * 2.3 * SR) + 7, 4, 55 + (i % 9), 60, Math.round(3.1 * SR), 0]); // keys, held across beats
for (let i = 0; i < 16; i++) notes.push([Math.round(i * 4 * 0.4615384 * SR), 3, 36 + (i % 7), 110, Math.round(1.7 * SR), 0]); // bass, once a bar
for (let i = 0; i < 200; i++) notes.push([Math.round(i * 0.1153846 * SR) + (i % 7) * 13, i % 3, 40 + (i % 24), 30 + (i % 90), Math.round(0.11 * SR), Math.round((i / 100 - 1) * 1000) / 1000]);
const tk: Take = { version: 1, name: "t", sampleRate: SR, tickHz: 60, seed: 1, ticks: 1500,
  start: { S: { tempo: 130 }, t: 0, seqOn: true }, ops: [], notes };

test("type-1 file, 960 PPQ, one tempo from the take", () => {
  const m = readMidi(takeToMidi(tk).midi);
  expect(m.format).toBe(1);
  expect(m.ppq).toBe(PPQ);
  expect(m.usPerQuarter).toBe(Math.round(60e6 / 130));
});

test("tracks x, y, z on channels 1-3 plus sync on channel 10", () => {
  const m = readMidi(takeToMidi(tk).midi);
  expect(m.tracks.map(t => t.name)).toEqual(["t", "x", "y", "z", "bass", "keys", "kick", "sync"]);
  [0, 1, 2, 3, 4, 5].forEach(a => expect(m.tracks[a + 1].on.every(n => n.ch === a)).toBe(true));
  expect(m.tracks[7].on.map(n => n.ch)).toEqual([SYNC_CH, SYNC_CH]);
});

test("every note lands within 1 ms of its logged sample, and none are lost", () => {
  const { midi, timeline } = takeToMidi(tk);
  const m = readMidi(midi), secPerTick = m.usPerQuarter / 1e6 / m.ppq;
  const got = m.tracks.slice(1, 7).flatMap(t => t.on).sort((a, b) => a.tick - b.tick || a.ch - b.ch);
  expect(got.length).toBe(notes.length);
  let worst = 0;
  const want = [...notes].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  want.forEach(([s, axis, note, vel], i) => {
    expect([got[i].ch, got[i].note, got[i].vel]).toEqual([axis, note, vel]);
    worst = Math.max(worst, Math.abs(got[i].tick * secPerTick - timeline.takeStartSec - s / SR));
  });
  expect(worst).toBeLessThan(0.001);
});

test("every note-on has a note-off", () => {
  const m = readMidi(takeToMidi(tk).midi);
  m.tracks.slice(1).forEach(t => expect(t.off).toBe(t.on.length));
});

test("sync clicks bracket the take, on bar lines", () => {
  const { timeline } = takeToMidi(tk);
  const barSec = 4 * timeline.usPerQuarter / 1e6;
  expect(timeline.syncClicksSec[0]).toBeCloseTo(barSec, 9);
  expect(timeline.takeStartSec).toBeCloseTo(2 * barSec, 9);
  expect(timeline.syncClicksSec[1]).toBeGreaterThanOrEqual(timeline.takeEndSec + barSec - 1e-9);
  const bars = timeline.syncClicksSec[1] / barSec;
  expect(Math.abs(bars - Math.round(bars))).toBeLessThan(1e-6); // on a bar line (distance to nearest, not % 1)
});

test("each note is panned by CC10 on its own tick, just before it sounds", () => {
  const m = readMidi(takeToMidi(tk).midi);
  for (const t of m.tracks.slice(1, 7)) {
    expect(t.cc.length).toBe(t.on.length);
    t.on.forEach((n, i) => expect([t.cc[i].tick, t.cc[i].ch, t.cc[i].num]).toEqual([n.tick, n.ch, 10]));
  }
  const all = m.tracks.slice(1, 4).flatMap(t => t.cc.map(c => c.val));
  expect(Math.min(...all)).toBe(1);   // pan -1 → hard left
  expect(Math.max(...all)).toBe(126); // pan +0.99 → 64 + 63·0.99, just short of hard right
});

test("a take recorded before pan existed exports centred", () => {
  const old: Take = { ...tk, notes: notes.map(n => n.slice(0, 5) as Take["notes"][number]) };
  const m = readMidi(takeToMidi(old).midi);
  expect(m.tracks.slice(1, 4).flatMap(t => t.cc).every(c => c.val === 64)).toBe(true);
});

test("depth: near face plays as struck, the back of the orb softer, amount 0 changes nothing", () => {
  expect(depthVel(100, -1, 1)).toBe(100);
  expect(depthVel(100, 1, 1)).toBe(30);
  expect(depthVel(100, 0, 1)).toBe(65);
  expect(depthVel(100, 1, 0)).toBe(100);
  expect(depthVel(100, undefined, 1)).toBe(100); // notes without a depth (bass, keys, kick, old takes) are untouched
  expect(depthVel(5, 1, 1)).toBeGreaterThanOrEqual(1);
});
