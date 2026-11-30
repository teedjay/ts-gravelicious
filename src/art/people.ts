// Spectators, flags and fences. People and flags move in the shader.
import { type Level, MOTION, packMotion, type Prop } from "../contracts.ts";
import type { Builder, Vec3 } from "./builder.ts";

/** Field, border and cross of the flags; shirts and fences match the style. */
export interface Festive {
  readonly flag: readonly [Vec3, Vec3, Vec3];
  readonly shirts: readonly Vec3[];
  readonly fence: Vec3;
  readonly cold?: boolean; // dressed for winter
}

const SKINS: readonly Vec3[] = [
  [1, 0.8, 0.64],
  [0.86, 0.6, 0.42],
  [0.5, 0.32, 0.22],
];
const HAIR: readonly Vec3[] = [
  [0.95, 0.8, 0.4],
  [0.4, 0.24, 0.14],
  [0.14, 0.12, 0.14],
  [0.8, 0.36, 0.14],
];
const DOGS: readonly Vec3[] = [
  [0.75, 0.5, 0.26],
  [0.95, 0.9, 0.82],
  [0.24, 0.2, 0.2],
];
const TROUSERS: readonly Vec3[] = [[0.16, 0.24, 0.5], [0.3, 0.28, 0.34]];
const STEEL: Vec3 = [0.75, 0.78, 0.84];
const WOOL: Vec3 = [1, 1, 1];
const HEAD = [0.5, 0, 1, 0.3, 1, 0.7, 0, 1];

const pick = <T>(list: readonly T[], t: number): T =>
  list[Math.floor((t % 1) * list.length)]!;

/** Maps (right, up, forward) around a prop to the world. */
type Place = (right: number, up: number, forward: number) => Vec3;

function placeOf(level: Level, { x, p, facing }: Prop): Place {
  const sin = Math.sin(facing), cos = Math.cos(facing);
  const ground = level.groundAt(x, p);
  return (right, up, forward) => [
    x + cos * right + sin * forward,
    ground + up,
    -(p - sin * right + cos * forward),
  ];
}

export function drawPerson(
  b: Builder,
  place: Place,
  height: number,
  look: number, // random, 0..1
  style: Festive,
  cheering: boolean,
): void {
  const h = height;
  const shirt = pick(style.shirts, look * 7.3);
  const skin = pick(SKINS, look * 3.7);
  const trousers = pick(TROUSERS, look * 13);
  const body = cheering ? packMotion(MOTION.hop, 1, look) : 0;
  b.move(body);
  for (const side of [-1, 1]) {
    const x = side * 0.06 * h;
    b.beam(place(x, 0, 0), place(x, 0.46 * h, 0), 0.1 * h, trousers);
  }
  const cold = style.cold === true;
  // In winter: a puffy jacket, a scarf, and a bobble hat.
  b.beam(
    place(0, 0.44 * h, 0),
    place(0, 0.8 * h, 0),
    (cold ? 0.29 : 0.22) * h,
    shirt,
  );
  b.lathe(place(0, 0.81 * h, 0), HEAD, 0.09 * h, 0.2 * h, 6, skin);
  const hat = cold
    ? pick(style.shirts, look * 5.1 + 0.5)
    : pick(look < 0.3 ? style.shirts : HAIR, look * 5.1);
  if (cold) {
    b.beam(place(0, 0.77 * h, 0), place(0, 0.83 * h, 0), 0.2 * h, hat);
    b.lathe(place(0, 0.9 * h, 0), HEAD, 0.105 * h, 0.14 * h, 6, hat);
    b.lathe(place(0, 1.02 * h, 0), HEAD, 0.05 * h, 0.07 * h, 5, WOOL);
  } else b.lathe(place(0, 0.93 * h, 0), HEAD, 0.1 * h, 0.1 * h, 6, hat);
  const hands = cold ? hat : skin; // mittens
  for (const side of [-1, 1]) {
    const shoulder = place(side * 0.14 * h, 0.76 * h, 0);
    if (!cheering) {
      b.move(0);
      b.beam(shoulder, place(side * 0.17 * h, 0.45 * h, 0.04), 0.07 * h, shirt);
      continue;
    }
    b.beam(shoulder, place(side * 0.22 * h, 0.95 * h, 0.04), 0.07 * h, shirt);
    b.move(packMotion(MOTION.cheer, 0.1, look));
    const hand = place(side * 0.24 * h, 1.16 * h, 0.05);
    b.beam(place(side * 0.22 * h, 0.93 * h, 0.04), hand, 0.07 * h, hands);
    if (side > 0 && look * 11 % 1 < 0.4) pennant(b, hand, look, style);
  }
  b.move(0);
}

/** A small hand flag. */
function pennant(b: Builder, hand: Vec3, look: number, style: Festive): void {
  const top: Vec3 = [hand[0], hand[1] + 0.6, hand[2]];
  b.beam(hand, top, 0.03, STEEL);
  cloth(
    b,
    top,
    0.5,
    0.34,
    style.flag,
    (u) => packMotion(MOTION.cheer, 0.1 + 0.2 * u, look),
  );
}

const COLUMNS = [0, 0.27, 0.32, 0.41, 0.46, 0.73, 1];
const ROWS = [0, 0.36, 0.43, 0.57, 0.64, 1];

/** A cross flag hanging from its top corner along +x; visible from both sides. */
function cloth(
  b: Builder,
  [x, y, z]: Vec3,
  width: number,
  height: number,
  [field, border, cross]: Festive["flag"],
  motion: (u: number) => number,
  columns = COLUMNS,
  rows = ROWS,
): void {
  for (let i = 0; i < columns.length - 1; i++) {
    for (let j = 0; j < rows.length - 1; j++) {
      const color = i === 2 || j === 2
        ? cross
        : (i >= 1 && i <= 3) || (j >= 1 && j <= 3)
        ? border
        : field;
      for (const side of [1, -1]) {
        const corner = (u: number, v: number) => {
          b.move(motion(u));
          return b.vertex(
            [x + u * width, y - v * height, z],
            // Tilted up, so that the light keeps both sides bright.
            [0, 0.8, 0.6 * side],
            color,
          );
        };
        const a = corner(columns[i]!, rows[j]!);
        const c = corner(columns[i]!, rows[j + 1]!);
        const d = corner(columns[i + 1]!, rows[j + 1]!);
        const e = corner(columns[i + 1]!, rows[j]!);
        if (side > 0) {
          b.triangle(a, c, d);
          b.triangle(a, d, e);
        } else {
          b.triangle(a, d, c);
          b.triangle(a, e, d);
        }
      }
    }
  }
}

export function drawFan(
  b: Builder,
  level: Level,
  prop: Prop,
  style: Festive,
): void {
  drawPerson(b, placeOf(level, prop), prop.size, prop.variant, style, true);
}

/** Two adults, a cheering child and a dog with a wagging tail. */
export function drawFamily(
  b: Builder,
  level: Level,
  prop: Prop,
  style: Festive,
): void {
  const { variant, size } = prop;
  const place = placeOf(level, prop);
  const beside = (offset: number): Place => (right, up, forward) =>
    place(right + offset, up, forward);
  drawPerson(b, beside(-0.8), size, variant, style, false);
  drawPerson(b, beside(0.1), size * 0.6, variant * 3 % 1, style, true);
  if (variant < 0.6) {
    drawPerson(
      b,
      beside(0.9),
      size * 0.95,
      variant * 5 % 1,
      style,
      variant < 0.3,
    );
  }
  const coat = pick(DOGS, variant * 9);
  const dog = beside(-1.5);
  b.beam(dog(0, 0.42, -0.35), dog(0, 0.42, 0.3), 0.24, coat);
  b.beam(dog(0, 0.5, 0.25), dog(0, 0.68, 0.45), 0.18, coat);
  b.beam(dog(0, 0.66, 0.4), dog(0, 0.62, 0.68), 0.13, coat);
  for (const x of [-0.08, 0.08]) {
    for (const z of [-0.28, 0.24]) {
      b.beam(dog(x, 0, z), dog(x, 0.36, z), 0.08, coat);
    }
  }
  b.beam(dog(0, 0.6, 0.35), place(-0.98, 0.8, 0.1), 0.02, [0.9, 0.2, 0.2]);
  b.move(packMotion(MOTION.wag, 0.16, variant));
  b.beam(dog(0, 0.5, -0.33), dog(0, 0.8, -0.5), 0.07, coat);
  b.move(0);
}

export function drawFlag(
  b: Builder,
  level: Level,
  prop: Prop,
  style: Festive,
): void {
  const place = placeOf(level, { ...prop, facing: 0 });
  const h = prop.size;
  b.beam(place(0, -0.3, 0), place(0, h, 0), 0.12, STEEL);
  b.lathe(place(0, h, 0), HEAD, 0.13, 0.22, 6, [1, 0.8, 0.2]);
  cloth(
    b,
    place(0.06, h - 0.1, 0),
    h * 0.36,
    h * 0.26,
    style.flag,
    (u) => packMotion(MOTION.flap, 0.45 * u, prop.variant),
  );
  b.move(0);
}

export function drawFence(
  b: Builder,
  level: Level,
  prop: Prop,
  style: Festive,
): void {
  const dx = Math.sin(prop.facing) * prop.size;
  const dp = Math.cos(prop.facing) * prop.size;
  const point = (t: number, up: number): Vec3 => {
    const x = prop.x + dx * t, p = prop.p + dp * t;
    return [x, level.groundAt(x, p) + up, -p];
  };
  b.beam(point(0, -0.2), point(0, 1.05), 0.13, style.fence);
  for (const up of [0.45, 0.9]) {
    b.beam(point(0, up), point(1, up), 0.09, style.fence);
  }
}
