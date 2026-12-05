// The Riemann zeta function and its zeros, computed in code (no stored table).
//   zeta(a, b)   zeta(a+bi) by Euler-Maclaurin: the first N-1 terms of the Dirichlet series, then the tail's integral, edge and six Bernoulli corrections.
//   Z(t)         the Riemann-Siegel Z function, e^(i theta(t)) zeta(1/2+it): real, and its sign changes are the zeros on the critical line.
//   theta(t)     the Riemann-Siegel theta function by its asymptotic series.
//   zeros(T)     every gamma in (10, T] where Z changes sign: a scan, then bisection.
const LN: number[] = [0], ISQ: number[] = [0]; // ln n and 1/sqrt(n), grown on demand
const B = [1 / 12, -1 / 720, 1 / 30240, -1 / 1209600, 1 / 47900160, -691 / 1307674368000]; // B(2k) / (2k)!

/** zeta(a+bi) as [re, im]. N is the number of terms before the Euler-Maclaurin tail; the default keeps |s| / (2 pi N) near 0.16. */
export function zeta(a: number, b: number, N = Math.ceil(Math.abs(b)) + 24): [number, number] {
  for (let n = LN.length; n <= N; n++) { LN[n] = Math.log(n); ISQ[n] = n ** -0.5; }
  let re = 0, im = 0;
  for (let n = 1; n < N; n++) { const l = LN[n], m = a == 0.5 ? ISQ[n] : Math.exp(-a * l); re += m * Math.cos(b * l); im -= m * Math.sin(b * l); }
  const m = Math.exp(-a * LN[N]), nr = m * Math.cos(b * LN[N]), ni = -m * Math.sin(b * LN[N]); // N^-s
  // N^(1-s) / (s-1) + N^-s / 2
  const dr = a - 1, d = dr * dr + b * b, qr = N * (nr * dr + ni * b) / d, qi = N * (ni * dr - nr * b) / d;
  re += qr + nr / 2; im += qi + ni / 2;
  // + sum B(2k)/(2k)! s(s+1)...(s+2k-2) N^(-s-2k+1)
  let pr = a, pi = b, f = 1 / N; // the product so far, and N^(1-2k)
  for (let k = 0; k < 6; k++) {
    const tr = pr * nr - pi * ni, ti = pr * ni + pi * nr;
    re += B[k] * f * tr; im += B[k] * f * ti;
    for (const j of [1, 2]) { const r = pr * (a + j) - pi * b; pi = pr * b + pi * (a + j); pr = r; } // times (s+1)(s+2)
    f /= N * N;
  }
  return [re, im];
}

export const theta = (t: number) => t / 2 * Math.log(t / (2 * Math.PI)) - t / 2 - Math.PI / 8 + 1 / (48 * t) + 7 / (5760 * t ** 3) + 31 / (80640 * t ** 5) + 127 / (430080 * t ** 7);
export const Z = (t: number, N?: number) => { const [r, i] = zeta(0.5, t, N), p = theta(t); return r * Math.cos(p) - i * Math.sin(p); };

/** All zeros 10 < gamma <= T (ordinates of the nontrivial zeros on Re(s) = 1/2), ascending. The scan and a coarse bisection use a cheaper sum (a third of the terms: sign changes only);
 *  the root is then polished with the full sum by regula falsi (Illinois), so the values are good to about 1e-9. */
export function zeros(T: number, h = 0.1, from = 10): number[] {
  const out: number[] = [], cheap = (t: number) => Z(t, Math.ceil(t / 3) + 16);
  let t = from, z = cheap(t);
  while (t < T) {
    const t2 = t + h, z2 = cheap(t2);
    if (z * z2 < 0) {
      let lo = t, hi = t2, zl = z;
      for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2, zm = cheap(m); if (zl * zm > 0) { lo = m; zl = zm; } else hi = m; }
      let a = lo, b = hi, fa = Z(a), fb = Z(b), side = 0;
      for (let i = 0; i < 8 && b - a > 1e-10; i++) {
        const c = (a * fb - b * fa) / (fb - fa), fc = Z(c);
        if (fc * fb > 0) { b = c; fb = fc; if (side == -1) fa /= 2; side = -1; } else if (fc * fa > 0) { a = c; fa = fc; if (side == 1) fb /= 2; side = 1; } else { a = b = c; break; }
      }
      out.push((a + b) / 2);
    }
    t = t2; z = z2;
  }
  return out;
}
