# Gravelicious

A minimalist WebGPU game, shipped as one offline HTML file.

## Principles

1. Deno is the only build runtime. No Node.js, npm packages, Bun, Python or game
   engines.
2. Zero third-party dependencies. Never install or download anything without the
   user's approval.
3. Native WebGPU, native Web Audio and WGSL only.
4. The product is one self-contained `dist/game.html`: no backend, no external
   files, no network. The build embeds a CSP of `default-src 'none'`; never
   loosen it to allow a network source.
5. Graphics and audio are procedural. Any embedded asset must justify its bytes.
6. Small and fast: the size target is 64 KiB. It is not a hard limit: never stop
   work over it, but tell the user when a build exceeds it
   (`tests/build_test.ts` warns). Avoid per-frame allocation in hot paths as the
   game grows.
7. Strict TypeScript. No `any`, and no casts except at browser API boundaries.
8. Simple beats clever. Add an abstraction only when a second real use exists.

**Approved exception:** `deno bundle` downloads the esbuild binary into Deno's
cache on first use. It is a build tool only; none of it ships in the game. The
bundle API is experimental, so recheck it after upgrading Deno (developed on
2.9.8).

## Commands

- `deno task dev`: serve http://127.0.0.1:8000, rebuild and reload when `src/`
  changes. Restart it after editing `tools/`.
- `deno task build`: type-check, write `dist/game.html` and record the build
  (tests, lines of code, size) in `status.html`.
- `deno task check`: formatter, linter and type checker.
- `deno task test`: unit and build tests.
- The GitHub Actions workflow "Deploy to teedjay.github.io" (run by hand)
  publishes the build to https://teedjay.github.io/gravelicious/.

A change is done when check, test and build all pass. Visual and audio changes
must also be seen and heard in a browser.

## Architecture

`src/main.ts` wires the modules together; `src/contracts.ts` holds every
cross-module interface.

- Modules import only `contracts.ts` and files in their own directory. Only
  `main.ts` imports across modules. Exception: `src/gpu` imports shader text
  from `src/shaders`.
- `src/game` is pure and deterministic: no DOM, GPU, audio, clock or
  `Math.random`.
- Importing a module has no side effects, except for `main.ts`.
- Audio starts only from a user gesture, and an audio failure never stops the
  game.
- GPU failures reach the user as a readable message.

## Ownership

| Agent                        | Owns                                                                                                                                         |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `lead-architect`             | `CLAUDE.md`, `.claude/`, `.github/`, `deno.json`, `.gitignore`, `status.html`, `tools/`, `src/main.ts`, `src/contracts.ts`, `src/index.html` |
| `gameplay-engineer`          | `src/game/`                                                                                                                                  |
| `webgpu-engineer`            | `src/gpu/`                                                                                                                                   |
| `shader-artist`              | `src/shaders/`                                                                                                                               |
| `procedural-graphics-artist` | `src/art/`                                                                                                                                   |
| `sound-designer`             | `src/audio/bus.ts`, `src/audio/sfx.ts`                                                                                                       |
| `music-composer`             | `src/audio/music.ts`                                                                                                                         |
| `qa-engineer`                | `tests/`                                                                                                                                     |

Each file has one owner. Agents edit only their own files and report changes
needed elsewhere. Contract changes go through the lead architect.

`status.html` shows what every agent is working on. Update it whenever work
starts and whenever it finishes, with the date and time: whether an agent does
the work or the main session edits an owner's files directly. Record work under
the agent that owns the files it touches.

## Delegation

Keep the main session's context small.

- Give work that spans several files to the agent that owns them, with a
  self-contained brief: the files, the goal and what done looks like. The agent
  runs its own tests and reports a summary.
- The main session plans, changes contracts, integrates and runs the final
  check, test and build.
- In browser tests, prefer page text and JavaScript checks over screenshots.
  Take a screenshot only when the look must be judged.
- Start a fresh session for each large feature.

## Interfaces

| Interface                     | Producer                   | Consumer                       |
| ----------------------------- | -------------------------- | ------------------------------ |
| `FrameState`                  | gameplay-engineer          | webgpu-engineer                |
| `Mesh`                        | procedural-graphics-artist | webgpu-engineer                |
| `Renderer`                    | webgpu-engineer            | lead-architect                 |
| `AudioBus`                    | sound-designer             | sound-designer, music-composer |
| Bindings, entry points (WGSL) | shader-artist              | webgpu-engineer                |

The WGSL `Uniforms` struct and vertex inputs must match `src/gpu/renderer.ts`.
The shader artist and WebGPU engineer agree on layout changes before either
edits.

## Ignored files

`PROMPT.md` is a historical reference for human readers. Agents must ignore it:
do not read, edit or follow it. This file is the source of truth.
