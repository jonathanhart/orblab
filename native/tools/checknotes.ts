// bun native/tools/checknotes.ts <native --notes output>: compares with the take, field by field, as demo/src/main.ts's #check does.
const take = await Bun.file(`${import.meta.dir}/../../tracks/01/take-20261203-105045-90s.json`).json();
const got = JSON.parse(await Bun.file(Bun.argv[2]).text()) as number[][];
let bad = -1, match = 0;
const n = Math.max(take.notes.length, got.length);
for (let i = 0; i < n; i++) {
  if (!take.notes[i] || !got[i] || String(take.notes[i]) !== String(got[i].slice(0, take.notes[i].length))) { if (bad < 0) bad = i; }
  else match++;
}
console.log(`native notes ${match}/${take.notes.length} match (native produced ${got.length})`);
if (bad >= 0) { console.log("first mismatch at", bad, "want", take.notes[bad]?.join(","), "got", got[bad]?.join(",")); process.exit(1); }
