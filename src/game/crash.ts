// How a crash looks: the rider somersaults ahead, lands, rolls onto his back
// and slides on; the bike hops once and slides after him on its side,
// stopping short of him. Times follow CRASH_AT; positions come from the Wreck.
import { type Level, type Pose } from "../contracts.ts";
import {
  blendPosture,
  type BodyPose,
  posePosture,
  type Posture,
  posture,
  seated,
} from "./body.ts";
import {
  BIKE_HOP,
  CRASH_AT,
  CRASH_TOTAL,
  crashTravel,
  type Ride,
  riderTravel,
  type Wreck,
} from "./ride.ts";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const FLIP = 3.5 * Math.PI; // forward, head over heels, onto his back
const TUMBLE_SECONDS = 0.95; // from the crash
const ARC = 0.5; // meters the rider hops over the straight line
const HIP = 0.95; // the hips over the ground, standing: the body's pivot
const LYING = 0.2; // the hips over the ground, lying
const BIKE_MIDDLE = 0.5; // the bike's pivot over the ground, upright
const BIKE_HOP_HEIGHT = 0.7; // meters, at 22 m/s
const BIKE_SPIN = Math.PI / 2; // the bike turns across as it hops
const BIKE_SPIN_ON = 0.35 * Math.PI; // and on, as it slides
const BESIDE = 0.7; // meters left of the bike, where the rider picks it up

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/** The shortest turn from one heading to another. */
const turnTo = (from: number, to: number, w: number) =>
  from + (Math.atan2(Math.sin(to - from), Math.cos(to - from))) * w;

/** Places a part so that its local point (0, lift, 0) lands on (x, y, z). */
function pivot(
  part: Mutable<Pose>,
  x: number,
  y: number,
  z: number,
  lift: number,
): void {
  const cy = Math.cos(part.yaw), sy = Math.sin(part.yaw);
  const cp = Math.cos(part.pitch), sp = Math.sin(part.pitch);
  const cr = Math.cos(part.roll), sr = Math.sin(part.roll);
  // The local up axis, as in the model matrix
  part.x = x - lift * (-cy * sr + sy * sp * cr);
  part.y = y - lift * (cp * cr);
  part.z = z - lift * (sy * sr + cy * sp * cr);
}

/** Returns a function that poses bike and rider in a crash. */
export function createCrash(level: Level) {
  const pose = posture(), other = posture();

  /** A standing posture; `walk` swings the legs and arms at phase `step`. */
  function stand(out: Posture, walk: number, step: number): void {
    out.hipY = HIP + 0.03 * walk * Math.abs(Math.cos(step));
    out.hipZ = 0;
    out.lean = 0.08 + 0.1 * walk;
    out.head = 0.05;
    for (let k = 0; k < 2; k++) {
      const side = k === 0 ? 1 : -1;
      const swing = Math.sin(step) * side * walk;
      out.feet[3 * k] = side * 0.12;
      out.feet[3 * k + 1] = 0.07 +
        0.12 * walk * Math.max(0, side * Math.cos(step));
      out.feet[3 * k + 2] = -0.3 * swing;
      out.hands[3 * k] = side * 0.27;
      out.hands[3 * k + 1] = HIP - 0.02;
      out.hands[3 * k + 2] = 0.05 + 0.22 * swing;
    }
  }

  /** Knees to the chest, hands on the shins. */
  function tuck(out: Posture): void {
    out.hipY = HIP;
    out.hipZ = 0;
    out.lean = 1.1;
    out.head = 0.4;
    for (let k = 0; k < 2; k++) {
      const side = k === 0 ? 1 : -1;
      out.feet[3 * k] = side * 0.14;
      out.feet[3 * k + 1] = HIP - 0.25;
      out.feet[3 * k + 2] = -0.3;
      out.hands[3 * k] = side * 0.24;
      out.hands[3 * k + 1] = HIP + 0.05;
      out.hands[3 * k + 2] = -0.42;
    }
  }

  /** Stretched out like a starfish, arms over the head. */
  function sprawl(out: Posture, twitch: number): void {
    out.hipY = HIP;
    out.hipZ = 0;
    out.lean = -0.05;
    out.head = -0.3;
    for (let k = 0; k < 2; k++) {
      const side = k === 0 ? 1 : -1;
      out.feet[3 * k] = side * 0.3;
      out.feet[3 * k + 1] = 0.08 + 0.1 * twitch * (k === 0 ? 1 : 0);
      out.feet[3 * k + 2] = 0.05;
      out.hands[3 * k] = side * 0.6;
      out.hands[3 * k + 1] = HIP + 0.56 + 0.3 + 0.08 * twitch;
      out.hands[3 * k + 2] = 0;
    }
  }

  /**
   * Poses the four bike parts (frame, crank, wheels) and the body parts for
   * a crash `ride.crash` seconds old. The wheels' spin is left to the caller.
   */
  return (
    ride: Ride,
    w: Wreck,
    bike: readonly Mutable<Pose>[],
    body: readonly BodyPose[],
  ): void => {
    const t = ride.crash;
    const at = (stage: number) => stage * CRASH_TOTAL;
    const lift = at(CRASH_AT.lift);
    const speedy = Math.max(0.8, Math.min(1.4, w.speed / 22));

    // The bike: one hop end over end, falling onto its side, then a slide
    // that turns it further as friction slows it, until lifted.
    const hop = Math.min(1, t / BIKE_HOP);
    const after = crashTravel(BIKE_HOP);
    const sliding = Math.max(0, (crashTravel(t) - after) / (1 - after));
    let pitch = -2 * Math.PI * (1 - (1 - hop) ** 2);
    let roll = w.side * Math.PI / 2 * smooth(hop) +
      0.12 * Math.sin(t * 13) * (1 - sliding) * hop;
    let yaw = -(w.course +
      w.side * (BIKE_SPIN * smooth(crashTravel(t) / after) +
          BIKE_SPIN_ON * sliding));
    const up = smooth((t - lift) / ((CRASH_TOTAL - lift) * 0.5));
    if (up > 0) {
      pitch = 0;
      roll *= 1 - up;
      yaw = -turnTo(-yaw, w.heading, up);
    }
    const middle = BIKE_MIDDLE - 0.28 * Math.abs(Math.sin(roll)) +
      4 * BIKE_HOP_HEIGHT * speedy * hop * (1 - hop);
    for (const part of bike) {
      part.yaw = yaw;
      part.pitch = pitch;
      part.roll = roll;
      pivot(part, ride.x, ride.y + middle, -ride.p, BIKE_MIDDLE);
    }

    // The rider
    const land = at(CRASH_AT.land), rise = at(CRASH_AT.rise);
    const stood = at(CRASH_AT.up), walk = at(CRASH_AT.walk);
    const flight = Math.atan2(w.riderX - w.x, w.riderP - w.p);
    const rightX = Math.cos(w.heading), rightP = -Math.sin(w.heading);
    const besideX = w.restX - BESIDE * rightX;
    const besideP = w.restP - BESIDE * rightP;
    const back = Math.atan2(besideX - w.riderX, besideP - w.riderP);
    const travel = riderTravel(t);
    let x = w.x + (w.riderX - w.x) * travel;
    let p = w.p + (w.riderP - w.p) * travel;
    const ground = level.groundAt(x, p);
    let y = ground + HIP;
    let heading = flight, flip = 0;
    if (t < stood) {
      // A short, low hop off the bike, tumbling head over heels on through
      // the touchdown and onto his back; then a slide on it to a stop, a
      // twitch, and up onto his feet.
      const s = Math.min(1, t / land);
      const tumble = Math.min(1, t / TUMBLE_SECONDS);
      const q = smooth((t - rise) / (stood - rise));
      flip = -FLIP * (1 - (1 - tumble) ** 2) - q * Math.PI / 2;
      // The hips ride high while the body stands on its head or feet.
      const tall = LYING + (HIP - LYING) * Math.abs(Math.cos(flip));
      const start = w.y + HIP - (ground + HIP); // where he leaves the saddle
      y = ground + Math.max(tall, HIP * Math.sin(q * Math.PI / 2)) +
        start * (1 - s) + 4 * ARC * speedy * s * (1 - s);
      seated(pose, ride.crank);
      tuck(other);
      blendPosture(pose, other, smooth(t / 0.08));
      sprawl(other, Math.max(0, Math.sin((t - land) * 14)) * (1 - q));
      blendPosture(pose, other, smooth((tumble - 0.75) / 0.25));
      stand(other, 0, 0);
      blendPosture(pose, other, q);
    } else if (t < walk) {
      // Up and cursing: a fist shaken at the sky, while turning to the bike.
      const q = (t - stood) / (walk - stood);
      heading = turnTo(flight, back, smooth(q * 1.5));
      stand(pose, 0, 0);
      const shake = Math.sin(t * 34);
      const fist = smooth(q * 4) * (1 - smooth((q - 0.8) / 0.2));
      pose.hands[0]! += (0.22 - pose.hands[0]!) * fist;
      pose.hands[1]! += (HIP + 1.05 + 0.07 * shake - pose.hands[1]!) * fist;
      pose.hands[2]! += (-0.12 - pose.hands[2]!) * fist;
      pose.head += -0.25 * fist;
      pose.lean += -0.12 * fist;
    } else if (t < lift) {
      // Walks back to the bike, briskly.
      const q = (t - walk) / (lift - walk);
      x = w.riderX + (besideX - w.riderX) * q;
      p = w.riderP + (besideP - w.riderP) * q;
      heading = back;
      stand(pose, Math.min(1, q * 6, (1 - q) * 6), (t - walk) * 11);
      y = level.groundAt(x, p) + HIP;
    } else {
      // Lifts the bike, carries it onto the road, and sits down on it.
      const q = (t - lift) / (CRASH_TOTAL - lift);
      const on = smooth((q - 0.45) / 0.55);
      x = besideX + ride.x - w.restX + (w.restX - besideX) * on;
      p = besideP + ride.p - w.restP + (w.restP - besideP) * on;
      heading = turnTo(back, w.heading, smooth(q / 0.45));
      stand(pose, 0, 0);
      // Bent down to the bars, then up again.
      const bend = Math.sin(Math.min(1, q / 0.45) * Math.PI);
      pose.lean += 0.7 * bend;
      pose.hipY -= 0.12 * bend;
      for (let k = 0; k < 2; k++) {
        const side = k === 0 ? 1 : -1;
        pose.hands[3 * k]! +=
          (side * 0.25 + BESIDE * 0.6 - pose.hands[3 * k]!) *
          bend;
        pose.hands[3 * k + 1]! += (0.75 - pose.hands[3 * k + 1]!) * bend;
        pose.hands[3 * k + 2]! += (-0.35 - pose.hands[3 * k + 2]!) * bend;
      }
      seated(other, ride.crank);
      blendPosture(pose, other, on);
      // A little hop onto the saddle.
      y = level.groundAt(x, p) + HIP + 0.25 * Math.sin(on * Math.PI);
    }
    for (const part of body) {
      part.yaw = -heading;
      part.pitch = flip;
      part.roll = 0;
      pivot(part, x, y, -p, HIP);
    }
    posePosture(body, pose);
  };
}
