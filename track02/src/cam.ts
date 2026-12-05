// The camera's flight, worked out once at load from the math and the music (30 steps a second, then read back smoothly): a free body with no up, tumbling slowly about all three of
// its own axes, flying wherever it faces. Nothing here is random; everything is a smooth function of time and of the zeros.
//   roll about its forward axis  <- S(t) = N(t) - theta(t)/pi - 1 at the camera's own height t (the zero-count wobble: it stays about 0 and changes sign), band-passed
//   yaw about its up axis        <- the drone's three lowest zero waves, sum w_k cos(gamma_k ln x), plus a slow drift
//   pitch about its right axis   <- the next three zeros' waves, plus a slow drift
//   steering: at each changeup a pull turns it toward the nearest zero (so it visits the zeros, arriving at any orientation); soft boundaries turn it back from sigma outside [-3, 4],
//   from straying too far from the zero reference height, and from the ground or the empty sky. No auto-levelling. Each axis is slew-limited (a turn rate that eases, at most about 6 degrees a second).
// Also the snap events: each new zero joining (rate-limited) and each close pass over a zero pit.
import { LAYOUT, ST, DUR, SEC, type Plan } from "./music";
import { theta } from "./zeta";
//#site import { nearRare } from "./rare";
//#site const homing = (T: number) => { let h = 0; for (const b of [88, 100, 108]) { const x = (T - (b * 16 * ST + 3)) / 4; h = Math.max(h, Math.exp(-x * x)); } return h; };
declare const DEBUG: boolean; // the flight's statistics (verify/path.ts and the debug build) are left out of the release
export const R30 = 30;
/** The zero reference height: the camera is steered to stay near it, and it climbs slowly through the piece. */
export const tref = (T: number) => 30 + 1.0 * T;
export const PIT = -.6; // the height of a zero's pit in the field (log|zeta| clamped at -3, times .2)
export function buildPath(P: Plan) {
  const B = 16 * ST, dt = 1 / R30, n = Math.ceil(DUR * R30) + 2, CP = new Float32Array(n * 9), G = P.G, LT = LAYOUT.map(l => l[0] * B);
  const nz = (t: number) => { let a = 0, b = G.length; while (a < b) { const m = (a + b) >> 1; if (G[m] <= t) a = m + 1; else b = m; } return a; };
  const pullAt = (T: number) => { let pl = 0; for (const lt of LT) { const x = (T - lt) / 2.2; pl = Math.max(pl, Math.exp(-x * x)); } const bar = T / B;
    return bar >= SEC.climax ? Math.max(pl, .85 * Math.min(1, (bar - SEC.climax) / 1.5) * Math.min(1, Math.max(0, (SEC.outro + 1 - bar) / 1.5))) : pl; };
  let X = .6, Y = 3, t = 24, F = [0, -.3, 1], U = [0, 1, 0], l1 = 0, l2 = 0, am = .02, oy = 0, op = 0, orr = 0, prevD = 9, prevD2 = 9;
  const norm = (v: number[]) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  F = norm(F); U = norm([U[0] - dot(U, F) * F[0], U[1] - dot(U, F) * F[1], U[2] - dot(U, F) * F[2]]);
  const slew = (o: number, tg: number) => o + Math.max(-.021 * dt, Math.min(.021 * dt, Math.max(-.105, Math.min(.105, tg)) - o)); // <= 6 deg/s, turn rate changes <= 1.2 deg/s^2
  const ev: number[][] = []; // [T, gamma, k, strength]
  let rollAcc = 0, rmin = 0, rmax = 0, yawAcc = 0, ymin = 0, ymax = 0, pitchAcc = 0, pmin = 0, pmax = 0, upside = 0, side = 0, tRev = 0, prevSign = 1, hmin = 9, hmax = 0, xmin = 9, xmax = -9, tmin = 1e9, tmax = 0;
  for (let i = 0; i < n; i++) {
    const T = i * dt, pl = pullAt(T);
    const S = t < 10 ? 0 : nz(t) - theta(t) / Math.PI - 1;
    l1 += (S - l1) * (1 - Math.exp(-dt / 4)); l2 += (S - l2) * (1 - Math.exp(-dt / 25)); const bp = l1 - l2; am += (Math.abs(bp) - am) * (1 - Math.exp(-dt / 30));
    const u = Math.LN2 + .0075 * T, yd = .5 * Math.cos(G[0] * u) + .3 * Math.cos(G[1] * u) + .2 * Math.cos(G[2] * u), yd2 = .5 * Math.cos(G[3] * u) + .3 * Math.cos(G[4] * u) + .2 * Math.cos(G[5] * u);
    orr = slew(orr, .096 * Math.tanh(bp / (1.2 * am + .005)) + .06 * Math.sin(.021 * T + .2));
    oy = slew(oy, .052 * yd + .075 * Math.sin(.0105 * T + 1.3));
    op = slew(op, .052 * yd2 + .07 * Math.sin(.0137 * T + .4));
    const idx = nz(t), gz = idx == 0 ? G[0] : idx >= G.length ? G[G.length - 1] : (t - G[idx - 1] < G[idx] - t ? G[idx - 1] : G[idx]);
    let ws = [0, 0, 0];
    const turn = (d: number[], w: number) => { const c = cross(F, norm(d)); ws = [ws[0] + w * c[0], ws[1] + w * c[1], ws[2] + w * c[2]]; };
    if (pl > .02) turn([-X, 1.4 - Y, gz - t], pl * .9);
    { const r2 = X * X + (1.8 - Y) ** 2 + (gz - t) ** 2; if (r2 < 40) turn([-X, 1.8 - Y, gz - t], 1.1 / (1 + r2)); } // each zero is a small gravity well: passing near one bends the flight round it (a toy: it never pins you)
    //#site { const hm = homing(T); if (hm > .02) turn([-X, 1.4 - Y, gz - t], hm * 1.4); } // twice a run in the groove it dives for a zero, so the celebration happens by itself
    //#site if (pl > .02) { const q = nearRare(P.rg, t, 60); if (q > 0) turn([-X, 1.4 - Y, q - t], pl * 1.6); } // rare zeros near the path are worth a visit
    const tr = tref(T), sX = Math.min(1, Math.max(0, (Math.abs(X) - 1.9) / 1.2)), sT = Math.min(1, Math.max(0, (Math.abs(t - tr) - 60) / 30)), sb = Math.max(sX, sT, Math.min(1, Math.max(0, (Y - 6) / 2)), Math.min(1, Math.max(0, (2.2 - Y) / 1.2)));
    if (sb > 0) turn([-X, 3 - Y, tr - t], sb * 1.2);
    const wl = Math.hypot(ws[0], ws[1], ws[2]); if (wl > .2) ws = ws.map(v => v * .2 / wl);
    const R = cross(U, F), om = [oy * U[0] + op * R[0] + orr * F[0] + ws[0], oy * U[1] + op * R[1] + orr * F[1] + ws[1], oy * U[2] + op * R[2] + orr * F[2] + ws[2]];
    // store this step's state, then advance it
    const o = i * 9; CP[o] = X; CP[o + 1] = Y; CP[o + 2] = t; CP[o + 3] = F[0]; CP[o + 4] = F[1]; CP[o + 5] = F[2]; CP[o + 6] = U[0]; CP[o + 7] = U[1]; CP[o + 8] = U[2];
    if (DEBUG) { rollAcc += dot(om, F) * dt; yawAcc += dot(om, U) * dt; pitchAcc += dot(om, R) * dt;
    rmin = Math.min(rmin, rollAcc); rmax = Math.max(rmax, rollAcc); ymin = Math.min(ymin, yawAcc); ymax = Math.max(ymax, yawAcc); pmin = Math.min(pmin, pitchAcc); pmax = Math.max(pmax, pitchAcc);
    if (U[1] < 0) upside++; if (Math.abs(R[1]) > .7) side++;
    const sg = Math.abs(F[2]) < .08 ? prevSign : Math.sign(F[2]); if (sg != prevSign) { tRev++; prevSign = sg; }
    hmin = Math.min(hmin, Y); hmax = Math.max(hmax, Y); xmin = Math.min(xmin, X); xmax = Math.max(xmax, X); tmin = Math.min(tmin, t); tmax = Math.max(tmax, t); }
    const dF = cross(om, F), dU = cross(om, U);
    F = norm([F[0] + dF[0] * dt, F[1] + dF[1] * dt, F[2] + dF[2] * dt]); U = [U[0] + dU[0] * dt, U[1] + dU[1] * dt, U[2] + dU[2] * dt]; const k = dot(U, F); U = norm([U[0] - k * F[0], U[1] - k * F[1], U[2] - k * F[2]]);
    const v = 1.6 * (1 - .55 * pl); X += v * F[0] * dt - sX * sX * .8 * X * dt; t += sT * sT * .8 * (tr - t) * dt; // (the soft walls also lean on the position, so they hold whatever way it faces)
    Y = Math.max(1, Math.min(8, Y + v * F[1] * dt)); t += v * F[2] * dt;
    //#site { const h2 = homing(T); if (h2 > .02 && Math.hypot(X, gz - t) < 2.5) { const k = h2 * 2.2 * dt; X -= X * k; t += (gz - t) * k; } } // a soft magnet in the dive windows: the celebration is reliable
    // a close pass over a pit: the distance to the nearest zero's pit had a minimum a step ago
    const D = Math.hypot(X, Y - PIT, t - gz);
    if (prevD < prevD2 && prevD < D && prevD < 2.2) ev.push([T - dt, gz, idx, .55]);
    prevD2 = prevD; prevD = D;
  }
  for (let k = 1; k <= P.join.length; k++) ev.push([P.join[k - 1], G[k - 1], k, 1]);
  ev.sort((a, b) => a[0] - b[0] || b[3] - a[3]);
  const acc: number[][] = []; let last = -9; // rate limit: no strobing where the zeros are dense
  for (const e of ev) { const gap = e[3] > .9 ? (e[2] < 40 ? .4 : .8) : .6; if (e[0] - last >= gap) { acc.push(e); last = e[0]; } }
  const deg = (r: number) => Math.round(r * 180 / Math.PI);
  const stats = !DEBUG ? 0 : { rollDeg: [deg(rmin), deg(rmax)], yawDeg: [deg(ymin), deg(ymax)], pitchDeg: [deg(pmin), deg(pmax)], upsidePct: Math.round(100 * upside / n), sidewaysPct: Math.round(100 * side / n), tDirectionReversals: tRev, altitude: [+hmin.toFixed(2), +hmax.toFixed(2)], sigma: [+(xmin + .5).toFixed(2), +(xmax + .5).toFixed(2)], t: [Math.round(tmin), Math.round(tmax)], snaps: acc.length, joinSnaps: acc.filter(e => e[3] > .9).length, passSnaps: acc.filter(e => e[3] < .9).length };
  return { CP, n, EV: acc, stats };
}
