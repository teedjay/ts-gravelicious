import {
  BODY_PARTS,
  type Camera,
  CHEER,
  CRANK_HEIGHT,
  DUST_COUNT,
  DUSTS,
  type FrameState,
  type Level,
  LOGO,
  type Pose,
  RUNNER_COUNT,
  STREAK_COUNT,
  WHEEL_BASE,
  WHEEL_RADIUS,
} from "../contracts.ts";
import { PHOTO_ANGLE, poseBody, restLean, rock } from "./body.ts";
import { createCrash } from "./crash.ts";
import { createRandom } from "./random.ts";
import { type Place, placeRunner } from "./runners.ts";
import {
  CRASH_SECONDS,
  CRASH_STAGE,
  CRASH_TOTAL,
  type Ride,
  riderTravel,
  STOP_SECONDS,
  TURBO_SECONDS,
} from "./ride.ts";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const pose = (): Mutable<Pose> => ({
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  offsetX: 0,
  offsetY: 0,
  offsetZ: 0,
  spin: 0,
  turn: 0,
  tilt: 0,
  scale: 1,
  glow: 0,
});

const NEAR = 5; // meters from the camera where dust starts to shrink
const WATER = DUSTS.indexOf("water");
const SLIDE_SHOWS = 0.05; // Ride.slide from which the tire throws snow
const MUD = DUSTS.indexOf("mud");
const DIRT = DUSTS.indexOf("dirt");
// Autumn leaves, from leaf piles or the dirt: they flutter down slowly.
const LEAF_FALL = 3; // m/s² of gravity on a leaf
const LEAF_AIR = 1.2; // per second, of air drag on a falling leaf
const LEAF_SWAY = 0.7; // m/s a tumbling leaf drifts sideways
const LEAF_AGING = 0.45; // times the usual aging: leaves hang in the air
const RUSH = 45; // m/s that speed lines add in turbo
const BURST_SECONDS = 2; // of turbo speed lines at full strength
const BURST_FADE = 0.8; // seconds to fade back to normal lines
const LOGO_DISTANCE = 15; // meters in front of the camera
const LOGO_HEIGHT = 3.8; // meters above the middle of the view
const LOGO_SPACING = 1.1; // meters between letters
const LOGO_WAVE = 5; // seconds between twists
const LOGO_TILT = -0.35; // radians
// Letters grow toward both ends of the word, and are spaced by their size.
const LETTER_SIZES = [...LOGO].map((_, i) => {
  const middle = (LOGO.length - 1) / 2;
  return 1 + 0.45 * ((i - middle) / middle) ** 2;
});
const LETTER_SIDES = (() => {
  const width = LETTER_SIZES.reduce((sum, size) => sum + size, 0);
  let at = -width / 2;
  return LETTER_SIZES.map((size) => {
    at += size;
    return (at - size / 2) * LOGO_SPACING;
  });
})();
// GREAT RIDE stands on a gentle arc over the rider's head. Its size goes
// with the camera's distance from the head.
const CHEER_RADIUS = 0.95; // times the distance
const CHEER_SPREAD = Math.PI / 6; // 30 degrees each way
const CHEER_TOP = 0.32; // the top of the arc above the head, times the distance
const CHEER_LIFT = 1.1; // meters: the head above the bike
const CHEER_SCALE = 0.1; // letter size, times the distance

/** Overshoots a little and settles back: a landing with a bounce. */
const backOut = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

const OWL_SCALE = 1.7; // big, so that a swooping owl is easy to see
const STREAK_FAR = 110; // meters ahead where speed lines appear
const SWING_ANGLE = 15 * Math.PI / 180; // around the rider, in a turn
const ORBIT_START = 1; // seconds after the finish; ends as the rider stops
const ORBIT_ANGLE = Math.PI + PHOTO_ANGLE; // from behind, around the left and front
// Crash dust ages faster than riding dust, and its trails follow the slide.
const CRASH_AGING = 1.7;
const TRAIL_FULL = 9; // m/s of sliding for the biggest, thickest trail
const TRAIL_RATE = 30; // puffs a second, at full
const CRASH_BACK = 3; // meters the camera pulls back in a crash
const CRASH_UP = 1.4; // and up

/** Smooth from 0 to 1, with a soft start and stop. */
const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

// Before an off-road crash: the bike wobbles and the jersey flashes red.
const WARN_START = 0.25 * CRASH_SECONDS; // Ride.rough when the warning starts
const WARN_SPAN = CRASH_SECONDS - WARN_START;
const WOBBLE_HZ = [3, 9]; // at the start of the warning and at the crash
const WOBBLE_ROLL = [0.03, 0.15]; // radians
const WOBBLE_YAW = 0.5; // of the roll
const FLASH_HZ = [3, 10];
const FLASH_GLOW = 0.85;
const WARN_FADE_IN = 0.18 * WARN_SPAN; // seconds until the wobble is full
const JERSEY = [
  BODY_PARTS.indexOf("torso"),
  BODY_PARTS.indexOf("upperArmRight"),
  BODY_PARTS.indexOf("upperArmLeft"),
];

/**
 * Cycles since the warning started, at a rate that grows linearly from
 * `hz[0]` to `hz[1]` over WARN_SPAN: the integral of the rate.
 */
const cycles = (s: number, hz: readonly number[]) =>
  hz[0]! * s + (hz[1]! - hz[0]!) * s * s / (2 * WARN_SPAN);

/** Returns a function that fills and returns one reused FrameState. */
export function createFramer(
  level: Level,
): (ride: Ride, time: number, title?: number) => FrameState {
  const winter = level.theme === "winter";
  const autumn = level.theme === "autumn";
  const world = pose(), shadow = pose();
  const bikeFrame = pose(), crank = pose(), rear = pose(), front = pose();
  crank.offsetY = CRANK_HEIGHT;
  rear.offsetY = front.offsetY = WHEEL_RADIUS;
  rear.offsetZ = WHEEL_BASE / 2;
  front.offsetZ = -WHEEL_BASE / 2;
  const bike = [bikeFrame, crank, rear, front];
  const body = BODY_PARTS.map(pose);
  const camera: Mutable<Camera> = {
    x: 0,
    y: 0,
    z: 0,
    targetX: 0,
    targetY: 0,
    targetZ: 0,
    roll: 0,
    fovY: 1,
  };
  const crashPose = createCrash(level);
  const random = createRandom(1);
  const spread = (size: number) => (random() - 0.5) * size;

  // One pool for each of DUSTS: gravel, dirt, water and mud.
  const motes = () =>
    Array.from({ length: DUST_COUNT }, () => ({
      ...pose(),
      scale: 0,
      age: 1, // 0..1 over its life
      rate: 1, // of aging, per second
      size: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      whirl: 0,
      chip: false, // a flung stone or clod, not a cloud
    }));
  const pools = DUSTS.map(motes);
  const next = DUSTS.map(() => 0);
  let cloudDebt = 0, chipDebt = 0, wetDebt = 0, slideDebt = 0;

  /** One mote from the back tire, carried along by part of its speed. */
  function emit(
    ride: Ride,
    surface: number,
    chip: boolean,
    size: number,
    carry: number,
    spray: number,
    lift: number,
    aging = 1, // times the usual rate of aging: below 1 lives longer
  ): void {
    const pool = pools[surface]!;
    const d = pool[next[surface]!]!;
    next[surface] = (next[surface]! + 1) % DUST_COUNT;
    const sin = Math.sin(ride.course), cos = Math.cos(ride.course);
    // In a skid or a slide the back wheel slides out and throws to the outside.
    const out = ride.skid || ride.slide > 0
      ? Math.sign(ride.course - ride.heading)
      : 0;
    const side = spread(spray) + out * spray * (0.5 + random());
    d.age = 0;
    d.chip = chip;
    d.size = size * (0.6 + 0.8 * random());
    d.rate = (chip ? 1.1 + random() * 0.6 : 0.75 + random() * 0.5) * aging;
    d.x = ride.x - Math.sin(ride.heading) * 0.6 + spread(0.3);
    d.y = ride.y - ride.gap + (chip ? 0.05 : d.size * 0.2);
    d.z = -ride.p + Math.cos(ride.heading) * 0.6 + spread(0.3);
    const ahead = ride.speed * carry * (0.7 + 0.6 * random());
    d.vx = sin * ahead + cos * side;
    d.vz = -cos * ahead + sin * side;
    d.vy = lift * (0.4 + 0.6 * random());
    d.yaw = random() * 6;
    d.pitch = spread(1);
    d.whirl = spread(chip ? 24 : 3);
  }

  /** One mote thrown from a point to any side, as in a crash. */
  function puff(
    surface: number,
    chip: boolean,
    size: number,
    x: number,
    y: number,
    z: number,
    spray: number,
    lift: number,
  ): void {
    const pool = pools[surface]!;
    const d = pool[next[surface]!]!;
    next[surface] = (next[surface]! + 1) % DUST_COUNT;
    d.age = 0;
    d.chip = chip;
    d.size = size * (0.6 + 0.8 * random());
    d.rate = (chip ? 1.1 + random() * 0.6 : 0.6 + random() * 0.4) *
      CRASH_AGING;
    d.x = x + spread(0.6);
    d.y = y + (chip ? 0.05 : d.size * 0.2);
    d.z = z + spread(0.6);
    const angle = random() * Math.PI * 2, out = spray * (0.3 + 0.7 * random());
    d.vx = Math.cos(angle) * out;
    d.vz = Math.sin(angle) * out;
    d.vy = lift * (0.4 + 0.6 * random());
    d.yaw = random() * 6;
    d.pitch = spread(1);
    d.whirl = spread(chip ? 24 : 3);
  }

  /** A burst of `count` clouds and half as many stones, dirt off the road. */
  function burst(x: number, p: number, count: number, size: number): void {
    const road = level.nearestRoad(x, p);
    const off = Math.abs(x - road.xAt(p)) * Math.cos(road.headingAt(p)) >
      road.halfWidth;
    const surface = off || road.kind !== "gravel" ? 1 : 0;
    const y = level.groundAt(x, p);
    for (let i = 0; i < count; i++) {
      puff(surface, false, size, x, y, -p, 3.5, 2);
      if (i % 2 === 0) puff(surface, true, 0.14, x, y, -p, 4, 5);
    }
  }

  let slideDust = 0, riderDust = 0;
  /**
   * Dust, or snow: a punchy burst where the rider leaves the bike, smaller
   * ones where the bike lands from its hop and where the rider lands; then
   * trails behind the sliding bike and rider that thin out and shrink as they
   * slow, so that the rider is in plain sight once he stops.
   */
  function crashDust(ride: Ride, dt: number): void {
    const w = ride.wreck;
    if (!w) return;
    if (ride.crashes > last.crashes) burst(ride.x, ride.p, 18, 0.8);
    if (ride.crashSlide > 0 && last.slide === 0) {
      burst(ride.x, ride.p, 10, 0.6);
    }
    if (
      ride.crashStage === CRASH_STAGE.down &&
      last.stage === CRASH_STAGE.thrown
    ) burst(w.landX, w.landP, 10, 0.6);
    const bike = Math.min(1, ride.crashSlide / TRAIL_FULL);
    slideDust = bike > 0 ? slideDust + dt * TRAIL_RATE * bike * bike : 0;
    for (; slideDust >= 1; slideDust--) {
      burst(ride.x, ride.p, 1, 0.12 + 0.4 * bike);
    }
    const body = Math.min(1, ride.crashRiderSlide / TRAIL_FULL);
    riderDust = body > 0 ? riderDust + dt * TRAIL_RATE * body * body : 0;
    if (riderDust >= 1) {
      const travel = riderTravel(ride.crash);
      const x = w.x + (w.riderX - w.x) * travel;
      const p = w.p + (w.riderP - w.p) * travel;
      for (; riderDust >= 1; riderDust--) burst(x, p, 1, 0.1 + 0.3 * body);
    }
  }

  function updateDust(ride: Ride, dt: number): void {
    if (ride.crash > 0) crashDust(ride, dt);
    const surface =
      ride.offRoad || level.nearestRoad(ride.x, ride.p).kind !== "gravel"
        ? 1
        : 0;
    const grounded = ride.gap < 0.15;
    if (ride.landings > last.landings) {
      for (let i = 0; i < 6 + ride.impact * 14; i++) {
        emit(ride, surface, false, 0.45, 0.3, 4, 2);
        if (i % 2 === 0) emit(ride, surface, true, 0.1, 0.5, 4, 4);
      }
    }
    const braking = ride.braking && ride.speed > 1.5;
    if (braking && !last.braking && ride.speed > 8) {
      // The bite of the brake: a big comic burst before the trail.
      for (let i = 0; i < 24; i++) {
        emit(ride, surface, false, 0.95, 0.3, 7, 2.6);
        emit(ride, surface, true, 0.18, 0.55, 5, 7);
      }
    }
    const fast = Math.min(1, ride.speed / 25);
    if (braking) {
      cloudDebt += dt * (30 + 60 * fast) * (ride.skid ? 1.4 : 1);
      chipDebt += dt * (12 + 30 * fast) * (ride.skid ? 1.6 : 1);
    } else if (grounded && ride.speed > 8) {
      cloudDebt += dt * (ride.skid ? 60 : ride.offRoad ? 30 : 18);
    }
    for (; cloudDebt >= 1; cloudDebt--) {
      if (braking) {
        // Comic: billowing clouds twice the size, piling up behind.
        emit(ride, surface, false, 0.6 + 0.7 * fast, 0.25, 5.5, 1.8);
      } else {
        emit(ride, surface, false, 0.28, 0.5, ride.skid ? 4 : 2, 1.5);
      }
    }
    for (; chipDebt >= 1; chipDebt--) {
      emit(ride, surface, true, 0.15, 0.55, 4.5, 4 + 4 * fast);
    }

    // Loose snow: a big soft poof on the way in, from the loose snow pool.
    if (ride.water && !last.water && winter) {
      for (let i = 0; i < 30; i++) {
        emit(ride, WATER, false, 0.9, 0.3, 7, 3);
        if (i % 2 === 0) emit(ride, WATER, true, 0.16, 0.35, 8, 6 + 4 * fast);
      }
    } else if (ride.water && !last.water) {
      // Water: a huge splash on the way in, and spray all the way through.
      for (let i = 0; i < 40; i++) {
        emit(ride, WATER, true, 0.22, 0.45, 9, 9 + 5 * fast);
        if (i % 2 === 0) emit(ride, WATER, false, 0.8, 0.35, 6, 3.5);
      }
    }
    // Leaf piles: burst up in a light cloud of leaves that flutter down.
    if (ride.mud && !last.mud && autumn) {
      for (let i = 0; i < 26; i++) {
        emit(ride, MUD, true, 0.2, 0.15, 5, 8, LEAF_AGING);
        if (i % 3 === 0) emit(ride, MUD, false, 0.4, 0.2, 3.5, 2.5, LEAF_AGING);
      }
    } else if (ride.mud && !last.mud) {
      // Mud: explodes in all directions on the way in, then keeps flying.
      for (let i = 0; i < 22; i++) {
        emit(ride, MUD, true, 0.2, 0.15, 9, 7);
        if (i % 3 === 0) emit(ride, MUD, false, 0.45, 0.2, 5, 2);
      }
    }
    // Ice: chips scraped off by the sliding tire, low and glittering.
    if (ride.ice && !last.ice) {
      for (let i = 0; i < 18; i++) emit(ride, MUD, true, 0.12, 0.6, 6, 6);
    }
    const spinning = ride.spin > 0;
    if ((ride.water || ride.mud || ride.ice || spinning) && ride.speed > 1) {
      wetDebt += dt * (35 + 55 * fast) * (spinning ? 1.5 : ride.ice ? 0.6 : 1);
    }
    for (; wetDebt >= 1; wetDebt--) {
      if (ride.water && winter) { // loose snow: soft clouds, a few lumps
        emit(ride, WATER, false, 0.5, 0.3, 4, 2);
        if (wetDebt % 3 < 1) emit(ride, WATER, true, 0.14, 0.3, 5, 4);
      } else if (ride.water) {
        emit(ride, WATER, true, 0.18, 0.4, 6, 5 + 5 * fast);
        if (wetDebt % 3 < 1) emit(ride, WATER, false, 0.55, 0.3, 4, 2.5);
      } else if (ride.mud && autumn) {
        emit(ride, MUD, true, 0.14, 0.3, 3.5, 5 + 2 * fast, LEAF_AGING);
      } else if (ride.mud) emit(ride, MUD, true, 0.14, 0.25, 6, 4 + 2 * fast);
      // A spin sprays ice chips to all sides.
      else if (spinning) emit(ride, MUD, true, 0.12, 0.4, 8, 3 + 3 * fast);
      else if (ride.ice) emit(ride, MUD, true, 0.1, 0.6, 3, 3 + 3 * fast);
    }

    // Winter: a sliding rear tire throws a rooster tail of snow, or of ice
    // chips on ice, up and to the outside. Plenty already at a moderate slide.
    const slide = ride.slide > SLIDE_SHOWS ? 0.4 + 0.6 * ride.slide : 0;
    if (slide > 0) slideDebt += dt * slide * (35 + 20 * fast);
    else slideDebt = 0;
    for (; slideDebt >= 1; slideDebt--) {
      const clump = slideDebt % 3 < 1;
      if (ride.ice) {
        emit(ride, MUD, true, 0.16, 0.45, 8, 3.5 + 3 * fast);
        if (clump) emit(ride, MUD, false, 0.45, 0.5, 6, 2.2, 0.8);
      } else {
        const size = 0.55 + 0.5 * ride.slide;
        emit(ride, surface, false, size, 0.55, 7, 2.8, 0.7);
        if (clump) emit(ride, surface, true, 0.18, 0.5, 8, 4 + 2 * fast);
      }
    }

    for (let kind = 0; kind < pools.length; kind++) {
      // Leaves (not their clouds) fall slowly, tumbling and drifting.
      const leaves = autumn && (kind === MUD || kind === DIRT);
      for (const d of pools[kind]!) {
        if (d.age >= 1) {
          d.scale = 0;
          continue;
        }
        d.age = Math.min(1, d.age + dt * d.rate);
        const drag = Math.exp(-(d.chip ? 0.5 : 2.4) * dt);
        d.vx *= drag;
        d.vz *= drag;
        // Stones fall; clouds slow down and drift up.
        if (leaves && d.chip) {
          d.vy = (d.vy - LEAF_FALL * dt) * Math.exp(-LEAF_AIR * dt);
          d.x += (d.vx + Math.sin(d.yaw) * LEAF_SWAY) * dt;
          d.z += (d.vz + Math.cos(d.yaw) * LEAF_SWAY) * dt;
        } else {
          d.vy = d.chip ? d.vy - 9.8 * dt : d.vy * drag + 0.25 * dt;
          d.x += d.vx * dt;
          d.z += d.vz * dt;
        }
        d.y += d.vy * dt;
        if (d.chip && d.vy < 0) {
          const ground = level.groundAt(d.x, -d.z) + 0.04;
          if (d.y < ground) {
            d.y = ground;
            d.vy *= -0.35;
            d.vx *= 0.5;
            d.vz *= 0.5;
            d.whirl *= 0.5;
          }
        }
        d.yaw += d.whirl * dt;
        d.roll += d.whirl * 0.4 * dt;
        // Clouds billow out, then shrink away.
        const grow = d.chip ? 1 : 1 - 0.75 * (1 - d.age) ** 3;
        const fade = d.age < 0.6 ? 1 : 1 - ((d.age - 0.6) / 0.4) ** 2;
        // Close to the camera it gets out of the way, to keep the view clear.
        const near = Math.hypot(
          d.x - camera.x,
          d.y - camera.y,
          d.z - camera.z,
        ) / NEAR;
        d.scale = d.size * grow * fade * (near < 1 ? near * near : 1);
      }
    }
  }

  const streaks = Array.from({ length: STREAK_COUNT }, () => ({
    ...pose(),
    scale: 0,
    z: 1e6, // behind the rider, so it respawns
    lift: 0, // meters above the ground
  }));

  function updateStreaks(ride: Ride, dt: number): void {
    // A burst for a couple of seconds after the BlueCow, then back to normal.
    const since = TURBO_SECONDS - ride.turbo;
    const turbo = ride.turbo > 0
      ? Math.min(1, Math.max(0, 1 - (since - BURST_SECONDS) / BURST_FADE))
      : 0;
    const strength = Math.max(Math.max(0, ride.camFast - 0.55) / 0.45, turbo);
    const sin = Math.sin(ride.course), cos = Math.cos(ride.course);
    const rush = RUSH * turbo * dt; // toward the rider, so they whizz past
    streaks.forEach((s, i) => {
      s.x -= sin * rush;
      s.z += cos * rush;
      const ahead = (s.x - ride.x) * sin + (-s.z - ride.p) * cos;
      if (ahead < -8 || ahead > STREAK_FAR + 10) {
        // Far ahead, beside and above the road, so that they come from the
        // distance and pass the edges of the view, never through its middle.
        const distance = STREAK_FAR * (0.55 + 0.45 * random());
        const side = (random() < 0.5 ? -1 : 1) * (4.5 + random() * 5);
        s.x = ride.x + sin * distance + cos * side;
        s.z = -(ride.p + cos * distance - sin * side);
        s.lift = 0.6 + random() * 4.5;
        s.yaw = -ride.course;
        s.pitch = ride.pitch;
      }
      // Over the ground all the way, also while rushing back up the hill.
      s.y = level.groundAt(s.x, -s.z) + s.lift;
      // They grow out of the distance as they come closer.
      const near = Math.min(1, Math.max(0, (STREAK_FAR - ahead) / 45));
      // Longer and thicker in turbo, and the second half only shows then.
      s.scale = near *
        (i < STREAK_COUNT / 2 ? strength * (0.6 + 1.9 * turbo) : 2.5 * turbo);
    });
  }

  // Animals and fans, in the order of Level.runners; unused ones stay hidden.
  const runners = Array.from({ length: RUNNER_COUNT }, () => ({
    ...pose(),
    scale: 0,
  }));
  const spot: Place = { x: 0, y: 0, p: 0, heading: 0, tumble: 0 };
  function updateRunners(ride: Ride): void {
    for (let i = 0; i < level.runners.length; i++) {
      const runner = level.runners[i]!;
      const out = runners[i]!;
      // Far ones stay put; they are out of sight.
      if (Math.abs(runner.p - ride.p) > 250) continue;
      const struck = ride.struck.find((s) => s.index === i);
      placeRunner(spot, level, runner, ride.p, struck, ride.time);
      out.x = spot.x;
      out.y = spot.y;
      out.z = -spot.p;
      out.yaw = -spot.heading;
      out.pitch = spot.tumble;
      out.scale = runner.kind === "owl" ? OWL_SCALE : 1;
    }
  }

  // The 3D title over the start, one pose per letter.
  const logo = [...LOGO].map(() => ({ ...pose(), scale: 0 }));

  // The camera's forward, right and up, for words that face it.
  const view = { fx: 0, fy: 0, fz: -1, rx: 1, rz: 0, ux: 0, uy: 1, uz: 0 };
  function aim(): void {
    let fx = camera.targetX - camera.x;
    let fy = camera.targetY - camera.y;
    let fz = camera.targetZ - camera.z;
    const length = Math.hypot(fx, fy, fz);
    fx /= length;
    fy /= length;
    fz /= length;
    // Right is forward across up; up is right across forward.
    const across = Math.hypot(fz, fx);
    view.fx = fx;
    view.fy = fy;
    view.fz = fz;
    view.rx = -fz / across;
    view.rz = fx / across;
    view.ux = -view.rz * fy;
    view.uy = view.rz * fx - view.rx * fz;
    view.uz = view.rx * fy;
  }

  // GREAT RIDE at the finish, one pose per letter.
  const cheer = [...CHEER].map(() => ({ ...pose(), scale: 0 }));

  /**
   * After the finish the letters zoom in one by one, spinning, and land with
   * a bounce; then they keep waving and pulsing, each to its own beat.
   */
  function updateCheer(ride: Ride, time: number): void {
    if (!ride.finished) {
      for (const letter of cheer) letter.scale = 0;
      return;
    }
    aim();
    const { fx, fy, fz, rx, rz, ux, uy, uz } = view;
    const since = ride.afterFinish;
    const yaw = Math.atan2(-fx, -fz);
    // The arc's center is by the rider's head. It grows with the camera's
    // distance, so that it looks the same size however close the camera is.
    const cx = ride.x + ux * CHEER_LIFT;
    const cy = ride.y + uy * CHEER_LIFT;
    const cz = -ride.p + uz * CHEER_LIFT;
    const far = Math.hypot(cx - camera.x, cy - camera.y, cz - camera.z);
    cheer.forEach((letter, i) => {
      const landed = Math.min(1, Math.max(0, (since - 0.3 - i * 0.09) / 0.8));
      if (landed <= 0 || CHEER[i] === " ") {
        letter.scale = 0;
        return;
      }
      const bounce = backOut(landed), still = 1 - bounce;
      // Over the head from left to right, each letter upright on a gentle
      // arc: a slice of a big circle, from 30 degrees left to 30 right.
      const angle = Math.PI / 2 +
        CHEER_SPREAD * (1 - 2 * i / (CHEER.length - 1));
      const breathe = landed < 1
        ? 1
        : 1 + 0.07 * Math.sin(time * 2.6 + i * 0.7);
      // Flying in from four times as far out, high up and far off.
      const reach = breathe * (1 + 3 * still);
      const radius = CHEER_RADIUS * far;
      const side = Math.cos(angle) * radius * reach;
      // The top of the arc sits above the head; the circle's center far below.
      const up = (Math.sin(angle) - 1) * radius * reach + CHEER_TOP * far +
        far * still;
      // Outer letters a little nearer, so that each overlaps the next inward.
      const middle = (CHEER.length - 1) / 2;
      const back = 2 * far * still - Math.abs(i - middle) * 0.03 * far;
      letter.x = cx + rx * side + ux * up + fx * back;
      letter.y = cy + uy * up + fy * back;
      letter.z = cz + rz * side + uz * up + fz * back;
      letter.yaw = yaw;
      letter.pitch = LOGO_TILT;
      letter.roll = (angle - Math.PI / 2) + still * 4 * Math.PI;
      letter.turn = 0.12 * Math.sin(time * 1.8 + i * 1.3);
      const pulse = landed < 1 ? 1 : 1 + 0.14 * Math.sin(time * 4.2 + i * 1.7);
      letter.scale = CHEER_SCALE * far * Math.max(0.05, bounce) * pulse;
    });
  }

  /**
   * Floats the logo in front of the camera, facing it. The letters bob and
   * sway, and every few seconds a wave twists and bends them one by one.
   * `title` is 1 on the start screen and falls to 0 as the logo flies away.
   */
  function updateLogo(title: number, time: number): void {
    if (title <= 0) {
      for (const letter of logo) letter.scale = 0;
      return;
    }
    aim();
    const { fx, fy, fz, rx, rz, ux, uy, uz } = view;
    const away = (1 - title) ** 2 * 9; // flies up as the game starts
    const cx = camera.x + fx * LOGO_DISTANCE + ux * (LOGO_HEIGHT + away);
    const cy = camera.y + fy * LOGO_DISTANCE + uy * (LOGO_HEIGHT + away);
    const cz = camera.z + fz * LOGO_DISTANCE + uz * (LOGO_HEIGHT + away);
    const yaw = Math.atan2(-fx, -fz);
    const middle = (logo.length - 1) / 2;
    logo.forEach((letter, i) => {
      // The twist wave: a turn and a lift that pass along the word.
      const wave = (time % LOGO_WAVE) - i * 0.08;
      const swell = wave > 0 && wave < 1.2 ? Math.sin(Math.PI * wave / 1.2) : 0;
      // The word bends into a gentle, breathing arc.
      const arc = (i - middle) ** 2 * (0.03 + 0.015 * Math.sin(time * 0.9));
      const lift = 0.1 * Math.sin(time * 2.2 + i * 0.7) + 0.35 * swell - arc;
      const side = LETTER_SIDES[i]!;
      letter.x = cx + rx * side + ux * lift;
      letter.y = cy + uy * lift;
      letter.z = cz + rz * side + uz * lift;
      letter.yaw = yaw;
      letter.pitch = LOGO_TILT; // leaning back a little, into the light
      letter.turn = 0.9 * swell + 0.08 * Math.sin(time * 1.3 + i);
      letter.roll = LOGO[i] === "O"
        ? -time * 3 // the wheel spins
        : 0.06 * Math.sin(time * 1.7 + i * 1.1) + (i - middle) * 0.012;
      letter.scale = LETTER_SIZES[i]! * (0.4 + 0.6 * title);
    });
  }

  const last = {
    time: 0,
    landings: 0,
    braking: false,
    water: false,
    mud: false,
    ice: false,
    crashes: 0,
    slide: 0,
    stage: 0,
  };
  const frame = {
    time: 0,
    shade: 0,
    theme: level.theme,
    camera,
    poses: [
      world,
      shadow,
      bikeFrame,
      crank,
      rear,
      front,
      ...body,
      ...pools.flat(),
      ...streaks,
      ...runners,
      ...logo,
      ...cheer,
    ],
  };

  return (ride, time, title = 0) => {
    // A restart moves time backward.
    updateDust(ride, Math.max(0, ride.time - last.time));
    updateStreaks(ride, Math.max(0, ride.time - last.time));
    frame.time = time;
    frame.shade = ride.shade;
    last.time = ride.time;
    last.landings = ride.landings;
    last.braking = ride.braking && ride.speed > 1.5;
    last.water = ride.water;
    last.mud = ride.mud;
    last.ice = ride.ice;
    last.crashes = ride.crashes;
    last.stage = ride.crashStage;
    last.slide = ride.crashSlide;
    updateRunners(ride);

    const rest = restLean(ride);
    const lean = rest - ride.lean * Math.min(0.75, ride.speed * 0.04);
    const sway = rock(ride);
    // A spin on ice turns bike and rider once around; it starts and ends softly.
    const spun = 1 - ride.spin / (Math.PI * 2);
    // Off the road too fast: a growing, shaky wobble and a flashing jersey.
    // Both follow Ride.rough, and stop as soon as it resets.
    const warned = ride.crash === 0 ? ride.rough - WARN_START : 0;
    let wobble = 0, wobbleYaw = 0, glow = 0;
    if (warned > 0) {
      const danger = Math.min(1, warned / WARN_SPAN);
      const amp = Math.min(1, warned / WARN_FADE_IN) *
        (WOBBLE_ROLL[0]! + (WOBBLE_ROLL[1]! - WOBBLE_ROLL[0]!) * danger);
      const phase = 2 * Math.PI * cycles(warned, WOBBLE_HZ);
      wobble = amp * (0.75 * Math.sin(phase) + 0.25 * Math.sin(2.7 * phase));
      wobbleYaw = WOBBLE_YAW * amp * Math.sin(1.3 * phase + 1);
      glow = cycles(warned, FLASH_HZ) % 1 < 0.5 ? FLASH_GLOW : 0;
    }
    for (const i of JERSEY) body[i]!.glow = glow;
    const yaw = -ride.heading + wobbleYaw -
      ride.spinWay * Math.PI * 2 * (ride.spin > 0 ? ease(spun) : 0);
    const roll = lean + wobble;
    const place = (part: typeof shadow, partRoll: number) => {
      part.x = ride.x;
      part.y = ride.y;
      part.z = -ride.p;
      part.yaw = yaw;
      part.pitch = ride.pitch;
      part.roll = partRoll;
    };
    for (const part of bike) place(part, roll + sway);
    // Torso and head lean against the rocking bike that the limbs hold on to.
    const twist = -1.35 * sway - 0.4 * rest;
    for (let i = 0; i < body.length; i++) {
      place(body[i]!, roll + sway + (i < 2 ? twist : 0));
    }
    poseBody(ride, body, twist);
    // The frame squashes into the wheels on impact.
    bikeFrame.y -= 0.07 * ride.impact;
    crank.y -= 0.07 * ride.impact;
    crank.spin = -ride.crank;
    rear.spin = front.spin = -ride.wheel;
    if (ride.crash > 0 && ride.wreck) crashPose(ride, ride.wreck, bike, body);
    shadow.x = ride.x;
    shadow.y = ride.y - ride.gap + 0.04;
    shadow.z = -ride.p;
    shadow.yaw = yaw;
    // Lies on the slope even while the bike is in the air.
    const ahead = level.groundAt(
      ride.x + Math.sin(ride.heading),
      ride.p + Math.cos(ride.heading),
    );
    shadow.pitch = Math.atan(ahead - (ride.y - ride.gap));

    const sin = Math.sin(ride.camHeading), cos = Math.cos(ride.camHeading);
    // Landings push the camera down, with a short, mild shake.
    const dip = 0.7 * ride.impact;
    const shake = 0.12 * ride.impact * Math.sin(ride.time * 70);
    // The camera sits above the slope and looks down it, a little exaggerated.
    const slope = Math.tan(ride.camPitch * 1.25);
    // A crash pulls the camera back and up, to see rider and bike apart.
    const crashed = ride.crash > 0
      ? ease(Math.min(1, ride.crash / 0.6)) *
        ease(Math.min(1, (CRASH_TOTAL - ride.crash) / 0.8))
      : 0;
    // Closer when fast, as the view widens
    const back = 5.6 - ride.camFast * 0.8 + CRASH_BACK * crashed;
    // After the finish it circles the rider: left side, front, right side.
    const t = Math.min(
      1,
      Math.max(0, ride.afterFinish - ORBIT_START) /
        (STOP_SECONDS - ORBIT_START),
    );
    const orbit = ease(t);
    const close = ease(Math.min(1, t * 2.5));
    const mix = (from: number, to: number) => from + (to - from) * close;
    // In a turn, camera and target both circle the rider, at the same distance.
    const swing = SWING_ANGLE * ride.camSwing * (1 - close);
    const angle = ORBIT_ANGLE * orbit - swing;
    const away = mix(back, 3.6);
    const behind = -Math.cos(angle) * away, right = -Math.sin(angle) * away;
    const cameraP = ride.p + behind * cos - right * sin;
    // Stays out of the crowd.
    const road = level.nearestRoad(ride.x, ride.p);
    const reach = road.halfWidth + road.verge;
    const middle = road.xAt(cameraP);
    const free = ride.x + behind * sin + right * cos;
    camera.x = mix(
      free,
      Math.max(middle - reach, Math.min(middle + reach, free)),
    );
    camera.z = -cameraP;
    camera.y = Math.max(
      ride.camY +
        mix(
          2.7 - 0.5 * ride.camFast - dip - back * slope + CRASH_UP * crashed,
          1.5,
        ),
      level.groundAt(camera.x, cameraP) + mix(1.2, 0.7),
    );
    const look = mix(7, 0);
    const lookAngle = ride.camHeading - swing;
    camera.targetX = ride.x + Math.sin(lookAngle) * look;
    camera.targetY = ride.camY + mix(0.6, 1.15) + shake + look * slope;
    camera.targetZ = -(ride.p + Math.cos(lookAngle) * look);
    camera.roll = -ride.lean * 0.11 * ride.camFast * (1 - close);
    camera.fovY = mix(0.95 + 0.65 * ride.camFast + 0.12 * ride.impact, 0.95);
    // Turbo: a wider view and a rattle.
    const turbo = Math.min(1, ride.turbo);
    camera.fovY += 0.22 * turbo;
    camera.y += Math.sin(time * 53) * 0.035 * turbo;
    camera.roll += Math.sin(time * 41) * 0.012 * turbo;
    updateLogo(title, time);
    updateCheer(ride, time);
    return frame;
  };
}
