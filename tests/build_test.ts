import { buildHtml } from "../tools/build.ts";
import { assert } from "./assert.ts";

Deno.test("build is self-contained, sealed and small", async () => {
  const html = await buildHtml();
  assert(
    !/https?:\/\/|<script[^>]+src=|@import|url\(|\bfetch\(/i.test(html),
    "External reference",
  );
  assert(!html.includes("EventSource"), "Dev code leaked into the build");
  assert(html.includes("default-src 'none'"), "Missing CSP");
  assert(html.includes("fn vertexMain"), "Shader not embedded");
  assert(!html.includes("<!--SCRIPT-->"), "Script not embedded");
  assert(html.length < 64 * 1024, `Size budget exceeded: ${html.length}`);
});
