// Composition root: wires the modules together and runs the frame loop.
import { createCube } from "./art/cube.ts";
import { createAudioBus } from "./audio/bus.ts";
import { startMusic } from "./audio/music.ts";
import { playHit } from "./audio/sfx.ts";
import type { AudioBus } from "./contracts.ts";
import { createFpsCounter } from "./game/fps.ts";
import { hit, initialState, step } from "./game/state.ts";
import { createRenderer } from "./gpu/renderer.ts";

const canvas = document.querySelector("canvas")!;
const hint = document.getElementById("hint")!;
const fpsLabel = document.getElementById("fps")!;
const errorBox = document.getElementById("error")!;

let failed = false;
let state = initialState;
let audio: AudioBus | undefined;

function fail(message: string): void {
  if (failed) return; // keep the first, most relevant message
  failed = true;
  errorBox.textContent = message;
  errorBox.hidden = false;
  canvas.hidden = hint.hidden = fpsLabel.hidden = true;
  audio?.context.close();
}

// The first interaction starts audio; browsers block it before that.
// Audio failures must never stop the game.
function interact(): void {
  if (failed) return;
  hint.hidden = true;
  state = hit(state);
  try {
    if (!audio) {
      audio = createAudioBus();
      startMusic(audio);
    }
    audio.context.resume().catch(console.warn);
    playHit(audio);
  } catch (error) {
    console.warn("Audio unavailable:", error);
  }
}

async function start(): Promise<void> {
  const renderer = await createRenderer(canvas, createCube(), fail);
  const fps = createFpsCounter();
  let previous: number | undefined;

  function frame(now: number): void {
    if (failed) return;
    const dt = (now - (previous ?? now)) / 1000;
    previous = now;
    state = step(state, Math.min(dt, 0.1));
    renderer.render(state);
    const value = fps(now);
    if (value !== undefined) fpsLabel.textContent = `${value} FPS`;
    requestAnimationFrame(frame);
  }

  addEventListener("pointerdown", interact);
  addEventListener("keydown", (event) => {
    const isInput = event.code === "Space" || event.code === "Enter";
    if (isInput && !event.repeat) interact();
  });
  hint.hidden = false;
  requestAnimationFrame(frame);
}

start().catch((error) =>
  fail(error instanceof Error ? error.message : String(error))
);
