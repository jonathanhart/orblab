#!/bin/sh
# tools/verify.sh [--golden]: proves the release changed nothing you can see or hear. Builds the signed binary with the captures (-DT1CAP, same
# flags as the release otherwise) and fingerprints it: notes vs the take (checknotes.ts), audio vs the page's synth (cmpaudio.ts), frame hashes across
# the whole piece, the text screens (setup, intro, credits, DOS) and the end ANSI vs the JS demo's (ansicheck.ts). Frame/text hashes must equal
# tools/golden.txt (made from the pre-shrink build); --golden rewrites it. Headless only: no window is ever opened.
root=$(cd "$(dirname "$0")/.." && pwd); w=${TMPDIR:-/tmp}/track01-verify; mkdir -p "$w"; cd "$root" || exit 1
T1CAP=1 BINONLY=1 sh tools/release-mac.sh "$w/cap" >/dev/null || exit 1
echo "capture build: $(wc -c < "$w/cap") B"
"$w/cap" --notes "$w/notes.json" && bun ${root}/tools/checknotes.ts "$w/notes.json" || exit 1
[ -f "$w/ref.f32" ] || bun ${root}/tools/refaudio.ts "$w/ref.f32" >/dev/null || exit 1
"$w/cap" --audio "$w/a.f32" && bun ${root}/tools/cmpaudio.ts "$w/ref.f32" "$w/a.f32" || exit 1
"$w/cap" --ansi > "$w/end.ans"; bun ${root}/tools/ansicheck.ts "$w/end.ans" || exit 1
T="0 0.5 2 8 15 22 30 37 45 52 60 67 75 82 89.5"
for t in $T; do echo "$t"; done | xargs -P 6 -I{} sh -c "'$w/cap' --frame {} '$w/f{}.ppm'"
for n in setup intro credits credits-top dos; do "$w/cap" --text $n "$w/$n.ppm" || exit 1; done
{ for t in $T; do echo "frame-$t $(shasum "$w/f$t.ppm" | cut -c1-40)"; done; for n in setup intro credits credits-top dos; do echo "text-$n $(shasum "$w/$n.ppm" | cut -c1-40)"; done; echo "ansi $(shasum "$w/end.ans" | cut -c1-40)"; } > "$w/fp.txt"
if [ "$1" = --golden ]; then cp "$w/fp.txt" tools/golden.txt; echo "golden written"; exit 0; fi
if diff "$w/fp.txt" tools/golden.txt >/dev/null; then echo "frames/text/ansi: $(wc -l < "$w/fp.txt") hashes identical to golden"; else diff "$w/fp.txt" tools/golden.txt; echo "FRAME HASHES DIFFER"; exit 1; fi
