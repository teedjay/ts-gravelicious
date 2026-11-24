// Serves the game on localhost, rebuilds on source changes and reloads the browser.
import { buildHtml } from "./build.ts";

const RELOAD =
  `new EventSource("/reload").onmessage = () => location.reload();`;
const encoder = new TextEncoder();
const clients = new Set<ReadableStreamDefaultController<Uint8Array>>();
let html = "";

async function rebuild(): Promise<void> {
  const start = performance.now();
  try {
    html = await buildHtml(RELOAD);
    console.log(`Built in ${Math.round(performance.now() - start)} ms`);
  } catch (error) {
    console.error(error);
    if (!html) {
      html = `<pre>Build failed, see terminal.</pre><script>${RELOAD}</script>`;
    }
    return; // keep serving the last good build
  }
  for (const client of clients) {
    client.enqueue(encoder.encode("data: reload\n\n"));
  }
}

function reloadStream(): Response {
  let controller: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
      clients.add(c);
      c.enqueue(encoder.encode(": connected\n\n"));
    },
    cancel() {
      clients.delete(controller);
    },
  });
  return new Response(body, {
    headers: { "content-type": "text/event-stream" },
  });
}

await rebuild();
Deno.serve({ hostname: "127.0.0.1", port: 8000 }, (request) => {
  const { pathname } = new URL(request.url);
  if (pathname === "/reload") return reloadStream();
  if (pathname !== "/") return new Response("Not found", { status: 404 });
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
});

// One save emits several events: coalesce them, and never run two builds at once.
let timer: number | undefined;
let building: Promise<void> = Promise.resolve();
for await (
  const event of Deno.watchFs(new URL("../src", import.meta.url).pathname)
) {
  if (event.kind === "access") continue;
  clearTimeout(timer);
  timer = setTimeout(() => building = building.then(rebuild), 80);
}
