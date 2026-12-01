# Gravelicious

"Gravelicious" (a portmanteau of gravel and delicious) is an informal cycling
slang term and hashtag used online to describe enjoyable, scenic, or challenging
gravel biking routes and rides.

It is also a minimalist WebGPU game in the making. The current milestone is a
graybox: a procedurally generated mountain with several routes to ride, in plain
shapes. See [DESIGN.md](DESIGN.md) for the plan.

[![The title screen](screenshots/title.png)](screenshots/title.png)

<p>
  <a href="screenshots/gravel-road.png"><img src="screenshots/gravel-road.png" width="32%" alt="Racing down the gravel road" /></a>
  <a href="screenshots/forest-track.png"><img src="screenshots/forest-track.png" width="32%" alt="A single track through the forest" /></a>
  <a href="screenshots/finish.png"><img src="screenshots/finish.png" width="32%" alt="Confetti at the finish" /></a>
</p>

## One thing to install

**[Deno](https://deno.com) is the only tool you need to install to build the
game.** There is no Node.js, no `npm install`, no game engine and no third-party
library. Playing needs only a browser with WebGPU, such as a current Chrome or
Safari.

Developed on macOS with Deno 2.9.8. If you don't have Deno, follow its
[installation guide](https://docs.deno.com/runtime/getting_started/installation/).

The first time Deno bundles the game, it downloads the esbuild binary into its
own cache automatically. After that, builds work offline, and none of it ships
in the game.

## Build and play

```sh
deno task build
open dist/game.html
```

The result is a single file of about 54 KiB that contains everything and makes
no network requests. Copy it anywhere and open it; no server is needed.

W pedals, S brakes, A/D steer, Space jumps, M mutes the music and R restarts.
The first key press starts the sound.

## Develop

| Command           | Purpose                                                                   |
| ----------------- | ------------------------------------------------------------------------- |
| `deno task dev`   | Serve http://127.0.0.1:8000, rebuilding and reloading when `src/` changes |
| `deno task build` | Type-check and write `dist/game.html`                                     |
| `deno task check` | Check formatting, lint and types                                          |
| `deno task test`  | Run the tests                                                             |

## Publish

Run the workflow **Deploy to teedjay.github.io** from the Actions tab. It
checks, tests and builds the game, then commits it to
https://teedjay.github.io/gravelicious/. It needs the repository secret
`PAGES_TOKEN`: a fine-grained token with Contents read and write access to
`teedjay/teedjay.github.io` only.

See [CLAUDE.md](CLAUDE.md) for the architecture and principles.

For the curious, [PROMPT.md](PROMPT.md) is the initial prompt that created this
project. It is kept for reference only.
