import {
  BODY_PARTS,
  type Camera,
  CRANK_HEIGHT,
  DUST_COUNT,
  DUSTS,
  type FrameState,
  type Level,
  type Pose,
  RUNNER_COUNT,
  STREAK_COUNT,
  WHEEL_BASE,
  WHEEL_RADIUS,
} from "../contracts.ts";
import { PHOTO_ANGLE, poseBody, restLean, rock } from "./body.ts";
import { createRandom } from "./random.ts";
import { type Place, placeRunner } from "./runners.ts";
import { type Ride, STOP_SECONDS, TURBO_SECONDS } from "./ride.ts";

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
});

const NEAR = 5; // meters from the camera where dust starts to shrink
const WATER = DUSTS.indexOf("water");
const MUD = DUSTS.indexOf("mud");
const RUSH = 45; // m/s that speed lines add in turbo
const BURST_SECONDS = 2; // of turbo speed lines at full strength
const BURST_FADE = 0.8; // seconds to fade back to normal lines
const OWL_SCALE = 1.7; // big, so that a swooping owl is easy to see
const STREAK_FAR = 110; // meters ahead where speed lines appear
const SWING_ANGLE = 15 * Math.PI / 180; // around the rider, in a turn
const ORBIT_START = 1; // seconds after the finish; ends as the rider stops
const ORBIT_ANGLE = Math.PI + PHOTO_ANGLE; // from behind, around the left and front

/** Smooth from 0 to 1, with a soft start and stop. */
const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

/** Returns a function that fills and returns one reused FrameState. */
export function createFramer(
  level: Level,
): (ride: Ride, time: number) => FrameState {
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
  let cloudDebt = 0, chipDebt = 0, wetDebt = 0;

  /** One mote from the back tire, carried along by part of its speed. */
  function emit(
    ride: Ride,
    surface: number,
    chip: boolean,
    size: number,
    carry: number,
    spray: number,
    lift: number,
  ): void {
    const pool = pools[surface]!;
    const d = pool[next[surface]!]!;
    next[surface] = (next[surface]! + 1) % DUST_COUNT;
    const sin = Math.sin(ride.course), cos = Math.cos(ride.course);
    // In a skid the back wheel slides out and throws to the outside.
    const out = ride.skid ? Math.sign(ride.course - ride.heading) : 0;
    const side = spread(spray) + out * spray * (0.5 + random());
    d.age = 0;
    d.chip = chip;
    d.size = size * (0.6 + 0.8 * random());
    d.rate = chip ? 1.1 + random() * 0.6 : 0.75 + random() * 0.5;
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

  function updateDust(ride: Ride, dt: number): void {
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
      // The bite of the brake: a burst before the trail.
      for (let i = 0; i < 14; i++) {
        emit(ride, surface, false, 0.4, 0.3, 5, 1.2);
        emit(ride, surface, true, 0.1, 0.55, 3.5, 5);
      }
    }
    const fast = Math.min(1, ride.speed / 25);
    if (braking) {
      cloudDebt += dt * (20 + 50 * fast) * (ride.skid ? 1.4 : 1);
      chipDebt += dt * (8 + 22 * fast) * (ride.skid ? 1.6 : 1);
    } else if (grounded && ride.speed > 8) {
      cloudDebt += dt * (ride.skid ? 60 : ride.offRoad ? 30 : 18);
    }
    for (; cloudDebt >= 1; cloudDebt--) {
      if (braking) {
        emit(ride, surface, false, 0.3 + 0.3 * fast, 0.25, 4.5, 1);
      } else {
        emit(ride, surface, false, 0.28, 0.5, ride.skid ? 4 : 2, 1.5);
      }
    }
    for (; chipDebt >= 1; chipDebt--) {
      emit(ride, surface, true, 0.09, 0.55, 3.5, 3 + 3 * fast);
    }

    // Water: a huge splash on the way in, and spray all the way through.
    if (ride.water && !last.water) {
      for (let i = 0; i < 40; i++) {
        emit(ride, WATER, true, 0.22, 0.45, 9, 9 + 5 * fast);
        if (i % 2 === 0) emit(ride, WATER, false, 0.8, 0.35, 6, 3.5);
      }
    }
    // Mud: explodes in all directions on the way in, then keeps flying.
    if (ride.mud && !last.mud) {
      for (let i = 0; i < 22; i++) {
        emit(ride, MUD, true, 0.2, 0.15, 9, 7);
        if (i % 3 === 0) emit(ride, MUD, false, 0.45, 0.2, 5, 2);
      }
    }
    if ((ride.water || ride.mud) && ride.speed > 1) {
      wetDebt += dt * (35 + 55 * fast);
    }
    for (; wetDebt >= 1; wetDebt--) {
      if (ride.water) {
        emit(ride, WATER, true, 0.18, 0.4, 6, 5 + 5 * fast);
        if (wetDebt % 3 < 1) emit(ride, WATER, false, 0.55, 0.3, 4, 2.5);
      } else if (ride.mud) emit(ride, MUD, true, 0.14, 0.25, 6, 4 + 2 * fast);
    }

    for (const pool of pools) {
      for (const d of pool) {
        if (d.age >= 1) {
          d.scale = 0;
          continue;
        }
        d.age = Math.min(1, d.age + dt * d.rate);
        const drag = Math.exp(-(d.chip ? 0.5 : 2.4) * dt);
        d.vx *= drag;
        d.vz *= drag;
        // Stones fall; clouds slow down and drift up.
        d.vy = d.chip ? d.vy - 9.8 * dt : d.vy * drag + 0.25 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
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

  const last = {
    time: 0,
    landings: 0,
    braking: false,
    water: false,
    mud: false,
  };
  const frame = {
    time: 0,
    shade: 0,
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
    ],
  };

  return (ride, time) => {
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
    updateRunners(ride);

    const rest = restLean(ride);
    const roll = rest - ride.lean * Math.min(0.75, ride.speed * 0.04);
    const sway = rock(ride);
    const place = (part: typeof shadow, partRoll: number) => {
      part.x = ride.x;
      part.y = ride.y;
      part.z = -ride.p;
      part.yaw = -ride.heading;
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
    shadow.x = ride.x;
    shadow.y = ride.y - ride.gap + 0.04;
    shadow.z = -ride.p;
    shadow.yaw = -ride.heading;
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
    const back = 5.6 - ride.camFast * 0.8; // closer when fast, as the view widens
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
        mix(2.7 - 0.5 * ride.camFast - dip - back * slope, 1.5),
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
    return frame;
  };
}
