# Track 05: 4.27

P vs NP, played. A real SAT solver (DPLL, 1962) works through random 3-SAT puzzles, and every step of its search is a note and a branch:
a guess forks the tree and rings a bell, a forced move tumbles out as a pluck, a contradiction is the broken rule's three switches clashing,
a back-up is a branch going dark. When it finds an answer, the answer is checked in one pass, a single rising zip across every rule, and the
tree turns gold: finding is hard, checking is easy. Whether that gap is real is the P vs NP question.

The puzzles climb through rules-per-switch from 1 to 16. Around 4.27 (the phase transition of random 3-SAT) half the puzzles have an answer
and half don't, and the search is at its hardest; nobody has proved where that line sits exactly, or why. Nothing about the piece's form is
composed: how long each puzzle plays is how hard it was. The curve in the corner plots every finished puzzle, so the hardness peak draws itself.

- `src/sat.ts`: the puzzles and the solver. `bun track05/tools/curve.ts [n]` measures the phase transition.
- `src/score.ts`: the timeline (120 bpm, a 32nd grid; a sweep is about 4 minutes, then a new one, for ever). `?seed=N` replays a run.
- `src/music.ts`: the synth, in a worker. `src/main.ts`: the tree (WebGL), the readout, the cards.
- `bun track05/build.ts` builds `dist/TRACK05` (about 11 KB, all in). `bun track05/verify.ts frames|perf` checks it headless.
- `bun track05/tools/video.ts [seconds] [fps] [WxH] [out.mp4]` renders a video.

Keys: drag to turn and zoom, m mutes, t brings the title back, Esc ends. There is one more, for anyone who types the question.
