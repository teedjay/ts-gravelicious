// Shared interfaces between modules. Owned by the lead architect.
//
// The level runs along p ("progress", meters), and the world has z = -p.
// Headings are radians from +p, positive to the right (+x).

/** Held keys. */
export interface Input {
  readonly hard: boolean;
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
   * segment of `size` meters along the road. A "snag" is an old bare tree,
   * `size` meters tall, standing where a flag might have been.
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
    | "fence"
    | "snag";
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

/** Optional content, switched on and off for difficulty levels. */
export interface Features {
  readonly animals: boolean; // crossing the tracks
  readonly water: boolean; // puddles on the gravel
  readonly mud: boolean; // mud on the gravel
  readonly fans: boolean; // running onto the gravel
  readonly dogs: boolean; // loose, running circles on the gravel
}

export const ALL_FEATURES: Features = {
  animals: true,
  water: true,
  mud: true,
  fans: true,
  dogs: true,
};

/**
 * Something lying on the gravel: an ellipse along it, never its whole width.
 * Water splashes; mud drags and spills the BlueCow. Winter swaps them for
 * ice, where steering at speed spins the bike, and loose snow, which drags
 * like mud and splashes like water. Spring uses water and mud. Autumn swaps
 * mud for leaf piles, which drag and spill the BlueCow like mud and burst up
 * in a cloud of leaves.
 */
export interface Patch {
  readonly kind: "water" | "mud" | "snow" | "ice" | "leaves";
  readonly p: number;
  readonly lateral: number; // meters right of the gravel's center
  readonly halfLength: number; // along the road
  readonly halfWidth: number; // across it
}

/**
 * An animal crossing a track, or a fan running onto the gravel. The kind is a
 * role; the art picks the species per theme (in winter the moose is a
 * reindeer, in spring a sika deer, and so on). It moves as
 * the rider comes: its progress goes from 0 to 1 while the rider goes from
 * p = start to p = start + span, and then stays at 1.
 */
export interface Runner {
  readonly kind: "rabbit" | "bear" | "moose" | "owl" | "fan" | "dog";
  readonly p: number;
  readonly from: number; // x at progress 0
  readonly to: number; // x at progress 1, or halfway when it comes back
  readonly back: boolean; // returns to `from`
  /** Once out, runs round a circle of this radius (meters) around `to`. */
  readonly circle: number;
  readonly height: number; // above the ground, for flying
  readonly radius: number;
  readonly start: number;
  readonly span: number;
  readonly variant: number; // random, 0..1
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

/** The look and weather of a level. */
export type Theme = "summer" | "winter" | "spring" | "autumn";

/**
 * The levels in the order they are played; level n is LEVELS[n - 1]. In a
 * `split` level every fork sends one single track off on each side of the
 * gravel (slots -1 and +1), with the gravel in the middle.
 */
export const LEVELS: readonly {
  readonly name: string;
  readonly theme: Theme;
  readonly split: boolean;
}[] = [
  { name: "Level 1", theme: "summer", split: false },
  { name: "Level 2", theme: "winter", split: false },
  { name: "Level 3", theme: "spring", split: true },
  { name: "Level 4", theme: "autumn", split: false },
];

export interface Level {
  readonly number: number; // 1-based, in LEVELS
  readonly theme: Theme;
  readonly length: number; // the finish is at p = length, the start at p = 0
  readonly from: number; // first and last p with terrain
  readonly to: number;
  readonly roads: readonly Road[]; // the first one is the gravel
  forestAt(p: number): number; // 0 bare mountain .. 1 dense forest
  readonly props: readonly Prop[];
  readonly obstacles: readonly Obstacle[];
  readonly patches: readonly Patch[];
  readonly runners: readonly Runner[]; // at most RUNNER_COUNT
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
  readonly glow?: number; // 0..1: the part flashes toward a warning red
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
  /** The level's light and sky; the renderer turns it into shader weights. */
  readonly theme: Theme;
  readonly camera: Camera;
  /**
   * One per mesh, in this order: world, shadow, bike, crank, rear and front
   * wheel, the BODY_PARTS, then DUST_COUNT puffs each of gravel dust, dirt
   * dust, water and mud (DUSTS), STREAK_COUNT wind streaks, RUNNER_COUNT
   * runners in the order of Level.runners, one per letter of LOGO, and one
   * per letter of CHEER. The LOGO and CHEER letters are drawn over the scene.
   */
  readonly poses: readonly Pose[];
}

/**
 * In winter: powder snow, packed snow, loose snow and ice chips. In spring the
 * dirt dust is cherry petals. In autumn the dirt and mud dust are leaves.
 */
export const DUSTS = ["gravel", "dirt", "water", "mud"] as const;
export const DUST_COUNT = 100; // per kind of dust
export const RUNNER_COUNT = 80;
/** The title, letter by letter, in 3D over the start. */
export const LOGO = "GRAVELICIOUS";
/** Shown in 3D at the finish. */
export const CHEER = "GREAT RIDE";
export const STREAK_COUNT = 48; // half of them only in turbo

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
export const MOTION = {
  none: 0,
  hop: 1,
  flap: 2,
  cheer: 3,
  wag: 4,
  beat: 5, // up and down, like a wing
} as const;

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
  /** Where a world point was on screen in the last frame, in CSS pixels. */
  project(
    x: number,
    y: number,
    z: number,
  ): readonly [number, number] | undefined;
}

/** Audio graph inputs. Sound effects and music each write to their own gain. */
export interface AudioBus {
  readonly context: AudioContext;
  readonly sfx: GainNode;
  readonly music: GainNode;
}
