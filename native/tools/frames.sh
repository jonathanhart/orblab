#!/bin/sh
# tools/frames.sh <native binary> <outdir> [seconds...]: the JS demo (current demo/src, built in a temp copy so dist/ is untouched) and the native
# demo draw the same instants; writes <outdir>/sbs-<t>.png (left: JS in headless Chrome, right: native, both AA 4, 480x480).
bin=$1; out=$2; shift 2; secs=${*:-15 45 75}
root=$(cd "$(dirname "$0")/../.." && pwd); mkdir -p "$out"
tmp=/tmp/track01-test-demo; rm -rf "$tmp"; cp -R "$root/demo" "$tmp" && (cd "$tmp" && bun build.ts --debug >/dev/null 2>&1) || { echo "JS debug build failed"; exit 1; }
cp "$tmp/dist/track01.debug.html" "$root/demo/dist/track01.debug.html"
list=$(echo $secs | tr ' ' ',')
(cd "$root" && HEADLESS=1 bun demo/verify.ts frames "$list" >/dev/null) || { echo "JS frames failed (is 'bun serve.ts' running in ~/orblab?)"; exit 1; }
for s in $secs; do
  "$bin" --frame "$s" "$out/n$s.ppm" && magick "$out/n$s.ppm" "$out/n$s.png" && magick "$root/demo/verify/demo-$s.png" -resize 480x480 "$out/j$s.png" && magick "$out/j$s.png" "$out/n$s.png" +append "$out/sbs-$s.png"
done
echo "$out/sbs-*.png"
