// Shapes for the props. Each maker takes colors and returns a Shape; the same
// makers with other colors and proportions give the styles their looks.
import type { Level, Prop } from "../contracts.ts";
import { type Builder, CONE, mix, type Vec3 } from "./builder.ts";

export interface Site {
  readonly b: Builder;
  readonly size: number;
  readonly variant: number;
  readonly center: Vec3;
  /** A point relative to the prop, turned by its own yaw. */
  at(x: number, y: number, z: number): Vec3;
  /** The same, with y measured from the ground at that point. */
  on(x: number, y: number, z: number): Vec3;
}

export type Shape = (site: Site) => void;
type Colors = readonly Vec3[];

export function siteOf(b: Builder, level: Level, prop: Prop): Site {
  const { x: px, p, size, variant } = prop;
  const py = level.groundAt(px, p);
  // Landmarks roughly show their front to the rider.
  const yaw = prop.kind === "landmark"
    ? Math.PI + (variant - 0.5) * 1.6
    : variant * 40;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const at = (x: number, y: number, z: number): Vec3 => [
    px + x * cos + z * sin,
    py + y,
    -p - x * sin + z * cos,
  ];
  return {
    b,
    size,
    variant,
    center: [px, py, -p],
    at,
    on(x, y, z) {
      const point = at(x, y, z);
      return [point[0], level.groundAt(point[0], -point[2]) + y, point[2]];
    },
  };
}

/** Reproducible random value per site and key. */
export const random = ({ variant }: Site, key: number): number =>
  variant * (key * 41.7 + 13.3) % 1;

export const pick = (site: Site, colors: Colors, key: number): Vec3 =>
  colors[Math.floor(random(site, key) * colors.length)]!;

export const raise = (p: Vec3, y: number): Vec3 => [p[0], p[1] + y, p[2]];

// Profiles of [radius, height], see Builder.lathe.
export const BALL = [0, -1, 0.8, -0.6, 1, 0.05, 0.72, 0.7, 0, 1];
export const BAND = [1, 0, 1, 1];
const POST = [1, 0, 1, 1, 0, 1.1];
export const DOT = [0, -1, 1, 0, 0, 1];
export const TRUNK = [1, 0, 0.5, 1];
const CAP = [0, 0, 1, 0, 0.75, 0.6, 0, 1];
export const DOME = [1, 0, 0.9, 0.5, 0.5, 0.9, 0, 1];
export const STONE = [1, 0, 0.9, 0.6, 0.5, 0.95, 0, 1];
export const LUMP = [1, 0, 0.8, 0.65, 0, 1];
const SLAB = [0.9, 0, 1, 0.5, 0.85, 0.9, 0, 1];
const CRYSTAL = [0.7, 0, 1, 0.65, 0, 1];
const FLAME = [0, 0, 1, 0.16, 0.78, 0.6, 0, 1];
const GUMDROP = [0.9, 0, 1, 0.12, 0.88, 0.45, 0.55, 0.85, 0, 1];
const SWIRL = [
  ...[0.6, 0, 1, 0.07, 0.95, 0.2, 0.62, 0.27, 0.78, 0.35, 0.7, 0.48],
  ...[0.4, 0.56, 0.5, 0.63, 0.4, 0.75, 0, 1],
];

export const WHITE: Vec3 = [1, 0.98, 0.94];
export const BLACK: Vec3 = [0.13, 0.12, 0.16];
export const WOOD: Vec3 = [0.55, 0.34, 0.18];
const CUT: Vec3 = [0.95, 0.74, 0.42];
export const WATER: Vec3 = [0.2, 0.68, 0.95];

// Helpers

/**
 * A thin pyramid in any direction, such as a leaf or blade; `hang` turns it
 * inside out for one that points down.
 */
export function spike(
  b: Builder,
  from: Vec3,
  to: Vec3,
  w: number,
  color: Vec3,
  hang = false,
): void {
  const rim = [0, 1, 2].map((i): Vec3 => {
    const a = i * 2 * Math.PI / 3;
    return [from[0] + Math.cos(a) * w, from[1], from[2] - Math.sin(a) * w];
  });
  for (let i = 0; i < 3; i++) {
    const side = [rim[i]!, rim[(i + 1) % 3]!, to];
    b.face(hang ? side.reverse() : side, color);
  }
}

/** Box from low to high in the site's local axes. */
export function box(
  { b, at }: Site,
  [x, y, z]: Vec3,
  [X, Y, Z]: Vec3,
  color: Vec3,
): void {
  const p = [
    at(x, y, z),
    at(X, y, z),
    at(X, y, Z),
    at(x, y, Z),
    at(x, Y, z),
    at(X, Y, z),
    at(X, Y, Z),
    at(x, Y, Z),
  ];
  for (
    const [i, j, k, l] of [
      [0, 1, 2, 3],
      [7, 6, 5, 4],
      [3, 2, 6, 7],
      [1, 0, 4, 5],
      [2, 1, 5, 6],
      [0, 3, 7, 4],
    ] as const
  ) b.face([p[i], p[j], p[k], p[l]].map((q) => q!), color);
}

/** Dots on a dome of the given radius and height. */
function dots(
  site: Site,
  base: Vec3,
  radius: number,
  height: number,
  count: number,
  size: number,
  color: Vec3,
): void {
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + site.variant * 9;
    const t = 0.25 + 0.65 * i / count; // how far up
    const r = radius * Math.sqrt(1 - t * t);
    site.b.lathe(
      [
        base[0] + Math.cos(a) * r,
        base[1] + t * height,
        base[2] + Math.sin(a) * r,
      ],
      DOT,
      size,
      size,
      3,
      color,
    );
  }
}

function mushroom(
  site: Site,
  base: Vec3,
  r: number,
  h: number,
  cap: Vec3,
): void {
  const { b } = site;
  b.lathe(raise(base, -0.2 * h), TRUNK, r * 0.4, h, 6, WHITE);
  const top = raise(base, h * 0.6);
  b.lathe(top, CAP, r, h * 0.5, 8, WHITE, cap, true);
  b.lathe(raise(top, h * 0.02), DOME, r * 0.99, h * 0.5, 8, cap);
  dots(site, top, r * 0.95, h * 0.5, 7, r * 0.13, WHITE);
}

export function puddle(
  { b, on }: Site,
  z: number,
  r: number,
  color: Vec3,
): void {
  const rim = (i: number) => {
    const a = i / 10 * 2 * Math.PI;
    return on(Math.cos(a) * r, 0.1, z - Math.sin(a) * r);
  };
  for (let i = 0; i < 10; i++) {
    b.face([rim(i), rim(i + 1), on(0, 0.14, z)], color);
  }
}

// Trees: `size` tall, foliage radius 0.16 to 0.22 of that.

export function trunk(
  { b, size, center }: Site,
  height: number,
  color: Vec3,
): void {
  b.lathe(raise(center, -0.5), CONE, size * 0.035, size * height, 4, color);
}

export const tint = (site: Site, colors: Colors): Vec3 =>
  mix(pick(site, colors, 1), WHITE, random(site, 2) * 0.12);

/** Tiers of cones: spruce, or larch when narrow. */
export const spruce =
  (colors: Colors, tip: Vec3, tiers: number, width: number): Shape =>
  (
    site,
  ) => {
    const { b, size, center } = site;
    const color = tint(site, colors);
    trunk(site, 0.3, WOOD);
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers;
      b.cone(
        raise(center, size * (0.08 + 0.85 * t)),
        size * width * (1 - 0.65 * t) * (0.92 + 0.08 * random(site, 3)),
        size * Math.min(0.92 - 0.85 * t, 1.5 / tiers),
        5,
        mix(color, tip, t),
      );
    }
  };

/** Tall trunk with flat clouds of needles, and a young one at its foot. */
export const pine = (bark: Vec3, colors: Colors): Shape => (site) => {
  const { b, size, center, at } = site;
  const color = tint(site, colors);
  trunk(site, 0.95, bark);
  b.cone(center, size * 0.16, size * 0.34, 5, color);
  for (let i = 0; i < 3; i++) {
    const o = size * 0.05 * (1 - i);
    b.lathe(
      raise(at(o, 0, -o * 0.5), size * (0.5 + 0.18 * i)),
      BALL,
      size * (0.165 - 0.03 * i),
      size * (0.1 + 0.02 * i),
      5,
      color,
      mix(color, colors[0]!, 0.6),
    );
  }
};

/** White trunk with dark marks under an airy crown. */
export const birch = (colors: Colors): Shape => (site) => {
  const { b, size, center, at } = site;
  const color = tint(site, colors);
  const w = size * 0.032;
  b.lathe(raise(center, -0.5), TRUNK, w, size * 0.7, 4, WHITE);
  for (const h of [0.07, 0.15]) {
    b.lathe(raise(center, size * h), TRUNK, w * 1.2, size * 0.018, 3, BLACK);
  }
  b.lathe(
    raise(center, size * 0.62),
    BALL,
    size * 0.17,
    size * 0.38,
    6,
    color,
    mix(color, WHITE, 0.2),
  );
  b.lathe(
    at(size * 0.08, size * 0.38, 0),
    DOT,
    size * 0.12,
    size * 0.19,
    5,
    color,
  );
};

/** Piled balls: broad-leaved trees and candy clouds. */
export const round = (bark: Vec3, colors: Colors, balls: number): Shape =>
(
  site,
) => {
  const { b, size, center } = site;
  const shift = Math.floor(random(site, 1) * colors.length);
  trunk(site, 0.5, bark);
  for (let i = 0; i < balls; i++) {
    const color = colors[(i + shift) % colors.length]!;
    const h = 0.92 / balls;
    b.lathe(
      raise(center, size * (0.08 + h * (i + 0.5))),
      BALL,
      size * (0.21 - 0.1 * i / balls),
      size * h * 0.68,
      6,
      color,
      mix(color, WHITE, 0.2),
    );
  }
};

/** One bold outline turned from a profile. */
const turned =
  (profile: readonly number[], width: number, flat: boolean) =>
  (bark: Vec3, colors: Colors, tip: Vec3): Shape =>
  (site) => {
    const { b, size, center } = site;
    trunk(site, 0.2, bark);
    b.lathe(
      raise(center, size * 0.07),
      profile,
      size * width,
      size * 0.93,
      flat ? 5 : 6,
      tint(site, colors),
      tip,
      flat,
    );
  };
export const flame = turned(FLAME, 0.2, true);
export const cypress = turned(FLAME, 0.09, true);
export const gumdrop = turned(GUMDROP, 0.2, false);
export const swirl = turned(SWIRL, 0.215, false);

/** Ball with a ribbon on a striped stick. */
export const lollipop =
  (stripe: Vec3, colors: Colors, ribbon: Vec3): Shape => (site) => {
    const { b, size, center } = site;
    for (let i = 0; i < 2; i++) {
      b.lathe(
        raise(center, size * 0.2 * i - 0.5),
        BAND,
        size * 0.03,
        size * 0.2,
        4,
        i % 2 ? WHITE : stripe,
      );
    }
    const middle = raise(center, size * 0.58);
    const color = tint(site, colors);
    b.lathe(middle, BALL, size * 0.2, size * 0.42, 7, color);
    b.lathe(middle, BAND, size * 0.205, size * 0.07, 7, ribbon);
    // The young one at its foot closes the wall.
    b.lathe(center, DOME, size * 0.16, size * 0.16, 5, ribbon, color);
  };

// Bushes: radius at most 0.85 of the size.

/** Low dome with berries or blossoms. */
export const dome =
  (leaf: Vec3, top: Vec3, dot: Vec3, flat: boolean): Shape => (site) => {
    const { b, size, center } = site;
    const base = raise(center, -0.2);
    const r = size * 0.75, h = size * 0.85 + 0.2;
    b.lathe(base, flat ? LUMP : DOME, r, h, 6, leaf, top, flat);
    dots(site, base, r, h, 7, 0.05 + size * 0.05, dot);
  };

/** Three balls. */
export const thicket = (colors: Colors, flat: boolean): Shape => (site) => {
  const { b, size, at } = site;
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1, r = size * (0.42 - 0.06 * i);
    const color = colors[i % colors.length]!;
    b.lathe(
      at(Math.cos(a) * size * 0.35, r * 0.7, Math.sin(a) * size * 0.35),
      flat ? DOT : BALL,
      r,
      r * 1.3,
      5,
      color,
      mix(color, WHITE, 0.2),
      flat,
    );
  }
};

/** Cones around a tall one. */
export const juniper = (color: Vec3, tip: Vec3): Shape => ({ b, size, at }) => {
  for (let i = 0; i < 4; i++) {
    const a = i * 2.1, o = i ? size * 0.42 : 0;
    const h = size * (i ? 0.75 : 1.2) + 0.2;
    b.lathe(
      at(Math.cos(a) * o, -0.2, Math.sin(a) * o),
      CONE,
      size * 0.4,
      h,
      5,
      color,
      tip,
      true,
    );
  }
};

/** Arching leaves around the center: fern or giant grass. */
export const fern = (color: Vec3, tip: Vec3): Shape => ({ b, size, at }) => {
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, r = size * 0.8;
    spike(
      b,
      at(0, 0, 0),
      at(Math.cos(a) * r, size * (0.55 + 0.3 * (i % 2)), Math.sin(a) * r),
      size * 0.16,
      i % 2 ? color : tip,
    );
  }
};

// Tufts: radius at most 0.5 m.

export const grass = (color: Vec3, tip: Vec3): Shape => ({ b, size, at }) => {
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1;
    const r = size * 0.45;
    spike(
      b,
      at(Math.cos(a) * 0.06, -0.05, Math.sin(a) * 0.06),
      at(Math.cos(a) * r, size * (1 - 0.15 * i), Math.sin(a) * r),
      0.05,
      i ? color : tip,
    );
  }
};

/** Stems with heads: wide is a daisy, tall a lupin. */
export const flowers =
  (heads: Colors, wide: number, tall: number): Shape => (site) => {
    const { b, size, at } = site;
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1, r = 0.1 + size * 0.25;
      const h = size * (1 - 0.2 * i) + 0.1;
      const foot = at(Math.cos(a) * r, -0.05, Math.sin(a) * r);
      b.lathe(foot, CONE, 0.07, h, 3, [0.25, 0.62, 0.2]);
      b.lathe(raise(foot, h), DOT, wide, tall, 4, pick(site, heads, i + 1));
    }
  };

/** Small dome with specks: heather, blueberry, moss. */
export const cushion = (color: Vec3, top: Vec3, dot: Vec3): Shape => (site) => {
  const { b, size, center } = site;
  const r = 0.1 + size * 0.45, base = raise(center, -0.05);
  b.lathe(base, DOME, r, size * 0.6, 6, color, top);
  dots(site, base, r * 0.95, size * 0.6, 3, 0.06, dot);
};

export const toadstools = (cap: Vec3): Shape => ({ b, size, at }) => {
  for (let i = 0; i < 2; i++) {
    const foot = at(i * 0.25 - 0.12, -0.05, 0), s = size * (1 - 0.35 * i);
    b.lathe(foot, TRUNK, s * 0.14, s * 0.7, 4, WHITE);
    b.lathe(raise(foot, s * 0.55), CAP, s * 0.35, s * 0.4, 6, WHITE, cap);
  }
};

// Rocks

/** Faceted stones, with moss or lichen on top. */
const stones =
  (profile: readonly number[], height: number, flat: boolean) =>
  (color: Vec3, top: Vec3): Shape =>
  (site) => {
    const { b, size, at } = site;
    const sides = flat ? 5 : 8;
    const h = size * height + 0.3;
    const shape = (at: Vec3, s: number) =>
      b.lathe(at, profile, size * 0.65 * s, h * s, sides, color, top, flat);
    shape(at(-size * 0.2, -0.3, 0), 1);
    if (random(site, 1) < 0.6) shape(at(size * 0.45, -0.2, size * 0.2), 0.5);
  };
export const boulder = stones(STONE, 0.9, true);
export const slab = stones(SLAB, 0.5, true);
export const pebble = stones(STONE, 0.7, false);
export const crystal = stones(CRYSTAL, 1.5, true);

// Poles

/** Slim pole in bands, from the bottom. */
export const pole = (...bands: Colors): Shape => ({ b, size, center }) => {
  const h = (size + 0.2) / bands.length;
  bands.forEach((color, i) => {
    const profile = i === bands.length - 1 ? POST : BAND;
    b.lathe(raise(center, h * i - 0.2), profile, 0.06, h, 4, color);
  });
};

// Landmarks: `size` is 3 to 5 m, and everything stays within it.

export const boulders =
  (shapeColor: Vec3, top: Vec3, flat: boolean): Shape => (site) => {
    const { b, size, on } = site;
    for (let i = 0; i < 5; i++) {
      const a = i * 1.35, o = i ? size * 0.5 : 0;
      const s = size * (i ? 0.4 - 0.05 * i : 0.45);
      b.lathe(
        on(Math.cos(a) * o, -0.6, Math.sin(a) * o),
        STONE,
        s,
        s * (i ? 1 : 1.5) + 0.6,
        flat ? 6 : 10,
        shapeColor,
        top,
        flat,
      );
    }
  };

/** Balanced stones, each with its own color. */
export const cairn = (colors: Colors): Shape => ({ b, size, center }) => {
  let y = -0.5;
  for (let i = 0; i < 6; i++) {
    const r = size * (0.36 - 0.05 * i);
    const h = i ? size * 0.12 : size * 0.12 + 0.5;
    // A tiny shift turns each stone differently.
    const at: Vec3 = [center[0] + (i % 2) * 0.15, center[1] + y, center[2]];
    b.lathe(
      at,
      SLAB,
      r,
      h * 1.1,
      6,
      colors[i % colors.length]!,
      undefined,
      true,
    );
    y += h;
  }
};

export const sheep = (wool: Colors): Shape => ({ b, size, on }) => {
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * size * 0.4, z = (i % 2) * size * 0.35;
    const p = (dx: number, dy: number, dz: number) => on(x + dx, dy, z + dz);
    const color = wool[i % wool.length]!;
    b.lathe(p(0, 0.75, 0.18), BALL, 0.42, 0.42, 8, color);
    b.lathe(p(0, 0.75, -0.22), BALL, 0.42, 0.4, 8, color);
    b.beam(p(0, 0.95, -0.5), p(0, 0.75, -0.9), 0.28, BLACK);
    b.beam(p(-0.28, 0.98, -0.55), p(0.28, 0.98, -0.55), 0.1, BLACK);
    for (const dx of [-0.2, 0.2]) {
      for (const dz of [-0.35, 0.35]) {
        b.beam(p(dx, -0.1, dz), p(dx, 0.5, dz), 0.1, BLACK);
      }
    }
  }
};

export const sign = (board: Vec3, letters: Vec3): Shape => (site) => {
  box(site, [-0.1, -0.6, -0.1], [0.1, 2.8, 0.1], WOOD);
  for (let i = 0; i < 2; i++) {
    const y = 2.1 - i * 0.65, side = i ? -1 : 1;
    const x = side * 0.5;
    box(site, [x - 0.8, y, -0.2], [x + 0.8, y + 0.48, -0.1], board);
    box(site, [x - 0.5, y + 0.18, -0.23], [x + 0.5, y + 0.3, -0.2], letters);
    const p = (dx: number, dy: number, dz: number) =>
      site.at(x + side * dx, y + dy, dz);
    const tip = [p(0.8, 0, -0.2), p(1.2, 0.24, -0.2), p(0.8, 0.48, -0.2)];
    site.b.face(side > 0 ? tip.toReversed() : tip, board);
    const back = [p(0.8, 0, -0.1), p(1.2, 0.24, -0.1), p(0.8, 0.48, -0.1)];
    site.b.face(side > 0 ? back : back.toReversed(), board);
  }
  boulderAt(site, 0.25, 0.3);
};

export function boulderAt({ b, on }: Site, z: number, r: number): void {
  b.lathe(on(0, -0.3, z), STONE, r, r + 0.3, 6, [0.5, 0.52, 0.6], WHITE, true);
}

/** Tiny cabin with a gable roof. */
export const cabin =
  (wall: Vec3, roof: Vec3, trim: Vec3, garden: Vec3): Shape => (site) => {
    const { b, at, on } = site;
    const u = site.size / 4;
    const p = (x: number, y: number, z: number) => at(x * u, y * u, z * u);
    const part = (low: Vec3, high: Vec3, color: Vec3) => {
      const s = (v: Vec3): Vec3 => [v[0] * u, v[1] * u, v[2] * u];
      box(site, s(low), s(high), color);
    };
    part([-1.6, -1.5, -1.2], [1.6, 0.3, 1.2], [0.5, 0.5, 0.56]);
    part([-1.5, 0.3, -1.1], [1.5, 1.9, 1.1], wall);
    for (const x of [-1.5, 1.5]) {
      const gable = [p(x, 1.9, 1.1), p(x, 1.9, -1.1), p(x, 3.1, 0)];
      b.face(x > 0 ? gable : gable.toReversed(), wall);
      for (const z of [-1.1, 1.1]) {
        b.beam(p(x, 0.3, z), p(x, 2, z), 0.22 * u, trim);
      }
    }
    for (let i = -6; i <= 6; i++) { // boards down both sides of the roof
      const x = i * 0.28;
      for (const z of [-1.5, 1.5]) {
        b.beam(
          p(x, 1.6, z),
          p(x, 3.2, 0),
          0.29 * u,
          i % 2 ? roof : mix(roof, trim, 0.12),
        );
      }
    }
    for (const side of [-1, 1]) {
      const front = (x: number, X: number, y: number, Y: number, c: Vec3) =>
        part(
          [x, y, Math.min(side * 1.1, side * 1.18)],
          [X, Y, Math.max(side * 1.1, side * 1.18)],
          c,
        );
      front(-0.35, 0.35, 0.3, 1.5, trim);
      front(0.6, 1.25, 0.8, 1.5, trim);
      front(-1.25, -0.6, 0.8, 1.5, trim);
      front(-1.15, -0.7, 0.9, 1.4, WATER);
      front(0.7, 1.15, 0.9, 1.4, WATER);
    }
    part([0.6, 2.3, -0.65], [1, 3.6, -0.25], [0.5, 0.5, 0.56]);
    for (let i = 0; i < 6; i++) {
      const at = on((i - 2.5) * 0.6 * u, 0, -1.9 * u);
      b.lathe(raise(at, -0.1), CONE, 0.2, 0.7, 5, [0.25, 0.62, 0.2]);
      b.lathe(raise(at, 0.6), DOT, 0.2, 0.2, 5, garden);
    }
  };

/** Logs piled 4, 3, 2, with light ends. */
export const logs = (bark: Vec3): Shape => ({ b, size, at }) => {
  const d = size * 0.18, half = size * 0.6;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 4 - row; i++) {
      const x = (i - (3 - row) / 2) * d * 1.05;
      const y = (row + 0.6) * d * 0.95;
      b.beam(at(x, y, -half), at(x, y, half), d, i % 2 ? bark : WOOD);
      const end = half + 0.05;
      b.beam(at(x, y, -end), at(x, y, end), d * 0.7, CUT);
    }
  }
  for (const z of [-half * 0.6, half * 0.6]) {
    b.beam(at(-d * 2, 0, z), at(d * 2, 0, z), d * 0.5, WOOD);
    b.beam(at(-d * 2.2, -0.8, z), at(-d * 2.2, d * 2.4, z), d * 0.4, WOOD);
    b.beam(at(d * 2.2, -0.8, z), at(d * 2.2, d * 2.4, z), d * 0.4, WOOD);
  }
};

/** Old stump with mushrooms around it. */
export const stump = (bark: Vec3, cap: Vec3): Shape => (site) => {
  const { b, size, center, on } = site;
  const r = size * 0.28;
  b.lathe(
    raise(center, -0.5),
    [1.4, 0, 1.05, 0.5, 0.95, 1],
    r,
    r * 1.2 + 0.5,
    8,
    bark,
    WOOD,
    true,
  );
  b.lathe(raise(center, r * 1.2 - 0.02), [0.95, 0, 0, 0.1], r, r, 8, CUT);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3, o = size * (0.45 + 0.06 * (i % 3));
    const s = size * (0.1 + 0.03 * (i % 3));
    mushroom(site, on(Math.cos(a) * o, 0, Math.sin(a) * o), s, s * 1.8, cap);
  }
};

/** Rail fence; the hay turns it into a drying rack. */
export const fence = (color: Vec3, hay?: Vec3): Shape => ({ b, size, on }) => {
  const post = (i: number, y: number) => on((i - 2) * size * 0.42, y, 0);
  for (let i = 0; i < 5; i++) {
    b.beam(post(i, -0.5), post(i, hay ? 1.9 : 1.4), 0.17, color);
    if (i === 4) continue;
    for (const y of [0.5, 1.05]) {
      b.beam(post(i, y), post(i + 1, y), 0.12, color);
    }
    if (hay) {
      b.beam(
        post(i, 0.9),
        post(i + 1, 0.9),
        0.75,
        i % 2 ? hay : mix(hay, WHITE, 0.2),
      );
      b.beam(post(i, 1.5), post(i + 1, 1.5), 0.5, hay);
    }
  }
};

/** Reeds around a pool. */
export const reeds = (color: Vec3, head: Vec3, pool: Vec3): Shape => (site) => {
  const { b, size, on } = site;
  puddle(site, 0, size * 0.55, pool);
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4, r = size * (0.5 + 0.1 * (i % 3));
    const foot = on(Math.cos(a) * r, -0.1, Math.sin(a) * r);
    const h = 1.2 + 0.35 * (i % 4);
    b.lathe(foot, CONE, 0.1, h, 4, color);
    if (i % 2) b.lathe(raise(foot, h), DOT, 0.11, 0.35, 5, head);
  }
};

/** Water falling over rocks into a pool. */
export const waterfall = (rock: Vec3, moss: Vec3, water = WATER): Shape =>
(
  site,
) => {
  const { b, size, on } = site;
  const u = size / 4;
  puddle(site, -1.8 * u, 1.6 * u, water);
  for (
    const [x, z, r, h] of [
      [0, 0.9, 1.7, 2.6],
      [-1.4, 0, 1.2, 1.7],
      [1.4, -0.1, 1.1, 1.4],
      [-1.6, -1.8, 0.5, 0.6],
      [1.7, -2, 0.6, 0.7],
    ] as const
  ) {
    b.lathe(
      on(x * u, -0.6, z * u),
      STONE,
      r * u,
      h * u + 0.6,
      6,
      rock,
      moss,
      true,
    );
  }
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.36 * u;
    const tint = i === 1 ? WHITE : water;
    box(site, [x - 0.18 * u, -0.8, -1 * u], [
      x + 0.18 * u,
      (2 - 0.2 * Math.abs(i - 1)) * u,
      -0.7 * u,
    ], tint);
    b.lathe(on(x, 0, -1.2 * u), BALL, 0.35 * u, 0.3 * u, 6, WHITE);
  }
};

/** A moose, all boxes. */
export const moose = (coat: Vec3, antler: Vec3): Shape => (site) => {
  for (const x of [-0.3, 0.3]) {
    for (const z of [-0.75, 0.7]) {
      box(site, [x - 0.1, -0.7, z - 0.1], [x + 0.1, 1.2, z + 0.1], WHITE);
    }
    const side = Math.sign(x);
    box(
      site,
      [Math.min(x, x + side * 0.75), 2.55, -1.35],
      [Math.max(x, x + side * 0.75), 2.67, -0.85],
      antler,
    );
    for (let i = 0; i < 3; i++) {
      const tip = x + side * (0.25 + 0.22 * i);
      box(site, [tip - 0.06, 2.6, -1.4], [tip + 0.06, 3, -1.25], antler);
    }
  }
  box(site, [-0.45, 1.1, -1], [0.45, 1.95, 0.95], coat);
  box(site, [-0.35, 1.5, -1.3], [0.35, 2.3, -0.6], mix(coat, BLACK, 0.2));
  box(site, [-0.25, 1.9, -1.9], [0.25, 2.5, -1.1], coat);
  box(site, [-0.28, 1.8, -2.2], [0.28, 2.2, -1.8], mix(coat, WHITE, 0.3));
};

export const snowfield = (rock: Vec3): Shape => (site) => {
  puddle(site, 0, site.size * 0.85, [1.05, 1.08, 1.12]);
  boulderAt(site, 0, site.size * 0.2);
  boulders(rock, WHITE, true)({ ...site, size: site.size * 0.5 });
};

/** Heaps of hay, or pumpkins, or gumdrops. */
export const heaps =
  (colors: Colors, count: number, wide: number, tall: number): Shape =>
  (site) => {
    const { b, size, on } = site;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4, o = i ? size * 0.52 : 0;
      const r = size * wide * (1 - 0.1 * (i % 4));
      const color = colors[i % colors.length]!;
      const foot = on(Math.cos(a) * o, -0.3, Math.sin(a) * o);
      const h = r * tall + 0.3;
      b.lathe(foot, GUMDROP, r, h, 8, color, mix(color, WHITE, 0.25), true);
      b.beam(raise(foot, h * 0.9), raise(foot, h * 1.2), r * 0.15, WOOD);
    }
  };

export const giantToadstool = (caps: Colors): Shape => (site) => {
  const { size, center, on } = site;
  mushroom(site, center, size * 0.6, size * 1.2, caps[0]!);
  mushroom(
    site,
    on(size * 0.62, 0, 0),
    size * 0.25,
    size * 0.6,
    caps[1]!,
  );
  mushroom(
    site,
    on(-size * 0.5, 0, size * 0.4),
    size * 0.2,
    size * 0.45,
    caps[2]!,
  );
};

/** Striped canes with hooks. */
export const canes = (colors: Colors): Shape => ({ b, size, on }) => {
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * size * 0.4, h = size * (0.55 + 0.15 * (i % 2));
    const color = colors[i % colors.length]!;
    const point = (k: number) => { // straight up, then around the hook
      if (k <= 5) return on(x, -0.4 + (h + 0.4) * k / 5, 0);
      const a = (k - 5) / 4 * Math.PI, r = size * 0.13;
      return on(x + r - Math.cos(a) * r, h + Math.sin(a) * r, 0);
    };
    for (let k = 0; k < 9; k++) {
      b.beam(point(k), point(k + 1), size * 0.07, k % 2 ? WHITE : color);
    }
  }
};

export const rainbow = (colors: Colors): Shape => ({ b, size, at }) => {
  colors.forEach((color, i) => {
    const r = size * (0.88 - 0.1 * i);
    const point = (k: number) => {
      const a = k / 12 * Math.PI * 1.2 - 0.1 * Math.PI;
      return at(Math.cos(a) * r, Math.sin(a) * r, 0);
    };
    for (let k = 0; k < 12; k++) {
      b.beam(point(k), point(k + 1), size * 0.1, color);
    }
  });
};

/**
 * An old bare tree: a thick, leaning, gnarled trunk on spreading roots, with
 * crooked limbs that fork and fork again, weathered silver at the tips and
 * mossy at the foot. Every one grows differently.
 */
export const snag =
  (bark: Vec3, weathered: Vec3, moss: Vec3): Shape => (site) => {
    const { b, size, at } = site;
    const height = size * 1.15;
    let key = 1;
    const next = () => random(site, key++ * 1.7);
    // Roots spread out over the ground.
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * 2 * Math.PI + next();
      b.beam(
        at(Math.cos(a) * 0.1, 0.45, Math.sin(a) * 0.1),
        site.on(Math.cos(a) * 0.95, -0.1, Math.sin(a) * 0.95),
        0.26,
        bark,
      );
    }
    for (let i = 0; i < 4; i++) {
      const a = next() * 6.3, up = 0.1 + next() * 0.7;
      b.beam(
        at(0, up, 0),
        at(Math.cos(a) * 0.28, up + 0.12, Math.sin(a) * 0.28),
        0.22,
        moss,
      );
    }
    // The trunk: leaning and twisting, thinner as it climbs.
    const color = (t: number) => mix(bark, weathered, t);
    type Node = { point: Vec3; lean: [number, number] };
    const trunk: Node[] = [{ point: at(0, 0, 0), lean: [0, 0] }];
    const segments = 5;
    let lean: [number, number] = [(next() - 0.5) * 0.5, (next() - 0.5) * 0.5];
    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      lean = [lean[0] + (next() - 0.5) * 0.45, lean[1] + (next() - 0.5) * 0.45];
      const point = at(lean[0], height * 0.72 * t, lean[1]);
      b.beam(trunk[i - 1]!.point, point, 0.62 * (1 - 0.55 * t), color(t * 0.5));
      trunk.push({ point, lean });
    }
    // Crooked limbs that fork, from the upper half of the trunk.
    const limb = (
      from: Vec3,
      angle: number,
      rise: number,
      length: number,
      width: number,
      depth: number,
    ) => {
      const bend = (next() - 0.5) * 0.8;
      const out = Math.cos(rise) * length;
      const end: Vec3 = [
        from[0] + Math.cos(angle + bend) * out,
        from[1] + Math.sin(rise) * length,
        from[2] + Math.sin(angle + bend) * out,
      ];
      b.beam(from, end, width, color(0.5 + 0.5 * (1 - depth / 3)));
      if (depth <= 0) return;
      const forks = depth >= 2 ? 2 : 1 + Math.round(next());
      for (let i = 0; i < forks; i++) {
        limb(
          end,
          angle + (i - (forks - 1) / 2) * 0.9 + (next() - 0.5) * 0.5,
          Math.min(1.35, rise + 0.25 + next() * 0.3),
          length * (0.62 + next() * 0.15),
          width * 0.62,
          depth - 1,
        );
      }
    };
    for (let i = 2; i <= segments; i++) {
      const node = trunk[i]!;
      const limbs = i === segments ? 3 : 1 + Math.round(next());
      for (let j = 0; j < limbs; j++) {
        limb(
          node.point,
          next() * 6.3,
          0.35 + next() * 0.6,
          size * (0.22 + next() * 0.12),
          0.32 * (1 - 0.45 * i / segments),
          2,
        );
      }
    }
    // A broken stub, as old trees have.
    const stub = trunk[2]!.point;
    b.beam(
      stub,
      [stub[0] + 0.45, stub[1] - 0.05, stub[2] + 0.2],
      0.16,
      color(0.8),
    );
  };

// Winter

const IGLOO = [1, 0, 0.97, 0.25, 0.87, 0.5, 0.7, 0.72, 0.45, 0.9, 0, 1];
const COAL: Vec3 = [0.1, 0.1, 0.12];
const CARROT: Vec3 = [1, 0.48, 0.1];

/** A spruce weighed down with snow: every tier wears a thick white cap. */
export const snowySpruce =
  (colors: Colors, snow: Vec3, tiers: number, width: number): Shape =>
  (
    site,
  ) => {
    const { b, size, center } = site;
    const color = tint(site, colors);
    const heavy = 0.7 + 0.3 * random(site, 4); // some carry more than others
    trunk(site, 0.3, WOOD);
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers;
      const r = size * width * (1 - 0.65 * t) * (0.92 + 0.08 * random(site, 3));
      const h = size * Math.min(0.92 - 0.85 * t, 1.5 / tiers);
      const base = raise(center, size * (0.08 + 0.85 * t));
      b.cone(base, r, h, 6, color);
      // The snow covers the top of the tier and sticks out past it a little.
      const from = 0.45 - 0.2 * heavy;
      b.cone(
        raise(base, h * from),
        r * (1.08 - from),
        h * (1.04 - from),
        6,
        snow,
      );
    }
  };

/** A pine with snow piled on each cloud of needles. */
export const snowyPine = (bark: Vec3, colors: Colors, snow: Vec3): Shape =>
(
  site,
) => {
  const { b, size, center, at } = site;
  const color = tint(site, colors);
  trunk(site, 0.95, bark);
  b.cone(center, size * 0.16, size * 0.34, 5, color);
  for (let i = 0; i < 3; i++) {
    const o = size * 0.05 * (1 - i);
    const r = size * (0.165 - 0.03 * i), h = size * (0.1 + 0.02 * i);
    const y = size * (0.5 + 0.18 * i);
    b.lathe(raise(at(o, 0, -o * 0.5), y), BALL, r, h, 5, color);
    b.lathe(
      raise(at(o, 0, -o * 0.5), y + h * 0.35),
      LUMP,
      r * 0.95,
      h * 0.9,
      5,
      snow,
      snow,
      true,
    );
  }
};

/** Mounds of drifted snow, blue in their hollows. */
export const drift = (shade: Vec3, snow: Vec3): Shape => ({ b, size, at }) => {
  for (let i = 0; i < 3; i++) {
    const a = i * 2.3, o = i ? size * 0.45 : 0;
    const r = size * (i ? 0.5 : 0.75) + 0.15;
    b.lathe(
      at(Math.cos(a) * o, -0.15, Math.sin(a) * o),
      LUMP,
      r,
      r * 0.55 + 0.1,
      6,
      shade,
      snow,
      true,
    );
  }
};

/** A dome of snow blocks with a tunnel to crawl in by, and skis outside. */
export const igloo = (snow: Vec3, joint: Vec3, skis: Vec3): Shape => (site) => {
  const { b, size, at, on } = site;
  const r = size * 0.5;
  b.lathe(
    on(0, -0.3, 0),
    IGLOO,
    r,
    r + 0.3,
    12,
    mix(snow, joint, 0.4),
    snow,
    true,
  );
  // The joints between the blocks: rings, and short seams that alternate.
  const rings = [0.22, 0.45, 0.66, 0.84];
  rings.forEach((t, k) => {
    const y = t * r - 0.3;
    const ring = r * Math.sqrt(1 - t * t) * 1.02 + 0.02;
    const sides = 14;
    for (let i = 0; i < sides; i++) {
      const a = i / sides * 2 * Math.PI, c = (i + 1) / sides * 2 * Math.PI;
      const point = (angle: number) =>
        at(Math.cos(angle) * ring, y, Math.sin(angle) * ring);
      b.beam(point(a), point(c), 0.05, joint);
      const below = k ? rings[k - 1]! * r - 0.3 : -0.3;
      if (i % 2 === k % 2) {
        const seam = (a + c) / 2;
        b.beam(
          at(Math.cos(seam) * ring, below, Math.sin(seam) * ring),
          point(seam),
          0.04,
          joint,
        );
      }
    }
  });
  // The tunnel, a small dome in front, with a dark door.
  b.lathe(
    on(0, -0.3, -r * 0.95),
    IGLOO,
    r * 0.42,
    r * 0.5 + 0.3,
    8,
    mix(snow, joint, 0.3),
    snow,
    true,
  );
  box(site, [-0.2 * r, -0.2, -r * 1.4], [0.2 * r, 0.34 * r, -r * 1.3], COAL);
  for (const x of [1.25, 1.4]) { // a pair of skis stuck in the snow
    b.beam(
      on(x * r, -0.3, -0.3 * r),
      on(x * r + 0.15, 1.9, -0.25 * r),
      0.1,
      skis,
    );
  }
};

/** A snowman with coal eyes, a carrot nose, a scarf and a hat. */
export const snowman =
  (snow: Vec3, scarf: Vec3, hat: Vec3): Shape => (site) => {
    const { b, size, at } = site;
    const u = size * 0.16;
    let y = -0.2;
    const balls = [1, 0.72, 0.5].map((s) => {
      const r = u * s;
      y += r;
      const center = at(0, y, 0);
      b.lathe(center, BALL, r, r, 8, mix(snow, [0.7, 0.8, 0.95], 0.25), snow);
      y += r * 0.85;
      return { center, r };
    });
    const head = balls[2]!, body = balls[1]!;
    const h = head.center[1] - site.center[1];
    for (const x of [-0.35, 0.35]) {
      b.beam(
        at(x * head.r, h + 0.2 * head.r, -0.85 * head.r),
        at(x * head.r, h + 0.2 * head.r, -0.95 * head.r),
        0.07 * u,
        COAL,
      );
    }
    spike(
      b,
      at(0, h, -0.9 * head.r),
      at(0, h - 0.05, -2 * head.r),
      0.07 * u,
      CARROT,
    );
    for (let i = 0; i < 3; i++) { // buttons
      const t = 0.5 - 0.35 * i;
      const by = body.center[1] - site.center[1] + t * body.r;
      b.beam(
        at(0, by, -0.95 * body.r),
        at(0, by, -1.02 * body.r),
        0.08 * u,
        COAL,
      );
    }
    const neck = h - head.r * 0.85;
    b.lathe(at(0, neck - 0.08 * u, 0), BAND, head.r * 0.95, 0.18 * u, 7, scarf);
    b.beam(
      at(0.3 * head.r, neck, -0.8 * head.r),
      at(0.45 * head.r, neck - 0.7 * head.r, -0.9 * head.r),
      0.12 * u,
      scarf,
    );
    b.lathe(at(0, h + head.r * 0.8, 0), BAND, head.r * 1.15, 0.05 * u, 8, hat);
    b.lathe(
      at(0, h + head.r * 0.8, 0),
      BAND,
      head.r * 0.7,
      head.r * 0.9,
      8,
      hat,
    );
    const arm = body.center[1] - site.center[1] + 0.3 * body.r;
    for (const side of [-1, 1]) { // stick arms
      b.beam(
        at(side * body.r * 0.8, arm, 0),
        at(side * body.r * 2.2, arm + body.r * 0.8, 0),
        0.05 * u,
        WOOD,
      );
    }
  };

/** A Norwegian kick sled with a seat and a tall handle. */
export const kicksled = (color: Vec3): Shape => (site) => {
  const { b, at, on } = site;
  const u = site.size / 4;
  const STEEL: Vec3 = [0.75, 0.78, 0.84];
  for (const x of [-0.3, 0.3]) {
    b.beam(on(x * u, 0.05, -1.2 * u), on(x * u, 0.05, 1.3 * u), 0.06, STEEL);
    b.beam(on(x * u, 0.05, -1.2 * u), on(x * u, 0.2, -1.4 * u), 0.06, STEEL);
    b.beam(on(x * u, 0, -0.6 * u), at(x * u, 0.6 * u, -0.6 * u), 0.08, color);
    b.beam(on(x * u, 0, 0.2 * u), at(x * u, 1.4 * u, 0.25 * u), 0.08, color);
  }
  b.beam(
    at(-0.32 * u, 0.6 * u, -0.6 * u),
    at(0.32 * u, 0.6 * u, -0.6 * u),
    0.08,
    color,
  );
  box(
    site,
    [-0.32 * u, 0.55 * u, -0.75 * u],
    [0.32 * u, 0.62 * u, -0.1 * u],
    WOOD,
  );
  b.beam(
    at(-0.32 * u, 1.4 * u, 0.25 * u),
    at(0.32 * u, 1.4 * u, 0.25 * u),
    0.09,
    color,
  );
};
