// Site only: the rare zeros, found at load from the zeros already computed (no tables). Three honest senses of "rare":
//   Gram's law broken: the Gram points g_n are where theta(g_n) = n pi; normally exactly one zero lies between consecutive ones, and an interval holding 0 or 2 is a violation (the first is at n = 126).
//   close pairs: the normalised gap (gamma_k+1 - gamma_k) ln(gamma_k / 2 pi) / 2 pi in the smallest 1%: Z(t) barely crosses zero there, the near misses.
//   wide gaps: the largest 1% of the same gaps.
import { theta } from "./zeta";
export interface Rare { t: number[]; k: number[]; txt: string[] }
export function rareZeros(G: number[]): Rare {
  const tag = new Map<number, string>(), prio = new Map<number, number>();
  const put = (i: number, s: string, p: number) => { if ((prio.get(i) ?? 0) < p) { tag.set(i, s); prio.set(i, p); } };
  // Gram points above the first zero: theta rises there, so bisect
  const gram = (n: number) => { let lo = 17.8, hi = G[G.length - 1] + 20; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (theta(m) < n * Math.PI) lo = m; else hi = m; } return lo; };
  for (let n = 0, a = gram(0); a < G[G.length - 1]; n++) {
    const b = gram(n + 1), inside: number[] = []; G.forEach((g, i) => { if (g > a && g <= b) inside.push(i); });
    if (inside.length != 1) { const s = `Gram's law broken, n=${n}`; if (inside.length) inside.forEach(i => put(i, s, 1)); else { let j = 0; while (j < G.length - 1 && G[j] < a) j++; put(j, s + " (an empty interval)", 1); } }
    a = b;
  }
  const gaps = G.slice(1).map((g, i) => (g - G[i]) * Math.log(G[i] / (2 * Math.PI)) / (2 * Math.PI)), sorted = [...gaps].sort((x, y) => x - y), q = Math.max(1, Math.floor(gaps.length * .01));
  gaps.forEach((v, i) => { if (v <= sorted[q - 1]) put(i, `close pair, Δγ=${(G[i + 1] - G[i]).toFixed(3)}`, 3); else if (v >= sorted[sorted.length - q]) put(i, `wide gap, Δγ=${(G[i + 1] - G[i]).toFixed(1)}`, 2); });
  const ix = [...tag.keys()].sort((x, y) => x - y);
  return { t: ix.map(i => G[i]), k: ix.map(i => i + 1), txt: ix.map(i => tag.get(i)!) };
}
/** The nearest rare zero's gamma within `win` of height t (or 0). */
export const nearRare = (rg: number[] | undefined, t: number, win: number) => { let best = 0, bd = win; if (rg) for (let i = 0; i < rg.length; i++) { const d = Math.abs(rg[i] - t); if (d < bd) { bd = d; best = rg[i]; } } return best; };
