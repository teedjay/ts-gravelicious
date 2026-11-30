import {
  ARM,
  BODY_PARTS,
  CRANK_HEIGHT,
  CRANK_LENGTH,
  LEG,
  type Mesh,
  TORSO,
  WHEEL_BASE,
  WHEEL_RADIUS,
} from "../contracts.ts";
import { createBuilder, mix, type Vec3 } from "./builder.ts";
import { SCENERY } from "./styles.ts";

const FRAME: Vec3 = [0.95, 0.35, 0.1];
const DARK: Vec3 = [0.12, 0.12, 0.15];
const JERSEY: Vec3 = [0.1, 0.55, 0.85];
const SKIN: Vec3 = [0.9, 0.68, 0.52];
const HELMET: Vec3 = [0.98, 0.95, 0.9];
const WHITE: Vec3 = [1, 1, 1];

/** Faces -z, with the ground at y = 0. */
export function createBike(): Mesh {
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
  return b.build();
}

/** One mesh per body part, in order; each has its joint at the origin. */
export function createBody(): Mesh[] {
  return BODY_PARTS.map((name) => {
    const b = createBuilder();
    if (name === "torso") {
      b.beam([0, -0.08, 0], [0, 0.16, 0], 0.27, DARK);
      b.beam([0, 0.14, 0], [0, TORSO + 0.04, 0], 0.3, JERSEY);
      b.beam([-0.21, TORSO, 0], [0.21, TORSO, 0], 0.16, JERSEY); // shoulders
      b.beam([0, 0.2, 0.17], [0, 0.4, 0.17], 0.12, FRAME); // back pocket
    } else if (name === "head") {
      b.beam([0, -0.04, 0], [0, 0.22, -0.02], 0.18, SKIN);
      b.beam([-0.1, 0.12, -0.1], [0.1, 0.12, -0.1], 0.07, DARK); // glasses
      b.beam([0, 0.26, 0.15], [0, 0.26, -0.14], 0.2, HELMET);
      b.beam([0, 0.36, 0.14], [0, 0.35, -0.1], 0.07, FRAME); // helmet stripe
    } else if (name.startsWith("thigh")) {
      b.beam([0, 0.03, 0], [0, -LEG * 0.75, 0], 0.16, DARK);
      b.beam([0, -LEG * 0.75, 0], [0, -LEG - 0.03, 0], 0.13, SKIN);
    } else if (name.startsWith("shin")) {
      b.beam([0, 0, 0], [0, -LEG * 0.7, 0], 0.11, SKIN);
      b.beam([0, -LEG * 0.7, 0], [0, -LEG, 0], 0.1, HELMET); // sock
      b.beam([0, -LEG, 0.08], [0, -LEG - 0.02, -0.2], 0.09, FRAME); // shoe
    } else if (name.startsWith("upper")) {
      b.beam([0, 0.03, 0], [0, -ARM - 0.02, 0], 0.12, JERSEY);
    } else {
      b.beam([0, 0, 0], [0, -ARM, 0], 0.085, SKIN);
      b.beam([0, -ARM + 0.06, 0], [0, -ARM - 0.05, 0], 0.11, DARK); // glove
    }
    return b.build();
  });
}

/** Spins around the x axis at the origin. */
export function createCrank(): Mesh {
  const b = createBuilder();
  for (const side of [-1, 1]) {
    const x = side * 0.1;
    b.beam([x, 0, 0], [x, side * CRANK_LENGTH, 0], 0.04, DARK);
    b.beam(
      [x, side * CRANK_LENGTH, 0],
      [side * 0.2, side * CRANK_LENGTH, 0],
      0.09,
      HELMET,
    );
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

const PUFF = [0, 0, 0.75, 0.18, 1, 0.5, 0.75, 0.82, 0, 1];

const WATER: Vec3 = [0.55, 0.78, 1];
const MUD: Vec3 = [0.4, 0.22, 0.08];

/**
 * Unit-sized round puffs, lighter than what they come from and brightest on
 * top: gravel dust, dirt dust, water and mud (DUSTS) for a scenery style.
 */
export function createDust(style: number): Mesh[] {
  const puff = (ground: Vec3, light: number) => {
    const b = createBuilder();
    const color = mix(ground, WHITE, light);
    b.lathe(
      [0, -0.5, 0],
      PUFF,
      0.5,
      1,
      9,
      mix(color, ground, 0.5),
      mix(color, WHITE, 0.6),
    );
    return b.build();
  };
  const scenery = SCENERY[style]!;
  if (scenery.theme === "winter") {
    // Powder snow, packed snow, loose snow and ice chips.
    return [
      puff([0.92, 0.94, 1], 0.4),
      puff([0.8, 0.86, 0.98], 0.35),
      puff([0.97, 0.98, 1], 0.2),
      puff([0.6, 0.84, 1], 0.35),
    ];
  }
  const autumn = scenery.theme === "autumn";
  return [
    puff(scenery.gravel, 0.45),
    scenery.theme === "spring"
      ? flecks(PETALS)
      : autumn
      ? flecks(LEAVES)
      : puff(scenery.dirt, 0.45),
    puff(WATER, 0.3),
    autumn ? flecks(LEAVES) : puff(MUD, 0.05),
  ];
}

const PINK: Vec3 = [1, 0.62, 0.78];
const PETALS = [0, 0.25, 0.5].map((t) => mix(PINK, WHITE, t));
const LEAVES: readonly Vec3[] = [
  [0.95, 0.45, 0.08],
  [0.82, 0.18, 0.08],
  [1, 0.74, 0.14],
  [0.5, 0.28, 0.12],
];

/**
 * Cherry petals or leaves drifting in a unit-sized cloud, colored on both
 * sides, a little darker underneath.
 */
function flecks(colors: readonly Vec3[]): Mesh {
  const b = createBuilder();
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4, r = 0.3 + 0.05 * (i % 3), y = (i % 3 - 1) * 0.2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const tilt = i % 2 ? 0.08 : -0.08;
    const color = colors[i % colors.length]!;
    const petal: Vec3[] = [
      [x + 0.14, y + tilt, z],
      [x, y, z - 0.09],
      [x - 0.14, y - tilt, z],
      [x, y, z + 0.09],
    ];
    b.face(petal, color);
    b.face(petal.toReversed(), mix(color, colors[0]!, 0.5));
  }
  return b.build();
}

/** A line of wind along z, bright enough to stay white in every light band. */
export function createStreak(): Mesh {
  const b = createBuilder();
  b.beam([0, 0, -3], [0, 0, 3], 0.05, [1.7, 1.7, 1.7]);
  return b.build();
}
