// The text-mode parts of the demo, like a 90s PC demo: setup screen, loading, title card, BBS-style credits, exit to DOS.
// Each stage is a promise that resolves when it is over; `h.key` is the current stage's input handler (keys and clicks).
import { k, put, text, clear, screen, view, COLS } from "../../demo/src/textmode";
import { credits as creditsArt, intro as introArt, SLOGAN, type Cell } from "./art";
import GROUP from "group:name";
import { zeta } from "./zeta";

export const h: { key?: (e: KeyboardEvent | MouseEvent) => void } = {};
export const TITLE = (GROUP ? `${GROUP} - ` : "") + "Track 02: Zeta Seeking Zero";
export const opts = { snd: 1, hi: /low/.test(location.hash) ? 1 : 0, loop: 0 }; // loop 0 = "Yes": it runs forever until the viewer keys out // indexes into the setup lists
const frames = (f: (t: number) => boolean | void) => { const t0 = performance.now(), step = () => { if (!f(performance.now() - t0)) requestAnimationFrame(step); }; step(); };
const cell = (e: MouseEvent): [number, number] => { const r = k.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * COLS | 0, (e.clientY - r.top) / r.height * 25 | 0]; };

// ---------- setup ----------
const LISTS = [
  ["Gravis UltraSound      port 240, irq 11, dma 1", "Sound Blaster 16       port 220, irq 5, dma 1", "No sound"],
  ["High  (full)", "Low   (half)"],
  ["Yes", "No"],
];
const POS = [[17, 6, 15, 5, "Sound device"], [17, 11, 15, 10, "Detail"], [42, 11, 40, 10, "Loop"]] as const; // option x, first option y, header x, header y, header
const KEYS = ["snd", "hi", "loop"] as const;

/** The setup dialog. Resolves with the choices (opts), or null on Esc. */
export function setup() {
  let focus = 0;
  const draw = () => {
    screen(25);
    for (let y = 1; y < 24; y++) for (let x = 0; x < COLS; x++) put(x, y, "░", 9, 1);
    text(0, 0, " ".repeat(COLS), 0, 7); text(1, 0, TITLE, 0, 7); text(COLS - 6, 0, "Setup", 0, 7);
    text(0, 24, " ".repeat(COLS), 0, 7); text(1, 24, "Arrows: choose   Enter: start   Esc: quit", 0, 7);
    const X = 12, Y = 3, w = 56, hh = 16;
    for (let y = 0; y <= hh; y++) for (let x = 0; x <= w; x++) put(X + x, Y + y, " ", 0, 7);
    for (let y = 1; y <= hh + 1; y++) for (let x = 0; x < 2; x++) put(X + w + 1 + x, Y + y, " ", 7, 0); // shadow
    for (let x = 2; x <= w + 2; x++) put(X + x, Y + hh + 1, " ", 7, 0);
    for (let x = 0; x <= w; x++) { put(X + x, Y, "▄", 7, 1); put(X + x, Y + hh, "▀", 7, 1); }
    for (let y = 1; y < hh; y++) { put(X, Y + y, "▐", 7, 1); put(X + w, Y + y, "▌", 7, 1); }
    text(X + 24, Y + 1, " Setup ", 14, 7);
    LISTS.forEach((list, g) => {
      const [x, y, hx, hy, name] = POS[g];
      text(hx, hy, name, 4, 7);
      list.forEach((s, i) => { const on = opts[KEYS[g]] == i; text(x, y + i, `(${on ? "*" : " "}) ${s}`, g == focus && on ? 15 : 0, g == focus && on ? 2 : 7); });
    });
    text(X + 21, Y + 12, "<  Start  >", 15, 2);
    view();
  };
  draw();
  return new Promise<typeof opts | null>(res => {
    h.key = e => {
      if (e instanceof MouseEvent) {
        const [cx, cy] = cell(e);
        const g = LISTS.findIndex((l, g) => cy >= POS[g][1] && cy < POS[g][1] + l.length && cx >= POS[g][0] && cx < POS[g][0] + 46);
        if (g < 0) return res(opts);
        focus = g; opts[KEYS[g]] = cy - POS[g][1];
      } else if (e.key == "Enter") return res(opts);
      else if (e.key == "Escape") return res(null);
      else if (e.key == "ArrowUp" || e.key == "ArrowDown") opts[KEYS[focus]] = Math.min(LISTS[focus].length - 1, Math.max(0, opts[KEYS[focus]] + (e.key == "ArrowUp" ? -1 : 1)));
      else if (e.key == "ArrowLeft" || e.key == "ArrowRight" || e.key == "Tab") focus = (focus + (e.key == "ArrowLeft" ? 2 : 1)) % 3;
      else return;
      e.preventDefault(); draw();
    };
  });
}

// ---------- loading: lines appearing, with a progress bar built from the shade characters ----------
export function loading() {
  screen(25); clear();
  let y = 2; // a margin: two rows down, three columns in
  const line = (s: string, fg = 7) => { text(3, y++, s, fg); view(); return y - 1; };
  line(TITLE, 15); y++;
  /** A bar on row `r`: p from 0 to 1, the leading edge shaded ░▒▓ into the solid part. */
  const bar = (r: number, p: number) => {
    const n = 32, f = p * n;
    for (let i = 0; i < n; i++) put(37 + i, r, i < f ? "░▒▓█"[Math.min(3, Math.floor((f - i) * 4))] : "░", i < f ? 11 : 1, 0);
    text(70, r, `${Math.round(p * 100)}%`.padStart(4), 7); view();
  };
  return { line, bar };
}

// ---------- title card ----------
const art = (c: Cell[]) => { screen(c.length / COLS); c.forEach(([ch, f, b], i) => put(i % COLS, i / COLS | 0, ch, f, b)); return c.length / COLS; };
/** The title card waits for a key or a click (no timeout: a key pressed as it timed out landed in the piece and skipped it). */
export function intro() {
  art(introArt(GROUP)); view();
  return new Promise<void>(res => { h.key = () => res(); });
}

// ---------- credits: the BBS way, 2400 baud ----------
/** Characters arrive left to right, top to bottom at 240 a second, the screen scrolling with the cursor. */
export function credits() {
  const c = creditsArt(GROUP), rows = c.length / COLS;
  screen(rows);
  let n = 0;
  return new Promise<void>(res => {
    let done = false;
    h.key = () => { done = true; res(); };
    frames(t => {
      const to = Math.min(c.length, t * 0.24 | 0);
      for (; n < to; n++) { const [ch, f, b] = c[n]; put(n % COLS, n / COLS | 0, ch, f, b); }
      const cy = n / COLS | 0;
      view(Math.max(0, Math.min(rows * 16 - 400, (cy + 1) * 16 - 400)), n < c.length ? [n % COLS, cy] : undefined);
      return done; // the finished page stays up until someone presses a key or clicks
    });
  });
}

// ---------- the exit to DOS ----------
const PROMPT = "C:\\DEMOS\\TRACK02>";
/** Back at the prompt, the way a demo quit, and it's a real prompt: type at it. TRACK02 runs it again,
 *  EXIT (or Esc) quits; it waits for you as long as it takes; DIR, CLS, VER, HELP and anything else answer like DOS. */
export function dos(quit: () => void) {
  screen(25);
  const out = ["", "Track 02: Zeta Seeking Zero", ...(GROUP ? [`${GROUP}: code, music and graphics`] : []), SLOGAN, ""];
  let cmd = "", cur: [number, number] = [0, 0], live = true;
  const draw = () => {
    clear();
    const all = [...out, PROMPT + cmd], top = Math.max(0, all.length - 25);
    all.slice(top).forEach((s, y) => text(0, y, s.slice(0, COLS), 7));
    cur = [Math.min(COLS - 1, (PROMPT + cmd).length), all.length - 1 - top];
  };
  return new Promise<void>(res => {
    h.key = e => {
      if (!(e instanceof KeyboardEvent)) return;
      if (e.key == "Escape") return quit();
      if (e.key == "Backspace") cmd = cmd.slice(0, -1);
      else if (e.key == "Enter") {
        const c = cmd.trim().toLowerCase();
        out.push(PROMPT + cmd); cmd = "";
        if (c == "track02" || c == "track02.exe" || c == "zetaseek" || c == "zetaseek.exe") { live = false; return res(); }
        if (c == "exit" || c == "quit") return quit();
        if (c == "cls") out.length = 0;
        else if (c == "dir") out.push("", ` Volume in drive C is ${(GROUP || "TRACK02").toUpperCase()}`, " Directory of C:\\DEMOS\\TRACK02", "", "ZETASEEK EXE      <16K  12-05-26", "        1 file(s)", "");
        else if (c == "ver") out.push("", `${GROUP || "demo"} DOS 1.0 (Zeta Seeking Zero)`, "");
        else if (c == "help") out.push("ZETASEEK run it again", "RIEMANN  the hypothesis", "ZETA     zeta s, e.g. ZETA 0.5+14.1347I", "DIR      list files", "CLS      clear the screen", "VER      version", "EXIT     quit");
        else if (c == "why") out.push("", "Why do the zeros clump? They do not: they repel. Montgomery (1973) found their pair", "correlation is 1 - (sin pi u / pi u)^2, and Dyson, over tea, knew it: it is the law for", "the energy levels of heavy atomic nuclei. Odlyzko checked it on billions of zeros.", "Hilbert and Polya guessed the zeros are eigenvalues of a quantum operator.", "Nobody has found it. The operator is still missing.", "");
        else if (c == "riemann") out.push("", "Every nontrivial zero of zeta has real part 1/2.", "Checked for the first 10^13. Proved for none.", "Clay Mathematics Institute, 2000: $1,000,000, unclaimed.", "");
        else if (/^zeta/.test(c)) { const m = /^zeta\s*(-?[\d.]+)?\s*(?:([+-])\s*([\d.]*)\s*i)?$/.exec(c); const a = +(m?.[1] ?? NaN), b = m?.[2] ? (m[2] == "-" ? -1 : 1) * +(m[3] || 1) : 0;
          if (!m || a != a || Math.abs(b) > 2e4) out.push("Usage: ZETA a+bI"); else if (a == 1 && !b) out.push("pole"); else { const [x, y] = zeta(a, b); out.push(`zeta(${a}${b < 0 ? "-" : "+"}${Math.abs(b)}i) = ${x.toFixed(6)}${y < 0 ? "-" : "+"}${Math.abs(y).toFixed(6)}i`, ...(a == 0.5 && Math.hypot(x, y) < 1e-3 ? ["a nontrivial zero, on the critical line"] : [])); } }
        // on synja.com a track number jumps to that track (02 here reruns this one), for every track there will ever be
        else if (/^(track)?\s*\d{1,2}(\.exe)?$/.test(c) && location.protocol[0] == "h") { const n = c.match(/\d+/)![0].padStart(2, "0"); if (n == "02") { live = false; return res(); } location.href = "/" + n + "/"; }
        else if (c) out.push("Bad command or file name");
      } else if (e.key.length == 1 && cmd.length < 60) cmd += e.key;
      draw();
    };
    draw();
    frames(() => { view(0, cur); return !live; }); // the blinking cursor
  });
}
