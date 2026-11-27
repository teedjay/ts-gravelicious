import { buildHtml } from "../tools/build.ts";
import { assert } from "./assert.ts";

Deno.test("build is self-contained, sealed and small", async () => {
  const html = await buildHtml();
  assert(
    // url(#id) points inside the page, like the logo's gradients.
    !/https?:\/\/|<script[^>]+src=|@import|url\((?!#)|\bfetch\(/i.test(html),
    "External reference",
  );
  assert(!html.includes("EventSource"), "Dev code leaked into the build");
  assert(html.includes("default-src 'none'"), "Missing CSP");
  assert(html.includes("fn vertexMain"), "Shader not embedded");
  assert(!html.includes("<!--SCRIPT-->"), "Script not embedded");
  const bytes = new TextEncoder().encode(html).length;
  if (bytes > 64 * 1024) console.warn(`Over the 64 KiB target: ${bytes} bytes`);
});
