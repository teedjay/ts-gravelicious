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
import { createLetters, createLogo } from "./art/logo.ts";
import { createRunner } from "./art/runners.ts";
import { createWorld, STYLES, THEME_STYLES } from "./art/world.ts";
import { createAudioBus } from "./audio/bus.ts";
import {
  type MusicPlayer,
  playFanfare,
  SONGS,
  startMusic,
} from "./audio/music.ts";
import {
  type BrakeSound,
  playCall,
  playChurchBells,
  playCrash,
  playHit,
  playIce,
  playJump,
  playLand,
  playPoof,
  playRustle,
  playSpin,
  playSplash,
  playSquelch,
  playStruck,
  playTempleBell,
  playThud,
  playTurboLost,
  type SlideSound,
  startBrake,
  startSlide,
  startTurbo,
} from "./audio/sfx.ts";
import {
  ALL_FEATURES,
  type AudioBus,
  BODY_PARTS,
  CHEER,
  DUST_COUNT,
  DUSTS,
  type Features,
  type FrameState,
  type Level,
  LEVELS,
  LOGO,
  type Mesh,
  type Runner,
  RUNNER_COUNT,
  STREAK_COUNT,
  type Theme,
} from "./contracts.ts";
import { createFpsCounter } from "./game/fps.ts";
import { createFramer } from "./game/frame.ts";
import { progressOf } from "./game/runners.ts";
import { createLevel } from "./game/level.ts";
import {
  advance,
  type Ride,
  skipToFinish,
  startRide,
  TURBO_SECONDS,
} from "./game/ride.ts";
import { createRenderer } from "./gpu/renderer.ts";

const SEED = 1;
const HUD_INTERVAL = 100; // ms

const canvas = document.querySelector("canvas")!;
const hint = document.getElementById("hint")!;
const fpsLabel = document.getElementById("fps")!;
const hud = document.getElementById("hud")!;
const meters = document.getElementById("meters")!;
const slowDown = document.getElementById("slow")!;
const SLOW_AFTER = 0.15; // seconds off the road too fast before the warning
const progressDone = meters.querySelector<HTMLElement>("#progress .done")!;
const progressRider = meters.querySelector<HTMLElement>("#progress .rider")!;
const speedBox = document.getElementById("speed")!;
const speedValue = speedBox.querySelector("b")!;
const speedCover = speedBox.querySelector<HTMLElement>(".cover")!;
const speedOver = speedBox.querySelector<HTMLElement>(".over")!;
const FULL_SCALE = 100; // km/h at the end of the speed bar
const styleLabel = document.getElementById("style")!;
const muteBadge = document.getElementById("mute")!;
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
    meters.hidden =
    hud.hidden =
    styleLabel.hidden =
    startScreen.hidden =
      true;
  audio?.context.close();
}

let muted = false;
let musicLevel = 0;
// In SONGS; or FOLLOW_LEVEL, each level's own song; or NO_MUSIC, none.
const FOLLOW_LEVEL = -2;
const NO_MUSIC = -1;
let song = FOLLOW_LEVEL;
/** The song that belongs to each theme, when the music follows the level. */
const THEME_SONGS: Readonly<Record<Theme, string>> = {
  summer: "Summer Breeze",
  winter: "Black Ice",
  spring: "Sakura Rush",
  autumn: "Autumn Bliss",
};
const songOf = (theme: Theme): number =>
  Math.max(0, SONGS.findIndex((tune) => tune.name === THEME_SONGS[theme]));
let player: MusicPlayer | undefined;

/** Fades the music out or back in; sound effects keep playing. */
function toggleMusic(): void {
  muted = !muted;
  muteBadge.hidden = !muted;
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
      player = startMusic(audio, Math.max(0, song));
    }
    audio.context.resume().catch(console.warn);
  } catch (error) {
    console.warn("Audio unavailable:", error);
  }
}

function playEvents(before: Ride, after: Ride, theme: Theme): void {
  if (!audio) return;
  try {
    if (after.hits > before.hits) playHit(audio);
    const winter = theme === "winter";
    if (after.crashes > before.crashes) playCrash(audio, winter);
    if (before.crashStage === 1 && after.crashStage === 2) {
      playThud(audio, winter);
    }
    if (after.water && !before.water) {
      const strength = Math.min(1, after.speed / 25);
      if (theme === "winter") playPoof(audio, strength);
      else playSplash(audio, strength);
    }
    if (after.mud && !before.mud) {
      // In autumn the mud is a pile of dry leaves.
      if (theme === "autumn") playRustle(audio);
      else playSquelch(audio);
    }
    if (after.ice && !before.ice) playIce(audio);
    if (after.spin > 0 && before.spin === 0) playSpin(audio);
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
  // The arrow keys do the same as WASD.
  ["ArrowUp", "hard"],
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
  ["ArrowDown", "brake"],
]);

function hudText({ time, finished }: Ride): string {
  if (finished) return `FINISH ${time.toFixed(2)} s`;
  return `${time.toFixed(1)} s`;
}

let shownKmh = -1, shownStep = -1;
/** The speed bar fills green, yellow, red, and bursts out with the BlueCow. */
function showMeters({ speed, p, turbo }: Ride, length: number): void {
  const kmh = Math.round(speed * 3.6);
  if (kmh !== shownKmh) {
    shownKmh = kmh;
    speedValue.textContent = String(kmh);
    const fill = Math.min(1, kmh / FULL_SCALE);
    speedCover.style.left = `${fill * 100}%`;
    speedCover.style.borderRadius = fill > 0 ? "0 8px 8px 0" : "8px";
    const over = Math.max(0, kmh / FULL_SCALE - 1);
    speedOver.style.width = `${over * 100}%`;
  }
  speedBox.classList.toggle("turbo", turbo > 0);
  const step = Math.round(Math.min(1, Math.max(0, p / length)) * 500);
  if (step !== shownStep) {
    shownStep = step;
    progressDone.style.width = `${step / 5}%`;
    progressRider.style.left = `${step / 5}%`;
  }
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
const HEAD = 6 + BODY_PARTS.indexOf("head"); // the rider, even off the bike
const FIRST_DUST = 6 + BODY_PARTS.length;
const FIRST_RUNNER = FIRST_DUST + DUSTS.length * DUST_COUNT + STREAK_COUNT;
const FIRST_LETTER = FIRST_RUNNER + RUNNER_COUNT;
const LOGO_EXIT_MS = 700; // the logo flies away as the game starts
const STAR_MS = 220; // between twinkles on the logo
const SPARK_MS = 90; // between bursts of sparks off it
const DUST_MS = 45; // between grains of stardust

// Features for difficulty levels, switched in the start menu.
const features: { -readonly [K in keyof Features]: boolean } = {
  ...ALL_FEATURES,
};
const FEATURE_LABELS: readonly (readonly [keyof Features, string])[] = [
  ["animals", "Forest animals"],
  ["water", "Water & ice"],
  ["mud", "Mud, snow & leaves"],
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
const CONFETTI = 160;
const CONFETTI_COLORS = [
  "#ff4d6d",
  "#ffd21a",
  "#2ec4ff",
  "#5ee36b",
  "#b46bff",
  "#ff8a1a",
];
const FIRE_AFTER = 5; // seconds after the finish until FIRE moves on
const SKIDS = ["SKRRRT!", "SCREEECH!", "SKIDDD!", "ERRRK!"];
const SPARKS_PER_SECOND = 28;
const TURBO_LOST_MS = 700; // the drink shrinks and fades when the turbo is lost
/**
 * The turbo drink of each theme: its look (the can's data-drink), its label,
 * what rises from it, how many per second, and how wide its mouth is (0..1).
 */
const DRINKS: Readonly<
  Record<Theme, {
    look: string;
    label: string;
    puff: string;
    rate: number;
    mouth: number;
  }>
> = {
  summer: {
    look: "can",
    label: "Blue<i>Cow</i><small>ENERGY</small>",
    puff: "spark",
    rate: SPARKS_PER_SECOND,
    mouth: 0.6,
  },
  winter: {
    look: "cocoa",
    label: "HOT<small>COCOA</small>",
    puff: "steam",
    rate: 9,
    mouth: 0.7,
  },
  spring: {
    look: "sake",
    label: "\u9152<small>SAKE</small>",
    puff: "sakura",
    rate: 14,
    mouth: 0.15,
  },
  autumn: {
    look: "champagne",
    label: "CHAMPAGNE<small>BRUT</small>",
    puff: "bubble",
    rate: SPARKS_PER_SECOND,
    mouth: 0.15,
  },
};
const DROP_MS = 1800;

const LEAF_COLORS = ["#e8641c", "#c8321e", "#f2b01e", "#a5461e", "#d98a1a"];

/**
 * Water drops on the lens that run down and fade; or clumps of snow; or a few
 * autumn leaves that stick for a moment and slide off.
 */
function splashScreen(kind: "water" | "snow" | "leaf"): void {
  const leaf = kind === "leaf";
  for (let i = 0; i < (leaf ? 9 : 14); i++) {
    const drop = document.createElement("div");
    drop.className = kind === "water" ? "drop" : `drop ${kind}`;
    const size = leaf ? 34 + Math.random() * 56 : 40 + Math.random() * 140;
    if (leaf) {
      drop.style.setProperty(
        "--leaf",
        LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)]!,
      );
      drop.style.rotate = `${Math.random() * 360}deg`;
    }
    drop.style.width = drop.style.height = `${size}px`;
    drop.style.left = `${Math.random() * 100}%`;
    drop.style.top = `${15 + Math.random() * 75}%`;
    drop.style.translate = "-50% -50%";
    drop.style.animationDelay = `${Math.random() * 120}ms`;
    document.body.append(drop);
    setTimeout(() => drop.remove(), DROP_MS + 200);
  }
}

const SNOWFLAKES = 60;

/**
 * Light snow, cherry petals in spring or leaves in autumn, that falls over the screen while the
 * rider is in the forest.
 */
function createSnowfall(): HTMLElement {
  const snow = document.createElement("div");
  snow.id = "snow";
  for (let i = 0; i < SNOWFLAKES; i++) {
    const flake = document.createElement("div");
    flake.className = "flake";
    const size = 3 + Math.random() * 5;
    flake.style.width = flake.style.height = `${size}px`;
    flake.style.left = `${Math.random() * 100}%`;
    const seconds = 4 + Math.random() * 5;
    flake.style.animationDuration = `${seconds}s`;
    flake.style.animationDelay = `${-Math.random() * seconds}s`;
    flake.style.setProperty("--sway", `${(Math.random() - 0.5) * 160}px`);
    snow.append(flake);
  }
  document.body.append(snow);
  return snow;
}

async function start(): Promise<void> {
  let seed = SEED;
  let number = 1; // the level, in LEVELS
  let level = createLevel(seed, features, number);
  // The chosen style of each theme, as an index in THEME_STYLES.
  const looks: Record<Theme, number> = {
    summer: 0,
    winter: 0,
    spring: 0,
    autumn: 0,
  };
  const styleOf = (theme: Theme) => THEME_STYLES[theme][looks[theme]]!;
  let style = styleOf(level.theme);
  const snowfall = createSnowfall();
  const wheel = createWheel();
  // The order is defined by FrameState.poses.
  const renderer = await createRenderer(
    canvas,
    [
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
      ...createLogo(),
      ...createLetters(CHEER),
    ],
    fail,
    LOGO.length + CHEER.length,
  ); // the words go on top
  let frameOf = createFramer(level);
  const fps = createFpsCounter();
  let ride = startRide(level);
  let paused = false;
  const pauseBox = document.getElementById("pause")!;
  let hideStyle = 0;

  /** The level and scenery show for a moment after a change, then fade. */
  function showStyle(): void {
    styleLabel.textContent = `${LEVELS[number - 1]!.name} \u00B7 ${
      STYLES[style]
    }`;
    styleLabel.classList.add("shown");
    clearTimeout(hideStyle);
    hideStyle = setTimeout(() => styleLabel.classList.remove("shown"), 2500);
  }

  function setPaused(on: boolean): void {
    paused = on;
    pauseBox.hidden = !on;
    for (const key of KEYS.values()) input[key] = false;
  }

  const fire = document.getElementById("fire")!;

  /**
   * A finish: the music makes way for a fanfare and confetti rains down. Off
   * again (a restart or a new level), the music waits for the first pedal.
   */
  function celebrate(on: boolean): void {
    if (!on) {
      fire.hidden = true;
      for (const piece of document.querySelectorAll(".confetti")) {
        piece.remove();
      }
      player?.stop(); // back on with the first pedal stroke
      return;
    }
    try {
      player?.stop();
      if (audio) {
        playFanfare(audio);
        if (level.theme === "spring") playTempleBell(audio);
        if (level.theme === "autumn") playChurchBells(audio);
      }
    } catch (error) {
      console.warn("Audio unavailable:", error);
    }
    for (let i = 0; i < CONFETTI; i++) {
      const piece = document.createElement("div");
      piece.className = "confetti";
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length]!;
      piece.style.animationDelay = `${Math.random() * 2.5}s`;
      piece.style.animationDuration = `${2.2 + Math.random() * 2}s`;
      piece.style.setProperty("--dx", `${(Math.random() - 0.5) * 240}px`);
      piece.style.setProperty("--spin", `${(Math.random() - 0.5) * 1440}deg`);
      document.body.append(piece);
      setTimeout(() => piece.remove(), 7000);
    }
  }

  /** Back to the start screen, with the logo, and the ride starts over. */
  function quit(): void {
    setPaused(false);
    ride = startRide(level);
    celebrate(false);
    startScreen.classList.remove("leaving");
    startScreen.hidden = false;
    open("menu");
  }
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

  /** Restyles the world, dust and runners. */
  function setStyle(next: number): void {
    style = next;
    renderer.setMesh(0, createWorld(level, style));
    dustMeshes(style).forEach((mesh, i) =>
      renderer.setMesh(FIRST_DUST + i, mesh)
    );
    setRunnerMeshes();
  }

  /** A new level with the chosen features; the ride starts over. */
  function rebuild(): void {
    level = createLevel(seed, features, number);
    frameOf = createFramer(level);
    ride = startRide(level);
    setStyle(styleOf(level.theme));
    setDrink(level.theme);
  }

  /** The turbo drink takes the shape of the level's theme. */
  function setDrink(theme: Theme): void {
    const drink = DRINKS[theme];
    turboCan.dataset.drink = drink.look;
    turboCan.querySelector("b")!.innerHTML = drink.label;
  }

  /** Moves on to level `next`; the first level comes again with a new seed. */
  function goTo(next: number): void {
    if (next > LEVELS.length) {
      next = 1;
      seed++;
    }
    number = next;
    rebuild();
    showStyle();
  }

  // The start screen: a menu, and panels for music and features.
  type Screen = keyof typeof panels | "ride";
  interface Item {
    readonly label: string;
    readonly value?: () => string;
    readonly act: () => void;
  }
  let screen: Screen = "menu";
  let showFps = false;
  const chosen = { menu: 0, music: 0, features: 0 };
  const items: Record<keyof typeof panels, readonly Item[]> = {
    menu: [
      { label: "Start Game", act: () => begin() },
      { label: "Music", act: () => open("music") },
      { label: "Features", act: () => open("features") },
    ],
    music: [
      {
        // Each level plays its own song: the default.
        label: "Follow Level",
        value: () => song === FOLLOW_LEVEL ? "\u2713 chosen" : "",
        act: () => {
          song = FOLLOW_LEVEL;
          player?.stop();
        },
      },
      {
        // The fanfare still plays at the finish.
        label: "No Background Music",
        value: () => song === NO_MUSIC ? "\u2713 chosen" : "",
        act: () => {
          song = NO_MUSIC;
          player?.stop();
        },
      },
      ...SONGS.map((tune, index): Item => ({
        label: tune.name,
        value: () => index !== song ? "" : "\u266A chosen",
        act: () => {
          // A preview: it plays while the Music panel is open.
          song = index;
          player?.select(index);
          player?.start();
        },
      })),
    ],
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
      ? "\u2191 \u2193 or W S choose \u00B7 Space or Enter select"
      : "\u2191 \u2193 or W S choose \u00B7 Space or Enter select \u00B7 Esc back";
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
    if (screen === "music" && next !== "music") player?.stop(); // the preview
    screen = next;
    // The tagline would sit behind a panel.
    document.getElementById("tagline")!.hidden = next !== "menu";
    for (const [name, panel] of Object.entries(panels)) {
      panel.hidden = name !== next;
    }
    draw();
  }

  /**
   * The logo and menu fade away; the clock starts with the first pedal
   * stroke. The game starts at level 1, or at any level as a cheat.
   */
  function begin(at = 1): void {
    if (at !== number) goTo(at);
    screen = "ride";
    begun = performance.now();
    startScreen.classList.add("leaving");
    setTimeout(() => startScreen.hidden = true, 600);
  }

  let begun = 0;
  let nextStar = 0, nextSpark = 0, nextDust = 0;
  const tagline = document.getElementById("tagline")!;

  /** The tagline sits under the 3D logo, and stars twinkle on its letters. */
  function decorateLogo(state: FrameState, now: number): void {
    const letters = state.poses.slice(FIRST_LETTER);
    const middle = letters.slice(4, 8);
    const x = middle.reduce((sum, pose) => sum + pose.x, 0) / middle.length;
    const y = middle.reduce((sum, pose) => sum + pose.y, 0) / middle.length;
    const z = middle.reduce((sum, pose) => sum + pose.z, 0) / middle.length;
    const under = renderer.project(x, y - 1.9, z);
    if (under) {
      tagline.style.left = `${under[0]}px`;
      tagline.style.top = `${under[1]}px`;
    }
    if (screen === "ride") return;
    // Stars twinkle, sparks fly off the letters and stardust drifts up.
    const spot = () => {
      const letter = letters[Math.floor(Math.random() * letters.length)];
      return letter && renderer.project(letter.x, letter.y, letter.z);
    };
    const particle = (
      kind: string,
      at: readonly [number, number],
      spread: number,
    ) => {
      const element = document.createElement("div");
      element.className = kind;
      element.style.left = `${at[0] + (Math.random() - 0.5) * spread}px`;
      element.style.top = `${at[1] + (Math.random() - 0.5) * spread}px`;
      element.style.setProperty("--dx", `${(Math.random() - 0.5) * 120}px`);
      element.style.setProperty("--dy", `${-20 - Math.random() * 80}px`);
      document.body.append(element);
      setTimeout(() => element.remove(), 2500);
      return element;
    };
    if (now >= nextStar) {
      nextStar = now + STAR_MS;
      const at = spot();
      if (at) particle("star", at, 60).textContent = "\u2726";
    }
    if (now >= nextSpark) {
      nextSpark = now + SPARK_MS;
      const at = spot();
      if (at) { for (let i = 0; i < 3; i++) particle("spark", at, 30); }
    }
    if (now >= nextDust) {
      nextDust = now + DUST_MS;
      const at = spot();
      if (at) particle("stardust", at, 90);
    }
  }

  /** Arrows, Space, Enter and Esc drive the start screen. */
  function steerMenu(code: string): boolean {
    if (screen === "ride") return false;
    const list = items[screen];
    const up = code === "ArrowUp" || code === "KeyW";
    if (up || code === "ArrowDown" || code === "KeyS") {
      const step = up ? -1 : 1;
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
            playCall(audio!, level.theme, "rabbit", pan, gain);
          }
        } else if (runner.kind !== "dog" && was < CALL_AT && is >= CALL_AT) {
          playCall(audio!, level.theme, runner.kind, pan, gain);
        }
      });
      for (const struck of ride.struck.slice(before.struck.length)) {
        const runner = level.runners[struck.index];
        if (!runner) continue;
        playStruck(
          audio,
          level.theme,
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
          playCall(audio, level.theme, "dog", pan, gain, runner.variant);
        }
      } catch (error) {
        console.warn("Audio unavailable:", error);
      }
    });
  }

  /** Bubbles float above the rider or their dog until they are gone. */
  function moveBubbles(state: FrameState, now: number): void {
    const rider = state.poses[HEAD]!;
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const bubble = bubbles[i]!;
      const over = bubble.dog === undefined
        ? rider
        : state.poses[FIRST_RUNNER + bubble.dog]!;
      const lift = bubble.dog === undefined ? 0.9 : 1.3;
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
  let brakeSound: BrakeSound | undefined;
  let slideSound: SlideSound | undefined;

  /** Brakes screech and crunch, and a hard stop gets a comic sound word. */
  function brakeEffects(state: FrameState, before: Ride, now: number): void {
    const braking = ride.braking && ride.speed > 1 && !paused;
    try {
      if (braking && !brakeSound && audio) brakeSound = startBrake(audio);
      if (braking) brakeSound?.set(ride.speed, ride.skid);
      if (!braking && brakeSound) {
        brakeSound.stop();
        brakeSound = undefined;
      }
      // A crashed bike scrapes along the ground until it stops.
      const sliding = ride.crashSlide > 0 && !paused;
      if (sliding && !slideSound && audio) {
        slideSound = startSlide(audio, level.theme === "winter");
      }
      if (sliding) slideSound?.set(ride.crashSlide);
      if (!sliding && slideSound) {
        slideSound.stop();
        slideSound = undefined;
      }
    } catch (error) {
      console.warn("Audio unavailable:", error);
    }
    if (!braking || before.braking || ride.speed < 8) return;
    comic(state, SKIDS[Math.floor(now / 7) % SKIDS.length]!);
  }

  /** A comic word that pops up by the rider. */
  function comic(state: FrameState, text: string): void {
    const rider = state.poses[2]!;
    const at = renderer.project(rider.x, rider.y + 0.6, rider.z);
    if (!at) return;
    const word = document.createElement("div");
    word.className = "comic";
    word.textContent = text;
    word.style.left = `${at[0] + (Math.random() - 0.5) * 120}px`;
    word.style.top = `${at[1]}px`;
    word.style.rotate = `${(Math.random() - 0.5) * 24}deg`;
    document.body.append(word);
    setTimeout(() => word.remove(), 1100);
  }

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

  /**
   * Sparks, steam, petals or bubbles rise out of the top of the drink as it
   * empties.
   */
  function fizz(dt: number): void {
    const box = turboCan.getBoundingClientRect();
    const drink = DRINKS[level.theme];
    const steam = drink.puff === "steam";
    for (sparkDebt += dt * drink.rate; sparkDebt >= 1; sparkDebt--) {
      const spark = document.createElement("div");
      spark.className = drink.puff;
      const across = 0.5 + (Math.random() - 0.5) * drink.mouth;
      spark.style.left = `${
        box.left + box.width * across - (steam ? 15 : 0)
      }px`;
      spark.style.top = `${box.top - (steam ? 24 : 4)}px`;
      const spread = steam ? 40 : 90;
      spark.style.setProperty("--dx", `${(Math.random() - 0.5) * spread}px`);
      spark.style.setProperty(
        "--dy",
        `${-(steam ? 60 : 30) - Math.random() * 70}px`,
      );
      document.body.append(spark);
      setTimeout(() => spark.remove(), steam ? 1650 : 950);
    }
  }

  /**
   * The turbo runs out or spills: a power-down sound, and the drink shrinks
   * and fades in the corner.
   */
  function loseTurbo(now: number): void {
    try {
      if (audio) playTurboLost(audio);
    } catch (error) {
      console.warn("Audio unavailable:", error);
    }
    if (turboCan.hidden || now < canLands) return;
    const box = turboCan.getBoundingClientRect();
    const ghost = turboCan.cloneNode(true);
    if (!(ghost instanceof HTMLElement)) return;
    ghost.removeAttribute("id");
    Object.assign(ghost.style, {
      left: `${box.left}px`,
      top: `${box.top}px`,
      margin: "0",
    });
    document.body.append(ghost);
    ghost.animate([
      { transform: "scale(1) rotate(0)", opacity: 1 },
      { transform: "scale(1.12) rotate(-6deg)", opacity: 1, offset: 0.15 },
      { transform: "scale(0.15) rotate(20deg)", opacity: 0 },
    ], { duration: TURBO_LOST_MS, easing: "ease-in" }).onfinish = () =>
      ghost.remove();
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
    if (!paused) ride = advance(ride, input, level, Math.min(dt, 0.1));
    playEvents(before, ride, level.theme);
    if (ride.started && !before.started && song !== NO_MUSIC) {
      // Music with the ride: the level's own song, or the one chosen.
      player?.select(song === FOLLOW_LEVEL ? songOf(level.theme) : song);
      player?.start();
    }
    if (ride.finished && !before.finished) celebrate(true);
    fire.hidden = !ride.finished || ride.afterFinish < FIRE_AFTER;
    if (ride.water && !before.water) {
      splashScreen(level.theme === "winter" ? "snow" : "water");
    }
    if (ride.mud && !before.mud && level.theme === "autumn") {
      splashScreen("leaf");
    }
    // A little snow, cherry petals in spring or leaves in autumn, falls on the
    // single tracks.
    snowfall.classList.toggle("petals", level.theme === "spring");
    snowfall.classList.toggle("leaves", level.theme === "autumn");
    snowfall.classList.toggle(
      "falling",
      level.theme !== "summer" && screen === "ride" &&
        level.nearestRoad(ride.x, ride.p).kind === "track",
    );
    const title = screen === "ride"
      ? Math.max(0, 1 - (now - begun) / LOGO_EXIT_MS)
      : 1;
    const state = frameOf(ride, now / 1000, title);
    renderer.render(state);
    sounds(state, before);
    // A crash: a CRASH! on the spot, and a curse when the rider gets up.
    if (ride.crashes > before.crashes) comic(state, "CRASH!");
    if (ride.crashStage === 3 && before.crashStage !== 3) {
      shout(ride.crashes, now, false);
    }
    for (const struck of ride.struck.slice(before.struck.length)) {
      const fan = level.runners[struck.index]?.kind === "fan";
      shout(struck.index, now, fan);
      if (fan) flyCan(state, struck.index, now);
    }
    bark(Math.min(dt, 0.1), now);
    moveBubbles(state, now);
    if (title > 0) decorateLogo(state, now);
    if (ride.turbo <= 0 && before.turbo > 0 && !ride.finished) {
      loseTurbo(now);
    }
    turboCan.hidden = ride.turbo <= 0 || now < canLands;
    document.body.classList.toggle("turbo", ride.turbo > 0);
    turboFill.style.height = `${ride.turbo / TURBO_SECONDS * 100}%`;
    if (!turboCan.hidden) fizz(Math.min(dt, 0.1));
    turboSound(ride.turbo > 0 && !paused);
    brakeEffects(state, before, now);
    if (now >= nextHud) {
      nextHud = now + HUD_INTERVAL;
      hud.textContent = hudText(ride);
      hud.classList.toggle("finished", ride.finished);
      hint.hidden = screen !== "ride" || ride.started;
      hud.hidden = screen !== "ride";
    }
    meters.hidden = screen !== "ride" || ride.finished;
    // Fades in while the crash timer runs, and out once the rider slows down
    // or gets back on the road.
    slowDown.classList.toggle(
      "shown",
      screen === "ride" && ride.rough > SLOW_AFTER && ride.crash === 0,
    );
    if (!meters.hidden) showMeters(ride, level.length);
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
    // Fire (Space) after a finish starts the next level.
    if (
      screen === "ride" && !paused && !fire.hidden && event.code === "Space"
    ) {
      event.preventDefault();
      goTo(number + 1);
      celebrate(false);
      return;
    }
    // Cheats: F1, F2 and so on start that level from the menu, and C jumps
    // to the last stretch before the finish.
    const fn = /^F(\d)$/.exec(event.code);
    if (fn && screen !== "ride" && LEVELS[Number(fn[1]) - 1]) {
      event.preventDefault();
      begin(Number(fn[1]));
      return;
    }
    if (screen === "ride" && !paused && event.code === "KeyC") {
      ride = skipToFinish(ride, level);
      return;
    }
    // In a ride, Esc pauses and resumes; while paused, Q quits to the menu.
    if (screen === "ride" && event.code === "Escape") {
      setPaused(!paused);
      event.preventDefault();
      return;
    }
    if (paused) {
      if (event.code === "KeyQ") quit();
      return;
    }
    if (steerMenu(event.code)) {
      event.preventDefault();
      return;
    }
    const key = screen === "ride" ? KEYS.get(event.code) : undefined;
    if (key) input[key] = true;
    // 1-3 choose between the styles of the level's theme.
    const choice = Number(event.key) - 1;
    const styles = THEME_STYLES[level.theme];
    if (choice !== looks[level.theme] && styles[choice] !== undefined) {
      looks[level.theme] = choice;
      setStyle(styles[choice]);
      showStyle();
    }
    if (event.code === "KeyR") {
      ride = startRide(level);
      celebrate(false);
    }
    if (event.code === "KeyM") {
      toggleMusic();
    }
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
