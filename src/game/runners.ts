// Where animals and fans are: a pure function of the rider's progress, or of
// the time since the rider hit them.
import type { Level, Runner } from "../contracts.ts";

/** A runner the rider hit, and how. */
export interface Struck {
  readonly index: number; // in Level.runners
  readonly time: number; // ride time of the hit
  readonly p: number; // rider progress at the hit
  readonly speed: number;
  readonly course: number;
}

/** Where a runner is, which way it faces, and how it tumbles. */
export interface Place {
  x: number;
  y: number;
  p: number;
  heading: number;
  tumble: number; // radians, for fans thrown into the air
}

// How tall each kind is: the rider jumps clear above it.
export const TALL = {
  rabbit: 0.45,
  owl: 2.2,
  bear: 1.3,
  moose: 2.2,
  fan: 1.9,
  dog: 0.6,
};
// Meters per second when fleeing.
const FLEE = { rabbit: 11, owl: 8, bear: 8, moose: 9, fan: 0, dog: 10 };
const DOG_SPEED = 7; // m/s round its circle
const FLIGHT_GRAVITY = 14;
const SWOOP = 7; // meters an owl comes down from the treetops
const HOP = 0.9; // meters per rabbit hop
const HOP_HEIGHT = 0.35;

/**
 * Bunny hops over `distance` meters of a path `length` long: where along it
 * (0..1, or meters for an endless path) and how high off the ground.
 */
function hops(distance: number, length: number): [number, number] {
  const count = distance / HOP;
  const done = Math.floor(count), into = count - done;
  // Each hop leaves fast and lands soft, with a pause on the ground.
  const air = Math.min(1, into / 0.7);
  const along = (done + ease(air)) * HOP;
  const height = HOP_HEIGHT * Math.sin(Math.PI * air);
  return [
    Number.isFinite(length) ? Math.min(1, along / length) : along,
    height,
  ];
}

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const ease = (t: number) => t * t * (3 - 2 * t);

/** How far along its path a runner is, 0..1. */
export const progressOf = (runner: Runner, riderP: number) =>
  clamp01((riderP - runner.start) / runner.span);

/** Writes where a runner is into `out`, which it returns. */
export function placeRunner(
  out: Place,
  level: Level,
  runner: Runner,
  riderP: number,
  struck: Struck | undefined,
  time: number,
): Place {
  if (runner.kind === "dog") {
    return placeDog(out, level, runner, riderP, struck, time);
  }
  const t = progressOf(runner, struck ? struck.p : riderP);
  let k = runner.back ? ease(t < 0.5 ? 2 * t : 2 - 2 * t) : t;
  const length = Math.abs(runner.to - runner.from);
  let hop = 0;
  if (runner.kind === "rabbit") [k, hop] = hops(k * length, length);
  const x = runner.from + (runner.to - runner.from) * k;
  const across = Math.sign(runner.to - runner.from) || 1;
  const outward = runner.back && t >= 0.5 ? -across : across;
  out.x = x;
  out.p = runner.p;
  out.heading = outward * Math.PI / 2;
  out.tumble = 0;
  // Owls swoop from the treetops, low over the middle, and back up.
  const swoop = runner.kind === "owl" ? SWOOP * (2 * k - 1) ** 2 : 0;
  if (!struck) {
    out.y = level.groundAt(x, runner.p) + runner.height + swoop + hop;
    if (runner.kind === "fan") {
      // Fans face the rider coming, offering their BlueCow.
      out.heading = level.roads[0]!.headingAt(runner.p) + Math.PI;
    }
    return out;
  }
  const since = Math.max(0, time - struck.time);
  if (runner.kind === "fan") {
    // Thrown sky high, harder the faster the rider was going.
    const side = (runner.variant - 0.5) * 2;
    const ahead = struck.speed * 0.6, aside = struck.speed * 0.5 * side;
    const up = 7 + struck.speed * 0.7;
    const sin = Math.sin(struck.course), cos = Math.cos(struck.course);
    out.x = x + (sin * ahead + cos * aside) * since;
    out.p = runner.p + (cos * ahead - sin * aside) * since;
    const ground = level.groundAt(out.x, out.p);
    const start = level.groundAt(x, runner.p);
    out.y = Math.max(
      ground,
      start + up * since - FLIGHT_GRAVITY / 2 * since * since,
    );
    const landed = out.y <= ground && since > 0.5;
    out.tumble = landed ? Math.PI / 2 : since * (6 + struck.speed * 0.2);
    out.heading = struck.course + side;
    return out;
  }
  // Animals bolt the way they were going; owls climb away; rabbits hop.
  const [run, bounce] = runner.kind === "rabbit"
    ? hops(FLEE.rabbit * since, Infinity)
    : [FLEE[runner.kind] * since, 0];
  out.x = x + outward * run;
  out.y = level.groundAt(out.x, out.p) + runner.height + swoop + bounce +
    (runner.kind === "owl" ? 4 * since : 0);
  return out;
}

/**
 * A loose dog: waits by its family, then runs out and round a circle on the
 * road. Hit, it runs straight back home.
 */
function placeDog(
  out: Place,
  level: Level,
  dog: Runner,
  riderP: number,
  struck: Struck | undefined,
  time: number,
): Place {
  const loose = (atP: number, atTime: number) => {
    const t = ease(progressOf(dog, atP));
    const turn = dog.variant < 0.5 ? 1 : -1;
    const angle = dog.variant * 2 * Math.PI +
      turn * DOG_SPEED / Math.max(dog.circle, 0.1) * atTime;
    const x = dog.to + dog.circle * Math.cos(angle);
    const p = dog.p + dog.circle * Math.sin(angle);
    out.x = dog.from + (x - dog.from) * t;
    out.p = dog.p + (p - dog.p) * t;
    // Along the circle, or toward it on the way out.
    out.heading = t < 1
      ? Math.atan2(x - dog.from, p - dog.p)
      : -angle + (turn > 0 ? 0 : Math.PI);
  };
  out.tumble = 0;
  if (!struck) {
    loose(riderP, time);
  } else {
    loose(struck.p, struck.time);
    const dx = dog.from - out.x, dp = dog.p - out.p;
    const left = Math.hypot(dx, dp);
    const run = Math.min(left, FLEE.dog * Math.max(0, time - struck.time));
    if (left > 0.01) {
      out.x += dx / left * run;
      out.p += dp / left * run;
      out.heading = run < left ? Math.atan2(dx, dp) : Math.atan2(-dx, -dp);
    }
  }
  out.y = level.groundAt(out.x, out.p);
  return out;
}
