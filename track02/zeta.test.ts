import { test, expect } from "bun:test";
import { zeta, Z, theta, zeros } from "./src/zeta";

// Published values (Odlyzko's tables), the first ten and the hundredth.
const KNOWN = [14.134725141734693, 21.022039638771555, 25.010857580145688, 30.424876125859513, 32.935061587739189,
  37.586178158825671, 40.918719012147495, 43.327073280914999, 48.005150881167159, 49.773832477672302];
let Zs: number[];
test("the zeros are computed, not stored", () => { Zs = zeros(1000); expect(Zs.length).toBeGreaterThan(600); });
test("first 10 zeros match the published values to 1e-6", () => {
  for (let i = 0; i < 10; i++) { console.log(`gamma_${i + 1} = ${Zs[i].toFixed(9)}  (published ${KNOWN[i].toFixed(9)}, diff ${(Zs[i] - KNOWN[i]).toExponential(2)})`); expect(Math.abs(Zs[i] - KNOWN[i])).toBeLessThan(1e-6); }
});
test("gamma_100 = 236.5242296658", () => { console.log(`gamma_100 = ${Zs[99].toFixed(9)}`); expect(Math.abs(Zs[99] - 236.52422966581620)).toBeLessThan(1e-6); });
test("649 zeros below 1000, and the count agrees with theta(T)/pi + 1 (von Mangoldt)", () => {
  const n = Zs.filter(g => g <= 1000).length;
  console.log(`zeros up to 1000: ${n}; theta(1000)/pi + 1 = ${(theta(1000) / Math.PI + 1).toFixed(2)}`);
  expect(n).toBe(649); expect(Math.abs(n - (theta(1000) / Math.PI + 1))).toBeLessThan(2);
});
test("Z is real on the critical line, and zeta(2) = pi^2/6, zeta(1/2) = -1.4603545088", () => {
  const [r, i] = zeta(0.5, 14.134725141734693); expect(Math.hypot(r, i)).toBeLessThan(1e-6);
  expect(zeta(2, 0)[0]).toBeCloseTo(Math.PI ** 2 / 6, 10);
  expect(zeta(0.5, 0)[0]).toBeCloseTo(-1.4603545088095868, 9);
  for (const t of [20, 100, 500]) { const [a, b] = zeta(0.5, t), p = theta(t); expect(Math.abs(a * Math.sin(p) + b * Math.cos(p))).toBeLessThan(1e-6); }
});
