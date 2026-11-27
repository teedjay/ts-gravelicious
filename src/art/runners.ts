// Animals that cross the tracks and crazy fans, each facing -z with its feet
// at y = 0.
import { type Mesh, MOTION, packMotion, type Runner } from "../contracts.ts";
import { type Builder, createBuilder, mix, type Vec3 } from "./builder.ts";
import { SCENERY } from "./styles.ts";

const WHITE: Vec3 = [1, 1, 1];
const BLACK: Vec3 = [0.08, 0.07, 0.08];
const NOSE: Vec3 = [0.12, 0.08, 0.08];
const WIGS: readonly Vec3[] = [
  [1, 0.3, 0.6],
  [0.3, 0.9, 0.3],
  [1, 0.85, 0.1],
  [0.3, 0.6, 1],
  [1, 0.45, 0.1],
];
const BALL = [0.4, 0, 0.9, 0.3, 1, 0.6, 0.7, 0.9, 0, 1];
const EGG = [0.6, 0, 0.95, 0.3, 0.9, 0.65, 0.55, 0.92, 0, 1];

/** Four legs that swing from the body, front and back pairs in turn. */
function legs(
  b: Builder,
  wide: number,
  front: number,
  back: number,
  top: number,
  width: number,
  color: Vec3,
  stride: number,
  variant: number,
): void {
  for (const x of [-wide, wide]) {
    for (const [z, phase] of [[front, 0], [back, 0.5]] as const) {
      const swing = packMotion(MOTION.wag, stride, variant + phase + x * 0.2);
      limb(b, [x, top, z], [x, 0, z], width, color, swing);
    }
  }
}

function eyes(b: Builder, y: number, z: number, apart: number, size: number) {
  for (const x of [-apart, apart]) {
    b.beam([x, y, z], [x, y, z - 0.02], size, BLACK);
  }
}

/** Hops come from the game; the ears and tail twitch. */
function rabbit(b: Builder, variant: number): void {
  const fur = mix([0.6, 0.48, 0.38], [0.78, 0.74, 0.7], variant);
  b.beam([0, 0.22, 0.14], [0, 0.26, -0.1], 0.3, fur);
  b.beam([0, 0.3, -0.12], [0, 0.36, -0.3], 0.2, fur);
  b.beam([0, 0.26, 0.24], [0, 0.3, 0.3], 0.12, WHITE);
  // Big back feet, tucked; short front legs.
  for (const x of [-0.09, 0.09]) {
    b.beam([x, 0.04, 0.16], [x, 0.04, -0.02], 0.08, fur);
    b.beam([x * 0.7, 0.18, -0.1], [x * 0.7, 0, -0.12], 0.06, fur);
  }
  eyes(b, 0.38, -0.3, 0.06, 0.04);
  for (const x of [-0.05, 0.05]) {
    limb(
      b,
      [x, 0.42, -0.18],
      [x * 1.6, 0.68, -0.14],
      0.06,
      fur,
      packMotion(MOTION.wag, 0.05, variant + x),
    );
  }
}

function bear(b: Builder, variant: number): void {
  const fur = mix([0.55, 0.34, 0.17], [0.42, 0.27, 0.15], variant);
  b.beam([0, 0.75, 0.5], [0, 0.85, -0.45], 1, fur);
  b.beam([0, 0.95, -0.5], [0, 0.95, -0.95], 0.55, fur);
  b.beam([0, 0.88, -0.95], [0, 0.86, -1.15], 0.26, mix(fur, WHITE, 0.4));
  b.beam([0, 0.92, -1.15], [0, 0.92, -1.18], 0.09, NOSE);
  for (const x of [-0.2, 0.2]) {
    b.beam([x, 1.2, -0.7], [x, 1.32, -0.7], 0.14, fur);
  }
  legs(b, 0.3, -0.35, 0.4, 0.55, 0.26, fur, 0.3, variant);
  eyes(b, 1.06, -0.96, 0.12, 0.06);
}

function moose(b: Builder, variant: number): void {
  const coat = mix([0.32, 0.21, 0.13], [0.42, 0.3, 0.2], variant);
  const antler: Vec3 = [0.86, 0.76, 0.56];
  b.beam([0, 1.45, 0.6], [0, 1.6, -0.6], 0.85, coat);
  b.beam([0, 1.7, -0.6], [0, 1.95, -0.85], 0.35, coat);
  b.beam([0, 1.95, -0.85], [0, 1.75, -1.25], 0.3, coat);
  b.beam([0, 1.5, -0.8], [0, 1.25, -0.82], 0.12, coat); // the bell
  for (const side of [-1, 1]) {
    b.beam([side * 0.1, 2.05, -0.85], [side * 0.55, 2.3, -0.8], 0.08, antler);
    b.beam([side * 0.5, 2.25, -0.85], [side * 0.8, 2.5, -0.7], 0.22, antler);
    b.beam([side * 0.6, 2.3, -0.8], [side * 0.7, 2.6, -1], 0.06, antler);
  }
  legs(b, 0.22, -0.45, 0.5, 1.2, 0.16, coat, 0.4, variant);
  eyes(b, 1.92, -1.05, 0.14, 0.06);
}

/** One round body with the head, ear tufts and face on it; wings beat. */
function owl(b: Builder, variant: number): void {
  const feathers = mix([0.78, 0.5, 0.24], [0.62, 0.42, 0.26], variant);
  const belly = mix(feathers, WHITE, 0.45);
  b.lathe(
    [0, -0.3, 0],
    EGG,
    0.26,
    0.62,
    9,
    feathers,
    mix(feathers, WHITE, 0.25),
  );
  // Belly and face sit on the front of the body, so nothing floats.
  b.lathe([0, -0.24, -0.08], EGG, 0.19, 0.36, 8, belly, belly);
  for (const x of [-0.1, 0.1]) {
    b.lathe(
      [x, 0.04, -0.17],
      [1, 0, 1, 0.6, 0, 1],
      0.085,
      0.11,
      8,
      WHITE,
      WHITE,
    );
    b.beam([x, 0.1, -0.24], [x, 0.1, -0.27], 0.055, BLACK);
    // Ear tufts grow out of the top of the head.
    b.beam([x * 0.9, 0.24, -0.04], [x * 1.6, 0.4, -0.02], 0.07, feathers);
  }
  b.beam([0, 0.05, -0.22], [0, -0.03, -0.29], 0.06, [1, 0.6, 0.1]);
  b.beam([0, -0.3, 0.02], [0, -0.36, 0.1], 0.08, [1, 0.6, 0.1]); // feet
  // Wings from the shoulders: the tips beat up and down.
  for (const side of [-1, 1]) {
    const beat = packMotion(MOTION.beat, 0.45, variant);
    limb(
      b,
      [side * 0.2, 0.08, 0.02],
      [side * 0.78, 0.02, 0.1],
      0.2,
      feathers,
      beat,
    );
    limb(
      b,
      [side * 0.2, -0.02, 0.06],
      [side * 0.62, -0.06, 0.16],
      0.14,
      mix(feathers, BLACK, 0.2),
      beat,
    );
  }
}

const SKINS: readonly Vec3[] = [
  [1, 0.8, 0.64],
  [0.86, 0.6, 0.42],
  [0.5, 0.32, 0.22],
];
const PANTS: readonly Vec3[] = [[0.16, 0.24, 0.5], [0.3, 0.28, 0.34]];
const HEAD = [0.5, 0, 1, 0.3, 1, 0.7, 0, 1];
const CAN = [1, 0, 1, 0.92, 0.75, 1];
const CAN_BLUE: Vec3 = [0.12, 0.3, 0.95];
const CAN_TOP: Vec3 = [0.85, 0.88, 0.95];

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => scale(a, 1 / Math.hypot(...a));

/**
 * A square bar whose far end moves with `swing` while the near end stays put,
 * so that the shader swings it around the joint.
 */
function limb(
  b: Builder,
  from: Vec3,
  to: Vec3,
  width: number,
  color: Vec3,
  swing: number,
): void {
  const along = unit(sub(to, from));
  const u = scale(unit(cross(along, [0, 1, 0.01])), width / 2);
  const v = cross(u, along);
  const corners = [add(u, v), sub(v, u), scale(add(u, v), -1), sub(u, v)];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const normal = unit(add(corners[i]!, corners[j]!));
    b.move(0);
    const a = b.vertex(add(from, corners[i]!), normal, color);
    const d = b.vertex(add(from, corners[j]!), normal, color);
    b.move(swing);
    const c = b.vertex(add(to, corners[j]!), normal, color);
    const e = b.vertex(add(to, corners[i]!), normal, color);
    b.triangle(a, e, c);
    b.triangle(a, c, d);
  }
  b.face(corners.map((c) => add(to, c)).reverse(), color);
  b.move(0);
}

/**
 * A fan in a wild wig, walking up to the rider and holding out a BlueCow,
 * which bobs as if to say: here, take it.
 */
function fan(b: Builder, variant: number, style: number): void {
  const h = 1.6 + variant * 0.3;
  const shirts = SCENERY[style]!.festive.shirts;
  const shirt =
    shirts[Math.floor(variant * 7.3 * shirts.length) % shirts.length]!;
  const skin = SKINS[Math.floor(variant * 37) % SKINS.length]!;
  const pants = PANTS[Math.floor(variant * 13) % PANTS.length]!;
  const step = (phase: number) => packMotion(MOTION.wag, 0.14, variant + phase);
  for (const side of [-1, 1]) {
    const hip: Vec3 = [side * 0.06 * h, 0.46 * h, 0];
    limb(b, hip, [side * 0.06 * h, 0, 0], 0.1 * h, pants, step(side * 0.25));
  }
  b.beam([0, 0.44 * h, 0], [0, 0.8 * h, 0], 0.22 * h, shirt);
  b.lathe([0, 0.81 * h, 0], HEAD, 0.09 * h, 0.2 * h, 6, skin);
  // A big grin.
  b.beam(
    [-0.04 * h, 0.86 * h, -0.09 * h],
    [0.04 * h, 0.86 * h, -0.09 * h],
    0.025 * h,
    [0.6, 0.1, 0.1],
  );
  eyes(b, 0.91 * h, -0.09 * h, 0.035 * h, 0.025 * h);
  const wig = WIGS[Math.floor(variant * 17) % WIGS.length]!;
  b.lathe([0, h * 0.9, 0], BALL, 0.3, 0.4, 7, wig, mix(wig, WHITE, 0.4));
  // The free arm swings with the walk.
  limb(
    b,
    [-0.14 * h, 0.76 * h, 0],
    [-0.18 * h, 0.48 * h, 0.02],
    0.07 * h,
    skin,
    step(0.75),
  );
  // The other holds the BlueCow out toward the rider, offering it.
  const offer = packMotion(MOTION.beat, 0.07, variant);
  const hand: Vec3 = [0.12 * h, 0.72 * h, -0.42 * h];
  limb(b, [0.14 * h, 0.76 * h, 0], hand, 0.07 * h, skin, offer);
  b.move(offer);
  b.lathe(
    [hand[0], hand[1] - 0.02, hand[2]],
    CAN,
    0.06,
    0.2,
    8,
    CAN_BLUE,
    CAN_BLUE,
  );
  b.lathe(
    [hand[0], hand[1] + 0.18, hand[2]],
    [1, 0, 0, 0.1],
    0.06,
    0.02,
    8,
    CAN_TOP,
  );
  b.move(0);
}

const COATS: readonly Vec3[] = [
  [0.78, 0.52, 0.26],
  [0.95, 0.9, 0.82],
  [0.24, 0.2, 0.2],
  [0.55, 0.36, 0.2],
  [0.9, 0.75, 0.45],
];

/** A loose dog, from small to big, running with its tail going. */
function dog(b: Builder, variant: number): void {
  const s = 0.6 + 0.9 * variant; // size
  const coat = COATS[Math.floor(variant * 23) % COATS.length]!;
  const dark = mix(coat, BLACK, 0.45);
  const top = 0.42 * s;
  b.beam([0, top, 0.25 * s], [0, top + 0.02 * s, -0.28 * s], 0.26 * s, coat);
  b.beam(
    [0, top + 0.08 * s, -0.26 * s],
    [0, top + 0.2 * s, -0.4 * s],
    0.2 * s,
    coat,
  );
  b.beam(
    [0, top + 0.15 * s, -0.42 * s],
    [0, top + 0.12 * s, -0.56 * s],
    0.11 * s,
    coat,
  );
  b.beam(
    [0, top + 0.15 * s, -0.56 * s],
    [0, top + 0.15 * s, -0.58 * s],
    0.05 * s,
    NOSE,
  );
  for (const side of [-1, 1]) {
    // Floppy ears.
    b.beam(
      [side * 0.08 * s, top + 0.28 * s, -0.34 * s],
      [side * 0.12 * s, top + 0.12 * s, -0.32 * s],
      0.06 * s,
      dark,
    );
  }
  eyes(b, top + 0.24 * s, -0.48 * s, 0.05 * s, 0.035 * s);
  // Red tongue out, panting.
  b.beam(
    [0, top + 0.07 * s, -0.52 * s],
    [0, top + 0.02 * s, -0.56 * s],
    0.04 * s,
    [0.95, 0.3, 0.35],
  );
  const gallop = (phase: number) =>
    packMotion(MOTION.wag, 0.18 * s, variant + phase);
  for (const side of [-1, 1]) {
    for (const [z, phase] of [[-0.18, 0], [0.18, 0.5]] as const) {
      limb(
        b,
        [side * 0.08 * s, top - 0.05 * s, z * s],
        [side * 0.08 * s, 0, z * s],
        0.07 * s,
        coat,
        gallop(phase + side * 0.1),
      );
    }
  }
  b.move(packMotion(MOTION.wag, 0.25 * s, variant * 3));
  b.beam(
    [0, top + 0.06 * s, 0.26 * s],
    [0, top + 0.3 * s, 0.42 * s],
    0.06 * s,
    coat,
  );
  b.move(0);
}

/** One mesh per runner; empty for unused slots. */
export function createRunner(runner: Runner | undefined, style: number): Mesh {
  const b = createBuilder();
  if (runner) {
    const { kind, variant } = runner;
    if (kind === "rabbit") rabbit(b, variant);
    else if (kind === "bear") bear(b, variant);
    else if (kind === "moose") moose(b, variant);
    else if (kind === "owl") owl(b, variant);
    else if (kind === "dog") dog(b, variant);
    else fan(b, variant, style);
  } else {
    b.face([[0, 0, 0], [0.001, 0, 0], [0, 0, -0.001]], WHITE); // never empty
  }
  return b.build();
}
