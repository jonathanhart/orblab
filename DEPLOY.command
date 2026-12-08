#!/bin/sh
# Double-click in Finder: build every track and synja.com, check, deploy, confirm it is live (deploy.ts).
cd "$(dirname "$0")" && bun deploy.ts "$@"
printf "press return to close "; read _
