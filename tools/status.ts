// Records the latest build in the build section of status.html: tests, lines
// of code and the size of the game. Run by `deno task build`.
const path = (relative: string) => new URL(`../${relative}`, import.meta.url);

const START = "<!--BUILD-->";
const END = "<!--/BUILD-->";
const HISTORY = 10; // builds kept
const TARGET = 64 * 1024; // bytes

/** Non-blank lines in the source files under a directory. */
async function linesIn(directory: string): Promise<number> {
  let lines = 0;
  for await (const entry of Deno.readDir(path(directory))) {
    const name = `${directory}/${entry.name}`;
    if (entry.isDirectory) lines += await linesIn(name);
    else if (/\.(ts|wgsl|html)$/.test(entry.name)) {
      const text = await Deno.readTextFile(path(name));
      lines += text.split("\n").filter((line) => line.trim() !== "").length;
    }
  }
  return lines;
}

/** Counts from the JUnit report that `deno task test` writes. */
async function tests(): Promise<string> {
  try {
    const report = await Deno.readTextFile(path("dist/tests.xml"));
    const count = (name: string) =>
      Number(
        report.match(new RegExp(`<testsuites[^>]* ${name}="(\\d+)"`))?.[1],
      );
    const total = count("tests");
    const failed = count("failures") + count("errors");
    if (!Number.isFinite(total)) return "unknown";
    const run = (await Deno.stat(path("dist/tests.xml"))).mtime;
    return `${total - failed} of ${total} passed` +
      (run ? ` (run ${stamp(run)})` : "");
  } catch {
    return "not run";
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
const stamp = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
  `${pad(date.getHours())}:${pad(date.getMinutes())}`;

const bytes = (await Deno.stat(path("dist/game.html"))).size;
const kib = (bytes / 1024).toFixed(1);
const percent = Math.round(bytes / TARGET * 100);
const row = "<tr>" + [
  stamp(new Date()),
  await tests(),
  String(await linesIn("src")),
  String(await linesIn("tests")),
  `${kib} KiB (${bytes.toLocaleString("en")} bytes)`,
  `${percent}%${bytes > TARGET ? " — over target" : ""}`,
].map((cell) => `<td>${cell}</td>`).join("") + "</tr>";

const file = path("status.html");
const html = await Deno.readTextFile(file);
const start = html.indexOf(START), end = html.indexOf(END);
if (start < 0 || end < start) {
  throw new Error("status.html has no build section");
}
const earlier = html.slice(start, end).match(/<tr><td>.*?<\/tr>/g) ?? [];
const rows = [row, ...earlier].slice(0, HISTORY);
await Deno.writeTextFile(
  file,
  html.slice(0, start + START.length) + "\n" + rows.join("\n") + "\n" +
    html.slice(end),
);
console.log(`status.html: ${kib} KiB, tests ${await tests()}`);
