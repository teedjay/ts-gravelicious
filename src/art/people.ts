// Spectators, flags and fences. People and flags move in the shader.
import { type Level, MOTION, packMotion, type Prop } from "../contracts.ts";
import { type Builder, mix, type Vec3 } from "./builder.ts";

/**
 * Field, border and cross of the flags; shirts and fences match the style.
 * Dressed for the cold, people wear puffy jackets, scarves and bobble hats; in
 * yukata, robes with a sash. Yukata also brings carp streamers for flags, hand
 * fans for pennants, picnic tarps and bamboo fences. With berets come striped
 * shirts, flags in vertical stripes, and tasting tables under bunting.
 */
export interface Festive {
  readonly flag: readonly [Vec3, Vec3, Vec3];
  readonly shirts: readonly Vec3[];
  readonly fence: Vec3;
  readonly dress?: "cold" | "yukata" | "beret";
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
const CARP: readonly Vec3[] = [
  [0.12, 0.12, 0.16],
  [0.92, 0.2, 0.16],
  [0.2, 0.4, 0.9],
];
const TARP: Vec3 = [0.2, 0.45, 0.9];
const NAVY: Vec3 = [0.1, 0.14, 0.36];
const BERETS: readonly Vec3[] = [[0.1, 0.1, 0.12], NAVY, [0.7, 0.1, 0.14]];
const BERET = [0.7, 0, 1, 0.4, 0.6, 0.9, 0, 1];
const BOTTLE = [1, 0, 1, 0.6, 0.35, 0.75, 0.35, 1];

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
  const beret = style.dress === "beret";
  const striped = beret && look * 3 % 1 < 0.5; // a marinière
  const shirt = striped ? WOOL : pick(style.shirts, look * 7.3);
  const skin = pick(SKINS, look * 3.7);
  const trousers = pick(TROUSERS, look * 13);
  const body = cheering ? packMotion(MOTION.hop, 1, look) : 0;
  b.move(body);
  const cold = style.dress === "cold";
  const robe = style.dress === "yukata";
  for (const side of robe ? [] : [-1, 1]) {
    const x = side * 0.06 * h;
    b.beam(place(x, 0, 0), place(x, 0.46 * h, 0), 0.1 * h, trousers);
  }
  // In winter: a puffy jacket, a scarf, and a bobble hat.
  b.beam(
    place(0, (robe ? 0.02 : 0.44) * h, 0),
    place(0, 0.8 * h, 0),
    (cold ? 0.29 : robe ? 0.24 : 0.22) * h,
    shirt,
  );
  for (const y of striped ? [0.52, 0.62, 0.72] : []) {
    b.beam(place(0, y * h, 0), place(0, (y + 0.04) * h, 0), 0.23 * h, NAVY);
  }
  if (robe) { // the sash
    const sash = pick(style.shirts, look * 5.1 + 0.5);
    b.beam(place(0, 0.5 * h, 0), place(0, 0.58 * h, 0), 0.25 * h, sash);
  }
  b.lathe(place(0, 0.81 * h, 0), HEAD, 0.09 * h, 0.2 * h, 6, skin);
  const hat = cold
    ? pick(style.shirts, look * 5.1 + 0.5)
    : pick(look < 0.3 ? style.shirts : HAIR, look * 5.1);
  if (cold) {
    b.beam(place(0, 0.77 * h, 0), place(0, 0.83 * h, 0), 0.2 * h, hat);
    b.lathe(place(0, 0.9 * h, 0), HEAD, 0.105 * h, 0.14 * h, 6, hat);
    b.lathe(place(0, 1.02 * h, 0), HEAD, 0.05 * h, 0.07 * h, 5, WOOL);
  } else if (beret) {
    const color = pick(BERETS, look * 5.1);
    b.lathe(place(0, 0.94 * h, 0), BERET, 0.12 * h, 0.08 * h, 7, color);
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
    if (side < 0 || look * 11 % 1 >= 0.4) continue;
    if (robe) uchiwa(b, hand, place, look, style);
    else pennant(b, hand, look, style);
  }
  b.move(0);
}

/** A round hand fan, facing the way the person faces. */
function uchiwa(
  b: Builder,
  hand: Vec3,
  place: Place,
  look: number,
  style: Festive,
): void {
  const o = place(0, 0, 0), r = place(1, 0, 0);
  const center: Vec3 = [hand[0], hand[1] + 0.4, hand[2]];
  b.beam(hand, center, 0.03, style.fence);
  const rim: Vec3[] = [];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 2 * Math.PI, c = Math.cos(a) * 0.17;
    rim.push([
      center[0] + (r[0] - o[0]) * c,
      center[1] + Math.sin(a) * 0.17,
      center[2] + (r[2] - o[2]) * c,
    ]);
  }
  const color = pick(style.shirts, look * 3.3);
  b.face(rim, color);
  b.face(rim.toReversed(), mix(color, WOOL, 0.5));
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
    style.dress === "beret",
  );
}

const COLUMNS = [0, 0.27, 0.32, 0.41, 0.46, 0.73, 1];
const ROWS = [0, 0.36, 0.43, 0.57, 0.64, 1];
const THIRDS = [0, 1 / 3, 2 / 3, 1];

/**
 * A cross flag, or one in three vertical stripes, hanging from its top corner
 * along +x; visible from both sides.
 */
function cloth(
  b: Builder,
  [x, y, z]: Vec3,
  width: number,
  height: number,
  flag: Festive["flag"],
  motion: (u: number) => number,
  stripes: boolean,
): void {
  const [field, border, cross] = flag;
  const columns = stripes ? THIRDS : COLUMNS, rows = stripes ? [0, 1] : ROWS;
  for (let i = 0; i < columns.length - 1; i++) {
    for (let j = 0; j < rows.length - 1; j++) {
      const color = stripes
        ? flag[i]!
        : i === 2 || j === 2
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
  if (style.dress === "yukata") { // a picnic tarp, seen from both sides
    const tarp = [[-2.1, -0.8], [1.5, -0.8], [1.5, 0.9], [-2.1, 0.9]].map(
      ([x, z]) => place(x!, 0.04, z!),
    );
    b.face(tarp, TARP);
    b.face(tarp.toReversed(), TARP);
  }
  if (style.dress === "beret") { // a tasting table under bunting
    for (const x of [-2.3, 1.7]) {
      b.beam(place(x, -0.2, 0.5), place(x, 2.4, 0.5), 0.08, style.fence);
    }
    bunting(b, place(-2.3, 2.3, 0.5), place(1.7, 2.3, 0.5), style.flag);
    b.beam(place(0.1, 0, -0.8), place(0.1, 0.8, -0.8), 0.7, WOOL);
    b.lathe(place(0.2, 0.8, -0.8), BOTTLE, 0.06, 0.34, 5, [0.5, 0.05, 0.14]);
  }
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
  const carp = style.dress === "yukata";
  b.beam(place(0, -0.3, 0), place(0, h, 0), 0.12, carp ? style.fence : STEEL);
  b.lathe(place(0, h, 0), HEAD, 0.13, 0.22, 6, [1, 0.8, 0.2]);
  if (carp) {
    CARP.forEach((color, i) =>
      streamer(
        b,
        place(0.06, h - 0.3 - i * h * 0.22, 0),
        h * (0.36 - 0.06 * i),
        color,
        prop.variant + i * 0.3,
      )
    );
    b.move(0);
    return;
  }
  cloth(
    b,
    place(0.06, h - 0.1, 0),
    h * 0.36,
    h * 0.26,
    style.flag,
    (u) => packMotion(MOTION.flap, 0.45 * u, prop.variant),
    style.dress === "beret",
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
  if (style.dress === "yukata") { // a bamboo lattice
    for (const t of [0.25, 0.5, 0.75]) {
      b.beam(point(t, -0.1), point(t, 1.15), 0.06, style.fence);
    }
  }
}

/** A carp streamer: a tube that tapers along +x and flaps in the wind. */
function streamer(
  b: Builder,
  [x, y, z]: Vec3,
  length: number,
  color: Vec3,
  phase: number,
): void {
  const r = length * 0.16;
  const stations = [0, 0.35, 0.7, 1];
  const radii = [1, 1, 0.75, 0.4];
  const flap = (u: number) => b.move(packMotion(MOTION.flap, 0.45 * u, phase));
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * Math.PI / 2, c = a + Math.PI / 2;
      const m = a + Math.PI / 4;
      const normal: Vec3 = [0, Math.cos(m), Math.sin(m)];
      const shade = (k + i) % 2 ? color : mix(color, WOOL, 0.3); // scales
      const corner = (s: number, angle: number) => {
        const u = stations[s]!, radius = r * radii[s]!;
        flap(u);
        return b.vertex(
          [
            x + u * length,
            y - r + Math.cos(angle) * radius,
            z + Math.sin(angle) * radius,
          ],
          normal,
          shade,
        );
      };
      const p = corner(k, a), q = corner(k, c);
      const s = corner(k + 1, c), t = corner(k + 1, a);
      b.triangle(p, q, s);
      b.triangle(p, s, t);
    }
  }
  // Eyes, and the tail fin.
  flap(0.1);
  const eye = x + length * 0.1, low = y - r * 0.6;
  b.beam([eye, low, z - r * 1.02], [eye, low, z + r * 1.02], r * 0.35, WOOL);
  flap(1);
  const fin: Vec3[] = [
    [x + length, y - r, z],
    [x + length * 1.15, y - r * 1.8, z],
    [x + length * 1.15, y - r * 0.2, z],
  ];
  b.face(fin, color);
  b.face(fin.toReversed(), color);
}

/** A string of pennants between two points, seen from both sides. */
export function bunting(
  b: Builder,
  from: Vec3,
  to: Vec3,
  colors: readonly Vec3[],
): void {
  b.beam(from, to, 0.03, WOOL);
  const at = (t: number, down: number): Vec3 => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t - down,
    from[2] + (to[2] - from[2]) * t,
  ];
  for (let i = 0; i < 8; i++) {
    const pennant = [
      at(i / 8 + 0.01, 0),
      at((i + 1) / 8 - 0.01, 0),
      at((i + 0.5) / 8, 0.35),
    ];
    const color = colors[i % colors.length]!;
    b.face(pennant, color);
    b.face(pennant.toReversed(), color);
  }
}
