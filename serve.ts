// Serve Orb Lab on localhost so Chrome allows Web MIDI (it needs a secure context) and the
// orb can play Logic or Ableton through the IAC Driver.   bun ~/orblab/serve.ts
// POST /takes/<name>.json saves a recorded take into ./takes for the bounce pipeline.
import { mkdir } from "node:fs/promises";

const dir = import.meta.dir;
await mkdir(`${dir}/takes`, { recursive: true });

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: +(process.env.PORT ?? 4321), // PORT=4331 bun serve.ts: a second checkout can run beside the first
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (req.method === "POST") {
      const m = /^\/takes\/([\w-][\w.-]*\.json)$/.exec(path);
      if (!m) return new Response("bad take name", { status: 400 });
      const body = await req.text();
      try { JSON.parse(body); } catch { return new Response("not JSON", { status: 400 }); }
      await Bun.write(`${dir}/takes/${m[1]}`, body);
      console.log(`saved takes/${m[1]} (${body.length} bytes)`);
      return new Response("ok");
    }
    return new Response(Bun.file(`${dir}/${path === "/" ? "index.html" : path.slice(1)}`));
  },
});
console.log(`Orb Lab on ${server.url}`);
