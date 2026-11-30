// Poses the rider: where the joints are, in the bike's own space.
import {
  ARM,
  CRANK_HEIGHT,
  CRANK_LENGTH,
  LEG,
  type Pose,
  TORSO,
} from "../contracts.ts";
import { type Ride, STOP_SECONDS } from "./ride.ts";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
export type BodyPose = Mutable<Pose>;

// Sideways, from the middle of the bike or body
const HIP_X = 0.1;
const SHOULDER_X = 0.19;
const HAND_X = 0.23;
const FOOT_X = 0.16;
const HAND_Y = 1.07;
const HAND_Z = -0.42;
const ANKLE = 0.07; // above the pedal

/** The finish camera ends this far to the right of straight ahead. */
export const PHOTO_ANGLE = 0.96;
const PHOTO_SECONDS = 1.2;

/** 0..1, from celebrating to the photo pose, which starts at the full stop. */
export function photo(ride: Ride): number {
  const t = (ride.afterFinish - STOP_SECONDS) / PHOTO_SECONDS;
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** The bike leans onto the left foot. */
export const restLean = (ride: Ride): number => 0.14 * photo(ride);

/** How far the bike rocks from side to side under a sprinting rider. */
export const rock = (ride: Ride): number =>
  0.11 * ride.effort * (1 - 0.5 * ride.tuck) * Math.sin(ride.crank);

/** Points a part's -y axis along a unit vector. */
function aim(part: BodyPose, x: number, y: number, z: number): void {
  part.spin = Math.atan2(-z, -y);
  part.tilt = Math.asin(Math.max(-1, Math.min(1, x)));
}

/**
 * Bends a two-part limb of equal parts from a joint to a target. The middle
 * joint moves toward the pole direction.
 */
function reach(
  upper: BodyPose,
  lower: BodyPose,
  fromX: number,
  fromY: number,
  fromZ: number,
  toX: number,
  toY: number,
  toZ: number,
  part: number,
  poleX: number,
  poleY: number,
  poleZ: number,
): void {
  let x = toX - fromX, y = toY - fromY, z = toZ - fromZ;
  const distance = Math.max(0.01, Math.hypot(x, y, z));
  x /= distance;
  y /= distance;
  z /= distance;
  const half = Math.min(distance / 2, part * 0.9995);
  const out = Math.sqrt(part * part - half * half);
  // The pole without its component along the limb
  const along = poleX * x + poleY * y + poleZ * z;
  let px = poleX - along * x, py = poleY - along * y, pz = poleZ - along * z;
  const length = Math.max(0.01, Math.hypot(px, py, pz));
  px *= out / length;
  py *= out / length;
  pz *= out / length;
  upper.offsetX = fromX;
  upper.offsetY = fromY;
  upper.offsetZ = fromZ;
  aim(
    upper,
    (x * half + px) / part,
    (y * half + py) / part,
    (z * half + pz) / part,
  );
  lower.offsetX = fromX + x * half + px;
  lower.offsetY = fromY + y * half + py;
  lower.offsetZ = fromZ + z * half + pz;
  aim(
    lower,
    (x * half - px) / part,
    (y * half - py) / part,
    (z * half - pz) / part,
  );
}

/**
 * Sets offsets and angles; the caller places the parts on the bike. Torso and
 * head are rolled by `twist` relative to the bike, and the limbs are not: they
 * reach from the twisted body to the bike.
 */
export function poseBody(
  ride: Ride,
  parts: readonly BodyPose[],
  twist: number,
): void {
  const { effort, tuck, brace, float, joy, impact } = ride;
  const [
    torso,
    head,
    thighR,
    thighL,
    shinR,
    shinL,
    upperR,
    upperL,
    foreR,
    foreL,
  ] = parts;
  if (
    !torso || !head || !thighR || !thighL || !shinR || !shinL || !upperR ||
    !upperL || !foreR || !foreL
  ) return;

  const still = photo(ride);
  // Two power strokes per turn of the crank make the whole body work.
  const stroke = Math.sin(2 * ride.crank);
  const stand = effort * (1 - 0.75 * tuck); // out of the saddle
  const hipY = 1.02 - 0.05 * still + 0.09 * stand + 0.07 * float - 0.05 * tuck -
    0.16 * impact + 0.025 * stand * stroke;
  const hipZ = 0.24 - 0.12 * still - 0.17 * stand + 0.07 * tuck + 0.1 * brace +
    0.06 * float;
  const bent = 0.7 + 0.28 * effort + 0.5 * tuck + 0.25 * impact -
    0.2 * brace - 0.1 * float + 0.07 * effort * stroke;
  const lean = Math.min(bent, 1.42) * (1 - joy) +
    (0.05 + 0.9 * ride.pitch) * joy;
  // For the photo the chest turns halfway to the camera, and the head all the way.
  const toCamera = -(PHOTO_ANGLE + ride.camHeading - ride.heading) * still;
  const turn = 0.6 * toCamera;
  const sinTurn = Math.sin(turn), cosTurn = Math.cos(turn);
  const shoulderY = hipY + Math.cos(lean) * TORSO;
  const reachZ = -Math.sin(lean) * TORSO;
  const neckX = reachZ * sinTurn;
  const shoulderZ = hipZ + reachZ * cosTurn;
  torso.offsetY = hipY;
  torso.offsetZ = hipZ;
  torso.spin = -lean;
  torso.turn = turn;
  head.offsetX = neckX;
  head.turn = toCamera;
  head.offsetY = shoulderY + 0.03;
  head.offsetZ = shoulderZ - 0.03;
  head.spin = 0.12 + 0.15 * tuck - 0.08 * effort * stroke +
    0.15 * joy * (1 - still); // eyes on the road

  const squash = 0.07 * impact; // the frame gives way
  const footY = CRANK_LENGTH * Math.cos(ride.crank);
  const footZ = -CRANK_LENGTH * Math.sin(ride.crank);
  const ankle = CRANK_HEIGHT + ANKLE - squash;
  const sin = Math.sin(twist), cos = Math.cos(twist);
  const pump = 0.08 * (1 - 0.8 * still) * Math.sin(ride.afterFinish * 8); // celebrating
  const handY = shoulderY + 0.5 + pump;
  const limbs = (
    side: number,
    thigh: BodyPose,
    shin: BodyPose,
    upper: BodyPose,
    fore: BodyPose,
  ) => {
    const hip = side * HIP_X, shoulder = side * SHOULDER_X;
    const left = side < 0 ? 1 : 0;
    const onGround = left * still;
    const footX = side * (FOOT_X + 0.18 * onGround);
    const pedalY = ankle + side * footY, pedalZ = side * footZ;
    // The ground rises toward the leaning bike's left side.
    const groundY = ANKLE - footX * Math.tan(restLean(ride));
    reach(
      thigh,
      shin,
      hip * cos - hipY * sin,
      hip * sin + hipY * cos,
      hipZ,
      footX,
      pedalY + (groundY - pedalY) * onGround,
      pedalZ + (-0.05 - pedalZ) * onGround,
      LEG,
      side * 0.15,
      0.2,
      -1, // knees go forward
    );
    const armX = neckX + shoulder * cosTurn;
    const armZ = shoulderZ - shoulder * sinTurn;
    const fromX = armX * cos - shoulderY * sin;
    const fromY = armX * sin + shoulderY * cos;
    // Up in the air, beside the turned head
    const upX = fromX + side * 0.14 * cosTurn - 0.12 * sinTurn;
    const upY = handY, upZ = armZ - side * 0.14 * sinTurn - 0.12 * cosTurn;
    const holdX = side * HAND_X, barY = HAND_Y - squash;
    const joyX = holdX + (upX - holdX) * joy;
    const joyY = barY + (upY - barY) * joy;
    const joyZ = HAND_Z + (upZ - HAND_Z) * joy;
    // For the photo the left hand rests on the hip.
    const rest = left * still;
    reach(
      upper,
      fore,
      fromX,
      fromY,
      armZ,
      joyX + (fromX - 0.08 - joyX) * rest,
      joyY + (hipY + 0.14 - joyY) * rest,
      joyZ + (hipZ - 0.02 - joyZ) * rest,
      ARM,
      side * 0.8, // elbows go out, down and back
      -0.5,
      0.4,
    );
  };
  limbs(1, thighR, shinR, upperR, foreR);
  limbs(-1, thighL, shinL, upperL, foreL);
}

/**
 * A free pose, off the bike, in the body's own space: x right, y up, -z
 * forward, from the ground under the hips. Feet and hands are targets,
 * right then left (x, y, z each).
 */
export interface Posture {
  hipY: number;
  hipZ: number;
  lean: number; // the torso, forward
  head: number; // nod, forward
  readonly feet: number[];
  readonly hands: number[];
}

export const posture = (): Posture => ({
  hipY: 0,
  hipZ: 0,
  lean: 0,
  head: 0,
  feet: [0, 0, 0, 0, 0, 0],
  hands: [0, 0, 0, 0, 0, 0],
});

/** Moves `out` toward `to` by `w`, 0..1. */
export function blendPosture(out: Posture, to: Posture, w: number): void {
  out.hipY += (to.hipY - out.hipY) * w;
  out.hipZ += (to.hipZ - out.hipZ) * w;
  out.lean += (to.lean - out.lean) * w;
  out.head += (to.head - out.head) * w;
  for (let i = 0; i < 6; i++) {
    out.feet[i]! += (to.feet[i]! - out.feet[i]!) * w;
    out.hands[i]! += (to.hands[i]! - out.hands[i]!) * w;
  }
}

/** Sitting on the bike, as poseBody poses a calm rider: feet on the pedals. */
export function seated(out: Posture, crank: number): void {
  out.hipY = 1.02;
  out.hipZ = 0.24;
  out.lean = 0.7;
  out.head = 0.12;
  const footY = CRANK_LENGTH * Math.cos(crank);
  const footZ = -CRANK_LENGTH * Math.sin(crank);
  for (let k = 0; k < 2; k++) {
    const side = k === 0 ? 1 : -1;
    out.feet[3 * k] = side * FOOT_X;
    out.feet[3 * k + 1] = CRANK_HEIGHT + ANKLE + side * footY;
    out.feet[3 * k + 2] = side * footZ;
    out.hands[3 * k] = side * HAND_X;
    out.hands[3 * k + 1] = HAND_Y;
    out.hands[3 * k + 2] = HAND_Z;
  }
}

/** Sets offsets and angles of the parts from a free pose. */
export function posePosture(parts: readonly BodyPose[], q: Posture): void {
  const [
    torso,
    head,
    thighR,
    thighL,
    shinR,
    shinL,
    upperR,
    upperL,
    foreR,
    foreL,
  ] = parts;
  if (
    !torso || !head || !thighR || !thighL || !shinR || !shinL || !upperR ||
    !upperL || !foreR || !foreL
  ) return;
  const shoulderY = q.hipY + Math.cos(q.lean) * TORSO;
  const shoulderZ = q.hipZ - Math.sin(q.lean) * TORSO;
  torso.offsetX = 0;
  torso.offsetY = q.hipY;
  torso.offsetZ = q.hipZ;
  torso.spin = -q.lean;
  torso.turn = torso.tilt = 0;
  head.offsetX = 0;
  head.offsetY = shoulderY + 0.03;
  head.offsetZ = shoulderZ - 0.03;
  head.spin = q.head;
  head.turn = head.tilt = 0;
  const { feet: f, hands: h } = q;
  const limbs = (
    k: number,
    thigh: BodyPose,
    shin: BodyPose,
    upper: BodyPose,
    fore: BodyPose,
  ) => {
    const side = k === 0 ? 1 : -1;
    const i = 3 * k;
    reach(
      thigh,
      shin,
      side * HIP_X,
      q.hipY,
      q.hipZ,
      f[i]!,
      f[i + 1]!,
      f[i + 2]!,
      LEG,
      side * 0.15,
      0.2,
      -1,
    );
    reach(
      upper,
      fore,
      side * SHOULDER_X,
      shoulderY,
      shoulderZ,
      h[i]!,
      h[i + 1]!,
      h[i + 2]!,
      ARM,
      side * 0.8,
      -0.5,
      0.4,
    );
  };
  limbs(0, thighR, shinR, upperR, foreR);
  limbs(1, thighL, shinL, upperL, foreL);
}
