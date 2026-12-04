// bun native/tools/mkdata.ts [outdir]: writes build/data.h from the demo's sources: the fragment shader (GLSL 4.10 core), the IBM font
// glyphs, and the release's group name (demo/group.txt, gitignored; the generated file is gitignored too, never committed).
import { mkdir } from "node:fs/promises";
const root = `${import.meta.dir}/../..`, out = Bun.argv[2] ?? `${import.meta.dir}/../build`;
await mkdir(out, { recursive: true });
const group = (await Bun.file(`${root}/demo/group.txt`).text().catch(() => "")).trim();

// The page's own GLSL minifier (demo/build.ts), kept in step: collapse whitespace, shorten names that are not built-ins or uniforms.
const KEEP = new Set(`float int bool void vec2 vec3 vec4 mat2 sampler2D const uniform attribute precision highp mediump lowp if else for return break continue discard out in inout true false
  abs sign sqrt pow exp log sin cos acos atan tan floor ceil round fract mod min max clamp mix smoothstep length dot cross normalize reflect texture texture2D step main gl_FragCoord gl_FragColor gl_Position gl_VertexID
  ivec2 ivec3 ivec4 bvec2 bvec3 bvec4 equal notEqual lessThan greaterThan any all not inversesqrt radians`.split(/\s+/));
const UNI = new Map<string, string>(); // uniform name -> name in the shader (mac.c asks for them by UN_<name>, written into data.h)
function rename(src: string) {
  const keep = new Set(KEEP);
  for (const m of src.matchAll(/uniform[^;]*;/g)) for (const n of m[0].replace(/^uniform\s+\w+/, "").match(/[A-Za-z_]\w*/g)!) UNI.set(n, n);
  for (const t of "float vec2 vec3 vec4 sampler2D int".split(" ")) keep.add(t);
  const count = new Map<string, number>();
  for (const m of src.matchAll(/(?<![\w.])[A-Za-z_]\w*/g)) if (!keep.has(m[0])) count.set(m[0], (count.get(m[0]) ?? 0) + 1);
  const used = new Set(keep), map = new Map<string, string>();
  const gen = function* () { for (const n of "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ") yield n; for (const a of "abcdefghijklmnopqrstuvwxyz") for (const b of "abcdefghijklmnopqrstuvwxyz") yield a + b; }();
  for (const [n] of [...count].sort((a, b) => b[1] - a[1])) { let g; do g = gen.next().value!; while (used.has(g)); used.add(g); map.set(n, g); }
  for (const n of UNI.keys()) UNI.set(n, map.get(n) ?? n);
  return src.replace(/(?<![\w.])[A-Za-z_]\w*/g, n => map.get(n) ?? n);
}
const tidy = (src: string) => src
  .replace(/ ?([{}()\[\];,=<>?:*\/&|!]) ?/g, "$1")
  .replace(/ ?([+-]) ?/g, (m, op, i, t) => (t[i - 1] === op || t[i + m.length] === op || /[a-z_\d.]e$/i.test(t.slice(0, i))) ? m : op)
  .replace(/(\d)\.0(?!\d)/g, "$1.").replace(/(^|[^\w.])0\.(\d)/g, "$1.$2").replace(/(\.\d*?)0+(?![\d.e\w])/g, "$1").trim()
  .replace("precision highp float;", ""); // desktop GL has no precision; same value, fewer digits
// Top-level functions nothing calls (the page's shader carries a stray hash()): dropped, they would only cost bytes.
function dropDead(src: string) {
  for (;;) {
    let hit = false;
    for (const m of src.matchAll(/(?:^|[};])\s*(?:float|int|bool|void|vec[234]|mat2)\s+([A-Za-z_]\w*)\s*\(/g)) {
      const name = m[1]; if (name === "main" || src.split(new RegExp(`(?<![\\w.])${name}(?!\\w)`)).length > 2) continue;
      const start = m.index! + m[0].search(/\S/) + (m[0].startsWith("}") || m[0].startsWith(";") ? 1 : 0);
      const open = src.indexOf("{", start); let d = 0, i = open;
      for (; i < src.length; i++) { if (src[i] === "{") d++; else if (src[i] === "}" && --d === 0) break; }
      src = src.slice(0, start) + src.slice(i + 1); hit = true; break;
    }
    if (!hit) return src;
  }
}
const glslMin = (src: string) => rename(dropDead(tidy(src)));

let glsl = await Bun.file(`${root}/demo/src/hex.glsl`).text();
glsl = glsl.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "").replace(/\s+/g, " ").trim()
  .replace("precision highp float;", "precision highp float; out vec4 fc;").replace("uniform float uFade;", "uniform float uFade, uKeyStep;").replace("0.8975979", "uKeyStep")
  // smoothstep with edge0 > edge1 is undefined in GLSL; WebGL (ANGLE) gives the reversed ramp, Apple's GL does not: write them as 1 - smoothstep
  .replace(/smoothstep\(wdt, (wdt \* [\d.]+), d\)/g, "(1.0 - smoothstep($1, wdt, d))").replace("smoothstep(R, R - 0.06, e)", "(1.0 - smoothstep(R - 0.06, R, e))")
  .replace(/gl_FragColor/g, "fc").replace(/texture2D/g, "texture");
if (!Bun.argv.includes("--readable")) glsl = glslMin(glsl);
glsl = "#version 410 core\n" + glsl;

const vga: Record<string, number[]> = await Bun.file(`${root}/demo/src/vga.json`).json();
let used = group + "0123456789%abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-_:\\ "; // (letters for the DOS prompt, which you can type at)
for (const f of ["core/art.c", "core/demo.c", "mac/mac.c"]) for (const m of (await Bun.file(`${import.meta.dir}/../${f}`).text()).matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) used += m[1];
const all = Object.keys(vga).filter(k => k.length === 1 && k.charCodeAt(0) < 127).sort();
const keys = Bun.argv.includes("--all-glyphs") ? all : [...new Set(used)].filter(c => all.includes(c)).sort();
const cstr = (s: string) => JSON.stringify(s);
const d = keys.map(k => "{" + vga[k].slice(2, 15).join(",") + "}").join(",");
await Bun.write(`${out}/data.h`, `// generated by native/tools/mkdata.ts; do not edit, do not commit
${[...UNI].map(([a, b]) => `#define UN_${a} ${cstr(b)}\n`).join("")}static const char HEX_FS[] = ${cstr(glsl)};
static const char GROUP[] = ${cstr(group)};
static const char FONT_CH[] = ${cstr(keys.join(""))};
static const unsigned char FONT_D[][13] = {${d}};
`);
console.log(`data.h: shader ${glsl.length} B, ${keys.length} glyphs, group ${group ? "set" : "empty"}`);
