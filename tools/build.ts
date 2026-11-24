// Bundles src/ into one self-contained HTML document.
const path = (relative: string) => new URL(`../${relative}`, import.meta.url);

// Blocks every network request in the finished game.
const CSP =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; ` +
  `script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">`;

/** In dev mode the CSP is omitted and `extraScript` (live reload) is appended. */
export async function buildHtml(extraScript?: string): Promise<string> {
  const dev = extraScript !== undefined;
  const result = await Deno.bundle({
    entrypoints: [path("src/main.ts").pathname],
    platform: "browser",
    format: "iife",
    minify: !dev,
    write: false,
  });
  const output = result.outputFiles?.[0];
  if (!result.success || !output) {
    throw new Error(
      result.errors.map((error) => error.text).join("\n") || "Bundling failed",
    );
  }
  const code = `${output.text()}${extraScript ?? ""}`.replaceAll(
    "</script",
    "<\\/script",
  );
  const template = await Deno.readTextFile(path("src/index.html"));
  // Function replacements: code may contain `$&`-style patterns.
  return template
    .replace("<!--CSP-->", () => dev ? "" : CSP)
    .replace("<!--SCRIPT-->", () => `<script>${code}</script>`);
}

if (import.meta.main) {
  const html = await buildHtml();
  await Deno.mkdir(path("dist"), { recursive: true });
  await Deno.writeTextFile(path("dist/game.html"), html);
  const bytes = new TextEncoder().encode(html).length;
  console.log(`dist/game.html  ${(bytes / 1024).toFixed(1)} KiB`);
}
