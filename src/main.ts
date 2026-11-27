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
import { createRunner } from "./art/runners.ts";
import { createWorld, STYLES } from "./art/world.ts";
import { createAudioBus } from "./audio/bus.ts";
import { type MusicPlayer, SONGS, startMusic } from "./audio/music.ts";
import {
  playCall,
  playHit,
  playJump,
  playLand,
  playSplash,
  playSquelch,
  playStruck,
  startTurbo,
} from "./audio/sfx.ts";
import {
  ALL_FEATURES,
  type AudioBus,
  BODY_PARTS,
  DUST_COUNT,
  DUSTS,
  type Features,
  type FrameState,
  type Level,
  type Mesh,
  type Runner,
  RUNNER_COUNT,
  STREAK_COUNT,
} from "./contracts.ts";
import { createFpsCounter } from "./game/fps.ts";
import { createFramer } from "./game/frame.ts";
import { progressOf } from "./game/runners.ts";
import { createLevel } from "./game/level.ts";
import { advance, type Ride, startRide, TURBO_SECONDS } from "./game/ride.ts";
import { createRenderer } from "./gpu/renderer.ts";

const SEED = 1;
const HUD_INTERVAL = 100; // ms

const canvas = document.querySelector("canvas")!;
const hint = document.getElementById("hint")!;
const fpsLabel = document.getElementById("fps")!;
const hud = document.getElementById("hud")!;
const styleLabel = document.getElementById("style")!;
const errorBox = document.getElementById("error")!;
const startScreen = document.getElementById("start")!;
const panels = {
  menu: document.getElementById("main-menu")!,
  music: document.getElementById("music-panel")!,
  features: document.getElementById("features-panel")!,
};
const turboCan = document.getElementById("turbo")!;
const turboFill = turboCan.querySelector<HTMLElement>(".fill")!;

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
    startScreen.hidden =
      true;
  audio?.context.close();
}

let muted = false;
let musicLevel = 0;
let song = 0; // in SONGS
let player: MusicPlayer | undefined;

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
      player = startMusic(audio, song);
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
    if (after.water && !before.water) {
      playSplash(audio, Math.min(1, after.speed / 25));
    }
    if (after.mud && !before.mud) playSquelch(audio);
    if (after.jumps > before.jumps) playJump(audio);
    if (after.landings > before.landings) playLand(audio, after.impact);
  } catch (error) {
    console.warn("Audio unavailable:", error);
  }
}

const input = {
  hard: false,
  left: false,
  right: false,
  brake: false,
  jump: false,
};
const KEYS = new Map<string, keyof typeof input>([
  ["KeyW", "hard"],
  ["KeyA", "left"],
  ["KeyD", "right"],
  ["KeyS", "brake"],
  ["Space", "jump"],
]);

function hudText({ time, speed, p, finished }: Ride, length: number): string {
  if (finished) return `FINISH ${time.toFixed(2)} s - press R`;
  const percent = Math.floor(100 * p / length);
  return `${time.toFixed(1)} s   ${Math.round(speed * 3.6)} km/h   ${percent}%`;
}

/** Every kind of dust in DUSTS, in the colors of a scenery style. */
function dustMeshes(style: number): Mesh[] {
  return createDust(style).flatMap((mesh) =>
    Array<Mesh>(DUST_COUNT).fill(mesh)
  );
}

function runnerMeshes(level: Level, style: number): Mesh[] {
  return Array.from(
    { length: RUNNER_COUNT },
    (_, i) => createRunner(level.runners[i], style),
  );
}

// After the world, shadow, bike, crank, wheels and body.
const FIRST_DUST = 6 + BODY_PARTS.length;
const FIRST_RUNNER = FIRST_DUST + DUSTS.length * DUST_COUNT + STREAK_COUNT;

// Features for difficulty levels, switched in the start menu.
const features: { -readonly [K in keyof Features]: boolean } = {
  ...ALL_FEATURES,
};
const FEATURE_LABELS: readonly (readonly [keyof Features, string])[] = [
  ["animals", "Forest animals"],
  ["water", "Water"],
  ["mud", "Mud"],
  ["fans", "Crazy fans"],
  ["dogs", "Loose dogs"],
];
const BARKS = ["Woof!", "Wuff!", "Arf!", "Yip!", "Bark!", "Woof woof!", "Grr!"];
const BARK_MS = 900;
const HEARING = 80; // meters
const CALL_AT = 0.2; // of a runner's progress, when it calls out
const RABBIT_HOP = 0.9; // meters, as in the game
const BARKS_PER_SECOND = 0.7; // per loose dog nearby

// What a runner shouts when hit; cartoon swearing.
const SHOUTS = [
  "Ouch!",
  "Ahhhrgh!",
  "#@$%&!",
  "Yikes!",
  "Grrr!",
  "&%#@!!",
  "Oof!",
  "Rats!",
  "*!@#?!",
  "Watch it!",
  "Argh!",
  "Hey!!",
];
// What the rider shouts on grabbing a BlueCow.
const CHEERS = [
  "Bubbelicious!",
  "Moo-velous!",
  "Turbo time!",
  "Cowabunga!",
  "Fizz-tastic!",
  "Yeehaaw!",
  "Blue power!",
  "Holy cow!",
];
const BUBBLE_MS = 1900;
const POP_MS = 1180; // when a bubble bursts into smoke
const CAN_FLIGHT_MS = 900;
const SPARKS_PER_SECOND = 28;
const DROP_MS = 1800;

/** Water drops on the lens that run down and fade. */
function splashScreen(): void {
  for (let i = 0; i < 14; i++) {
    const drop = document.createElement("div");
    drop.className = "drop";
    const size = 40 + Math.random() * 140;
    drop.style.width = drop.style.height = `${size}px`;
    drop.style.left = `${Math.random() * 100}%`;
    drop.style.top = `${15 + Math.random() * 75}%`;
    drop.style.translate = "-50% -50%";
    drop.style.animationDelay = `${Math.random() * 120}ms`;
    document.body.append(drop);
    setTimeout(() => drop.remove(), DROP_MS + 200);
  }
}

async function start(): Promise<void> {
  let level = createLevel(SEED, features);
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
    ...runnerMeshes(level, style),
  ], fail);
  let frameOf = createFramer(level);
  const fps = createFpsCounter();
  styleLabel.textContent = STYLES[style]!;
  let ride = startRide(level);
  let previous: number | undefined;
  let nextHud = 0;
  // Bubbles over the rider, or over a barking dog (its runner index).
  const bubbles: {
    element: HTMLElement;
    born: number;
    life: number;
    dog?: number;
  }[] = [];
  let canLands = 0; // when the flying can reaches the corner

  function setRunnerMeshes(): void {
    runnerMeshes(level, style).forEach((mesh, i) =>
      renderer.setMesh(FIRST_RUNNER + i, mesh)
    );
  }

  /** A new level with the chosen features; the ride starts over. */
  function rebuild(): void {
    level = createLevel(SEED, features);
    frameOf = createFramer(level);
    ride = startRide(level);
    renderer.setMesh(0, createWorld(level, style));
    setRunnerMeshes();
  }

  // The start screen: a menu, and panels for music and features.
  type Screen = keyof typeof panels | "ride";
  interface Item {
    readonly label: string;
    readonly value?: () => string;
    readonly act: () => void;
  }
  let screen: Screen = "menu";
  let showFps = true;
  const chosen = { menu: 0, music: 0, features: 0 };
  const items: Record<keyof typeof panels, readonly Item[]> = {
    menu: [
      { label: "Start Game", act: begin },
      {
        label: "Music",
        value: () => SONGS[song]!.name,
        act: () => open("music"),
      },
      { label: "Features", act: () => open("features") },
    ],
    music: SONGS.map((tune, index) => ({
      label: tune.name,
      value: () => index === song ? "\u266A playing" : "",
      act: () => {
        song = index;
        player?.select(index);
      },
    })),
    features: [
      ...FEATURE_LABELS.map(([key, label]): Item => ({
        label,
        value: () => features[key] ? "ON" : "OFF",
        act: () => {
          features[key] = !features[key];
          rebuild();
        },
      })),
      {
        label: "Show FPS",
        value: () => showFps ? "ON" : "OFF",
        act: () => {
          showFps = !showFps;
          fpsLabel.hidden = !showFps;
        },
      },
    ],
  };

  /**
   * Builds each panel's rows once. Hover and clicks only update them, so a
   * click always lands on the row it started on.
   */
  for (const which of ["menu", "music", "features"] as const) {
    const panel = panels[which];
    items[which].forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "item";
      const label = document.createElement("span");
      label.textContent = item.label;
      const value = document.createElement("span");
      value.className = "value";
      row.append(label, value);
      row.addEventListener("pointerenter", () => {
        chosen[which] = index;
        draw();
      });
      row.addEventListener("click", () => {
        chosen[which] = index;
        item.act();
        draw();
      });
      panel.append(row);
    });
    const keys = document.createElement("div");
    keys.className = "keys";
    keys.textContent = which === "menu"
      ? "\u2191 \u2193 choose \u00B7 Space or Enter select"
      : "\u2191 \u2193 choose \u00B7 Space or Enter select \u00B7 Esc back";
    panel.append(keys);
  }

  /** Marks the chosen row and refreshes the values in the open panel. */
  function draw(): void {
    const current = screen;
    if (current === "ride") return;
    const list = items[current];
    panels[current].querySelectorAll(".item").forEach((row, index) => {
      row.classList.toggle("chosen", index === chosen[current]);
      const value = row.querySelector(".value");
      if (value) value.textContent = list[index]?.value?.() ?? "";
    });
  }

  function open(next: keyof typeof panels): void {
    screen = next;
    for (const [name, panel] of Object.entries(panels)) {
      panel.hidden = name !== next;
    }
    draw();
  }

  /** The logo and menu fade away; the clock starts with the first pedal stroke. */
  function begin(): void {
    screen = "ride";
    startScreen.classList.add("leaving");
    setTimeout(() => startScreen.hidden = true, 600);
  }

  /** Arrows, Space, Enter and Esc drive the start screen. */
  function steerMenu(code: string): boolean {
    if (screen === "ride") return false;
    const list = items[screen];
    if (code === "ArrowUp" || code === "ArrowDown") {
      const step = code === "ArrowUp" ? -1 : 1;
      chosen[screen] = (chosen[screen] + step + list.length) % list.length;
    } else if (code === "Space" || code === "Enter" || code === "NumpadEnter") {
      list[chosen[screen]]!.act();
    } else if (code === "Escape") {
      if (screen !== "menu") open("menu");
    } else return false;
    draw();
    return true;
  }

  startScreen.hidden = false;
  open("menu");

  /** The rider swears in a bubble that pops into smoke. */
  function shout(index: number, now: number, joy: boolean): void {
    const element = document.createElement("div");
    element.className = "bubble";
    const text = document.createElement("span");
    const lines = joy ? CHEERS : SHOUTS;
    text.textContent = lines[(index * 7 + bubbles.length) % lines.length]!;
    if (joy) text.className = "joy";
    element.append(text);
    document.body.append(element);
    bubbles.push({ element, born: now, life: BUBBLE_MS });
    setTimeout(() => {
      for (let i = 0; i < 8; i++) {
        const puff = document.createElement("div");
        puff.className = "smoke";
        const angle = i / 8 * 2 * Math.PI + Math.random() * 0.6;
        const reach = 40 + Math.random() * 40;
        puff.style.left = `${Math.cos(angle) * 30}px`;
        puff.style.top = `${-30 + Math.sin(angle) * 14}px`;
        puff.style.setProperty("--dx", `${Math.cos(angle) * reach}px`);
        puff.style.setProperty("--dy", `${Math.sin(angle) * reach - 30}px`);
        element.append(puff);
      }
    }, POP_MS);
  }

  let lastState: FrameState | undefined;

  /** Where a runner is heard: left or right (-1..1), and how loud (0..1). */
  function heard(
    state: FrameState | undefined,
    index: number,
  ): [number, number] {
    const pose = state?.poses[FIRST_RUNNER + index];
    const rider = state?.poses[2];
    if (!pose || !rider) return [0, 0];
    const at = renderer.project(pose.x, pose.y, pose.z);
    const pan = at ? at[0] / innerWidth * 2 - 1 : 0;
    const distance = Math.hypot(pose.x - rider.x, pose.z - rider.z);
    return [pan, Math.max(0, 1 - distance / HEARING)];
  }

  /**
   * Whether a runner is by the road the rider is on: forest animals by the
   * tracks, dogs and fans by the gravel. The others are out of earshot.
   */
  function nearby(runner: Runner): boolean {
    const onTrack = level.nearestRoad(ride.x, ride.p).kind === "track";
    return (runner.kind !== "dog" && runner.kind !== "fan") === onTrack;
  }

  /** Creatures call as they come out, rabbits thump, and hits sound off. */
  function sounds(state: FrameState, before: Ride): void {
    lastState = state;
    if (!audio) return;
    try {
      level.runners.forEach((runner, index) => {
        if (Math.abs(runner.p - ride.p) > HEARING || !nearby(runner)) return;
        const was = progressOf(runner, before.p);
        const is = progressOf(runner, ride.p);
        const [pan, gain] = heard(state, index);
        if (runner.kind === "rabbit") {
          const hops = (t: number) =>
            Math.floor(t * Math.abs(runner.to - runner.from) / RABBIT_HOP);
          if (hops(is) > hops(was) && gain > 0) {
            playCall(audio!, "rabbit", pan, gain);
          }
        } else if (runner.kind !== "dog" && was < CALL_AT && is >= CALL_AT) {
          playCall(audio!, runner.kind, pan, gain);
        }
      });
      for (const struck of ride.struck.slice(before.struck.length)) {
        const runner = level.runners[struck.index];
        if (!runner) continue;
        playStruck(
          audio,
          runner.kind,
          heard(state, struck.index)[0],
          runner.variant,
        );
      }
    } catch (error) {
      console.warn("Audio unavailable:", error);
    }
  }

  /** Loose dogs near the rider bark now and then, in small bubbles. */
  function bark(dt: number, now: number): void {
    level.runners.forEach((runner, index) => {
      if (runner.kind !== "dog" || Math.abs(runner.p - ride.p) > 60) return;
      if (!nearby(runner)) return; // in the forest, out of earshot
      if (progressOf(runner, ride.p) < 0.3) return; // still with its family
      if (ride.struck.some((s) => s.index === index)) return; // ran home
      if (Math.random() > BARKS_PER_SECOND * dt) return;
      const element = document.createElement("div");
      element.className = "bubble bark";
      const text = document.createElement("span");
      text.textContent = BARKS[Math.floor(Math.random() * BARKS.length)]!;
      element.append(text);
      document.body.append(element);
      bubbles.push({ element, born: now, life: BARK_MS, dog: index });
      const [pan, gain] = heard(lastState, index);
      try {
        if (audio && gain > 0) {
          playCall(audio, "dog", pan, gain, runner.variant);
        }
      } catch (error) {
        console.warn("Audio unavailable:", error);
      }
    });
  }

  /** Bubbles float above the rider or their dog until they are gone. */
  function moveBubbles(state: FrameState, now: number): void {
    const rider = state.poses[2]!; // the bike
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const bubble = bubbles[i]!;
      const over = bubble.dog === undefined
        ? rider
        : state.poses[FIRST_RUNNER + bubble.dog]!;
      const lift = bubble.dog === undefined ? 2.5 : 1.3;
      const at = renderer.project(over.x, over.y + lift, over.z);
      if (now - bubble.born > bubble.life || !at) {
        bubble.element.remove();
        bubbles.splice(i, 1);
        continue;
      }
      bubble.element.style.translate = `${at[0]}px ${at[1]}px`;
    }
  }

  let sparkDebt = 0;
  let stopTurbo: (() => void) | undefined;

  /** The turbo whoosh plays while the turbo lasts, and fades when it ends. */
  function turboSound(on: boolean): void {
    if (on === (stopTurbo !== undefined)) return;
    try {
      if (on && audio) stopTurbo = startTurbo(audio);
      else {
        stopTurbo?.();
        stopTurbo = undefined;
      }
    } catch (error) {
      console.warn("Audio unavailable:", error);
    }
  }

  /** Sparks fly out of the top of the can as it empties. */
  function fizz(dt: number): void {
    const box = turboCan.getBoundingClientRect();
    for (sparkDebt += dt * SPARKS_PER_SECOND; sparkDebt >= 1; sparkDebt--) {
      const spark = document.createElement("div");
      spark.className = "spark";
      spark.style.left = `${
        box.left + box.width * (0.2 + 0.6 * Math.random())
      }px`;
      spark.style.top = `${box.top - 4}px`;
      spark.style.setProperty("--dx", `${(Math.random() - 0.5) * 90}px`);
      spark.style.setProperty("--dy", `${-30 - Math.random() * 70}px`);
      document.body.append(spark);
      setTimeout(() => spark.remove(), 750);
    }
  }

  /** A fan's BlueCow spins up into the corner, where it drains with the turbo. */
  function flyCan(state: FrameState, index: number, now: number): void {
    const pose = state.poses[FIRST_RUNNER + index];
    const from = pose && renderer.project(pose.x, pose.y + 2, pose.z);
    const can = turboCan.cloneNode(true);
    if (!(can instanceof HTMLElement) || !from) return;
    can.removeAttribute("id");
    can.hidden = false;
    can.style.left = can.style.top = "0";
    document.body.append(can);
    const to = [innerWidth - 24 - 96, 44]; // where #turbo sits
    can.animate([
      {
        transform: `translate(${from[0]}px, ${from[1]}px) rotate(0) scale(0.5)`,
      },
      {
        transform: `translate(${(from[0] + to[0]!) / 2}px, ${
          Math.min(from[1], to[1]!) - 120
        }px) rotate(540deg) scale(1.6)`,
      },
      {
        transform: `translate(${to[0]}px, ${to[1]}px) rotate(1080deg) scale(1)`,
      },
    ], { duration: CAN_FLIGHT_MS, easing: "ease-in-out" }).onfinish = () =>
      can.remove();
    canLands = now + CAN_FLIGHT_MS;
  }

  function frame(now: number): void {
    if (failed) return;
    const dt = (now - (previous ?? now)) / 1000;
    previous = now;
    const before = ride;
    ride = advance(ride, input, level, Math.min(dt, 0.1));
    playEvents(before, ride);
    if (ride.water && !before.water) splashScreen();
    const state = frameOf(ride, now / 1000);
    renderer.render(state);
    sounds(state, before);
    for (const struck of ride.struck.slice(before.struck.length)) {
      const fan = level.runners[struck.index]?.kind === "fan";
      shout(struck.index, now, fan);
      if (fan) flyCan(state, struck.index, now);
    }
    bark(Math.min(dt, 0.1), now);
    moveBubbles(state, now);
    turboCan.hidden = ride.turbo <= 0 || now < canLands;
    document.body.classList.toggle("turbo", ride.turbo > 0);
    turboFill.style.height = `${ride.turbo / TURBO_SECONDS * 100}%`;
    if (!turboCan.hidden) fizz(Math.min(dt, 0.1));
    turboSound(ride.turbo > 0);
    if (now >= nextHud) {
      nextHud = now + HUD_INTERVAL;
      hud.textContent = hudText(ride, level.length);
      hint.hidden = screen !== "ride" || ride.started;
      hud.hidden = screen !== "ride";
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
    if (steerMenu(event.code)) {
      event.preventDefault();
      return;
    }
    const key = screen === "ride" ? KEYS.get(event.code) : undefined;
    if (key) input[key] = true;
    const choice = Number(event.key) - 1;
    if (choice !== style && STYLES[choice] !== undefined) {
      style = choice;
      renderer.setMesh(0, createWorld(level, style));
      dustMeshes(style).forEach((mesh, i) =>
        renderer.setMesh(FIRST_DUST + i, mesh)
      );
      setRunnerMeshes();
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
