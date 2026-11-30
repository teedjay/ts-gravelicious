// Pure arcade riding: state in, state out. Speeds in m/s, exaggerated for fun.
import { type Input, type Level, WHEEL_RADIUS } from "../contracts.ts";
import { type Place, placeRunner, type Struck, TALL } from "./runners.ts";

// Crashes: riding off the road too long, too fast, throws the rider off.
/** The bike's top speed when pedaling hard on flat gravel, in m/s. */
export const TOP_SPEED = 22;
/** Seconds off the road, without a break, at CRASH_SPEED or faster. */
export const CRASH_SECONDS = 1.5;
/** m/s off the road that count toward a crash: 80 % of the top speed. */
export const CRASH_SPEED = 0.8 * TOP_SPEED;
/**
 * Meters past the road's edge where the ground counts as rough: running a
 * little wide, as when rejoining the gravel from a track, is forgiven.
 */
export const CRASH_SHOULDER = 0.5;
/** Seconds from the crash until the rider pedals on. */
export const CRASH_TOTAL = 3.5;
/** m/s when the rider pedals on again. */
export const CRASH_RESUME_SPEED = 4;
/**
 * When each stage of a crash starts, as fractions of CRASH_TOTAL: the rider
 * lands and slides, stops and starts to get up, stands up (and curses), walks
 * back to the bike, and lifts the bike and gets back on.
 */
export const CRASH_AT = {
  land: 0.06,
  rise: 0.46,
  up: 0.585,
  walk: 0.7,
  lift: 0.83,
} as const;
/** Radians off the bike's course: the rider away from the road, the bike toward it. */
const THROW_ASIDE = 0.05;
const SLIDE_ASIDE = 0.07;
/** Meters the rider travels, flying and sliding, per m/s of the crash. */
const RIDER_TRAVEL = 0.6;
/** Meters the bike stops short of the rider, hips to its middle. */
const BIKE_SHORT = 2.3;
/** Seconds from the crash until the bike stops sliding. */
const BIKE_SLIDE_SECONDS = 2;
/** Seconds the bike hops, end over end, before it slides on its side. */
export const BIKE_HOP = 0.35;

/** Ride.crashStage: what the rider is doing in a crash. */
export const CRASH_STAGE = {
  none: 0,
  thrown: 1, // flying off the bike
  down: 2, // landed, lying on the ground
  up: 3, // back on his feet, cursing
  back: 4, // walking back, lifting the bike, getting on
} as const;

/** Where a crash started and where rider and bike come down. */
export interface Wreck {
  readonly x: number;
  readonly p: number;
  readonly y: number;
  readonly course: number;
  readonly speed: number;
  readonly side: number; // 1 or -1: which way the bike falls
  readonly restX: number; // where the bike stops sliding, behind the rider
  readonly restP: number;
  readonly onX: number; // where the rider gets back on, on the road
  readonly onP: number;
  readonly heading: number; // of the road there: the way the ride goes on
  readonly landX: number; // where the rider touches down
  readonly landP: number;
  readonly riderX: number; // where he stops sliding
  readonly riderP: number;
  readonly riderLength: number; // meters from the crash to riderX, riderP
  readonly slideLength: number; // meters from the crash to restX, restP
}

export interface Ride {
  readonly time: number; // seconds since the first pedal stroke
  readonly started: boolean;
  readonly finished: boolean;
  readonly afterFinish: number; // seconds
  readonly finishSpeed: number; // on crossing the line
  readonly x: number;
  readonly p: number;
  readonly y: number;
  readonly vy: number;
  readonly gap: number; // height above the ground
  readonly airborne: boolean; // clearly left the ground and not yet landed
  readonly speed: number;
  readonly heading: number; // where the bike points
  readonly course: number; // where it travels; differs in a skid
  readonly steer: number; // -1..1, smoothed
  readonly lean: number; // -1..1, follows the steering, for the visuals
  readonly pitch: number;
  readonly effort: number; // 0..1, how hard the rider works
  readonly tuck: number; // 0..1, crouching against the wind
  readonly brace: number; // 0..1, leaning back to brake
  readonly float: number; // 0..1, standing on the pedals in the air
  readonly joy: number; // 0..1, arms up after the finish
  readonly wheel: number; // radians rolled
  readonly crank: number; // radians pedaled
  readonly offRoad: boolean;
  readonly jumpHeld: boolean;
  readonly jumpBuffer: number; // seconds a jump press stays valid
  readonly braking: boolean; // the rear wheel brakes on the ground
  readonly skid: boolean;
  readonly impact: number; // 0..1, landing force, decays
  readonly jumps: number; // so far
  readonly landings: number; // hard ones so far
  readonly hits: number; // obstacles hit so far
  readonly grace: number; // seconds until obstacles can hit again
  readonly struck: readonly Struck[]; // runners hit so far
  readonly water: boolean; // splashing through a puddle or loose snow
  readonly mud: boolean; // in mud or leaves (not snow, which drags as much)
  readonly ice: boolean; // sliding on ice
  readonly spin: number; // radians left of a spin on ice, 2π down to 0
  readonly spinWay: number; // 1 spins to the right, -1 to the left
  readonly spun: boolean; // spun on this patch of ice already
  readonly slide: number; // 0..1, how hard the tires slide; winter only
  readonly turbo: number; // seconds of BlueCow left
  readonly camHeading: number;
  readonly camSwing: number; // -1 left .. 1 right, follows the steering
  readonly camY: number;
  readonly camPitch: number;
  readonly shade: number; // 0..1, inside the forest
  readonly camFast: number; // 0..1, smoothed speed
  readonly rough: number; // seconds past the shoulder at CRASH_SPEED, unbroken
  readonly crash: number; // seconds into a crash; 0 when riding
  readonly crashStage: number; // one of CRASH_STAGE
  readonly crashes: number; // so far
  readonly wreck: Wreck | null; // the last crash
  /** m/s the fallen bike slides along the ground; 0 in the air or at rest. */
  readonly crashSlide: number;
  /** m/s the fallen rider slides along the ground; 0 in the air or at rest. */
  readonly crashRiderSlide: number;
}

const GRAVITY = 26;
const SLOPE_PULL = 11; // weak, because the slopes are exaggerated
const JUMP = 8;
// Per second. Letting go straightens up gently; steering the other way is quick.
const STEER_PRESS = 16;
const STEER_PRESS_FAST = 9;
const STEER_RELEASE = 3.3;
/** From the finish line to a full stop. */
export const STOP_SECONDS = 5.5;
// Radians per second at full steering when slow; a third of it at high speed.
const TURN_RATE = 2.8;
const TURN_SPEED = 19;
const CONTACT = 0.15; // below this gap the tires still grip
const BRAKE = 22; // m/s², on top of drag and slope
const MAX_HEADING = 1.3; // never turns back
const MUD_DRAG = 1.4; // per second, of the speed
const ICE_DRAG = 0.7; // per second: the wheels spin and the bike scrapes
const ICE_GRIP = 1.2; // per second the course follows the heading; 15 on gravel
// Winter tires hold at most WINTER_GRIP sideways, in m/s², up to GRIP_SPEED:
// a hard turn at speed slides wide, while a slower one grips as in summer.
// Faster, the grip falls smoothly toward GRIP_FLOOR: 15.1 at the top speed of
// 22 m/s on gravel, 10 at 30 m/s and 9.2 at a BlueCow's 39 m/s.
const WINTER_GRIP = 22;
const GRIP_SPEED = 12; // m/s
const GRIP_FLOOR = 9;
// Packed snow on single tracks holds full grip up to a higher speed.
const TRACK_GRIP_SPEED = 18; // m/s
const SNOW_TRACK_DRAG = 0.005; // air drag on packed snow; 0.006 on a summer track
const GRIP_FALL = 9.8; // m/s above GRIP_SPEED to lose half of the difference
const COURSE_RATE = 15; // per second the course follows the heading on gravel
// Course lag, in radians beyond what the grip holds, before the tires slide,
// and the lag over that for a full slide.
const SLIDE_LAG = 0.03;
const SLIDE_FULL = 0.25;
// Steering on ice at speed spins the bike once around, and costs speed.
const SPIN_SPEED = 9; // m/s
const SPIN_SECONDS = 0.6;
const SPIN_DRAG = 0.6; // per second, instead of ICE_DRAG: 30% over the spin
const SLOWED = {
  rabbit: 0.7,
  owl: 0.75,
  bear: 0.5,
  moose: 0.5,
  fan: 1,
  dog: 0.5, // as hard as a bear: a dog in the wheel stops you
};
/** A fan's BlueCow: an instant kick, then a higher top speed for a while. */
export const TURBO_SECONDS = 10;
const TURBO_KICK = 8; // m/s
const TURBO_POWER = 2.2; // times the pedaling
const TURBO_DRAG = 0.4; // times the air drag

// Reused, so that the hot loop allocates nothing.
const place: Place = { x: 0, y: 0, p: 0, heading: 0, tumble: 0 };

const approach = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

/**
 * The most sideways acceleration winter tires hold at a speed, in m/s², on
 * gravel or, with `track`, on the packed snow of a single track.
 */
export function winterGrip(speed: number, track = false): number {
  const from = track ? TRACK_GRIP_SPEED : GRIP_SPEED;
  const over = Math.max(0, speed - from) / GRIP_FALL;
  return GRIP_FLOOR + (WINTER_GRIP - GRIP_FLOOR) / (1 + over ** 4);
}

export function startRide(level: Level): Ride {
  const gravel = level.roads[0]!;
  const x = gravel.xAt(0);
  const y = level.groundAt(x, 0);
  return {
    time: 0,
    started: false,
    finished: false,
    afterFinish: 0,
    finishSpeed: 0,
    x,
    p: 0,
    y,
    vy: 0,
    gap: 0,
    airborne: false,
    speed: 0,
    heading: gravel.headingAt(0),
    course: gravel.headingAt(0),
    steer: 0,
    lean: 0,
    pitch: 0,
    effort: 0,
    tuck: 0,
    brace: 0,
    float: 0,
    joy: 0,
    wheel: 0,
    crank: 0,
    offRoad: false,
    jumpHeld: false,
    jumpBuffer: 0,
    braking: false,
    skid: false,
    impact: 0,
    jumps: 0,
    landings: 0,
    hits: 0,
    grace: 0,
    struck: [],
    water: false,
    mud: false,
    ice: false,
    spin: 0,
    spinWay: 1,
    spun: false,
    slide: 0,
    turbo: 0,
    camHeading: gravel.headingAt(0),
    camSwing: 0,
    camY: y,
    camPitch: 0,
    shade: 0,
    camFast: 0,
    rough: 0,
    crash: 0,
    crashStage: CRASH_STAGE.none,
    crashes: 0,
    wreck: null,
    crashSlide: 0,
    crashRiderSlide: 0,
  };
}

/** 0..1 after `time` of `seconds`: slowing down evenly, as by friction. */
const friction = (time: number, seconds: number) => {
  const u = Math.min(1, time / seconds);
  return 1 - (1 - u) * (1 - u);
};

/** 0..1: how far the bike has come from the crash to its resting spot. */
export const crashTravel = (crash: number): number =>
  friction(crash, BIKE_SLIDE_SECONDS);

/**
 * 0..1: how far the rider has come, flying and then sliding, from the crash
 * to where he stops, as he starts to get up.
 */
export const riderTravel = (crash: number): number =>
  friction(crash, CRASH_AT.rise * CRASH_TOTAL);

/** 0..1: how far the rider has carried the bike back onto the road. */
export function crashCarry(crash: number): number {
  const lift = CRASH_AT.lift * CRASH_TOTAL;
  const c = Math.max(
    0,
    Math.min(1, (crash - lift) / (0.7 * (CRASH_TOTAL - lift))),
  );
  return c * c * (3 - 2 * c);
}

/** m/s of the bike along the ground: 0 while it hops and once it stops. */
function bikeSlide(w: Wreck, crash: number): number {
  const end = BIKE_SLIDE_SECONDS;
  if (crash < BIKE_HOP || crash >= end) return 0;
  return 2 * w.slideLength / end * (1 - crash / end);
}

/** m/s of the rider along the ground: 0 while he flies and once he stops. */
function riderSlide(w: Wreck, crash: number): number {
  const end = CRASH_AT.rise * CRASH_TOTAL;
  if (crash < CRASH_AT.land * CRASH_TOTAL || crash >= end) return 0;
  return 2 * w.riderLength / end * (1 - crash / end);
}

function stageAt(crash: number): number {
  const t = crash / CRASH_TOTAL;
  return t < CRASH_AT.land
    ? CRASH_STAGE.thrown
    : t < CRASH_AT.up
    ? CRASH_STAGE.down
    : t < CRASH_AT.walk
    ? CRASH_STAGE.up
    : CRASH_STAGE.back;
}

/**
 * Throws the rider off, straight ahead: he flies a few meters and slides on.
 * The bike hops and slides after him, a few degrees toward the road, and
 * stops short of him. Both go further the faster the crash.
 */
function startCrash(r: Ride, level: Level): Ride {
  const road = level.nearestRoad(r.x, r.p);
  const lateral = (r.x - road.xAt(r.p)) * Math.cos(road.headingAt(r.p));
  const side = lateral < 0 ? -1 : 1; // away from the road
  const riderLength = clamp(r.speed * RIDER_TRAVEL, 9, 14);
  const fly = r.course + side * THROW_ASIDE;
  const riderX = r.x + Math.sin(fly) * riderLength;
  const riderP = r.p + Math.cos(fly) * riderLength;
  const far = riderLength * riderTravel(CRASH_AT.land * CRASH_TOTAL);
  const slideLength = riderLength - BIKE_SHORT;
  const skid = r.course - side * SLIDE_ASIDE;
  const restX = r.x + Math.sin(skid) * slideLength;
  const restP = r.p + Math.cos(skid) * slideLength;
  // Where the rider lifts the bike back onto the road
  const onRoad = level.nearestRoad(restX, restP);
  const heading = onRoad.headingAt(restP);
  const edge = Math.max(0, onRoad.halfWidth - 0.6);
  const onLateral = (restX - onRoad.xAt(restP)) * Math.cos(heading);
  // Straight across the road, to its edge
  const across = onLateral - clamp(onLateral, -edge, edge);
  const onX = restX - Math.cos(heading) * across;
  const onP = Math.min(restP + Math.sin(heading) * across, level.to - 100);
  return {
    ...r,
    speed: 0,
    crash: 1e-6,
    crashStage: CRASH_STAGE.thrown,
    crashes: r.crashes + 1,
    rough: 0,
    turbo: 0,
    wreck: {
      x: r.x,
      p: r.p,
      y: r.y,
      course: r.course,
      speed: r.speed,
      side,
      restX,
      restP,
      onX,
      onP,
      heading,
      landX: r.x + Math.sin(fly) * far,
      landP: r.p + Math.cos(fly) * far,
      riderX,
      riderP,
      riderLength,
      slideLength,
    },
    crashSlide: 0,
    crashRiderSlide: 0,
  };
}

/** A crash in progress: no control; the bike slides to its resting spot. */
function crashStep(r: Ride, w: Wreck, level: Level, dt: number): Ride {
  const crash = r.crash + dt;
  if (crash >= CRASH_TOTAL) { // back on the bike, slowly, along the road
    const y = level.groundAt(w.onX, w.onP);
    return {
      ...r,
      time: r.time + dt,
      x: w.onX,
      p: w.onP,
      y,
      vy: 0,
      gap: 0,
      speed: CRASH_RESUME_SPEED,
      heading: w.heading,
      course: w.heading,
      crash: 0,
      crashStage: CRASH_STAGE.none,
      crashSlide: 0,
      crashRiderSlide: 0,
      grace: 1,
    };
  }
  const f = crashTravel(crash);
  const carry = crashCarry(crash);
  const x = w.x + (w.restX - w.x) * f + (w.onX - w.restX) * carry;
  const p = w.p + (w.restP - w.p) * f + (w.onP - w.restP) * carry;
  const y = level.groundAt(x, p);
  const onto = level.nearestRoad(x, p);
  return {
    ...r,
    time: r.time + dt,
    x,
    p,
    y,
    vy: 0,
    gap: 0,
    airborne: false,
    speed: 0,
    steer: 0,
    lean: approach(r.lean, 0, 6, dt),
    pitch: approach(r.pitch, 0, 6, dt),
    effort: 0,
    tuck: 0,
    brace: 0,
    float: 0,
    impact: 0,
    jumpBuffer: 0,
    braking: false,
    skid: false,
    water: false,
    mud: false,
    ice: false,
    spin: 0,
    spun: false,
    slide: 0,
    turbo: 0,
    offRoad: Math.abs(x - onto.xAt(p)) * Math.cos(onto.headingAt(p)) >
      onto.halfWidth,
    camHeading: approach(r.camHeading, w.course, 2, dt),
    camSwing: approach(r.camSwing, 0, 3, dt),
    camY: approach(r.camY, y, 4, dt),
    camFast: approach(r.camFast, 0, 2, dt),
    // The wheels spin on freely, slowing down.
    wheel: r.wheel + w.speed * Math.exp(-crash / 1.2) * dt / WHEEL_RADIUS,
    crash,
    crashStage: stageAt(crash),
    crashSlide: bikeSlide(w, crash),
    crashRiderSlide: riderSlide(w, crash),
  };
}

/** Advances a whole frame in substeps of at most 1/120 s. */
export function advance(
  ride: Ride,
  input: Input,
  level: Level,
  dt: number,
): Ride {
  const steps = Math.ceil(dt * 120 - 1e-6);
  for (let i = 0; i < steps; i++) ride = step(ride, input, level, dt / steps);
  return ride;
}

function step(r: Ride, input: Input, level: Level, dt: number): Ride {
  const started = r.started || input.hard;
  if (!started) return r;
  if (r.crash > 0 && r.wreck) return crashStep(r, r.wreck, level, dt);
  const hard = input.hard && !r.finished;
  const grip = r.gap < CONTACT;

  const under = level.nearestRoad(r.x, r.p);

  // Steering at speed on ice starts one spin; meanwhile steering is ignored.
  const pressed = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const spinning = r.spin > 0;
  const spinNow = !spinning && r.ice && !r.spun && pressed !== 0 &&
    r.speed > SPIN_SPEED && !r.finished;
  const spin = spinNow
    ? Math.PI * 2
    : Math.max(0, r.spin - Math.PI * 2 / SPIN_SECONDS * dt);
  const spinWay = spinNow ? pressed : r.spinWay;

  // Steering
  const wanted = spinning || spinNow ? 0 : pressed;
  const fast = clamp((r.speed - 6) / 18, 0, 1);
  const press = STEER_PRESS + (STEER_PRESS_FAST - STEER_PRESS) * fast;
  const steer = approach(
    r.steer,
    wanted,
    wanted === 0 ? STEER_RELEASE : press,
    dt,
  );
  const skid = input.brake && grip && Math.abs(steer) > 0.2 && r.speed > 5;
  const turn = TURN_RATE / (1 + (r.speed / TURN_SPEED) ** 2) *
    Math.min(1, r.speed / 4) * (skid ? 1.6 : 1) * (grip ? 1 : 0.7);
  let heading = r.heading + steer * turn * dt;
  if (wanted === 0 && grip && !r.ice) { // forgiving: gently follows the road
    const assist = 0.8 * (1 - Math.abs(steer));
    heading = approach(heading, under.headingAt(r.p), assist, dt);
  }
  heading = clamp(heading, -MAX_HEADING, MAX_HEADING);
  // On ice the bike keeps sliding the way it went. Winter: less grip in hard
  // turns at speed, so the bike drifts wide unless the rider slows down.
  let course = grip
    ? approach(
      r.course,
      heading,
      r.ice ? ICE_GRIP : skid ? 2.5 : COURSE_RATE,
      dt,
    )
    : r.course;
  const winter = level.theme === "winter";
  const packed = under.kind === "track" && !r.offRoad;
  if (grip && winter && !r.ice && !skid) {
    const most = winterGrip(r.speed, packed) / Math.max(r.speed, 1) * dt;
    course = r.course + clamp(course - r.course, -most, most);
  }

  // Speed
  let speed = r.speed;
  const dirX = Math.sin(course), dirP = Math.cos(course);
  const ground = level.groundAt(r.x, r.p);
  const grade = clamp(
    level.groundAt(r.x + dirX, r.p + dirP) - ground,
    -0.6,
    0.6,
  );
  const turbo = r.finished ? 0 : Math.max(0, r.turbo - dt);
  const power = turbo > 0 ? TURBO_POWER : 1;
  if (grip) {
    if (hard && !r.ice && !spinning) {
      speed += Math.min(7, 90 / Math.max(speed, 1)) * power * dt;
    }
    if (input.brake) speed -= BRAKE * dt;
    if (r.offRoad) speed -= speed * 0.22 * dt;
    speed -= (0.4 + SLOPE_PULL * grade) * dt;
  }
  // Packed single track rolls faster than loose gravel, packed snow faster still.
  const drag = (packed ? winter ? SNOW_TRACK_DRAG : 0.006 : 0.0075) *
    (turbo > 0 ? TURBO_DRAG : 1);
  speed = Math.max(0, speed - drag * speed * speed * dt);

  // After the finish the bike rolls out, and stops after an exact time.
  const afterFinish = r.finished ? r.afterFinish + dt : 0;
  if (r.finished) {
    const left = Math.max(0, 1 - afterFinish / STOP_SECONDS);
    speed = r.finishSpeed * left * Math.sqrt(left);
  }

  // Movement
  let x = r.x + dirX * speed * dt;
  const p = Math.min(r.p + dirP * speed * dt, level.to - 100);
  const road = level.boundingRoad(x, p);
  const roadHeading = road.headingAt(p);
  const cos = Math.cos(roadHeading);
  const lateral = (x - road.xAt(p)) * cos;
  const limit = road.halfWidth + road.verge;
  if (Math.abs(lateral) > limit) { // slide along the edge of the playable strip
    x = road.xAt(p) + Math.sign(lateral) * limit / cos;
    if ((course - roadHeading) * lateral > 0) {
      course = approach(course, roadHeading, 8, dt);
      heading = approach(heading, roadHeading, 8, dt);
    }
    speed -= speed * dt;
  }

  // Height: always ballistic, and the ground pushes back. Crests throw the bike.
  const newGround = level.groundAt(x, p);
  const groundVy = (newGround - ground) / dt;
  let vy = r.vy - GRAVITY * dt;
  let y = r.y + vy * dt;
  let impact = Math.max(0, r.impact - 3.5 * dt);
  let { jumps, landings, airborne } = r;
  if (y <= newGround) {
    const force = clamp((groundVy - vy - 2) / 8, 0, 1);
    if (airborne && force > 0) {
      impact = Math.max(impact, force);
      landings++;
    }
    airborne = false;
    y = newGround;
    vy = Math.max(vy, groundVy);
  }
  let jumpBuffer = input.jump && !r.jumpHeld
    ? 0.12
    : Math.max(0, r.jumpBuffer - dt);
  if (jumpBuffer > 0 && y - newGround < CONTACT) {
    vy = Math.max(vy, groundVy) + JUMP;
    jumpBuffer = 0;
    jumps++;
  }
  const gap = y - newGround;
  if (gap > 0.3) airborne = true;

  // Obstacles cost speed, kick the bike up and spill the BlueCow.
  let boost = turbo;
  let { hits } = r;
  let grace = Math.max(0, r.grace - dt);
  if (grace === 0) {
    for (const o of level.obstacles) {
      if (Math.abs(o.p - p) > 1) continue;
      const reach = o.radius + 0.25;
      if ((o.x - x) ** 2 + (o.p - p) ** 2 < reach * reach && gap < o.radius) {
        hits++;
        grace = 0.5;
        speed *= 0.55;
        boost = 0;
        vy += 3;
        break;
      }
    }
  }

  // Runners: each can be hit once, and then gets out of the way.
  let { struck } = r;
  for (let i = 0; i < level.runners.length; i++) {
    const runner = level.runners[i]!;
    // Dogs run circles of up to 5 meters around their p.
    if (runner.p < p - 9) continue;
    if (runner.p > p + 9) break; // sorted by p
    if (struck.some((s) => s.index === i)) continue;
    placeRunner(place, level, runner, p, undefined, r.time);
    const reach = runner.radius + 0.3;
    const high = y - place.y + runner.height;
    if (
      (place.x - x) ** 2 + (place.p - p) ** 2 < reach * reach &&
      high < TALL[runner.kind] && high > -1
    ) {
      struck = [...struck, { index: i, time: r.time, p, speed, course }];
      speed *= SLOWED[runner.kind];
      vy += 2;
      if (runner.kind !== "fan") boost = 0;
      else if (!r.finished) {
        boost = TURBO_SECONDS;
        speed += TURBO_KICK;
      }
    }
  }

  // Water splashes for free; mud and leaf piles drag; loose snow splashes and
  // drags like mud; ice slides.
  let water = false, mud = false, snow = false, ice = false;
  if (gap < CONTACT) {
    const gravel = level.roads[0]!;
    const lateral = (x - gravel.xAt(p)) * Math.cos(gravel.headingAt(p));
    for (const patch of level.patches) {
      if (Math.abs(patch.p - p) > patch.halfLength) continue;
      const along = (p - patch.p) / patch.halfLength;
      const across = (lateral - patch.lateral) / patch.halfWidth;
      if (along * along + across * across < 1) {
        if (patch.kind === "water") water = true;
        else if (patch.kind === "snow") water = snow = true;
        else if (patch.kind === "ice") ice = true;
        else mud = true; // mud or leaves
      }
    }
  }
  if ((mud || snow) && !r.finished) speed -= speed * MUD_DRAG * dt;
  if (mud || snow) boost = 0; // mud and snow spill the BlueCow too
  if (spin > 0) speed -= speed * SPIN_DRAG * dt;
  else if (ice && !r.finished) speed -= speed * ICE_DRAG * dt;

  const onto = level.nearestRoad(x, p);
  const offRoad = Math.abs(x - onto.xAt(p)) * Math.cos(onto.headingAt(p)) >
    onto.halfWidth;
  // The average over a stretch, so that single ramps do not swing the camera.
  const slopeAhead = Math.atan(
    (level.groundAt(onto.xAt(p + 16), p + 16) -
      level.groundAt(onto.xAt(p - 8), p - 8)) / 24,
  );
  const finished = r.finished || p >= level.length;
  // Winter: the tires slide while the course lags the heading by more than
  // the grip holds, harder with more lag and speed. Ice slides at any lag.
  let slide = 0;
  if (winter && gap < CONTACT && !skid && !finished) {
    const lag = Math.abs(heading - course);
    const held = ice
      ? 0
      : winterGrip(speed, packed) / (COURSE_RATE * Math.max(speed, 1));
    slide = spin > 0 ? 1 : clamp((lag - held - SLIDE_LAG) / SLIDE_FULL, 0, 1) *
      clamp((speed - 3) / 15, 0, 1);
  }
  const pitchWanted = gap < CONTACT
    ? Math.atan(grade)
    : clamp(vy / Math.max(speed, 8), -0.7, 0.7);
  // Past the shoulder too fast for too long: the next touch of the ground
  // crashes.
  const rough = Math.abs(x - onto.xAt(p)) * Math.cos(onto.headingAt(p)) >
        onto.halfWidth + CRASH_SHOULDER && speed >= CRASH_SPEED && !finished
    ? r.rough + dt
    : 0;
  const next: Ride = {
    time: r.finished ? r.time : r.time + dt,
    afterFinish,
    finishSpeed: r.finished ? r.finishSpeed : speed,
    started,
    finished,
    x,
    p,
    y,
    vy,
    gap,
    airborne,
    speed,
    heading,
    course,
    steer,
    // A second stage, so that the return also starts softly.
    lean: approach(r.lean, steer, wanted === 0 ? 7 : STEER_PRESS, dt),
    pitch: approach(r.pitch, pitchWanted, 10, dt),
    effort: approach(r.effort, hard ? 1 : 0, 5, dt),
    tuck: approach(r.tuck, clamp((speed - 11) / 13, 0, 1), 3, dt),
    brace: approach(r.brace, input.brake && grip ? 1 : 0, 7, dt),
    float: approach(r.float, airborne ? 1 : 0, 9, dt),
    joy: approach(r.joy, finished ? 1 : 0, 4, dt),
    wheel: r.wheel + speed * dt / WHEEL_RADIUS,
    crank: r.crank + (hard ? 13 : 0) * dt,
    offRoad,
    jumpHeld: input.jump,
    jumpBuffer,
    braking: input.brake && grip,
    skid,
    impact,
    jumps,
    landings,
    hits,
    grace,
    struck,
    water,
    mud,
    ice,
    spin,
    spinWay,
    // Once per patch: leaving the ice allows a new spin on the next one.
    spun: ice && (r.spun || spinNow),
    slide,
    turbo: boost,
    camHeading: approach(r.camHeading, course, 5, dt),
    // Follows the lean, which is already smooth, so it starts and stops softly.
    camSwing: approach(
      r.camSwing,
      clamp(1.15 * r.lean, -1, 1) * Math.min(1, speed / 12),
      5,
      dt,
    ),
    camY: approach(r.camY, y, 9, dt),
    camPitch: approach(r.camPitch, slopeAhead, 4, dt),
    shade: approach(
      r.shade,
      onto.kind === "track" ? level.forestAt(p) : 0.25 * level.forestAt(p),
      1.5,
      dt,
    ),
    camFast: approach(r.camFast, clamp((speed - 5) / 22, 0, 1), 3, dt),
    rough,
    crash: 0,
    crashStage: CRASH_STAGE.none,
    crashes: r.crashes,
    wreck: r.wreck,
    crashSlide: 0,
    crashRiderSlide: 0,
  };
  return rough >= CRASH_SECONDS && gap < CONTACT
    ? startCrash(next, level)
    : next;
}

/**
 * A cheat for testing the finish: the bike jumps ahead to `meters` before the
 * line, on the middle of the gravel, at a good speed. The clock keeps running
 * from where it was.
 */
export function skipToFinish(ride: Ride, level: Level, meters = 250): Ride {
  if (ride.finished) return ride;
  const p = Math.max(ride.p, level.length - meters);
  const gravel = level.roads[0]!;
  const x = gravel.xAt(p);
  const y = level.groundAt(x, p);
  const heading = gravel.headingAt(p);
  return {
    ...ride,
    started: true,
    x,
    p,
    y,
    vy: 0,
    gap: 0,
    airborne: false,
    speed: Math.max(ride.speed, 14),
    heading,
    course: heading,
    steer: 0,
    lean: 0,
    grace: 1,
    water: false,
    mud: false,
    ice: false,
    spin: 0,
    spun: false,
    slide: 0,
    camHeading: heading,
    camSwing: 0,
    camY: y,
    shade: 0,
    rough: 0,
    crash: 0,
    crashStage: CRASH_STAGE.none,
    crashSlide: 0,
    crashRiderSlide: 0,
  };
}
