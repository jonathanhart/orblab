// bun track05/tools/curve.ts [n]: the phase transition, measured: for each alpha, how many of 60 random puzzles can be solved, and the median
// number of search steps. The steps peak near alpha 4.27, where the solvable share falls through one half.
import { rng, puzzle, search } from "../src/sat";
const n = +(Bun.argv[2] ?? 20);
for (let a = 1; a <= 8.01; a += .5) {
  const steps: number[] = []; let sat = 0;
  for (let k = 0; k < 60; k++) { const r = rng(1 + k * 7919 + Math.round(a * 100)); const s = search(n, puzzle(n, Math.round(a * n), r)); steps.push(s.ev.length); if (s.ok) sat++; }
  steps.sort((x, y) => x - y);
  console.log(`alpha ${a.toFixed(2)}  solvable ${String(Math.round(sat / .6)).padStart(3)}%  median steps ${String(steps[30]).padStart(4)}  max ${steps[59]}`);
}
