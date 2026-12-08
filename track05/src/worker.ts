// The synth's thread: the music is made here, off the picture's thread, so a busy bar never costs a frame.
// {from, gen, seed}: start again (puzzle seed) from time `from`; {more}: render the next quarter second and send it back, tagged with its generation.
import { Synth, CHN } from "./music";
import { setSeed } from "./score";
let sy = new Synth(0), gen = 0;
onmessage = (e: MessageEvent) => {
  const m = e.data;
  if (m.from !== undefined) { setSeed(m.seed ?? 1); sy = new Synth(m.from); gen = m.gen; return; }
  const L = new Float32Array(CHN), R = new Float32Array(CHN); sy.render(L, R);
  postMessage({ gen, L, R }, [L.buffer, R.buffer] as any);
};
