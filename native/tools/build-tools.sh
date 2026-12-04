#!/bin/sh
# Builds the headless tools (notes, audio) into $1 (default /tmp/track01-test-native). Plain /usr/bin/clang: the one on PATH may be a broken shim.
out=${1:-/tmp/track01-test-native}; mkdir -p "$out"; cd "$(dirname "$0")/.." || exit 1
CF="-O2 -DT1VAR -ffp-contract=off -std=c99 -Wall -Wno-unused"
/usr/bin/clang $CF -o "$out/notes" notes.c core/sim.c core/fdlibm.c -lm &&
/usr/bin/clang $CF -o "$out/audio" audio.c core/sim.c core/synth.c core/fdlibm.c -lm
