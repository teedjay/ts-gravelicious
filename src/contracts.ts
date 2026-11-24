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
  readonly kind: "rock" | "bush" | "tree" | "pole" | "tuft";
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
  readonly slot: number; // order across the valley from the gravel: -2..2, gravel is 0
  xAt(p: number): number; // center
  headingAt(p: number): number;
}

export interface Level {
  readonly length: number; // the finish is at p = length, the start at p = 0
  readonly from: number; // first and last p with terrain
  readonly to: number;
  readonly roads: readonly Road[]; // the first one is the gravel
  readonly props: readonly Prop[];
  readonly obstacles: readonly Obstacle[];
  /** The road whose edge is closest. */
  nearestRoad(x: number, p: number): Road;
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
  readonly offsetY: number;
  readonly offsetZ: number;
  readonly spin: number;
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
  readonly camera: Camera;
  /**
   * One per mesh, in this order: world, shadow, rider, crank, rear and front
   * wheel, then DUST_COUNT dust puffs and STREAK_COUNT wind streaks.
   */
  readonly poses: readonly Pose[];
}

export const DUST_COUNT = 32;
export const STREAK_COUNT = 24;

/** Bike dimensions (meters) shared by the meshes and the poses. */
export const WHEEL_RADIUS = 0.36;
export const WHEEL_BASE = 1.1;
export const CRANK_HEIGHT = 0.34;

/** Interleaved vertices: position xyz, normal xyz, color rgb. */
export interface Mesh {
  readonly vertices: Float32Array<ArrayBuffer>;
  readonly indices: Uint32Array<ArrayBuffer>;
}

export const FLOATS_PER_VERTEX = 9;

export interface Renderer {
  render(state: FrameState): void;
}

/** Audio graph inputs. Sound effects and music each write to their own gain. */
export interface AudioBus {
  readonly context: AudioContext;
  readonly sfx: GainNode;
  readonly music: GainNode;
}
