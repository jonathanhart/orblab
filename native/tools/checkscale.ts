// bun native/tools/checkscale.ts notes.json KEY a,b,c: every pitched note (beads, bass, Rhodes; the kick is a drum, not pitched)
// must have a pitch class in {(KEY + s) % 12 : s in scale}. Prints the counts and the pitch classes seen.
const notes = JSON.parse(await Bun.file(Bun.argv[2]).text()) as number[][];
const key = Number(Bun.argv[3]), scale = Bun.argv[4].split(",").map(Number);
const ok = new Set(scale.map(s => (key + s) % 12));
const seen = new Map<number, number>(); let bad = 0, pitched = 0; const perAxis = [0, 0, 0, 0, 0, 0];
for (const n of notes) {
  perAxis[n[1]]++;
  if (n[1] === 5) continue;
  pitched++;
  const pc = ((n[2] % 12) + 12) % 12;
  seen.set(pc, (seen.get(pc) ?? 0) + 1);
  if (!ok.has(pc)) { if (bad++ < 5) console.log("OUT OF SCALE", n.join(",")); }
}
const names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
console.log(`${notes.length} notes (per axis ${perAxis.join("/")}), ${pitched} pitched, ${bad} outside {${[...ok].sort((a, b) => a - b).map(p => names[p]).join(" ")}}; seen: ${[...seen].sort((a, b) => a[0] - b[0]).map(([p, c]) => names[p] + ":" + c).join(" ")}`);
if (bad) process.exit(1);
