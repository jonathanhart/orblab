// The text-mode parts of the demo, like a 90s PC demo: setup screen, loading, title card, BBS-style credits, exit to DOS.
// Each stage is a promise that resolves when it is over; `h.key` is the current stage's input handler (keys and clicks).
import { k, put, text, clear, screen, view, ansi, COLS } from "./textmode";
import CREDITS from "ans:credits";
import INTRO from "ans:intro";
import GROUP from "group:name";

export const h: { key?: (e: KeyboardEvent | MouseEvent) => void } = {};
export const TITLE = GROUP ? `${GROUP} - Track 01` : "Track 01";
export const opts = { snd: 1, hi: /low/.test(location.hash) ? 1 : 0, loop: 1 }; // indexes into the setup lists
const frames = (f: (t: number) => boolean | void) => { const t0 = performance.now(), step = () => { if (!f(performance.now() - t0)) requestAnimationFrame(step); }; step(); };
const cell = (e: MouseEvent): [number, number] => { const r = k.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * COLS | 0, (e.clientY - r.top) / r.height * 25 | 0]; };

// ---------- setup ----------
const LISTS = [
  ["Gravis UltraSound      port 240, irq 11, dma 1", "Sound Blaster 16       port 220, irq 5, dma 1", "No sound"],
  ["High  (2 rays)", "Low   (1 ray)"],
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
    text(0, 24, " ".repeat(COLS), 0, 7); text(1, 24, "Up/Down: choose   Left/Right: next   Enter: start   Esc: quit to DOS", 0, 7);
    const X = 12, Y = 3, w = 56, hh = 16;
    for (let y = 0; y <= hh; y++) for (let x = 0; x <= w; x++) put(X + x, Y + y, " ", 0, 7);
    for (let y = 1; y <= hh + 1; y++) for (let x = 0; x < 2; x++) put(X + w + 1 + x, Y + y, " ", 7, 0); // shadow
    for (let x = 2; x <= w + 2; x++) put(X + x, Y + hh + 1, " ", 7, 0);
    for (let x = 1; x < w; x++) { put(X + x, Y, "═", 15, 7); put(X + x, Y + hh, "═", 15, 7); }
    for (let y = 1; y < hh; y++) { put(X, Y + y, "║", 15, 7); put(X + w, Y + y, "║", 15, 7); }
    put(X, Y, "╔", 15, 7); put(X + w, Y, "╗", 15, 7); put(X, Y + hh, "╚", 15, 7); put(X + w, Y + hh, "╝", 15, 7);
    text(X + 24, Y, " Setup ", 14, 7);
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
  let y = 0;
  const line = (s: string, fg = 7) => { text(0, y++, s, fg); view(); return y - 1; };
  line(TITLE, 15); line("-".repeat(TITLE.length), 8); y++;
  /** A bar on row `r`: p from 0 to 1, the leading edge shaded ░▒▓ into the solid part. */
  const bar = (r: number, p: number) => {
    const n = 32, f = p * n;
    for (let i = 0; i < n; i++) put(34 + i, r, i < f ? "░▒▓█"[Math.min(3, Math.floor((f - i) * 4))] : "░", i < f ? 11 : 1, 0);
    text(67, r, `${Math.round(p * 100)}%`.padStart(4), 7); view();
  };
  return { line, bar };
}

// ---------- title card ----------
const art = (src: string) => { const c = ansi(src); screen(c.length / COLS); c.forEach(([ch, f, b], i) => put(i % COLS, i / COLS | 0, ch, f, b)); return c.length / COLS; };
/** The title card: any key, a click, or six seconds. */
export function intro() {
  art(INTRO); view();
  return new Promise<void>(res => { h.key = () => res(); setTimeout(res, 6000); });
}

// ---------- credits: the BBS way, 2400 baud ----------
/** Characters arrive left to right, top to bottom at 240 a second, the screen scrolling with the cursor. */
export function credits() {
  const c = ansi(CREDITS), rows = c.length / COLS;
  screen(rows);
  let n = 0;
  return new Promise<void>(res => {
    h.key = () => res();
    frames(t => {
      const to = Math.min(c.length, t * 0.24 | 0);
      for (; n < to; n++) { const [ch, f, b] = c[n]; put(n % COLS, n / COLS | 0, ch, f, b); }
      const cy = n / COLS | 0;
      view(Math.max(0, Math.min(rows * 16 - 400, (cy + 1) * 16 - 400)), n < c.length ? [n % COLS, cy] : undefined);
      if (t > c.length / 0.24 + 4000) { res(); return true; }
    });
  });
}

// ---------- the exit to DOS ----------
const PROMPT = "C:\\DEMOS\\TRACK01>";
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
/** Back at the prompt, the way a demo quit. Esc (or after a few seconds) calls `quit`; any other key runs it again. */
export function dos(quit: () => void) {
  screen(25); clear();
  const lines = ["", "Track 01 by Jonathan Hart", ...(GROUP ? [`${GROUP}: code, music and graphics`] : []), "watch from your ears, listen from your eyes", ""];
  lines.forEach((s, y) => text(0, y, s, 7));
  const py = lines.length;
  text(0, py, PROMPT, 7);
  return new Promise<void>(res => {
    let typing = false, live = true;
    h.key = async e => {
      if (e instanceof KeyboardEvent && e.key == "Escape") return quit();
      if (typing) return;
      typing = true;
      for (const [i, c] of [..."track01"].entries()) { text(PROMPT.length + i, py, c, 7); await sleep(90); }
      await sleep(300); live = false; res();
    };
    setTimeout(quit, 6000);
    frames(() => { view(0, [PROMPT.length + (typing ? 7 : 0), py]); return !live; });
  });
}
