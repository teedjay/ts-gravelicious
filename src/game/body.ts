// Poses the rider: where the joints are, in the bike's own space.
import {
  ARM,
  CRANK_HEIGHT,
  CRANK_LENGTH,
  LEG,
  type Pose,
  TORSO,
} from "../contracts.ts";
import type { Ride } from "./ride.ts";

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

  // Two power strokes per turn of the crank make the whole body work.
  const stroke = Math.sin(2 * ride.crank);
  const stand = effort * (1 - 0.75 * tuck); // out of the saddle
  const hipY = 1.02 + 0.09 * stand + 0.07 * float - 0.05 * tuck -
    0.16 * impact + 0.025 * stand * stroke;
  const hipZ = 0.24 - 0.17 * stand + 0.07 * tuck + 0.1 * brace + 0.06 * float;
  const bent = 0.7 + 0.28 * effort + 0.5 * tuck + 0.25 * impact -
    0.2 * brace - 0.1 * float + 0.07 * effort * stroke;
  const lean = Math.min(bent, 1.42) * (1 - joy) +
    (0.05 + 0.9 * ride.pitch) * joy;
  const shoulderY = hipY + Math.cos(lean) * TORSO;
  const shoulderZ = hipZ - Math.sin(lean) * TORSO;
  torso.offsetY = hipY;
  torso.offsetZ = hipZ;
  torso.spin = -lean;
  head.offsetY = shoulderY + 0.03;
  head.offsetZ = shoulderZ - 0.03;
  head.spin = 0.12 + 0.15 * tuck - 0.08 * effort * stroke + 0.15 * joy; // eyes on the road

  const squash = 0.07 * impact; // the frame gives way
  const footY = CRANK_LENGTH * Math.cos(ride.crank);
  const footZ = -CRANK_LENGTH * Math.sin(ride.crank);
  const ankle = CRANK_HEIGHT + ANKLE - squash;
  const sin = Math.sin(twist), cos = Math.cos(twist);
  const pump = 0.08 * Math.sin(ride.afterFinish * 8); // celebrating
  const handY = HAND_Y - squash + joy * (shoulderY + 0.5 + pump - HAND_Y);
  const handZ = HAND_Z + joy * (shoulderZ - 0.12 - HAND_Z);
  const limbs = (
    side: number,
    thigh: BodyPose,
    shin: BodyPose,
    upper: BodyPose,
    fore: BodyPose,
  ) => {
    const hip = side * HIP_X, shoulder = side * SHOULDER_X;
    reach(
      thigh,
      shin,
      hip * cos - hipY * sin,
      hip * sin + hipY * cos,
      hipZ,
      side * FOOT_X,
      ankle + side * footY,
      side * footZ,
      LEG,
      side * 0.15,
      0.2,
      -1, // knees go forward
    );
    reach(
      upper,
      fore,
      shoulder * cos - shoulderY * sin,
      shoulder * sin + shoulderY * cos,
      shoulderZ,
      side * (HAND_X + 0.15 * joy),
      handY,
      handZ,
      ARM,
      side * 0.8, // elbows go out, down and back
      -0.5,
      0.4,
    );
  };
  limbs(1, thighR, shinR, upperR, foreR);
  limbs(-1, thighL, shinL, upperL, foreL);
}
