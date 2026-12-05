// bun track02/verify/path.ts: the camera's flight over the 300 s: how far it tumbles, how long it spends upside down, where it goes.
import { plan } from "../src/music";
(globalThis as any).DEBUG = true; // (the statistics are built only in debug)
const { buildPath } = await import("../src/cam");
const t0 = performance.now(), { stats, n } = buildPath(plan());
console.log(`path of ${n} steps in ${Math.round(performance.now() - t0)} ms (with the plan)`); console.log(JSON.stringify(stats, null, 1));
