// Shared interfaces between modules. Owned by the lead architect.
//
// The level runs along p ("progress", meters), and the world has z = -p.
// Headings are radians from +p, positive to the right (+x).

/** Held keys. */
export interface Input {
  readonly hard: boolean;
  readonly easy: boolean;
  readonly left: boolean;
  readonly right: boolean;
  readonly brake: boolean;
  readonly jump: boolean;
}

export interface Prop {
  /**
   * "tuft" is small growth at the road's edge, and "landmark" a bigger roadside
   * feature with at least `size` meters of free space around it. The art decides
   * what each one looks like, from the variant, the forest and the style.
   * A "fan" cheers, a "family" brings a child and a dog, and a "fence" is one
   * segment of `size` meters along the road.
   */
  readonly kind:
    | "rock"
    | "bush"
    | "tree"
    | "pole"
    | "tuft"
    | "landmark"
    | "fan"
    | "family"
    | "flag"
    | "fence";
  readonly variant: number; // random, 0..1
  readonly facing: number; // heading: people face the road, fences run along it
  readonly x: number;
  readonly p: number;
  readonly size: number;
}

/** A small rock on a road. */
export interface Obstacle {
  readonly x: number;
  readonly p: number;
  readonly radius: number;
}

/** Gravel runs the whole way; each track leaves it and joins it again. */
export interface Road {
  readonly kind: "gravel" | "track";
  readonly from: number;
  readonly to: number;
  readonly halfWidth: number;
  readonly verge: number; // rideable meters beside it
  readonly slot: number; // order across the valley from the gravel: -2..2, gravel is 0
  xAt(p: number): number; // center
  headingAt(p: number): number;
}

export interface Level {
  readonly length: number; // the finish is at p = length, the start at p = 0
  readonly from: number; // first and last p with terrain
  readonly to: number;
  readonly roads: readonly Road[]; // the first one is the gravel
  forestAt(p: number): number; // 0 bare mountain .. 1 dense forest
  readonly props: readonly Prop[];
  readonly obstacles: readonly Obstacle[];
  /** The road whose edge is closest. */
  nearestRoad(x: number, p: number): Road;
  /** The road whose rideable strip is closest. */
  boundingRoad(x: number, p: number): Road;
  groundAt(x: number, p: number): number; // height
}

/** Rotates by yaw, pitch, roll; then `spin` turns the part around its offset. */
export interface Pose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly offsetZ: number;
  readonly spin: number;
  readonly turn: number; // around the bike's up axis, applied after the spin
  readonly tilt: number; // sideways, applied before the spin
  readonly scale: number; // 0 hides the part
}

export interface Camera {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly targetZ: number;
  readonly roll: number;
  readonly fovY: number; // radians
}

/** Everything the renderer needs to draw one frame. */
export interface FrameState {
  readonly time: number; // seconds on a clock that never stops, for animation
  readonly shade: number; // 0 open .. 1 deep forest
  readonly camera: Camera;
  /**
   * One per mesh, in this order: world, shadow, bike, crank, rear and front
   * wheel, the BODY_PARTS, then DUST_COUNT dust puffs on gravel, DUST_COUNT
   * on dirt, and STREAK_COUNT wind streaks.
   */
  readonly poses: readonly Pose[];
}

export const DUST_COUNT = 96; // per surface
export const STREAK_COUNT = 24;

/** Bike dimensions (meters) shared by the meshes and the poses. */
export const WHEEL_RADIUS = 0.36;
export const WHEEL_BASE = 1.1;
export const CRANK_HEIGHT = 0.34;
export const CRANK_LENGTH = 0.17;

/**
 * The rider's parts. Each pivots at its upper joint and hangs down along -y,
 * except the torso and head, which stand up along +y. Pairs are right, left.
 */
export const BODY_PARTS = [
  "torso",
  "head",
  "thighRight",
  "thighLeft",
  "shinRight",
  "shinLeft",
  "upperArmRight",
  "upperArmLeft",
  "forearmRight",
  "forearmLeft",
] as const;
export const TORSO = 0.56; // lengths in meters
export const LEG = 0.48; // thigh and shin each
export const ARM = 0.31; // upper arm and forearm each

/** How the shader moves a vertex. */
export const MOTION = { none: 0, hop: 1, flap: 2, cheer: 3, wag: 4 } as const;

/** Packs a motion, its size (0..1 m) and its phase (0..1) into one number. */
export function packMotion(
  kind: (typeof MOTION)[keyof typeof MOTION],
  size: number,
  phase: number,
): number {
  return kind * 64 + Math.round(size * 63) + phase % 1 * 0.99;
}

/** Interleaved vertices: position xyz, normal xyz, color rgb, packed motion. */
export interface Mesh {
  readonly vertices: Float32Array<ArrayBuffer>;
  readonly indices: Uint32Array<ArrayBuffer>;
}

export const FLOATS_PER_VERTEX = 10;

export interface Renderer {
  render(state: FrameState): void;
  /** Replaces one mesh, by its index in FrameState.poses. */
  setMesh(index: number, mesh: Mesh): void;
}

/** Audio graph inputs. Sound effects and music each write to their own gain. */
export interface AudioBus {
  readonly context: AudioContext;
  readonly sfx: GainNode;
  readonly music: GainNode;
}
