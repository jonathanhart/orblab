#!/bin/sh
# tools/release-mac.sh [out]: the macOS release. -Oz, dead-stripped, stripped, ad-hoc signed, then gzipped behind an sh dropper that
# unpacks to a temp dir (deleted on exit, Ctrl-C and kill), runs it, and exits with its status. Prints the size at each stage.
out=${1:-$(dirname "$0")/../dist/TRACK01-native}; root=$(cd "$(dirname "$0")/.." && pwd); mkdir -p "$(dirname "$out")"; cd "$root" || exit 1
CAP=; [ -n "$T1CAP" ] && CAP=-DT1CAP # the headless captures (--frame, --notes ...) are for tools/verify.sh only, never shipped
w=/tmp/track01-test-release; rm -rf "$w"; mkdir -p "$w"
bun tools/mkdata.ts >/dev/null || exit 1
CF="${T1TEST:+-DT1TEST} $CAP -Oz -ffp-contract=off -std=gnu99 -Wno-deprecated-declarations -Ibuild -Icore -fno-unwind-tables -fno-asynchronous-unwind-tables -fno-stack-protector -fvisibility=hidden -ffunction-sections -fdata-sections -flto"
/usr/bin/clang $CF -arch arm64 -o "$w/t" mac/mac.c core/demo.c core/tm.c core/art.c core/raster.c core/sim.c core/synth.c core/fdlibm.c \
  -framework Cocoa -framework OpenGL -framework AudioToolbox -lm -Wl,-dead_strip -Wl,-x -Wl,-no_function_starts -Wl,-no_adhoc_codesign -Wl,-mllvm,-enable-machine-outliner=never -Wl,-mllvm,-inline-threshold=-200 2>&1 | grep -v "alignment"
/usr/bin/strip -x "$w/t" && /usr/bin/codesign -s - -i t -f "$w/t" 2>/dev/null || { echo "strip/sign failed"; exit 1; }
echo "binary (stripped, signed): $(wc -c < "$w/t") B   gzip -9: $(gzip -9 -c "$w/t" | wc -c) B"
[ -n "$BINONLY" ] && { cp "$w/t" "$out"; exit 0; } # BINONLY=1: stop after the signed binary (tools/verify.sh)
cat > "$w/head" <<'H'
#!/bin/sh
t=`mktemp -d`||exit
trap 'rm -rf $t' EXIT
tail -n +8 "$0"|tar -xJf - -C $t||exit
$t/t&c=$!
trap 'kill $c;wait $c;exit 130' INT TERM HUP
wait $c;exit
H
cp "$w/head" "$out"; tar -cf - -C "$w" t | xz --arm64 --lzma2=preset=9e,lc=1,lp=2,pb=2 -c --format=xz --check=none >> "$out"; chmod 755 "$out"
echo "release $out: $(wc -c < "$out") bytes (limit 16384)"
