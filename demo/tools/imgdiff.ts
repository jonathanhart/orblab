// bun demo/tools/imgdiff.ts [--all] [--base=<dir>] [--after=<dir>] [seconds,...]   (dirs relative to demo/verify; defaults before and .)
// Compares demo/verify/before/demo-<t>.png with demo/verify/demo-<t>.png: mean absolute difference (in 1/255 units, RGB),
// the worst 24x24 block's mean difference, and the share of pixels off by more than 8/255. For every instant whose mean
// exceeds 1/255 (or with --all) it writes demo/verify/side-<t>.png: before | after | difference x8.
import { inflateSync, deflateSync, crc32 } from "node:zlib";
const dir = import.meta.dir + "/../verify";
const T = Bun.argv.slice(2).find(a => !a.startsWith("--"))?.split(",") ?? "0.5,2,8,15,30,45,60,75,89.5".split(",");
const arg = (n: string, d: string) => Bun.argv.find(a => a.startsWith(n + "="))?.slice(n.length + 1) ?? d, BASE = arg("--base", "before"), AFTER = arg("--after", "."), all = Bun.argv.includes("--all"), crop = Bun.argv.find(a => a.startsWith("--crop="))?.slice(7).split(",").map(Number); // --crop=x,y,w,h,zoom writes crop-<t>.png (before | after, zoomed)

function decode(buf: Uint8Array) {
  const dv = new DataView(buf.buffer, buf.byteOffset); let p = 8, w = 0, h = 0, ct = 0; const idat: Uint8Array[] = [];
  while (p < buf.length) {
    const n = dv.getUint32(p), type = String.fromCharCode(...buf.slice(p + 4, p + 8)), d = buf.subarray(p + 8, p + 8 + n);
    if (type == "IHDR") { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); ct = buf[p + 17]; } else if (type == "IDAT") idat.push(d);
    p += 12 + n;
  }
  const bpp = ct == 6 ? 4 : 3, raw = inflateSync(Buffer.concat(idat)), out = new Uint8Array(w * h * 4), stride = w * bpp, cur = new Uint8Array(stride), prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      const pr = f == 0 ? 0 : f == 1 ? a : f == 2 ? b : f == 3 ? (a + b) >> 1 : (() => { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; })();
      cur[x] = (line[x] + pr) & 255;
    }
    for (let x = 0; x < w; x++) out.set([cur[x * bpp], cur[x * bpp + 1], cur[x * bpp + 2], 255], (y * w + x) * 4);
    prev.set(cur);
  }
  return { w, h, d: out };
}
function encode(w: number, h: number, d: Uint8Array) {
  const raw = new Uint8Array((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) raw.set(d.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  const chunk = (t: string, b: Uint8Array) => { const o = new Uint8Array(12 + b.length), dv = new DataView(o.buffer); dv.setUint32(0, b.length); o.set(new TextEncoder().encode(t), 4); o.set(b, 8); dv.setUint32(8 + b.length, crc32(o.subarray(4, 8 + b.length))); return o; };
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer); dv.setUint32(0, w); dv.setUint32(4, h); ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array(0))]);
}
console.log("t        mean(/255)  worst24x24  >8/255   bias(after-before)");
for (const t of T) {
  const a = decode(new Uint8Array(await Bun.file(`${dir}/${BASE}/demo-${t}.png`).arrayBuffer())), b = decode(new Uint8Array(await Bun.file(`${dir}/${AFTER}/demo-${t}.png`).arrayBuffer()));
  const { w, h } = a, B = 24, blocks = new Float64Array(Math.ceil(w / B) * Math.ceil(h / B)); let sum = 0, big = 0, signed = 0;
  const diff = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; let m = 0, mx = 0;
    for (let c = 0; c < 3; c++) { signed += b.d[i + c] - a.d[i + c]; const e = Math.abs(a.d[i + c] - b.d[i + c]); m += e; mx = Math.max(mx, e); diff[i + c] = Math.min(255, e * 8); }
    diff[i + 3] = 255; m /= 3; sum += m; if (mx > 8) big++; blocks[(y / B | 0) * Math.ceil(w / B) + (x / B | 0)] += m;
  }
  const mean = sum / (w * h), worst = Math.max(...blocks) / (B * B);
  console.log(`${String(t).padEnd(8)} ${mean.toFixed(3).padStart(8)}  ${worst.toFixed(2).padStart(9)}  ${(100 * big / (w * h)).toFixed(2)}%   ${(signed / (w * h * 3)).toFixed(3)}`);
  if (crop) {
    const [cx, cy, cw, ch, z] = crop, o = new Uint8Array(cw * z * 2 * ch * z * 4);
    for (let y = 0; y < ch * z; y++) for (let x = 0; x < cw * z * 2; x++) { const src = x < cw * z ? a : b, sx = cx + ((x % (cw * z)) / z | 0), sy = cy + (y / z | 0); o.set(src.d.subarray((sy * w + sx) * 4, (sy * w + sx) * 4 + 4), (y * cw * z * 2 + x) * 4); }
    await Bun.write(`${dir}/crop-${t}.png`, encode(cw * z * 2, ch * z, o));
  }
  if (all || mean > 1) {
    const s = new Uint8Array(w * 3 * h * 4);
    for (let y = 0; y < h; y++) { s.set(a.d.subarray(y * w * 4, (y + 1) * w * 4), y * w * 12); s.set(b.d.subarray(y * w * 4, (y + 1) * w * 4), y * w * 12 + w * 4); s.set(diff.subarray(y * w * 4, (y + 1) * w * 4), y * w * 12 + w * 8); }
    await Bun.write(`${dir}/side-${t}.png`, encode(w * 3, h, s));
  }
}
