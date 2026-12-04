// bun native/tools/ansicheck.ts <captured stdout>: the native end ANSI must equal demo/dist/credits.utf8.ans (the JS demo's, from the same art).
const a = await Bun.file(Bun.argv[2]).text(), b = await Bun.file(`${import.meta.dir}/../../demo/dist/credits.utf8.ans`).text();
console.log(a === b ? `end ANSI identical (${a.length} bytes)` : "end ANSI DIFFERS"); process.exit(a === b ? 0 : 1);
