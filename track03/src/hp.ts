// High precision for the deep dives: a doorway's c to about 75 digits (BigInt fixed point, 256 fraction bits), and its orbit, so the plunge
// can reach 1e-25 and still be centred on the doorway itself (in doubles, c is only good to 1e-16 and the view would slide off the set).
// The pixels keep their float offsets; only the centre and its reference orbit need the digits.
import type { C } from "./flight";
const B = 256n, ONE = 1n << B;
type H = [bigint, bigint];
const toH = (x: number): bigint => { // a double, exactly, into fixed point
  if (x == 0) return 0n; const s = x < 0 ? -1n : 1n; let a = Math.abs(x), e = 0; while (a >= 1) { a /= 2; e++; } while (a < .5) { a *= 2; e--; }
  const m = BigInt(Math.round(a * 2 ** 53)); const sh = BigInt(e - 53) + B; return s * (sh >= 0n ? m << sh : m >> -sh);
};
const toF = (x: bigint) => Number(x >> (B - 60n)) / 2 ** 60;
const mul = (a: H, b: H): H => [(a[0] * b[0] - a[1] * b[1]) >> B, (a[0] * b[1] + a[1] * b[0]) >> B];
const add = (a: H, b: H): H => [a[0] + b[0], a[1] + b[1]];
const sub = (a: H, b: H): H => [a[0] - b[0], a[1] - b[1]];
const div = (a: H, b: H): H => { const q = (b[0] * b[0] + b[1] * b[1]) >> B; return [((a[0] * b[0] + a[1] * b[1]) >> B) * ONE / q, ((a[1] * b[0] - a[0] * b[1]) >> B) * ONE / q]; };
/** The smallest preperiod m and period p of a (double-precision) Misiurewicz point, and its cycle's multiplier |rho|. */
export function kind(c: C) {
  const o: C[] = [[0, 0]]; let z: C = [0, 0];
  for (let n = 1; n < 40; n++) { z = [z[0] * z[0] - z[1] * z[1] + c[0], 2 * z[0] * z[1] + c[1]]; o.push(z); }
  for (let mp = 2; mp < 24; mp++) for (let m = 1; m < mp; m++) {
    const p = mp - m;
    if (Math.hypot(o[m + p][0] - o[m][0], o[m + p][1] - o[m][1]) < 1e-9) { let r = 1; for (let j = 0; j < p; j++) r *= 2 * Math.hypot(...o[m + j]); return { m, p, rho: r }; }
  }
  return { m: 6, p: 2, rho: 4 };
}
const cache = new Map<string, { orbit: Float32Array; n: number; c: C; floor: number }>();
/** A doorway, deep: its c refined by Newton in high precision (on f^(m+p)(0) - f^m(0)), its orbit 0, c, c*c + c, ... as floats (the
 *  Mandelbrot reference; the Julia reference is the same orbit one step on), and how deep a plunge into it can go within 110 iterations. */
export function deep(c0: C) {
  const key = c0.join(); let d = cache.get(key); if (d) return d;
  const { m, p, rho } = kind(c0);
  let c: H = [toH(c0[0]), toH(c0[1])];
  for (let it = 0; it < 12; it++) {
    let z: H = [0n, 0n], dz: H = [0n, 0n], zm: H = z, dzm: H = dz;
    for (let n = 1; n <= m + p; n++) { dz = add(mul([2n * z[0], 2n * z[1]], dz), [ONE, 0n]); z = add(mul(z, z), c); if (n == m) { zm = z; dzm = dz; } }
    const f = sub(z, zm), df = sub(dz, dzm); if (df[0] == 0n && df[1] == 0n) break;
    const step = div(f, df); c = sub(c, step);
    if ((step[0] < 0n ? -step[0] : step[0]) + (step[1] < 0n ? -step[1] : step[1]) < (ONE >> 240n)) break;
  }
  const orbit = new Float32Array(400); let z: H = [0n, 0n], n = 0;
  for (; n < 200; n++) { const x = toF(z[0]), y = toF(z[1]); orbit[2 * n] = x; orbit[2 * n + 1] = y; if (x * x + y * y > 1e5) break; z = add(mul(z, z), c); }
  // escape at depth s needs about m + p ln(1/s) / ln|rho| iterations: keep it within 100 of the shader's 120
  const floor = Math.max(1e-25, Math.exp(-(82 - m) * Math.log(Math.max(1.05, rho)) / p)); // 82: room for the pixels near the edge, which escape later than the centre
  d = { orbit, n: Math.min(n + 1, 200), c: [toF(c[0]), toF(c[1])], floor }; cache.set(key, d); return d;
}
