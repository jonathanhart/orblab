// bun track02/verify/cel.ts: where the scripted flight (site build, rare-zero bias on) comes close to a zero: the moments |zeta(s)| at the camera drops, and the rare zeros it passes.
import { plan } from "../src/music";
import { zeta } from "../src/zeta";
import { rareZeros } from "../src/rare";
(globalThis as any).DEBUG = true;
const src = (await Bun.file(import.meta.dir + "/../src/cam.ts").text()).replace(/^[ \t]*\/\/#site-(?:begin|end)\n/gm, "").replace(/^([ \t]*)\/\/#site /gm, "$1");
await Bun.write(import.meta.dir + "/../src/.cam-site.ts", src);
const { buildPath } = await import("../src/.cam-site");
const P = plan(), R = rareZeros(P.G); P.rg = R.t;
const { CP, n, stats } = buildPath(P), G = P.G;
let armC = 1, armR = 1; const cel: string[] = [], rare: string[] = []; let minz = 9;
for (let i = 0; i < n; i++) {
  const T = i / 30, X = CP[i * 9], ct = CP[i * 9 + 2];
  let a = 0, b = G.length; while (a < b) { const m = (a + b) >> 1; if (G[m] <= ct) a = m + 1; else b = m; }
  const j = a > 0 && (a >= G.length || ct - G[a - 1] < G[a] - ct) ? a - 1 : Math.min(a, G.length - 1), d = Math.hypot(X, ct - G[j]);
  if (d < 1.5) { const z = zeta(X + .5, ct), zv = Math.hypot(z[0], z[1]); minz = Math.min(minz, zv); if (armC && zv < .03) { armC = 0; cel.push(`${T.toFixed(1)}s (bar ${(T / 1.875).toFixed(0)}) zero ${j + 1}, |zeta|=${zv.toFixed(4)}`); } else if (!armC && zv > .4) armC = 1; }
  let rb = 1e9, ri = -1; for (let q = 0; q < R.t.length; q++) { const dd = Math.hypot(X, R.t[q] - ct); if (dd < rb) { rb = dd; ri = q; } }
  if (armR && rb < 3.2) { armR = 0; rare.push(`${T.toFixed(1)}s zero ${R.k[ri]} (${R.txt[ri]})`); } else if (!armR && rb > 6) armR = 1;
}
console.log("celebrations (|zeta| < 0.03):", cel.length); cel.forEach(s => console.log(" ", s)); console.log("rare zeros passed:", rare.length); rare.forEach(s => console.log(" ", s)); console.log("closest approach |zeta| (within 1.5 of a zero):", minz.toFixed(4)); console.log("snaps:", JSON.stringify(stats));
for (const T of (process.env.AT ?? "").split(",").filter(Boolean).map(Number)) { const i = Math.round(T * 30); console.log("at", T, "X+.5", (CP[i * 9] + .5).toFixed(3), "t", CP[i * 9 + 2].toFixed(2), "Y", CP[i * 9 + 1].toFixed(2)); }
