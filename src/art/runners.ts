// Animals that cross the tracks and crazy fans, each facing -z with its feet
// at y = 0.
import {
  type Mesh,
  MOTION,
  packMotion,
  type Runner,
  type Theme,
} from "../contracts.ts";
import { type Builder, createBuilder, mix, type Vec3 } from "./builder.ts";
import { BALL as ROUND, spike } from "./shapes.ts";
import { SCENERY } from "./styles.ts";

const WHITE: Vec3 = [1, 1, 1];
const BLACK: Vec3 = [0.08, 0.07, 0.08];
const NOSE: Vec3 = [0.12, 0.08, 0.08];
const RED: Vec3 = [0.9, 0.12, 0.12];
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
function rabbit(b: Builder, variant: number, theme: Theme): void {
  // In winter, a white mountain hare; in autumn, a brown hare.
  const cold = theme === "winter", hare = theme === "autumn";
  const fur = cold
    ? mix([0.95, 0.96, 1], [0.86, 0.88, 0.94], variant)
    : hare
    ? mix([0.64, 0.44, 0.26], [0.56, 0.38, 0.22], variant)
    : mix([0.6, 0.48, 0.38], [0.78, 0.74, 0.7], variant);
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
      [x * 1.6, hare ? 0.76 : 0.68, -0.14],
      0.06,
      cold || hare ? mix(fur, BLACK, 0.3) : fur, // dark-tipped ears
      packMotion(MOTION.wag, 0.05, variant + x),
    );
  }
}

function bear(b: Builder, variant: number, theme: Theme): void {
  if (theme === "autumn") return boar(b, variant);
  // In winter, a polar bear: creamy white, with a longer neck. In spring, a
  // black moon bear with a white crescent on its chest.
  const cold = theme === "winter", moon = theme === "spring";
  const fur = cold
    ? mix([0.98, 0.96, 0.88], [0.92, 0.9, 0.8], variant)
    : moon
    ? mix([0.1, 0.09, 0.1], [0.17, 0.15, 0.14], variant)
    : mix([0.55, 0.34, 0.17], [0.42, 0.27, 0.15], variant);
  if (moon) {
    for (const side of [-1, 1]) {
      b.beam([side * 0.32, 0.68, -0.46], [0, 0.46, -0.46], 0.1, WHITE);
    }
  }
  if (cold) b.beam([0, 0.9, -0.3], [0, 0.95, -0.6], 0.6, fur);
  b.beam([0, 0.75, 0.5], [0, 0.85, -0.45], 1, fur);
  b.beam([0, 0.95, -0.5], [0, 0.95, -0.95], 0.55, fur);
  b.beam(
    [0, 0.88, -0.95],
    [0, 0.86, -1.15],
    0.26,
    cold ? fur : mix(fur, WHITE, 0.4),
  );
  b.beam([0, 0.92, -1.15], [0, 0.92, -1.18], 0.09, NOSE);
  for (const x of [-0.2, 0.2]) {
    b.beam([x, 1.2, -0.7], [x, 1.32, -0.7], 0.14, fur);
  }
  legs(b, 0.3, -0.35, 0.4, 0.55, 0.26, fur, 0.3, variant);
  eyes(b, 1.06, -0.96, 0.12, 0.06);
}

function moose(b: Builder, variant: number, cold: boolean): void {
  if (cold) return reindeer(b, variant);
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

/** A reindeer: grey-brown, with a white mane and tall branching antlers. */
function reindeer(b: Builder, variant: number): void {
  const coat = mix([0.5, 0.42, 0.36], [0.4, 0.33, 0.28], variant);
  const pale: Vec3 = [0.94, 0.92, 0.88];
  const antler: Vec3 = [0.88, 0.8, 0.64];
  b.beam([0, 1.25, 0.55], [0, 1.35, -0.55], 0.75, coat);
  b.beam([0, 1.3, 0.6], [0, 1.32, 0.66], 0.5, pale); // the white rump
  b.beam([0, 1.45, -0.55], [0, 1.75, -0.8], 0.36, coat);
  b.beam([0, 1.3, -0.6], [0, 1.55, -0.75], 0.32, pale); // the mane
  b.beam([0, 1.78, -0.8], [0, 1.62, -1.15], 0.26, coat);
  b.beam([0, 1.6, -1.15], [0, 1.58, -1.2], 0.12, mix(coat, BLACK, 0.5));
  for (const side of [-1, 1]) {
    const x = side * 0.1;
    // Each antler sweeps back and up, with tines forward.
    b.beam([x, 1.85, -0.85], [side * 0.3, 2.3, -0.7], 0.07, antler);
    b.beam([side * 0.3, 2.3, -0.7], [side * 0.42, 2.75, -0.85], 0.06, antler);
    b.beam([side * 0.42, 2.75, -0.85], [side * 0.36, 3, -1.05], 0.05, antler);
    for (const [y, z] of [[2.1, -0.78], [2.5, -0.76], [2.8, -0.9]] as const) {
      const t = (y - 1.85) / 1.15;
      b.beam(
        [side * (0.12 + 0.28 * t), y, z],
        [side * (0.1 + 0.25 * t), y + 0.2, z - 0.25],
        0.045,
        antler,
      );
    }
    b.beam([x, 1.9, -0.9], [x * 0.6, 1.95, -1.15], 0.06, antler); // the shovel
  }
  legs(b, 0.2, -0.4, 0.42, 1.05, 0.14, coat, 0.4, variant);
  eyes(b, 1.78, -1, 0.12, 0.05);
}

/** One round body with the head, ear tufts and face on it; wings beat. */
function owl(b: Builder, variant: number, cold: boolean): void {
  // In winter, a snowy owl: white, flecked with black, with yellow eyes.
  const feathers = cold
    ? [0.96, 0.96, 0.98] as const
    : mix([0.78, 0.5, 0.24], [0.62, 0.42, 0.26], variant);
  const belly = mix(feathers, WHITE, 0.45);
  if (cold) {
    for (let i = 0; i < 14; i++) { // flecks, on the back and sides
      const a = i * 2.4 + variant * 5, y = -0.2 + (i % 5) * 0.09;
      const x = Math.sin(a) * 0.25, z = 0.05 + Math.abs(Math.cos(a)) * 0.17;
      b.beam([x, y, z], [x * 1.04, y + 0.03, z * 1.04], 0.05, BLACK);
    }
  }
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
      cold ? [1, 0.85, 0.15] : WHITE,
      cold ? [1, 0.85, 0.15] : WHITE,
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
  const { theme } = SCENERY[style]!;
  const cold = theme === "winter", happi = theme === "spring";
  const beret = theme === "autumn";
  const shirts = SCENERY[style]!.festive.shirts;
  const shirt = beret
    ? WHITE
    : shirts[Math.floor(variant * 7.3 * shirts.length) % shirts.length]!;
  const skin = SKINS[Math.floor(variant * 37) % SKINS.length]!;
  const pants = PANTS[Math.floor(variant * 13) % PANTS.length]!;
  const step = (phase: number) => packMotion(MOTION.wag, 0.14, variant + phase);
  for (const side of [-1, 1]) {
    const hip: Vec3 = [side * 0.06 * h, 0.46 * h, 0];
    limb(b, hip, [side * 0.06 * h, 0, 0], 0.1 * h, pants, step(side * 0.25));
  }
  b.beam(
    [0, (happi ? 0.38 : 0.44) * h, 0],
    [0, 0.8 * h, 0],
    (cold ? 0.3 : happi ? 0.24 : 0.22) * h,
    shirt,
  );
  for (const y of beret ? [0.5, 0.6, 0.7] : []) { // a marinière
    b.beam([0, y * h, 0], [0, (y + 0.04) * h, 0], 0.23 * h, [0.1, 0.14, 0.36]);
  }
  if (happi) { // the white collar of a happi coat
    for (const x of [-0.05, 0.05]) {
      b.beam(
        [x * h, 0.8 * h, -0.12 * h],
        [x * h * 0.4, 0.4 * h, -0.12 * h],
        0.03 * h,
        WHITE,
      );
    }
  }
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
  if (cold) {
    // A huge striped bobble hat and a long scarf instead of the wig.
    b.lathe([0, h * 0.9, 0], HEAD, 0.11 * h, 0.2 * h, 7, wig);
    b.lathe([0, h * 0.97, 0], HEAD, 0.115 * h, 0.03 * h, 7, WHITE);
    b.lathe([0, h * 1.08, 0], BALL, 0.08 * h, 0.08 * h, 6, WHITE);
    b.beam([0, 0.77 * h, 0], [0, 0.82 * h, 0], 0.2 * h, wig);
    b.move(packMotion(MOTION.wag, 0.1, variant));
    b.beam(
      [0.05 * h, 0.79 * h, 0.08 * h],
      [0.1 * h, 0.55 * h, 0.2 * h],
      0.05 * h,
      wig,
    );
    b.move(0);
  } else if (happi) {
    // Black hair under a white headband with a red sun, knotted at the back.
    b.lathe([0, h * 0.89, 0], HEAD, 0.1 * h, 0.13 * h, 7, BLACK);
    b.lathe([0, h * 0.9, 0], [1, 0, 1, 1], 0.1 * h, 0.035 * h, 7, WHITE);
    b.beam([0, 0.92 * h, -0.1 * h], [0, 0.92 * h, -0.11 * h], 0.03 * h, RED);
    b.beam([0, 0.92 * h, 0.09 * h], [0, 0.86 * h, 0.16 * h], 0.03 * h, WHITE);
  } else if (beret) {
    const hat = [0.7, 0, 1, 0.4, 0.6, 0.9, 0, 1];
    b.lathe([0, h * 0.94, 0], hat, 0.13 * h, 0.08 * h, 7, BLACK);
  } else {
    b.lathe([0, h * 0.9, 0], BALL, 0.3, 0.4, 7, wig, mix(wig, WHITE, 0.4));
  }
  // The free arm swings with the walk.
  limb(
    b,
    [-0.14 * h, 0.76 * h, 0],
    [-0.18 * h, 0.48 * h, 0.02],
    0.07 * h,
    skin,
    step(0.75),
  );
  if (happi) { // a little ochoko cup, in the swinging hand
    b.move(step(0.75));
    b.lathe(
      [-0.18 * h, 0.44 * h, 0.02],
      [0.6, 0, 1, 1],
      0.035,
      0.04,
      7,
      [0.96, 0.94, 0.88],
    );
    b.move(0);
  }
  // The other holds the drink out toward the rider, offering it.
  const offer = packMotion(MOTION.beat, 0.07, variant);
  const hand: Vec3 = [0.12 * h, 0.72 * h, -0.42 * h];
  limb(b, [0.14 * h, 0.76 * h, 0], hand, 0.07 * h, skin, offer);
  b.move(offer);
  drink(b, hand, theme, variant);
  b.move(0);
}

const COCOA: Vec3 = [0.36, 0.2, 0.12];
const CREAM: Vec3 = [0.97, 0.93, 0.84];
const GOLD: Vec3 = [0.95, 0.75, 0.25];
const MUG = [1, 0, 1.05, 1];
const TOKKURI = [
  0.6,
  0,
  0.95,
  0.15,
  1,
  0.35,
  0.75,
  0.6,
  0.3,
  0.76,
  0.27,
  0.9,
  0.42,
  1,
  0,
  1,
];
const BOTTLE = [0.9, 0, 1, 0.05, 1, 0.55, 0.8, 0.68, 0.34, 0.8, 0.33, 1];

/**
 * The drink in the offering hand, by theme: a BlueCow can in summer, hot
 * cocoa in winter, sake in spring and champagne in autumn. Vertices that follow
 * the hand use the current motion; steam and fizz have their own.
 */
function drink(b: Builder, [x, y, z]: Vec3, theme: Theme, variant: number) {
  const offer = packMotion(MOTION.beat, 0.07, variant);
  const puffs = (spots: readonly Vec3[], size: number, color: Vec3) => {
    spots.forEach(([px, py, r], i) => {
      b.move(packMotion(MOTION.beat, size, variant + i * 0.27));
      b.lathe([x + px, y + py, z], BALL, r, r * 1.6, 6, color);
    });
    b.move(offer);
  };
  if (theme === "winter") { // a mug of hot cocoa, steaming
    const mug: Vec3 = variant < 0.5 ? [0.82, 0.12, 0.14] : CREAM;
    b.lathe([x, y - 0.02, z], MUG, 0.075, 0.16, 8, mug);
    b.lathe([x, y + 0.13, z], [1, 0, 0, 0.1], 0.075, 0.02, 8, COCOA);
    b.lathe([x, y + 0.12, z], BALL, 0.055, 0.08, 7, WHITE);
    b.beam([x + 0.01, y + 0.2, z - 0.01], [x, y + 0.22, z], 0.03, [
      1,
      0.8,
      0.85,
    ]);
    for (
      const [ax, ay, bx, by] of [[0, 0.11, 0.04, 0.11], [
        0.04,
        0.11,
        0.04,
        0.03,
      ], [0.04, 0.03, 0, 0.03]] as const
    ) {
      b.beam(
        [x + 0.07 + ax, y + ay, z],
        [x + 0.07 + bx, y + by, z],
        0.025,
        mug,
      );
    }
    puffs(
      [[0.01, 0.3, 0.035], [-0.03, 0.38, 0.03], [0.02, 0.45, 0.025]],
      0.04,
      [0.92, 0.94, 0.98],
    );
  } else if (theme === "spring") { // a tokkuri of sake with an indigo band
    b.lathe([x, y - 0.08, z], TOKKURI, 0.08, 0.3, 8, CREAM, [1, 0.98, 0.94]);
    b.lathe([x, y - 0.02, z], [1, 0, 1, 1], 0.083, 0.05, 8, [0.15, 0.25, 0.62]);
  } else if (theme === "autumn") { // champagne, popped and fizzing
    b.lathe([x, y - 0.12, z], BOTTLE, 0.065, 0.36, 8, [0.06, 0.28, 0.14]);
    b.lathe([x, y - 0.05, z], [1, 0, 1, 1], 0.067, 0.09, 8, CREAM);
    b.lathe([x, y + 0.15, z], [1, 0, 1, 1, 0, 1], 0.026, 0.1, 8, GOLD);
    puffs(
      [[0, 0.29, 0.025], [-0.03, 0.33, 0.02], [0.03, 0.34, 0.018], [
        0.01,
        0.39,
        0.02,
      ]],
      0.05,
      [1, 0.95, 0.7],
    );
  } else {
    b.lathe([x, y - 0.02, z], CAN, 0.06, 0.2, 8, CAN_BLUE);
    b.lathe([x, y + 0.18, z], [1, 0, 0, 0.1], 0.06, 0.02, 8, CAN_TOP);
  }
}

const COATS: readonly Vec3[] = [
  [0.78, 0.52, 0.26],
  [0.95, 0.9, 0.82],
  [0.24, 0.2, 0.2],
  [0.55, 0.36, 0.2],
  [0.9, 0.75, 0.45],
];

// Shibas: red, black and tan, and cream.
const SHIBAS: readonly Vec3[] = [
  [0.86, 0.5, 0.22],
  [0.8, 0.42, 0.18],
  [0.2, 0.16, 0.14],
  [0.92, 0.84, 0.7],
];

// Huskies, in winter.
const HUSKIES: readonly Vec3[] = [
  [0.5, 0.52, 0.58],
  [0.22, 0.22, 0.26],
  [0.72, 0.5, 0.32],
];

/** A loose dog, from small to big, running with its tail going. */
function dog(b: Builder, variant: number, theme: Theme): void {
  // Huskies in winter, and Shiba Inus in spring: pointy ears, a white mask.
  const shiba = theme === "spring", cold = theme !== "summer";
  const s = shiba ? 0.6 + 0.3 * variant : 0.6 + 0.9 * variant; // size
  const coats = shiba ? SHIBAS : cold ? HUSKIES : COATS;
  const coat = coats[Math.floor(variant * 23) % coats.length]!;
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
    // Floppy ears; a husky's stand up.
    b.beam(
      [side * 0.08 * s, top + (cold ? 0.22 : 0.28) * s, -0.34 * s],
      [side * 0.1 * s, top + (cold ? 0.38 : 0.12) * s, -0.33 * s],
      0.06 * s,
      cold ? coat : dark,
    );
  }
  if (cold) { // the white mask and chest
    b.beam(
      [0, top + 0.1 * s, -0.42 * s],
      [0, top + 0.1 * s, -0.55 * s],
      0.1 * s,
      WHITE,
    );
    b.beam(
      [0, top - 0.04 * s, -0.25 * s],
      [0, top + 0.1 * s, -0.33 * s],
      0.18 * s,
      WHITE,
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
  if (shiba) { // curled over the back
    b.beam(
      [0, top + 0.3 * s, 0.42 * s],
      [0, top + 0.22 * s, 0.22 * s],
      0.07 * s,
      coat,
    );
  }
  b.move(0);
}

/** One mesh per runner; empty for unused slots. */
export function createRunner(runner: Runner | undefined, style: number): Mesh {
  const b = createBuilder();
  if (runner) {
    const { kind, variant } = runner;
    // Each theme has its own kinds of the same animals.
    const theme = SCENERY[style]!.theme;
    const cold = theme === "winter", spring = theme === "spring";
    const autumn = theme === "autumn";
    if (kind === "rabbit") {
      if (spring) macaque(b, variant);
      else rabbit(b, variant, theme);
    } else if (kind === "bear") bear(b, variant, theme);
    else if (kind === "moose") {
      if (spring || autumn) deer(b, variant, autumn);
      else moose(b, variant, cold);
    } else if (kind === "owl") {
      if (spring || autumn) pheasant(b, variant, autumn);
      else owl(b, variant, cold);
    } else if (kind === "dog") {
      if (autumn) poodle(b, variant);
      else dog(b, variant, theme);
    } else fan(b, variant, style);
  } else {
    b.face([[0, 0, 0], [0.001, 0, 0], [0, 0, -0.001]], WHITE); // never empty
  }
  return b.build();
}

// Spring

/** A Japanese macaque: grey-brown, hunched, with a red face. */
function macaque(b: Builder, variant: number): void {
  const fur = mix([0.62, 0.54, 0.46], [0.5, 0.43, 0.37], variant);
  const face: Vec3 = [0.92, 0.45, 0.42];
  b.beam([0, 0.3, 0.12], [0, 0.48, -0.08], 0.32, fur);
  b.beam([0, 0.52, -0.12], [0, 0.66, -0.2], 0.24, fur);
  b.beam([0, 0.56, -0.3], [0, 0.6, -0.34], 0.15, face);
  eyes(b, 0.62, -0.34, 0.04, 0.03);
  for (const x of [-0.12, 0.12]) {
    b.beam([x, 0.62, -0.17], [x * 1.3, 0.62, -0.16], 0.07, face); // ears
  }
  legs(b, 0.1, -0.15, 0.14, 0.3, 0.09, fur, 0.12, variant);
  b.beam([0, 0.4, 0.25], [0, 0.44, 0.32], 0.06, fur); // a stubby tail
}

/**
 * A sika deer: red-brown with white spots and a white rump. A red deer stag
 * has no spots, but big antlers.
 */
function deer(b: Builder, variant: number, stag: boolean): void {
  const coat = stag
    ? mix([0.54, 0.3, 0.16], [0.46, 0.26, 0.15], variant)
    : mix([0.66, 0.38, 0.2], [0.56, 0.32, 0.2], variant);
  const spot: Vec3 = [0.97, 0.94, 0.86];
  const antler: Vec3 = [0.86, 0.78, 0.6];
  b.beam([0, 1, 0.45], [0, 1.05, -0.45], 0.5, coat);
  b.beam([0, 1, 0.5], [0, 1, 0.53], 0.36, spot);
  b.beam([0, 1.15, -0.45], [0, 1.45, -0.62], 0.22, coat);
  b.beam([0, 1.48, -0.6], [0, 1.4, -0.88], 0.18, coat);
  b.beam([0, 1.4, -0.88], [0, 1.39, -0.91], 0.08, BLACK);
  for (const side of [-1, 1]) {
    b.beam([side * 0.08, 1.55, -0.6], [side * 0.24, 1.6, -0.58], 0.07, coat);
    for (let i = 0; i < (stag ? 0 : 5); i++) {
      const z = -0.32 + i * 0.16, y = 1.06 + (i % 2) * 0.1;
      b.beam([side * 0.24, y, z], [side * 0.26, y, z], 0.06, spot);
    }
    if (stag) {
      const s = side;
      b.beam([s * 0.06, 1.55, -0.62], [s * 0.3, 2.15, -0.5], 0.05, antler);
      b.beam([s * 0.3, 2.15, -0.5], [s * 0.42, 2.55, -0.6], 0.045, antler);
      for (
        const [x, y, z, X, Y, Z] of [
          [0.1, 1.68, -0.6, 0.14, 1.8, -0.84],
          [0.21, 1.9, -0.55, 0.28, 2.05, -0.78],
          [0.34, 2.3, -0.54, 0.52, 2.5, -0.46],
        ] as const
      ) b.beam([s * x, y, z], [s * X, Y, Z], 0.035, antler);
    } else if (variant < 0.5) { // a stag
      b.beam(
        [side * 0.06, 1.55, -0.62],
        [side * 0.16, 1.9, -0.55],
        0.04,
        antler,
      );
      b.beam([side * 0.1, 1.7, -0.6], [side * 0.12, 1.8, -0.75], 0.035, antler);
    }
  }
  legs(b, 0.16, -0.35, 0.38, 0.85, 0.09, coat, 0.35, variant);
  eyes(b, 1.5, -0.8, 0.08, 0.04);
}

/**
 * A green pheasant with a long tail and a red face, or the Gallic rooster with
 * golden hackles, a red comb and a dark sickle tail; wings beat.
 */
function pheasant(b: Builder, variant: number, rooster: boolean): void {
  const green = rooster
    ? mix([0.74, 0.26, 0.1], [0.62, 0.2, 0.1], variant)
    : mix([0.12, 0.42, 0.3], [0.18, 0.48, 0.24], variant);
  const neck: Vec3 = rooster ? [1, 0.62, 0.18] : [0.18, 0.22, 0.5];
  b.beam([0, -0.05, 0.18], [0, 0, -0.15], 0.26, green);
  b.beam([0, 0, -0.15], [0, 0.28, -0.24], 0.12, neck);
  b.beam([0, 0.3, -0.22], [0, 0.32, -0.36], 0.1, neck);
  b.beam([0, 0.28, -0.3], [0, 0.35, -0.33], 0.11, RED); // the wattle
  b.beam([0, 0.31, -0.36], [0, 0.3, -0.42], 0.04, [0.9, 0.8, 0.5]);
  eyes(b, 0.34, -0.33, 0.045, 0.025);
  if (rooster) {
    b.beam([0, 0.4, -0.26], [0, 0.44, -0.4], 0.07, RED); // the comb
    const tail: Vec3 = [0.08, 0.2, 0.16];
    b.beam([0, 0, 0.15], [0, 0.45, 0.4], 0.1, tail);
    b.beam([0, 0.45, 0.4], [0, 0.3, 0.6], 0.08, tail);
    b.beam([0, 0.02, 0.2], [0, 0.3, 0.5], 0.07, mix(tail, WHITE, 0.15));
  } else b.beam([0, 0, 0.15], [0, 0.08, 0.8], 0.07, [0.5, 0.44, 0.3]);
  for (const x of [-0.05, 0.05]) {
    const leg: Vec3 = rooster ? [0.95, 0.75, 0.2] : [0.75, 0.6, 0.55];
    b.beam([x, -0.12, 0], [x, -0.32, 0.02], 0.04, leg);
  }
  for (const side of [-1, 1]) {
    limb(
      b,
      [side * 0.12, 0.04, 0],
      [side * 0.6, 0, 0.12],
      0.18,
      mix(green, BLACK, 0.2),
      packMotion(MOTION.beat, 0.4, variant),
    );
  }
}

// Autumn

/** A wild boar: bristly, with a wedge of a snout, tusks and a mane. */
function boar(b: Builder, variant: number): void {
  const fur = mix([0.32, 0.24, 0.18], [0.42, 0.31, 0.22], variant);
  const dark = mix(fur, BLACK, 0.45);
  b.beam([0, 0.56, 0.45], [0, 0.6, -0.35], 0.6, fur);
  b.beam([0, 0.62, -0.35], [0, 0.52, -0.7], 0.44, fur);
  b.beam([0, 0.5, -0.7], [0, 0.44, -0.92], 0.24, fur);
  b.beam([0, 0.44, -0.92], [0, 0.44, -0.96], 0.18, [0.62, 0.45, 0.42]);
  for (const side of [-1, 1]) {
    spike(b, [side * 0.1, 0.38, -0.82], [side * 0.15, 0.56, -0.9], 0.03, WHITE);
    b.beam([side * 0.13, 0.8, -0.45], [side * 0.18, 0.95, -0.42], 0.08, dark);
  }
  for (let i = 0; i < 6; i++) { // the mane, along the back
    const z = -0.5 + i * 0.16;
    spike(
      b,
      [0, 0.82 + (i < 3 ? 0.02 : 0), z],
      [0, 1.02 - i * 0.02, z + 0.08],
      0.07,
      dark,
    );
  }
  legs(b, 0.17, -0.25, 0.32, 0.3, 0.11, dark, 0.3, variant);
  eyes(b, 0.68, -0.74, 0.12, 0.04);
  b.move(packMotion(MOTION.wag, 0.12, variant));
  b.beam([0, 0.7, 0.74], [0, 0.5, 0.82], 0.04, dark);
  b.move(0);
}

// Poodles: white, apricot and black.
const POODLES: readonly Vec3[] = [
  [0.97, 0.95, 0.92],
  [0.94, 0.68, 0.42],
  [0.14, 0.12, 0.14],
];

/** A poodle in a show clip: pompoms on its feet, hips, tail and head. */
function poodle(b: Builder, variant: number): void {
  const coat = POODLES[Math.floor(variant * 23) % POODLES.length]!;
  const s = 0.6 + 0.5 * variant, top = 0.45 * s;
  const puff = (x: number, y: number, z: number, r: number) =>
    b.lathe([x, y, z], ROUND, r * s, r * s, 6, coat);
  b.beam([0, top, 0.22 * s], [0, top + 0.02 * s, -0.2 * s], 0.15 * s, coat);
  puff(0, top + 0.03 * s, -0.18 * s, 0.17); // the mane
  puff(0, top + 0.02 * s, 0.22 * s, 0.1); // the hips
  b.beam(
    [0, top + 0.1 * s, -0.24 * s],
    [0, top + 0.32 * s, -0.32 * s],
    0.09 * s,
    coat,
  );
  puff(0, top + 0.4 * s, -0.34 * s, 0.11); // the head
  puff(0, top + 0.53 * s, -0.33 * s, 0.08); // the topknot
  for (const x of [-0.1, 0.1]) puff(x * s, top + 0.3 * s, -0.32 * s, 0.07); // ears
  b.beam(
    [0, top + 0.37 * s, -0.42 * s],
    [0, top + 0.33 * s, -0.56 * s],
    0.07 * s,
    coat,
  );
  b.beam(
    [0, top + 0.34 * s, -0.56 * s],
    [0, top + 0.34 * s, -0.58 * s],
    0.04 * s,
    NOSE,
  );
  eyes(b, top + 0.44 * s, -0.44 * s, 0.045 * s, 0.03 * s);
  for (const side of [-1, 1]) {
    for (const [z, phase] of [[-0.16, 0], [0.18, 0.5]] as const) {
      const swing = packMotion(
        MOTION.wag,
        0.16 * s,
        variant + phase + side * 0.1,
      );
      const foot: Vec3 = [side * 0.07 * s, 0.06 * s, z * s];
      limb(
        b,
        [side * 0.07 * s, top - 0.04 * s, z * s],
        foot,
        0.05 * s,
        coat,
        swing,
      );
      b.move(swing);
      puff(foot[0], foot[1], foot[2], 0.07);
      b.move(0);
    }
  }
  b.move(packMotion(MOTION.wag, 0.25 * s, variant * 3));
  b.beam(
    [0, top + 0.04 * s, 0.24 * s],
    [0, top + 0.28 * s, 0.36 * s],
    0.04 * s,
    coat,
  );
  puff(0, top + 0.3 * s, 0.37 * s, 0.08);
  b.move(0);
}
