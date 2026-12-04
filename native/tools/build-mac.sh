#!/bin/sh
# Builds the macOS demo to $1 (default /tmp/track01-test-native/track01). Needs bun for the generated data.
out=${1:-/tmp/track01-test-native/track01}; mkdir -p "$(dirname "$out")"; cd "$(dirname "$0")/.." || exit 1
bun tools/mkdata.ts >/dev/null || exit 1
CF="${T1TEST:+-DT1TEST} -O2 -ffp-contract=off -std=gnu99 -Wall -Wno-unused -Wno-deprecated-declarations -Ibuild -Icore"
/usr/bin/clang $CF -arch arm64 -o "$out" mac/mac.c core/demo.c core/tm.c core/art.c core/raster.c core/sim.c core/synth.c core/fdlibm.c \
  -framework Cocoa -framework OpenGL -framework AudioToolbox -lm
