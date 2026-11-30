import {
  ALL_FEATURES,
  ARM,
  BODY_PARTS,
  CHEER,
  CRANK_LENGTH,
  DUST_COUNT,
  DUSTS,
  type Features,
  type FrameState,
  type Input,
  LEG,
  type Level,
  LEVELS,
  LOGO,
  type Patch,
  type Pose,
  type Road,
  type Runner,
  RUNNER_COUNT,
  STREAK_COUNT,
  TORSO,
} from "../src/contracts.ts";
import { createFramer } from "../src/game/frame.ts";
import { createFpsCounter } from "../src/game/fps.ts";
import { createLevel } from "../src/game/level.ts";
import {
  advance,
  CRASH_AT,
  CRASH_RESUME_SPEED,
  CRASH_SECONDS,
  CRASH_SHOULDER,
  CRASH_SPEED,
  CRASH_STAGE,
  CRASH_TOTAL,
  type Ride,
  riderTravel,
  skipToFinish,
  startRide,
  TURBO_SECONDS,
  winterGrip,
} from "../src/game/ride.ts";
import { placeRunner } from "../src/game/runners.ts";
import { type Mat4, model } from "../src/gpu/matrix.ts";
import { assert } from "./assert.ts";

const IDLE: Input = {
  hard: false,
  left: false,
  right: false,
  brake: false,
  jump: false,
};
const DT = 1 / 60;
// Every level follows the same rules.
const LEVEL_NUMBERS = LEVELS.map((_, i) => i + 1);
// Clean rides avoid everything, so routes compare without animals or mud.
const NO_FEATURES: Features = {
  animals: false,
  water: false,
  mud: false,
  fans: false,
  dogs: false,
};

const LEVEL_CACHE = new Map<string, Level>();

/** createLevel, built once per seed, features and number: tests never change it. */
function cachedLevel(
  seed: number,
  features = ALL_FEATURES,
  number = 1,
): Level {
  const key = `${seed} ${number} ${JSON.stringify(features)}`;
  let level = LEVEL_CACHE.get(key);
  if (!level) LEVEL_CACHE.set(key, level = createLevel(seed, features, number));
  return level;
}

/**
 * How the autopilot aims: at a point `near` meters plus `far` seconds of speed
 * ahead, steering when it is more than `slack` radians off.
 */
interface Line {
  readonly near: number;
  readonly far: number;
  readonly slack: number;
}
const LINE: Line = { near: 5, far: 0.35, slack: 0.07 };

/** Pedals hard and steers along the gravel, or along tracks where there are any. */
function autopilot(
  ride: Ride,
  level: Level,
  pick?: (tracks: Road[]) => Road,
  line = LINE,
): Input {
  const p = ride.p +
    (line.near + ride.speed * line.far) * Math.cos(ride.heading);
  const tracks = level.roads.filter((r) =>
    r.kind === "track" && p > r.from && p < r.to
  );
  const road = pick && tracks.length > 0 ? pick(tracks) : level.roads[0]!;
  const error = Math.atan2(road.xAt(p) - ride.x, p - ride.p) - ride.heading;
  return {
    ...IDLE,
    hard: true,
    left: error < -line.slack,
    right: error > line.slack,
  };
}

function finish(
  level: Level,
  pick?: (tracks: Road[]) => Road,
  line = LINE,
) {
  let ride = startRide(level);
  let air = 0, off = 0, onTrack = 0;
  for (let i = 0; i < 240 * 60 && !ride.finished; i++) {
    // Winter: eases off for the bends of the road it is on.
    const input = easeForBends(
      ride,
      level,
      level.nearestRoad(ride.x, ride.p),
      autopilot(ride, level, pick, line),
    );
    ride = advance(ride, input, level, DT);
    if (ride.gap > 0.3) air += DT;
    if (ride.offRoad) off += DT;
    if (level.nearestRoad(ride.x, ride.p).kind === "track") onTrack += DT;
  }
  return { ride, air, off, onTrack };
}

function run(ride: Ride, level: Level, input: Input, seconds: number): Ride {
  for (let t = 0; t < seconds; t += DT) ride = advance(ride, input, level, DT);
  return ride;
}

Deno.test("the same seed gives the same level, another seed a different one", () => {
  const a = createLevel(7), b = createLevel(7), c = createLevel(8);
  assert(JSON.stringify(a) === JSON.stringify(b));
  const x = (level: Level) => level.roads[0]!.xAt(1500);
  assert(x(a) === x(b) && x(a) !== x(c));
});

Deno.test("level 1 keeps its classic layout; later levels vary their rhythm", () => {
  // Where tracks leave the gravel, and how many leave together, e.g. "12121".
  const forks = (level: Level) => {
    const counts = new Map<number, number>();
    for (const track of level.roads.slice(1)) {
      const at = Math.round(track.from);
      counts.set(at, (counts.get(at) ?? 0) + 1);
    }
    return counts;
  };
  const classic = forks(cachedLevel(1));
  assert(
    [...classic.keys()].join() === "201,570,981,1390,1794,2246",
    "level 1 moved",
  );
  const rhythms = new Set<string>();
  for (const number of LEVEL_NUMBERS.slice(1)) {
    for (let seed = 0; seed < 20; seed++) {
      rhythms.add(
        [...forks(cachedLevel(seed, ALL_FEATURES, number)).values()].join(""),
      );
    }
  }
  assert(rhythms.size >= 8, `only ${rhythms.size} rhythms`);
});

Deno.test("roads stay forward, smooth and mostly downhill over many seeds", () => {
  for (const number of LEVEL_NUMBERS) {
    for (let seed = 0; seed < 100; seed++) {
      const level = cachedLevel(seed, ALL_FEATURES, number);
      const gravel = level.roads[0]!;
      const heightAt = (p: number) => level.groundAt(gravel.xAt(p), p);
      assert(
        heightAt(0) - heightAt(level.length) > 350,
        `Level ${number} seed ${seed} too flat`,
      );
      for (const road of level.roads) {
        const to = Math.min(road.to, level.length);
        for (let p = Math.max(road.from, 0); p < to; p += 2) {
          const heading = road.headingAt(p);
          assert(
            Math.abs(heading) < 1.15,
            `Level ${number} seed ${seed} turns back at ${p}`,
          );
          const bend = Math.abs(road.headingAt(p + 2) - heading) / 2 *
            Math.cos(heading);
          assert(
            bend < 0.06,
            `Level ${number} seed ${seed} ${road.kind} too sharp at ${p}: ${bend}`,
          );
        }
      }
    }
  }
});

Deno.test("every track leaves the gravel and joins it again, apart in between", () => {
  for (const number of LEVEL_NUMBERS) {
    for (let seed = 0; seed < 100; seed++) {
      const level = cachedLevel(seed, ALL_FEATURES, number);
      const gravel = level.roads[0]!;
      const tracks = level.roads.slice(1);
      assert(
        new Set(tracks.map((t) => t.from)).size >= 4,
        `Level ${number} seed ${seed}: forks`,
      );
      for (const track of tracks) {
        assert(track.from > 50 && track.to < level.length - 50);
        for (const p of [track.from, track.to]) {
          assert(
            Math.abs(track.xAt(p) - gravel.xAt(p)) < 1,
            `Level ${number} seed ${seed} at ${p}`,
          );
        }
        const length = track.to - track.from;
        const others = level.roads.filter((r) =>
          r !== track && r.from <= track.from && r.to >= track.to
        );
        for (
          let p = track.from + length * 0.3;
          p < track.to - length * 0.3;
          p += 2
        ) {
          for (const other of others) {
            const gap = Math.abs(track.xAt(p) - other.xAt(p));
            assert(
              gap > 8,
              `Level ${number} seed ${seed}: ${gap} m between roads at ${p}`,
            );
          }
        }
      }
    }
  }
});

Deno.test("nothing grows where a bike can ride, and forest walls line the tracks", () => {
  for (const number of LEVEL_NUMBERS) {
    for (let seed = 0; seed < 10; seed++) {
      const level = cachedLevel(seed, ALL_FEATURES, number);
      const trees = level.props.filter((prop) => prop.kind === "tree");
      const people = level.props.filter((prop) =>
        ["fan", "family", "flag", "fence"].includes(prop.kind)
      );
      assert(
        people.length > 100,
        `Level ${number} seed ${seed}: only ${people.length} people`,
      );
      for (const { x, p } of [...trees, ...people]) {
        const road = level.boundingRoad(x, p);
        const d = Math.abs(x - road.xAt(p)) * Math.cos(road.headingAt(p));
        assert(
          d > road.halfWidth + road.verge + 0.3,
          `Level ${number} seed ${seed}: blocked at ${p}`,
        );
      }
      for (const track of level.roads.slice(1)) {
        if (track.from < level.length * 0.35) continue;
        const length = track.to - track.from;
        const from = track.from + length * 0.35, to = track.to - length * 0.35;
        for (const side of [-1, 1]) {
          const wall = trees.filter(({ x, p }) => {
            const d = (x - track.xAt(p)) * side;
            return p > from && p < to && d > 0 && d < 9;
          });
          assert(
            wall.length > (to - from) * 0.9,
            `Level ${number} seed ${seed}: thin forest`,
          );
        }
      }
    }
  }
});

Deno.test("the ground has no cliffs where a bike can ride", () => {
  for (const number of LEVEL_NUMBERS) {
    for (let seed = 0; seed < 10; seed++) {
      const level = cachedLevel(seed, ALL_FEATURES, number);
      for (let p = 0; p < level.length; p += 3) {
        const center = level.roads[0]!.xAt(p);
        for (let x = center - 50; x < center + 50; x += 0.5) {
          const step = Math.abs(
            level.groundAt(x + 0.01, p) - level.groundAt(x, p),
          );
          assert(
            step < 0.02,
            `Level ${number} seed ${seed}: step of ${step} at ${x}, ${p}`,
          );
        }
      }
    }
  }
});

Deno.test("every choice of routes reaches the finish in about two minutes", () => {
  const choices = [
    undefined,
    (tracks: Road[]) => tracks[0]!,
    (tracks: Road[]) => tracks[tracks.length - 1]!,
  ];
  for (const number of LEVEL_NUMBERS) {
    for (let seed = 1; seed <= 20; seed++) {
      // The route itself; the autopilot cannot dodge animals or hold a turbo.
      const level = cachedLevel(seed, NO_FEATURES, number);
      for (const pick of choices) {
        const { ride, air, off, onTrack } = finish(level, pick);
        assert(
          ride.finished,
          `Level ${number} seed ${seed} stuck at ${ride.p}`,
        );
        assert(
          ride.time > 80 && ride.time < 160,
          `Level ${number} seed ${seed}: ${ride.time} s`,
        );
        assert(
          ride.landings >= 5,
          `Level ${number} seed ${seed}: ${ride.landings} landings`,
        );
        assert(air > 2, `Level ${number} seed ${seed}: ${air} s of air`);
        assert(off < 12, `Level ${number} seed ${seed}: ${off} s off the road`);
        assert(
          !pick || onTrack > 25,
          `Level ${number} seed ${seed}: ${onTrack} s on tracks`,
        );
      }
    }
  }
});

Deno.test("tracks are faster than gravel when ridden cleanly", () => {
  for (const number of LEVEL_NUMBERS) {
    let saved = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const level = {
        ...cachedLevel(seed, NO_FEATURES, number),
        obstacles: [],
      };
      const gravel = finish(level).ride.time;
      const track = finish(level, (tracks) => tracks[0]!).ride.time;
      saved += gravel - track;
    }
    assert(saved / 10 > 4, `Level ${number}: only ${saved / 10} s faster`);
  }
});

// Lines that together ride almost every route without touching its edge.
const CLEAN_LINES: readonly Line[] = [
  { near: 6, far: 0.3, slack: 0.03 },
  { near: 8, far: 0.25, slack: 0.03 },
  { near: 5, far: 0.35, slack: 0.03 },
  { near: 4, far: 0.4, slack: 0.03 },
];

/**
 * Where no line stays on the road: tries each key for a moment followed by the
 * autopilot, and presses the one that keeps furthest inside the road's edge.
 */
function carefulPilot(ride: Ride, level: Level, road: Road): Input {
  const gravel = level.roads[0]!;
  const line = CLEAN_LINES[0]!;
  const pick = () => road;
  const follow = (r: Ride) =>
    easeForBends(
      r,
      level,
      road,
      autopilot(r, level, road === gravel ? undefined : pick, line),
    );
  const hard = { ...IDLE, hard: true };
  const keys = [hard, { ...hard, left: true }, { ...hard, right: true }];
  let best = follow(ride), lowest = Infinity;
  for (const first of [best, ...keys]) {
    let r = ride, risk = 0;
    for (let i = 0; i < 75; i++) { // 1/4 s of the key, then 1 s of autopilot
      r = advance(r, i < 15 ? first : follow(r), level, DT);
      const on = r.p > road.from && r.p < road.to ? road : gravel;
      const side = Math.abs(r.x - on.xAt(r.p)) * Math.cos(on.headingAt(r.p));
      risk += Math.max(0, side - on.halfWidth + 0.3) ** 2 +
        (r.offRoad ? 10 : 0);
    }
    if (risk < lowest) [best, lowest] = [first, risk];
  }
  return best;
}

/** The share of the winter grip the pilot counts on, as a margin. */
const WINTER_HOLD = 0.7;
const EASE_BRAKE = 8; // m/s² the winter pilot counts on to slow for a bend
const BEND_STEP = 2; // m between the bends the winter pilot looks at

/**
 * In winter, the most speed at which the bike can still hold every bend of
 * `road` within the next stretch, and slow down for those further ahead.
 */
function bendSpeed(ride: Ride, level: Level, road: Road): number {
  const gravel = level.roads[0]!;
  const last = (ride.p + 20 + ride.speed * 2.5) / BEND_STEP;
  let most = Infinity; // squared
  for (let k = Math.ceil(ride.p / BEND_STEP); k <= last; k++) {
    const p = k * BEND_STEP;
    const on = p > road.from && p < road.to ? road : gravel;
    most = Math.min(most, holdSquared(on, k) + 2 * EASE_BRAKE * (p - ride.p));
  }
  return Math.sqrt(most);
}

/** Squared hold speeds of each road at p = k · BEND_STEP, worked out once. */
const HOLDS = new WeakMap<Road, Map<number, number>>();

function holdSquared(road: Road, k: number): number {
  let holds = HOLDS.get(road);
  if (!holds) HOLDS.set(road, holds = new Map());
  let hold = holds.get(k);
  if (hold === undefined) {
    const p = k * BEND_STEP;
    const bend = Math.abs(road.headingAt(p + 1) - road.headingAt(p - 1)) / 2 *
      Math.cos(road.headingAt(p));
    hold = bend > 1e-6 ? holdSpeed(bend, road.kind === "track") ** 2 : Infinity;
    holds.set(k, hold);
  }
  return hold;
}

/**
 * The most speed that holds a bend of `bend` radians per meter: the largest v
 * with bend · v² ≤ WINTER_HOLD · winterGrip(v, track), found by bisection. The
 * left side grows with v and the right one falls, so there is one crossing.
 */
function holdSpeed(bend: number, track: boolean): number {
  let lo = 0, hi = 100;
  for (let i = 0; i < 40; i++) {
    const v = (lo + hi) / 2;
    if (bend * v * v <= WINTER_HOLD * winterGrip(v, track)) lo = v;
    else hi = v;
  }
  return lo;
}

/** Summer: pedals hard always. Winter: eases off, and brakes, before bends. */
function easeForBends(
  ride: Ride,
  level: Level,
  road: Road,
  input: Input,
): Input {
  if (level.theme !== "winter") return input;
  // Already sliding, as after landing from a crest in a bend: slow down. Not
  // on a track, where braking while steering starts a brake skid.
  const onTrack = level.nearestRoad(ride.x, ride.p).kind === "track";
  if (
    !onTrack && Math.abs(ride.heading - ride.course) > 0.2 && ride.speed > 12
  ) {
    return { ...input, hard: false, brake: true };
  }
  const most = bendSpeed(ride, level, road);
  if (ride.speed <= most) return input;
  return { ...input, hard: false, brake: ride.speed > most + 1.5 };
}

/**
 * Rides one road from `start` through its fork. In summer it pedals hard and
 * never brakes; in winter it may ease off before bends. Returns the seconds from p = from to p = to, and why the ride was
 * not flawless, if it was not.
 */
function crossFork(
  start: Ride,
  level: Level,
  road: Road,
  fork: { from: number; to: number },
  pilot: (ride: Ride) => Input,
): { seconds: number; flaw?: string } {
  let ride = start, enter = NaN;
  while (ride.time - start.time < 40) {
    const input = pilot(ride);
    if ((input.brake || !input.hard) && level.theme !== "winter") {
      return { seconds: NaN, flaw: "eased" };
    }
    const last = ride;
    ride = advance(ride, input, level, DT);
    const at = (p: number) =>
      last.time + (ride.time - last.time) * (p - last.p) / (ride.p - last.p);
    if (last.p < fork.from && ride.p >= fork.from) enter = at(fork.from);
    if (ride.p < fork.from) continue;
    const t = (ride.p - fork.from) / (fork.to - fork.from);
    if (ride.offRoad) {
      return {
        seconds: NaN,
        flaw: `off road at p ${ride.p.toFixed(0)}, t ${t.toFixed(2)}`,
      };
    }
    if (ride.hits > start.hits) return { seconds: NaN, flaw: "hit a rock" };
    if (ride.crashes > start.crashes) return { seconds: NaN, flaw: "crashed" };
    if (t > 0.3 && t < 0.7 && level.nearestRoad(ride.x, ride.p) !== road) {
      return {
        seconds: NaN,
        flaw: `lost the road at p ${ride.p.toFixed(0)}, t ${t.toFixed(2)}`,
      };
    }
    if (ride.p >= fork.to) return { seconds: at(fork.to) - enter };
  }
  return { seconds: NaN, flaw: "too slow" };
}

/** The fastest flawless ride of the autopilot through one fork. */
function flawless(
  start: Ride,
  level: Level,
  road: Road,
  fork: { from: number; to: number },
) {
  const gravel = level.roads[0]!;
  const pick = () => road;
  let seconds = Infinity, flaw = "";
  for (const line of CLEAN_LINES) {
    const ride = crossFork(
      start,
      level,
      road,
      fork,
      (r) =>
        easeForBends(
          r,
          level,
          road,
          autopilot(r, level, road === gravel ? undefined : pick, line),
        ),
    );
    if (ride.flaw) flaw = ride.flaw;
    else seconds = Math.min(seconds, ride.seconds);
  }
  if (seconds === Infinity) {
    const ride = crossFork(
      start,
      level,
      road,
      fork,
      (r) => easeForBends(r, level, road, carefulPilot(r, level, road)),
    );
    if (ride.flaw) flaw = ride.flaw;
    else seconds = ride.seconds;
  }
  return { seconds, flaw };
}

/** Seconds a flawless winter track must beat the gravel beside it by. */
const WINTER_LEAD = 0.5;

/**
 * Riding every fork is slow, so a sample of seeds: the first twelve, and ones
 * that have been tight (winter 28, 40, 56) or need the careful pilot.
 */
const FORK_SEEDS = [
  1,
  2,
  3,
  4,
  5,
  6,
  7,
  8,
  9,
  10,
  11,
  12,
  14,
  17,
  28,
  40,
  56,
  57,
];

// Flawless: never hits a rock and never leaves the road. In summer it pedals
// hard and never brakes; in winter it eases off before bends, as the grip
// demands. Every route of a fork starts from the same state, 30 m before it, and
// is timed from p = from to p = to.
Deno.test("a flawless ride through every track beats one on the gravel beside it", () => {
  const failures: string[] = [];
  for (const number of LEVEL_NUMBERS) {
    for (const seed of FORK_SEEDS) {
      // Without rocks, which a flawless rider never hits.
      const level: Level = {
        ...cachedLevel(seed, NO_FEATURES, number),
        obstacles: [],
      };
      const gravel = level.roads[0]!;
      const tracks = level.roads.slice(1);
      let ride = startRide(level);
      for (const from of new Set(tracks.map((t) => t.from))) {
        // Both rides leave from the same state, before the fork.
        while (ride.p < from - 30) {
          const gravelInput = autopilot(ride, level, undefined, CLEAN_LINES[0]);
          ride = advance(
            ride,
            easeForBends(ride, level, gravel, gravelInput),
            level,
            DT,
          );
        }
        const forkOf = tracks.find((t) => t.from === from)!;
        const onGravel = flawless(ride, level, gravel, forkOf);
        for (const track of tracks.filter((t) => t.from === from)) {
          const onTrack = flawless(ride, level, track, track);
          const where = `Level ${number} seed ${seed}, fork p ${
            from.toFixed(0)
          }..${track.to.toFixed(0)}, slot ${track.slot}`;
          for (
            const [name, r] of [["Gravel", onGravel], [
              "Track",
              onTrack,
            ]] as const
          ) {
            if (r.seconds === Infinity) {
              failures.push(
                `${where}: ${name} never ridden flawlessly (${r.flaw})`,
              );
            }
          }
          const both = Number.isFinite(onTrack.seconds + onGravel.seconds);
          // Winter tracks are packed snow, clearly faster than the gravel.
          const lead = level.theme === "winter" ? WINTER_LEAD : 0;
          if (both && !(onTrack.seconds + lead < onGravel.seconds)) {
            failures.push(
              `${where}: track ${onTrack.seconds.toFixed(2)} s, gravel ${
                onGravel.seconds.toFixed(2)
              } s`,
            );
          }
        }
      }
    }
  }
  assert(failures.length === 0, failures.join("\n"));
});

Deno.test("pedaling beats rolling, which beats braking", () => {
  const level = cachedLevel(1);
  const moving = run(startRide(level), level, { ...IDLE, hard: true }, 2);
  const hard = run(moving, level, { ...IDLE, hard: true }, 2);
  const roll = run(moving, level, IDLE, 2);
  const brake = run(moving, level, { ...IDLE, brake: true }, 2);
  assert(hard.speed > roll.speed && roll.speed > brake.speed);
  assert(roll.crank === moving.crank);
});

Deno.test("nothing happens before the first pedal stroke", () => {
  const level = cachedLevel(1);
  const ride = run(startRide(level), level, IDLE, 1);
  assert(ride.time === 0 && ride.p === 0);
});

Deno.test("steering follows the keys", () => {
  const level = cachedLevel(1);
  const moving = run(startRide(level), level, { ...IDLE, hard: true }, 1);
  assert(run(moving, level, { ...IDLE, right: true }, 0.5).x > moving.x);
  assert(run(moving, level, { ...IDLE, left: true }, 0.5).x < moving.x);
});

Deno.test("full steering turns much less at high speed than at low speed", () => {
  const level = cachedLevel(1);
  const rate = (speed: number) => {
    const start: Ride = { ...startRide(level), started: true, speed, steer: 1 };
    const after = advance(start, { ...IDLE, right: true }, level, DT);
    return (after.heading - start.heading) / DT;
  };
  assert(rate(6) > 2.3, `Slow: ${rate(6)}`);
  assert(rate(15) < rate(6) * 0.75, `Medium: ${rate(15)}`);
  assert(rate(26) < rate(6) * 0.45, `Fast: ${rate(26)}`);
});

Deno.test("letting go straightens up gently, and counter-steering is faster", () => {
  const level = cachedLevel(1);
  const start = run(startRide(level), level, { ...IDLE, hard: true }, 1);
  const leaning = run(start, level, { ...IDLE, hard: true, right: true }, 0.5);
  assert(leaning.lean > 0.9, `Lean ${leaning.lean}`);
  const timeTo = (input: Input) => {
    let ride = leaning;
    let time = 0;
    for (; ride.lean > 0.1 && time < 3; time += DT) {
      ride = advance(ride, input, level, DT);
    }
    return time;
  };
  const released = timeTo({ ...IDLE, hard: true });
  const countered = timeTo({ ...IDLE, hard: true, left: true });
  assert(released > 0.7 && released < 1.2, `Released: ${released} s`);
  assert(countered < released / 3, `Countered: ${countered} s`);
});

Deno.test("the rider crouches with speed, and hands and feet stay attached", () => {
  const level = cachedLevel(1);
  const frameOf = createFramer(level);
  const first = 6; // the body follows the bike's parts
  const part = (frame: FrameState, name: (typeof BODY_PARTS)[number]) =>
    frame.poses[first + BODY_PARTS.indexOf(name)]!;
  /** A point on a part, in the world. */
  const at = (pose: Pose, y: number, x = 0): number[] => {
    const m: Mat4 = new Float32Array(16);
    model(m, pose);
    return [0, 1, 2].map((i) => m[i]! * x + m[4 + i]! * y + m[12 + i]!);
  };
  const near = (actual: number[], expected: number[], what: string) => {
    const gap = Math.hypot(...actual.map((v, i) => v - expected[i]!));
    assert(gap < 0.06, `${what} is ${gap} m off`);
  };
  let ride = startRide(level);
  const slow =
    part(frameOf(run(ride, level, { ...IDLE, hard: true }, 0.4), 0), "torso")
      .spin;
  let fastest = 0;
  for (let i = 0; i < 40 * 60; i++) {
    ride = advance(ride, autopilot(ride, level), level, DT);
    const frame = frameOf(ride, 0);
    assert(frame.poses.every((p) => Number.isFinite(p.spin + p.offsetY)));
    fastest = Math.min(fastest, part(frame, "torso").spin);
    if (ride.impact > 0.1) continue; // the body may give way in a crash landing
    const bike = frame.poses[2]!, crank = frame.poses[3]!;
    const onBike = (x: number, y: number, z: number) =>
      at({ ...bike, offsetY: 0, offsetZ: z }, y, x);
    for (const [side, name] of [[1, "Right"], [-1, "Left"]] as const) {
      const torso = part(frame, "torso");
      const upper = part(frame, `upperArm${name}`);
      const fore = part(frame, `forearm${name}`);
      const thigh = part(frame, `thigh${name}`);
      const shin = part(frame, `shin${name}`);
      near(at(upper, 0), at(torso, TORSO, side * 0.19), "Shoulder");
      near(at(upper, -ARM), at(fore, 0), "Elbow");
      near(at(fore, -ARM), onBike(side * 0.23, 1.07, -0.42), "Hand");
      near(at(thigh, 0), at(torso, 0, side * 0.1), "Hip");
      near(at(thigh, -LEG), at(shin, 0), "Knee");
      const pedal = at(crank, side * CRANK_LENGTH, side * 0.16);
      const foot = at(shin, -LEG);
      const gap = Math.hypot(...foot.map((v, i) => v - pedal[i]!));
      assert(gap < 0.13, `Foot is ${gap} m off`); // the ankle is 7 cm up
    }
    assert(part(frame, "shinRight").offsetZ < 0, "Knees point forward");
  }
  assert(fastest < slow - 0.3, `Torso ${slow} to ${fastest}`);
});

Deno.test("the camera moves to the side of the turn, gently, and back behind", () => {
  const level = cachedLevel(1);
  const frameOf = createFramer(level);
  const start = run(startRide(level), level, { ...IDLE, hard: true }, 3);
  /** Sideways from behind the rider; negative is left. */
  const side = (ride: Ride) => {
    const { camera } = frameOf(ride, 0);
    const dx = camera.x - ride.x, dp = -camera.z - ride.p;
    return dx * Math.cos(ride.camHeading) - dp * Math.sin(ride.camHeading);
  };
  for (const [input, sign] of [["left", -1], ["right", 1]] as const) {
    let ride = start;
    let last = side(ride);
    for (let i = 0; i < 4 * 60; i++) {
      const turning = i < 40;
      ride = advance(
        ride,
        { ...IDLE, hard: true, [input]: turning },
        level,
        DT,
      );
      const now = side(ride);
      assert(Math.abs(now - last) < 0.08, `Camera jumps ${now - last} m`);
      last = now;
      if (i === 39) {
        assert(now * sign > 0.9 && now * sign < 1.5, `Swing ${now}`);
      }
    }
    assert(Math.abs(last) < 0.1, `Still ${last} m aside`);
  }
});

Deno.test("long turns swing the camera fully, many times per run", () => {
  for (let seed = 1; seed <= 5; seed++) {
    const level = { ...cachedLevel(seed, NO_FEATURES), obstacles: [] };
    let ride = startRide(level);
    let swings = 0;
    let armed = true;
    while (!ride.finished && ride.time < 200) {
      ride = advance(ride, autopilot(ride, level), level, DT);
      const swing = Math.abs(ride.camSwing);
      if (armed && swing > 0.9) {
        swings++;
        armed = false;
      }
      if (swing < 0.4) armed = true;
    }
    assert(swings >= 10, `Seed ${seed}: ${swings} full swings`);
  }
});

Deno.test("after the finish the camera circles smoothly from left to right", () => {
  const level = cachedLevel(1);
  const frameOf = createFramer(level);
  let ride = startRide(level);
  while (!ride.finished) {
    ride = advance(ride, autopilot(ride, level), level, DT);
  }
  frameOf(ride, 0);
  let last: number[] | undefined;
  let leftmost = 0, side = 0;
  let stopped = 0, settled = 0; // frames
  for (let i = 0; i < 10 * 60; i++) {
    ride = advance(ride, IDLE, level, DT);
    if (ride.speed > 0.05) stopped = i;
    const { camera } = frameOf(ride, 0);
    const dx = camera.x - ride.x, dp = -camera.z - ride.p;
    side = dx * Math.cos(ride.camHeading) - dp * Math.sin(ride.camHeading);
    if (i < 4 * 60) leftmost = Math.min(leftmost, side);
    const at = [dx, camera.y - ride.y, dp];
    if (last) {
      const move = Math.hypot(...at.map((v, axis) => v - last![axis]!));
      assert(move < 0.16, `Camera jumps ${move} m at ${i}`);
      if (move > 0.0005) settled = i;
    }
    last = at;
  }
  assert(
    Math.abs(stopped - settled) < 20,
    `Stop ${stopped}, camera ${settled}`,
  );
  assert(ride.speed === 0 && leftmost < -2.5 && side > 2.5);
});

Deno.test("at the stop the left foot is on the ground and the face to the camera", () => {
  const level = cachedLevel(1);
  const frameOf = createFramer(level);
  let ride = startRide(level);
  while (!ride.finished) {
    ride = advance(ride, autopilot(ride, level), level, DT);
  }
  ride = run(ride, level, IDLE, 9);
  const { poses, camera } = frameOf(ride, 0);
  const point = (
    name: (typeof BODY_PARTS)[number],
    x: number,
    y: number,
    z: number,
  ) => {
    const m: Mat4 = new Float32Array(16);
    model(m, poses[6 + BODY_PARTS.indexOf(name)]!);
    return [0, 1, 2].map((i) =>
      m[i]! * x + m[4 + i]! * y + m[8 + i]! * z + m[12 + i]!
    );
  };
  const foot = point("shinLeft", 0, -LEG, 0);
  const height = foot[1]! - level.groundAt(foot[0]!, -foot[2]!);
  assert(height > 0 && height < 0.14, `Ankle ${height} m above the ground`);
  const head = point("head", 0, 0.1, 0);
  const nose = point("head", 0, 0.1, -1);
  const look = Math.atan2(nose[0]! - head[0]!, nose[2]! - head[2]!);
  const wanted = Math.atan2(camera.x - head[0]!, camera.z - head[2]!);
  const off = Math.abs(
    Math.atan2(Math.sin(look - wanted), Math.cos(look - wanted)),
  );
  assert(off < 0.2, `Looks ${off} rad past the camera`);
});

Deno.test("holding jump jumps once and lands again", () => {
  const level = cachedLevel(1);
  let ride = run(startRide(level), level, { ...IDLE, hard: true }, 0.5);
  const input = { ...IDLE, jump: true };
  let peak = 0;
  for (let i = 0; i < 60; i++) {
    ride = advance(ride, input, level, DT);
    peak = Math.max(peak, ride.gap);
  }
  assert(peak > 0.6 && peak < 2, `Peak ${peak}`);
  assert(ride.gap < 0.15, `Still at ${ride.gap}`);
  assert(ride.jumps === 1 && ride.landings === 1);
});

Deno.test("a rock costs speed, and a jump clears it", () => {
  const level = cachedLevel(1);
  const rock = level.obstacles[0]!;
  const p = rock.p - 3;
  const before: Ride = {
    ...startRide(level),
    started: true,
    x: rock.x,
    p,
    y: level.groundAt(rock.x, p),
    speed: 15,
    heading: 0,
    course: 0,
  };
  assert(run(before, level, IDLE, 0.4).hits === 1);
  assert(run(before, level, { ...IDLE, jump: true }, 0.4).hits === 0);
});

Deno.test("fps counter reports 60 at 60 Hz", () => {
  const fps = createFpsCounter();
  let value: number | undefined;
  for (let i = 0; i <= 60 && value === undefined; i++) {
    value = fps(i * 1000 / 60);
  }
  assert(value === 60, `Got ${value}`);
});

Deno.test("features add content without changing the rest of the level", () => {
  const all = cachedLevel(3, ALL_FEATURES), none = cachedLevel(3, NO_FEATURES);
  assert(none.patches.length === 0 && none.runners.length === 0);
  const kinds = new Set(all.runners.map((r) => r.kind));
  for (
    const kind of ["rabbit", "owl", "bear", "moose", "fan", "dog"] as const
  ) {
    assert(kinds.has(kind), `No ${kind}`);
  }
  assert(all.patches.some((p) => p.kind === "water"));
  assert(all.patches.some((p) => p.kind === "mud"));
  assert(JSON.stringify(all.props) === JSON.stringify(none.props));
  assert(all.roads[0]!.xAt(1500) === none.roads[0]!.xAt(1500));
  const onlyFans = cachedLevel(3, { ...NO_FEATURES, fans: true });
  assert(onlyFans.runners.every((r) => r.kind === "fan"));
  assert(
    JSON.stringify(onlyFans.runners) ===
      JSON.stringify(all.runners.filter((r) => r.kind === "fan")),
  );
});

Deno.test("water and mud always leave room to pass", () => {
  for (const number of LEVEL_NUMBERS) {
    for (let seed = 1; seed <= 30; seed++) {
      const level = cachedLevel(seed, ALL_FEATURES, number);
      const half = level.roads[0]!.halfWidth;
      for (const patch of level.patches) {
        const left = patch.lateral - patch.halfWidth + half;
        const right = half - (patch.lateral + patch.halfWidth);
        assert(
          Math.max(left, right) > 1.8,
          `Level ${number} seed ${seed}: blocked at ${patch.p}`,
        );
      }
    }
  }
});

/**
 * A level with nothing but one patch or runner where the rider will be,
 * pedaling hard along the gravel with the autopilot, which stays on the road.
 */
function trap(add: Patch["kind"] | Runner["kind"]): Level {
  const plain = { ...cachedLevel(1, NO_FEATURES), obstacles: [] };
  let passed = startRide(plain);
  for (let t = 0; t < 6; t += DT) {
    passed = advance(passed, autopilot(passed, plain), plain, DT);
  }
  const gravel = plain.roads[0]!;
  const p = passed.p - 20;
  // Where the rider crosses p, measured on a clean run.
  let ride = startRide(plain);
  while (ride.p < p) ride = advance(ride, autopilot(ride, plain), plain, DT);
  if (
    add === "water" || add === "mud" || add === "snow" || add === "ice" ||
    add === "leaves"
  ) {
    const lateral = (ride.x - gravel.xAt(p)) * Math.cos(gravel.headingAt(p));
    return {
      ...plain,
      patches: [{ kind: add, p, lateral, halfLength: 6, halfWidth: 1.5 }],
    };
  }
  return {
    ...plain,
    runners: [{
      kind: add,
      p,
      from: ride.x - 5,
      to: ride.x + 5,
      back: false,
      circle: 0,
      height: add === "owl" ? 1.3 : 0,
      radius: 0.9,
      start: p - 15,
      span: 30,
      variant: 0.5,
    }],
  };
}

Deno.test("mud slows the bike and water only splashes", () => {
  const speedAfter = (level: Level) => {
    let ride = startRide(level), wet = false, muddy = false;
    for (let t = 0; t < 6; t += DT) {
      ride = advance(ride, autopilot(ride, level), level, DT);
      wet ||= ride.water;
      muddy ||= ride.mud;
    }
    return { speed: ride.speed, wet, muddy };
  };
  const plain = speedAfter({ ...cachedLevel(1, NO_FEATURES), obstacles: [] });
  const water = speedAfter(trap("water"));
  const mud = speedAfter(trap("mud"));
  assert(water.wet && mud.muddy && !plain.wet && !plain.muddy);
  assert(Math.abs(water.speed - plain.speed) < 0.01, "Water slowed the bike");
  assert(mud.speed < plain.speed * 0.9, "Mud did not slow the bike");
});

Deno.test("a runner hit once slows the bike, then gets out of the way", () => {
  for (const kind of ["bear", "fan"] as const) {
    const level = trap(kind);
    const plain = { ...level, runners: [] };
    let ride = startRide(level), clean = startRide(plain);
    for (let t = 0; t < 6; t += DT) {
      ride = advance(ride, autopilot(ride, level), level, DT);
      clean = advance(clean, autopilot(clean, plain), plain, DT);
    }
    assert(
      ride.struck.length === 1,
      `${kind}: hit ${ride.struck.length} times`,
    );
    if (kind === "fan") {
      assert(ride.speed > clean.speed + 1, "The BlueCow gave no turbo");
      assert(ride.turbo > 0 && ride.turbo < TURBO_SECONDS);
    } else assert(ride.speed < clean.speed - 1, `${kind}: not slowed`);
    const runner = level.runners[0]!;
    const struck = ride.struck[0]!;
    const out = { x: 0, y: 0, p: 0, heading: 0, tumble: 0 };
    const at = (time: number) => ({
      ...placeRunner(out, level, runner, ride.p, struck, time),
    });
    const now = at(struck.time), later = at(struck.time + 0.8);
    const moved = Math.hypot(later.x - now.x, later.p - now.p, later.y - now.y);
    assert(moved > 4, `${kind}: stayed in the way`);
    if (kind === "fan") assert(later.y > now.y + 3, "The fan did not fly");
  }
});

Deno.test("riding beside a runner never hits it", () => {
  const level = trap("moose");
  const runner = level.runners[0]!;
  const dodge = { ...runner, from: runner.from - 4, to: runner.to - 4 };
  const beside = { ...level, runners: [dodge] };
  let ride = startRide(beside);
  for (let t = 0; t < 6; t += DT) {
    ride = advance(ride, autopilot(ride, beside), beside, DT);
  }
  assert(ride.struck.length === 0);
});

Deno.test("some animals change their minds and turn back", () => {
  let turning = 0, animals = 0;
  for (let seed = 1; seed <= 10; seed++) {
    for (const runner of cachedLevel(seed).runners) {
      if (runner.kind === "fan") continue;
      animals++;
      if (!runner.back) continue;
      turning++;
      const out = { x: 0, y: 0, p: 0, heading: 0, tumble: 0 };
      const at = (t: number) => {
        const riderP = runner.start + t * runner.span;
        return {
          ...placeRunner(out, cachedLevel(seed), runner, riderP, undefined, 0),
        };
      };
      const start = at(0), turn = at(0.5), end = at(1);
      assert(Math.abs(end.x - start.x) < 1e-6, "Did not go back");
      assert(Math.abs(turn.x - start.x) > 3, "Never came out");
      assert(Math.sign(at(0.25).heading) !== Math.sign(at(0.75).heading));
    }
  }
  assert(turning > animals * 0.2 && turning < animals * 0.5);
});

Deno.test("BlueCow raises the top speed for ten seconds", () => {
  const level = { ...cachedLevel(1, NO_FEATURES), obstacles: [] };
  const ride = (from: Ride, seconds: number) => {
    for (let t = 0; t < seconds; t += DT) {
      from = advance(from, autopilot(from, level), level, DT);
    }
    return from;
  };
  const going = ride(startRide(level), 8);
  const plain = ride(going, 4);
  const boosted = ride({ ...going, turbo: TURBO_SECONDS }, 4);
  assert(!plain.offRoad && !boosted.offRoad);
  assert(boosted.speed > plain.speed * 1.15, "No higher top speed");
  assert(Math.abs(boosted.turbo - (TURBO_SECONDS - 4)) < 0.05);
  assert(ride(boosted, 7).turbo === 0, "The turbo never ran out");
});

Deno.test("hitting an animal, a rock or mud spills the BlueCow", () => {
  const bear = trap("bear");
  const rock: Level = {
    ...bear,
    runners: [],
    obstacles: [{
      x: bear.runners[0]!.from + 5,
      p: bear.runners[0]!.p,
      radius: 0.4,
    }],
  };
  for (const level of [bear, rock, trap("mud")]) {
    let ride = startRide(level), spilled = false;
    for (let t = 0; t < 6; t += DT) {
      // Topped up until the first spill, so that only a hit can empty it.
      spilled ||= ride.hits + ride.struck.length > 0 || ride.mud;
      const before = spilled ? ride : { ...ride, turbo: TURBO_SECONDS };
      ride = advance(before, autopilot(before, level), level, DT);
    }
    assert(spilled, "Nothing was hit");
    assert(ride.turbo === 0, "The turbo survived");
  }
});

// Runners, the logo and the finish cheer come after the speed lines.
const AFTER_STREAKS = RUNNER_COUNT + LOGO.length + CHEER.length;

Deno.test("turbo speed lines burst for a couple of seconds only", () => {
  const level = { ...cachedLevel(1, NO_FEATURES), obstacles: [] };
  const framer = createFramer(level);
  const extra = (frame: FrameState) =>
    // The second half of the speed lines, just before the runners.
    frame.poses.slice(
      -AFTER_STREAKS - STREAK_COUNT / 2,
      -AFTER_STREAKS,
    )
      .filter((pose) => pose.scale > 0).length;
  let ride = run(startRide(level), level, { ...IDLE, hard: true }, 6);
  ride = { ...ride, turbo: TURBO_SECONDS };
  let early = 0, late = 0;
  for (let t = 0; t < 4; t += DT) {
    ride = advance(ride, autopilot(ride, level), level, DT);
    const shown = extra(framer(ride, t));
    if (t > 0.5 && t < 1.5) early = Math.max(early, shown);
    if (t > 3.5) late = Math.max(late, shown);
  }
  assert(ride.turbo > 5, "The turbo itself should still be on");
  assert(early > 10 && late === 0, `${early} lines early, ${late} late`);
});

Deno.test("loose dogs run circles on the road and run home when hit", () => {
  const level = cachedLevel(1, { ...NO_FEATURES, dogs: true });
  const dogs = level.runners;
  assert(dogs.length >= 4 && dogs.every((d) => d.kind === "dog"));
  const sizes = [1, 2, 3, 4, 5].flatMap((seed) =>
    cachedLevel(seed, { ...NO_FEATURES, dogs: true }).runners.map((d) =>
      d.radius
    )
  );
  assert(Math.max(...sizes) - Math.min(...sizes) > 0.1, "All one size");
  const gravel = level.roads[0]!;
  const out = { x: 0, y: 0, p: 0, heading: 0, tumble: 0 };
  for (const dog of dogs) {
    const riderP = dog.start + dog.span; // fully out
    let onRoad = false;
    for (let time = 0; time < 6; time += 0.1) {
      placeRunner(out, level, dog, riderP, undefined, time);
      const fromCenter = Math.hypot(out.x - dog.to, out.p - dog.p);
      assert(Math.abs(fromCenter - dog.circle) < 1e-6, "Off its circle");
      const lateral = (out.x - gravel.xAt(out.p)) *
        Math.cos(gravel.headingAt(out.p));
      onRoad ||= Math.abs(lateral) < gravel.halfWidth;
    }
    assert(onRoad, "Never on the road");
    // Home again soon after a hit.
    const struck = { index: 0, time: 3, p: riderP, speed: 20, course: 0 };
    placeRunner(out, level, dog, riderP, struck, 3 + 4);
    assert(Math.hypot(out.x - dog.from, out.p - dog.p) < 1e-6, "Not home");
  }
});

Deno.test("a dog leaves room to pass: it is never everywhere at once", () => {
  const level = cachedLevel(1, { ...NO_FEATURES, dogs: true });
  const gravel = level.roads[0]!;
  const out = { x: 0, y: 0, p: 0, heading: 0, tumble: 0 };
  for (const dog of level.runners) {
    // Across the road at the dog's p, some lane is clear at every moment.
    for (let time = 0; time < 4; time += 0.25) {
      placeRunner(out, level, dog, dog.start + dog.span, undefined, time);
      const lateral = (out.x - gravel.xAt(out.p)) *
        Math.cos(gravel.headingAt(out.p));
      const clear = Math.max(
        lateral - dog.radius + gravel.halfWidth,
        gravel.halfWidth - lateral - dog.radius,
      );
      assert(clear > 2, "No room to pass");
    }
  }
});

Deno.test("hitting a loose dog slows the bike and sends it home", () => {
  const level = trap("dog");
  const runner = level.runners[0]!;
  // A tight circle right where the rider passes, out well before.
  const dog = {
    ...runner,
    to: (runner.from + runner.to) / 2,
    circle: 0.3,
    start: runner.p - 60,
    span: 10,
  };
  const withDog = { ...level, runners: [dog] };
  const plain = { ...level, runners: [] };
  let ride = startRide(withDog), clean = startRide(plain);
  for (let t = 0; t < 6; t += DT) {
    ride = advance(ride, autopilot(ride, withDog), withDog, DT);
    clean = advance(clean, autopilot(clean, plain), plain, DT);
  }
  assert(ride.struck.length === 1, "The dog was not hit");
  assert(ride.speed < clean.speed - 1, "Not slowed");
  const out = { x: 0, y: 0, p: 0, heading: 0, tumble: 0 };
  placeRunner(out, withDog, dog, ride.p, ride.struck[0], ride.time);
  assert(Math.hypot(out.x - dog.from, out.p - dog.p) < 1e-6, "Not home");
});

Deno.test("rabbits hop, owls swoop and fans face the rider", () => {
  const level = cachedLevel(1);
  const out = { x: 0, y: 0, p: 0, heading: 0, tumble: 0 };
  const heights = (runner: Runner) => {
    const list: number[] = [];
    for (let t = 0; t <= 1; t += 0.01) {
      placeRunner(
        out,
        level,
        runner,
        runner.start + t * runner.span,
        undefined,
        0,
      );
      list.push(out.y - level.groundAt(out.x, out.p) - runner.height);
    }
    return list;
  };
  const rabbit = level.runners.find((r) => r.kind === "rabbit")!;
  const hop = heights(rabbit);
  assert(Math.max(...hop) > 0.3, "No hops");
  assert(hop.filter((h) => h < 0.01).length > 10, "Never lands");
  const owl = level.runners.find((r) => r.kind === "owl" && !r.back)!;
  const swoop = heights(owl);
  assert(swoop[0]! > 6 && swoop.at(-1)! > 6, "Not from the treetops");
  assert(Math.min(...swoop) < 0.5, "Never comes down");
  const fan = level.runners.find((r) => r.kind === "fan")!;
  placeRunner(out, level, fan, fan.start + fan.span / 2, undefined, 0);
  const facing = out.heading - level.roads[0]!.headingAt(fan.p);
  assert(Math.abs(Math.cos(facing) + 1) < 1e-6, "Not facing the rider");
});

Deno.test("BlueCow fans: a bonus after the first shortcut, the rest later", () => {
  for (const number of LEVEL_NUMBERS) {
    for (let seed = 1; seed <= 20; seed++) {
      const level = cachedLevel(seed, ALL_FEATURES, number);
      const fans = level.runners.filter((r) => r.kind === "fan");
      const first = Math.min(
        ...level.roads.filter((r) => r.kind === "track").map((r) => r.from),
      );
      const shortcut = level.roads.find((r) => r.from === first)!;
      const early = fans.filter((fan) => fan.p < level.length / 4);
      assert(
        early.length <= 1,
        `Level ${number} seed ${seed}: ${early.length} early fans`,
      );
      for (const fan of early) {
        assert(
          fan.p > shortcut.to,
          `Level ${number} seed ${seed}: a fan before the shortcut`,
        );
      }
      assert(fans.every((fan) => fan.back), "Fans only step out and back");
    }
  }
});

Deno.test("no rocks lie on the gravel by a fan", () => {
  for (const number of LEVEL_NUMBERS) {
    for (let seed = 1; seed <= 20; seed++) {
      const level = cachedLevel(seed, ALL_FEATURES, number);
      for (const fan of level.runners.filter((r) => r.kind === "fan")) {
        for (const rock of level.obstacles) {
          const gravel = level.nearestRoad(rock.x, rock.p).kind === "gravel";
          assert(
            !gravel || Math.abs(rock.p - fan.p) >= 20,
            `Level ${number} seed ${seed}: a rock at ${rock.p} by the fan at ${fan.p}`,
          );
        }
      }
    }
  }
});

Deno.test("GREAT RIDE flies in after the finish and keeps moving", () => {
  const level = { ...cachedLevel(1, NO_FEATURES), obstacles: [] };
  const framer = createFramer(level);
  const letters = (frame: FrameState) =>
    frame.poses.slice(-CHEER.length).filter((pose) => pose.scale > 0);
  const ride = startRide(level);
  assert(letters(framer(ride, 0)).length === 0, "Shown before the finish");
  const done = { ...ride, started: true, finished: true, afterFinish: 4 };
  const now = letters(framer(done, 10)).map((pose) => pose.y);
  const later = letters(framer({ ...done, afterFinish: 4.3 }, 10.3))
    .map((pose) => pose.y);
  assert(now.length === CHEER.replace(" ", "").length, `${now.length} letters`);
  assert(now.some((y, i) => Math.abs(y - later[i]!) > 0.01), "Not waving");
});

Deno.test("flags gather toward the finish; early ones become old trees", () => {
  let early = 0, earlyFlags = 0, late = 0, lateFlags = 0;
  for (const number of LEVEL_NUMBERS) {
    for (let seed = 1; seed <= 10; seed++) {
      const level = cachedLevel(seed, ALL_FEATURES, number);
      for (const prop of level.props) {
        if (prop.kind !== "flag" && prop.kind !== "snag") continue;
        const flag = prop.kind === "flag";
        if (prop.p >= level.length - 300) {
          assert(
            flag,
            `Level ${number} seed ${seed}: a tree in the last stretch at ${prop.p}`,
          );
        } else if (prop.p < level.length / 3) {
          early++;
          if (flag) earlyFlags++;
        } else if (prop.p > level.length * 2 / 3) {
          late++;
          if (flag) lateFlags++;
        }
      }
    }
  }
  assert(early > 0 && late > 0 && earlyFlags > 0);
  assert(
    earlyFlags / early < 0.45,
    `${earlyFlags} of ${early} early flags kept`,
  );
  assert(lateFlags / late > 0.6, `${lateFlags} of ${late} late flags kept`);
});

Deno.test("level 1 is summer with water and mud, level 2 winter with snow and ice", () => {
  for (let seed = 1; seed <= 10; seed++) {
    const summer = cachedLevel(seed, ALL_FEATURES, 1);
    const winter = cachedLevel(seed, ALL_FEATURES, 2);
    assert(summer.number === 1 && summer.theme === "summer");
    assert(winter.number === 2 && winter.theme === "winter");
    const kinds = (level: Level) => new Set(level.patches.map((p) => p.kind));
    assert([...kinds(summer)].every((k) => k === "water" || k === "mud"));
    assert(kinds(winter).has("snow") && kinds(winter).has("ice"));
    assert(kinds(winter).size === 2, `Seed ${seed}: ${[...kinds(winter)]}`);
    // Its own valley, not level 1 again.
    const x = (level: Level) => level.roads[0]!.xAt(1500);
    assert(x(summer) !== x(winter), `Seed ${seed}: the same valley`);
    // Water switches ice off, and mud loose snow.
    const dry = cachedLevel(seed, { ...ALL_FEATURES, water: false }, 2);
    assert(
      dry.patches.length > 0 && dry.patches.every((p) => p.kind === "snow"),
    );
    const hard = cachedLevel(seed, { ...ALL_FEATURES, mud: false }, 2);
    assert(
      hard.patches.length > 0 && hard.patches.every((p) => p.kind === "ice"),
    );
  }
});

Deno.test("loose snow splashes, drags like mud and spills the BlueCow", () => {
  const snowy = trap("snow");
  const patch = snowy.patches[0]!;
  const start = patch.p - patch.halfLength, end = patch.p + patch.halfLength;
  // Speeds compare where the patch ends. The plain ride drops its BlueCow
  // where the patch would start, so that only the drag differs.
  const cross = (level: Level, dropAt = Infinity) => {
    let ride = startRide(level), snowed = false, muddy = false;
    let spilled = false, entered = false, speed = NaN;
    for (let t = 0; t < 6; t += DT) {
      if (ride.p >= end && Number.isNaN(speed)) speed = ride.speed;
      if (!entered && ride.p >= dropAt) {
        entered = true;
        ride = { ...ride, turbo: 0 };
      }
      // Topped up until the patch, so that only the patch can empty it.
      const before = entered ? ride : { ...ride, turbo: TURBO_SECONDS };
      ride = advance(before, autopilot(before, level), level, DT);
      entered ||= ride.water || ride.mud;
      snowed ||= ride.water;
      muddy ||= ride.mud;
      if (entered && ride.turbo === 0) spilled = true;
    }
    return { speed, snowed, muddy, spilled };
  };
  const plain = cross({ ...snowy, patches: [] }, start);
  const snow = cross(snowy);
  const mud = cross(trap("mud"));
  assert(snow.snowed && !snow.muddy && !plain.snowed, "Snow did not splash");
  assert(snow.spilled && mud.spilled, "Snow or mud kept the BlueCow");
  assert(
    snow.speed < plain.speed * 0.9,
    `Snow ${snow.speed}, plain ${plain.speed}`,
  );
  assert(
    Math.abs(snow.speed - mud.speed) < 0.01,
    `Snow ${snow.speed}, mud ${mud.speed}`,
  );
});

/**
 * Level 1 with one patch of ice across the middle of the gravel at p 150, and
 * where the autopilot rides into it on the road.
 */
function iceLevel(withIce = true): Level {
  const plain = { ...cachedLevel(1, NO_FEATURES), obstacles: [] };
  const ice: Patch = {
    kind: "ice",
    p: 150,
    lateral: 0,
    halfLength: 6,
    halfWidth: 2,
  };
  return { ...plain, patches: withIce ? [ice] : [] };
}

/**
 * Follows the gravel to 10 m before the ice at `speed` (braking to it, or
 * flat out), then rides on with the keys left alone, or holding right while
 * on the ice if `steer`, for 3 seconds.
 */
function crossIce(level: Level, steer: boolean, speed = Infinity) {
  const line = CLEAN_LINES[0]!;
  let ride = startRide(level);
  while (ride.p < 140) {
    const input = autopilot(ride, level, undefined, line);
    const slow = ride.speed > speed;
    ride = advance(ride, { ...input, hard: !slow, brake: slow }, level, DT);
  }
  const entry = ride.speed;
  let iced = false, spins = 0, spinTime = 0, spinTurn = 0, slide = 0;
  let before = NaN, after = NaN, afterGap = NaN;
  for (let t = 0; t < 3; t += DT) {
    const last = ride;
    const input = {
      ...IDLE,
      hard: speed === Infinity,
      right: steer && ride.ice,
    };
    ride = advance(ride, input, level, DT);
    iced ||= ride.ice;
    if (ride.spin > 0 && last.spin === 0) {
      spins++;
      before = last.speed;
    }
    // Counts down a whole turn, from the peak, without ever going back up.
    if (ride.spin > 0) spinTurn = Math.max(spinTurn, ride.spin);
    if (last.spin > 0) {
      spinTime += DT;
      if (ride.spin > last.spin) spins++;
    }
    if (ride.spin === 0 && last.spin > 0) {
      after = ride.speed;
      afterGap = Math.abs(ride.heading - ride.course);
    }
    if (ride.ice) slide = Math.max(slide, Math.abs(ride.heading - ride.course));
  }
  return {
    entry,
    speed: ride.speed,
    iced,
    spins,
    spinTime,
    spinTurn,
    slide,
    loss: 1 - after / before,
    afterGap,
    offRoad: ride.offRoad,
  };
}

Deno.test("ice without steering slides straight on and slows the bike", () => {
  const plain = crossIce(iceLevel(false), false);
  const ice = crossIce(iceLevel(), false);
  assert(ice.iced && !plain.iced && ice.spins === 0, `${ice.spins} spins`);
  assert(
    ice.speed < plain.speed * 0.97,
    `Ice did not slow: ${ice.speed}, ${plain.speed}`,
  );
});

Deno.test("steering on ice at speed spins the bike once around, and costs speed", () => {
  const ice = crossIce(iceLevel(), true);
  assert(ice.entry > 9, `Too slow for a spin: ${ice.entry}`);
  assert(ice.spins === 1, `${ice.spins} spins`);
  assert(Math.abs(ice.spinTime - 0.6) < 0.03, `Spun for ${ice.spinTime} s`);
  assert(
    Math.abs(ice.spinTurn - Math.PI * 2) < 0.2,
    `Turned ${ice.spinTurn} rad`,
  );
  assert(ice.loss > 0.2 && ice.loss < 0.4, `Lost ${ice.loss}`);
  // The bike keeps its line: it points where it goes.
  assert(ice.afterGap < 0.05, `Heading ${ice.afterGap} off the course`);
});

Deno.test("a slow steer on ice slides without a spin", () => {
  const ice = crossIce(iceLevel(), true, 6);
  assert(ice.entry < 9, `Too fast: ${ice.entry}`);
  assert(ice.iced && ice.spins === 0, `${ice.spins} spins`);
  assert(ice.slide > 0.05, `No slide on ice: ${ice.slide}`);
});

/** Level `number`, flat, and a road too wide to reach: only grip turns. */
function flatWide(number: number): Level {
  const level = { ...cachedLevel(1, NO_FEATURES, number), obstacles: [] };
  const wide: Road = { ...level.roads[0]!, halfWidth: 1e4, verge: 0 };
  return {
    ...level,
    roads: [wide],
    groundAt: () => 0,
    nearestRoad: () => wide,
    boundingRoad: () => wide,
  };
}

Deno.test("winter drifts wide in hard turns at speed, summer grips", () => {
  const lag = (number: number, speed: number) => {
    const flat = flatWide(number);
    let ride: Ride = { ...startRide(flat), started: true, speed, steer: 1 };
    for (let t = 0; t < 1; t += DT) {
      // Held at speed, so that only the grip differs.
      ride = advance({ ...ride, speed }, { ...IDLE, right: true }, flat, DT);
    }
    return ride.heading - ride.course;
  };
  const summerFast = lag(1, 20), winterFast = lag(2, 20);
  assert(
    winterFast > 0.15 && winterFast > summerFast * 2,
    `At 20 m/s: winter ${winterFast}, summer ${summerFast}`,
  );
  const summerSlow = lag(1, 8), winterSlow = lag(2, 8);
  assert(
    Math.abs(summerSlow - winterSlow) < 1e-9,
    `At 8 m/s: winter ${winterSlow}, summer ${summerSlow}`,
  );
});

Deno.test("BlueCow fans wait on the gravel, never on a single track", () => {
  for (const number of LEVEL_NUMBERS) {
    for (let seed = 1; seed <= 20; seed++) {
      const level = cachedLevel(seed, ALL_FEATURES, number);
      for (const fan of level.runners.filter((r) => r.kind === "fan")) {
        for (const x of [fan.from, fan.to]) {
          const road = level.nearestRoad(x, fan.p);
          assert(
            road.kind === "gravel",
            `Level ${number} seed ${seed}: a fan by a track at ${fan.p}`,
          );
        }
      }
    }
  }
});

Deno.test("the C cheat jumps to 250 m before the finish, and the ride ends", () => {
  for (const number of LEVEL_NUMBERS) {
    const level = { ...cachedLevel(1, NO_FEATURES, number), obstacles: [] };
    let ride = run(startRide(level), level, { ...IDLE, hard: true }, 3);
    const time = ride.time;
    ride = skipToFinish(ride, level);
    assert(Math.abs(ride.p - (level.length - 250)) < 1e-9, `At ${ride.p}`);
    assert(ride.time === time, "The clock jumped");
    const gravel = level.roads[0]!;
    assert(Math.abs(ride.x - gravel.xAt(ride.p)) < 1e-9, "Off the gravel");
    for (let t = 0; t < 40 && !ride.finished; t += DT) {
      ride = advance(ride, autopilot(ride, level), level, DT);
    }
    assert(ride.finished, `Level ${number}: stuck at ${ride.p}`);
    assert(skipToFinish(ride, level) === ride, "Skipped after the finish");
  }
});

Deno.test("winter grip falls with speed above 12 m/s, 18 m/s on a track", () => {
  for (const v of [0, 5, 10, 12]) {
    assert(winterGrip(v) === 22, `At ${v} m/s: ${winterGrip(v)}`);
  }
  const at20 = winterGrip(20), at30 = winterGrip(30);
  assert(at20 < 22 && at30 < at20, `20 m/s: ${at20}, 30 m/s: ${at30}`);
  assert(Math.abs(at20 - 18) < 0.1, `20 m/s: ${at20}`);
  assert(at30 > 9 && at30 < 11, `30 m/s: ${at30}`);
  // Packed snow on a single track: full grip to 18 m/s, then more than gravel.
  for (const v of [0, 10, 12, 15, 18]) {
    assert(
      winterGrip(v, true) === 22,
      `Track at ${v} m/s: ${winterGrip(v, true)}`,
    );
  }
  for (const v of [15, 17, 20]) {
    assert(
      winterGrip(v, true) > winterGrip(v),
      `At ${v} m/s: track ${winterGrip(v, true)}, gravel ${winterGrip(v)}`,
    );
  }
  assert(winterGrip(30, true) < winterGrip(20, true), "Track grip never falls");
});

/**
 * Turns right on a flat wide road for 1 s, held at `speed`, with the steering
 * held at `steer` (1 is full). Returns the hardest slide and the dust motes
 * alive, summed over the frames.
 */
function slideTurn(number: number, speed: number, steer: number) {
  const level = flatWide(number);
  const framer = createFramer(level);
  const first = 6 + BODY_PARTS.length; // the dust follows the body
  let ride: Ride = { ...startRide(level), started: true, speed, steer };
  let slide = 0, dust = 0;
  for (let t = 0; t < 1; t += DT) {
    ride = advance(
      { ...ride, speed, steer: steer < 1 ? steer : ride.steer },
      { ...IDLE, right: steer > 0 },
      level,
      DT,
    );
    slide = Math.max(slide, ride.slide);
    dust += framer(ride, t).poses
      .slice(first, first + DUSTS.length * DUST_COUNT)
      .filter((pose) => pose.scale > 0).length;
  }
  return { slide, dust };
}

Deno.test("winter tires slide in a hard turn at speed, not in a gentle or slow one", () => {
  const hard = slideTurn(2, 20, 1).slide;
  assert(hard > 0.9, `Hard winter turn: ${hard}`);
  for (
    const [what, number, speed, steer] of [
      ["Summer", 1, 20, 1],
      ["Gentle", 2, 20, 0.2],
      ["Slow", 2, 10, 1],
      ["Straight", 2, 20, 0],
    ] as const
  ) {
    const slide = slideTurn(number, speed, steer).slide;
    assert(slide === 0, `${what}: ${slide}`);
  }
});

Deno.test("a spin on winter ice is a full slide", () => {
  const level: Level = { ...iceLevel(), theme: "winter" };
  let ride = startRide(level);
  while (ride.p < 140) {
    ride = advance(
      ride,
      autopilot(ride, level, undefined, CLEAN_LINES[0]),
      level,
      DT,
    );
  }
  let spun = 0;
  for (let t = 0; t < 3; t += DT) {
    ride = advance(ride, { ...IDLE, hard: true, right: ride.ice }, level, DT);
    if (ride.spin > 0) {
      spun++;
      assert(ride.slide === 1, `Slide ${ride.slide} in a spin`);
    }
  }
  assert(spun > 10, `Spun for ${spun} frames`);
});

Deno.test("a sliding rear wheel sprays snow in winter; a summer turn adds none", () => {
  // Rolling at speed raises some dust in any season, turning or not.
  const summer = slideTurn(1, 20, 1).dust, summerOn = slideTurn(1, 20, 0).dust;
  const winter = slideTurn(2, 20, 1).dust, winterOn = slideTurn(2, 20, 0).dust;
  assert(summer === summerOn, `Summer: ${summer} turning, ${summerOn} not`);
  assert(winter > winterOn * 2, `Winter: ${winter} turning, ${winterOn} not`);
});

/** Level 1, flat, with one straight gravel road along x = 0 and nothing on it. */
function flatStraight(): Level {
  const level = { ...cachedLevel(1, NO_FEATURES), obstacles: [] };
  const road: Road = {
    ...level.roads[0]!,
    halfWidth: 3.5,
    verge: 20,
    xAt: () => 0,
    headingAt: () => 0,
  };
  return {
    ...level,
    roads: [road],
    patches: [],
    runners: [],
    groundAt: () => 0,
    nearestRoad: () => road,
    boundingRoad: () => road,
  };
}

const HARD: Input = { ...IDLE, hard: true };

/**
 * Rides straight ahead `beyond` meters past the road's edge, held at `speed`,
 * for `seconds` or until a crash, from p = 50 (or from `from`).
 */
function rideRough(
  level: Level,
  beyond: number,
  speed: number,
  seconds: number,
  from?: Ride,
): Ride {
  const road = level.roads[0]!;
  let ride: Ride = from ??
    { ...startRide(level), started: true, p: 50, speed };
  ride = { ...ride, x: road.halfWidth + beyond };
  for (let i = 0; i < Math.round(seconds / DT) && ride.crash === 0; i++) {
    ride = advance({ ...ride, speed }, HARD, level, DT);
  }
  return ride;
}

/** Crashes on the flat road, at 20 m/s and 1 m past its edge. */
function crashed(level = flatStraight()): Ride {
  const ride = rideRough(level, 1, 20, CRASH_SECONDS + 0.2);
  assert(ride.crash > 0, "No crash");
  return ride;
}

Deno.test("too fast, too long, too far off the road crashes once", () => {
  const level = flatStraight();
  const fast = CRASH_SPEED + 0.5;
  const beyond = CRASH_SHOULDER + 0.1;
  const crash = rideRough(level, beyond, fast, CRASH_SECONDS + 0.1);
  assert(crash.crashes === 1, `${crash.crashes} crashes`);
  assert(crash.crashStage === CRASH_STAGE.thrown);
  const short = rideRough(level, beyond, fast, CRASH_SECONDS - 0.1);
  assert(short.crashes === 0 && short.rough > 1.3, `Rough ${short.rough}`);
  const slow = rideRough(level, beyond, CRASH_SPEED - 0.5, 3);
  assert(slow.crashes === 0 && slow.rough === 0, "Crashed below CRASH_SPEED");
  // Just off the road, within the shoulder, is forgiven.
  const wide = rideRough(level, CRASH_SHOULDER - 0.1, fast, 3);
  assert(wide.offRoad && wide.crashes === 0 && wide.rough === 0);
  // A moment back on the road starts the count again.
  let ride = rideRough(level, beyond, fast, 1);
  ride = rideRough(level, -1, fast, 0.1, ride);
  assert(!ride.offRoad && ride.rough === 0, `Rough ${ride.rough} on the road`);
  ride = rideRough(level, beyond, fast, 1, ride);
  assert(ride.crashes === 0, "The road did not reset the count");
});

Deno.test("a crash throws, lays down, stands up and walks back", () => {
  const level = flatStraight();
  let ride: Ride = { ...crashed(level), turbo: TURBO_SECONDS };
  const start = ride;
  const stages = [ride.crashStage];
  let twin = ride;
  // Every key at once changes nothing in a crash (until the step it ends).
  const mash: Input = {
    hard: true,
    left: true,
    right: false,
    brake: true,
    jump: true,
  };
  while (ride.crash > 0 && ride.time - start.time < 10) {
    assert(ride.speed === 0, `Speed ${ride.speed} in a crash`);
    ride = advance(ride, HARD, level, DT);
    twin = advance(twin, mash, level, DT);
    assert(
      ride.crash === 0 ||
        ride.x === twin.x && ride.p === twin.p && ride.crash === twin.crash,
      "Keys moved the crash",
    );
    if (ride.crashStage !== stages[stages.length - 1]) {
      stages.push(ride.crashStage);
    }
  }
  const { thrown, down, up, back, none } = CRASH_STAGE;
  assert(
    stages.join() === [thrown, down, up, back, none].join(),
    `Stages ${stages}`,
  );
  const seconds = ride.time - start.time;
  assert(Math.abs(seconds - CRASH_TOTAL) < 0.2, `Crashed for ${seconds} s`);
  assert(ride.turbo === 0, "The BlueCow survived a crash");
  assert(!ride.offRoad, "Not back on the road");
  assert(Math.abs(ride.heading) < 0.01, `Heading ${ride.heading}`);
  assert(
    Math.abs(ride.speed - CRASH_RESUME_SPEED) < 0.5,
    `Rode on at ${ride.speed}`,
  );
  // And rides on, pedaling.
  ride = run(ride, level, HARD, 1);
  assert(ride.speed > CRASH_RESUME_SPEED && ride.crashes === 1);
});

Deno.test("a crash throws the rider ahead; the bike stops behind him", () => {
  for (const course of [0, 0.25, -0.25]) {
    const level = flatStraight();
    const road = level.roads[0]!;
    // Off the road on the side it heads to, so that it stays off.
    const side = course < 0 ? -1 : 1;
    let ride: Ride = {
      ...startRide(level),
      started: true,
      p: 50,
      x: side * (road.halfWidth + 1),
      heading: course,
      course,
      speed: 20,
    };
    for (let i = 0; i < 200 && ride.crash === 0; i++) {
      ride = advance({ ...ride, speed: 20 }, IDLE, level, DT);
      if (ride.crash === 0) assert(ride.crashRiderSlide === 0);
    }
    const w = ride.wreck;
    assert(ride.crash > 0 && w !== null, `Course ${course}: no crash`);
    const dx = w.landX - w.x, dp = w.landP - w.p;
    const ahead = dx * Math.sin(w.course) + dp * Math.cos(w.course);
    const toward = (x: number, p: number) =>
      (x - w.x) * Math.sin(w.course) + (p - w.p) * Math.cos(w.course);
    const aside = dx * Math.cos(w.course) - dp * Math.sin(w.course);
    assert(ahead > 2 && ahead < 3.5, `Course ${course}: ${ahead} m ahead`);
    assert(
      Math.abs(aside) < 0.2 * ahead,
      `Course ${course}: ${aside} m aside`,
    );
    // He slides on and stops further ahead, the faster the further.
    const stop = toward(w.riderX, w.riderP);
    assert(stop > 9 && stop < 14, `Course ${course}: stops at ${stop}`);
    const rest = toward(w.restX, w.restP);
    assert(
      rest > 0 && rest < stop - 1.5,
      `Course ${course}: the bike rests at ${rest}`,
    );
    // The bike, which the ride follows, never passes the rider.
    let riderSlid = 0, bikeSlid = 0, rested = false;
    while (ride.crash > 0) {
      const rider = toward(
        w.x + (w.riderX - w.x) * riderTravel(ride.crash),
        w.p + (w.riderP - w.p) * riderTravel(ride.crash),
      );
      assert(
        toward(ride.x, ride.p) <= rider + 1e-9,
        `Course ${course}: the bike passed the rider at ${ride.crash} s`,
      );
      if (ride.crashRiderSlide > 0) riderSlid += DT;
      if (ride.crashSlide > 0) bikeSlid += DT;
      if (ride.crash >= CRASH_AT.rise * CRASH_TOTAL) {
        assert(ride.crashRiderSlide === 0, "The rider slid on as he got up");
      }
      // Once at rest, it stays there until lifted.
      if (bikeSlid > 0 && ride.crashSlide === 0) rested = true;
      if (rested) assert(ride.crashSlide === 0, "The bike slid again");
      if (rested && ride.crash < CRASH_AT.lift * CRASH_TOTAL) {
        assert(
          Math.hypot(ride.x - w.restX, ride.p - w.restP) < 0.05,
          `Course ${course}: the bike rests off its spot`,
        );
      }
      ride = advance(ride, IDLE, level, DT);
    }
    assert(riderSlid > 0.3, `Course ${course}: the rider slid ${riderSlid} s`);
    assert(bikeSlid > 0.3, `Course ${course}: the bike slid ${bikeSlid} s`);
    assert(rested, `Course ${course}: the bike never came to rest`);
    assert(ride.crashRiderSlide === 0 && ride.crashSlide === 0);
  }
});

Deno.test("the jersey flashes before an off-road crash, never on the road", () => {
  const level = flatStraight();
  const glows = (rides: (ride: Ride) => Ride) => {
    const frameOf = createFramer(level);
    const first = 6; // world, shadow, bike, crank and two wheels
    let ride: Ride = { ...startRide(level), started: true, p: 50, speed: 20 };
    const glow = { early: 0, late: 0, frames: 0 };
    for (let i = 0; i < 120 && ride.crash === 0; i++) {
      ride = rides(ride);
      const frame = frameOf(ride, ride.time);
      for (const name of ["torso", "upperArmRight", "upperArmLeft"] as const) {
        const g = frame.poses[first + BODY_PARTS.indexOf(name)]!.glow ?? 0;
        if (g > 0 && ride.rough <= 0.25 * CRASH_SECONDS) glow.early++;
        if (g > 0 && ride.rough > 0.25 * CRASH_SECONDS) glow.late++;
      }
      glow.frames++;
    }
    return glow;
  };
  const rough = glows((r) =>
    advance({ ...r, x: 4.5, speed: 20 }, HARD, level, DT)
  );
  assert(rough.early === 0, `Flashed ${rough.early} times too early`);
  assert(rough.late > 10, `Flashed ${rough.late} times`);
  const road = glows((r) => advance({ ...r, speed: 20 }, HARD, level, DT));
  assert(road.early + road.late === 0, "Flashed on the road");
  // A real ride down the course, on the road.
  const real = cachedLevel(1);
  const frameOf = createFramer(real);
  let ride = startRide(real);
  for (let i = 0; i < 20 * 60; i++) {
    ride = advance(ride, autopilot(ride, real), real, DT);
    const frame = frameOf(ride, ride.time);
    assert(
      frame.poses.every((pose) => (pose.glow ?? 0) === 0),
      `Glowed at ${ride.time} s`,
    );
  }
});

// The rough autopilot of the route test runs wide in some fast bends, and may
// crash there; the careful line keeps to the road and never does.
Deno.test("the autopilot on a clean line never crashes on any level", () => {
  const choices = [
    undefined,
    (tracks: Road[]) => tracks[0]!,
    (tracks: Road[]) => tracks[tracks.length - 1]!,
  ];
  const failures: string[] = [];
  for (const number of LEVEL_NUMBERS) {
    for (let seed = 1; seed <= 20; seed++) {
      const level = cachedLevel(seed, NO_FEATURES, number);
      choices.forEach((pick, i) => {
        const { ride, off } = finish(level, pick, CLEAN_LINES[0]);
        if (ride.crashes > 0 || !ride.finished) {
          failures.push(
            `Level ${number} seed ${seed} route ${i}: ${ride.crashes} crashes, ${
              off.toFixed(1)
            } s off the road`,
          );
        }
      });
    }
  }
  assert(failures.length === 0, failures.join("\n"));
});

const LAYOUT_SEEDS = [1, 2, 3, 7, 42];

Deno.test("roads lie across the valley in slot order", () => {
  for (const number of LEVEL_NUMBERS) {
    for (const seed of LAYOUT_SEEDS) {
      const level = cachedLevel(seed, ALL_FEATURES, number);
      for (let p = 0; p < level.length; p += 5) {
        const open = level.roads
          .filter((r) => r.from < p && r.to > p)
          .sort((a, b) => a.slot - b.slot);
        for (let i = 1; i < open.length; i++) {
          const left = open[i - 1]!, right = open[i]!;
          assert(
            left.slot < right.slot && left.xAt(p) <= right.xAt(p) + 0.01,
            `Level ${number} seed ${seed} at ${p}: slot ${left.slot} at ` +
              `${left.xAt(p)}, slot ${right.slot} at ${right.xAt(p)}`,
          );
        }
      }
    }
  }
});

Deno.test("a split fork sends one track off on each side of the gravel", () => {
  for (const number of LEVEL_NUMBERS.filter((n) => LEVELS[n - 1]!.split)) {
    for (const seed of LAYOUT_SEEDS) {
      const level = cachedLevel(seed, ALL_FEATURES, number);
      const gravel = level.roads[0]!;
      const forks = new Map<number, Road[]>();
      for (const track of level.roads.slice(1)) {
        const at = Math.round(track.from);
        forks.set(at, [...(forks.get(at) ?? []), track]);
      }
      for (const [at, tracks] of forks) {
        const where = `Level ${number} seed ${seed} fork at ${at}`;
        const slots = tracks.map((t) => t.slot).sort((a, b) => a - b);
        assert(slots.join() === "-1,1", `${where}: slots ${slots}`);
        const left = tracks.find((t) => t.slot === -1)!;
        const right = tracks.find((t) => t.slot === 1)!;
        const from = Math.max(left.from, right.from);
        const to = Math.min(left.to, right.to);
        const length = to - from;
        for (let p = from + length * 0.3; p < to - length * 0.3; p += 2) {
          const x = gravel.xAt(p);
          const leftGap = x - gravel.halfWidth -
            (left.xAt(p) + left.halfWidth);
          const rightGap = right.xAt(p) - right.halfWidth -
            (x + gravel.halfWidth);
          assert(
            leftGap > 4 && rightGap > 4,
            `${where}, p ${p}: gaps ${leftGap} and ${rightGap}`,
          );
        }
      }
    }
  }
});

Deno.test("fans stand clear of tracks; in a split level animals never stop on the gravel", () => {
  for (const number of LEVEL_NUMBERS) {
    for (const seed of LAYOUT_SEEDS) {
      const level = cachedLevel(seed, ALL_FEATURES, number);
      const gravel = level.roads[0]!;
      const where = `Level ${number} seed ${seed}`;
      for (const runner of level.runners) {
        if (runner.kind === "dog") continue;
        if (runner.kind === "fan") {
          for (const track of level.roads.slice(1)) {
            if (track.from > runner.p || track.to < runner.p) continue;
            const edge = Math.abs(runner.from - track.xAt(runner.p)) -
              track.halfWidth;
            assert(
              edge > 6,
              `${where}: a fan ${edge} m from a track at ${runner.p}`,
            );
          }
          continue;
        }
        // Only a split fork has a track beyond the gravel to cross toward.
        if (!LEVELS[number - 1]!.split) continue;
        for (const x of [runner.from, runner.to]) {
          const off = Math.abs(x - gravel.xAt(runner.p));
          assert(
            off > gravel.halfWidth + gravel.verge,
            `${where}: a ${runner.kind} stops ${off} m from the gravel ` +
              `at ${runner.p}`,
          );
        }
      }
    }
  }
});

Deno.test("level 3 is a spring valley of its own, with water and mud", () => {
  for (const seed of LAYOUT_SEEDS) {
    const spring = cachedLevel(seed, ALL_FEATURES, 3);
    assert(spring.number === 3 && spring.theme === "spring");
    const kinds = new Set(spring.patches.map((p) => p.kind));
    assert(
      kinds.has("water") && kinds.has("mud") && kinds.size === 2,
      `Seed ${seed}: ${[...kinds]}`,
    );
    const x = (level: Level) => level.roads[0]!.xAt(1500);
    for (const other of [1, 2]) {
      assert(
        x(spring) !== x(cachedLevel(seed, ALL_FEATURES, other)),
        `Seed ${seed}: level 3 repeats level ${other}`,
      );
    }
  }
});

Deno.test("level 4 is an autumn valley of its own, with water and leaves", () => {
  assert(LEVELS[3]!.theme === "autumn" && !LEVELS[3]!.split);
  for (const seed of LAYOUT_SEEDS) {
    const autumn = cachedLevel(seed, ALL_FEATURES, 4);
    assert(autumn.number === 4 && autumn.theme === "autumn");
    const kinds = new Set(autumn.patches.map((p) => p.kind));
    assert(
      kinds.has("water") && kinds.has("leaves") && kinds.size === 2,
      `Seed ${seed}: ${[...kinds]}`,
    );
    // Not split: all tracks of a fork leave on the same side of the gravel.
    for (const track of autumn.roads.slice(1)) {
      assert(
        autumn.roads.slice(1).every((t) =>
          t.from !== track.from || Math.sign(t.slot) === Math.sign(track.slot)
        ),
        `Seed ${seed}: the fork at ${track.from} is split`,
      );
    }
    const x = (level: Level) => level.roads[0]!.xAt(1500);
    for (const other of [1, 2, 3]) {
      assert(
        x(autumn) !== x(cachedLevel(seed, ALL_FEATURES, other)),
        `Seed ${seed}: level 4 repeats level ${other}`,
      );
    }
  }
});

Deno.test("leaf piles drag like mud and spill the BlueCow", () => {
  const cross = (level: Level) => {
    let ride = startRide(level), muddy = false, spilled = false;
    for (let t = 0; t < 6; t += DT) {
      // Topped up until the pile, so that only the pile can empty it.
      const before = muddy ? ride : { ...ride, turbo: TURBO_SECONDS };
      ride = advance(before, autopilot(before, level), level, DT);
      muddy ||= ride.mud;
      if (muddy && ride.turbo === 0) spilled = true;
    }
    return { speed: ride.speed, muddy, spilled };
  };
  const leaves = cross(trap("leaves")), mud = cross(trap("mud"));
  assert(leaves.muddy && leaves.spilled, "Leaves kept the BlueCow");
  assert(mud.muddy && mud.spilled, "Mud kept the BlueCow");
  assert(
    Math.abs(leaves.speed - mud.speed) < 0.01,
    `Leaves ${leaves.speed}, mud ${mud.speed}`,
  );
});

Deno.test("each level's frame carries its theme", () => {
  for (const number of LEVEL_NUMBERS) {
    const level = cachedLevel(1, ALL_FEATURES, number);
    const frame = createFramer(level)(startRide(level), 0);
    assert(
      frame.theme === LEVELS[number - 1]!.theme,
      `Level ${number}: ${frame.theme}`,
    );
  }
  const autumn = cachedLevel(1, ALL_FEATURES, 4);
  assert(createFramer(autumn)(startRide(autumn), 0).theme === "autumn");
});
