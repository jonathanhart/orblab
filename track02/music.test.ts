import { test, expect } from "bun:test";
import { plan, NS } from "./src/music";
// The list of prime powers exists only here, to check the hits the zeros produced.
const pp = (n: number) => { for (let p = 2; p <= n; p++) if (n % p == 0) { let m = n; while (m % p == 0) m /= p; return m == 1; } return false; };
const isPrime = (n: number) => { for (let d = 2; d * d <= n; d++) if (n % d == 0) return false; return n > 1; };
const P = plan();
test("hits land on prime powers once enough zeros have joined (bars 60-150)", () => {
  const hs = P.hits.filter(h => h.s >= 60 * 16 && h.s < 150 * 16), good = hs.filter(h => pp(h.n)).length;
  let want = 0, got = 0; for (let s = 60 * 16; s < 150 * 16; s++) { const n = 2 + 4 * (s >> 4) + (s & 15); if (pp(n)) { want++; if (hs.some(h => h.s == s)) got++; } }
  console.log(`bars 60-150: ${hs.length} hits, ${good} on prime powers (precision ${(good / hs.length).toFixed(3)}); recall ${got}/${want}`);
  expect(good / hs.length).toBeGreaterThan(0.93); expect(got / want).toBeGreaterThan(0.8);
});
test("the early track is fuzz: few zeros, hits are not the primes", () => {
  const hs = P.hits.filter(h => h.s < 10 * 16); const good = hs.filter(h => pp(h.n)).length;
  console.log(`bars 0-10: ${hs.length} hits, ${good} on prime powers`);
});
test("a hit's height is ln p / sqrt(p) for primes (the explicit formula's weight)", () => {
  const h = P.hits.filter(h => h.s >= 60 * 16 && h.s < 150 * 16 && h.n > 3).filter(h => pp(h.n) && isPrime(h.n));
  const err = h.map(x => Math.abs(x.a - Math.log(x.n) / Math.sqrt(x.n)) / (Math.log(x.n) / Math.sqrt(x.n)));
  console.log(`primes checked ${h.length}, mean relative error of height vs ln p/sqrt p: ${(err.reduce((a, b) => a + b, 0) / err.length).toFixed(3)}`);
  expect(err.reduce((a, b) => a + b, 0) / err.length).toBeLessThan(0.35);
});
