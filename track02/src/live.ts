// Site only (synja.com): the camera flown by hand. Once a visitor drags (or uses the wheel), the camera leaves the pre-computed flight and is integrated live from where it is:
// the drag turns the camera's own frame and it flies where it points; when they let go it keeps its orientation and direction. After about 12 s with no input the autopilot
// (the same laws as cam.ts: roll from S(t), yaw and pitch from the drone's zero waves, the pull to the nearest zero at each changeup, the soft walls) fades back in over about 8 s,
// its turn rates blending in from zero, so it carries on from the visitor's position and orientation. The soft walls lean on a lost visitor only when they have let go, and gently.
// Scalars and one preallocated Float64Array (no allocation per frame). lv: 0-2 X, Y, t; 3-5 forward; 6-8 up (the same layout as a row of the pre-computed path); 9-11 the autopilot's
// yaw, pitch and roll rates; 12-14 S filters; 15 live; 16 last input time; 17 dragging pointer; 18-19 its position; 20 shift at the start; 21 autopilot level; 22 last frame time.
import { LAYOUT, ST, SEC, type Plan } from "./music";
import { theta } from "./zeta";
import { tref, PIT } from "./cam";
import { nearRare } from "./rare";
export const AUTO_AFTER = 12, AUTO_FADE = 8;
export function makeLive(P: Plan) {
  const G = P.G, B = 16 * ST, LT = LAYOUT.map(l => l[0] * B);
  const nz = (t: number) => { let a = 0, b = G.length; while (a < b) { const m = (a + b) >> 1; if (G[m] <= t) a = m + 1; else b = m; } return a; };
  const pullAt = (T: number) => { let pl = 0; for (let i = 0; i < LT.length; i++) { const x = (T - LT[i]) / 2.2; pl = Math.max(pl, Math.exp(-x * x)); } const bar = T / B;
    return bar >= SEC.climax ? Math.max(pl, .85 * Math.min(1, (bar - SEC.climax) / 1.5) * Math.min(1, Math.max(0, (SEC.outro + 1 - bar) / 1.5))) : pl; };
  const slew = (o: number, tg: number, dt: number) => o + Math.max(-.021 * dt, Math.min(.021 * dt, Math.max(-.105, Math.min(.105, tg)) - o));
  const wv = new Float64Array(3), cl = (v: number) => Math.min(1, Math.max(0, v));
  /** Add a turn rate that swings the forward axis (fx, fy, fz) toward (dx, dy, dz) to wv. */
  const turn = (fx: number, fy: number, fz: number, dx: number, dy: number, dz: number, w: number) => { const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; wv[0] += w * (fy * dz - fz * dy); wv[1] += w * (fz * dx - fx * dz); wv[2] += w * (fx * dy - fy * dx); };
  /** Turn the frame by yaw (about up), pitch (about right) and roll (about forward), in its own axes, then keep it orthonormal. */
  function rot(lv: Float64Array, ya: number, pi: number, ro: number) {
    let fx = lv[3], fy = lv[4], fz = lv[5], ux = lv[6], uy = lv[7], uz = lv[8];
    let px = uy * fz - uz * fy, py = uz * fx - ux * fz, pz = ux * fy - uy * fx, s = Math.sin(ya), c = Math.cos(ya), gx = fx * c + px * s, gy = fy * c + py * s, gz = fz * c + pz * s;
    px = px * c - fx * s; py = py * c - fy * s; pz = pz * c - fz * s; fx = gx; fy = gy; fz = gz;
    s = Math.sin(pi); c = Math.cos(pi); gx = fx * c + ux * s; gy = fy * c + uy * s; gz = fz * c + uz * s; ux = ux * c - fx * s; uy = uy * c - fy * s; uz = uz * c - fz * s; fx = gx; fy = gy; fz = gz;
    s = Math.sin(ro); c = Math.cos(ro); gx = ux * c + px * s; gy = uy * c + py * s; gz = uz * c + pz * s; ux = gx; uy = gy; uz = gz;
    let l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l; const k = ux * fx + uy * fy + uz * fz; ux -= k * fx; uy -= k * fy; uz -= k * fz; l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
    lv[3] = fx; lv[4] = fy; lv[5] = fz; lv[6] = ux; lv[7] = uy; lv[8] = uz;
  }
  /** One step of the live flight. auto: the autopilot's level 0..1; held: a drag is in progress (then nothing turns the camera but the hand, and the walls do not lean on it). */
  function step(lv: Float64Array, T: number, dt: number, auto: number, held: boolean, dive = false) {
    let X = lv[0], Y = lv[1], t = lv[2], fx = lv[3], fy = lv[4], fz = lv[5], ux = lv[6], uy = lv[7], uz = lv[8];
    if (!held) {
      const S = t < 10 ? 0 : nz(t) - theta(t) / Math.PI - 1;
      lv[12] += (S - lv[12]) * (1 - Math.exp(-dt / 4)); lv[13] += (S - lv[13]) * (1 - Math.exp(-dt / 25)); const bp = lv[12] - lv[13]; lv[14] += (Math.abs(bp) - lv[14]) * (1 - Math.exp(-dt / 30));
      const u = Math.LN2 + .0075 * T, yd = .5 * Math.cos(G[0] * u) + .3 * Math.cos(G[1] * u) + .2 * Math.cos(G[2] * u), yd2 = .5 * Math.cos(G[3] * u) + .3 * Math.cos(G[4] * u) + .2 * Math.cos(G[5] * u);
      lv[11] = slew(lv[11], auto * (.096 * Math.tanh(bp / (1.2 * lv[14] + .005)) + .06 * Math.sin(.021 * T + .2)), dt);
      lv[9] = slew(lv[9], auto * (.052 * yd + .075 * Math.sin(.0105 * T + 1.3)), dt);
      lv[10] = slew(lv[10], auto * (.052 * yd2 + .07 * Math.sin(.0137 * T + .4)), dt);
      wv[0] = wv[1] = wv[2] = 0;
      const hm = ((): number => { let h = 0; for (const b of [88, 100, 108]) { const x = (T - (b * B + 3)) / 4; h = Math.max(h, Math.exp(-x * x)); } return h; })() * auto;
      if (hm > .02) { const idx = nz(t), gz = idx == 0 ? G[0] : idx >= G.length ? G[G.length - 1] : (t - G[idx - 1] < G[idx] - t ? G[idx - 1] : G[idx]); turn(fx, fy, fz, -X, 1.4 - Y, gz - t, hm * 1.4); }
      { const idx = nz(t), gz = idx == 0 ? G[0] : idx >= G.length ? G[G.length - 1] : (t - G[idx - 1] < G[idx] - t ? G[idx - 1] : G[idx]), r2 = X * X + (1.8 - Y) ** 2 + (gz - t) ** 2;
        if (r2 < 40) turn(fx, fy, fz, -X, 1.8 - Y, gz - t, 1.1 / (1 + r2)); // the well (as in cam.ts)
        if (dive) { turn(fx, fy, fz, -X, 1.8 - Y, gz - t, 1.8); if (r2 < 9) { const k = 2.4 * dt; X -= X * k; t += (gz - t) * k; } } } // the explorer holds G or space: fall into the vortex
      const pl = pullAt(T) * auto;
      if (pl > .02) { const idx = nz(t), gz = idx == 0 ? G[0] : idx >= G.length ? G[G.length - 1] : (t - G[idx - 1] < G[idx] - t ? G[idx - 1] : G[idx]); turn(fx, fy, fz, -X, 1.4 - Y, gz - t, pl * .9); const q = nearRare(P.rg, t, 60); if (q > 0) turn(fx, fy, fz, -X, 1.4 - Y, q - t, pl * 1.6); }
      const tr = tref(T), sX = cl((Math.abs(X) - 1.9) / 1.2), sT = cl((Math.abs(t - tr) - 60) / 30), sb = Math.max(sX, sT, cl((Y - 6) / 2), cl((2.2 - Y) / 1.2)), wl = Math.max(auto, .6 * Math.max(cl((Math.abs(X) - 12) / 8), cl((Math.abs(t - tr) - 250) / 150), cl((Y - 25) / 15))); // while steering, and for 12 s after, the walls lean only on a visitor who is truly far out (then gently)
      if (sb > 0) turn(fx, fy, fz, -X, 3 - Y, tr - t, sb * 1.2 * wl);
      let wx = wv[0], wy = wv[1], wz = wv[2]; const w = Math.hypot(wx, wy, wz); if (w > .2) { wx *= .2 / w; wy *= .2 / w; wz *= .2 / w; }
      const rx = uy * fz - uz * fy, ry = uz * fx - ux * fz, rz = ux * fy - uy * fx;
      const ox = lv[9] * ux + lv[10] * rx + lv[11] * fx + wx, oy = lv[9] * uy + lv[10] * ry + lv[11] * fy + wy, oz = lv[9] * uz + lv[10] * rz + lv[11] * fz + wz;
      let dfx = oy * fz - oz * fy, dfy = oz * fx - ox * fz, dfz = ox * fy - oy * fx; const dux = oy * uz - oz * uy, duy = oz * ux - ox * uz, duz = ox * uy - oy * ux;
      fx += dfx * dt; fy += dfy * dt; fz += dfz * dt; ux += dux * dt; uy += duy * dt; uz += duz * dt;
      let l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l; const k = ux * fx + uy * fy + uz * fz; ux -= k * fx; uy -= k * fy; uz -= k * fz; l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
      // the soft walls on the position too, capped (a far-out visitor is eased home, not yanked)
      X -= Math.sign(X) * Math.min(2, sX * sX * .8 * Math.abs(X)) * dt * wl; t += Math.sign(tr - t) * Math.min(2, sT * sT * .8 * Math.abs(tr - t)) * dt * wl;
    }
    lv[3] = fx; lv[4] = fy; lv[5] = fz; lv[6] = ux; lv[7] = uy; lv[8] = uz;
    const v = 1.6 * (1 - .55 * pullAt(T) * auto); lv[0] = X + v * fx * dt; lv[1] = Math.max(1.05, Math.min(60, Y + v * fy * dt)); lv[2] = t + v * fz * dt;
    if (auto > .02) { let hm = 0; for (const b of [88, 100, 108]) { const x = (T - (b * B + 3)) / 4; hm = Math.max(hm, Math.exp(-x * x)); } hm *= auto; const nzi = nz(lv[2]), gz = G[Math.min(G.length - 1, nzi > 0 && (nzi >= G.length || lv[2] - G[nzi - 1] < G[nzi] - lv[2]) ? nzi - 1 : nzi)]; if (hm > .02 && Math.hypot(lv[0], gz - lv[2]) < 2.5) { const k = hm * 2.2 * dt; lv[0] -= lv[0] * k; lv[2] += (gz - lv[2]) * k; } }
  }
  return { rot, step, PIT };
}
