// The puzzle and the search. A random 3-SAT puzzle: n switches (true or false) and m rules, each rule three switches of which at least one
// must come out the way the rule says. Finding settings that keep every rule is NP-complete: no one knows a way that is fast on every puzzle,
// and if P != NP there is none. Checking a setting is easy: one pass over the rules.
// The search is DPLL (Davis, Putnam, Logemann, Loveland, 1962), the ancestor of every SAT solver: guess a switch, follow what the rules
// then force, and on a contradiction go back and try the other way. Every step it takes is an event, and every event is a note and a branch.
// Random puzzles have a phase transition: with few rules per switch (alpha = m/n) almost all can be solved and the search walks straight
// to an answer; with many, almost none can, and the search proves it quickly; at alpha ~ 4.27 half can and half can't, and the search is at
// its hardest. Nobody has proved where that line is exactly, or why the hard ones are hard.

/** A seeded random number generator (xorshift32): the same seed, the same puzzles, every run. */
export const rng = (s: number) => () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 2 ** 32; };

/** A literal: switch v (1..n) wanting to be true (+v) or false (-v). A rule: three literals. */
export function puzzle(n: number, m: number, r: () => number): number[][] {
  const cl: number[][] = [];
  while (cl.length < m) {
    const c: number[] = [];
    while (c.length < 3) { const v = 1 + Math.floor(r() * n); if (!c.some(l => Math.abs(l) == v)) c.push(r() < .5 ? v : -v); }
    cl.push(c);
  }
  return cl;
}

/** One step of the search. k: 0 guess, 1 forced, 2 contradiction, 3 back up, 4 solved, 5 proved impossible.
 *  v: the switch (signed: its value), node: the branch it made (guess, forced) or left (back up), c: the broken rule (contradiction). */
export type Ev = { k: number; v: number; node: number; c: number; depth: number };
/** A branch of the search tree: who it grew from, how deep, the switch it set. */
export type Node = { up: number; depth: number; v: number; guess: boolean };

/** The search, step by step, and the tree it grows. cap: give up after this many steps (it never should at these sizes). */
export function search(n: number, cl: number[][], cap = 4000) {
  const val = new Int8Array(n + 1), ev: Ev[] = [], nodes: Node[] = [{ up: -1, depth: 0, v: 0, guess: false }];
  const lit = (l: number) => val[Math.abs(l)] * Math.sign(l); // 1 kept, -1 broken, 0 open
  const grow = (up: number, v: number, guess: boolean) => (nodes.push({ up, depth: nodes[up].depth + 1, v, guess }), nodes.length - 1);
  function go(at: number): boolean {
    if (ev.length > cap) return false;
    const set: number[] = [];
    const undo = () => { for (const v of set) val[v] = 0; };
    // follow what the rules force: a rule with two broken literals and one open must have the open one
    for (;;) {
      let unit = 0, broke = -1;
      for (let i = 0; i < cl.length && broke < 0; i++) {
        let open = 0, o = 0, kept = false;
        for (const l of cl[i]) { const s = lit(l); if (s > 0) kept = true; else if (s == 0) { open++; o = l; } }
        if (kept) continue;
        if (open == 0) broke = i; else if (open == 1 && !unit) unit = o;
      }
      if (broke >= 0) { ev.push({ k: 2, v: 0, node: at, c: broke, depth: nodes[at].depth }); undo(); return false; }
      if (!unit) break;
      val[Math.abs(unit)] = Math.sign(unit); set.push(Math.abs(unit));
      at = grow(at, unit, false); ev.push({ k: 1, v: unit, node: at, c: -1, depth: nodes[at].depth });
    }
    // every rule kept? then this is an answer
    let pick = 0, best = 9;
    for (const c of cl) {
      let kept = false, open = 0, o = 0;
      for (const l of c) { const s = lit(l); if (s > 0) kept = true; else if (s == 0) { open++; if (!o) o = l; } }
      if (!kept && open < best) { best = open; pick = o; } // guess in the tightest open rule, the way that keeps it
    }
    if (!pick) return true;
    for (const l of [pick, -pick]) {
      const v = Math.abs(l); val[v] = Math.sign(l);
      const g = grow(at, l, true); ev.push({ k: 0, v: l, node: g, c: -1, depth: nodes[g].depth });
      if (go(g)) return true;
      val[v] = 0; ev.push({ k: 3, v: l, node: g, c: -1, depth: nodes[g].depth });
    }
    undo(); return false;
  }
  const ok = go(0);
  ev.push({ k: ok ? 4 : 5, v: 0, node: 0, c: -1, depth: 0 });
  return { ok, ev, nodes, val: Array.from(val) };
}
