import {
  BODY_PARTS,
  type Camera,
  CRANK_HEIGHT,
  DUST_COUNT,
  type FrameState,
  type Level,
  type Pose,
  STREAK_COUNT,
  WHEEL_BASE,
  WHEEL_RADIUS,
} from "../contracts.ts";
import { PHOTO_ANGLE, poseBody, restLean, rock } from "./body.ts";
import { createRandom } from "./random.ts";
import { type Ride, STOP_SECONDS } from "./ride.ts";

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

  // Two pools of dust: gravel colored, then dirt colored.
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
  const pools = [motes(), motes()];
  const next = [0, 0];
  let cloudDebt = 0, chipDebt = 0;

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
  }));

  function updateStreaks(ride: Ride): void {
    const strength = Math.max(0, ride.camFast - 0.55) / 0.45;
    const sin = Math.sin(ride.course), cos = Math.cos(ride.course);
    for (const s of streaks) {
      const ahead = (s.x - ride.x) * sin + (-s.z - ride.p) * cos;
      if (ahead < -6 || ahead > 60) {
        const distance = 12 + random() * 35;
        // Beside the road, so that the view ahead stays clear.
        const side = (random() < 0.5 ? -1 : 1) * (3 + random() * 4);
        s.x = ride.x + sin * distance + cos * side;
        s.z = -(ride.p + cos * distance - sin * side);
        s.y = ride.y + ride.pitch * distance + 0.5 + random() * 3.5;
        s.yaw = -ride.course;
        s.pitch = ride.pitch;
      }
      s.scale = strength;
    }
  }

  const last = { time: 0, landings: 0, braking: false };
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
      ...pools[0]!,
      ...pools[1]!,
      ...streaks,
    ],
  };

  return (ride, time) => {
    // A restart moves time backward.
    updateDust(ride, Math.max(0, ride.time - last.time));
    updateStreaks(ride);
    frame.time = time;
    frame.shade = ride.shade;
    last.time = ride.time;
    last.landings = ride.landings;
    last.braking = ride.braking && ride.speed > 1.5;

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
    return frame;
  };
}
