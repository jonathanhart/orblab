// Serve Orb Lab on localhost so Chrome allows Web MIDI (it needs a secure context) and the
// orb can play Logic or Ableton through the IAC Driver.   bun ~/orblab/serve.ts
const dir = import.meta.dir;
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 4321,
  fetch: req => {
    const path = new URL(req.url).pathname;
    return new Response(Bun.file(`${dir}/${path === "/" ? "index.html" : path.slice(1)}`));
  },
});
console.log(`Orb Lab on ${server.url}`);
