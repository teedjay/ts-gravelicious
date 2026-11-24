import {
  CRANK_HEIGHT,
  type Mesh,
  WHEEL_BASE,
  WHEEL_RADIUS,
} from "../contracts.ts";
import { createBuilder, type Vec3 } from "./builder.ts";

const FRAME: Vec3 = [0.95, 0.35, 0.1];
const DARK: Vec3 = [0.12, 0.12, 0.15];
const JERSEY: Vec3 = [0.1, 0.55, 0.85];
const SKIN: Vec3 = [0.9, 0.68, 0.52];
const HELMET: Vec3 = [0.98, 0.95, 0.9];

/** Faces -z, with the ground at y = 0. */
export function createRider(): Mesh {
  const b = createBuilder();
  const half = WHEEL_BASE / 2;
  const rear: Vec3 = [0, WHEEL_RADIUS, half];
  const front: Vec3 = [0, WHEEL_RADIUS, -half];
  const crank: Vec3 = [0, CRANK_HEIGHT, 0];
  const seat: Vec3 = [0, 0.95, 0.22];
  const head: Vec3 = [0, 0.95, -0.38];
  b.beam(crank, seat, 0.06, FRAME);
  b.beam(crank, head, 0.07, FRAME);
  b.beam([0, 0.86, 0.19], head, 0.06, FRAME);
  b.beam(crank, rear, 0.05, FRAME);
  b.beam([0, 0.86, 0.19], rear, 0.05, FRAME);
  b.beam(head, front, 0.06, DARK);
  b.beam([0, 0.99, 0.34], [0, 0.99, 0.08], 0.13, DARK);
  b.beam([-0.27, 1.02, -0.42], [0.27, 1.02, -0.42], 0.05, DARK);
  b.beam([0, 1.03, 0.2], [0, 1.45, -0.16], 0.34, JERSEY);
  for (const side of [-1, 1]) {
    b.beam([side * 0.2, 1.4, -0.12], [side * 0.25, 1.05, -0.4], 0.09, SKIN);
    b.beam([side * 0.11, 1.0, 0.16], [side * 0.13, 0.75, -0.16], 0.15, DARK);
  }
  b.beam([0, 1.47, -0.2], [0, 1.62, -0.28], 0.17, SKIN);
  b.beam([0, 1.64, -0.14], [0, 1.67, -0.4], 0.23, HELMET);
  return b.build();
}

/** Spins around the x axis at the origin. */
export function createCrank(): Mesh {
  const b = createBuilder();
  for (const side of [-1, 1]) {
    const x = side * 0.1;
    b.beam([x, 0, 0], [x, side * 0.17, 0], 0.04, DARK);
    b.beam([x, side * 0.17, 0], [side * 0.2, side * 0.17, 0], 0.09, HELMET);
  }
  return b.build();
}

export function createWheel(): Mesh {
  const b = createBuilder();
  const sides = 14;
  const rim = (i: number): Vec3 => {
    const angle = i / sides * 2 * Math.PI;
    const r = WHEEL_RADIUS - 0.03;
    return [0, Math.cos(angle) * r, Math.sin(angle) * r];
  };
  for (let i = 0; i < sides; i++) b.beam(rim(i), rim(i + 1), 0.07, DARK);
  for (let i = 0; i < 4; i++) {
    const a = i / 8 * sides;
    b.beam(rim(a), rim(a + sides / 2), 0.02, HELMET);
  }
  return b.build();
}

export function createShadow(): Mesh {
  const b = createBuilder();
  const points: Vec3[] = [];
  for (let i = 0; i < 12; i++) {
    const angle = i / 12 * 2 * Math.PI;
    points.push([Math.cos(angle) * 0.22, 0, -Math.sin(angle) * 0.75]);
  }
  b.face(points, [0.4, 0.37, 0.32]);
  return b.build();
}

/** Roughly unit-sized octahedron. */
export function createDust(): Mesh {
  const b = createBuilder();
  const color: Vec3 = [0.83, 0.78, 0.68];
  const ring: Vec3[] = [[0.5, 0, 0], [0, 0, -0.5], [-0.5, 0, 0], [0, 0, 0.5]];
  for (let i = 0; i < 4; i++) {
    const a = ring[i]!, c = ring[(i + 1) % 4]!;
    b.face([a, c, [0, 0.5, 0]], color);
    b.face([c, a, [0, -0.5, 0]], color);
  }
  return b.build();
}

/** A line of wind along z, bright enough to stay white in every light band. */
export function createStreak(): Mesh {
  const b = createBuilder();
  b.beam([0, 0, -2], [0, 0, 2], 0.025, [1.7, 1.7, 1.7]);
  return b.build();
}
