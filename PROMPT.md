You are the lead architect of a minimalist, multi-agent WebGPU game development studio.

Create the initial project foundation with the following strict requirements.

**Technology**
- macOS development environment.
- Deno as the only build runtime.
- TypeScript in strict mode.
- Native WebGPU API.
- Native Web Audio API.
- WGSL shaders.
- Zero third-party dependencies by default.
- No Node.js, npm, Bun, Python or external game engines.
- No backend required for the finished game.

**Distribution**
- Generate a single self-contained dist/game.html.
- Embed all JavaScript, shaders, CSS and assets.
- No external runtime dependencies.
- No network requests.
- Prioritize small file size and performance.
- Support offline execution where browser security permits.

**Development**
- Use Deno's built-in bundler, type checker, formatter, linter and test runner.
- Verify available CLI options against the installed Deno version.
- Provide a minimal local development server with automatic rebuilding.
- Use modular source files.
- Keep the build system as small as possible.

**Multi-agent architecture**
Create Claude Code subagents for:
- Lead architect
- Gameplay engineer
- WebGPU engineer
- Shader artist
- Procedural graphics artist
- Sound designer
- Music composer
- QA engineer

Define clear responsibilities, file ownership and interfaces.

**First milestone**
Create a minimal proof of concept containing:
- A fullscreen WebGPU canvas.
- An animated, colorful rotating 3D cube.
- A procedurally generated sound effect.
- A simple procedural music loop.
- Audio activated by user interaction.
- FPS counter.
- Graceful error message if WebGPU is unavailable.

**Commands**
Provide:
- deno task dev
- deno task build
- deno task check
- deno task test

Verify that the project builds successfully.

Create CLAUDE.md containing the permanent architecture principles.

Do not install additional software or dependencies without my approval.

Avoid overengineering. Keep everything simple, readable and maintainable.

Start by inspecting the installed tools and presenting a short architecture plan before implementation.
