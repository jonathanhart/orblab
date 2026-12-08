#!/bin/sh
# Double-click in Finder: the orblab state of affairs (status.ts) in a Terminal window.
cd "$(dirname "$0")" && bun status.ts
printf "press return to close "; read _
