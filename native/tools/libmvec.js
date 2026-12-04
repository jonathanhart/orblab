// V8 oracle for the fdlibm port: node's Math.* on a fixed random input set, as hex bit patterns. (node = V8, same as Chrome's ieee754.)
const fs = require("fs");
let s = 12345; const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const f = new Float64Array(1), u = new BigUint64Array(f.buffer);
const bits = x => { f[0] = x; return u[0].toString(16); };
const rows = [];
const add = (fn, x, y) => rows.push([fn, bits(x), bits(y)].join(" "));
for (let i = 0; i < 400000; i++) {
  const m = [1, 4, 100, 20000, 1500000][i % 5], x = (r() * 2 - 1) * m;
  add("sin", x, Math.sin(x)); add("cos", x, Math.cos(x));
  const e = (r() * 2 - 1) * (i % 3 ? 30 : 2); add("exp", e, Math.exp(e));
  const a = r() * 2 - 1; add("acos", a, Math.acos(a));
  if (i % 4 == 0) { const p = [r() * 3 - 1.5, r() * 3 - 1.5, r() * 3 - 1.5]; rows.push(["hypot", bits(p[0]), bits(p[1]), bits(p[2]), bits(Math.hypot(...p))].join(" ")); }
}
for (let k = 0; k < 20000; k++) { const x = k * Math.PI / 2; add("sin", x, Math.sin(x)); add("cos", x, Math.cos(x)); add("sin", -x, Math.sin(-x)); }
fs.writeFileSync(process.argv[2], rows.join("\n"));
