// Composition root: wires the modules together and runs the frame loop.
import {
  createBike,
  createBody,
  createCrank,
  createDust,
  createShadow,
  createStreak,
  createWheel,
} from "./art/bike.ts";
import { createWorld, STYLES } from "./art/world.ts";
import { createAudioBus } from "./audio/bus.ts";
import { startMusic } from "./audio/music.ts";
import { playHit, playJump, playLand } from "./audio/sfx.ts";
import {
  type AudioBus,
  BODY_PARTS,
  DUST_COUNT,
  type Mesh,
  STREAK_COUNT,
} from "./contracts.ts";
import { createFpsCounter } from "./game/fps.ts";
import { createFramer } from "./game/frame.ts";
import { createLevel } from "./game/level.ts";
import { advance, type Ride, startRide } from "./game/ride.ts";
import { createRenderer } from "./gpu/renderer.ts";

const SEED = 1;
const HUD_INTERVAL = 100; // ms

const canvas = document.querySelector("canvas")!;
const hint = document.getElementById("hint")!;
const fpsLabel = document.getElementById("fps")!;
const hud = document.getElementById("hud")!;
const styleLabel = document.getElementById("style")!;
const errorBox = document.getElementById("error")!;

let failed = false;
let audio: AudioBus | undefined;

function fail(message: string): void {
  if (failed) return; // keep the first, most relevant message
  failed = true;
  errorBox.textContent = message;
  errorBox.hidden = false;
  canvas.hidden =
    hint.hidden =
    fpsLabel.hidden =
    hud.hidden =
    styleLabel.hidden =
      true;
  audio?.context.close();
}

let muted = false;
let musicLevel = 0;

/** Fades the music out or back in; sound effects keep playing. */
function toggleMusic(): void {
  muted = !muted;
  if (!audio) return;
  const { context, music } = audio;
  music.gain.setTargetAtTime(muted ? 0 : musicLevel, context.currentTime, 0.05);
}

// Must be called from a user gesture; browsers block audio before that.
// Audio failures must never stop the game.
function startAudio(): void {
  if (failed) return;
  try {
    if (!audio) {
      audio = createAudioBus();
      musicLevel = audio.music.gain.value;
      if (muted) audio.music.gain.value = 0;
      startMusic(audio);
    }
    audio.context.resume().catch(console.warn);
  } catch (error) {
    console.warn("Audio unavailable:", error);
  }
}

function playEvents(before: Ride, after: Ride): void {
  if (!audio) return;
  try {
    if (after.hits > before.hits) playHit(audio);
    if (after.jumps > before.jumps) playJump(audio);
    if (after.landings > before.landings) playLand(audio, after.impact);
  } catch (error) {
    console.warn("Audio unavailable:", error);
  }
}

const input = {
  hard: false,
  easy: false,
  left: false,
  right: false,
  brake: false,
  jump: false,
};
const KEYS = new Map<string, keyof typeof input>([
  ["KeyW", "hard"],
  ["KeyS", "easy"],
  ["KeyA", "left"],
  ["KeyD", "right"],
  ["KeyB", "brake"],
  ["Space", "jump"],
]);

function hudText({ time, speed, p, finished }: Ride, length: number): string {
  if (finished) return `FINISH ${time.toFixed(2)} s - press R`;
  const percent = Math.floor(100 * p / length);
  return `${time.toFixed(1)} s   ${Math.round(speed * 3.6)} km/h   ${percent}%`;
}

/** Gravel dust, then dirt dust, in the colors of a scenery style. */
function dustMeshes(style: number): Mesh[] {
  const [gravel, dirt] = createDust(style);
  return [
    ...Array<Mesh>(DUST_COUNT).fill(gravel),
    ...Array<Mesh>(DUST_COUNT).fill(dirt),
  ];
}

// After the world, shadow, bike, crank, wheels and body.
const FIRST_DUST = 6 + BODY_PARTS.length;

async function start(): Promise<void> {
  const level = createLevel(SEED);
  let style = 0;
  const wheel = createWheel();
  // The order is defined by FrameState.poses.
  const renderer = await createRenderer(canvas, [
    createWorld(level, style),
    createShadow(),
    createBike(),
    createCrank(),
    wheel,
    wheel,
    ...createBody(),
    ...dustMeshes(style),
    ...Array<Mesh>(STREAK_COUNT).fill(createStreak()),
  ], fail);
  const frameOf = createFramer(level);
  const fps = createFpsCounter();
  styleLabel.textContent = STYLES[style]!;
  let ride = startRide(level);
  let previous: number | undefined;
  let nextHud = 0;

  function frame(now: number): void {
    if (failed) return;
    const dt = (now - (previous ?? now)) / 1000;
    previous = now;
    const before = ride;
    ride = advance(ride, input, level, Math.min(dt, 0.1));
    playEvents(before, ride);
    renderer.render(frameOf(ride, now / 1000));
    if (now >= nextHud) {
      nextHud = now + HUD_INTERVAL;
      hud.textContent = hudText(ride, level.length);
      hint.hidden = ride.started;
    }
    const value = fps(now);
    if (value !== undefined) fpsLabel.textContent = `${value} FPS`;
    requestAnimationFrame(frame);
  }

  addEventListener("pointerdown", startAudio);
  addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (KEYS.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    startAudio();
    const key = KEYS.get(event.code);
    if (key) input[key] = true;
    const choice = Number(event.key) - 1;
    if (choice !== style && STYLES[choice] !== undefined) {
      style = choice;
      renderer.setMesh(0, createWorld(level, style));
      dustMeshes(style).forEach((mesh, i) =>
        renderer.setMesh(FIRST_DUST + i, mesh)
      );
      styleLabel.textContent = STYLES[style]!;
    }
    if (event.code === "KeyR") ride = startRide(level);
    if (event.code === "KeyM") toggleMusic();
  });
  addEventListener("keyup", (event) => {
    const key = KEYS.get(event.code);
    if (key) input[key] = false;
  });
  addEventListener("blur", () => {
    for (const key of KEYS.values()) input[key] = false;
  });
  requestAnimationFrame(frame);
}

start().catch((error) =>
  fail(error instanceof Error ? error.message : String(error))
);
