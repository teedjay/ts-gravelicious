import {
  ARM,
  BODY_PARTS,
  CRANK_LENGTH,
  type FrameState,
  type Input,
  LEG,
  type Level,
  type Pose,
  type Road,
  TORSO,
} from "../src/contracts.ts";
import { createFramer } from "../src/game/frame.ts";
import { createFpsCounter } from "../src/game/fps.ts";
import { createLevel } from "../src/game/level.ts";
import { advance, type Ride, startRide } from "../src/game/ride.ts";
import { type Mat4, model } from "../src/gpu/matrix.ts";
import { assert } from "./assert.ts";

const IDLE: Input = {
  hard: false,
  easy: false,
  left: false,
  right: false,
  brake: false,
  jump: false,
};
const DT = 1 / 60;

/** Pedals hard and steers along the gravel, or along tracks where there are any. */
function autopilot(
  ride: Ride,
  level: Level,
  pick?: (tracks: Road[]) => Road,
): Input {
  const p = ride.p + (5 + ride.speed * 0.35) * Math.cos(ride.heading);
  const tracks = level.roads.filter((r) =>
    r.kind === "track" && p > r.from && p < r.to
  );
  const road = pick && tracks.length > 0 ? pick(tracks) : level.roads[0]!;
  const error = Math.atan2(road.xAt(p) - ride.x, p - ride.p) - ride.heading;
  return { ...IDLE, hard: true, left: error < -0.07, right: error > 0.07 };
}

function finish(level: Level, pick?: (tracks: Road[]) => Road) {
  let ride = startRide(level);
  let air = 0, off = 0, onTrack = 0;
  for (let i = 0; i < 240 * 60 && !ride.finished; i++) {
    ride = advance(ride, autopilot(ride, level, pick), level, DT);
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

Deno.test("roads stay forward, smooth and mostly downhill over many seeds", () => {
  for (let seed = 0; seed < 100; seed++) {
    const level = createLevel(seed);
    const gravel = level.roads[0]!;
    const heightAt = (p: number) => level.groundAt(gravel.xAt(p), p);
    assert(heightAt(0) - heightAt(level.length) > 350, `Seed ${seed} too flat`);
    for (const road of level.roads) {
      const to = Math.min(road.to, level.length);
      for (let p = Math.max(road.from, 0); p < to; p += 2) {
        const heading = road.headingAt(p);
        assert(Math.abs(heading) < 1.15, `Seed ${seed} turns back at ${p}`);
        const bend = Math.abs(road.headingAt(p + 2) - heading) / 2 *
          Math.cos(heading);
        assert(
          bend < 0.06,
          `Seed ${seed} ${road.kind} too sharp at ${p}: ${bend}`,
        );
      }
    }
  }
});

Deno.test("every track leaves the gravel and joins it again, apart in between", () => {
  for (let seed = 0; seed < 100; seed++) {
    const level = createLevel(seed);
    const gravel = level.roads[0]!;
    const tracks = level.roads.slice(1);
    assert(new Set(tracks.map((t) => t.from)).size >= 4, `Seed ${seed}: forks`);
    for (const track of tracks) {
      assert(track.from > 50 && track.to < level.length - 50);
      for (const p of [track.from, track.to]) {
        assert(
          Math.abs(track.xAt(p) - gravel.xAt(p)) < 1,
          `Seed ${seed} at ${p}`,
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
          assert(gap > 8, `Seed ${seed}: ${gap} m between roads at ${p}`);
        }
      }
    }
  }
});

Deno.test("nothing grows where a bike can ride, and forest walls line the tracks", () => {
  for (let seed = 0; seed < 10; seed++) {
    const level = createLevel(seed);
    const trees = level.props.filter((prop) => prop.kind === "tree");
    const people = level.props.filter((prop) =>
      ["fan", "family", "flag", "fence"].includes(prop.kind)
    );
    assert(people.length > 100, `Seed ${seed}: only ${people.length} people`);
    for (const { x, p } of [...trees, ...people]) {
      const road = level.boundingRoad(x, p);
      const d = Math.abs(x - road.xAt(p)) * Math.cos(road.headingAt(p));
      assert(
        d > road.halfWidth + road.verge + 0.3,
        `Seed ${seed}: blocked at ${p}`,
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
        assert(wall.length > (to - from) * 0.9, `Seed ${seed}: thin forest`);
      }
    }
  }
});

Deno.test("the ground has no cliffs where a bike can ride", () => {
  for (let seed = 0; seed < 10; seed++) {
    const level = createLevel(seed);
    for (let p = 0; p < level.length; p += 3) {
      const center = level.roads[0]!.xAt(p);
      for (let x = center - 50; x < center + 50; x += 0.5) {
        const step = Math.abs(
          level.groundAt(x + 0.01, p) - level.groundAt(x, p),
        );
        assert(step < 0.02, `Seed ${seed}: step of ${step} at ${x}, ${p}`);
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
  for (let seed = 1; seed <= 20; seed++) {
    const level = createLevel(seed);
    for (const pick of choices) {
      const { ride, air, off, onTrack } = finish(level, pick);
      assert(ride.finished, `Seed ${seed} stuck at ${ride.p}`);
      assert(ride.time > 80 && ride.time < 160, `Seed ${seed}: ${ride.time} s`);
      assert(ride.landings >= 5, `Seed ${seed}: ${ride.landings} landings`);
      assert(air > 2, `Seed ${seed}: ${air} s of air`);
      assert(off < 12, `Seed ${seed}: ${off} s off the road`);
      assert(!pick || onTrack > 25, `Seed ${seed}: ${onTrack} s on tracks`);
    }
  }
});

Deno.test("tracks are faster than gravel when ridden cleanly", () => {
  let saved = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const level = { ...createLevel(seed), obstacles: [] };
    const gravel = finish(level).ride.time;
    const track = finish(level, (tracks) => tracks[0]!).ride.time;
    saved += gravel - track;
  }
  assert(saved / 10 > 4, `Only ${saved / 10} s faster on average`);
});

Deno.test("hard pedaling beats easy pedaling, which beats rolling", () => {
  const level = createLevel(1);
  const moving = run(startRide(level), level, { ...IDLE, hard: true }, 2);
  const hard = run(moving, level, { ...IDLE, hard: true }, 2);
  const easy = run(moving, level, { ...IDLE, easy: true }, 2);
  const roll = run(moving, level, IDLE, 2);
  const brake = run(moving, level, { ...IDLE, brake: true }, 2);
  assert(hard.speed > easy.speed && easy.speed > roll.speed);
  assert(roll.speed > brake.speed && roll.crank === moving.crank);
});

Deno.test("nothing happens before the first pedal stroke", () => {
  const level = createLevel(1);
  const ride = run(startRide(level), level, IDLE, 1);
  assert(ride.time === 0 && ride.p === 0);
});

Deno.test("steering follows the keys", () => {
  const level = createLevel(1);
  const moving = run(startRide(level), level, { ...IDLE, hard: true }, 1);
  assert(run(moving, level, { ...IDLE, right: true }, 0.5).x > moving.x);
  assert(run(moving, level, { ...IDLE, left: true }, 0.5).x < moving.x);
});

Deno.test("full steering turns much less at high speed than at low speed", () => {
  const level = createLevel(1);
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
  const level = createLevel(1);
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
  const level = createLevel(1);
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
    part(frameOf(run(ride, level, { ...IDLE, easy: true }, 1), 0), "torso")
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
  const level = createLevel(1);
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
    const level = { ...createLevel(seed), obstacles: [] };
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
  const level = createLevel(1);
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
  const level = createLevel(1);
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
  const level = createLevel(1);
  let ride = run(startRide(level), level, { ...IDLE, easy: true }, 1);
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
  const level = createLevel(1);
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
